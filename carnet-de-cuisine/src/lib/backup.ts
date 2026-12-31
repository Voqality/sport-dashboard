/** Exports téléchargés sur l'appareil. */
import type { Recipe } from '../types'
import { supabase } from './supabase'
import { fileName, isoDay } from './format'
import { formatQuantity } from './units'

export function download(data: Blob | string, name: string, type = 'application/json') {
  const url = URL.createObjectURL(typeof data === 'string' ? new Blob([data], { type }) : data)
  const a = Object.assign(document.createElement('a'), { href: url, download: name })
  document.body.append(a); a.click(); a.remove()
  setTimeout(() => URL.revokeObjectURL(url), 60_000)
}
const stamp = () => isoDay(new Date())

/** Sauvegarde complète du contenu partagé, réimportable. Réservée aux administrateurs. */
export async function exportJson() {
  const { data: id, error } = await supabase.rpc('create_backup'); if (error) throw error
  await downloadBackup(id)
}
export async function downloadBackup(id: string) {
  const { data, error } = await supabase.from('backups').select('data').eq('id', id).single(); if (error) throw error
  download(JSON.stringify(data.data, null, 1), `carnet-de-cuisine-${stamp()}.json`)
}
/** Données personnelles : favoris, notes, réalisations. */
export async function exportPersonal() {
  const out: Record<string, unknown> = { format: 'mon-carnet-de-cuisine-personnel', created_at: new Date().toISOString() }
  for (const t of ['favorites', 'recipe_user_data', 'cook_logs', 'pantry_items'] as const) { const { data, error } = await supabase.from(t).select('*').limit(1000); if (error) throw error; out[t] = data }
  download(JSON.stringify(out, null, 1), `mes-notes-${stamp()}.json`)
}

/** Une cellule commençant par = + - @ serait exécutée comme formule par Excel. */
const cell = (v: unknown) => { let s = String(v ?? ''); if (/^[=+\-@\t\r]/.test(s)) s = "'" + s; return `"${s.replace(/"/g, '""')}"` }
export function toCsv(recipes: Recipe[], categoryName: (id: string | null) => string): string {
  const head = ['Nom', 'Catégorie', 'Origine', 'Personnes', 'Difficulté', 'Préparation (min)', 'Cuisson (min)', 'Repos (min)', 'Total (min)', 'Ingrédients', 'Étapes', 'Astuces', 'Tags']
  const rows = recipes.map((r) => [r.title, categoryName(r.main_category_id), r.cuisine, r.servings, r.difficulty, r.prep_minutes, r.cook_minutes, r.rest_minutes, r.total_minutes,
    r.ingredients.map((i) => [formatQuantity(i.quantity, i.unit), i.name].filter(Boolean).join(' ')).join('\n'), r.steps.map((s, i) => `${i + 1}. ${s.body}`).join('\n'), r.tips, r.tags.join(', ')])
  return '\ufeff' + [head, ...rows].map((l) => l.map(cell).join(';')).join('\r\n')
}

/** Toutes les photos dans une archive ZIP, rangées par recette. */
export async function exportPhotos(recipes: Recipe[], progress: (done: number, total: number) => void): Promise<number> {
  const { default: JSZip } = await import('jszip')
  const zip = new JSZip(), failed: string[] = []
  const list = recipes.flatMap((r) => [...r.photos.map((p, i) => ({ path: p.path, name: `${fileName(r.title)}-${r.id.slice(0, 4)}/photo-${i + 1}.jpg` })), ...r.steps.flatMap((s, i) => s.photo_path ? [{ path: s.photo_path, name: `${fileName(r.title)}-${r.id.slice(0, 4)}/etape-${i + 1}.jpg` }] : [])])
  if (!list.length) throw new Error('Aucune photo à exporter.')
  for (const [i, f] of list.entries()) { const { data, error } = await supabase.storage.from('photos').download(f.path); if (error) failed.push(f.name); else zip.file(f.name, data); progress(i + 1, list.length) }
  if (failed.length === list.length) throw new Error('Les photos n’ont pas pu être téléchargées.')
  download(await zip.generateAsync({ type: 'blob', compression: 'STORE' }), `photos-carnet-${stamp()}.zip`)
  return failed.length
}
