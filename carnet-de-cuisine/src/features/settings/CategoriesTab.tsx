import { ArrowDown, ArrowUp, Pencil, Plus, Trash2 } from 'lucide-react'
import { useState } from 'react'
import { attempt, Button, confirmAsk, Field, IconButton, Sheet } from '../../components/ui'
import { deleteRow, updateRow, upsertRow, useCategoryTree, useRecipes } from '../../data/hooks'
import { plural } from '../../lib/format'
import { uid } from '../../lib/recipe'
import type { Category } from '../../types'

export function CategoriesTab() {
  const tree = useCategoryTree(), recipes = useRecipes()
  const [edit, setEdit] = useState<Partial<Category> | null>(null)
  const siblings = (parent: string | null) => (parent ? tree.children(parent) : tree.roots)
  const shift = (c: Category, d: number) => attempt(async () => { const l = [...siblings(c.parent_id)], i = l.findIndex((x) => x.id === c.id); if (!l[i + d]) return; [l[i], l[i + d]] = [l[i + d], l[i]]; for (const [position, x] of l.entries()) if (x.position !== position) await updateRow('categories', { id: x.id }, { position }) })
  const save = async () => {
    const e = edit!, parent_id = e.parent_id ?? null, name = e.name!.trim()
    if (siblings(parent_id).some((c) => c.name.toLowerCase() === name.toLowerCase() && c.id !== e.id)) return void attempt(() => { throw new Error('Cette catégorie existe déjà ici.') })
    if (await attempt(() => e.id ? updateRow('categories', { id: e.id }, { name, parent_id }) : upsertRow('categories', { id: uid(), name, parent_id, position: Math.max(-1, ...siblings(parent_id).map((c) => c.position)) + 1 }), 'Catégorie enregistrée')) setEdit(null)
  }
  const remove = async (c: Category) => {
    const family = tree.family(c.id), n = recipes.filter((r) => family.has(r.main_category_id ?? '') || r.category_ids.some((x) => family.has(x))).length, kids = tree.children(c.id).length
    if (await confirmAsk({ title: `Supprimer « ${c.name} » ?`, text: [kids > 0 && `Ses ${plural(kids, 'sous-catégorie')} seront aussi supprimées.`, n ? `${plural(n, 'recette')} perdra ce classement mais restera dans le carnet.` : 'Aucune recette n’y est classée.'].filter(Boolean).join(' '), confirm: 'Supprimer', danger: true })) await attempt(() => deleteRow('categories', { id: c.id }), 'Catégorie supprimée')
  }
  const Row = ({ c, list }: { c: Category; list: Category[] }) => <div className="flex items-center"><span className="min-w-0 grow truncate">{c.name}</span><IconButton label={`Monter ${c.name}`} disabled={list[0].id === c.id} onClick={() => shift(c, -1)}><ArrowUp size={16} /></IconButton><IconButton label={`Descendre ${c.name}`} disabled={list[list.length - 1].id === c.id} onClick={() => shift(c, 1)}><ArrowDown size={16} /></IconButton><IconButton label={`Modifier ${c.name}`} onClick={() => setEdit(c)}><Pencil size={16} /></IconButton><IconButton label={`Supprimer ${c.name}`} onClick={() => remove(c)}><Trash2 size={16} /></IconButton></div>
  return (
    <div className="space-y-4"><Button variant="primary" onClick={() => setEdit({ name: '' })}><Plus size={18} />Nouvelle rubrique</Button>
      {tree.roots.map((r) => <details key={r.id} className="rounded-3xl bg-card p-4"><summary className="min-h-11 py-2 font-display text-xl">{r.name} <span className="font-sans text-sm text-muted">{plural(tree.children(r.id).length, 'sous-catégorie')}</span></summary><div className="mb-2 border-b border-line pb-2 text-muted"><Row c={r} list={tree.roots} /></div>{tree.children(r.id).map((c, _, l) => <Row key={c.id} c={c} list={l} />)}<Button size="sm" className="mt-2" onClick={() => setEdit({ name: '', parent_id: r.id })}><Plus size={16} />Ajouter une sous-catégorie</Button></details>)}
      <Sheet open={!!edit} onClose={() => setEdit(null)} title={edit?.id ? 'Modifier la catégorie' : 'Nouvelle catégorie'} footer={<Button variant="primary" disabled={!edit?.name?.trim()} onClick={save}>Enregistrer</Button>}>{edit && <div className="space-y-4"><Field label="Nom"><input className="field" autoFocus maxLength={60} value={edit.name} onChange={(e) => setEdit({ ...edit, name: e.target.value })} /></Field>{!(edit.id && tree.children(edit.id).length) && <Field label="Dans la rubrique"><select className="field" value={edit.parent_id ?? ''} onChange={(e) => setEdit({ ...edit, parent_id: e.target.value || null })}><option value="">Aucune : c’est une rubrique</option>{tree.roots.filter((r) => r.id !== edit.id).map((r) => <option key={r.id} value={r.id}>{r.name}</option>)}</select></Field>}</div>}</Sheet>
    </div>
  )
}
