import { ArrowDown, ArrowUp, Camera, ChevronDown, ClipboardPaste, ImagePlus, Plus, Trash2, X } from 'lucide-react'
import { useEffect, useRef, useState, type ReactNode } from 'react'
import { Link, useLocation, useNavigate, useParams, useSearchParams } from 'react-router'
import { attempt, btn, Button, Chip, cx, Empty, Field, IconButton, Loading, Notice, NumberInput, PageTitle, Picture, Spinner } from '../../components/ui'
import { toast } from '../../components/toast'
import { useCatalogQuery, useCategoryTree, useMe, useNameOf, useRecipe, useRecipes, useRows } from '../../data/hooks'
import { uploadPhoto } from '../../data/photos'
import { saveRecipe } from '../../data/recipes'
import { formatDateTime, formatMinutes } from '../../lib/format'
import { parseIngredient } from '../../lib/importParser'
import { changedFields } from '../../lib/merge'
import { clean, emptyIngredient, emptyRecipe, emptyStep, toContent, uid, validate } from '../../lib/recipe'
import { friendly } from '../../lib/supabase'
import { useOutbox, type RecipeOp } from '../../lib/outbox'
import { parseNumber } from '../../lib/units'
import type { Difficulty, Ingredient, Recipe, RecipeContent, Step } from '../../types'
import { ConflictDialog } from './ConflictDialog'
import { CategorySelect } from './RecipesPage'
import { UnitSelect } from './UnitSelect'

interface Draft { content: RecipeContent; base: RecipeContent | null; version: number | null; at: number }
/** Brouillon enregistré à chaque frappe : une fermeture accidentelle ne perd rien. */
const drafts = {
  key: (user: string, id: string) => `carnet-brouillon:${user}:${id}`,
  read(k: string): Draft | null { try { return JSON.parse(localStorage.getItem(k) ?? 'null') } catch { return null } },
  write(k: string, d: Draft) { try { localStorage.setItem(k, JSON.stringify(d)) } catch { /* plein */ } },
  clear(k: string) { localStorage.removeItem(k) },
}

export default function EditPage() {
  const { id } = useParams()
  const [q] = useSearchParams()
  const recipe = useRecipe(id)
  const { isFetching } = useCatalogQuery()
  const settings = useRows('app_settings')[0]
  const state = useLocation().state as { draft?: RecipeContent; missing?: string[]; warnings?: string[] } | null
  const opId = q.get('attente')
  const op = useOutbox((s) => s.ops.find((o) => o.id === opId)) as RecipeOp | undefined
  // une fois ouvert, le formulaire garde son point de départ, même si la recette change ailleurs
  const [start] = useState<Draft | null>(() => {
    if (op) return { content: op.recipe, base: op.base, version: op.version, at: 0 }
    if (id) return recipe ? { content: toContent(recipe), base: toContent(recipe), version: recipe.version || null, at: 0 } : null
    return { content: state?.draft ?? emptyRecipe({ servings: settings?.default_servings ?? 4, main_category_id: q.get('categorie') }), base: null, version: null, at: 0 }
  })
  if (!start) return isFetching && !recipe ? <Loading /> : recipe ? <Reload /> : <Empty title="Recette introuvable"><Link className={btn('primary')} to="/recettes">Voir les recettes</Link></Empty>
  return <Form start={start} current={recipe} conflictNow={op?.status === 'conflit'} imported={state} isNew={!id} fromOp={!!op} />
}
/** La recette est arrivée après l'ouverture de la page : on remonte le formulaire. */
function Reload() { const nav = useNavigate(), { pathname } = useLocation(); useEffect(() => { nav('/', { replace: true }); setTimeout(() => nav(pathname, { replace: true })) }, [nav, pathname]); return <Loading /> }

function Form({ start, current, conflictNow, imported, isNew, fromOp }: { start: Draft; current?: Recipe; conflictNow: boolean; imported: { missing?: string[]; warnings?: string[] } | null; isNew: boolean; fromOp: boolean }) {
  const nav = useNavigate()
  const me = useMe(), nameOf = useNameOf()
  const key = drafts.key(me.id, isNew ? 'nouvelle' : start.content.id)
  const [r, setR] = useState(start.content), [meta, setMeta] = useState({ base: start.base, version: start.version })
  const [found, setFound] = useState(() => { const d = drafts.read(key); return d && !fromOp && changedFields(d.content, start.content).length ? d : null })
  const [errors, setErrors] = useState<string[]>([]), [busy, setBusy] = useState(false), [uploading, setUploading] = useState(0)
  const [theirs, setTheirs] = useState<Recipe | null>(conflictNow && current ? current : null)
  const dirty = useRef(!!imported)
  const recipes = useRecipes()
  const set = (p: Partial<RecipeContent> | ((r: RecipeContent) => Partial<RecipeContent>)) => { dirty.current = true; setR((x) => ({ ...x, ...(typeof p === 'function' ? p(x) : p) })) }
  useEffect(() => { if (!dirty.current || found) return; const t = setTimeout(() => drafts.write(key, { content: r, ...meta, at: Date.now() }), 400); return () => clearTimeout(t) }, [r, meta, key, found])

  const save = async (content = r, version = meta.version, base = meta.base) => {
    const e = validate(content); setErrors(e)
    if (e.length) { window.scrollTo({ top: 0, behavior: 'smooth' }); return }
    if (uploading) { toast('Une photo est encore en cours d’envoi.', 'error'); return }
    setBusy(true)
    try {
      const res = await saveRecipe(content, base, version)
      if (res.status === 'conflict') { setR(content); setMeta({ base, version }); setTheirs(res.recipe); return }
      dirty.current = false; drafts.clear(key); setTheirs(null)
      toast(res.status === 'ok' ? 'Recette enregistrée' : 'Enregistrée sur cet appareil. Elle sera envoyée au retour du réseau.')
      nav(`/recettes/${content.id}`, { replace: true })
    } catch (x) { setErrors([friendly(x)]); setTheirs(null); window.scrollTo({ top: 0, behavior: 'smooth' }) } finally { setBusy(false) }
  }
  const asCopy = () => save({ ...clean(r), id: uid(), title: `${r.title} (ma version)`.slice(0, 160), ingredients: r.ingredients.map((i) => ({ ...i, id: uid() })), steps: r.steps.map((s) => ({ ...s, id: uid() })), photos: r.photos.map((p) => ({ ...p, id: uid() })) }, null, null)
  const addPhoto = async (file: File | undefined, done: (p: { id: string; path: string; thumb_path: string }) => void) => {
    if (!file) return
    setUploading((n) => n + 1)
    await attempt(async () => done(await uploadPhoto(file)))
    setUploading((n) => n - 1)
  }
  const names = [...new Set(recipes.flatMap((x) => x.ingredients.map((i) => i.name)))].slice(0, 400)
  const cuisines = [...new Set(recipes.map((x) => x.cuisine).filter(Boolean))]
  const changedElsewhere = !!current && meta.version != null && current.version > meta.version && !current.pending && !theirs

  return (
    <form onSubmit={(e) => { e.preventDefault(); void save() }} className="mx-auto max-w-3xl">
      <PageTitle back actions={isNew && !imported && <Link to="/importer" className={btn('outline', 'sm')}><ClipboardPaste size={16} />Importer</Link>}>{isNew ? 'Nouvelle recette' : 'Modifier la recette'}</PageTitle>
      <div className="mb-6 space-y-3">
        {found && <Notice><p>Un brouillon non enregistré du {formatDateTime(new Date(found.at).toISOString())} existe{found.content.title && ` : « ${found.content.title} »`}.</p><div className="mt-2 flex gap-2"><Button size="sm" variant="primary" onClick={() => { setR(found.content); setMeta({ base: found.base, version: found.version }); dirty.current = true; setFound(null) }}>Reprendre le brouillon</Button><Button size="sm" onClick={() => { drafts.clear(key); setFound(null) }}>L’ignorer</Button></div></Notice>}
        {imported?.missing && <Notice tone="warn"><b>Vérifiez avant d’enregistrer.</b> {imported.missing.length ? `Non trouvé dans la source : ${imported.missing.join(', ')}.` : 'Toutes les rubriques ont été trouvées.'}{imported.warnings?.map((w) => <span key={w} className="block">{w}</span>)}</Notice>}
        {changedElsewhere && <Notice tone="warn">{nameOf(current.updated_by)} vient d’enregistrer une nouvelle version de cette recette. Continuez sans crainte : à l’enregistrement, vous pourrez réunir les deux.</Notice>}
        {errors.length > 0 && <div role="alert"><Notice tone="warn"><ul>{errors.map((e) => <li key={e}>{e}</li>)}</ul></Notice></div>}
      </div>

      <div className="space-y-10">
        <Block>
          <Field label="Nom de la recette"><input className="field text-xl" value={r.title} maxLength={160} onChange={(e) => set({ title: e.target.value })} placeholder="Gratin de courgettes" /></Field>
          <div><p className="mb-1.5 text-sm font-medium">Photos</p><div className="flex flex-wrap gap-3">
            {r.photos.map((p, i) => <figure key={p.id} className="w-28"><div className="relative aspect-square overflow-hidden rounded-2xl"><Picture path={p.thumb_path} alt={`Photo ${i + 1}`} /><button type="button" aria-label={`Retirer la photo ${i + 1}`} onClick={() => set((x) => ({ photos: x.photos.filter((y) => y.id !== p.id) }))} className="absolute top-1 right-1 grid size-9 place-items-center rounded-full bg-card/90"><X size={16} /></button></div><figcaption className="mt-1 text-center text-sm">{i === 0 ? <span className="text-muted">Principale</span> : <button type="button" className="min-h-8 underline" onClick={() => set((x) => ({ photos: [p, ...x.photos.filter((y) => y.id !== p.id)] }))}>Mettre en 1er</button>}</figcaption></figure>)}
            <PhotoButton busy={uploading > 0} label={r.photos.length ? 'Ajouter' : 'Ajouter une photo'} onFile={(f) => addPhoto(f, (p) => set((x) => ({ photos: [...x.photos, p] })))} />
          </div></div>
          <Field label="Catégorie principale"><CategorySelect value={r.main_category_id} onChange={(main_category_id) => set({ main_category_id })} empty="Choisir…" /></Field>
          <div className="grid grid-cols-3 gap-3">{([['prep_minutes', 'Préparation'], ['cook_minutes', 'Cuisson'], ['rest_minutes', 'Repos']] as const).map(([k, l]) => <Field key={k} label={l} hint="minutes"><NumberInput inputMode="numeric" value={r[k] || null} placeholder="0" onChange={(v) => set({ [k]: Math.round(v ?? 0) })} /></Field>)}</div>
          <p className="text-muted">Temps total : <b className="text-ink">{formatMinutes(r.prep_minutes + r.cook_minutes + r.rest_minutes)}</b></p>
          <div className="grid gap-5 sm:grid-cols-[10rem_1fr]"><Field label="Nombre de personnes"><NumberInput inputMode="numeric" value={r.servings} onChange={(v) => set({ servings: Math.round(v ?? 0) })} /></Field>
            <fieldset><legend className="mb-1.5 text-sm font-medium">Difficulté</legend><div className="flex flex-wrap gap-2">{([['facile', 'Facile'], ['moyen', 'Moyen'], ['difficile', 'Difficile']] as [Difficulty, string][]).map(([v, l]) => <Chip key={v} active={r.difficulty === v} onClick={() => set({ difficulty: r.difficulty === v ? null : v })}>{l}</Chip>)}</div></fieldset></div>
        </Block>

        <Block title="Ingrédients"><Ingredients list={r.ingredients} names={names} onChange={(fn) => set((x) => ({ ingredients: fn(x.ingredients) }))} /></Block>

        <Block title="Étapes">
          <ol className="space-y-4">{r.steps.map((s, i) => <StepEditor key={s.id} step={s} index={i} last={i === r.steps.length - 1}
            onChange={(p) => set((x) => ({ steps: x.steps.map((y) => (y.id === s.id ? { ...y, ...p } : y)) }))} onMove={(d) => set((x) => ({ steps: move(x.steps, i, d) }))} onRemove={() => set((x) => ({ steps: x.steps.filter((y) => y.id !== s.id) }))}
            photo={<PhotoButton small busy={uploading > 0} label="Photo de l’étape" onFile={(f) => addPhoto(f, (p) => set((x) => ({ steps: x.steps.map((y) => (y.id === s.id ? { ...y, photo_path: p.path } : y)) })))} />} />)}</ol>
          <Button onClick={() => set((x) => ({ steps: [...x.steps, emptyStep()] }))}><Plus size={18} />Ajouter une étape</Button>
        </Block>

        <details className="group rounded-[2rem] bg-sand p-6" open={!isNew || undefined}>
          <summary className="flex min-h-11 list-none items-center justify-between gap-3 [&::-webkit-details-marker]:hidden"><span><span className="font-display text-2xl">Plus de détails</span><span className="block text-muted">Description, four, matériel, astuces, tags…</span></span><ChevronDown className="shrink-0 transition-transform group-open:rotate-180" /></summary>
          <div className="mt-6 space-y-5">
            <Area label="Description" value={r.description} onChange={(description) => set({ description })} />
            <Categories value={r.category_ids} main={r.main_category_id} onChange={(category_ids) => set({ category_ids })} />
            <div className="grid gap-5 sm:grid-cols-2">
              <Field label="Origine ou type de cuisine"><input className="field" list="cuisines" value={r.cuisine} onChange={(e) => set({ cuisine: e.target.value })} placeholder="Italienne, familiale…" /></Field>
              <Field label="Mode de cuisson"><input className="field" list="modes" value={r.cooking_mode} onChange={(e) => set({ cooking_mode: e.target.value })} /></Field>
              <Field label="Température du four (°C)"><NumberInput inputMode="numeric" value={r.oven_temp} onChange={(v) => set({ oven_temp: v == null ? null : Math.round(v) })} /></Field>
              <Field label="Source (lien)"><input className="field" type="url" value={r.source_url} onChange={(e) => set({ source_url: e.target.value.trim() })} placeholder="https://" /></Field>
            </div>
            <Tags label="Matériel" value={r.equipment} onChange={(equipment) => set({ equipment })} placeholder="Plat à gratin" />
            <Area label="Astuces" value={r.tips} onChange={(tips) => set({ tips })} /><Area label="Variantes" value={r.variants} onChange={(variants) => set({ variants })} /><Area label="Conservation" value={r.storage} onChange={(storage) => set({ storage })} />
            <Tags label="Allergènes" value={r.allergens} onChange={(allergens) => set({ allergens })} placeholder="Gluten" suggestions={['Gluten', 'Lait', 'Œufs', 'Fruits à coque', 'Arachides', 'Soja', 'Poisson', 'Crustacés', 'Mollusques', 'Moutarde', 'Céleri', 'Sésame', 'Sulfites', 'Lupin']} />
            <Tags label="Tags" value={r.tags} onChange={(tags) => set({ tags })} placeholder="Été, batch cooking…" />
          </div>
        </details>
      </div>
      <datalist id="cuisines">{cuisines.map((c) => <option key={c} value={c} />)}</datalist><datalist id="modes">{['Four', 'Poêle', 'Casserole', 'Cocotte', 'Vapeur', 'Barbecue', 'Friteuse', 'Micro-ondes', 'Sans cuisson'].map((c) => <option key={c} value={c} />)}</datalist>

      <div className="sticky bottom-[calc(env(safe-area-inset-bottom)+4.5rem)] z-20 mt-10 flex gap-3 rounded-full border border-line bg-paper p-2 shadow-lg lg:bottom-5">
        <Button variant="ghost" onClick={() => { drafts.clear(key); dirty.current = false; nav(-1) }}>Annuler</Button><Button type="submit" variant="primary" className="grow" busy={busy}>Enregistrer la recette</Button>
      </div>
      {theirs && <ConflictDialog base={meta.base} mine={clean(r)} theirs={theirs} busy={busy} onClose={() => setTheirs(null)} onCopy={asCopy} onResolve={(m) => void save(m, theirs.version, toContent(theirs))} />}
    </form>
  )
}

function move<T>(a: T[], i: number, d: number): T[] { const b = [...a], j = i + d; if (j < 0 || j >= a.length) return a; [b[i], b[j]] = [b[j], b[i]]; return b }
const Block = ({ title, children }: { title?: string; children: ReactNode }) => <section className="space-y-5">{title && <h2 className="text-2xl">{title}</h2>}{children}</section>
const Area = ({ label, value, onChange }: { label: string; value: string; onChange: (v: string) => void }) => <Field label={label}><textarea className="field" rows={2} value={value} onChange={(e) => onChange(e.target.value)} /></Field>

function PhotoButton({ onFile, label, busy, small }: { onFile: (f: File | undefined) => void; label: string; busy: boolean; small?: boolean }) {
  const I = small ? Camera : ImagePlus
  return <label className={cx('cursor-pointer', small ? btn('outline', 'sm') : 'grid h-28 w-36 place-content-center justify-items-center gap-2 rounded-2xl border-2 border-dashed border-line text-sm text-muted hover:bg-sand', 'has-focus-visible:outline-2 has-focus-visible:outline-accent')}>{busy ? <Spinner /> : <I size={small ? 16 : 26} />}{busy ? 'Envoi…' : label}<input type="file" accept="image/*" className="sr-only" disabled={busy} onChange={(e) => { onFile(e.target.files?.[0]); e.target.value = '' }} /></label>
}

function Ingredients({ list, names, onChange }: { list: Ingredient[]; names: string[]; onChange: (fn: (l: Ingredient[]) => Ingredient[]) => void }) {
  const [line, setLine] = useState('')
  const add = (text: string) => { const items = text.split(/\n+/).map((l) => l.trim()).filter(Boolean).map(parseIngredient).filter((i) => i.name); if (items.length) onChange((l) => [...l, ...items]); setLine('') }
  const patch = (id: string, p: Partial<Ingredient>) => onChange((l) => l.map((x) => (x.id === id ? { ...x, ...p } : x)))
  return (
    <div className="space-y-4">
      <ul className="space-y-3">{list.map((i, k) => (
        <li key={i.id} className="rounded-2xl bg-sand p-3">
          <div className="grid grid-cols-[5.5rem_1fr_auto] items-center gap-2 sm:grid-cols-[5.5rem_10rem_1fr_auto]">
            <NumberInput aria-label="Quantité" placeholder="Qté" value={i.quantity} parse={parseNumber} onChange={(quantity) => patch(i.id, { quantity })} />
            <UnitSelect value={i.unit} onChange={(unit) => patch(i.id, { unit })} />
            <IconButton label={`Retirer ${i.name || 'cet ingrédient'}`} className="sm:order-last" onClick={() => onChange((l) => l.filter((x) => x.id !== i.id))}><Trash2 size={18} /></IconButton>
            <input aria-label="Ingrédient" list="ingredients-connus" className="field col-span-3 sm:col-span-1" value={i.name} placeholder="Ingrédient" onChange={(e) => patch(i.id, { name: e.target.value })} />
          </div>
          <div className="mt-1.5 flex items-center gap-1 text-sm">
            <label className="flex min-h-10 items-center gap-2 pr-2 pl-1"><input type="checkbox" className="size-5 accent-[var(--accent)]" checked={i.optional} onChange={(e) => patch(i.id, { optional: e.target.checked })} />Facultatif</label>
            <input aria-label="Précision" className="min-h-10 min-w-0 grow bg-transparent px-2 placeholder:text-muted" value={i.note} placeholder="Précision (râpé, bio…)" onChange={(e) => patch(i.id, { note: e.target.value })} />
            <IconButton label="Monter" disabled={k === 0} onClick={() => onChange((l) => move(l, k, -1))}><ArrowUp size={16} /></IconButton><IconButton label="Descendre" disabled={k === list.length - 1} onClick={() => onChange((l) => move(l, k, 1))}><ArrowDown size={16} /></IconButton>
          </div>
        </li>
      ))}</ul>
      <div><label htmlFor="ajout-rapide" className="mb-1.5 block text-sm font-medium">Ajout rapide</label>
        <div className="flex gap-2"><textarea id="ajout-rapide" rows={1} enterKeyHint="done" className="field grow resize-none" value={line} placeholder="200 g de farine" onChange={(e) => setLine(e.target.value)}
          onPaste={(e) => { const t = e.clipboardData.getData('text'); if (t.includes('\n')) { e.preventDefault(); add(t) } }} onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); add(line) } }} />
          <Button variant="primary" onClick={() => (line.trim() ? add(line) : onChange((l) => [...l, emptyIngredient()]))}><Plus size={18} />Ajouter</Button></div>
        <p className="mt-1 text-sm text-muted">Écrivez l’ingrédient comme vous le diriez. Vous pouvez aussi coller toute une liste.</p></div>
      <datalist id="ingredients-connus">{names.map((n) => <option key={n} value={n} />)}</datalist>
    </div>
  )
}

function StepEditor({ step: s, index, last, onChange, onMove, onRemove, photo }: { step: Step; index: number; last: boolean; onChange: (p: Partial<Step>) => void; onMove: (d: number) => void; onRemove: () => void; photo: ReactNode }) {
  const int = (v: number | null) => (v == null ? null : Math.round(v))
  const area = useRef<HTMLTextAreaElement>(null)
  useEffect(() => { const a = area.current; if (a) { a.style.height = 'auto'; a.style.height = a.scrollHeight + 2 + 'px' } }, [s.body])
  return (
    <li className="space-y-3 rounded-2xl bg-sand p-4">
      <div className="flex items-center"><span className="grow font-display text-xl">Étape {index + 1}</span><IconButton label="Monter l’étape" disabled={!index} onClick={() => onMove(-1)}><ArrowUp size={18} /></IconButton><IconButton label="Descendre l’étape" disabled={last} onClick={() => onMove(1)}><ArrowDown size={18} /></IconButton><IconButton label="Supprimer l’étape" onClick={onRemove}><Trash2 size={18} /></IconButton></div>
      <input aria-label={`Titre de l’étape ${index + 1}`} className="field" value={s.title} placeholder="Titre court (facultatif)" onChange={(e) => onChange({ title: e.target.value })} />
      <textarea ref={area} aria-label={`Texte de l’étape ${index + 1}`} className="field resize-none" rows={3} value={s.body} placeholder="Laver les courgettes, retirer les extrémités puis les couper en rondelles fines." onChange={(e) => onChange({ body: e.target.value })} />
      <div className="grid grid-cols-3 gap-2"><Field label="Durée (min)"><NumberInput inputMode="numeric" value={s.duration_minutes} onChange={(v) => onChange({ duration_minutes: int(v) })} /></Field><Field label="Minuteur (min)"><NumberInput value={s.timer_minutes} onChange={(v) => onChange({ timer_minutes: v || null })} /></Field><Field label="Temp. (°C)"><NumberInput inputMode="numeric" value={s.temperature} onChange={(v) => onChange({ temperature: int(v) })} /></Field></div>
      {s.photo_path ? <div className="relative w-40 overflow-hidden rounded-2xl"><div className="aspect-video"><Picture path={s.photo_path} alt={`Étape ${index + 1}`} /></div><button type="button" aria-label="Retirer la photo de l’étape" onClick={() => onChange({ photo_path: null })} className="absolute top-1 right-1 grid size-9 place-items-center rounded-full bg-card/90"><X size={16} /></button></div> : photo}
    </li>
  )
}

function Categories({ value, main, onChange }: { value: string[]; main: string | null; onChange: (v: string[]) => void }) {
  const { roots, children, byId } = useCategoryTree()
  const chosen = value.filter((v) => v !== main && byId.has(v))
  return <div><p className="mb-1.5 text-sm font-medium">Autres catégories</p><div className="flex flex-wrap items-center gap-2">{chosen.map((c) => <Chip key={c} active onClick={() => onChange(value.filter((v) => v !== c))}>{byId.get(c)!.name} ×</Chip>)}
    <select aria-label="Ajouter une catégorie" className="field w-auto" value="" onChange={(e) => e.target.value && onChange([...new Set([...value, e.target.value])])}><option value="">Ajouter…</option>{roots.map((r) => <optgroup key={r.id} label={r.name}>{children(r.id).filter((c) => !value.includes(c.id) && c.id !== main).map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}</optgroup>)}</select></div></div>
}
function Tags({ label, value, onChange, placeholder, suggestions = [] }: { label: string; value: string[]; onChange: (v: string[]) => void; placeholder?: string; suggestions?: string[] }) {
  const [t, setT] = useState('')
  const id = 'tags-' + label
  const add = (s = t) => { const v = s.split(',').map((x) => x.trim()).filter((x) => x && !value.includes(x)); if (v.length) onChange([...value, ...v]); setT('') }
  return <div><label htmlFor={id} className="mb-1.5 block text-sm font-medium">{label}</label>{value.length > 0 && <div className="mb-2 flex flex-wrap gap-2">{value.map((v) => <Chip key={v} active onClick={() => onChange(value.filter((x) => x !== v))}>{v} ×</Chip>)}</div>}
    <div className="flex gap-2"><input id={id} className="field" list={suggestions.length ? id + '-l' : undefined} value={t} placeholder={placeholder} onChange={(e) => setT(e.target.value)} onBlur={() => add()} onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); add() } }} /><Button onClick={() => add()}>Ajouter</Button></div>{suggestions.length > 0 && <datalist id={id + '-l'}>{suggestions.map((s) => <option key={s} value={s} />)}</datalist>}</div>
}
