import { ChevronLeft, ChevronRight, Plus, ShoppingBasket } from 'lucide-react'
import { useState } from 'react'
import { Link } from 'react-router'
import { attempt, btn, Button, Chip, cx, Field, IconButton, PageTitle, Picture, Sheet, Stepper } from '../../components/ui'
import { deleteRow, updateRow, upsertRow, useMe, useRecipes, useRows, useSearchIndex } from '../../data/hooks'
import { isoDay } from '../../lib/format'
import { uid } from '../../lib/recipe'
import { search } from '../../lib/search'
import type { Meal } from '../../types'
import { AddToShopping, type Selection } from '../shopping/AddToShopping'
import { SLOTS } from './AddToPlan'

const monday = (d: Date) => { const x = new Date(d.getFullYear(), d.getMonth(), d.getDate()); x.setDate(x.getDate() - ((x.getDay() + 6) % 7)); return x }
const plus = (d: Date, n: number) => new Date(d.getFullYear(), d.getMonth(), d.getDate() + n)

export default function PlanningPage() {
  const me = useMe()
  const [week, setWeek] = useState(() => monday(new Date()))
  const meals = useRows('meal_plan'), recipes = new Map(useRecipes().map((r) => [r.id, r]))
  const [edit, setEdit] = useState<Partial<Meal> | null>(null), [shop, setShop] = useState(false)
  const days = Array.from({ length: 7 }, (_, i) => plus(week, i)), today = isoDay(new Date())
  const inWeek = meals.filter((m) => m.day >= isoDay(days[0]) && m.day <= isoDay(days[6]))
  const selection: Selection[] = inWeek.flatMap((m) => { const recipe = recipes.get(m.recipe_id ?? ''); return recipe ? [{ recipe, servings: m.servings }] : [] })
  const label = `${days[0].toLocaleDateString('fr-FR', { day: 'numeric', month: days[0].getMonth() === days[6].getMonth() ? undefined : 'short' })} au ${days[6].toLocaleDateString('fr-FR', { day: 'numeric', month: 'long' })}`
  return (
    <>
      <PageTitle actions={me.canEdit && <Button disabled={!selection.length} onClick={() => setShop(true)}><ShoppingBasket size={18} />Faire la liste de courses</Button>}>Planning</PageTitle>
      <div className="mb-5 flex items-center gap-1"><IconButton label="Semaine précédente" onClick={() => setWeek(plus(week, -7))}><ChevronLeft /></IconButton><p className="min-w-44 text-center text-lg font-medium">Du {label}</p><IconButton label="Semaine suivante" onClick={() => setWeek(plus(week, 7))}><ChevronRight /></IconButton>{isoDay(week) !== isoDay(monday(new Date())) && <Button size="sm" onClick={() => setWeek(monday(new Date()))}>Cette semaine</Button>}</div>
      <ol className="grid gap-3 xl:grid-cols-7">{days.map((d) => { const day = isoDay(d); return (
        <li key={day} className={cx('rounded-3xl p-4 xl:p-3', day === today ? 'bg-sage-soft' : 'bg-card')}>
          <h2 className="mb-2 text-lg capitalize">{d.toLocaleDateString('fr-FR', { weekday: 'long' })} <span className="text-muted">{d.getDate()}</span></h2>
          <div className="grid grid-cols-2 gap-3 xl:grid-cols-1">{SLOTS.map(([slot, name]) => <section key={slot} aria-label={`${d.toLocaleDateString('fr-FR', { weekday: 'long' })} ${name}`}><h3 className="mb-1 font-sans text-sm text-muted">{name}</h3><ul className="space-y-1.5">
            {inWeek.filter((m) => m.day === day && m.slot === slot).map((m) => { const r = recipes.get(m.recipe_id ?? ''); return <li key={m.id}><button type="button" onClick={() => setEdit(m)} className="flex min-h-12 w-full items-center gap-2 overflow-hidden rounded-xl border border-line bg-paper pr-2 text-left text-sm">{r && <span className="size-12 shrink-0"><Picture path={r.photos[0]?.thumb_path} alt="" /></span>}<span className={cx('line-clamp-2 grow', !r && 'pl-3')}>{r?.title ?? (m.label || 'Recette supprimée')}</span></button></li> })}
            {me.canEdit && <li><button type="button" aria-label={`Ajouter un repas ${d.toLocaleDateString('fr-FR', { weekday: 'long' })} ${name.toLowerCase()}`} onClick={() => setEdit({ day, slot })} className="grid min-h-11 w-full place-items-center rounded-xl border border-dashed border-line text-muted hover:bg-sand"><Plus size={18} /></button></li>}
          </ul></section>)}</div>
        </li>) })}</ol>
      {edit && <MealSheet meal={edit} days={days} onClose={() => setEdit(null)} canEdit={me.canEdit} />}
      <AddToShopping open={shop} onClose={() => setShop(false)} selection={selection} />
    </>
  )
}

/** Ajouter, modifier, déplacer (jour et moment) ou supprimer un repas. */
function MealSheet({ meal, days, onClose, canEdit }: { meal: Partial<Meal>; days: Date[]; onClose: () => void; canEdit: boolean }) {
  const recipes = useRecipes().filter((r) => !r.archived_at || r.id === meal.recipe_id), index = useSearchIndex(recipes), settings = useRows('app_settings')[0]
  const [m, setM] = useState(meal), [q, setQ] = useState('')
  const recipe = recipes.find((r) => r.id === m.recipe_id)
  const servings = m.servings ?? recipe?.servings ?? settings?.default_servings ?? 4
  const save = async (p: Partial<Meal> = {}) => {
    const x = { ...m, ...p }, row = { day: x.day!, slot: x.slot!, recipe_id: x.recipe_id ?? null, label: x.recipe_id ? '' : (x.label ?? '').trim(), servings: x.servings ?? servings }
    if (await attempt(() => m.id ? updateRow('meal_plan', { id: m.id }, row) : upsertRow('meal_plan', { id: uid(), ...row }))) onClose()
  }
  const list = (q.trim() ? search(index, q).map((h) => h.recipe) : [...recipes].sort((a, b) => a.title.localeCompare(b.title, 'fr'))).slice(0, 30)
  if (!canEdit) return <Sheet open onClose={onClose} title={recipe?.title ?? m.label ?? ''}>{recipe && <Link className={btn('primary')} to={`/recettes/${recipe.id}`}>Voir la recette</Link>}</Sheet>
  return (
    <Sheet open onClose={onClose} title={m.id ? 'Modifier le repas' : 'Ajouter un repas'} footer={(m.id || recipe || m.label) && <>{m.id && <Button className="mr-auto" onClick={async () => { if (await attempt(() => deleteRow('meal_plan', { id: m.id }), 'Repas retiré')) onClose() }}>Retirer</Button>}<Button variant="primary" disabled={!recipe && !m.label?.trim()} onClick={() => save()}>Enregistrer</Button></>}>
      <div className="space-y-5">
        <div className="space-y-2"><p className="text-sm font-medium">Quand</p><div className="no-scrollbar -mx-6 flex gap-2 overflow-x-auto px-6">{days.map((d) => <Chip key={+d} active={m.day === isoDay(d)} onClick={() => setM({ ...m, day: isoDay(d) })}>{d.toLocaleDateString('fr-FR', { weekday: 'short', day: 'numeric' })}</Chip>)}</div><div className="flex gap-2">{SLOTS.map(([v, l]) => <Chip key={v} active={m.slot === v} onClick={() => setM({ ...m, slot: v })}>{l}</Chip>)}</div></div>
        {recipe ? <div className="flex items-center gap-3 rounded-2xl bg-sage-soft p-3"><span className="size-14 shrink-0 overflow-hidden rounded-xl"><Picture path={recipe.photos[0]?.thumb_path} alt="" /></span><Link to={`/recettes/${recipe.id}`} className="grow underline underline-offset-4">{recipe.title}</Link><Button size="sm" onClick={() => setM({ ...m, recipe_id: null })}>Changer</Button></div> : <>
          <Field label="Choisir une recette"><input className="field" value={q} onChange={(e) => setQ(e.target.value)} placeholder="Nom ou ingrédient" /></Field>
          <ul className="max-h-72 space-y-1 overflow-y-auto">{list.map((r) => <li key={r.id}><button type="button" onClick={() => setM({ ...m, recipe_id: r.id, servings: m.servings ?? r.servings })} className="flex min-h-14 w-full items-center gap-3 rounded-xl p-1.5 text-left hover:bg-sand"><span className="size-11 shrink-0 overflow-hidden rounded-lg"><Picture path={r.photos[0]?.thumb_path} alt="" /></span>{r.title}</button></li>)}</ul>
          <Field label="Ou un repas libre"><input className="field" maxLength={120} value={m.label ?? ''} onChange={(e) => setM({ ...m, label: e.target.value })} placeholder="Restes, restaurant…" /></Field></>}
        {recipe && <div className="flex items-center justify-between">Personnes<Stepper label="Personnes" value={servings} onChange={(v) => setM({ ...m, servings: v })} /></div>}
      </div>
    </Sheet>
  )
}
