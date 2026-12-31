/** Accès aux données : lecture en cache, écriture par la file d'attente. */
import { useQuery } from '@tanstack/react-query'
import { useCallback, useMemo } from 'react'
import type * as T from '../types'
import { enqueue, overlay, useOutbox, type RecipeOp } from '../lib/outbox'
import { buildIndex } from '../lib/search'
import { supabase } from '../lib/supabase'
import { useSession } from './session'
import { queryClient } from './queryClient'

/* ───────────── Petites tables ───────────── */
interface Tables {
  categories: T.Category; profiles: T.Profile; app_settings: T.AppSettings; ingredient_prices: T.Price
  favorites: T.Favorite; recipe_user_data: T.UserData; cook_logs: T.CookLog; cooking_sessions: T.CookingSessionRow; pantry_items: T.PantryItem
  collections: T.Collection; collection_recipes: T.CollectionRecipe; shopping_lists: T.ShoppingList; shopping_items: T.ShoppingItem; meal_plan: T.Meal
}
export type TableName = keyof Tables
export const KEYS: Record<TableName, string> = {
  categories: 'id', profiles: 'id', app_settings: 'id', ingredient_prices: 'name_key', favorites: 'user_id,recipe_id',
  recipe_user_data: 'user_id,recipe_id', cook_logs: 'id', cooking_sessions: 'user_id,recipe_id', pantry_items: 'id', collections: 'id',
  collection_recipes: 'collection_id,recipe_id', shopping_lists: 'id', shopping_items: 'id', meal_plan: 'id',
}

/** L'API renvoie 1 000 lignes au plus : on lit page par page, dans un ordre stable. */
async function fetchAll(table: TableName, signal?: AbortSignal): Promise<unknown[]> {
  const out: unknown[] = []
  for (let from = 0; ; from += 1000) {
    let q = supabase.from(table).select('*').range(from, from + 999)
    for (const k of KEYS[table].split(',')) q = q.order(k)
    if (signal) q = q.abortSignal(signal)
    const { data, error } = await q
    if (error) throw error
    out.push(...data)
    if (data.length < 1000) return out
  }
}
const NONE: never[] = []
export function useRows<K extends TableName>(table: K): Tables[K][] {
  return useRowsQuery(table).data ?? NONE
}
export function useRowsQuery<K extends TableName>(table: K) {
  return useQuery({
    queryKey: ['rows', table],
    queryFn: async ({ signal }) => overlay(table, (await fetchAll(table, signal)) as Tables[K][]),
  })
}

/** Affiche tout de suite, enregistre sur l'appareil, puis envoie. */
async function write<K extends TableName>(op: Parameters<typeof enqueue>[0] & { table?: string }, table: K) {
  await queryClient.cancelQueries({ queryKey: ['rows', table] })
  const p = enqueue(op)
  queryClient.setQueryData<Tables[K][]>(['rows', table], (rows) => (rows ? overlay(table, rows) : rows))
  await p
}
export const upsertRow = <K extends TableName>(table: K, row: Partial<Tables[K]>) => write({ kind: 'upsert', table, row: row as Record<string, unknown>, onConflict: KEYS[table] }, table)
export const updateRow = <K extends TableName>(table: K, match: Partial<Tables[K]>, row: Partial<Tables[K]>) => write({ kind: 'update', table, match: match as Record<string, unknown>, row: row as Record<string, unknown> }, table)
export const deleteRow = <K extends TableName>(table: K, match: Partial<Tables[K]>) => write({ kind: 'delete', table, match: match as Record<string, unknown> }, table)

/* ───────────── Catalogue ───────────── */
interface Catalog { recipes: T.Recipe[]; syncedAt: string; fullAt: number }
const WEEK = 7 * 864e5

/** Ne télécharge que les recettes modifiées depuis la dernière synchronisation. */
async function syncCatalog(signal?: AbortSignal): Promise<Catalog> {
  const old = queryClient.getQueryData<Catalog>(['catalog'])
  const incremental = old && Date.now() - old.fullAt < WEEK
  // 10 minutes de recouvrement : une écriture en cours au moment du dernier passage n'est pas manquée
  const since = incremental ? new Date(Date.parse(old.syncedAt) - 600_000).toISOString() : null
  let q = supabase.rpc('sync_recipes', { p_since: since })
  if (signal) q = q.abortSignal(signal)
  const { data, error } = await q
  if (error) throw error
  const fresh = data as { server_time: string; ids: string[]; recipes: T.Recipe[] }
  const map = new Map((incremental ? old.recipes : []).map((r) => [r.id, r]))
  for (const r of fresh.recipes) { const prev = map.get(r.id); if (!prev || r.version >= prev.version) map.set(r.id, r) }
  const ids = new Set(fresh.ids)
  const recipes = [...map.values()].filter((r) => ids.has(r.id))
  // incohérence (copie locale incomplète) : on repart de zéro
  if (recipes.length !== ids.size && incremental) { queryClient.removeQueries({ queryKey: ['catalog'] }); return syncCatalog(signal) }
  return { recipes, syncedAt: fresh.server_time, fullAt: incremental ? old.fullAt : Date.now() }
}
export function useCatalogQuery() {
  return useQuery({ queryKey: ['catalog'], queryFn: ({ signal }) => syncCatalog(signal) })
}
/** Intègre immédiatement la réponse d'un enregistrement. */
export function putRecipe(r: T.Recipe) {
  queryClient.setQueryData<Catalog>(['catalog'], (c) => c && { ...c, recipes: [...c.recipes.filter((x) => x.id !== r.id), r] })
}

/** Toutes les recettes, corbeille comprise, avec celles qui attendent d'être envoyées. */
export function useAllRecipes(): T.Recipe[] {
  const { data } = useCatalogQuery()
  const ops = useOutbox((s) => s.ops)
  const { user } = useSession()
  return useMemo(() => {
    const waiting = ops.filter((o): o is RecipeOp => o.kind === 'recipe' && o.status !== 'refus')
    if (!waiting.length) return data?.recipes ?? NONE
    const map = new Map(data?.recipes.map((r) => [r.id, r]))
    for (const o of waiting) {
      const cur = map.get(o.recipe.id), now = new Date(o.at).toISOString()
      if (o.status === 'conflit') { if (cur) map.set(cur.id, { ...cur, pending: 'conflit' }); continue }
      map.set(o.recipe.id, {
        ...(cur ?? { version: 0, archived_at: null, deleted_at: null, created_by: user?.id ?? null, created_at: now }), ...o.recipe,
        total_minutes: o.recipe.prep_minutes + o.recipe.cook_minutes + o.recipe.rest_minutes, updated_by: user?.id ?? null, updated_at: now, pending: 'attente',
      })
    }
    return [...map.values()]
  }, [data, ops, user?.id])
}
/** Recettes visibles (hors corbeille), archives comprises. */
export function useRecipes(): T.Recipe[] {
  const all = useAllRecipes()
  return useMemo(() => all.filter((r) => !r.deleted_at), [all])
}
export function useRecipe(id: string | undefined): T.Recipe | undefined {
  const all = useAllRecipes()
  return useMemo(() => all.find((r) => r.id === id), [all, id])
}
export function useSearchIndex(recipes: T.Recipe[]) {
  const categories = useRows('categories')
  return useMemo(() => buildIndex(recipes, categories), [recipes, categories])
}

/* ───────────── Raccourcis ───────────── */
export function useMe() {
  const { user } = useSession()
  const profiles = useRows('profiles')
  const profile = profiles.find((p) => p.id === user?.id)
  return {
    id: user!.id, profile, role: profile?.role, prefs: profile?.preferences ?? {},
    canEdit: profile?.role === 'admin' || profile?.role === 'contributor', isAdmin: profile?.role === 'admin',
  }
}
export function setPrefs(me: { id: string; prefs: T.Preferences }, p: Partial<T.Preferences>) {
  return updateRow('profiles', { id: me.id }, { preferences: { ...me.prefs, ...p } })
}
export function useNameOf() {
  const profiles = useRows('profiles')
  return useCallback((id: string | null | undefined) => profiles.find((p) => p.id === id)?.display_name ?? 'Ancien membre', [profiles])
}
export function useFavorites() {
  const { user } = useSession()
  const rows = useRows('favorites')
  const ids = useMemo(() => new Set(rows.map((f) => f.recipe_id)), [rows])
  const toggle = (recipe_id: string) => ids.has(recipe_id) ? deleteRow('favorites', { user_id: user!.id, recipe_id }) : upsertRow('favorites', { user_id: user!.id, recipe_id })
  return { ids, toggle }
}
export function useCategoryTree() {
  const rows = useRows('categories')
  return useMemo(() => {
    const byPos = [...rows].sort((a, b) => a.position - b.position || a.name.localeCompare(b.name, 'fr'))
    const roots = byPos.filter((c) => !c.parent_id)
    const children = (id: string) => byPos.filter((c) => c.parent_id === id)
    return { rows: byPos, roots, children, byId: new Map(rows.map((c) => [c.id, c])), family: (id: string) => new Set([id, ...children(id).map((c) => c.id)]) }
  }, [rows])
}
export function usePopularity() {
  return useQuery({
    queryKey: ['stats'], staleTime: 300_000,
    queryFn: async () => { const { data, error } = await supabase.rpc('recipe_stats'); if (error) throw error; return data as { recipe_id: string; cooks: number; favs: number }[] },
    select: useCallback((d: { recipe_id: string; cooks: number; favs: number }[]) => new Map(d.map((s) => [s.recipe_id, Number(s.cooks) * 2 + Number(s.favs)])), []),
  }).data
}
/** Ma note, mes quantités ajustées et ma dernière consultation. */
export function useUserData(recipeId: string) {
  const { user } = useSession()
  const q = useRowsQuery('recipe_user_data')
  const mine = q.data?.find((d) => d.recipe_id === recipeId)
  const save = (p: Partial<T.UserData>) => upsertRow('recipe_user_data', { user_id: user!.id, recipe_id: recipeId, ...p })
  return { ready: q.isSuccess, note: mine?.note ?? '', overrides: mine?.overrides ?? {}, lastViewed: mine?.last_viewed_at, save }
}
