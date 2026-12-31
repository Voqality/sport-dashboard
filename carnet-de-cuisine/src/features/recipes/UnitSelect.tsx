import { cx } from '../../components/ui'
import { isKnownUnit, UNITS } from '../../lib/units'

/** Unités usuelles, plus « Autre » pour écrire la sienne (sachet, gousse, botte…). */
export function UnitSelect({ value, onChange, className }: { value: string; onChange: (u: string) => void; className?: string }) {
  if (!isKnownUnit(value)) return <span className={cx('relative block', className)}><input aria-label="Unité" autoFocus={value === ' '} className="field pr-9" value={value.trimStart()} placeholder="sachet, gousse…" maxLength={40} onChange={(e) => onChange(e.target.value || ' ')} /><button type="button" aria-label="Revenir à la liste d’unités" onClick={() => onChange('piece')} className="absolute top-0 right-0 grid h-full w-9 place-items-center">×</button></span>
  return <select aria-label="Unité" className={cx('field', className)} value={value} onChange={(e) => onChange(e.target.value === 'autre' ? ' ' : e.target.value)}><option value="">Sans unité</option>{UNITS.map((u) => <option key={u.value} value={u.value}>{u.long}</option>)}<option value="autre">Autre…</option></select>
}
