/** Composants d'interface réutilisables. */
import { ArrowLeft, Heart, Star, Users, X, ChefHat, Clock, Cookie, CakeSlice, Croissant, Salad, Soup, UtensilsCrossed, Wheat, type LucideIcon } from 'lucide-react'
import { useEffect, useRef, useState, type ButtonHTMLAttributes, type ReactNode } from 'react'
import { Link, useNavigate } from 'react-router'
import { create } from 'zustand'
import { useCategoryTree, useFavorites, useNameOf, useRows } from '../data/hooks'
import { usePhotoUrl } from '../data/photos'
import { fold } from '../lib/text'
import { friendly } from '../lib/supabase'
import { formatMinutes } from '../lib/format'
import type { Recipe } from '../types'
import { toast } from './toast'

export const cx = (...c: (string | false | null | undefined)[]) => c.filter(Boolean).join(' ')

/** Lance une action et explique simplement l'échec éventuel. */
export async function attempt(fn: () => unknown, done?: string): Promise<boolean> {
  try { await fn(); if (done) toast(done); return true } catch (e) { console.error(e); toast(friendly(e), 'error'); return false }
}

const VARIANTS = {
  primary: 'bg-accent text-on-accent hover:opacity-90', soft: 'bg-sand hover:bg-line', outline: 'border border-line bg-card hover:bg-sand',
  ghost: 'hover:bg-sand', danger: 'bg-danger text-paper hover:opacity-90',
}
type BtnProps = ButtonHTMLAttributes<HTMLButtonElement> & { variant?: keyof typeof VARIANTS; busy?: boolean; size?: 'md' | 'lg' | 'sm' }
export const btn = (variant: keyof typeof VARIANTS = 'outline', size: 'md' | 'lg' | 'sm' = 'md') =>
  cx('inline-flex items-center justify-center gap-2 rounded-full font-medium transition-colors disabled:opacity-45', size === 'lg' ? 'min-h-14 px-7 text-lg' : size === 'sm' ? 'min-h-10 px-3.5 text-sm' : 'min-h-11 px-5', VARIANTS[variant])
export function Button({ variant = 'outline', size = 'md', busy, className, children, ...p }: BtnProps) {
  return <button type="button" {...p} disabled={p.disabled || busy} aria-busy={busy} className={cx(btn(variant, size), className)}>{busy && <Spinner />}{children}</button>
}
export function IconButton({ label, className, children, ...p }: ButtonHTMLAttributes<HTMLButtonElement> & { label: string }) {
  return <button type="button" aria-label={label} title={label} {...p} className={cx('grid size-11 shrink-0 place-items-center rounded-full transition-colors hover:bg-sand disabled:opacity-35', className)}>{children}</button>
}
export const Spinner = () => <span className="inline-block size-4 animate-spin rounded-full border-2 border-current border-t-transparent" />
export const Loading = ({ text = 'Chargement…' }: { text?: string }) => <div role="status" className="flex items-center justify-center gap-3 py-20 text-muted"><Spinner />{text}</div>

export function Field({ label, hint, children, className }: { label: string; hint?: ReactNode; children: ReactNode; className?: string }) {
  return <label className={cx('block', className)}><span className="mb-1.5 block text-sm font-medium">{label}</span>{children}{hint && <span className="mt-1 block text-sm text-muted">{hint}</span>}</label>
}
export function Switch({ checked, onChange, label, hint }: { checked: boolean; onChange: (v: boolean) => void; label: string; hint?: string }) {
  return (
    <button type="button" role="switch" aria-checked={checked} onClick={() => onChange(!checked)} className="flex min-h-12 w-full items-center justify-between gap-4 py-1.5 text-left">
      <span><span className="block">{label}</span>{hint && <span className="block text-sm text-muted">{hint}</span>}</span>
      <span className={cx('relative h-7 w-12 shrink-0 rounded-full transition-colors', checked ? 'bg-accent' : 'bg-line')}><span className={cx('absolute top-1 size-5 rounded-full bg-card shadow transition-[left]', checked ? 'left-6' : 'left-1')} /></span>
    </button>
  )
}
export function Chip({ active, children, ...p }: ButtonHTMLAttributes<HTMLButtonElement> & { active?: boolean }) {
  return <button type="button" aria-pressed={active} {...p} className={cx('min-h-10 shrink-0 rounded-full border px-4 text-sm font-medium whitespace-nowrap transition-colors', active ? 'border-accent bg-accent text-on-accent' : 'border-line bg-card hover:bg-sand')}>{children}</button>
}
export function Empty({ icon: Icon = ChefHat, title, children }: { icon?: LucideIcon; title: string; children?: ReactNode }) {
  return <div className="mx-auto flex max-w-md flex-col items-center gap-3 px-4 py-14 text-center"><span className="grid size-16 place-items-center rounded-full bg-sage-soft text-accent"><Icon size={28} /></span><h2 className="text-xl">{title}</h2><div className="space-y-4 text-muted">{children}</div></div>
}
export function Notice({ tone = 'info', children }: { tone?: 'info' | 'warn'; children: ReactNode }) {
  return <div className={cx('rounded-2xl px-4 py-3 text-[0.95rem]', tone === 'warn' ? 'bg-warn-bg text-warn' : 'bg-sage-soft')}>{children}</div>
}
export function PageTitle({ children, back, actions, sub }: { children: ReactNode; back?: boolean | string; actions?: ReactNode; sub?: ReactNode }) {
  const nav = useNavigate()
  return (
    <header className="no-print mb-6 flex flex-wrap items-center gap-x-3 gap-y-3">
      {back && <IconButton label="Retour" className="-ml-2" onClick={() => (typeof back === 'string' ? nav(back) : window.history.length > 1 ? nav(-1) : nav('/'))}><ArrowLeft size={22} /></IconButton>}
      <div className="min-w-0 grow"><h1 className="text-[1.75rem] sm:text-4xl">{children}</h1>{sub && <p className="mt-1 text-muted">{sub}</p>}</div>
      {actions && <div className="flex flex-wrap gap-2">{actions}</div>}
    </header>
  )
}

/** Fenêtre modale : remonte du bas sur téléphone, centrée sur grand écran. */
export function Sheet({ open, onClose, title, children, footer, wide }: { open: boolean; onClose: () => void; title: string; children: ReactNode; footer?: ReactNode; wide?: boolean }) {
  const ref = useRef<HTMLDialogElement>(null)
  useEffect(() => { const d = ref.current; if (open && d && !d.open) { d.showModal(); document.body.style.overflow = 'hidden'; return () => { document.body.style.overflow = '' } } }, [open])
  if (!open) return null
  return (
    <dialog ref={ref} aria-label={title} onCancel={(e) => { e.preventDefault(); onClose() }} onMouseDown={(e) => { if (e.target === ref.current) onClose() }}
      className={cx('mt-auto mb-0 max-h-[92dvh] w-full max-w-none flex-col overflow-hidden rounded-t-3xl bg-paper p-0 open:flex sm:m-auto sm:rounded-3xl', wide ? 'sm:max-w-3xl' : 'sm:max-w-lg')}>
      <div className="flex items-center justify-between gap-3 pt-4 pr-3 pb-2 pl-6"><h2 className="text-xl">{title}</h2><IconButton label="Fermer" onClick={onClose}><X size={20} /></IconButton></div>
      <div className="grow overflow-y-auto overscroll-contain px-6 pt-1 pb-6">{children}</div>
      {footer && <div className="flex flex-wrap justify-end gap-2 border-t border-line px-6 pt-4 pb-[calc(env(safe-area-inset-bottom)+1rem)]">{footer}</div>}
    </dialog>
  )
}

interface Ask { title: string; text: string; confirm: string; danger?: boolean; resolve: (v: boolean) => void }
const useAsk = create<{ ask: Ask | null }>(() => ({ ask: null }))
export const confirmAsk = (a: Omit<Ask, 'resolve'>) => new Promise<boolean>((resolve) => useAsk.setState({ ask: { ...a, resolve } }))
export function ConfirmHost() {
  const ask = useAsk((s) => s.ask)
  const end = (v: boolean) => { ask?.resolve(v); useAsk.setState({ ask: null }) }
  return <Sheet open={!!ask} onClose={() => end(false)} title={ask?.title ?? ''} footer={<><Button onClick={() => end(false)}>Annuler</Button><Button variant={ask?.danger ? 'danger' : 'primary'} onClick={() => end(true)}>{ask?.confirm}</Button></>}><p className="text-muted">{ask?.text}</p></Sheet>
}

export function Stars({ value, onChange, size = 32 }: { value: number | null; onChange?: (v: number) => void; size?: number }) {
  if (!onChange) return <span role="img" aria-label={`${value} sur 5`} className="inline-flex text-warn">{[1, 2, 3, 4, 5].map((i) => <Star key={i} size={size} fill={value && i <= value ? 'currentColor' : 'none'} strokeWidth={1.5} />)}</span>
  return <div role="radiogroup" aria-label="Note sur 5" className="flex text-warn">{[1, 2, 3, 4, 5].map((i) => <button key={i} type="button" role="radio" aria-checked={value === i} aria-label={`${i} étoile${i > 1 ? 's' : ''}`} className="grid size-12 place-items-center" onClick={() => onChange(i)}><Star size={size} fill={value && i <= value ? 'currentColor' : 'none'} strokeWidth={1.5} /></button>)}</div>
}

const ICONS: [RegExp, LucideIcon][] = [[/soupe|veloute/, Soup], [/entree|salade|verrine/, Salad], [/cookie|biscuit/, Cookie], [/dessert|gateau|tarte/, CakeSlice], [/pain|boulang|pizza/, Wheat], [/sucre|viennois|brioche/, Croissant]]
export function categoryIcon(name = ''): LucideIcon { const f = fold(name); return ICONS.find(([re]) => re.test(f))?.[1] ?? UtensilsCrossed }

export function Picture({ path, alt, className, icon: Icon = UtensilsCrossed }: { path?: string | null; alt: string; className?: string; icon?: LucideIcon }) {
  const url = usePhotoUrl(path)
  const [broken, setBroken] = useState<string | null>(null)
  if (path && url && broken !== url) return <img src={url} alt={alt} crossOrigin="anonymous" loading="lazy" decoding="async" onError={() => setBroken(url)} className={cx('size-full object-cover', className)} />
  return <div role="img" aria-label={alt} className={cx('grid size-full place-items-center bg-sage-soft text-sage', className)}><Icon size={36} strokeWidth={1.25} /></div>
}
export function Avatar({ id, size = 36 }: { id: string | null; size?: number }) {
  const p = useRows('profiles').find((x) => x.id === id)
  return <span style={{ width: size, height: size, fontSize: size * 0.42 }} className="grid shrink-0 place-items-center overflow-hidden rounded-full bg-sage-soft font-semibold text-accent">{p?.avatar_path ? <Picture path={p.avatar_path} alt={p.display_name} /> : (p?.display_name[0] ?? '?').toUpperCase()}</span>
}

export function FavButton({ id, className }: { id: string; className?: string }) {
  const { ids, toggle } = useFavorites()
  const on = ids.has(id)
  return <button type="button" aria-pressed={on} aria-label={on ? 'Retirer des favoris' : 'Ajouter aux favoris'} onClick={() => attempt(() => toggle(id))} className={cx('grid size-11 place-items-center rounded-full bg-card/90', on ? 'text-danger' : 'text-ink', className)}><Heart size={20} fill={on ? 'currentColor' : 'none'} /></button>
}
export function RecipeCard({ recipe: r, note, author }: { recipe: Recipe; note?: ReactNode; author?: boolean }) {
  const { byId } = useCategoryTree()
  const nameOf = useNameOf()
  const cat = byId.get(r.main_category_id ?? '')
  return (
    <article className="card relative overflow-hidden rounded-3xl bg-card shadow-[0_1px_2px_rgb(60_50_30/0.08),0_6px_20px_-12px_rgb(60_50_30/0.25)]">
      <div className="aspect-4/3 overflow-hidden"><Picture path={r.photos[0]?.thumb_path} alt="" icon={categoryIcon(cat?.name)} className="card-photo" /></div>
      <FavButton id={r.id} className="absolute top-2.5 right-2.5 z-10" />
      <div className="p-4">
        <h3 className="line-clamp-2 text-lg"><Link to={`/recettes/${r.id}`} className="after:absolute after:inset-0">{r.title}</Link></h3>
        <p className="mt-2 flex flex-wrap items-center gap-x-3 gap-y-1 text-sm text-muted">
          {r.total_minutes > 0 && <span className="inline-flex items-center gap-1"><Clock size={14} />{formatMinutes(r.total_minutes)}</span>}
          <span className="inline-flex items-center gap-1"><Users size={14} />{r.servings}</span>{cat && <span className="truncate">{cat.name}</span>}
        </p>
        {author && <p className="mt-1 truncate text-sm text-muted">Par {nameOf(r.created_by)}</p>}
        {note && <p className="mt-2 text-sm text-accent">{note}</p>}
        {r.pending && <p className="mt-2 text-sm font-medium text-warn">{r.pending === 'conflit' ? 'Conflit à résoudre' : 'En attente d’envoi'}</p>}
        {r.archived_at && <p className="mt-2 text-sm font-medium text-muted">Archivée</p>}
      </div>
    </article>
  )
}
export const RecipeGrid = ({ children }: { children: ReactNode }) => <div className="grid grid-cols-[repeat(auto-fill,minmax(min(100%,10.5rem),1fr))] gap-3.5 sm:grid-cols-[repeat(auto-fill,minmax(15rem,1fr))] sm:gap-5">{children}</div>

export function Stepper({ value, onChange, min = 1, max = 200, label }: { value: number; onChange: (v: number) => void; min?: number; max?: number; label: string }) {
  return (
    <div role="group" aria-label={label} className="inline-flex items-center rounded-full border border-line bg-card">
      <button type="button" aria-label="Moins" disabled={value <= min} onClick={() => onChange(value - 1)} className="grid size-12 place-items-center rounded-full text-2xl leading-none disabled:opacity-30">−</button>
      <output className="min-w-8 text-center text-lg font-semibold tabular-nums">{value}</output>
      <button type="button" aria-label="Plus" disabled={value >= max} onClick={() => onChange(value + 1)} className="grid size-12 place-items-center rounded-full text-2xl leading-none disabled:opacity-30">+</button>
    </div>
  )
}
/** Champ numérique qui accepte la virgule et les fractions, sans reformater pendant la saisie. */
export function NumberInput({ value, onChange, parse = (s) => { const n = Number(s.replace(',', '.')); return s.trim() && Number.isFinite(n) && n >= 0 ? n : null }, ...p }: { value: number | null; onChange: (v: number | null) => void; parse?: (s: string) => number | null } & Omit<React.InputHTMLAttributes<HTMLInputElement>, 'value' | 'onChange'>) {
  const show = (v: number | null) => (v == null ? '' : String(Math.round(v * 1000) / 1000).replace('.', ','))
  const [text, setText] = useState(show(value))
  const [last, setLast] = useState(value)
  if (value !== last) { setLast(value); if (parse(text) !== value) setText(show(value)) }
  return <input type="text" inputMode="decimal" autoComplete="off" {...p} value={text} onChange={(e) => { setText(e.target.value); const v = parse(e.target.value); setLast(v); onChange(v) }} onBlur={() => setText(show(value))} className={cx('field', p.className)} />
}
