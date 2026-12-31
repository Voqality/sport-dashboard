/**
 * Ces tests parlent à un vrai Supabase (Auth, PostgREST, Realtime, Storage, Edge Functions).
 * ⚠️ Uniquement une base de TEST : ils créent et suppriment des comptes et des recettes.
 */
import { createClient, type SupabaseClient } from '@supabase/supabase-js'
import { emptyIngredient, emptyRecipe, emptyStep } from '../../src/lib/recipe'
import type { RecipeContent } from '../../src/types'

export const URL_ = process.env.TEST_SUPABASE_URL!, KEY = process.env.TEST_SUPABASE_KEY!, SECRET = process.env.TEST_SUPABASE_SECRET!
if (!URL_ || !KEY || !SECRET) throw new Error('Variables TEST_SUPABASE_URL, TEST_SUPABASE_KEY et TEST_SUPABASE_SECRET requises (voir docs/TESTS.md).')
if (!/localhost|127\.0\.0\.1/.test(URL_) && process.env.TEST_ALLOW_REMOTE !== '1') throw new Error('Refus de lancer les tests sur une base distante.')

const opts = { auth: { persistSession: false, autoRefreshToken: false } }
export const client = () => createClient(URL_, KEY, opts)
export const service = createClient(URL_, SECRET, opts)
export const PASSWORD = 'motdepasse-test-1'

/** Compte administrateur de test : le premier de la base, comme lors de l'installation. */
export async function admin(): Promise<SupabaseClient> {
  const email = 'admin@test.local'
  await service.auth.admin.createUser({ email, password: PASSWORD, email_confirm: true, user_metadata: { display_name: 'Alice' } })
  return login(email)
}
export async function login(email: string): Promise<SupabaseClient> {
  const c = client()
  const { error } = await c.auth.signInWithPassword({ email, password: PASSWORD })
  if (error) throw error
  await c.realtime.setAuth()
  return c
}
/** Invitation complète : l'administrateur invite, la personne ouvre le lien et choisit son mot de passe. */
export async function member(a: SupabaseClient, role: string, name: string): Promise<{ c: SupabaseClient; id: string; email: string }> {
  const email = `${name}-${crypto.randomUUID().slice(0, 8)}@test.local`.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase()
  const { data, error } = await a.functions.invoke('admin-users', { body: { action: 'invite', email, role, display_name: name } })
  if (error) throw new Error(await error.context?.text?.() ?? error.message)
  const c = client()
  const v = await c.auth.verifyOtp({ token_hash: data.token_hash, type: data.type })
  if (v.error) throw v.error
  await c.auth.updateUser({ password: PASSWORD })
  await c.realtime.setAuth()
  return { c, id: v.data.user!.id, email }
}
export const gratin = (p: Partial<RecipeContent> = {}): RecipeContent => emptyRecipe({
  title: 'Gratin de courgettes', servings: 4, prep_minutes: 20, cook_minutes: 45, oven_temp: 180, difficulty: 'facile',
  ingredients: [emptyIngredient({ name: 'farine', quantity: 200, unit: 'g' }), emptyIngredient({ name: 'œufs', quantity: 3, unit: 'piece' }), emptyIngredient({ name: 'lait', quantity: 100, unit: 'ml' }), emptyIngredient({ name: 'courgettes', quantity: 2, unit: 'piece' })],
  steps: [emptyStep({ body: 'Laver les courgettes.' }), emptyStep({ body: 'Cuire.', timer_minutes: 45, temperature: 180 })], ...p,
})
export const save = (c: SupabaseClient, r: RecipeContent, version: number | null, mutation = crypto.randomUUID()) =>
  c.rpc('save_recipe', { p_recipe: r, p_expected_version: version, p_mutation_id: mutation })
