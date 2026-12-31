// Remet en place les photos et les données personnelles d'une sauvegarde externe.
// À lancer APRÈS avoir restauré « carnet-de-cuisine.json » dans l'application et recréé les comptes
// (mêmes adresses e-mail). N'écrase et ne supprime rien ; peut être relancé.
// Usage : SUPABASE_URL=… SUPABASE_SECRET_KEY=… node scripts/restauration-externe.mjs dossier
import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs'
import { join, relative, sep } from 'node:path'
import { call, PERSONAL, photoUrl, rows, users } from './supabase-admin.mjs'

const dir = process.argv[2]
if (!dir || !existsSync(join(dir, 'comptes.json'))) { console.error('Indiquez le dossier de la sauvegarde décompressée.'); process.exit(1) }
const read = (f) => JSON.parse(readFileSync(join(dir, f), 'utf8'))

// Un compte recréé a un nouvel identifiant : la correspondance se fait par l'adresse e-mail.
const now = new Map((await users()).map((u) => [u.email?.toLowerCase(), u.id])), ids = new Map()
for (const a of read('comptes.json')) { const id = now.get(a.email?.toLowerCase()); if (id) ids.set(a.id, id); else console.log(`Compte absent, données personnelles ignorées pour l'instant : ${a.email}`) }

const recipes = new Set((await rows('recipes', 'id')).map((r) => r.id)), data = read('donnees-personnelles.json'), kept = new Set()
for (const [table, [, owner]] of Object.entries(PERSONAL)) {
  if (table === 'collection_recipes' || table === 'shopping_items') for (const r of await rows(table === 'shopping_items' ? 'shopping_lists' : 'collections', 'id')) kept.add(r.id)
  const list = data[table].flatMap((r) => {
    if (owner) { if (!ids.has(r[owner])) return []; r = { ...r, [owner]: ids.get(r[owner]) } }
    const parent = r.collection_id ?? r.list_id
    if (parent && !kept.has(parent)) return []
    if (r.recipe_id && !recipes.has(r.recipe_id)) { if (table !== 'shopping_items') return []; r = { ...r, recipe_id: null } }
    return [r]
  })
  for (let i = 0; i < list.length; i += 500) await call(`/rest/v1/${table}`, { method: 'POST', headers: { 'Content-Type': 'application/json', Prefer: 'resolution=ignore-duplicates,return=minimal' }, body: JSON.stringify(list.slice(i, i + 500)) })
  console.log(`${table} : ${list.length} sur ${data[table].length}`)
}

const TYPES = { jpg: 'image/jpeg', jpeg: 'image/jpeg', png: 'image/png', webp: 'image/webp' }
const files = (d) => existsSync(d) ? readdirSync(d).flatMap((f) => { const p = join(d, f); return statSync(p).isDirectory() ? files(p) : [p] }) : []
let sent = 0, already = 0
for (const f of files(join(dir, 'photos'))) {
  const path = relative(join(dir, 'photos'), f).split(sep).join('/')
  try { await call(photoUrl(path), { method: 'POST', headers: { 'Content-Type': TYPES[path.split('.').pop()] ?? 'image/jpeg', 'Cache-Control': 'max-age=31536000' }, body: readFileSync(f) }); sent++ }
  catch (e) { if (/exists|Duplicate/i.test(e.message)) already++; else throw e }
}
console.log(`Photos : ${sent} remises, ${already} déjà présentes.`)
