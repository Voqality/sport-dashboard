import { SearchX, SlidersHorizontal, UtensilsCrossed } from 'lucide-react'
import { useDeferredValue, useMemo, useState } from 'react'
import { Link, useParams, useSearchParams } from 'react-router'
import { btn, Button, Chip, cx, Empty, Field, PageTitle, RecipeCard, RecipeGrid, Sheet, Switch } from '../../components/ui'
import { useCategoryTree, useFavorites, useMe, usePopularity, useRecipes, useRows, useSearchIndex } from '../../data/hooks'
import { countFilters, matches, NO_FILTERS, type Filters, type Sort } from '../../lib/filters'
import { search } from '../../lib/search'
import { SearchBox } from './SearchBox'
import { plural } from '../../lib/format'

const PAGE = 48
export default function RecipesPage({ favoritesOnly }: { favoritesOnly?: boolean }) {
  const { categoryId } = useParams()
  return <List key={categoryId ?? String(favoritesOnly)} categoryId={categoryId} favoritesOnly={favoritesOnly} />
}

function List({ categoryId, favoritesOnly }: { categoryId?: string; favoritesOnly?: boolean }) {
  const [params, setParams] = useSearchParams()
  const me = useMe()
  const recipes = useRecipes()
  const index = useSearchIndex(recipes)
  const tree = useCategoryTree()
  const favorites = useFavorites().ids
  const logs = useRows('cook_logs')
  const pop = usePopularity()
  const [q, setQ] = useState(params.get('q') ?? '')
  const [f, setF] = useState<Filters>({ ...NO_FILTERS, cooked: params.has('jamais') ? 'jamais' : null })
  const [sort, setSort] = useState<Sort>('recent')
  const [sheet, setSheet] = useState(false), [limit, setLimit] = useState(PAGE)
  const query = useDeferredValue(q)
  const current = categoryId ? tree.byId.get(categoryId) : undefined
  const root = current?.parent_id ? tree.byId.get(current.parent_id) : current
  const set = (p: Partial<Filters>) => { setF((x) => ({ ...x, ...p })); setLimit(PAGE) }
  const cuisines = useMemo(() => [...new Set(recipes.map((r) => r.cuisine).filter(Boolean))].sort((a, b) => a.localeCompare(b, 'fr')), [recipes])

  const results = useMemo(() => {
    const cat = f.category ?? categoryId
    const ctx = { favorites, logs, descendants: cat ? tree.family(cat) : null }
    const filters = { ...f, favorites: f.favorites || !!favoritesOnly }
    const hits = query.trim() ? search(index, query) : index.map((i) => ({ recipe: i.recipe, score: 0, matched: [] as string[] }))
    const list = hits.filter((h) => matches(h.recipe, filters, ctx))
    // une recherche se trie par pertinence, sauf choix explicite d'un autre ordre
    const by = query.trim() && sort === 'recent' ? 'pertinence' : sort
    const cmp: Record<Sort, (a: (typeof list)[0], b: (typeof list)[0]) => number> = {
      pertinence: (a, b) => b.score - a.score, recent: (a, b) => b.recipe.created_at.localeCompare(a.recipe.created_at),
      nom: (a, b) => a.recipe.title.localeCompare(b.recipe.title, 'fr'), temps: (a, b) => (a.recipe.total_minutes || 1e9) - (b.recipe.total_minutes || 1e9),
      populaire: (a, b) => (pop?.get(b.recipe.id) ?? 0) - (pop?.get(a.recipe.id) ?? 0),
    }
    return list.sort(cmp[by])
  }, [query, index, f, sort, categoryId, favoritesOnly, favorites, logs, tree, pop])

  const n = countFilters(f)
  const title = favoritesOnly ? 'Favoris' : current?.name ?? 'Toutes les recettes'
  if (categoryId && tree.rows.length && !current) return <Empty title="Catégorie supprimée"><Link to="/recettes" className={btn('primary')}>Voir toutes les recettes</Link></Empty>
  return (
    <>
      <PageTitle back={!!current?.parent_id && `/categorie/${root!.id}`} sub={plural(results.length, 'recette')}>{title}</PageTitle>
      <SearchBox live index={index} value={q} onChange={(v) => { setQ(v); setLimit(PAGE) }} onSubmit={(v) => setParams(v ? { q: v } : {}, { replace: true })} />
      {root && tree.children(root.id).length > 0 && (
        <div className="no-scrollbar -mx-4 mt-4 flex gap-2 overflow-x-auto px-4 sm:mx-0 sm:flex-wrap sm:px-0">
          {tree.children(root.id).map((c) => <Link key={c.id} to={`/categorie/${c.id === categoryId ? root.id : c.id}`} aria-current={c.id === categoryId ? 'page' : undefined} className={cx('inline-flex min-h-10 shrink-0 items-center rounded-full border px-4 text-sm font-medium whitespace-nowrap', c.id === categoryId ? 'border-accent bg-accent text-on-accent' : 'border-line bg-card hover:bg-sand')}>{c.name}</Link>)}
        </div>
      )}
      <div className="my-4 flex flex-wrap items-center gap-2">
        <Button size="sm" variant={n ? 'primary' : 'outline'} onClick={() => setSheet(true)}><SlidersHorizontal size={16} />Filtres{n > 0 && ` (${n})`}</Button>
        {n > 0 && <Button size="sm" variant="ghost" onClick={() => setF(NO_FILTERS)}>Effacer</Button>}
        <label className="ml-auto flex items-center gap-2 text-sm text-muted">Trier par
          <select value={sort} onChange={(e) => setSort(e.target.value as Sort)} className="min-h-10 rounded-full border border-line bg-card px-3 text-ink"><option value="recent">{q.trim() ? 'pertinence' : 'plus récentes'}</option><option value="nom">nom</option><option value="temps">durée</option><option value="populaire">popularité</option></select>
        </label>
      </div>
      {results.length ? <RecipeGrid>{results.slice(0, limit).map((h) => <RecipeCard key={h.recipe.id} recipe={h.recipe} note={h.matched.length > 0 && `Avec ${h.matched.join(', ')}`} />)}</RecipeGrid>
        : q.trim() || n ? <Empty icon={SearchX} title="Aucune recette trouvée"><p>Essayez un seul ingrédient, ou retirez un filtre.</p>{(n > 0 || q) && <Button onClick={() => { setF(NO_FILTERS); setQ(''); setParams({}, { replace: true }) }}>Tout effacer</Button>}</Empty>
          : <Empty icon={UtensilsCrossed} title={favoritesOnly ? 'Pas encore de favori' : 'Rien ici pour l’instant'}><p>{favoritesOnly ? 'Touchez le cœur d’une recette pour la retrouver ici.' : 'Les recettes de cette rubrique apparaîtront ici.'}</p>{me.canEdit && !favoritesOnly && <Link to={`/recettes/nouvelle${categoryId ? `?categorie=${categoryId}` : ''}`} className={btn('primary')}>Ajouter une recette</Link>}</Empty>}
      {results.length > limit && <div className="mt-8 text-center"><Button onClick={() => setLimit(limit + PAGE)}>Afficher plus de recettes</Button></div>}

      <Sheet open={sheet} onClose={() => setSheet(false)} title="Filtres" footer={<><Button variant="ghost" onClick={() => setF(NO_FILTERS)}>Tout effacer</Button><Button variant="primary" onClick={() => setSheet(false)}>Voir {plural(results.length, 'recette')}</Button></>}>
        <div className="space-y-6">
          {!categoryId && <Field label="Catégorie"><CategorySelect value={f.category} onChange={(category) => set({ category })} empty="Toutes" /></Field>}
          <Group label="Préparation" value={f.maxPrep} options={[[15, '15 min ou moins'], [30, '30 min ou moins'], [60, '1 h ou moins']]} onChange={(maxPrep) => set({ maxPrep })} />
          <Group label="Cuisson" value={f.maxCook} options={[[0, 'Sans cuisson'], [20, '20 min ou moins'], [45, '45 min ou moins']]} onChange={(maxCook) => set({ maxCook })} />
          <Group label="Difficulté" value={f.difficulty} options={[['facile', 'Facile'], ['moyen', 'Moyen'], ['difficile', 'Difficile']]} onChange={(difficulty) => set({ difficulty })} />
          <Group label="Nombre de personnes" value={f.servings} options={[[2, '2 et plus'], [4, '4 et plus'], [6, '6 et plus'], [8, '8 et plus']]} onChange={(servings) => set({ servings })} />
          <Field label="Contient tous ces ingrédients" hint="Séparez-les par des virgules."><input className="field" value={f.ingredients} onChange={(e) => set({ ingredients: e.target.value })} placeholder="œufs, fromage" /></Field>
          {cuisines.length > 0 && <Field label="Type de cuisine"><select className="field" value={f.cuisine ?? ''} onChange={(e) => set({ cuisine: e.target.value || null })}><option value="">Tous</option>{cuisines.map((c) => <option key={c}>{c}</option>)}</select></Field>}
          <Group label="Déjà cuisinée par moi" value={f.cooked} options={[['oui', 'Déjà réalisée'], ['jamais', 'Jamais testée']]} onChange={(cooked) => set({ cooked })} />
          <div className="divide-y divide-line">
            {!favoritesOnly && <Switch label="Mes favoris seulement" checked={f.favorites} onChange={(v) => set({ favorites: v })} />}
            <Switch label="Ajoutées ces 30 derniers jours" checked={f.recent} onChange={(v) => set({ recent: v })} />
            <Switch label="Recettes archivées" checked={f.archived} onChange={(v) => set({ archived: v })} />
          </div>
        </div>
      </Sheet>
    </>
  )
}
function Group<V extends string | number>({ label, value, options, onChange }: { label: string; value: V | null | string | number; options: [V, string][]; onChange: (v: V | null) => void }) {
  return <fieldset><legend className="mb-2 text-sm font-medium">{label}</legend><div className="flex flex-wrap gap-2">{options.map(([v, l]) => <Chip key={v} active={value === v} onClick={() => onChange(value === v ? null : v)}>{l}</Chip>)}</div></fieldset>
}
export function CategorySelect({ value, onChange, empty }: { value: string | null; onChange: (v: string | null) => void; empty: string }) {
  const { roots, children } = useCategoryTree()
  return <select className="field" value={value ?? ''} onChange={(e) => onChange(e.target.value || null)}><option value="">{empty}</option>{roots.map((r) => <optgroup key={r.id} label={r.name}><option value={r.id}>{r.name}</option>{children(r.id).map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}</optgroup>)}</select>
}
