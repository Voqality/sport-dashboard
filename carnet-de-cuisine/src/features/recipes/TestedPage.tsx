import { Trash2, Trophy } from 'lucide-react'
import { Link } from 'react-router'
import { attempt, btn, confirmAsk, Empty, IconButton, PageTitle, Picture, Stars } from '../../components/ui'
import { deleteRow, useRecipes, useRows } from '../../data/hooks'
import { formatDate, plural } from '../../lib/format'

export default function TestedPage() {
  const logs = useRows('cook_logs')
  const recipes = useRecipes()
  const groups = recipes.map((r) => ({ r, logs: logs.filter((l) => l.recipe_id === r.id).sort((a, b) => b.cooked_at.localeCompare(a.cooked_at)) })).filter((g) => g.logs.length).sort((a, b) => b.logs[0].cooked_at.localeCompare(a.logs[0].cooked_at))
  return (
    <>
      <PageTitle sub={groups.length ? `${plural(groups.length, 'recette')}, ${plural(logs.length, 'réalisation')}. Visible par vous seul.` : undefined}>Mes recettes testées</PageTitle>
      {!groups.length ? <Empty icon={Trophy} title="Rien de cuisiné pour l’instant"><p>À la fin du Mode Cuisine, marquez la recette comme réalisée : elle apparaîtra ici avec votre note.</p><Link to="/recettes" className={btn('primary')}>Choisir une recette</Link></Empty> : (
        <ul className="space-y-4">{groups.map(({ r, logs: l }) => {
          const rated = l.filter((x) => x.rating), avg = rated.length ? Math.round(rated.reduce((s, x) => s + x.rating!, 0) / rated.length) : null
          return <li key={r.id} className="rounded-3xl bg-card p-4"><div className="flex gap-4"><Link to={`/recettes/${r.id}`} className="size-20 shrink-0 overflow-hidden rounded-2xl"><Picture path={r.photos[0]?.thumb_path} alt={r.title} /></Link><div className="min-w-0"><h2 className="text-xl"><Link to={`/recettes/${r.id}`}>{r.title}</Link></h2><p className="text-muted">{plural(l.length, 'réalisation')}, dernière le {formatDate(l[0].cooked_at)}</p>{avg && <Stars value={avg} size={18} />}</div></div>
            <ul className="mt-3 divide-y divide-line border-t border-line">{l.map((x) => <li key={x.id} className="flex items-center gap-3 py-1.5"><div className="min-w-0 grow"><span className="flex flex-wrap items-center gap-x-3">{formatDate(x.cooked_at)}{x.rating && <Stars value={x.rating} size={14} />}</span>{x.comment && <p className="text-muted">{x.comment}</p>}</div><IconButton label={`Supprimer la réalisation du ${formatDate(x.cooked_at)}`} onClick={async () => { if (await confirmAsk({ title: 'Supprimer cette réalisation ?', text: 'La date, la note et le commentaire seront effacés.', confirm: 'Supprimer', danger: true })) await attempt(() => deleteRow('cook_logs', { id: x.id })) }}><Trash2 size={17} /></IconButton></li>)}</ul></li>
        })}</ul>
      )}
    </>
  )
}
