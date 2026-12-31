/** Unités, conversions et affichage des quantités. */
export const UNITS: { value: string; label: string; long: string }[] = [
  { value: 'g', label: 'g', long: 'Grammes' },
  { value: 'kg', label: 'kg', long: 'Kilogrammes' },
  { value: 'ml', label: 'ml', long: 'Millilitres' },
  { value: 'cl', label: 'cl', long: 'Centilitres' },
  { value: 'l', label: 'l', long: 'Litres' },
  { value: 'cas', label: 'c. à s.', long: 'Cuillères à soupe' },
  { value: 'cac', label: 'c. à c.', long: 'Cuillères à café' },
  { value: 'piece', label: '', long: 'Pièces' },
  { value: 'pincee', label: 'pincée', long: 'Pincées' },
]
const KNOWN = new Map(UNITS.map((u) => [u.value, u]))
const BASE: Record<string, [string, number]> = {
  g: ['masse', 1], kg: ['masse', 1000],
  ml: ['volume', 1], cl: ['volume', 10], l: ['volume', 1000], cas: ['volume', 15], cac: ['volume', 5],
  piece: ['piece', 1], '': ['piece', 1], pincee: ['pincee', 1],
}
export const isKnownUnit = (u: string) => u === '' || KNOWN.has(u)

/** Ramène une quantité à une dimension commune : 1 kg et 200 g sont tous deux des masses. */
export function toBase(q: number, unit: string): { dim: string; value: number } {
  const [dim, k] = BASE[unit] ?? ['autre:' + unit.toLowerCase().replace(/s$/, ''), 1]
  return { dim, value: q * k }
}

export function sumQuantities(items: { quantity: number | null; unit: string }[]): { quantity: number | null; unit: string }[] {
  const dims = new Map<string, { value: number; units: Set<string> }>()
  let unknown = false
  for (const i of items) {
    if (i.quantity == null) { unknown = true; continue }
    const b = toBase(i.quantity, i.unit)
    const d = dims.get(b.dim) ?? { value: 0, units: new Set() }
    d.value += b.value; d.units.add(i.unit)
    dims.set(b.dim, d)
  }
  const out: { quantity: number | null; unit: string }[] = []
  for (const [dim, d] of dims) {
    const only = d.units.size === 1 ? [...d.units][0] : null
    if (only !== null && !['g', 'kg', 'ml', 'cl', 'l'].includes(only)) out.push({ quantity: d.value / toBase(1, only).value, unit: only })
    else if (dim === 'masse') out.push(d.value >= 1000 ? { quantity: d.value / 1000, unit: 'kg' } : { quantity: d.value, unit: 'g' })
    else if (dim === 'volume') out.push(d.value >= 1000 ? { quantity: d.value / 1000, unit: 'l' } : { quantity: d.value, unit: 'ml' })
    else out.push({ quantity: d.value, unit: [...d.units][0] })
  }
  if (!out.length && unknown) out.push({ quantity: null, unit: '' })
  return out
}

const FRACTIONS: [number, string][] = [[0.25, '¼'], [1 / 3, '⅓'], [0.5, '½'], [2 / 3, '⅔'], [0.75, '¾']]

export function formatNumber(q: number, unit = ''): string {
  const fractional = !['g', 'kg', 'ml', 'cl', 'l'].includes(unit)
  const whole = Math.floor(q + 1e-9)
  if (fractional && q < 20) {
    const rest = q - whole
    if (rest < 0.03) { if (whole > 0) return String(whole) }
    else for (const [v, s] of FRACTIONS) if (Math.abs(rest - v) < 0.03) return whole ? `${whole} ${s}` : s
  }
  const digits = q >= 100 ? 0 : q >= 10 ? 1 : 2
  return q.toLocaleString('fr-FR', { maximumFractionDigits: digits, useGrouping: false })
}

export function formatQuantity(q: number | null, unit: string): string {
  if (q == null) return ''
  const n = formatNumber(q, unit)
  const u = KNOWN.get(unit)
  if (u || !unit) {
    const label = unit === 'pincee' && q > 1 ? 'pincées' : u?.label ?? ''
    return label ? `${n} ${label}` : n
  }
  return `${n} ${q >= 2 && !/[sx]$/.test(unit) && !/[ .]/.test(unit) ? unit + 's' : unit}`
}

/** « 200 g de farine », « 3 œufs », « 1 pincée de sel », « huile d'olive » */
export function formatIngredient(name: string, q: number | null, unit: string): string {
  const qty = formatQuantity(q, unit)
  if (!qty) return name
  if (!unit || unit === 'piece') return `${qty} ${name}`
  return `${qty} ${/^[aeiouyhéèêœà]/i.test(name) && !/^h(ari|omard|ar)/i.test(name) ? 'd’' : 'de '}${name}`
}

export function parseNumber(s: string): number | null {
  const v = s.trim().replace(/\s/g, '').replace(',', '.')
  if (!v) return null
  const f = v.match(/^(\d+)\/(\d+)$/)
  const n = f ? Number(f[1]) / Number(f[2]) : Number(v)
  return Number.isFinite(n) && n >= 0 ? n : null
}

/** Quantités pour un nombre de personnes, en tenant compte des ajustements manuels. */
export function scaled(q: number | null, base: number, target: number, override?: number): number | null {
  const v = override ?? q
  return v == null ? null : (v * target) / base
}
