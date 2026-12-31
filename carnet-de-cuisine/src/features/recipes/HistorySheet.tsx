import { useQuery } from '@tanstack/react-query'
import { useState } from 'react'
import { attempt, Button, confirmAsk, Loading, Notice, Sheet } from '../../components/ui'
import { useMe, useNameOf } from '../../data/hooks'
import { saveRecipe } from '../../data/recipes'
import { formatDateTime } from '../../lib/format'
import { changedFields, FIELD_LABELS } from '../../lib/merge'
import { toContent } from '../../lib/recipe'
import { friendly, supabase } from '../../lib/supabase'
import type { Recipe, RecipeVersion } from '../../types'
import { FieldValue } from './ConflictDialog'

export function HistorySheet({ recipe, onClose }: { recipe: Recipe; onClose: () => void }) {
  const me = useMe(), nameOf = useNameOf()
  const [view, setView] = useState<RecipeVersion | null>(null)
  const q = useQuery({ queryKey: ['versions', recipe.id, recipe.version], meta: { persist: false }, queryFn: async () => {
    const { data, error } = await supabase.from('recipe_versions').select('*').eq('recipe_id', recipe.id).order('version', { ascending: false }).limit(100)
    if (error) throw error
    return data as RecipeVersion[]
  } })
  const restore = async (v: RecipeVersion) => {
    if (!(await confirmAsk({ title: `Restaurer la version ${v.version} ?`, text: 'La version actuelle reste dans l’historique : vous pourrez y revenir.', confirm: 'Restaurer' }))) return
    await attempt(async () => {
      const r = await saveRecipe(toContent(v.snapshot), toContent(recipe), recipe.version, `Retour à la version ${v.version}`)
      if (r.status === 'conflict') throw new Error('La recette vient d’être modifiée par quelqu’un d’autre. Rouvrez l’historique et réessayez.')
      onClose()
    }, 'Version restaurée')
  }
  if (view) {
    const diff = changedFields(view.snapshot, recipe)
    return <Sheet open wide onClose={() => setView(null)} title={`Version ${view.version}`} footer={<><Button onClick={() => setView(null)}>Retour</Button>{me.canEdit && diff.length > 0 && <Button variant="primary" onClick={() => void restore(view)}>Restaurer cette version</Button>}</>}>
      {!diff.length ? <p>Identique à la version actuelle.</p> : <dl className="space-y-5">{diff.map((f) => <div key={f}><dt className="mb-1 font-semibold">{FIELD_LABELS[f]}</dt><dd className="grid gap-2 sm:grid-cols-2"><div className="rounded-xl bg-sage-soft p-3"><span className="text-sm text-muted">Version {view.version}</span><FieldValue field={f} recipe={view.snapshot} /></div><div className="rounded-xl bg-card p-3"><span className="text-sm text-muted">Actuelle</span><FieldValue field={f} recipe={recipe} /></div></dd></div>)}</dl>}
    </Sheet>
  }
  return (
    <Sheet open onClose={onClose} title="Historique">
      {q.isPending ? <Loading /> : q.error ? <Notice tone="warn">{friendly(q.error)}</Notice> : <ol className="space-y-2">{q.data.map((v, i) => {
        const prev = q.data[i + 1]
        const what = v.summary || (prev ? changedFields(prev.snapshot, v.snapshot).map((f) => FIELD_LABELS[f]).join(', ') || 'Sans changement' : v.version === 1 ? 'Création' : '')
        return <li key={v.version}><button type="button" onClick={() => setView(v)} className="w-full rounded-2xl bg-card p-4 text-left hover:bg-sand"><span className="block font-medium">{nameOf(v.changed_by)}{i === 0 && <span className="font-normal text-accent"> · version actuelle</span>}</span><span className="block text-sm text-muted">{formatDateTime(v.changed_at)}</span><span className="block">{what}</span></button></li>
      })}</ol>}
    </Sheet>
  )
}
