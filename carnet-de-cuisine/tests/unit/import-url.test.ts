import { afterEach, expect, test, vi } from 'vitest'
import { parseSchemaRecipe } from '../../src/lib/importParser'

/** Charge la vraie fonction serveur avec un faux réseau : `site` répond à la place du site de cuisine. */
async function load(site: (u: URL) => Response, ips = ['93.184.216.34']) {
  let handler!: (r: Request) => Promise<Response>
  vi.stubGlobal('Deno', { env: { get: (k: string) => ({ SUPABASE_URL: 'http://sb', SUPABASE_ANON_KEY: 'k' } as Record<string, string>)[k] }, serve: (h: typeof handler) => { handler = h }, resolveDns: async (_: string, t: string) => t === 'A' ? ips : [] })
  vi.stubGlobal('fetch', async (u: string | URL) => { const s = String(u); return s.startsWith('http://sb/auth') ? Response.json({ id: 'x' }) : s.startsWith('http://sb/rest') ? Response.json([{ active: true, role: 'contributor' }]) : site(new URL(s)) })
  vi.resetModules(); const file = '../../supabase/functions/import-url/index.ts'; await import(/* @vite-ignore */ file)
  return async (url: string) => { const r = await handler(new Request('http://f', { method: 'POST', body: JSON.stringify({ url }) })); return { status: r.status, ...(await r.json()) } }
}
const html = (b: BodyInit, type = 'text/html; charset=utf-8') => new Response(b, { headers: { 'content-type': type } })
afterEach(() => vi.unstubAllGlobals())

test('page avec données structurées : recette fidèle, manques signalés', async () => {
  const ld = { '@context': 'https://schema.org', '@graph': [{ '@type': 'WebPage' }, { '@type': ['Recipe'], name: 'Clafoutis', recipeYield: ['6 parts'], prepTime: 'PT15M', recipeIngredient: ['500 g de cerises', '4 œufs'], recipeInstructions: [{ '@type': 'HowToStep', text: 'Mélanger.' }, { '@type': 'HowToStep', text: 'Cuire 40 min.' }] }] }
  const go = await load(() => html(`<html><script type="application/ld+json">${JSON.stringify(ld)}</script></html>`))
  const r = await go('https://exemple.fr/clafoutis'); expect(r.status).toBe(200)
  const { draft, missing } = parseSchemaRecipe(r.recipe, 'https://exemple.fr/clafoutis')
  expect(draft).toMatchObject({ title: 'Clafoutis', servings: 6, prep_minutes: 15 }); expect(draft.ingredients.map((i) => [i.quantity, i.name])).toEqual([[500, 'cerises'], [4, 'œufs']]); expect(draft.steps).toHaveLength(2)
  expect(missing.join()).toContain('cuisson') // jamais inventé
})
test('page sans données : texte brut, accents anciens compris', async () => {
  const go = await load(() => html(Buffer.from('<nav>Menu</nav><p>Pâte brisée</p>', 'latin1'), 'text/html; charset=iso-8859-1'))
  const r = await go('https://exemple.fr/'); expect(r.text).toContain('Pâte brisée'); expect(r.text).not.toContain('Menu')
})
test('redirection vers le réseau interne refusée', async () => {
  const go = await load(() => new Response(null, { status: 302, headers: { location: 'http://169.254.169.254/latest' } })); expect((await go('https://exemple.fr/')).status).toBe(400)
  const go2 = await load(() => html('x'), ['10.0.0.5']); expect((await go2('https://piege.fr/')).status).toBe(400)
})
