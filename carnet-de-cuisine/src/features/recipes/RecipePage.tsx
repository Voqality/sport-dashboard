import { Archive, CalendarDays, CookingPot, Copy, Ellipsis, FileDown, FolderPlus, History, Pencil, Printer, Share2, ShoppingBasket, Trash2, Undo2 } from 'lucide-react'
import { useEffect, useState, type ReactNode } from 'react'
import { Link, useNavigate, useParams } from 'react-router'
import { attempt, btn, Button, categoryIcon, confirmAsk, cx, Empty, FavButton, Loading, NumberInput, PageTitle, Picture, Sheet, Stars, Stepper } from '../../components/ui'
import { toast } from '../../components/toast'
import { useCatalogQuery, useCategoryTree, useMe, useNameOf, useRecipe, useRows, useUserData } from '../../data/hooks'
import { saveRecipe, setRecipeState } from '../../data/recipes'
import { DIFFICULTY, formatDate, formatMinutes, plural } from '../../lib/format'
import { duplicate, toPlainText } from '../../lib/recipe'
import { formatIngredient, scaled } from '../../lib/units'
import type { Recipe } from '../../types'
import { AddToCollection } from '../collections/AddToCollection'
import { AddToShopping } from '../shopping/AddToShopping'
import { AddToPlan } from '../planning/AddToPlan'
import { CostPanel } from './CostPanel'
import { HistorySheet } from './HistorySheet'

export default function RecipePage() {
  const { id } = useParams()
  const recipe = useRecipe(id)
  const { isFetching } = useCatalogQuery()
  if (!recipe) return isFetching ? <Loading /> : <Empty title="Recette introuvable"><p>Elle a peut-être été supprimée.</p><Link to="/recettes" className={btn('primary')}>Voir les recettes</Link></Empty>
  return <View key={recipe.id} recipe={recipe} />
}

function View({ recipe: r }: { recipe: Recipe }) {
  const nav = useNavigate()
  const me = useMe()
  const nameOf = useNameOf()
  const tree = useCategoryTree()
  const user = useUserData(r.id)
  const logs = useRows('cook_logs').filter((l) => l.recipe_id === r.id).sort((a, b) => b.cooked_at.localeCompare(a.cooked_at))
  const [servings, setServings] = useState(r.servings)
  const [sheet, setSheet] = useState<null | 'menu' | 'courses' | 'planning' | 'collection' | 'historique' | 'quantites'>(null)
  const [photo, setPhoto] = useState(0)
  const { ready, save } = user
  useEffect(() => { if (ready) save({ last_viewed_at: new Date().toISOString() }).catch(() => {}) }, [r.id, ready]) // eslint-disable-line

  const qty = (i: Recipe['ingredients'][number]) => scaled(i.quantity, r.servings, servings, user.overrides[i.id])
  const adjusted = Object.keys(user.overrides).some((k) => r.ingredients.some((i) => i.id === k))
  const lines = r.ingredients.map((i) => formatIngredient(i.name, qty(i), i.unit))
  const cats = [...new Set([r.main_category_id, ...r.category_ids])].map((c) => tree.byId.get(c ?? '')).filter((c) => !!c)
  const share = async () => {
    const text = toPlainText({ ...r, servings }, lines)
    if (navigator.share) try { await navigator.share({ title: r.title, text }); return } catch (e) { if ((e as Error).name === 'AbortError') return }
    await attempt(() => navigator.clipboard.writeText(text), 'Recette copiée : collez-la où vous voulez')
  }
  const pdf = () => attempt(async () => (await import('../../lib/pdf')).recipesToPdf([{ ...r, servings }], r.title, new Map([[r.id, lines]])))
  const copy = () => attempt(async () => { const c = duplicate(r); await saveRecipe(c, null, null, 'Copie de ' + r.title); nav(`/recettes/${c.id}/modifier`) }, 'Copie créée')
  const archive = () => attempt(async () => { await setRecipeState(r.id, r.archived_at ? 'unarchive' : 'archive'); setSheet(null) }, r.archived_at ? 'Recette sortie des archives' : 'Recette archivée')
  const trash = async () => {
    if (await confirmAsk({ title: 'Supprimer cette recette ?', text: `« ${r.title} » ira dans la corbeille. Vous pourrez la restaurer depuis les paramètres.`, confirm: 'Supprimer', danger: true }) && await attempt(() => setRecipeState(r.id, 'trash'), 'Recette mise à la corbeille')) nav('/recettes', { replace: true })
  }
  const Item = ({ icon: I, label, onClick, danger }: { icon: typeof Copy; label: string; onClick: () => void; danger?: boolean }) => <li><button type="button" onClick={onClick} className={cx('flex min-h-13 w-full items-center gap-4 rounded-xl px-3 text-left text-lg hover:bg-sand', danger && 'text-danger')}><I size={20} />{label}</button></li>
  const close = (fn: () => unknown) => () => { setSheet(null); void fn() }
  const Fact = ({ label, children }: { label: string; children: ReactNode }) => <div><dt className="text-sm text-muted">{label}</dt><dd className="font-medium">{children}</dd></div>
  const Text = ({ title, children }: { title: string; children?: string }) => children ? <section><h2 className="mb-2 text-2xl">{title}</h2><p className="whitespace-pre-line">{children}</p></section> : null

  if (r.deleted_at) return <Empty title="Recette dans la corbeille"><p>« {r.title} » a été supprimée.</p>{me.isAdmin && <Button variant="primary" onClick={() => attempt(() => setRecipeState(r.id, 'restore'), 'Recette restaurée')}><Undo2 size={18} />Restaurer</Button>}</Empty>
  return (
    <article>
      <PageTitle back actions={<>{me.canEdit && <Link to={`/recettes/${r.id}/modifier`} className={btn()}><Pencil size={17} />Modifier</Link>}<FavButton id={r.id} className="border border-line" /><button type="button" aria-label="Plus d’actions" onClick={() => setSheet('menu')} className="grid size-11 place-items-center rounded-full border border-line bg-card"><Ellipsis /></button></>}><span className="sr-only">{r.title}</span></PageTitle>
      {r.pending && <p className="mb-4 rounded-2xl bg-warn-bg px-4 py-3 text-warn">{r.pending === 'conflit' ? 'Vos modifications attendent un choix : quelqu’un d’autre a modifié cette recette entre-temps.' : 'Vos modifications sont sur cet appareil et partiront au retour du réseau.'}</p>}

      <div className="grid gap-6 md:grid-cols-2 md:gap-10">
        <div className="no-print">
          <div className="aspect-4/3 overflow-hidden rounded-[2rem]"><Picture path={r.photos[photo]?.path} alt={`Photo : ${r.title}`} icon={categoryIcon(cats[0]?.name)} /></div>
          {r.photos.length > 1 && <div className="mt-3 flex gap-2 overflow-x-auto">{r.photos.map((p, i) => <button key={p.id} type="button" aria-label={`Photo ${i + 1}`} aria-pressed={i === photo} onClick={() => setPhoto(i)} className={cx('size-16 shrink-0 overflow-hidden rounded-xl', i === photo && 'ring-2 ring-accent ring-offset-2 ring-offset-paper')}><Picture path={p.thumb_path} alt="" /></button>)}</div>}
        </div>
        <div className="flex flex-col">
          <h1 className="text-4xl sm:text-5xl">{r.title}</h1>
          {r.description && <p className="mt-4 text-lg whitespace-pre-line text-muted">{r.description}</p>}
          <div className="no-print mt-4 flex flex-wrap gap-2">{cats.map((c) => <Link key={c.id} to={`/categorie/${c.id}`} className="rounded-full bg-sage-soft px-3 py-1.5 text-sm font-medium text-accent">{c.name}</Link>)}{r.archived_at && <span className="rounded-full bg-sand px-3 py-1.5 text-sm">Archivée</span>}</div>
          <dl className="mt-6 grid grid-cols-3 gap-x-4 gap-y-4 border-y border-line py-5">
            <Fact label="Préparation">{formatMinutes(r.prep_minutes)}</Fact><Fact label="Cuisson">{formatMinutes(r.cook_minutes)}</Fact>{r.rest_minutes > 0 && <Fact label="Repos">{formatMinutes(r.rest_minutes)}</Fact>}<Fact label="Temps total">{formatMinutes(r.total_minutes)}</Fact>
            {r.difficulty && <Fact label="Difficulté">{DIFFICULTY[r.difficulty]}</Fact>}{r.oven_temp != null && <Fact label="Four">{r.oven_temp} °C</Fact>}{r.cooking_mode && <Fact label="Mode de cuisson">{r.cooking_mode}</Fact>}{r.cuisine && <Fact label="Origine">{r.cuisine}</Fact>}
          </dl>
          {r.steps.length > 0 && <Link to={`/cuisine/${r.id}?personnes=${servings}`} className={cx(btn('primary', 'lg'), 'no-print mt-6 w-full')}><CookingPot />Lancer le Mode Cuisine</Link>}
          <div className="no-print mt-3 grid grid-cols-2 gap-2">{me.canEdit && <><Button onClick={() => setSheet('courses')}><ShoppingBasket size={18} />Courses</Button><Button onClick={() => setSheet('planning')}><CalendarDays size={18} />Planifier</Button></>}</div>
        </div>
      </div>

      <div className="mt-12 grid items-start gap-10 md:grid-cols-[minmax(17rem,5fr)_8fr]">
        <section className="print-plain rounded-[2rem] bg-sand p-6 md:sticky md:top-6">
          <div className="mb-4 flex flex-wrap items-center justify-between gap-3"><h2 className="text-2xl">Ingrédients</h2><div className="no-print"><Stepper label="Nombre de personnes" value={servings} onChange={setServings} /></div></div>
          <p className="mb-3 text-muted">Pour {plural(servings, 'personne')}{adjusted && ', avec vos ajustements'}</p>
          {r.ingredients.length ? <ul className="divide-y divide-line">{r.ingredients.map((i, k) => <li key={i.id} className="py-2.5 text-lg">{lines[k]}{user.overrides[i.id] != null && <span className="text-sm text-accent"> · ajusté</span>}{(i.note || i.optional) && <span className="block text-sm text-muted">{[i.note, i.optional && 'facultatif'].filter(Boolean).join(' · ')}</span>}</li>)}</ul> : <p className="text-muted">Aucun ingrédient renseigné.</p>}
          {r.ingredients.some((i) => i.quantity != null) && <Button size="sm" className="no-print mt-4" onClick={() => setSheet('quantites')}>Ajuster mes quantités</Button>}
          <CostPanel recipe={r} servings={servings} />
        </section>

        <div className="space-y-10">
          <section><h2 className="mb-5 text-2xl">Préparation</h2>
            {r.steps.length ? <ol className="space-y-7">{r.steps.map((s, i) => <li key={s.id} className="grid grid-cols-[2.5rem_1fr] gap-3"><span className="font-display text-3xl leading-none text-sage">{i + 1}</span><div>{s.title && <h3 className="mb-1 text-xl">{s.title}</h3>}<p className="text-lg whitespace-pre-line">{s.body}</p>{(!!s.duration_minutes || s.temperature != null) && <p className="mt-1.5 text-muted">{[s.duration_minutes && formatMinutes(s.duration_minutes), s.temperature != null && `${s.temperature} °C`].filter(Boolean).join(' · ')}</p>}{s.photo_path && <div className="no-print mt-3 aspect-video max-w-md overflow-hidden rounded-2xl"><Picture path={s.photo_path} alt={`Étape ${i + 1}`} /></div>}</div></li>)}</ol> : <p className="text-muted">Aucune étape renseignée.</p>}
          </section>
          <Text title="Matériel">{r.equipment.join(', ')}</Text><Text title="Astuces">{r.tips}</Text><Text title="Variantes">{r.variants}</Text><Text title="Conservation">{r.storage}</Text><Text title="Allergènes">{r.allergens.join(', ')}</Text>
          {r.tags.length > 0 && <p className="no-print flex flex-wrap gap-2">{r.tags.map((t) => <Link key={t} to={`/recettes?q=${encodeURIComponent(t)}`} className="rounded-full border border-line px-3 py-1.5 text-sm">{t}</Link>)}</p>}
          <PersonalNote note={user.note} save={(note) => save({ note })} />
          {logs.length > 0 && <section className="no-print"><h2 className="mb-1 text-2xl">Mes réalisations</h2><p className="mb-3 text-muted">{plural(logs.length, 'fois', 'fois')}, la dernière le {formatDate(logs[0].cooked_at)}</p><ul className="space-y-3">{logs.slice(0, 5).map((l) => <li key={l.id}><span className="flex flex-wrap items-center gap-3">{formatDate(l.cooked_at)}{l.rating && <Stars value={l.rating} size={16} />}</span>{l.comment && <span className="text-muted">{l.comment}</span>}</li>)}</ul></section>}
          <p className="no-print border-t border-line pt-4 text-sm text-muted">Ajoutée par {nameOf(r.created_by)} le {formatDate(r.created_at)}{r.version > 1 && `. Modifiée par ${nameOf(r.updated_by)} le ${formatDate(r.updated_at)}`}.{r.source_url && <> Source : <a className="break-all underline" href={r.source_url} target="_blank" rel="noopener noreferrer">{new URL(r.source_url).hostname}</a>.</>}</p>
        </div>
      </div>

      <Sheet open={sheet === 'menu'} onClose={() => setSheet(null)} title={r.title}><ul>
        <Item icon={Share2} label="Partager" onClick={close(share)} /><Item icon={Printer} label="Imprimer" onClick={close(() => setTimeout(() => window.print(), 100))} /><Item icon={FileDown} label="Télécharger en PDF" onClick={close(pdf)} />
        <Item icon={History} label="Historique des modifications" onClick={() => setSheet('historique')} />
        {me.canEdit && <><Item icon={FolderPlus} label="Ajouter à une collection" onClick={() => setSheet('collection')} /><Item icon={Copy} label="Dupliquer" onClick={close(copy)} /><Item icon={Archive} label={r.archived_at ? 'Sortir des archives' : 'Archiver'} onClick={archive} /></>}
        {me.isAdmin && <Item icon={Trash2} label="Supprimer" danger onClick={close(trash)} />}
      </ul></Sheet>
      <AddToShopping open={sheet === 'courses'} onClose={() => setSheet(null)} selection={[{ recipe: r, servings, overrides: user.overrides }]} />
      <AddToPlan open={sheet === 'planning'} onClose={() => setSheet(null)} recipe={r} servings={servings} />
      <AddToCollection open={sheet === 'collection'} onClose={() => setSheet(null)} recipeId={r.id} />
      {sheet === 'historique' && <HistorySheet recipe={r} onClose={() => setSheet(null)} />}
      <Sheet open={sheet === 'quantites'} onClose={() => setSheet(null)} title="Mes quantités" footer={<>{adjusted && <Button onClick={() => attempt(() => save({ overrides: {} }), 'Quantités d’origine rétablies')}>Tout rétablir</Button>}<Button variant="primary" onClick={() => setSheet(null)}>Terminé</Button></>}>
        <p className="mb-4 text-muted">Pour {plural(servings, 'personne')}. Ces ajustements ne concernent que vous : la recette commune ne change pas.</p>
        <ul className="space-y-2">{r.ingredients.filter((i) => i.quantity != null).map((i) => <li key={i.id} className="flex items-center gap-3"><span className="w-28 shrink-0"><NumberInput aria-label={`Quantité de ${i.name}`} value={qty(i)} onChange={(v) => { const o = { ...user.overrides }; if (v == null || Math.abs(v - scaled(i.quantity, r.servings, servings)!) < 1e-6) delete o[i.id]; else o[i.id] = (v * r.servings) / servings; void attempt(() => save({ overrides: o })) }} /></span><span>{formatIngredient(i.name, 1, i.unit).replace(/^1\s/, '')}</span></li>)}</ul>
      </Sheet>
    </article>
  )
}

function PersonalNote({ note, save }: { note: string; save: (n: string) => Promise<void> }) {
  const [text, setText] = useState<string | null>(null)
  return (
    <section className="no-print"><h2 className="text-2xl">Mes notes</h2><p className="mb-2 text-sm text-muted">Visibles par vous seul.</p>
      {text === null ? <button type="button" onClick={() => setText(note)} className="block min-h-13 w-full rounded-2xl border border-dashed border-line px-4 py-3 text-left whitespace-pre-line">{note || <span className="text-muted">Ajouter une note…</span>}</button>
        : <><textarea autoFocus aria-label="Mes notes" className="field" rows={3} value={text} onChange={(e) => setText(e.target.value)} /><div className="mt-2 flex gap-2"><Button size="sm" variant="primary" onClick={() => attempt(async () => { await save(text.trim()); setText(null); toast('Note enregistrée') })}>Enregistrer</Button><Button size="sm" onClick={() => setText(null)}>Annuler</Button></div></>}
    </section>
  )
}
