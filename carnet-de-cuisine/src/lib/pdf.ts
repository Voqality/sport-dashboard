/** Export PDF, généré sur l'appareil. */
import { jsPDF } from 'jspdf'
import type { Recipe } from '../types'
import { DIFFICULTY, fileName, formatMinutes } from './format'
import { formatIngredient } from './units'

const M = 18, W = 210 - 2 * M, BOTTOM = 280
/** Les polices PDF standard n'ont pas tous les signes : on remplace ceux qui manquent. */
const safe = (s: string) => s.replace(/[\u202f\u00a0\u2009]/g, ' ').replace(/⅓/g, '1/3').replace(/⅔/g, '2/3').replace(/[^\u0000-\u00ff\u2018\u2019\u201c\u201d\u2013\u2014\u2026\u20ac\u0152\u0153\u2022]/g, '')

export function buildPdf(recipes: Recipe[], ingredientLines?: Map<string, string[]>, cover?: string): jsPDF {
  const d = new jsPDF({ unit: 'mm', format: 'a4' })
  let y = M
  const text = (s: string, size: number, o: { style?: 'bold' | 'italic' | 'normal'; font?: string; color?: number; indent?: number; gap?: number } = {}) => {
    d.setFont(o.font ?? 'helvetica', o.style ?? 'normal'); d.setFontSize(size); d.setTextColor(o.color ?? 40)
    const h = size * 0.48
    for (const line of d.splitTextToSize(safe(s), W - (o.indent ?? 0)) as string[]) { if (y + h > BOTTOM) { d.addPage(); y = M } d.text(line, M + (o.indent ?? 0), y + h * 0.8); y += h }
    y += o.gap ?? 1
  }
  const head = (s: string) => { if (y > BOTTOM - 25) { d.addPage(); y = M } y += 5; text(s, 14, { font: 'times', style: 'bold', gap: 2 }) }
  if (cover) { y = 110; text(cover, 34, { font: 'times' }); text(`${recipes.length} recettes`, 13, { color: 110 }) }
  recipes.forEach((r, n) => {
    if (n || cover) { d.addPage(); y = M }
    text(r.title, 26, { font: 'times', gap: 2 })
    text([`${r.servings} personne${r.servings > 1 ? 's' : ''}`, r.prep_minutes && `Préparation ${formatMinutes(r.prep_minutes)}`, r.cook_minutes && `Cuisson ${formatMinutes(r.cook_minutes)}`, r.rest_minutes && `Repos ${formatMinutes(r.rest_minutes)}`, r.oven_temp && `Four ${r.oven_temp} °C`, r.difficulty && DIFFICULTY[r.difficulty]].filter(Boolean).join('  •  '), 10, { color: 110, gap: 3 })
    if (r.description) text(r.description, 11, { style: 'italic' })
    head('Ingrédients'); (ingredientLines?.get(r.id) ?? r.ingredients.map((i) => formatIngredient(i.name, i.quantity, i.unit))).forEach((l) => text('•  ' + l, 11, { gap: 0.6 }))
    head('Préparation'); r.steps.forEach((s, i) => text(`${i + 1}.  ${s.title ? s.title + ' : ' : ''}${s.body}`, 11, { gap: 2 }))
    for (const [t, v] of [['Matériel', r.equipment.join(', ')], ['Astuces', r.tips], ['Variantes', r.variants], ['Conservation', r.storage], ['Allergènes', r.allergens.join(', ')]]) if (v) { head(t); text(v, 11) }
  })
  return d
}
export function recipesToPdf(recipes: Recipe[], name: string, lines?: Map<string, string[]>, cover?: string) { buildPdf(recipes, lines, cover).save(fileName(name) + '.pdf') }
