import { useState } from 'react'
import { attempt, Button, Field, NumberInput, Sheet } from '../../components/ui'
import { upsertRow, useMe, useRows } from '../../data/hooks'
import { computeCost, type CostLine } from '../../lib/costs'
import { formatPrice, plural } from '../../lib/format'
import { ingredientKey } from '../../lib/text'
import { formatIngredient, formatQuantity } from '../../lib/units'
import type { Recipe } from '../../types'
import { UnitSelect } from './UnitSelect'

export function CostPanel({ recipe: r, servings }: { recipe: Recipe; servings: number }) {
  const prices = useRows('ingredient_prices')
  const { canEdit } = useMe()
  const [open, setOpen] = useState(false), [edit, setEdit] = useState<CostLine | null>(null)
  if (!r.ingredients.length) return null
  const { lines, total, complete } = computeCost(r.ingredients, prices, servings / r.servings)
  const missing = lines.filter((l) => l.cost == null).length
  return (
    <div className="no-print mt-5 border-t border-line pt-4">
      <button type="button" onClick={() => setOpen(true)} className="flex min-h-11 w-full items-center justify-between gap-3 text-left"><span>Coût estimé</span><span className="text-right font-medium">{missing === lines.length ? 'À renseigner' : <>{!complete && 'au moins '}{formatPrice(total)}<span className="block text-sm font-normal text-muted">{formatPrice(total / servings)} par personne</span></>}</span></button>
      <Sheet open={open && !edit} onClose={() => setOpen(false)} title="Coût de la recette">
        <ul className="divide-y divide-line">{lines.map((l) => (
          <li key={l.ingredient.id}><button type="button" disabled={!canEdit} onClick={() => setEdit(l)} className="flex min-h-13 w-full items-center justify-between gap-3 py-2 text-left"><span>{formatIngredient(l.ingredient.name, l.ingredient.quantity == null ? null : (l.ingredient.quantity * servings) / r.servings, l.ingredient.unit)}</span>
            <span className="shrink-0 text-right">{l.cost != null ? formatPrice(l.cost) : <span className="text-sm text-warn">{l.reason === 'prix' ? 'Prix manquant' : l.reason === 'quantité' ? 'Quantité manquante' : 'Unité différente du prix'}</span>}</span></button></li>
        ))}</ul>
        <p className="mt-4 flex justify-between text-lg font-semibold"><span>Total{!complete && ' partiel'}</span><span>{formatPrice(total)}</span></p>
        <p className="flex justify-between text-muted"><span>Par personne ({servings})</span><span>{formatPrice(total / servings)}</span></p>
        {!complete && <p className="mt-3 text-sm text-warn">{plural(missing, 'ingrédient')} non compté{missing > 1 && 's'}. Touchez une ligne pour indiquer son prix.</p>}
      </Sheet>
      {edit && <PriceForm name={edit.price?.name ?? edit.ingredient.name} unit={edit.ingredient.unit} onClose={() => setEdit(null)} />}
    </div>
  )
}

/** Prix d'achat d'un produit : « 1,20 € pour 1 kg ». Valable pour toutes les recettes. */
export function PriceForm({ name, unit, onClose }: { name: string; unit: string; onClose: () => void }) {
  const me = useMe()
  const known = useRows('ingredient_prices').find((p) => p.name_key === ingredientKey(name))
  const bulk = { g: 'kg', ml: 'l', cl: 'l', cas: 'l', cac: 'l' } as Record<string, string>
  const [n, setN] = useState(name), [price, setPrice] = useState<number | null>(known ? Number(known.price) : null)
  const [per, setPer] = useState<number | null>(known ? Number(known.per_quantity) : 1), [u, setU] = useState(known?.unit ?? bulk[unit] ?? (unit || 'piece'))
  const save = async () => {
    if (await attempt(() => upsertRow('ingredient_prices', { name_key: ingredientKey(n), name: n.trim(), price: Math.round(price! * 100) / 100, per_quantity: per!, unit: u, ...({ updated_by: me.id, updated_at: new Date().toISOString() }) }), 'Prix enregistré')) onClose()
  }
  return (
    <Sheet open onClose={onClose} title="Prix d’achat" footer={<><Button onClick={onClose}>Annuler</Button><Button variant="primary" disabled={price == null || !per || !n.trim()} onClick={save}>Enregistrer</Button></>}>
      <div className="space-y-4"><Field label="Produit"><input className="field" value={n} onChange={(e) => setN(e.target.value)} readOnly={!!name} /></Field>
        <Field label="Prix payé (€)"><NumberInput autoFocus value={price} onChange={setPrice} /></Field>
        <div className="flex gap-3"><Field label="Pour" className="w-28"><NumberInput value={per} onChange={setPer} /></Field><Field label="Unité" className="grow"><UnitSelect value={u} onChange={setU} /></Field></div>
        {price != null && per ? <p className="text-muted">{n} : {formatPrice(price)} pour {formatQuantity(per, u)}</p> : null}</div>
    </Sheet>
  )
}
