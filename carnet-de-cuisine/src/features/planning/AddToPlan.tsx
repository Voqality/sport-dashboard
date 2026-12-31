import { useState } from 'react'
import { attempt, Button, Chip, Field, Sheet, Stepper } from '../../components/ui'
import { upsertRow } from '../../data/hooks'
import { isoDay } from '../../lib/format'
import { uid } from '../../lib/recipe'
import type { Meal, Recipe } from '../../types'

export const SLOTS = [['midi', 'Midi'], ['soir', 'Soir']] as const
export function AddToPlan({ open, onClose, recipe, servings }: { open: boolean; onClose: () => void; recipe: Recipe; servings: number }) {
  const [day, setDay] = useState(isoDay(new Date())), [slot, setSlot] = useState<Meal['slot']>('soir'), [n, setN] = useState<number | null>(null)
  const add = async () => { if (await attempt(() => upsertRow('meal_plan', { id: uid(), day, slot, recipe_id: recipe.id, label: '', servings: n ?? servings }), 'Ajoutée au planning')) onClose() }
  return <Sheet open={open} onClose={onClose} title="Ajouter au planning" footer={<Button variant="primary" className="w-full" onClick={add}>Ajouter au planning</Button>}><div className="space-y-5"><Field label="Jour"><input type="date" className="field" value={day} onChange={(e) => e.target.value && setDay(e.target.value)} /></Field><div className="flex gap-2">{SLOTS.map(([v, l]) => <Chip key={v} active={slot === v} onClick={() => setSlot(v)}>{l}</Chip>)}</div><div className="flex items-center justify-between">Personnes<Stepper label="Personnes" value={n ?? servings} onChange={setN} /></div></div></Sheet>
}
