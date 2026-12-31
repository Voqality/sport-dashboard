// Copie complète du carnet dans un dossier : recettes, données personnelles, comptes et photos.
// Usage : SUPABASE_URL=… SUPABASE_SECRET_KEY=… node scripts/sauvegarde-externe.mjs dossier
import { mkdirSync, writeFileSync } from 'node:fs'
import { dirname, join, normalize } from 'node:path'
import { call, PERSONAL, photoUrl, rows, users } from './supabase-admin.mjs'

const out = process.argv[2]
if (!out) { console.error('Indiquez le dossier de destination.'); process.exit(1) }
const save = (name, data) => { const f = join(out, name); mkdirSync(dirname(f), { recursive: true }); writeFileSync(f, data) }

const backup = await (await call('/rest/v1/rpc/export_backup', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: '{}' })).json()
save('carnet-de-cuisine.json', JSON.stringify(backup))

const personal = {}
for (const [table, [order, , filter]] of Object.entries(PERSONAL)) personal[table] = await rows(table, order, filter)
save('donnees-personnelles.json', JSON.stringify(personal))

const profiles = await rows('profiles', 'id'), emails = new Map((await users()).map((u) => [u.id, u.email]))
save('comptes.json', JSON.stringify(profiles.map((p) => ({ id: p.id, email: emails.get(p.id), display_name: p.display_name, role: p.role, active: p.active })), null, 1))

const paths = new Set(backup.recipes.flatMap((r) => [...r.photos.map((p) => p.path), ...r.steps.map((s) => s.photo_path)]).filter(Boolean))
for (const p of profiles) if (p.avatar_path) paths.add(p.avatar_path)
let missing = 0
for (const path of paths) {
  if (normalize(path) !== path || path.startsWith('..') || path.startsWith('/')) { missing++; continue }
  try { save(join('photos', path), Buffer.from(await (await call(photoUrl(path))).arrayBuffer())) } catch (e) { missing++; console.error('Photo non copiée :', e.message) }
}
// Le journal du robot est public sur un dépôt public : aucun titre, aucun nom.
console.log(`${backup.recipes.length} recettes, ${paths.size - missing} photos copiées, ${missing} introuvables.`)
if (paths.size && missing === paths.size) process.exit(1)
