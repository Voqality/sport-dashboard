// Accès d'administration commun aux deux scripts de sauvegarde externe. Aucune dépendance.
// La clé secrète contourne la RLS : elle vient toujours d'une variable d'environnement, jamais du code.
const { SUPABASE_URL, SUPABASE_SECRET_KEY: KEY } = process.env
if (!SUPABASE_URL || !KEY) { console.error('Variables SUPABASE_URL et SUPABASE_SECRET_KEY requises (voir docs/SAUVEGARDES.md).'); process.exit(1) }
const base = SUPABASE_URL.replace(/\/+$/, '')
// Une clé « sb_secret_ » n'est pas un jeton : elle passe par « apikey » seulement.
const auth = { apikey: KEY, ...(KEY.startsWith('sb_') ? {} : { Authorization: `Bearer ${KEY}` }) }

export async function call(path, init = {}) {
  for (let attempt = 1; ; attempt++) {
    const res = await fetch(base + path, { ...init, headers: { ...auth, ...init.headers }, signal: AbortSignal.timeout(60_000) }).catch((e) => e)
    if (res instanceof Response && res.ok) return res
    const why = res instanceof Response ? `${res.status} ${(await res.text()).slice(0, 300)}` : String(res)
    if (attempt === 3 || (res instanceof Response && res.status < 500 && res.status !== 429)) throw new Error(`${path.split('?')[0]} : ${why}`)
    await new Promise((r) => setTimeout(r, attempt * 2000))
  }
}
/** Toutes les lignes d'une table, page par page (l'API en renvoie 1 000 au plus). */
export async function rows(table, order, filter = '') {
  const out = []
  for (;;) {
    const page = await (await call(`/rest/v1/${table}?select=*&order=${order}&limit=1000&offset=${out.length}${filter}`)).json()
    out.push(...page)
    if (page.length < 1000) return out
  }
}
/** Adresse e-mail de chaque compte. */
export async function users() {
  const out = []
  for (let page = 1; ; page++) {
    const { users: list } = await (await call(`/auth/v1/admin/users?page=${page}&per_page=200`)).json()
    out.push(...list.map((u) => ({ id: u.id, email: u.email })))
    if (list.length < 200) return out
  }
}
export const photoUrl = (path) => '/storage/v1/object/photos/' + path.split('/').map(encodeURIComponent).join('/')
/** Tables personnelles : clé primaire (ordre de lecture) et colonne du propriétaire. */
export const PERSONAL = {
  favorites: ['user_id,recipe_id', 'user_id'], recipe_user_data: ['user_id,recipe_id', 'user_id'], cook_logs: ['id', 'user_id'], pantry_items: ['id', 'user_id'],
  collections: ['id', 'owner_id', '&is_shared=is.false'], collection_recipes: ['collection_id,recipe_id'], shopping_lists: ['id', 'owner_id', '&is_shared=is.false'], shopping_items: ['id'],
}
