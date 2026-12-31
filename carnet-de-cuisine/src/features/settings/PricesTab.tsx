import { Plus, Trash2 } from 'lucide-react'
import { useState } from 'react'
import { attempt, Button, confirmAsk, IconButton } from '../../components/ui'
import { deleteRow, useMe, useRows } from '../../data/hooks'
import { formatPrice } from '../../lib/format'
import { formatQuantity } from '../../lib/units'
import { PriceForm } from '../recipes/CostPanel'

export function PricesTab() {
  const { canEdit } = useMe(), prices = [...useRows('ingredient_prices')].sort((a, b) => a.name.localeCompare(b.name, 'fr'))
  const [edit, setEdit] = useState<{ name: string; unit: string } | null>(null)
  return (
    <div className="space-y-4"><p className="text-muted">Les prix servent à calculer le coût des recettes. Ils sont communs à tout le carnet.</p>
      {canEdit && <Button variant="primary" onClick={() => setEdit({ name: '', unit: 'kg' })}><Plus size={18} />Ajouter un prix</Button>}
      {!prices.length ? <p className="py-6 text-muted">Aucun prix. Vous pouvez aussi les saisir depuis une recette, en touchant « Coût estimé ».</p> : <ul className="divide-y divide-line rounded-3xl bg-card px-4">{prices.map((p) => <li key={p.name_key} className="flex items-center gap-2"><button type="button" disabled={!canEdit} onClick={() => setEdit(p)} className="flex min-h-14 grow items-center justify-between gap-3 text-left"><span>{p.name}</span><span className="text-muted">{formatPrice(Number(p.price))} pour {formatQuantity(Number(p.per_quantity), p.unit)}</span></button>{canEdit && <IconButton label={`Supprimer le prix de ${p.name}`} onClick={async () => { if (await confirmAsk({ title: 'Supprimer ce prix ?', text: `Le coût des recettes contenant « ${p.name} » deviendra partiel.`, confirm: 'Supprimer', danger: true })) await attempt(() => deleteRow('ingredient_prices', { name_key: p.name_key })) }}><Trash2 size={17} /></IconButton>}</li>)}</ul>}
      {edit && <PriceForm {...edit} onClose={() => setEdit(null)} />}
    </div>
  )
}
