import { Check, ListPlus, Pencil, Plus, ShoppingBasket, Trash2 } from 'lucide-react'
import { useEffect, useMemo, useState } from 'react'
import { useSearchParams } from 'react-router'
import { attempt, Button, Chip, confirmAsk, cx, Empty, Field, IconButton, PageTitle, Picture, Sheet, Stepper, Switch } from '../../components/ui'
import { deleteRow, updateRow, upsertRow, useMe, useRecipes, useRows } from '../../data/hooks'
import { plural } from '../../lib/format'
import { parseIngredient } from '../../lib/importParser'
import { uid } from '../../lib/recipe'
import { fold } from '../../lib/text'
import { AISLES, groupItems, guessAisle, type ShoppingLine } from '../../lib/shopping'
import { formatQuantity } from '../../lib/units'
import type { ShoppingList } from '../../types'
import { AddToShopping, type Selection } from './AddToShopping'

export default function ShoppingPage() {
  const me = useMe()
  const [q, setQ] = useSearchParams()
  const lists = [...useRows('shopping_lists')].sort((a, b) => (b.created_at ?? '~').localeCompare(a.created_at ?? '~'))
  const list = lists.find((l) => l.id === q.get('liste')) ?? lists[0]
  const [edit, setEdit] = useState<Partial<ShoppingList> | null>(null), [choose, setChoose] = useState(false)
  const open = (id: string) => setQ({ liste: id }, { replace: true })
  // La liste affichée est fixée dans l'adresse : si un autre membre crée une liste, l'écran ne change pas sous nos yeux.
  const shown = list?.id
  useEffect(() => { if (shown && q.get('liste') !== shown) setQ({ liste: shown }, { replace: true }) }, [shown, q, setQ])
  const save = async () => {
    const isNew = !edit!.id, id = edit!.id ?? uid(), row = { name: edit!.name!.trim(), is_shared: edit!.is_shared }
    if (await attempt(() => isNew ? upsertRow('shopping_lists', { id, owner_id: me.id, ...row }) : updateRow('shopping_lists', { id }, row))) { setEdit(null); open(id) }
  }
  const create = () => setEdit({ name: '', is_shared: true })
  const owner = list && me.canEdit && (list.owner_id === me.id || (list.is_shared && me.isAdmin))
  return (
    <div className="mx-auto max-w-3xl">
      <PageTitle actions={me.canEdit && <><Button onClick={() => setChoose(true)}><ListPlus size={18} />Depuis des recettes</Button>{lists.length > 0 && <Button onClick={create} aria-label="Nouvelle liste"><Plus size={18} /></Button>}</>}>Liste de courses</PageTitle>
      {lists.length > 1 && <div className="no-print no-scrollbar -mx-4 mb-5 flex gap-2 overflow-x-auto px-4">{lists.map((l) => <Chip key={l.id} active={l.id === list?.id} onClick={() => open(l.id)}>{l.name}</Chip>)}</div>}
      {!list ? <Empty icon={ShoppingBasket} title="Aucune liste"><p>Choisissez des recettes pour tout calculer, ou notez vos produits à la main.</p>{me.canEdit && <Button variant="primary" onClick={create}>Créer une liste</Button>}</Empty> : <>
        <div className="mb-4 flex items-center gap-1"><div className="grow"><h2 className="text-2xl">{list.name}</h2><p className="text-sm text-muted">{list.is_shared ? 'Partagée : tout le monde la voit en direct' : 'Personnelle : vous seul la voyez'}</p></div>
          {owner && <><IconButton label="Modifier la liste" onClick={() => setEdit(list)}><Pencil size={18} /></IconButton><IconButton label="Supprimer la liste" onClick={async () => { if (await confirmAsk({ title: 'Supprimer cette liste ?', text: `« ${list.name} » et ses produits seront supprimés${list.is_shared ? ' pour tout le monde' : ''}.`, confirm: 'Supprimer', danger: true })) await attempt(() => deleteRow('shopping_lists', { id: list.id }), 'Liste supprimée') }}><Trash2 size={18} /></IconButton></>}</div>
        <Items key={list.id} listId={list.id} canEdit={me.canEdit} />
      </>}
      <Sheet open={!!edit} onClose={() => setEdit(null)} title={edit?.id ? 'Modifier la liste' : 'Nouvelle liste'} footer={<Button variant="primary" disabled={!edit?.name?.trim()} onClick={save}>{edit?.id ? 'Enregistrer' : 'Créer'}</Button>}>{edit && <div className="space-y-3"><Field label="Nom"><input className="field" autoFocus maxLength={80} value={edit.name} onChange={(e) => setEdit({ ...edit, name: e.target.value })} placeholder="Courses de samedi" /></Field><Switch label="Partagée avec tout le monde" checked={!!edit.is_shared} onChange={(v) => setEdit({ ...edit, is_shared: v })} /></div>}</Sheet>
      {choose && <ChooseRecipes onClose={() => setChoose(false)} />}
    </div>
  )
}

function Items({ listId, canEdit }: { listId: string; canEdit: boolean }) {
  const rows = useRows('shopping_items'), recipes = useRecipes()
  const items = useMemo(() => rows.filter((i) => i.list_id === listId), [rows, listId])
  const lines = useMemo(() => groupItems(items), [items])
  const [text, setText] = useState(''), [detail, setDetail] = useState<ShoppingLine | null>(null)
  const todo = lines.filter((l) => !l.checked), done = lines.filter((l) => l.checked)
  const each = (l: ShoppingLine, fn: (id: string) => Promise<void>) => attempt(async () => { for (const i of l.items) await fn(i.id) })
  const add = () => { const i = parseIngredient(text); if (!i.name) return; setText(''); void attempt(() => upsertRow('shopping_items', { id: uid(), list_id: listId, name: i.name, quantity: i.quantity, unit: i.unit, aisle: guessAisle(i.name), checked: false, recipe_id: null })) }
  const Line = ({ l }: { l: ShoppingLine }) => (
    <li className="flex items-center gap-1 rounded-2xl bg-card pr-1">
      <button type="button" role="checkbox" aria-checked={l.checked} disabled={!canEdit} onClick={() => each(l, (id) => updateRow('shopping_items', { id }, { checked: !l.checked }))} className="flex min-h-14 min-w-0 grow items-center gap-3 px-4 text-left">
        <span className={cx('grid size-7 shrink-0 place-items-center rounded-full border-2', l.checked ? 'border-accent bg-accent text-on-accent' : 'border-sage')}>{l.checked && <Check size={16} strokeWidth={3} />}</span>
        <span className={cx('min-w-0 grow truncate text-lg', l.checked && 'line-through opacity-55')}>{l.name}</span><span className="shrink-0 text-muted">{l.totals.map((t) => formatQuantity(t.quantity, t.unit)).filter(Boolean).join(' + ')}</span>
      </button>
      {canEdit && <IconButton label={`Détail de ${l.name}`} onClick={() => setDetail(l)}><Pencil size={16} /></IconButton>}
    </li>
  )
  return (
    <>
      {canEdit && <form className="no-print mb-6 flex gap-2" onSubmit={(e) => { e.preventDefault(); add() }}><input aria-label="Ajouter un produit" className="field" value={text} onChange={(e) => setText(e.target.value)} placeholder="2 baguettes, 1 l de lait…" /><Button type="submit" variant="primary"><Plus size={18} />Ajouter</Button></form>}
      {!lines.length && <p className="py-8 text-center text-muted">La liste est vide.</p>}
      <div className="space-y-7">{AISLES.map((a) => { const ls = todo.filter((l) => l.aisle === a.id); return ls.length > 0 && <section key={a.id} aria-label={a.name}><h3 className="mb-2 text-lg text-accent">{a.name}</h3><ul className="space-y-1.5">{ls.map((l) => <Line key={l.key} l={l} />)}</ul></section> })}
        {done.length > 0 && <section className="no-print" aria-label="Dans le panier"><div className="mb-2 flex items-center justify-between"><h3 className="text-lg text-muted">Dans le panier ({done.length})</h3>{canEdit && <Button size="sm" onClick={async () => { if (await confirmAsk({ title: 'Vider le panier ?', text: `${plural(done.length, 'produit coché', 'produits cochés')} sera retiré de la liste.`.replace(/(\d+ produits cochés) sera retiré/, '$1 seront retirés'), confirm: 'Vider' })) for (const l of done) await each(l, (id) => deleteRow('shopping_items', { id })) }}>Vider</Button>}</div><ul className="space-y-1.5">{done.map((l) => <Line key={l.key} l={l} />)}</ul></section>}</div>
      <Sheet open={!!detail} onClose={() => setDetail(null)} title={detail?.name ?? ''} footer={<Button variant="danger" onClick={() => { void each(detail!, (id) => deleteRow('shopping_items', { id })); setDetail(null) }}><Trash2 size={17} />Retirer de la liste</Button>}>
        {detail && <div className="space-y-5"><ul className="space-y-1">{detail.items.map((i) => <li key={i.id} className="flex justify-between gap-3"><span className="text-muted">{recipes.find((r) => r.id === i.recipe_id)?.title ?? 'Ajouté à la main'}</span><span>{formatQuantity(i.quantity, i.unit) || '—'}</span></li>)}</ul>
          <Field label="Rayon"><select className="field" value={detail.aisle} onChange={(e) => { const aisle = e.target.value; void each(detail, (id) => updateRow('shopping_items', { id }, { aisle })); setDetail({ ...detail, aisle }) }}>{AISLES.map((a) => <option key={a.id} value={a.id}>{a.name}</option>)}</select></Field></div>}
      </Sheet>
    </>
  )
}

function ChooseRecipes({ onClose }: { onClose: () => void }) {
  const recipes = useRecipes().filter((r) => !r.archived_at && r.ingredients.length), data = useRows('recipe_user_data')
  const [pick, setPick] = useState<Record<string, number>>({}), [q, setQ] = useState(''), [next, setNext] = useState(false)
  const selection: Selection[] = recipes.filter((r) => pick[r.id]).map((recipe) => ({ recipe, servings: pick[recipe.id], overrides: data.find((d) => d.recipe_id === recipe.id)?.overrides }))
  const shown = recipes.filter((r) => pick[r.id] || fold(r.title).includes(fold(q))).sort((a, b) => a.title.localeCompare(b.title, 'fr')).slice(0, 60)
  return (
    <>
      <Sheet open={!next} onClose={onClose} title="Choisir des recettes" footer={<Button variant="primary" className="w-full" disabled={!selection.length} onClick={() => setNext(true)}>Continuer avec {plural(selection.length, 'recette')}</Button>}>
        <input aria-label="Filtrer les recettes" className="field mb-4" value={q} onChange={(e) => setQ(e.target.value)} placeholder="Filtrer par nom" />
        <ul className="space-y-2">{shown.map((r) => { const n = pick[r.id]; return <li key={r.id} className={cx('rounded-2xl', n ? 'bg-sage-soft' : 'bg-card')}><button type="button" role="checkbox" aria-checked={!!n} onClick={() => setPick((p) => ({ ...p, [r.id]: n ? 0 : r.servings }))} className="flex w-full items-center gap-3 p-2.5 text-left"><span className="size-12 shrink-0 overflow-hidden rounded-xl"><Picture path={r.photos[0]?.thumb_path} alt="" /></span><span className="grow">{r.title}</span>{!!n && <Check className="shrink-0 text-accent" />}</button>{!!n && <div className="flex items-center justify-between gap-2 px-3 pb-3"><span className="text-sm">Personnes</span><Stepper label={`Personnes pour ${r.title}`} value={n} onChange={(v) => setPick((p) => ({ ...p, [r.id]: v }))} /></div>}</li> })}</ul>
      </Sheet>
      <AddToShopping open={next} onClose={onClose} selection={selection} />
    </>
  )
}
