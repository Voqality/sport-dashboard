/**
 * Transforme un texte (collé, PDF, Word, photo, page web) en brouillon de recette.
 * Règle absolue : ce qui n'est pas écrit dans la source reste vide et est listé dans `missing`.
 */
import type { Category, Ingredient, RecipeContent } from '../types'
import { emptyIngredient, emptyRecipe, emptyStep } from './recipe'
import { fold, stem, tokens } from './text'

export interface ImportResult { draft: RecipeContent; missing: string[]; warnings: string[] }

const VULGAR: Record<string, number> = { '½': 0.5, '¼': 0.25, '¾': 0.75, '⅓': 1 / 3, '⅔': 2 / 3, '⅛': 0.125 }
const UNIT_WORDS: [RegExp, string][] = [
  [/^(?:kilogrammes?|kilos?|kgs?)\b\.?/i, 'kg'], [/^(?:grammes?|grs?|g)\b\.?/i, 'g'],
  [/^(?:millilitres?|ml)\b\.?/i, 'ml'], [/^(?:centilitres?|cl)\b\.?/i, 'cl'], [/^(?:litres?|l)\b\.?/i, 'l'],
  [/^(?:cuill?[èe]re?s?|cuil+\.?|c\.?)\s*(?:à|a)\s*(?:soupe|s\b\.?)/i, 'cas'], [/^(?:c\.?\s?à\.?\s?s|cs|càs|cas)\b\.?/i, 'cas'],
  [/^(?:cuill?[èe]re?s?|cuil+\.?|c\.?)\s*(?:à|a)\s*(?:caf[ée]|c\b\.?)/i, 'cac'], [/^(?:cc|càc|cac)\b\.?/i, 'cac'],
  [/^pinc[ée]es?/i, 'pincee'], [/^pi[èe]ces?/i, 'piece'],
]
const CONTAINERS = /^(sachets?|paquets?|gousses?|tranches?|bottes?|bouquets?|brins?|feuilles?|bo[iî]tes?|pots?|verres?|tasses?|briques?|cubes?|b[âa]tons?|rouleaux?|poign[ée]es?|noix|filets?|branches?|boules?|tablettes?)(?=\s+(?:de|d['’]))/i

const n = String.raw`(?:\d+(?:[.,]\d+)?\s*[½¼¾⅓⅔⅛]?|[½¼¾⅓⅔⅛])`
const QTY = new RegExp(String.raw`^(\d+\s+\d+\/\d+|\d+\/\d+|${n})(?:\s*(?:à|-|–|ou)\s*(\d+\/\d+|${n}))?\s*`)

function num(s: string): number {
  let total = 0
  for (const p of s.replace(/([½¼¾⅓⅔⅛])/g, ' $1 ').trim().split(/\s+/)) {
    if (VULGAR[p]) total += VULGAR[p]
    else if (p.includes('/')) { const [a, b] = p.split('/').map(Number); total += b ? a / b : 0 }
    else total += Number(p.replace(',', '.'))
  }
  return Math.round(total * 1000) / 1000
}

export function parseIngredient(line: string): Ingredient {
  let s = line.replace(/^[\s•●▪◦*·–—\-□☐✓]+/, '').replace(/\s+/g, ' ').trim()
  let quantity: number | null = null, unit = '', note = ''
  const optional = /\b(facultati(?:f|ve)s?|optionnel(?:le)?s?)\b/i.test(s)
  if (optional) s = s.replace(/\s*[(,]?\s*(facultati(?:f|ve)s?|optionnel(?:le)?s?)\s*\)?/i, '').trim()
  const m = QTY.exec(s)
  const words = /^(une?|deux|trois|quatre|cinq|six|demi(?:e)?)\s+/i.exec(s)
  if (m) { quantity = num(m[1]); if (m[2]) note = `${m[1].trim()} à ${m[2].trim()}`; s = s.slice(m[0].length) }
  else if (words) { quantity = ({ un: 1, une: 1, deux: 2, trois: 3, quatre: 4, cinq: 5, six: 6, demi: 0.5, demie: 0.5 } as Record<string, number>)[words[1].toLowerCase()]; s = s.slice(words[0].length) }
  if (quantity != null) {
    unit = 'piece'
    for (const [re, u] of UNIT_WORDS) { const x = re.exec(s); if (x && (u !== 'l' || /^l(itres?)?\b(?!['’])/i.test(s))) { unit = u; s = s.slice(x[0].length).trim(); break } }
    if (unit === 'piece') { const c = CONTAINERS.exec(s); if (c) { unit = c[1].toLowerCase().replace(/(?<!noi)[sx]$/, ''); s = s.slice(c[0].length).trim() } }
    s = s.replace(/^(?:de\s+la\s+|de\s+l['’]\s*|du\s+|des\s+|de\s+|d['’]\s*)/i, '')
  }
  const paren = /\(([^)]*)\)\s*$/.exec(s)
  if (paren) { note = [note, paren[1].trim()].filter(Boolean).join(' ; '); s = s.slice(0, paren.index).trim() }
  return emptyIngredient({ name: s.replace(/[.;,]+$/, ''), quantity, unit: quantity == null ? '' : unit, optional, note })
}

/** « 1 h 30 », « 45 min », « 2 heures » → minutes */
export function parseDuration(s: string): number | null {
  const h = /(\d+(?:[.,]\d+)?)\s*(?:h(?:eures?)?)\b\s*(\d{1,2})?(?!\d)/i.exec(s) ?? /(\d+)h(\d{2})/i.exec(s)
  if (h) return Math.round(Number(h[1].replace(',', '.')) * 60) + Number(h[2] ?? 0) + (h[2] ? 0 : Number(/h(?:eures?)?\s*(?:et\s*)?(\d+)\s*m/i.exec(s)?.[1] ?? 0))
  const m = /(\d+)\s*(?:min(?:utes?)?|mn|')/i.exec(s)
  return m ? Number(m[1]) : null
}
export function parseIsoDuration(s: unknown): number | null {
  const m = typeof s === 'string' ? /^P(?:(\d+)D)?(?:T(?:(\d+)H)?(?:(\d+)M)?(?:[\d.]+S)?)?$/i.exec(s.trim()) : null
  if (!m) return null
  const v = Number(m[1] ?? 0) * 1440 + Number(m[2] ?? 0) * 60 + Number(m[3] ?? 0)
  return v || null
}

/** Durée et température lues dans l'étape. Un minuteur n'est proposé que pour une durée unique. */
export function parseStep(raw: string) {
  const body = raw.replace(/^\s*(?:[ée]tape\s*)?\d{1,2}\s*[.):\-–]\s*/i, '').replace(/^[•●▪*·–—-]\s*/, '').trim()
  const temp = /(\d{2,3})\s*°\s*C?/i.exec(body)
  const times = [...body.matchAll(/(\d+\s*h(?:eures?)?\s*\d{0,2}\b|\d+\s*(?:min(?:utes?)?|mn)\b)/gi)]
  const range = /\d+\s*(?:à|-|–|ou)\s*\d+\s*(?:min|mn|h)/i.test(body)
  const d = times.length === 1 && !range ? parseDuration(times[0][0]) : null
  return emptyStep({ body, temperature: temp ? Number(temp[1]) : null, duration_minutes: d, timer_minutes: d })
}

/** Catégorie déduite des mots du titre, seulement si une sous-catégorie y correspond. */
export function guessCategory(title: string, categories: Category[]): string | null {
  const words = tokens(title).map((w) => w.toLowerCase())
  for (const c of categories) {
    if (!c.parent_id) continue
    const first = stem(fold(c.name).split(' ')[0])
    if (words[0] === first) return c.id
  }
  return null
}

const HEAD_ING = /^\W*(?:les\s+)?ingr[ée]dients?\b/i
const HEAD_STEPS = /^\W*(?:la\s+|les\s+)?(?:pr[ée]parations?|[ée]tapes?|instructions?|r[ée]alisation|recette|m[ée]thode|d[ée]roulement)(?:\s+de\s+la\s+recette)?\s*:?\s*$/i
const HEAD_OTHER: [RegExp, 'tips' | 'variants' | 'storage' | 'equipment'][] = [
  [/^\W*(?:astuces?|conseils?|notes?)\b\s*(?:du chef)?\s*:?\s*/i, 'tips'], [/^\W*variantes?\b\s*:?\s*/i, 'variants'],
  [/^\W*conservation\b\s*:?\s*/i, 'storage'], [/^\W*(?:mat[ée]riel|ustensiles?|[ée]quipement)\b\s*:?\s*/i, 'equipment'],
]
const META: [RegExp, 'prep_minutes' | 'cook_minutes' | 'rest_minutes'][] = [
  [/(?:temps\s+de\s+)?pr[ée]paration\s*:?\s*(?=\d)/i, 'prep_minutes'], [/(?:temps\s+de\s+)?cuisson\s*:?\s*(?=\d)/i, 'cook_minutes'],
  [/(?:temps\s+de\s+)?(?:repos|r[ée]frig[ée]ration)\s*:?\s*(?=\d)/i, 'rest_minutes'],
]
const SERVINGS = /(?:pour\s+)?(\d{1,3})(?:\s*(?:à|-)\s*\d+)?\s*(?:personnes?|pers\b\.?|parts?|portions?|couverts?)/i

export function parseRecipeText(text: string, categories: Category[] = []): ImportResult {
  const draft = emptyRecipe({ servings: 4 })
  const warnings: string[] = []
  const found = new Set<string>()
  const lines = text.replace(/\r/g, '').replace(/&nbsp;|\u00a0/g, ' ').replace(/&amp;/g, '&').replace(/&#39;|&rsquo;/g, '’').split('\n').map((l) => l.replace(/\s+/g, ' ').trim())
  type Zone = 'debut' | 'ing' | 'steps' | 'tips' | 'variants' | 'storage' | 'equipment'
  let zone: Zone = 'debut'
  const stepLines: string[] = [], intro: string[] = []

  for (const line of lines) {
    if (!line) { if (zone === 'steps') stepLines.push(''); continue }
    if (zone !== 'steps' || line.length < 60) {
      let meta = false
      for (const [re, key] of META) {
        const m = re.exec(line)
        // « Préparation » seul est un titre ; « Préparation : 20 min » est une durée
        const v = m && line.length < 160 ? parseDuration(line.slice(m.index + m[0].length).split(/[|•,;/]|\s(?=[A-ZÉ][a-zé]+\s*:)/)[0]) : null
        if (v != null && !found.has(key)) { draft[key] = v; found.add(key); meta = true }
      }
      const s = SERVINGS.exec(line)
      if (s && !found.has('servings') && line.length < 160) { draft.servings = Number(s[1]) || 4; found.add('servings'); meta = true }
      const diff = /difficult[ée]\s*:?\s*(facile|moyen(?:ne)?|difficile)/i.exec(line)
      if (diff) { draft.difficulty = fold(diff[1]).startsWith('moyen') ? 'moyen' : (fold(diff[1]) as 'facile'); meta = true }
      if (HEAD_ING.test(line) && line.length < 60) { zone = 'ing'; continue }
      if (meta) continue
    }
    if (HEAD_STEPS.test(line)) { zone = 'steps'; continue }
    if (/^temps total\b/i.test(line)) continue
    const other: (typeof HEAD_OTHER)[number] | undefined = zone === 'debut' ? undefined : HEAD_OTHER.find(([re]) => { const m = re.exec(line); return m && (m[0].includes(':') || m[0].trim().length === line.length) })
    if (other) {
      const target: 'tips' | 'variants' | 'storage' | 'equipment' = other[1]
      zone = target
      const rest = line.replace(other[0], '')
      if (rest) { if (target === 'equipment') draft.equipment.push(...rest.split(/[,;]/)); else draft[target] = rest }
      continue
    }
    if (zone === 'debut') {
      if (!draft.title) draft.title = line.replace(/^#+\s*/, '').slice(0, 160); else intro.push(line)
    } else if (zone === 'ing') draft.ingredients.push(parseIngredient(line))
    else if (zone === 'steps') stepLines.push(line)
    else if (zone === 'equipment') draft.equipment.push(...line.replace(/^[•*·–-]\s*/, '').split(/[,;]/))
    else draft[zone] = [draft[zone], line].filter(Boolean).join('\n')
  }

  // Sans titre « Ingrédients », on reconnaît les lignes qui commencent par une quantité
  if (!draft.ingredients.length) {
    const rest: string[] = []
    for (const l of intro) if (/^[•*·–-]?\s*(\d|[½¼¾⅓⅔])/.test(l) && l.length < 80 && !/^\d{1,2}\s*[.)]\s/.test(l)) draft.ingredients.push(parseIngredient(l)); else rest.push(l)
    if (draft.ingredients.length) { intro.splice(0, intro.length, ...rest); warnings.push('Aucun titre « Ingrédients » trouvé : les ingrédients ont été repérés par leurs quantités.') }
  }
  if (!stepLines.some(Boolean)) {
    const numbered = intro.filter((l) => /^\d{1,2}\s*[.)]\s/.test(l))
    if (numbered.length) { stepLines.push(...numbered); intro.splice(0, intro.length, ...intro.filter((l) => !numbered.includes(l))) }
  }

  // Étapes : numérotées, à puces, séparées par une ligne vide, ou une par ligne
  const marker = /^(?:[ée]tape\s*)?\d{1,2}\s*[.):\-–]\s*\S|^[•●▪*]\s*\S/i
  const onlyLabel = /^(?:[ée]tape\s*)?\d{1,2}\s*[.):]?$/i
  const useMarkers = stepLines.filter((l) => marker.test(l) || onlyLabel.test(l)).length >= 2
  const blank = stepLines.join('\n').trim().split(/\n\s*\n/).length > 1
  const blocks: string[] = []
  let open = false
  for (const l of stepLines) {
    if (!l) { if (!useMarkers) open = false; continue }
    if (onlyLabel.test(l)) { open = false; continue }
    const startNew = useMarkers ? marker.test(l) || !open : blank ? !open : true
    if (startNew || !blocks.length) blocks.push(l); else blocks[blocks.length - 1] += ' ' + l
    open = true
  }
  draft.steps = blocks.map(parseStep).filter((s) => s.body)
  draft.ingredients = draft.ingredients.filter((i) => i.name)
  draft.description = intro.join(' ').slice(0, 1000)
  draft.equipment = draft.equipment.map((e) => e.trim()).filter(Boolean)
  draft.oven_temp = Number(/four[^.]{0,40}?(\d{3})\s*°/i.exec(text)?.[1]) || null
  if (/thermostat\s*(\d+)|\bth\.?\s*(\d+)/i.test(text) && !draft.oven_temp) warnings.push('La température est donnée en thermostat : indiquez les degrés.')
  draft.main_category_id = guessCategory(draft.title, categories)
  return { draft, warnings, missing: listMissing(draft, found) }
}

function listMissing(d: RecipeContent, found: Set<string>): string[] {
  const m: string[] = []
  if (!d.title) m.push('le nom')
  if (!d.ingredients.length) m.push('les ingrédients')
  else if (d.ingredients.some((i) => i.quantity == null)) m.push('la quantité de certains ingrédients')
  if (!d.steps.length) m.push('les étapes')
  if (!found.has('servings')) m.push('le nombre de personnes (4 par défaut)')
  if (!found.has('prep_minutes')) m.push('le temps de préparation')
  if (!found.has('cook_minutes')) m.push('le temps de cuisson')
  if (!d.main_category_id) m.push('la catégorie')
  return m
}

const strip = (s: unknown) => String(s ?? '').replace(/<[^>]+>/g, ' ').replace(/&nbsp;/g, ' ').replace(/&#0?39;|&rsquo;|&#x27;/g, '’').replace(/&quot;/g, '"').replace(/&amp;/g, '&')
  .replace(/&(eacute|egrave|ecirc|agrave|ccedil|ocirc|oelig|icirc|ucirc|deg);/g, (_, e: string) => ({ eacute: 'é', egrave: 'è', ecirc: 'ê', agrave: 'à', ccedil: 'ç', ocirc: 'ô', oelig: 'œ', icirc: 'î', ucirc: 'û', deg: '°' })[e]!).replace(/\s+/g, ' ').trim()

/** Données schema.org/Recipe publiées par la plupart des sites de cuisine. */
export function parseSchemaRecipe(r: Record<string, unknown>, url: string, categories: Category[] = []): ImportResult {
  const found = new Set<string>()
  const draft = emptyRecipe({ title: strip(r.name).slice(0, 160), description: strip(r.description).slice(0, 1000), source_url: url, cuisine: strip([r.recipeCuisine].flat()[0]) })
  const s = /\d+/.exec(String([r.recipeYield].flat()[0] ?? ''))
  if (s && Number(s[0]) >= 1 && Number(s[0]) <= 200) { draft.servings = Number(s[0]); found.add('servings') }
  for (const [k, v] of [['prep_minutes', r.prepTime], ['cook_minutes', r.cookTime]] as const) { const d = parseIsoDuration(v); if (d) { draft[k] = d; found.add(k) } }
  draft.ingredients = [r.recipeIngredient ?? r.ingredients ?? []].flat().map((i) => parseIngredient(strip(i))).filter((i) => i.name)
  const walk = (x: unknown): string[] => typeof x === 'string' ? x.split(/\n+/) : Array.isArray(x) ? x.flatMap(walk) : x && typeof x === 'object' ? ('itemListElement' in x ? walk(x.itemListElement) : [String((x as { text?: string; name?: string }).text ?? (x as { name?: string }).name ?? '')]) : []
  draft.steps = walk(r.recipeInstructions).map((t) => parseStep(strip(t))).filter((x) => x.body)
  draft.tags = [r.keywords ?? []].flat().flatMap((k) => String(k).split(',')).map(strip).filter((k) => k && k.length < 30).slice(0, 8)
  draft.main_category_id = guessCategory(draft.title, categories)
  return { draft, warnings: [], missing: listMissing(draft, found) }
}
