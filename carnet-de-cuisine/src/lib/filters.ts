import type { CookLog, Recipe } from '../types'
import { tokens } from './text'

export interface Filters {
  category: string | null; maxPrep: number | null; maxCook: number | null; difficulty: string | null
  servings: number | null; ingredients: string; cuisine: string | null
  favorites: boolean; cooked: 'oui' | 'jamais' | null; recent: boolean; archived: boolean
}
export const NO_FILTERS: Filters = { category: null, maxPrep: null, maxCook: null, difficulty: null, servings: null, ingredients: '', cuisine: null, favorites: false, cooked: null, recent: false, archived: false }
export const countFilters = (f: Filters) => (Object.keys(NO_FILTERS) as (keyof Filters)[]).filter((k) => f[k] !== NO_FILTERS[k]).length

export type Sort = 'pertinence' | 'recent' | 'nom' | 'temps' | 'populaire'

/** `descendants` : la catégorie choisie et toutes ses sous-catégories. */
export function matches(r: Recipe, f: Filters, ctx: { favorites: Set<string>; logs: CookLog[]; descendants: Set<string> | null }): boolean {
  if (!!r.archived_at !== f.archived) return false
  if (ctx.descendants && !(r.main_category_id && ctx.descendants.has(r.main_category_id)) && !r.category_ids.some((c) => ctx.descendants!.has(c))) return false
  if (f.maxPrep != null && r.prep_minutes > f.maxPrep) return false
  if (f.maxCook != null && r.cook_minutes > f.maxCook) return false
  if (f.difficulty && r.difficulty !== f.difficulty) return false
  if (f.servings != null && r.servings < f.servings) return false
  if (f.cuisine && r.cuisine !== f.cuisine) return false
  if (f.favorites && !ctx.favorites.has(r.id)) return false
  if (f.cooked) { const done = ctx.logs.some((l) => l.recipe_id === r.id); if (done !== (f.cooked === 'oui')) return false }
  if (f.recent && Date.now() - Date.parse(r.created_at) > 30 * 864e5) return false
  if (f.ingredients.trim()) {
    const words = r.ingredients.map((i) => tokens(i.name))
    for (const want of f.ingredients.split(/[,;]/).map((s) => tokens(s, true)).filter((t) => t.length))
      if (!words.some((w) => want.every((t) => w.some((x) => x.startsWith(t))))) return false
  }
  return true
}
