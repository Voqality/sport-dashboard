import { Check, Plus } from 'lucide-react'
import { useState } from 'react'
import { attempt, Button, cx, Field, Sheet, Switch } from '../../components/ui'
import { deleteRow, upsertRow, useMe, useRows } from '../../data/hooks'
import { uid } from '../../lib/recipe'

export const IDEAS = ['Mes meilleures recettes', 'À tester', 'Recettes du dimanche', 'Repas de famille', 'Recettes de Noël', 'Recettes rapides', 'Desserts préférés']

export function NewCollection({ onDone }: { onDone: (id: string) => unknown }) {
  const me = useMe()
  const [name, setName] = useState(''), [shared, setShared] = useState(false)
  const create = () => attempt(async () => { const id = uid(); await upsertRow('collections', { id, owner_id: me.id, name: name.trim(), is_shared: shared }); setName(''); await onDone(id) }, 'Collection créée')
  return <form className="space-y-3" onSubmit={(e) => { e.preventDefault(); if (name.trim()) void create() }}><Field label="Nouvelle collection"><input className="field" list="idees" maxLength={80} value={name} onChange={(e) => setName(e.target.value)} placeholder="Repas de famille" /></Field><datalist id="idees">{IDEAS.map((i) => <option key={i} value={i} />)}</datalist><Switch label="Partagée avec tout le monde" hint="Sinon, vous êtes seul à la voir." checked={shared} onChange={setShared} /><Button type="submit" variant="primary" className="w-full" disabled={!name.trim()}><Plus size={18} />Créer</Button></form>
}
export function AddToCollection({ open, onClose, recipeId }: { open: boolean; onClose: () => void; recipeId: string }) {
  const collections = useRows('collections'), links = useRows('collection_recipes')
  const toggle = (id: string, on: boolean) => attempt(() => on ? deleteRow('collection_recipes', { collection_id: id, recipe_id: recipeId }) : upsertRow('collection_recipes', { collection_id: id, recipe_id: recipeId }))
  return (
    <Sheet open={open} onClose={onClose} title="Ajouter à une collection">
      <ul className="mb-6 space-y-2">{collections.map((c) => { const on = links.some((l) => l.collection_id === c.id && l.recipe_id === recipeId); return <li key={c.id}><button type="button" role="checkbox" aria-checked={on} onClick={() => toggle(c.id, on)} className={cx('flex min-h-14 w-full items-center gap-3 rounded-2xl px-4 text-left', on ? 'bg-sage-soft' : 'bg-card')}><span className={cx('grid size-6 place-items-center rounded-full border-2', on ? 'border-accent bg-accent text-on-accent' : 'border-sage')}>{on && <Check size={14} strokeWidth={3} />}</span><span className="grow">{c.name}</span>{c.is_shared && <span className="text-sm text-muted">partagée</span>}</button></li> })}</ul>
      <NewCollection onDone={(id) => toggle(id, false)} />
    </Sheet>
  )
}
