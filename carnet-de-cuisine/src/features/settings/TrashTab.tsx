import { Undo2 } from 'lucide-react'
import { attempt, Button, confirmAsk } from '../../components/ui'
import { useAllRecipes, useNameOf } from '../../data/hooks'
import { resyncAll } from '../../data/realtime'
import { setRecipeState } from '../../data/recipes'
import { formatDate } from '../../lib/format'
import { supabase } from '../../lib/supabase'

export function TrashTab() {
  const nameOf = useNameOf(), list = useAllRecipes().filter((r) => r.deleted_at)
  const purge = async (id: string, title: string) => { if (await confirmAsk({ title: 'Supprimer définitivement ?', text: `« ${title} », son historique, ainsi que les notes et réalisations de chacun seront effacés. Cette action est irréversible.`, confirm: 'Supprimer définitivement', danger: true })) await attempt(async () => { const { error } = await supabase.rpc('purge_recipe', { p_id: id }); if (error) throw error; resyncAll() }, 'Recette supprimée définitivement') }
  if (!list.length) return <p className="py-8 text-center text-muted">La corbeille est vide.</p>
  return <ul className="space-y-3">{list.map((r) => <li key={r.id} className="flex flex-wrap items-center gap-3 rounded-3xl bg-card p-4"><div className="min-w-48 grow"><p className="font-display text-lg">{r.title}</p><p className="text-sm text-muted">Supprimée par {nameOf(r.updated_by)} le {formatDate(r.deleted_at!)}</p></div><Button size="sm" onClick={() => attempt(() => setRecipeState(r.id, 'restore'), 'Recette restaurée')}><Undo2 size={16} />Restaurer</Button><Button size="sm" onClick={() => purge(r.id, r.title)}>Supprimer définitivement</Button></li>)}</ul>
}
