import { useState, type ReactNode } from 'react'
import { Button, Chip, Notice, Picture, Sheet } from '../../components/ui'
import { useCategoryTree, useNameOf } from '../../data/hooks'
import { DIFFICULTY, formatDateTime } from '../../lib/format'
import { FIELD_LABELS, merge3 } from '../../lib/merge'
import { toContent } from '../../lib/recipe'
import { formatIngredient } from '../../lib/units'
import type { Recipe, RecipeContent } from '../../types'

export function FieldValue({ field, recipe }: { field: keyof typeof FIELD_LABELS; recipe: RecipeContent }) {
  const { byId } = useCategoryTree()
  const v = recipe[field]
  let out: ReactNode
  if (field === 'ingredients') out = <ul>{recipe.ingredients.map((i) => <li key={i.id}>{formatIngredient(i.name, i.quantity, i.unit)}{i.optional && ' (facultatif)'}</li>)}</ul>
  else if (field === 'steps') out = <ol className="list-decimal space-y-1 pl-5">{recipe.steps.map((s) => <li key={s.id}>{s.title && <b>{s.title}. </b>}{s.body}{s.timer_minutes ? ` (minuteur ${s.timer_minutes} min)` : ''}</li>)}</ol>
  else if (field === 'photos') out = <div className="flex flex-wrap gap-2">{recipe.photos.map((p) => <span key={p.id} className="size-16 overflow-hidden rounded-lg"><Picture path={p.thumb_path} alt="" /></span>)}</div>
  else if (field === 'main_category_id') out = byId.get(recipe.main_category_id ?? '')?.name
  else if (field === 'category_ids') out = recipe.category_ids.map((c) => byId.get(c)?.name).filter(Boolean).join(', ')
  else if (field === 'difficulty') out = recipe.difficulty && DIFFICULTY[recipe.difficulty]
  else out = Array.isArray(v) ? v.join(', ') : String(v ?? '')
  const empty = !out || (Array.isArray(v) && !v.length)
  return <div className="whitespace-pre-line">{empty ? <i className="text-muted">Vide</i> : out}</div>
}

/** Deux personnes ont modifié la même recette : comparer et choisir, champ par champ. */
export function ConflictDialog({ base, mine, theirs, busy, onClose, onResolve, onCopy }: { base: RecipeContent | null; mine: RecipeContent; theirs: Recipe; busy: boolean; onClose: () => void; onResolve: (r: RecipeContent) => void; onCopy: () => void }) {
  const nameOf = useNameOf()
  const other = toContent(theirs)
  const { merged, conflicts, fromTheirs } = merge3(base, mine, other)
  const [pick, setPick] = useState<Record<string, 'mine' | 'theirs'>>({})
  const who = nameOf(theirs.updated_by)
  const missing = conflicts.filter((c) => !pick[c]).length
  const resolve = () => onResolve({ ...merged, ...Object.fromEntries(conflicts.filter((f) => pick[f] === 'theirs').map((f) => [f, other[f]])) })
  if (theirs.deleted_at) return <Sheet open onClose={onClose} title="Recette supprimée entre-temps" footer={<><Button onClick={onClose}>Fermer</Button><Button variant="primary" onClick={onCopy}>Garder ma version en copie</Button></>}><p>{who} a mis cette recette à la corbeille pendant que vous la modifiiez. Vos changements ne sont pas perdus : enregistrez-les comme une nouvelle recette, ou demandez à un administrateur de la restaurer.</p></Sheet>
  return (
    <Sheet open wide onClose={onClose} title="Modifiée en même temps" footer={<><Button onClick={onCopy} disabled={busy}>Garder ma version en copie</Button><Button variant="primary" busy={busy} disabled={missing > 0} onClick={resolve}>{missing ? `Encore ${missing} choix` : 'Enregistrer'}</Button></>}>
      <div className="space-y-6">
        <Notice tone="warn">{who} a enregistré cette recette le {formatDateTime(theirs.updated_at)}, pendant que vous la modifiiez. Rien n’a été écrasé.</Notice>
        {fromTheirs.length > 0 && <p>Les changements de {who} sur <b>{fromTheirs.map((f) => FIELD_LABELS[f].toLowerCase()).join(', ')}</b> seront conservés avec les vôtres.</p>}
        {!conflicts.length && <p>Vos changements ne se contredisent pas : ils peuvent être réunis tels quels.</p>}
        {conflicts.length > 1 && <div className="flex flex-wrap gap-2"><Chip onClick={() => setPick(Object.fromEntries(conflicts.map((c) => [c, 'mine'])))}>Tout garder de ma version</Chip><Chip onClick={() => setPick(Object.fromEntries(conflicts.map((c) => [c, 'theirs'])))}>Tout garder de {who}</Chip></div>}
        {conflicts.map((f) => (
          <fieldset key={f}><legend className="mb-2 text-lg font-semibold">{FIELD_LABELS[f]}</legend><div className="grid gap-3 sm:grid-cols-2">
            {(['mine', 'theirs'] as const).map((side) => <label key={side} className="flex cursor-pointer items-start gap-3 rounded-2xl border-2 border-line bg-card p-4 has-checked:border-accent has-checked:bg-sage-soft"><input type="radio" name={f} className="mt-1 size-5 accent-[var(--accent)]" checked={pick[f] === side} onChange={() => setPick((p) => ({ ...p, [f]: side }))} /><span className="min-w-0 grow"><b className="block">{side === 'mine' ? 'Ma version' : `Version de ${who}`}</b><FieldValue field={f} recipe={side === 'mine' ? mine : other} /></span></label>)}
          </div></fieldset>
        ))}
      </div>
    </Sheet>
  )
}
