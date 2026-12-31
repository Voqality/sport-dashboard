/**
 * Minuteurs fondés sur l'heure de fin et non sur un décompte : si le téléphone suspend
 * la page, le temps restant est exact dès son réveil.
 */
import type { Timer } from '../types'

export const newTimer = (t: Pick<Timer, 'id' | 'recipeId' | 'recipeTitle' | 'label' | 'durationMs'>): Timer =>
  ({ ...t, endsAt: null, remainingMs: t.durationMs, state: 'pret', acknowledged: false })
export const remaining = (t: Timer, now: number) => (t.state === 'marche' ? Math.max(0, t.endsAt! - now) : t.remainingMs)
export const start = (t: Timer, now: number): Timer =>
  t.state === 'marche' ? t : { ...t, state: 'marche', acknowledged: false, endsAt: now + (t.state === 'fini' ? t.durationMs : t.remainingMs) }
export const pause = (t: Timer, now: number): Timer =>
  t.state === 'marche' ? { ...t, state: 'pause', remainingMs: remaining(t, now), endsAt: null } : t
export const reset = (t: Timer): Timer => ({ ...t, state: 'pret', endsAt: null, remainingMs: t.durationMs, acknowledged: false })
/** Passe à « fini » les minuteurs échus. Renvoie le même tableau s'il n'y a rien à changer. */
export function tick(timers: Timer[], now: number): Timer[] {
  if (!timers.some((t) => t.state === 'marche' && t.endsAt! <= now)) return timers
  return timers.map((t) => (t.state === 'marche' && t.endsAt! <= now ? { ...t, state: 'fini', remainingMs: 0 } : t))
}
