import type { PantryItem, Recipe } from '../types'
import { ingredientKey, tokens, isFiller } from './text'
import { toBase } from './units'

export const STAPLES = ['Sel', 'Poivre', 'Eau', 'Huile d’olive', 'Huile de tournesol', 'Vinaigre', 'Sucre', 'Farine', 'Beurre', 'Ail', 'Oignon']

export interface PantryMatch {
  recipe: Recipe
  percent: number
  missing: string[]
  /** En stock mais pas assez : compte comme manquant. */
  insufficient: string[]
  /** En stock, mais les unités ne permettent pas de vérifier la quantité. */
  unverified: string[]
  feasible: boolean
}

/** Le produit en stock convient si tous ses mots se retrouvent dans l'ingrédient demandé, ou l'inverse. */
function sameProduct(have: string, need: string): boolean {
  if (ingredientKey(have) === ingredientKey(need)) return true
  const h = ingredientKey(have).split(' '), n = tokens(need).filter((w) => !isFiller(w))
  // « jambon » couvre « jambon blanc » ; « lait » ne couvre pas « lait de coco » (aliment composé)
  return h.every((w) => n.includes(w)) && ingredientKey(need).split(' ')[0] === h[0]
}

export function matchPantry(recipes: Recipe[], pantry: Pick<PantryItem, 'name' | 'quantity' | 'unit'>[], staples: string[]): PantryMatch[] {
  const out: PantryMatch[] = []
  for (const recipe of recipes) {
    const required = recipe.ingredients.filter((i) => !i.optional)
    if (!required.length) continue
    const missing: string[] = [], insufficient: string[] = [], unverified: string[] = []
    let usesPantry = false
    for (const ing of required) {
      if (staples.some((s) => ingredientKey(s) === ingredientKey(ing.name))) continue
      const stock = pantry.filter((p) => sameProduct(p.name, ing.name))
      if (!stock.length) { missing.push(ing.name); continue }
      usesPantry = true
      if (ing.quantity == null) continue
      const need = toBase(ing.quantity, ing.unit)
      const comparable = stock.filter((p) => p.quantity != null && toBase(p.quantity, p.unit).dim === need.dim)
      if (comparable.length < stock.length) { unverified.push(ing.name); continue }
      const have = comparable.reduce((s, p) => s + toBase(p.quantity!, p.unit).value, 0)
      if (have + 1e-6 < need.value) insufficient.push(ing.name)
    }
    if (!usesPantry) continue
    const lacking = missing.length + insufficient.length
    out.push({ recipe, missing, insufficient, unverified, feasible: lacking === 0, percent: lacking ? Math.min(99, Math.round(((required.length - lacking) / required.length) * 100)) : 100 })
  }
  return out.sort((a, b) => Number(b.feasible) - Number(a.feasible) || b.percent - a.percent || a.missing.length - b.missing.length)
}
