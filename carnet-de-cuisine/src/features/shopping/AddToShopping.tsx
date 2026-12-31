import { useMemo, useState } from 'react'
import { attempt, Button, Chip, cx, Field, Sheet } from '../../components/ui'
import { toast } from '../../components/toast'
import { upsertRow, useMe, useRows } from '../../data/hooks'
import { plural } from '../../lib/format'
import { uid } from '../../lib/recipe'
import { groupItems, guessAisle } from '../../lib/shopping'
import { formatQuantity, scaled } from '../../lib/units'
import type { Recipe, ShoppingItem } from '../../types'

export interface Selection { recipe: Recipe; servings: number; overrides?: Record<string, number> }

/** Crée ou retrouve la liste choisie, puis y ajoute les ingrédients cochés. */
export function AddToShopping({ open, onClose, selection, onDone }: { open: boolean; onClose: () => void; selection: Selection[]; onDone?: () => void }) {
  const me = useMe(), lists = useRows('shopping_lists')
  const [listId, setListId] = useState<string | null>(null), [name, setName] = useState('Courses de la semaine'), [off, setOff] = useState<Set<string>>(new Set()), [busy, setBusy] = useState(false)
  const target = listId ?? lists[0]?.id ?? 'nouvelle'
  const lines = useMemo(() => open ? groupItems(selection.flatMap(({ recipe: r, servings, overrides }) => r.ingredients.map((i): ShoppingItem => ({ id: uid(), list_id: '', name: i.name, unit: i.unit, quantity: scaled(i.quantity, r.servings, servings, overrides?.[i.id]), aisle: guessAisle(i.name), checked: false, recipe_id: r.id })))) : [], [open]) // eslint-disable-line
  const chosen = lines.filter((l) => !off.has(l.key))
  const add = async () => {
    setBusy(true)
    const ok = await attempt(async () => {
      let id = target
      if (id === 'nouvelle') { id = uid(); await upsertRow('shopping_lists', { id, owner_id: me.id, name: name.trim() || 'Courses', is_shared: true }) }
      for (const i of chosen.flatMap((l) => l.items)) await upsertRow('shopping_items', { ...i, list_id: id, quantity: i.quantity == null ? null : Math.round(i.quantity * 1000) / 1000 })
    })
    setBusy(false)
    if (ok) { toast(`${plural(chosen.length, 'produit')} ajouté${chosen.length > 1 ? 's' : ''} aux courses`); setOff(new Set()); onClose(); onDone?.() }
  }
  return (
    <Sheet open={open} onClose={onClose} title="Ajouter aux courses" footer={<Button variant="primary" className="w-full" busy={busy} disabled={!chosen.length} onClick={add}>Ajouter {plural(chosen.length, 'produit')}</Button>}>
      <div className="space-y-5">
        <div className="flex flex-wrap gap-2">{lists.map((l) => <Chip key={l.id} active={target === l.id} onClick={() => setListId(l.id)}>{l.name}</Chip>)}<Chip active={target === 'nouvelle'} onClick={() => setListId('nouvelle')}>Nouvelle liste</Chip></div>
        {target === 'nouvelle' && <Field label="Nom de la liste" hint="Partagée avec tout le monde ; modifiable ensuite."><input className="field" maxLength={80} value={name} onChange={(e) => setName(e.target.value)} /></Field>}
        <div><p className="mb-2 text-muted">Décochez ce que vous avez déjà.</p><ul className="space-y-1.5">{lines.map((l) => { const on = !off.has(l.key); return <li key={l.key}><label className={cx('flex min-h-12 items-center gap-3 rounded-xl bg-card px-4', !on && 'opacity-55')}><input type="checkbox" className="size-5 accent-[var(--accent)]" checked={on} onChange={() => setOff((s) => { const n = new Set(s); if (on) n.add(l.key); else n.delete(l.key); return n })} /><span className="grow">{l.name}</span><span className="text-muted">{l.totals.map((t) => formatQuantity(t.quantity, t.unit)).filter(Boolean).join(' + ')}</span></label></li> })}</ul></div>
      </div>
    </Sheet>
  )
}
