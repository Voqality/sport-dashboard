import { Leaf, Plus, X } from 'lucide-react'
import { useMemo, useState } from 'react'
import { Link } from 'react-router'
import { attempt, Button, Chip, PageTitle, Picture } from '../../components/ui'
import { deleteRow, setPrefs, upsertRow, useMe, useRecipes, useRows } from '../../data/hooks'
import { parseIngredient } from '../../lib/importParser'
import { matchPantry, STAPLES, type PantryMatch } from '../../lib/pantry'
import { uid } from '../../lib/recipe'
import { formatIngredient } from '../../lib/units'

export default function PantryPage() {
  const me = useMe(), items = useRows('pantry_items'), all = useRecipes()
  const [text, setText] = useState('')
  const staples = useMemo(() => me.prefs.staples ?? [], [me.prefs.staples])
  const results = useMemo(() => (items.length ? matchPantry(all.filter((r) => !r.archived_at), items, staples) : []), [all, items, staples])
  const add = (t = text) => { const list = t.split(/[\n;]+|,(?!\d)/).map((x) => x.trim()).filter(Boolean).map(parseIngredient); setText(''); void attempt(async () => { for (const i of list) if (i.name) await upsertRow('pantry_items', { id: uid(), user_id: me.id, name: i.name, quantity: i.quantity, unit: i.unit }) }) }
  const ready = results.filter((r) => r.feasible), almost = results.filter((r) => !r.feasible && r.missing.length + r.insufficient.length <= 3), far = results.filter((r) => !r.feasible && r.missing.length + r.insufficient.length > 3).slice(0, 12)
  return (
    <>
      <PageTitle sub="Dites ce qu’il vous reste, le carnet cherche quoi en faire.">Anti-gaspillage</PageTitle>
      <div className="grid items-start gap-8 lg:grid-cols-[22rem_1fr]">
        <section className="space-y-5 rounded-[2rem] bg-sand p-5">
          <form className="flex gap-2" onSubmit={(e) => { e.preventDefault(); if (text.trim()) add() }}><input aria-label="Aliment disponible" className="field" value={text} onChange={(e) => setText(e.target.value)} onPaste={(e) => { const t = e.clipboardData.getData('text'); if (t.includes('\n')) { e.preventDefault(); add(t) } }} placeholder="2 courgettes" /><Button type="submit" variant="primary" aria-label="Ajouter l’aliment"><Plus size={18} /></Button></form>
          {items.length > 0 && <ul className="space-y-1.5">{items.map((i) => <li key={i.id} className="flex min-h-12 items-center justify-between rounded-xl bg-card pl-4">{formatIngredient(i.name, i.quantity, i.unit)}<button type="button" aria-label={`Retirer ${i.name}`} className="grid size-11 place-items-center" onClick={() => attempt(() => deleteRow('pantry_items', { id: i.id }))}><X size={17} /></button></li>)}</ul>}
          <div><p className="mb-2 text-sm font-medium">J’en ai toujours</p><div className="flex flex-wrap gap-1.5">{STAPLES.map((s) => { const on = staples.includes(s); return <Chip key={s} active={on} onClick={() => attempt(() => setPrefs(me, { staples: on ? staples.filter((x) => x !== s) : [...staples, s] }))}>{s}</Chip> })}</div></div>
        </section>
        <div className="space-y-10">
          {!results.length && <div className="py-10 text-center text-muted"><Leaf className="mx-auto mb-3" /><p>{items.length ? 'Aucune recette du carnet n’utilise ces aliments.' : 'Ajoutez un premier aliment pour voir des idées.'}</p></div>}
          <Group title="Réalisables maintenant" list={ready} /><Group title="Il manque peu de choses" list={almost} /><Group title="Utilisent une partie de vos aliments" list={far} />
        </div>
      </div>
    </>
  )
}
function Group({ title, list }: { title: string; list: PantryMatch[] }) {
  if (!list.length) return null
  return <section aria-label={title}><h2 className="mb-3 text-2xl">{title}</h2><ul className="space-y-3">{list.map((m) => (
    <li key={m.recipe.id} className="relative flex gap-4 rounded-3xl bg-card p-3"><span className="size-24 shrink-0 overflow-hidden rounded-2xl"><Picture path={m.recipe.photos[0]?.thumb_path} alt="" /></span>
      <div className="min-w-0 grow py-1"><h3 className="text-lg"><Link to={`/recettes/${m.recipe.id}`} className="after:absolute after:inset-0">{m.recipe.title}</Link></h3>
        <div className="mt-1.5 flex items-center gap-2"><span className="h-1.5 w-24 overflow-hidden rounded-full bg-sand"><span className="block h-full bg-accent" style={{ width: `${m.percent}%` }} /></span><span className="text-sm text-muted">{m.percent} %</span></div>
        {m.missing.length > 0 && <p className="mt-1 text-sm">Manque : {m.missing.join(', ')}</p>}{m.insufficient.length > 0 && <p className="mt-1 text-sm">Pas assez de : {m.insufficient.join(', ')}</p>}{m.unverified.length > 0 && <p className="mt-1 text-sm text-warn">Quantité à vérifier : {m.unverified.join(', ')}</p>}</div></li>
  ))}</ul></section>
}
