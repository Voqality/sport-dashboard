/** Surveille tous les minuteurs, où que l'on soit dans l'application, et déclenche les alertes. */
import { BellRing, Pause, Play, RotateCcw, TimerIcon, Trash2 } from 'lucide-react'
import { useEffect, useState } from 'react'
import { Link, useLocation } from 'react-router'
import { useShallow } from 'zustand/react/shallow'
import type { Timer } from '../../types'
import { Button, cx, IconButton } from '../../components/ui'
import { formatClock } from '../../lib/format'
import * as T from '../../lib/timers'
import { changeTimer, removeTimer, updateSession, useCook } from './cookStore'

let audio: AudioContext | null = null
/** À appeler depuis un appui : les navigateurs n'autorisent le son qu'après un geste. */
export function unlockSound() {
  try { audio ??= new AudioContext(); void audio.resume() } catch { /* pas de son : l'alerte visuelle reste */ }
  if ('Notification' in window && Notification.permission === 'default') void Notification.requestPermission()
}
function beep() {
  if (!audio) return
  void audio.resume()
  for (const [i, f] of [880, 1175, 880, 1175].entries()) {
    const o = audio.createOscillator(), g = audio.createGain(), t = audio.currentTime + i * 0.22
    o.frequency.value = f; g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(0.5, t + 0.02); g.gain.exponentialRampToValueAtTime(0.0001, t + 0.2)
    o.connect(g).connect(audio.destination); o.start(t); o.stop(t + 0.21)
  }
}
async function notify(t: Timer) {
  if (!('Notification' in window) || Notification.permission !== 'granted' || !document.hidden) return
  const reg = await navigator.serviceWorker?.getRegistration()
  const o = { body: t.recipeTitle, tag: t.id, icon: '/icon-192.png', requireInteraction: true }
  if (reg) void reg.showNotification(`${t.label} : c’est prêt !`, o); else new Notification(`${t.label} : c’est prêt !`, o)
}

/** Heure courante, rafraîchie seulement si un minuteur tourne. */
export function useNow(active: boolean) {
  const [now, setNow] = useState(Date.now())
  useEffect(() => {
    if (!active) return
    const up = () => setNow(Date.now())
    up()
    const i = setInterval(up, 250)
    document.addEventListener('visibilitychange', up)
    return () => { clearInterval(i); document.removeEventListener('visibilitychange', up) }
  }, [active])
  return now
}
export const useTimers = () => useCook(useShallow((s) => Object.values(s.sessions).flatMap((x) => x.timers)))

export function TimerEngine() {
  const timers = useTimers()
  const running = timers.some((t) => t.state === 'marche')
  const now = useNow(running)
  const { pathname } = useLocation()
  const ringing = timers.filter((t) => t.state === 'fini' && !t.acknowledged)
  const loud = ringing.some((t) => now - (t.endsAt ?? 0) < 120_000)

  useEffect(() => {
    if (!running) return
    const at = Date.now()
    for (const s of Object.values(useCook.getState().sessions)) {
      const next = T.tick(s.timers, at)
      if (next === s.timers) continue
      updateSession(s.recipeId, () => ({ timers: next }))
      next.filter((t, i) => t !== s.timers[i]).forEach((t) => void notify(t))
    }
  }, [now, running])
  useEffect(() => {
    if (!ringing.length || !loud) return
    const alert = () => { beep(); navigator.vibrate?.([300, 150, 300]) }
    alert()
    const i = setInterval(alert, 2500), stop = setTimeout(() => clearInterval(i), 60_000)
    const title = document.title
    document.title = '⏰ C’est prêt !'
    return () => { clearInterval(i); clearTimeout(stop); document.title = title }
  }, [ringing.length, loud])

  const active = timers.filter((t) => t.state === 'marche' || t.state === 'pause')
  return (
    <>
      {ringing.length > 0 && (
        <div role="alertdialog" aria-label="Minuteur terminé" className="no-print fixed inset-x-0 top-0 z-[90] space-y-2 bg-danger p-4 pt-[calc(env(safe-area-inset-top)+1rem)] text-paper shadow-xl">
          {ringing.map((t) => (
            <div key={t.id} className="mx-auto flex max-w-2xl items-center gap-3">
              <BellRing className="ring-now shrink-0" /><p className="min-w-0 grow text-lg"><strong>{t.label}</strong> : c’est prêt !<span className="block truncate text-sm opacity-85">{t.recipeTitle}</span></p>
              <Button className="border-transparent bg-paper text-ink" onClick={() => changeTimer(t.recipeId, t.id, (x) => ({ ...x, acknowledged: true }))}>Arrêter</Button>
            </div>
          ))}
        </div>
      )}
      {active.length > 0 && !pathname.startsWith('/cuisine/') && (
        <div className="no-print fixed right-3 bottom-[calc(env(safe-area-inset-bottom)+5.25rem)] z-40 flex flex-col items-end gap-2 lg:bottom-5">
          {active.map((t) => <Link key={t.id} to={`/cuisine/${t.recipeId}`} className="flex items-center gap-2 rounded-full bg-ink px-4 py-2.5 text-paper shadow-lg"><TimerIcon size={16} /><span className="max-w-36 truncate text-sm">{t.label}</span><b className="tabular-nums">{formatClock(T.remaining(t, now))}</b></Link>)}
        </div>
      )}
    </>
  )
}

export function TimerRow({ timer: t, removable }: { timer: Timer; removable?: boolean }) {
  const now = useNow(t.state === 'marche')
  const left = T.remaining(t, now)
  const run = (fn: typeof T.start) => changeTimer(t.recipeId, t.id, fn)
  return (
    <div data-timer={t.label} className={cx('relative flex items-center gap-2 overflow-hidden rounded-2xl p-3 pl-5', t.state === 'fini' ? 'bg-warn-bg text-warn' : 'bg-sand')}>
      <span className="absolute inset-y-0 left-0 bg-sage/25 transition-[width]" style={{ width: `${100 - (left / t.durationMs) * 100}%` }} />
      <div className="relative min-w-0 grow"><p className="truncate text-sm">{t.label}</p><p role="timer" className="text-3xl font-semibold tabular-nums">{t.state === 'fini' ? 'Terminé' : formatClock(left)}</p></div>
      {t.state === 'marche'
        ? <button type="button" className="relative grid size-14 place-items-center rounded-full bg-ink text-paper" aria-label={`Pause ${t.label}`} onClick={() => run(T.pause)}><Pause /></button>
        : <button type="button" className="relative grid size-14 place-items-center rounded-full bg-accent text-on-accent" aria-label={`${t.state === 'pause' ? 'Reprendre' : 'Démarrer'} ${t.label}`} onClick={() => { unlockSound(); run(T.start) }}><Play fill="currentColor" /></button>}
      <IconButton label={`Réinitialiser ${t.label}`} className="relative" onClick={() => run(T.reset)}><RotateCcw size={20} /></IconButton>
      {removable && <IconButton label={`Supprimer ${t.label}`} className="relative" onClick={() => removeTimer(t.recipeId, t.id)}><Trash2 size={18} /></IconButton>}
    </div>
  )
}
