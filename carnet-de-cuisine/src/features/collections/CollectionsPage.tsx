import { FolderHeart, Plus } from 'lucide-react'
import { useState } from 'react'
import { Link, useNavigate } from 'react-router'
import { Button, Empty, PageTitle, Picture, Sheet } from '../../components/ui'
import { useMe, useNameOf, useRecipes, useRows } from '../../data/hooks'
import { plural } from '../../lib/format'
import { NewCollection } from './AddToCollection'

export default function CollectionsPage() {
  const nav = useNavigate(), me = useMe(), nameOf = useNameOf()
  const list = [...useRows('collections')].sort((a, b) => a.name.localeCompare(b.name, 'fr')), links = useRows('collection_recipes')
  const recipes = new Map(useRecipes().map((r) => [r.id, r]))
  const [open, setOpen] = useState(false)
  const add = me.canEdit && <Button variant="primary" onClick={() => setOpen(true)}><Plus size={18} />Nouvelle collection</Button>
  return (
    <>
      <PageTitle actions={list.length > 0 && add}>Collections</PageTitle>
      {!list.length ? <Empty icon={FolderHeart} title="Aucune collection"><p>Regroupez vos recettes par envie : repas de famille, Noël, desserts préférés…</p>{add}</Empty> : (
        <ul className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">{list.map((c) => {
          const rs = links.filter((l) => l.collection_id === c.id).map((l) => recipes.get(l.recipe_id)).filter((r) => !!r)
          return <li key={c.id} className="relative overflow-hidden rounded-3xl bg-card"><div className="grid h-36 grid-cols-3 gap-0.5">{[0, 1, 2].map((i) => <Picture key={i} path={rs[i]?.photos[0]?.thumb_path} alt="" icon={FolderHeart} />)}</div><div className="p-4"><h2 className="text-xl"><Link to={`/collections/${c.id}`} className="after:absolute after:inset-0">{c.name}</Link></h2><p className="text-sm text-muted">{plural(rs.length, 'recette')} · {c.is_shared ? `partagée par ${c.owner_id === me.id ? 'vous' : nameOf(c.owner_id)}` : 'personnelle'}</p></div></li>
        })}</ul>
      )}
      <Sheet open={open} onClose={() => setOpen(false)} title="Nouvelle collection"><NewCollection onDone={(id) => nav(`/collections/${id}`)} /></Sheet>
    </>
  )
}
