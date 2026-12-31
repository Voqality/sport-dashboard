export function formatMinutes(m: number): string {
  if (!m) return '—'
  if (m < 60) return `${m} min`
  if (m >= 1440 && m % 1440 === 0) return `${m / 1440} j`
  const h = Math.floor(m / 60), r = m % 60
  return r ? `${h} h ${String(r).padStart(2, '0')}` : `${h} h`
}
export function formatClock(ms: number): string {
  const s = Math.max(0, Math.ceil(ms / 1000))
  const h = Math.floor(s / 3600), m = Math.floor((s % 3600) / 60)
  const two = (n: number) => String(n).padStart(2, '0')
  return h ? `${h}:${two(m)}:${two(s % 60)}` : `${two(m)}:${two(s % 60)}`
}
export const formatDate = (d: string | Date) =>
  new Date(typeof d === 'string' && d.length === 10 ? d + 'T12:00' : d).toLocaleDateString('fr-FR', { day: 'numeric', month: 'long', year: 'numeric' })
export const formatDateTime = (d: string) =>
  new Date(d).toLocaleString('fr-FR', { day: 'numeric', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' })
export const formatPrice = (n: number) => n.toLocaleString('fr-FR', { style: 'currency', currency: 'EUR' })
/** Date locale AAAA-MM-JJ (toISOString donnerait la veille le soir selon le fuseau). */
export const isoDay = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
export const plural = (n: number, one: string, many = one + 's') => `${n} ${n >= 2 ? many : one}`
export const DIFFICULTY = { facile: 'Facile', moyen: 'Moyen', difficile: 'Difficile' } as const
export const ROLE = { admin: 'Administrateur', contributor: 'Contributeur', reader: 'Lecteur' } as const
/** Nom de fichier sans accent ni espace. */
export const fileName = (s: string) => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^a-zA-Z0-9]+/g, '-').replace(/^-|-$/g, '').toLowerCase() || 'recette'
