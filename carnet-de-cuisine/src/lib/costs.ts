import type { Ingredient, Price } from '../types'
import { ingredientKey } from './text'
import { toBase } from './units'

export interface CostLine { ingredient: Ingredient; cost: number | null; reason?: 'prix' | 'quantité' | 'unité'; price?: Price }

/** Coût pour les quantités données. Un ingrédient sans prix est signalé, jamais estimé. */
export function computeCost(ingredients: Ingredient[], prices: Price[], factor = 1): { lines: CostLine[]; total: number; complete: boolean } {
  const byKey = new Map(prices.map((p) => [p.name_key, p]))
  const lines = ingredients.map((ingredient): CostLine => {
    const price = byKey.get(ingredientKey(ingredient.name))
    if (!price) return { ingredient, cost: null, reason: 'prix' }
    if (ingredient.quantity == null) return { ingredient, cost: null, reason: 'quantité', price }
    const need = toBase(ingredient.quantity * factor, ingredient.unit), ref = toBase(Number(price.per_quantity), price.unit)
    if (need.dim !== ref.dim) return { ingredient, cost: null, reason: 'unité', price }
    return { ingredient, cost: (need.value / ref.value) * Number(price.price), price }
  })
  return { lines, total: lines.reduce((s, l) => s + (l.cost ?? 0), 0), complete: lines.length > 0 && lines.every((l) => l.cost != null) }
}
