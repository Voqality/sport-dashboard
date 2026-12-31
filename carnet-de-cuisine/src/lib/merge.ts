/** Comparaison à trois versions pour les modifications simultanées. */
import type { RecipeContent } from '../types'

export const FIELD_LABELS: Record<Exclude<keyof RecipeContent, 'id'>, string> = {
  title: 'Nom', description: 'Description', main_category_id: 'Catégorie principale', category_ids: 'Sous-catégories',
  cuisine: 'Origine', servings: 'Nombre de personnes', difficulty: 'Difficulté', prep_minutes: 'Préparation',
  cook_minutes: 'Cuisson', rest_minutes: 'Repos', oven_temp: 'Température du four', cooking_mode: 'Mode de cuisson',
  equipment: 'Matériel', tips: 'Astuces', variants: 'Variantes', storage: 'Conservation', allergens: 'Allergènes',
  tags: 'Tags', source_url: 'Source', photos: 'Photos', ingredients: 'Ingrédients', steps: 'Étapes',
}
export const FIELDS = Object.keys(FIELD_LABELS) as (keyof typeof FIELD_LABELS)[]

/** Sérialisation stable : PostgreSQL ne conserve pas l'ordre des clés. */
function canon(v: unknown): string {
  if (Array.isArray(v)) return '[' + v.map(canon).join() + ']'
  if (v && typeof v === 'object') return '{' + Object.entries(v).filter(([, x]) => x !== undefined).sort(([a], [b]) => (a < b ? -1 : 1)).map(([k, x]) => k + ':' + canon(x)).join() + '}'
  return JSON.stringify(v ?? null)
}
const norm = (f: string, v: unknown) => canon(f === 'category_ids' ? [...((v as string[]) ?? [])].sort() : v)
export const sameField = (f: keyof typeof FIELD_LABELS, a: RecipeContent, b: RecipeContent) => norm(f, a[f]) === norm(f, b[f])

export interface MergeResult { merged: RecipeContent; conflicts: (keyof typeof FIELD_LABELS)[]; fromTheirs: (keyof typeof FIELD_LABELS)[] }

/**
 * base = version ouverte au départ, mine = mes changements, theirs = version enregistrée entre-temps.
 * Un champ modifié d'un seul côté est repris ; modifié des deux côtés, il est soumis au choix.
 */
export function merge3(base: RecipeContent | null, mine: RecipeContent, theirs: RecipeContent): MergeResult {
  const merged = { ...mine }, conflicts: MergeResult['conflicts'] = [], fromTheirs: MergeResult['fromTheirs'] = []
  for (const f of FIELDS) {
    if (sameField(f, mine, theirs)) continue
    if (base && sameField(f, base, mine)) { (merged as Record<string, unknown>)[f] = theirs[f]; fromTheirs.push(f) }
    else if (!base || !sameField(f, base, theirs)) conflicts.push(f)
  }
  return { merged, conflicts, fromTheirs }
}
export const changedFields = (a: RecipeContent, b: RecipeContent) => FIELDS.filter((f) => !sameField(f, a, b))
