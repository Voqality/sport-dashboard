import { Pencil, Trash2, X } from 'lucide-react'
import { useState } from 'react'
import { Link, useNavigate, useParams } from 'react-router'
import { attempt, btn, Button, confirmAsk, Empty, Field, Loading, PageTitle, RecipeCard, RecipeGrid, Sheet, Switch } from '../../components/ui'
import { deleteRow, updateRow, useMe, useRecipes, useRows, useRowsQuery } from '../../data/hooks'
import { plural } from '../../lib/format'

export default function CollectionPage() {
  const { id } = useParams(), nav = useNavigate(), me = useMe()
  const q = useRowsQuery('collections'), c = q.data?.find((x) => x.id === id)
  const links = useRows('collection_recipes').filter((l) => l.collection_id === id)
  const recipes = useRecipes().filter((r) => links.some((l) => l.recipe_id === r.id))
  const [edit, setEdit] = useState<{ name: string; is_shared: boolean } | null>(null)
  if (!c) return q.isPending ? <Loading /> : <Empty title="Collection introuvable"><Link to="/collections" className={btn('primary')}>Voir les collections</Link></Empty>
  const owner = me.canEdit && (c.owner_id === me.id || (c.is_shared && me.isAdmin))
  const remove = async () => { if (await confirmAsk({ title: 'Supprimer cette collection ?', text: `« ${c.name} » sera supprimée. Les recettes qu’elle contient restent dans le carnet.`, confirm: 'Supprimer', danger: true }) && await attempt(() => deleteRow('collections', { id: c.id }), 'Collection supprimée')) nav('/collections') }
  return (
    <>
      <PageTitle back="/collections" sub={`${plural(recipes.length, 'recette')} · ${c.is_shared ? 'partagée' : 'personnelle'}`} actions={owner && <><Button onClick={() => setEdit(c)}><Pencil size={16} />Modifier</Button><Button aria-label="Supprimer la collection" onClick={remove}><Trash2 size={17} /></Button></>}>{c.name}</PageTitle>
      {recipes.length ? <RecipeGrid>{recipes.map((r) => <div key={r.id} className="relative"><RecipeCard recipe={r} />{me.canEdit && <button type="button" aria-label={`Retirer ${r.title} de la collection`} onClick={() => attempt(() => deleteRow('collection_recipes', { collection_id: c.id, recipe_id: r.id }), 'Retirée de la collection')} className="absolute top-2.5 left-2.5 z-10 grid size-11 place-items-center rounded-full bg-card/90"><X size={18} /></button>}</div>)}</RecipeGrid> : <Empty title="Collection vide"><p>Ouvrez une recette, puis « Plus d’actions » et « Ajouter à une collection ».</p><Link to="/recettes" className={btn('primary')}>Parcourir les recettes</Link></Empty>}
      <Sheet open={!!edit} onClose={() => setEdit(null)} title="Modifier la collection" footer={<Button variant="primary" disabled={!edit?.name.trim()} onClick={async () => { if (await attempt(() => updateRow('collections', { id: c.id }, { name: edit!.name.trim(), is_shared: edit!.is_shared }), 'Collection modifiée')) setEdit(null) }}>Enregistrer</Button>}>{edit && <div className="space-y-3"><Field label="Nom"><input className="field" maxLength={80} value={edit.name} onChange={(e) => setEdit({ ...edit, name: e.target.value })} /></Field><Switch label="Partagée avec tout le monde" checked={edit.is_shared} onChange={(v) => setEdit({ ...edit, is_shared: v })} /></div>}</Sheet>
    </>
  )
}
