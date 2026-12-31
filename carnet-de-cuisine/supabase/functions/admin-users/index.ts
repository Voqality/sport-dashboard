// Fonction serveur : gestion des comptes, réservée aux administrateurs.
// Seul endroit où la clé secrète est utilisée ; elle est fournie automatiquement par Supabase
// à la fonction et n'est jamais envoyée au navigateur. Aucune dépendance externe.

const URL_ = Deno.env.get('SUPABASE_URL')!
const named = (v: string) => { try { return JSON.parse(Deno.env.get(v) ?? '{}').default || '' } catch { return '' } }
const SECRET = named('SUPABASE_SECRET_KEYS') || Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') || ''
const ROLES = ['admin', 'contributor', 'reader']

const cors = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
}
const reply = (status: number, body: unknown) =>
  new Response(JSON.stringify(body), { status, headers: { ...cors, 'Content-Type': 'application/json' } })

class Fail extends Error { constructor(public status: number, message: string) { super(message) } }

/** Appel interne à Supabase avec la clé secrète. */
async function api(path: string, init: RequestInit = {}) {
  const headers: Record<string, string> = { apikey: SECRET, 'Content-Type': 'application/json', ...(init.headers as Record<string, string>) }
  // Les nouvelles clés « sb_secret_… » ne sont pas des JWT : elles passent uniquement par « apikey ».
  if (!SECRET.startsWith('sb_')) headers.Authorization ??= `Bearer ${SECRET}`
  const res = await fetch(URL_ + path, { ...init, headers })
  const text = await res.text()
  return { ok: res.ok, status: res.status, data: text ? JSON.parse(text) : null }
}

async function requireAdmin(req: Request): Promise<string> {
  const token = req.headers.get('Authorization') ?? ''
  if (!token) throw new Fail(401, 'Connexion requise.')
  const me = await api('/auth/v1/user', { headers: { Authorization: token } })
  if (!me.ok || !me.data?.id) throw new Fail(401, 'Session expirée, reconnectez-vous.')
  const p = await api(`/rest/v1/profiles?id=eq.${me.data.id}&select=role,active`)
  if (p.data?.[0]?.role !== 'admin' || !p.data[0].active) throw new Fail(403, 'Réservé aux administrateurs.')
  return me.data.id
}

/** Crée un jeton à usage unique. L'application en fait un lien, à transmettre par le moyen de son choix. */
async function link(type: 'invite' | 'recovery', email: string, display_name?: string) {
  const r = await api('/auth/v1/admin/generate_link', {
    method: 'POST', body: JSON.stringify({ type, email, ...(display_name ? { data: { display_name } } : {}) }),
  })
  if (!r.ok) throw new Fail(400, r.data?.msg ?? r.data?.message ?? 'Le lien n’a pas pu être créé.')
  return { token_hash: r.data.hashed_token as string, type }
}

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: cors })
  try {
    if (!SECRET) throw new Fail(500, 'Clé secrète absente de l’environnement de la fonction.')
    const me = await requireAdmin(req)
    const body = await req.json().catch(() => ({}))

    if (body.action === 'invite') {
      const email = String(body.email ?? '').trim().toLowerCase()
      const role = String(body.role)
      if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) throw new Fail(400, 'Adresse e-mail invalide.')
      if (!ROLES.includes(role)) throw new Fail(400, 'Rôle invalide.')
      const inv = await api('/rest/v1/invitations?on_conflict=email', {
        method: 'POST',
        headers: { Prefer: 'resolution=merge-duplicates' },
        body: JSON.stringify({ email, role, invited_by: me, accepted_at: null, expires_at: new Date(Date.now() + 14 * 864e5).toISOString() }),
      })
      if (!inv.ok) throw new Fail(400, 'L’invitation n’a pas pu être enregistrée.')
      return reply(200, await link('invite', email, String(body.display_name ?? '').trim().slice(0, 60)))
    }

    // Nouveau lien pour un membre : première connexion si jamais venu, sinon réinitialisation
    if (body.action === 'link' || body.action === 'delete') {
      const id = String(body.user_id ?? '')
      if (!/^[0-9a-f-]{36}$/.test(id)) throw new Fail(400, 'Membre inconnu.')
      if (body.action === 'link') {
        const u = await api(`/auth/v1/admin/users/${id}`)
        if (!u.ok) throw new Fail(404, 'Membre introuvable.')
        return reply(200, await link(u.data.email_confirmed_at ? 'recovery' : 'invite', u.data.email))
      }
      if (id === me) throw new Fail(400, 'Vous ne pouvez pas supprimer votre propre compte.')
      const u = await api(`/auth/v1/admin/users/${id}`)
      const d = await api(`/auth/v1/admin/users/${id}`, { method: 'DELETE' })
      if (!d.ok) throw new Fail(400, 'La suppression a échoué.')
      if (u.data?.email) await api(`/rest/v1/invitations?email=eq.${encodeURIComponent(u.data.email)}`, { method: 'DELETE' })
      return reply(200, { ok: true })
    }
    throw new Fail(400, 'Action inconnue.')
  } catch (e) {
    if (e instanceof Fail) return reply(e.status, { error: e.message })
    console.error(e)
    return reply(500, { error: 'Erreur inattendue du serveur.' })
  }
})
