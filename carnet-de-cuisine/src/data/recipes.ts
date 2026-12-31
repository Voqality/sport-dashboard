/** Actions sur les recettes. */
import type { Recipe, RecipeContent } from '../types'
import { dropOp, enqueue, pendingOps } from '../lib/outbox'
import { isTransient, supabase } from '../lib/supabase'
import { clean, uid } from '../lib/recipe'
import { putRecipe } from './hooks'

export type SaveResult = { status: 'ok'; recipe: Recipe } | { status: 'conflict'; recipe: Recipe } | { status: 'attente' }

/**
 * Enregistre avec contrôle de version. Sans réseau, la recette est mise en attente sur
 * l'appareil et envoyée au retour de la connexion.
 */
export async function saveRecipe(content: RecipeContent, base: RecipeContent | null, version: number | null, summary = ''): Promise<SaveResult> {
  const recipe = clean(content), mutation = uid()
  const queued = pendingOps().filter((o) => o.kind === 'recipe' && o.recipe.id === recipe.id)
  const wait = async (): Promise<SaveResult> => {
    // la nouvelle saisie remplace celle qui attendait déjà, en gardant sa version de départ
    const first = queued.find((o) => o.kind === 'recipe' && o.status === 'attente')
    await enqueue({ kind: 'recipe', recipe, base: first?.kind === 'recipe' ? first.base : base, version: first?.kind === 'recipe' ? first.version : version, summary }, mutation)
    for (const o of queued) await dropOp(o.id)
    return { status: 'attente' }
  }
  if (!navigator.onLine) return wait()
  const { data, error, status } = await supabase.rpc('save_recipe', { p_recipe: recipe, p_expected_version: version, p_mutation_id: mutation, p_summary: summary })
  if (error) { if (isTransient(error, status)) return wait(); throw error }
  putRecipe(data.recipe)
  if (data.status === 'ok') for (const o of queued) await dropOp(o.id)
  return data
}

export async function setRecipeState(id: string, action: 'archive' | 'unarchive' | 'trash' | 'restore') {
  const { data, error } = await supabase.rpc('set_recipe_state', { p_id: id, p_action: action })
  if (error) throw error
  putRecipe(data)
}
