/**
 * Progressions du Mode Cuisine et minuteurs.
 * Enregistrés instantanément sur l'appareil, puis dans le compte de la personne :
 * une recette commencée sur le téléphone peut se poursuivre sur la tablette.
 */
import { create } from 'zustand'
import type { CookingSessionRow, CookingState, Recipe, Timer } from '../../types'
import { deleteRow, upsertRow } from '../../data/hooks'
import * as T from '../../lib/timers'

interface Store { userId: string | null; sessions: Record<string, CookingState>; uploaded: Record<string, true> }
export const useCook = create<Store>(() => ({ userId: null, sessions: {}, uploaded: {} }))
const get = useCook.getState
const key = (id: string) => 'carnet-cuisine:' + id

export function openCook(userId: string | null) {
  if (userId === get().userId) return
  let saved: Partial<Store> = {}
  try { saved = JSON.parse((userId && localStorage.getItem(key(userId))) || '{}') } catch { /* illisible */ }
  useCook.setState({ userId, sessions: saved.sessions ?? {}, uploaded: saved.uploaded ?? {} })
}
function persist() {
  const { userId, sessions, uploaded } = get()
  if (userId) try { localStorage.setItem(key(userId), JSON.stringify({ sessions, uploaded })) } catch { /* plein : la copie en ligne reste */ }
}
const timers = new Map<string, ReturnType<typeof setTimeout>>()
function upload(id: string, now = false) {
  clearTimeout(timers.get(id))
  const go = () => {
    timers.delete(id)
    const { sessions, userId } = get(), state = sessions[id]
    if (!state || !userId) return
    useCook.setState((s) => ({ uploaded: { ...s.uploaded, [id]: true } })); persist()
    upsertRow('cooking_sessions', { user_id: userId, recipe_id: id, state, updated_at: new Date().toISOString() }).catch(() => {})
  }
  if (now) go(); else timers.set(id, setTimeout(go, 1200))
}
if (typeof document !== 'undefined') document.addEventListener('visibilitychange', () => { if (document.hidden) for (const id of [...timers.keys()]) upload(id, true) })

export function updateSession(id: string, fn: (s: CookingState) => Partial<CookingState>) {
  const cur = get().sessions[id]
  if (!cur) return
  useCook.setState((s) => ({ sessions: { ...s.sessions, [id]: { ...cur, ...fn(cur), updatedAt: Date.now() } } }))
  persist(); upload(id)
}
export function startSession(r: Recipe, servings: number) {
  const now = Date.now()
  const timers = r.steps.flatMap((s, i) => s.timer_minutes ? [T.newTimer({ id: s.id, recipeId: r.id, recipeTitle: r.title, label: s.title || `Étape ${i + 1}`, durationMs: Number(s.timer_minutes) * 60_000 })] : [])
  useCook.setState((s) => ({ sessions: { ...s.sessions, [r.id]: { recipeId: r.id, step: 0, done: [], checked: [], servings, timers, startedAt: now, updatedAt: now } } }))
  persist(); upload(r.id)
}
export function endSession(id: string) {
  clearTimeout(timers.get(id)); timers.delete(id)
  const { userId, uploaded } = get()
  useCook.setState((s) => { const sessions = { ...s.sessions }, up = { ...s.uploaded }; delete sessions[id]; delete up[id]; return { sessions, uploaded: up } })
  persist()
  if (uploaded[id] && userId) deleteRow('cooking_sessions', { user_id: userId, recipe_id: id }).catch(() => {})
}
/** Fusionne avec ce qui vient des autres appareils de la même personne : le plus récent gagne. */
export function reconcile(rows: CookingSessionRow[]) {
  const s = { ...get().sessions }, up = { ...get().uploaded }
  let changed = false
  for (const r of rows) {
    up[r.recipe_id] = true
    if (r.state?.recipeId && (!s[r.recipe_id] || r.state.updatedAt > s[r.recipe_id].updatedAt)) { s[r.recipe_id] = r.state; changed = true }
  }
  for (const id of Object.keys(s)) if (up[id] && !timers.has(id) && !rows.some((r) => r.recipe_id === id)) { delete s[id]; delete up[id]; changed = true } // terminée ailleurs
  useCook.setState({ uploaded: up, ...(changed ? { sessions: s } : {}) })
  persist()
}

export function changeTimer(recipeId: string, timerId: string, fn: (t: Timer, now: number) => Timer) {
  updateSession(recipeId, (s) => ({ timers: s.timers.map((t) => (t.id === timerId ? fn(t, Date.now()) : t)) }))
}
export const addTimer = (r: Recipe, label: string, minutes: number) =>
  updateSession(r.id, (s) => ({ timers: [...s.timers, T.start(T.newTimer({ id: crypto.randomUUID(), recipeId: r.id, recipeTitle: r.title, label, durationMs: minutes * 60_000 }), Date.now())] }))
export const removeTimer = (recipeId: string, id: string) => updateSession(recipeId, (s) => ({ timers: s.timers.filter((t) => t.id !== id) }))
