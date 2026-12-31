// Fonction serveur : lit une page web de recette (un navigateur n'en a pas le droit directement).
// Renvoie les données structurées schema.org/Recipe si la page en contient, sinon son texte brut.
// Rien n'est interprété ni complété ici.

const URL_ = Deno.env.get('SUPABASE_URL')!
const named = (v: string) => { try { return JSON.parse(Deno.env.get(v) ?? '{}').default || '' } catch { return '' } }
const KEY = named('SUPABASE_PUBLISHABLE_KEYS') || Deno.env.get('SUPABASE_ANON_KEY') || ''
const MAX_BYTES = 3_000_000

const cors = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
}
const reply = (status: number, body: unknown) =>
  new Response(JSON.stringify(body), { status, headers: { ...cors, 'Content-Type': 'application/json' } })
class Fail extends Error { constructor(public status: number, message: string) { super(message) } }

function privateIp(ip: string): boolean {
  if (ip.includes(':')) {
    const v = ip.toLowerCase()
    const mapped = v.match(/::ffff:(\d+\.\d+\.\d+\.\d+)$/)
    return mapped ? privateIp(mapped[1]) : !/^[23]/.test(v) // seul 2000::/3 est public
  }
  const [a, b] = ip.split('.').map(Number)
  return a === 0 || a === 10 || a === 127 || a >= 224 || (a === 169 && b === 254) || (a === 172 && b >= 16 && b < 32) ||
    (a === 192 && b === 168) || (a === 100 && b >= 64 && b < 128) || (a === 198 && (b === 18 || b === 19))
}

/** N'autorise que des sites publics : empêche d'atteindre un réseau interne depuis le serveur. */
async function checkPublic(raw: string): Promise<URL> {
  let u: URL
  try { u = new URL(raw) } catch { throw new Fail(400, 'Adresse web invalide.') }
  const h = u.hostname.replace(/^\[|\]$/g, '')
  const refuse = () => new Fail(400, 'Cette adresse ne peut pas être importée.')
  if (!['http:', 'https:'].includes(u.protocol) || u.port || u.username) throw refuse()
  if (/^[\d.]+$/.test(h) || h.includes(':') || !h.includes('.') || /\.(local|internal|localhost|lan|home)$/i.test(h)) throw refuse()
  const ips = (await Promise.all((['A', 'AAAA'] as const).map((t) => Deno.resolveDns(h, t).catch(() => [] as string[])))).flat()
  if (ips.some(privateIp)) throw refuse()
  return u
}

async function download(raw: string): Promise<string> {
  let url = await checkPublic(raw)
  for (let hop = 0; hop < 5; hop++) {
    const res = await fetch(url, {
      redirect: 'manual', signal: AbortSignal.timeout(12_000),
      headers: { 'User-Agent': 'Mozilla/5.0 (compatible; recipe-import)', Accept: 'text/html', 'Accept-Language': 'fr' },
    })
    const loc = res.headers.get('location')
    if (res.status >= 300 && res.status < 400 && loc) { await res.body?.cancel(); url = await checkPublic(new URL(loc, url).href); continue }
    if (!res.ok) throw new Fail(422, `Le site a refusé l’accès (code ${res.status}). Copiez-collez le texte de la recette à la place.`)
    if (!/html/i.test(res.headers.get('content-type') ?? '')) throw new Fail(422, 'Cette adresse n’est pas une page web.')
    const chunks: Uint8Array[] = []; let size = 0
    for await (const c of res.body!) { size += c.length; if (size > MAX_BYTES) throw new Fail(422, 'Page trop volumineuse.'); chunks.push(c) }
    const bytes = new Uint8Array(await new Blob(chunks as BlobPart[]).arrayBuffer())
    const charset = /charset=["']?([\w-]+)/i.exec((res.headers.get('content-type') ?? '') + new TextDecoder('latin1').decode(bytes.slice(0, 2000)))?.[1] ?? 'utf-8'
    try { return new TextDecoder(charset).decode(bytes) } catch { return new TextDecoder().decode(bytes) }
  }
  throw new Fail(422, 'Trop de redirections.')
}

// deno-lint-ignore no-explicit-any
function findRecipe(node: any): any {
  if (!node || typeof node !== 'object') return null
  if (Array.isArray(node)) { for (const n of node) { const r = findRecipe(n); if (r) return r } return null }
  if ([node['@type']].flat().includes('Recipe')) return node
  return findRecipe(node['@graph']) ?? findRecipe(node.mainEntity)
}

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: cors })
  try {
    const headers = { apikey: KEY, Authorization: req.headers.get('Authorization') ?? '' }
    const me = await fetch(`${URL_}/auth/v1/user`, { headers })
    if (!me.ok) { await me.body?.cancel(); throw new Fail(401, 'Session expirée, reconnectez-vous.') }
    const { id } = await me.json()
    const p = await (await fetch(`${URL_}/rest/v1/profiles?id=eq.${id}&select=role,active`, { headers })).json()
    if (!p?.[0]?.active || p[0].role === 'reader') throw new Fail(403, 'Votre rôle ne permet pas d’importer des recettes.')

    const { url } = await req.json().catch(() => ({}))
    const html = await download(String(url ?? ''))
    for (const m of html.matchAll(/<script[^>]*application\/ld\+json[^>]*>([\s\S]*?)<\/script>/gi)) {
      try { const recipe = findRecipe(JSON.parse(m[1].trim())); if (recipe) return reply(200, { recipe }) } catch { /* bloc illisible */ }
    }
    const text = html.replace(/<(script|style|nav|footer|header|noscript|svg)[\s\S]*?<\/\1>/gi, ' ')
      .replace(/<(br|\/p|\/li|\/h\d|\/div|\/tr)[^>]*>/gi, '\n').replace(/<[^>]+>/g, ' ').slice(0, 60_000)
    return reply(200, { text })
  } catch (e) {
    if (e instanceof Fail) return reply(e.status, { error: e.message })
    console.error(e)
    return reply(502, { error: 'La page n’a pas pu être lue. Copiez-collez le texte de la recette à la place.' })
  }
})
