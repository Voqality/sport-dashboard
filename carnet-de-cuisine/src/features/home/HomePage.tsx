import { ArrowRight, ClipboardPaste, CookingPot, Plus } from 'lucide-react'
import { useMemo, useState, type ReactNode } from 'react'
import { Link, useNavigate } from 'react-router'
import { btn, categoryIcon, cx, Empty, RecipeCard } from '../../components/ui'
import { useCategoryTree, useFavorites, useMe, usePopularity, useRecipes, useRows, useSearchIndex } from '../../data/hooks'
import type { Recipe } from '../../types'
import { SearchBox } from '../recipes/SearchBox'
import { useCook } from '../cook/cookStore'

/** Tirage du jour : change chaque jour, identique toute la journée. */
function daily(recipes: Recipe[], n: number) {
  const day = Math.floor(Date.now() / 864e5)
  const h = (s: string) => { let x = day * 2654435761; for (const c of s) x = Math.imul(x ^ c.charCodeAt(0), 16777619); return x >>> 0 }
  return [...recipes].sort((a, b) => h(a.id) - h(b.id)).slice(0, n)
}
function Row({ title, recipes, to, author }: { title: string; recipes: Recipe[]; to?: string; author?: boolean }) {
  if (!recipes.length) return null
  return (
    <section className="mt-12">
      <div className="mb-4 flex items-baseline justify-between gap-3"><h2 className="text-2xl">{title}</h2>{to && <Link to={to} className="inline-flex min-h-10 shrink-0 items-center gap-1 text-accent">Tout voir <ArrowRight size={16} /></Link>}</div>
      <div className="no-scrollbar -mx-4 flex snap-x scroll-px-4 gap-4 overflow-x-auto px-4 pb-4 sm:-mx-8 sm:scroll-px-8 sm:px-8">{recipes.map((r) => <div key={r.id} className="w-56 shrink-0 snap-start sm:w-64"><RecipeCard recipe={r} author={author} /></div>)}</div>
    </section>
  )
}

export default function HomePage() {
  const nav = useNavigate()
  const me = useMe()
  const all = useRecipes()
  const recipes = useMemo(() => all.filter((r) => !r.archived_at), [all])
  const index = useSearchIndex(recipes)
  const { roots, children } = useCategoryTree()
  const { ids: favs } = useFavorites()
  const logs = useRows('cook_logs'), views = useRows('recipe_user_data')
  const pop = usePopularity()
  const sessions = useCook((s) => s.sessions)
  const [q, setQ] = useState('')
  const cooked = useMemo(() => new Set(logs.map((l) => l.recipe_id)), [logs])
  const byId = useMemo(() => new Map(recipes.map((r) => [r.id, r])), [recipes])
  const latest = [...recipes].sort((a, b) => b.created_at.localeCompare(a.created_at)).slice(0, 8)
  const popular = recipes.filter((r) => (pop?.get(r.id) ?? 0) > 0).sort((a, b) => pop!.get(b.id)! - pop!.get(a.id)!).slice(0, 8)
  const recent = [...views].filter((v) => v.last_viewed_at && byId.has(v.recipe_id)).sort((a, b) => b.last_viewed_at!.localeCompare(a.last_viewed_at!)).slice(0, 8).map((v) => byId.get(v.recipe_id)!)
  const toTry = recipes.filter((r) => !cooked.has(r.id))
  const cooking = Object.values(sessions).filter((s) => byId.has(s.recipeId) && (s.step > 0 || s.checked.length)).sort((a, b) => b.updatedAt - a.updatedAt)
  const hour = new Date().getHours()
  const Stat = ({ n, label, to }: { n: number; label: ReactNode; to: string }) => <Link to={to} className="flex min-h-11 items-baseline gap-2 rounded-xl pr-2 hover:text-accent"><b className="font-display text-3xl font-normal tabular-nums">{n}</b><span className="text-muted">{label}</span></Link>

  return (
    <>
      <section className="relative z-20 -mx-4 rounded-b-[2rem] bg-sand px-4 pt-8 pb-8 sm:mx-0 sm:rounded-[2rem] sm:px-10 sm:py-12 max-lg:-mt-[calc(env(safe-area-inset-top)+1.25rem)] max-lg:pt-[calc(env(safe-area-inset-top)+2rem)]">
        <h1 className="text-4xl sm:text-5xl">{hour < 5 || hour >= 18 ? 'Bonsoir' : 'Bonjour'} {me.profile?.display_name}</h1>
        <p className="mt-2 mb-6 text-lg text-muted">Qu’est-ce qu’on cuisine {hour >= 14 && hour < 22 ? 'ce soir' : 'aujourd’hui'} ?</p>
        <SearchBox index={index} value={q} onChange={setQ} onSubmit={(v) => v.trim() && nav(`/recettes?q=${encodeURIComponent(v.trim())}`)} />
        <div className="mt-6 flex flex-wrap items-center justify-between gap-5">
          <div className="flex flex-wrap gap-x-6"><Stat n={recipes.length} label={recipes.length > 1 ? 'recettes' : 'recette'} to="/recettes" /><Stat n={[...favs].filter((i) => byId.has(i)).length} label="favorites" to="/favoris" /><Stat n={[...cooked].filter((i) => byId.has(i)).length} label="réalisées" to="/testees" /></div>
          {me.canEdit && <Link to="/recettes/nouvelle" className={cx(btn('primary', 'lg'), 'w-full sm:w-auto')}><Plus />Ajouter une recette</Link>}
        </div>
      </section>

      {cooking.map((s) => { const r = byId.get(s.recipeId)!; return <Link key={r.id} to={`/cuisine/${r.id}`} className="mt-5 flex items-center gap-4 rounded-3xl bg-accent p-4 text-on-accent"><CookingPot className="shrink-0" /><span className="min-w-0 grow"><b className="block truncate">{r.title}</b><span className="text-sm opacity-85">En cours : {s.step ? `étape ${s.step} sur ${r.steps.length}` : 'mise en place'}</span></span><span className="font-medium">Reprendre</span></Link> })}

      <nav aria-label="Catégories principales" className="no-scrollbar -mx-4 mt-8 flex gap-2.5 overflow-x-auto px-4 sm:mx-0 sm:flex-wrap sm:px-0">
        {roots.map((c) => { const I = categoryIcon(c.name); return <Link key={c.id} to={`/categorie/${c.id}`} title={children(c.id).map((x) => x.name).join(', ')} className="flex min-h-12 shrink-0 items-center gap-2.5 rounded-full border border-line bg-card pr-5 pl-4 font-medium hover:bg-sage-soft"><I size={19} strokeWidth={1.6} className="text-accent" />{c.name}</Link> })}
      </nav>

      {!recipes.length ? (
        <Empty title="Votre carnet est prêt"><p>{me.canEdit ? 'Ajoutez une première recette, ou importez-en une depuis un site, une photo ou un document.' : 'Les recettes apparaîtront ici dès qu’un membre en aura ajouté.'}</p>{me.canEdit && <Link to="/importer" className={btn()}><ClipboardPaste size={18} />Importer une recette</Link>}</Empty>
      ) : (
        <>
          {recipes.length > 3 && <Row title="Idées du jour" recipes={daily(recipes, 4)} />}
          <Row title="Dernières recettes ajoutées" recipes={latest} to="/recettes" author />
          <Row title="Consultées récemment" recipes={recent} />
          <Row title="Les plus populaires" recipes={popular} />
          <Row title="À tester" recipes={daily(toTry, 8)} to="/recettes?jamais=1" />
        </>
      )}
    </>
  )
}
