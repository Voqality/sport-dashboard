import { Search, X } from 'lucide-react'
import { useMemo, useState } from 'react'
import { useNavigate } from 'react-router'
import { cx, Picture } from '../../components/ui'
import { useCategoryTree } from '../../data/hooks'
import { search, suggest, type Indexed } from '../../lib/search'

/** Barre de recherche avec suggestions. `onSearch` reçoit le texte à chaque frappe si `live`. */
export function SearchBox({ index, value, onChange, onSubmit, live, autoFocus }: { index: Indexed[]; value: string; onChange: (v: string) => void; onSubmit?: (v: string) => void; live?: boolean; autoFocus?: boolean }) {
  const nav = useNavigate()
  const { rows } = useCategoryTree()
  const [open, setOpen] = useState(false), [cursor, setCursor] = useState(-1)
  const items = useMemo(() => suggest(index, rows, value, live ? 4 : 7).filter((s) => !(live && s.type === 'recette')), [index, rows, value, live])
  const hits = useMemo(() => (live || value.trim().length < 2 ? [] : search(index, value).slice(0, 4)), [index, value, live])
  const pick = (s: (typeof items)[number]) => {
    setOpen(false)
    if (s.type === 'recette') return nav(`/recettes/${s.id}`)
    if (s.type === 'catégorie') return nav(`/categorie/${s.id}`)
    const parts = value.split(/(\s(?:et|avec)\s)/i); parts[parts.length - 1] = s.label
    const next = parts.join(''); onChange(next); onSubmit?.(next)
  }
  const extra = items.filter((s) => s.type !== 'recette')
  const show = open && (extra.length > 0 || hits.length > 0)
  return (
    <form role="search" className="relative" onSubmit={(e) => { e.preventDefault(); if (cursor >= 0 && extra[cursor]) pick(extra[cursor]); else { setOpen(false); onSubmit?.(value) } }}>
      <Search size={21} className="pointer-events-none absolute top-1/2 left-5 -translate-y-1/2 text-muted" />
      <input type="search" enterKeyHint="search" aria-label="Rechercher une recette ou un ingrédient" placeholder="Courgettes, œufs…" autoFocus={autoFocus} autoComplete="off" autoCorrect="off"
        role="combobox" aria-expanded={show} aria-controls="suggestions" value={value}
        onChange={(e) => { onChange(e.target.value); setOpen(true); setCursor(-1) }} onFocus={() => setOpen(true)} onBlur={() => setTimeout(() => setOpen(false), 150)}
        onKeyDown={(e) => { if (e.key === 'ArrowDown') { e.preventDefault(); setCursor((c) => Math.min(extra.length - 1, c + 1)) } if (e.key === 'ArrowUp') { e.preventDefault(); setCursor((c) => Math.max(-1, c - 1)) } if (e.key === 'Escape') setOpen(false) }}
        className="field min-h-14 rounded-full pr-12 pl-13 text-lg [&::-webkit-search-cancel-button]:hidden" />
      {value && <button type="button" aria-label="Effacer la recherche" onClick={() => { onChange(''); onSubmit?.('') }} className="absolute top-1/2 right-2 grid size-11 -translate-y-1/2 place-items-center rounded-full"><X size={18} /></button>}
      {show && (
        <div id="suggestions" role="listbox" className="absolute inset-x-0 top-full z-40 mt-2 overflow-hidden rounded-3xl border border-line bg-card py-2 shadow-xl">
          {extra.map((s, i) => <button key={s.type + s.label} type="button" role="option" aria-selected={i === cursor} onMouseDown={(e) => e.preventDefault()} onClick={() => pick(s)} className={cx('flex min-h-11 w-full items-center gap-3 px-5 text-left hover:bg-sand', i === cursor && 'bg-sand')}><Search size={15} className="shrink-0 text-muted" /><span className="grow truncate">{s.label}</span><span className="text-sm text-muted">{s.count ? `${s.count} recette${s.count > 1 ? 's' : ''}` : s.type}</span></button>)}
          {hits.map((h) => <button key={h.recipe.id} type="button" role="option" aria-selected={false} onMouseDown={(e) => e.preventDefault()} onClick={() => nav(`/recettes/${h.recipe.id}`)} className="flex w-full items-center gap-3 px-4 py-2 text-left hover:bg-sand"><span className="size-12 shrink-0 overflow-hidden rounded-xl"><Picture path={h.recipe.photos[0]?.thumb_path} alt="" /></span><span className="min-w-0"><span className="block truncate font-medium">{h.recipe.title}</span>{h.matched.length > 0 && <span className="block truncate text-sm text-muted">avec {h.matched.join(', ')}</span>}</span></button>)}
        </div>
      )}
    </form>
  )
}
