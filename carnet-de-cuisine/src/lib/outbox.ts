/**
 * File d'attente des modifications.
 * Chaque changement est d'abord écrit sur l'appareil (IndexedDB), puis envoyé dans l'ordre.
 * Il n'en sort que lorsque le serveur l'a confirmé : une coupure ne perd rien, un refus est affiché.
 * Une entrée par clé : deux onglets ouverts ne s'écrasent pas.
 */
import { createStore, del, entries, set, type UseStore } from 'idb-keyval'
import { create } from 'zustand'
import type { RecipeContent } from '../types'
import { friendly, isTransient, supabase } from './supabase'
import { uid } from './recipe'

type Row = Record<string, unknown>
interface Base { id: string; at: number; userId: string; status: 'attente' | 'refus' | 'conflit'; error?: string }
export type TableOp = Base & ({ kind: 'upsert'; table: string; row: Row; onConflict: string } | { kind: 'update'; table: string; match: Row; row: Row } | { kind: 'delete'; table: string; match: Row })
export type RecipeOp = Base & { kind: 'recipe'; recipe: RecipeContent; base: RecipeContent | null; version: number | null; summary: string }
export type Op = TableOp | RecipeOp
type NewOp = Op extends infer O ? (O extends Op ? Omit<O, 'id' | 'at' | 'userId' | 'status'> : never) : never

let store: UseStore | null = null
const db = () => (store ??= createStore('carnet-attente', 'ops'))
const sort = (l: Op[]) => l.sort((a, b) => a.at - b.at)

interface State { ops: Op[]; userId: string | null; flushing: boolean }
export const useOutbox = create<State>(() => ({ ops: [], userId: null, flushing: false }))
export const pendingOps = () => useOutbox.getState().ops

/** Appelé après un envoi : la couche de données relit ce qui a changé. */
let onSettled: (tables: Set<string>) => void = () => {}
let onProblem: (op: Op) => void = () => {}
export function configureOutbox(settled: typeof onSettled, problem: typeof onProblem) { onSettled = settled; onProblem = problem }

async function reload() {
  const { userId } = useOutbox.getState()
  const all = (await entries<string, Op>(db())).map(([, v]) => v).filter((o) => o.userId === userId)
  useOutbox.setState({ ops: sort(all) })
}
export async function openOutbox(userId: string | null) {
  useOutbox.setState({ userId, ops: [] })
  if (userId) { await reload(); void flush() }
}

let last = 0
/** `id` : à fournir si un premier envoi a déjà été tenté, pour que le serveur reconnaisse le renvoi. */
export async function enqueue(op: NewOp, id = uid()): Promise<Op> {
  const { userId } = useOutbox.getState()
  if (!userId) throw new Error('Reconnectez-vous pour enregistrer.')
  last = Math.max(Date.now(), last + 1) // ordre strict, même dans la même milliseconde
  const full = { ...op, id, at: last, userId, status: 'attente' } as Op
  // une valeur plus récente pour la même ligne rend l'ancienne inutile (ex. progression du Mode Cuisine)
  const stale = pendingOps().filter((o) => o.status === 'attente' && o.kind === 'upsert' && full.kind === 'upsert' && o.table === full.table &&
    full.onConflict.split(',').every((k) => o.row[k] === full.row[k]) && Object.keys(o.row).every((k) => k in full.row))
  useOutbox.setState((s) => ({ ops: [...s.ops.filter((o) => !stale.includes(o)), full] }))
  try { await set(full.id, full, db()) } catch { throw new Error('Le stockage de cet appareil est plein ou bloqué : la modification n’a pas pu être mise en attente.') }
  for (const o of stale) await del(o.id, db())
  void flush()
  return full
}
export async function dropOp(id: string) {
  await del(id, db())
  useOutbox.setState((s) => ({ ops: s.ops.filter((o) => o.id !== id) }))
}
async function patch(op: Op, p: Partial<Base>) {
  const next = { ...op, ...p } as Op
  await set(op.id, next, db())
  useOutbox.setState((s) => ({ ops: s.ops.map((o) => (o.id === op.id ? next : o)) }))
  return next
}
export async function retryOp(op: Op) { await patch(op, { status: 'attente', error: undefined }); void flush() }

function filterBy<T extends { eq(k: string, v: unknown): T }>(q: T, match: Row): T {
  return Object.entries(match).reduce((a, [k, v]) => a.eq(k, v), q)
}

async function send(op: Op): Promise<{ error: { message: string } | null; status: number; conflict?: boolean }> {
  switch (op.kind) {
    case 'upsert': return supabase.from(op.table).upsert(op.row, { onConflict: op.onConflict })
    case 'update': return filterBy(supabase.from(op.table).update(op.row) as never, op.match) as never
    case 'delete': return filterBy(supabase.from(op.table).delete() as never, op.match) as never
    case 'recipe': {
      const r = await supabase.rpc('save_recipe', { p_recipe: op.recipe, p_expected_version: op.version, p_mutation_id: op.id, p_summary: op.summary })
      return { error: r.error, status: r.status, conflict: r.data?.status === 'conflict' }
    }
  }
}
const tableOf = (o: Op) => (o.kind === 'recipe' ? 'recipes' : o.table)

let running: Promise<void> | null = null
let again = false
export function flush(): Promise<void> {
  if (running) { again = true; return running }
  running = (async () => {
    do { again = false; await locked(drain) } while (again)
  })().catch(() => {}).finally(() => { running = null; useOutbox.setState({ flushing: false }) })
  return running
}
/** Un seul onglet envoie à la fois. */
const locked = (fn: () => Promise<void>) => (navigator.locks ? navigator.locks.request('carnet-envoi', fn) as Promise<void> : fn())

async function drain() {
  await reload()
  const touched = new Set<string>()
  useOutbox.setState({ flushing: true })
  // une recette en conflit bloque ses propres enregistrements suivants, pas le reste
  const blocked = new Set(pendingOps().filter((o) => o.kind === 'recipe' && o.status !== 'attente').map((o) => (o as RecipeOp).recipe.id))
  for (const op of pendingOps().filter((o) => o.status === 'attente')) {
    if (op.kind === 'recipe' && blocked.has(op.recipe.id)) continue
    let r: Awaited<ReturnType<typeof send>>
    try { r = await send(op) } catch (e) { r = { error: e as Error, status: 0 } }
    if (r.error && isTransient(r.error, r.status || undefined)) {
      if (r.status === 401) await supabase.auth.refreshSession()
      break
    }
    if (r.conflict || r.error) {
      const bad = await patch(op, r.conflict ? { status: 'conflit' } : { status: 'refus', error: friendly(r.error) })
      if (op.kind === 'recipe') blocked.add(op.recipe.id)
      onProblem(bad)
    } else await dropOp(op.id)
    touched.add(tableOf(op))
  }
  if (touched.size) onSettled(touched)
}

/** Rejoue les modifications en attente par-dessus des données fraîches. */
export function overlay<T extends object>(table: string, rows: T[]): T[] {
  let out = rows as Row[]
  for (const o of pendingOps()) {
    if (o.kind === 'recipe' || o.table !== table || o.status !== 'attente') continue
    if (o.kind === 'upsert') {
      const keys = o.onConflict.split(','), i = out.findIndex((r) => keys.every((k) => r[k] === o.row[k]))
      out = i < 0 ? [...out, o.row] : out.map((r, j) => (j === i ? { ...r, ...o.row } : r))
    } else {
      const hit = (r: Row) => Object.entries(o.match).every(([k, v]) => r[k] === v)
      out = o.kind === 'delete' ? out.filter((r) => !hit(r)) : out.map((r) => (hit(r) ? { ...r, ...o.row } : r))
    }
  }
  return out as T[]
}

export function startFlushTriggers() {
  const go = () => void flush()
  window.addEventListener('online', go)
  document.addEventListener('visibilitychange', () => { if (!document.hidden) go() })
  // « online » n'est pas fiable partout : on réessaie tant qu'il reste quelque chose
  setInterval(() => { if (pendingOps().some((o) => o.status === 'attente')) go() }, 15_000)
}
