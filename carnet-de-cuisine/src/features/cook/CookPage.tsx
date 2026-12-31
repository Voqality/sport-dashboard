/** Mode Cuisine : une étape à la fois, commandes sous le pouce, écran maintenu allumé. */
import { ArrowLeft, ArrowRight, Check, ListChecks, Plus, Settings2, TimerIcon, Users, X } from 'lucide-react'
import { useEffect, useMemo, useRef, useState } from 'react'
import { Link, useNavigate, useParams } from 'react-router'
import { attempt, btn, Button, cx, Empty, Field, IconButton, Loading, NumberInput, Picture, Sheet, Stars, Stepper, Switch } from '../../components/ui'
import { setPrefs, upsertRow, useCatalogQuery, useMe, useRecipe, useUserData } from '../../data/hooks'
import { formatMinutes, isoDay } from '../../lib/format'
import { formatIngredient, scaled } from '../../lib/units'
import { uid } from '../../lib/recipe'
import * as T from '../../lib/timers'
import type { Recipe } from '../../types'
import { addTimer, endSession, startSession, updateSession, useCook } from './cookStore'
import { TimerRow, unlockSound, useTimers } from './TimerEngine'

/** Empêche la mise en veille quand le navigateur le permet. */
function useWakeLock(on: boolean) {
  useEffect(() => {
    if (!on || !('wakeLock' in navigator)) return
    let lock: WakeLockSentinel | null = null, dead = false
    const ask = () => { if (!document.hidden) navigator.wakeLock.request('screen').then((l) => { if (dead) void l.release(); else lock = l }).catch(() => {}) }
    ask()
    document.addEventListener('visibilitychange', ask) // le verrou est perdu à chaque passage en arrière-plan
    return () => { dead = true; document.removeEventListener('visibilitychange', ask); void lock?.release() }
  }, [on])
}

export default function CookPage() {
  const { id } = useParams()
  const recipe = useRecipe(id)
  const { isPending } = useCatalogQuery()
  if (!recipe) return isPending ? <Loading /> : <Empty title="Recette introuvable"><Link to="/recettes" className={btn('primary')}>Voir les recettes</Link></Empty>
  return <Cook key={recipe.id} recipe={recipe} />
}

function Cook({ recipe: r }: { recipe: Recipe }) {
  const nav = useNavigate()
  const me = useMe()
  const { overrides } = useUserData(r.id)
  const session = useCook((s) => s.sessions[r.id])
  const [panel, setPanel] = useState<null | 'etapes' | 'minuteurs' | 'options' | 'ingredients'>(null)
  const [resumed, setResumed] = useState(!session) // une session existait déjà ? on propose de reprendre
  const [finished, setFinished] = useState(false)
  const params = useMemo(() => new URLSearchParams(location.search), [])
  const p = { big: me.prefs.cookBig ?? false, dark: me.prefs.cookDark ?? false, awake: me.prefs.keepAwake ?? true, steps: me.prefs.showRemainingSteps ?? true, time: me.prefs.showRemainingTime ?? true, tools: me.prefs.showEquipment ?? true }
  const servings = Math.max(1, Number(params.get('personnes')) || r.servings)
  useEffect(() => { if (!useCook.getState().sessions[r.id] && !finished) startSession(r, servings) }, [r, servings, finished, session])
  useWakeLock(p.awake)
  const running = useTimers().filter((t) => t.state === 'marche' || t.state === 'pause')
  const top = useRef<HTMLDivElement>(null)
  const step = session?.step ?? 0
  useEffect(() => { top.current?.scrollTo({ top: 0 }) }, [step])

  if (finished) return <Shell dark={p.dark}><Finish recipe={r} servings={session?.servings ?? servings} onRestart={() => { startSession(r, servings); setFinished(false) }} /></Shell>
  if (!session) return <Loading />

  const n = r.steps.length
  const done = r.steps.filter((s) => session.done.includes(s.id)).length
  const percent = n ? Math.round((done / n) * 100) : 0
  const go = (i: number) => { updateSession(r.id, () => ({ step: Math.max(0, Math.min(n, i)) })); setPanel(null) }
  const current = step > 0 ? r.steps[step - 1] : null
  const finish = () => setFinished(true)
  const complete = () => {
    if (!current) return go(1)
    updateSession(r.id, (s) => ({ done: [...new Set([...s.done, current.id])], step: Math.min(n, step + 1) }))
    if (step === n) finish()
  }
  const left = r.steps.slice(Math.max(0, step - 1)).filter((s) => !session.done.includes(s.id))
  const leftMin = left.reduce((a, s) => a + (s.duration_minutes ?? 0), 0)
  const checked = r.ingredients.filter((i) => session.checked.includes(i.id)).length

  if (!resumed && (session.step > 0 || session.checked.length > 0 || session.timers.some((t) => t.state !== 'pret'))) return (
    <Shell dark={p.dark}><div className="m-auto max-w-md space-y-6 p-6 text-center">
      <h1 className="text-3xl">Reprendre où vous en étiez ?</h1>
      <p className="text-lg text-muted">{r.title} : {session.step ? `étape ${session.step} sur ${n}` : 'mise en place'}, pour {session.servings} personne{session.servings > 1 ? 's' : ''}.</p>
      <div className="flex flex-col gap-3"><Button variant="primary" size="lg" onClick={() => setResumed(true)}>Reprendre</Button><Button size="lg" onClick={() => { startSession(r, servings); setResumed(true) }}>Recommencer du début</Button><Button variant="ghost" onClick={() => nav(`/recettes/${r.id}`)}>Retour à la fiche</Button></div>
    </div></Shell>
  )

  const checklist = (
    <ul className="space-y-2.5">
      {r.ingredients.map((i) => {
        const on = session.checked.includes(i.id)
        return <li key={i.id}><button type="button" role="checkbox" aria-checked={on} onClick={() => updateSession(r.id, (s) => ({ checked: on ? s.checked.filter((x) => x !== i.id) : [...s.checked, i.id] }))}
          className={cx('flex min-h-15 w-full items-center gap-4 rounded-2xl border px-4 py-3 text-left text-xl transition-colors', on ? 'border-transparent bg-sage-soft' : 'border-line bg-card')}>
          <span className={cx('grid size-8 shrink-0 place-items-center rounded-full border-2', on ? 'border-accent bg-accent text-on-accent' : 'border-sage')}>{on && <Check size={18} strokeWidth={3} />}</span>
          <span className={cx(on && 'line-through opacity-60')}>{formatIngredient(i.name, scaled(i.quantity, r.servings, session.servings, overrides[i.id]), i.unit)}{i.note && <small className="text-muted"> ({i.note})</small>}{i.optional && <small className="text-muted"> · facultatif</small>}</span>
        </button></li>
      })}
    </ul>
  )
  const people = <div className="flex flex-wrap items-center justify-between gap-3"><span className="text-lg">Nombre de personnes</span><Stepper label="Nombre de personnes" value={session.servings} onChange={(servings) => updateSession(r.id, () => ({ servings }))} /></div>
  const stepTimer = current && session.timers.find((t) => t.id === current.id)

  return (
    <Shell dark={p.dark}>
      <header className="shrink-0 px-4 pt-[calc(env(safe-area-inset-top)+0.6rem)]">
        <div className="flex items-center gap-2">
          <IconButton label="Quitter le Mode Cuisine" className="-ml-2 size-12" onClick={() => nav(`/recettes/${r.id}`)}><X /></IconButton>
          <div className="min-w-0 grow"><h1 className="truncate text-lg">{r.title}</h1><p className="flex items-center gap-1 text-sm text-muted"><Users size={13} />{session.servings} pers. · {percent} %</p></div>
          <IconButton label="Options" className="size-12" onClick={() => setPanel('options')}><Settings2 size={22} /></IconButton>
        </div>
        <div role="progressbar" aria-label="Progression" aria-valuenow={percent} aria-valuemin={0} aria-valuemax={100} className="mt-2 h-2 overflow-hidden rounded-full bg-sand"><div className="h-full rounded-full bg-accent transition-[width] duration-500" style={{ width: `${percent}%` }} /></div>
      </header>

      <div ref={top} className="grow overflow-y-auto overscroll-contain px-5 py-5">
        <div key={step} className="step-in mx-auto max-w-2xl">
          {!current ? (
            <div className="space-y-5">
              <h2 className={p.big ? 'text-4xl' : 'text-3xl'}>On rassemble les ingrédients</h2>
              {people}{checklist}
              {p.tools && r.equipment.length > 0 && <section className="pt-2"><h3 className="mb-2 text-xl">Ustensiles</h3><p className="text-lg">{r.equipment.join(', ')}</p></section>}
              {r.oven_temp && <p className="rounded-2xl bg-warn-bg px-4 py-3 text-lg text-warn">Four à prévoir : {r.oven_temp} °C</p>}
            </div>
          ) : (
            <div className="space-y-5">
              <p className="text-base font-semibold text-accent">Étape {step} sur {n}{session.done.includes(current.id) && ' · terminée'}</p>
              {current.title && <h2 className={p.big ? 'text-5xl' : 'text-3xl'}>{current.title}</h2>}
              {current.photo_path && <div className="aspect-video overflow-hidden rounded-3xl"><Picture path={current.photo_path} alt={`Étape ${step}`} /></div>}
              <p className={cx('whitespace-pre-line', p.big ? 'text-[2.1rem] leading-[1.35]' : 'text-2xl leading-[1.45]')}>{current.body}</p>
              {(current.temperature != null || (current.duration_minutes && !stepTimer)) && <p className="flex flex-wrap gap-2 text-lg">{current.temperature != null && <span className="rounded-full bg-warn-bg px-4 py-1.5 text-warn">{current.temperature} °C</span>}{!!current.duration_minutes && !stepTimer && <span className="rounded-full bg-sand px-4 py-1.5">{formatMinutes(current.duration_minutes)}</span>}</p>}
              {stepTimer && <TimerRow timer={stepTimer} />}
              {(p.steps || p.time) && <p className="text-muted">{[p.steps && (n - step > 0 ? `Encore ${n - step} étape${n - step > 1 ? 's' : ''} après celle-ci` : 'Dernière étape'), p.time && leftMin > 0 && `environ ${formatMinutes(leftMin)} restantes`].filter(Boolean).join(' · ')}</p>}
            </div>
          )}
        </div>
      </div>

      <footer className="shrink-0 border-t border-line bg-paper px-4 pt-3 pb-[calc(env(safe-area-inset-bottom)+0.75rem)]">
        <div className="mx-auto max-w-2xl space-y-3">
          <div className="flex gap-2">
            <button type="button" className={cx(btn('soft'), 'min-w-0 grow px-1.5! text-sm sm:text-base')} onClick={() => setPanel('ingredients')}><ListChecks size={18} />{checked}/{r.ingredients.length}<span className="sr-only"> ingrédients cochés</span></button>
            <button type="button" className={cx(btn(running.length ? 'primary' : 'soft'), 'min-w-0 grow px-1.5! text-sm sm:text-base')} onClick={() => setPanel('minuteurs')}><TimerIcon size={18} />Minuteurs{running.length > 0 && ` (${running.length})`}</button>
            <button type="button" className={cx(btn('soft'), 'min-w-0 grow px-1.5! text-sm sm:text-base')} onClick={() => setPanel('etapes')}>Étapes</button>
          </div>
          <div className="flex gap-2">
            <button type="button" aria-label="Étape précédente" disabled={step === 0} onClick={() => go(step - 1)} className={cx(btn('outline', 'lg'), 'w-14 shrink-0 px-0! sm:w-20', p.big && 'min-h-20')}><ArrowLeft /></button>
            <button type="button" onClick={complete} className={cx(btn('primary', 'lg'), 'min-w-0 grow px-2! leading-tight max-[420px]:text-base', p.big && 'min-h-20 text-xl')}>{!current ? 'Commencer' : <><Check />{step === n ? 'Terminer la recette' : 'Étape terminée'}</>}</button>
            <button type="button" aria-label="Étape suivante" disabled={step >= n} onClick={() => go(step + 1)} className={cx(btn('outline', 'lg'), 'w-14 shrink-0 px-0! sm:w-20', p.big && 'min-h-20')}><ArrowRight /></button>
          </div>
        </div>
      </footer>

      <Sheet open={panel === 'ingredients'} onClose={() => setPanel(null)} title="Ingrédients"><div className="space-y-4">{people}{checklist}</div></Sheet>
      <Sheet open={panel === 'etapes'} onClose={() => setPanel(null)} title="Aller à une étape">
        <ol className="space-y-2">
          <li><button type="button" onClick={() => go(0)} className={cx('min-h-14 w-full rounded-2xl px-4 py-3 text-left', step === 0 ? 'bg-sage-soft' : 'bg-card')}>Mise en place</button></li>
          {r.steps.map((s, i) => <li key={s.id}><button type="button" aria-current={step === i + 1 ? 'step' : undefined} onClick={() => go(i + 1)} className={cx('flex min-h-14 w-full items-center gap-3 rounded-2xl px-4 py-3 text-left', step === i + 1 ? 'bg-sage-soft' : 'bg-card')}><b className="w-6 shrink-0 tabular-nums">{i + 1}</b><span className="line-clamp-2 grow">{s.title || s.body}</span>{session.done.includes(s.id) && <Check size={20} className="shrink-0 text-accent" aria-label="terminée" />}</button></li>)}
        </ol>
      </Sheet>
      <Sheet open={panel === 'minuteurs'} onClose={() => setPanel(null)} title="Minuteurs"><Timers recipe={r} /></Sheet>
      <Sheet open={panel === 'options'} onClose={() => setPanel(null)} title="Options">
        <div className="divide-y divide-line">
          <Switch label="Mode sombre" checked={p.dark} onChange={(v) => setPrefs(me, { cookDark: v })} />
          <Switch label="Très grand texte et grands boutons" checked={p.big} onChange={(v) => setPrefs(me, { cookBig: v })} />
          <Switch label="Garder l’écran allumé" hint={'wakeLock' in navigator ? undefined : 'Non pris en charge par ce navigateur : réglez la mise en veille du téléphone.'} checked={p.awake && 'wakeLock' in navigator} onChange={(v) => setPrefs(me, { keepAwake: v })} />
          <Switch label="Afficher les étapes restantes" checked={p.steps} onChange={(v) => setPrefs(me, { showRemainingSteps: v })} />
          <Switch label="Afficher le temps restant" checked={p.time} onChange={(v) => setPrefs(me, { showRemainingTime: v })} />
          <Switch label="Afficher les ustensiles" checked={p.tools} onChange={(v) => setPrefs(me, { showEquipment: v })} />
        </div>
        <Button className="mt-5 w-full" onClick={() => { endSession(r.id); nav(`/recettes/${r.id}`) }}>Abandonner cette préparation</Button>
      </Sheet>
    </Shell>
  )
}

function Shell({ dark, children }: { dark: boolean; children: React.ReactNode }) {
  return <div className={cx(dark && 'dark')}><div className="fixed inset-0 z-50 flex flex-col bg-paper text-ink">{children}</div></div>
}

function Timers({ recipe }: { recipe: Recipe }) {
  const timers = useTimers()
  const [label, setLabel] = useState(''), [min, setMin] = useState<number | null>(null)
  return (
    <div className="space-y-5">
      {timers.length > 0 ? <div className="space-y-2">{timers.map((t) => <div key={t.id}>{t.recipeId !== recipe.id && <p className="mb-1 text-sm text-muted">{t.recipeTitle}</p>}<TimerRow timer={t} removable={t.state !== 'marche'} /></div>)}</div> : <p className="text-muted">Aucun minuteur pour l’instant.</p>}
      <form className="space-y-3 rounded-2xl bg-card p-4" onSubmit={(e) => { e.preventDefault(); if (!min) return; unlockSound(); addTimer(recipe, label.trim() || 'Minuteur', min); setLabel(''); setMin(null) }}>
        <div className="flex gap-3"><Field label="Nom" className="grow"><input className="field" value={label} onChange={(e) => setLabel(e.target.value)} placeholder="Cuisson, repos…" /></Field><Field label="Minutes" className="w-24"><NumberInput value={min} onChange={setMin} /></Field></div>
        <Button type="submit" variant="primary" className="w-full" disabled={!min}><Plus size={18} />Lancer ce minuteur</Button>
      </form>
      <p className="text-sm text-muted">Le temps reste exact même si l’écran s’éteint. Mais un site web ne peut pas sonner quand le téléphone l’a mis en veille ou fermé : gardez cette page affichée, ou doublez les cuissons longues avec l’horloge du téléphone.</p>
    </div>
  )
}

function Finish({ recipe: r, servings, onRestart }: { recipe: Recipe; servings: number; onRestart: () => void }) {
  const nav = useNavigate()
  const me = useMe()
  const { note, save } = useUserData(r.id)
  const [rating, setRating] = useState<number | null>(null), [comment, setComment] = useState(''), [date, setDate] = useState(isoDay(new Date())), [personal, setPersonal] = useState(note)
  const [saved, setSaved] = useState(false)
  const live = useTimers().filter((t) => t.recipeId === r.id && T.remaining(t, Date.now()) > 0 && t.state === 'marche')
  const store = () => attempt(async () => {
    await upsertRow('cook_logs', { id: uid(), user_id: me.id, recipe_id: r.id, cooked_at: date, servings, rating, comment: comment.trim() })
    if (personal !== note) await save({ note: personal })
    setSaved(true); endSession(r.id)
  }, 'Réalisation enregistrée')
  return (
    <div className="grow overflow-y-auto px-5 pt-[calc(env(safe-area-inset-top)+2.5rem)] pb-10"><div className="mx-auto max-w-lg space-y-6">
      <div className="text-center"><span className="mx-auto grid size-20 place-items-center rounded-full bg-sage-soft text-accent"><Check size={40} /></span><h1 className="mt-5 text-3xl">Bravo ! Ta recette est terminée.</h1><p className="mt-2 text-lg text-muted">{r.title}</p></div>
      {live.length > 0 && <div className="space-y-2">{live.map((t) => <TimerRow key={t.id} timer={t} />)}</div>}
      {!saved ? (
        <div className="space-y-4 rounded-3xl bg-card p-5">
          <div className="flex flex-col items-center"><p className="font-medium">Votre note</p><Stars value={rating} onChange={setRating} size={36} /></div>
          <Field label="Commentaire sur cette fois-ci"><textarea className="field" rows={2} value={comment} onChange={(e) => setComment(e.target.value)} placeholder="Un peu trop cuit, à refaire…" /></Field>
          <Field label="Note personnelle sur la recette" hint="Visible par vous seul, affichée sur la fiche."><textarea className="field" rows={2} value={personal} onChange={(e) => setPersonal(e.target.value)} /></Field>
          <Field label="Date"><input type="date" className="field" value={date} max={isoDay(new Date())} onChange={(e) => e.target.value && setDate(e.target.value)} /></Field>
          <Button variant="primary" size="lg" className="w-full" onClick={store}>Marquer comme réalisée</Button>
        </div>
      ) : <p className="rounded-2xl bg-sage-soft p-4 text-center">C’est noté dans « Mes recettes testées ».</p>}
      <div className="flex flex-col gap-2"><Button onClick={onRestart}>Recommencer</Button><Button variant="ghost" onClick={() => { endSession(r.id); nav(`/recettes/${r.id}`) }}>Retourner à la fiche</Button></div>
    </div></div>
  )
}
