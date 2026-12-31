/**
 * Moteur de recherche, exécuté sur l'appareil : instantané et disponible hors connexion.
 * Il cherche dans les ingrédients, le nom, les catégories, les tags, l'origine et la description.
 */
import type { Category, Recipe } from '../types'
import { closeTo, fold, isFiller, stem, tokens } from './text'

/** Termes généraux : chercher « fromage » trouve aussi l'emmental. */
const FAMILIES: Record<string, string> = {
  fromage: 'gruyere emmental parmesan mozzarella comte chevre feta ricotta mascarpone roquefort cheddar camembert raclette reblochon cantal beaufort gorgonzola boursin burrata brie morbier maroille',
  viande: 'boeuf porc veau agneau poulet dinde canard jambon lardon saucisse steak merguez chorizo lapin roti',
  volaille: 'poulet dinde canard pintade chapon',
  poisson: 'saumon cabillaud thon truite colin merlu dorade sardine maquereau lotte sole anchoi',
  pastas: 'spaghetti penne tagliatelle macaroni coquillette lasagne linguine fusilli farfalle ravioli gnocchi',
  champignon: 'girolle cepe pleurote morille shiitake',
}
const FAMILY = new Map(Object.entries(FAMILIES).map(([k, v]) => [k, new Set(v.split(' ').map(stem))]))
/** Mots qui précisent la demande sans être obligatoires. */
const SOFT = new Set(['recette', 'plat', 'repa', 'idee', 'maison', 'bon', 'bonne', 'cuisine', 'truc', 'quelque', 'chose'])

export interface Indexed {
  recipe: Recipe
  title: string[]; ingredients: string[][]; categories: string[]; tags: string[]; text: string[]
  usesOven: boolean
}
export interface Hit { recipe: Recipe; score: number; matched: string[] }

export function categoryPath(id: string | null, cats: Map<string, Category>): string[] {
  const c = id ? cats.get(id) : undefined
  return c ? [...categoryPath(c.parent_id, cats), c.name] : []
}

export function buildIndex(recipes: Recipe[], categories: Category[]): Indexed[] {
  const cats = new Map(categories.map((c) => [c.id, c]))
  return recipes.map((recipe) => ({
    recipe,
    title: tokens(recipe.title),
    ingredients: recipe.ingredients.map((i) => tokens(i.name)),
    categories: [...new Set([recipe.main_category_id, ...recipe.category_ids])].flatMap((id) => tokens(categoryPath(id, cats).join(' '))),
    tags: [...recipe.tags.flatMap((t) => tokens(t)), ...tokens(recipe.cuisine), ...tokens(recipe.cooking_mode)],
    text: tokens(recipe.description),
    usesOven: recipe.oven_temp != null || /\b(four|enfourn\w*|prechauff\w*)\b/.test(
      fold([recipe.cooking_mode, ...recipe.steps.map((s) => `${s.title} ${s.body}`)].join(' ')).replace(/\b(petits? fours?|micro ondes?)\b/g, ' ')),
  }))
}

export interface Query {
  groups: string[][]; soft: string[]; exclude: string[]
  noOven: boolean; noCook: boolean; maxTotal: number | null; easy: boolean
}

export function parseQuery(input: string): Query {
  let q = ' ' + fold(input) + ' '
  const out: Query = { groups: [], soft: [], exclude: [], noOven: false, noCook: false, maxTotal: null, easy: false }
  const take = (re: RegExp, fn: (m: RegExpExecArray) => void) => { const m = re.exec(q); if (m) { fn(m); q = q.replace(m[0], ' ') } }
  take(/ sans (?:le )?(?:four|cuisson au four) /, () => { out.noOven = true })
  take(/ sans cuisson /, () => { out.noCook = true })
  take(/ (?:en |de )?moins de (\d+) ?(h|heures?|min|minutes?|mn) /, (m) => { out.maxTotal = Number(m[1]) * (m[2][0] === 'h' ? 60 : 1) })
  take(/ (?:rapides?|vite faits?|express) /, () => { out.maxTotal = Math.min(out.maxTotal ?? 30, 30) })
  take(/ faciles? /, () => { out.easy = true })
  q = q.replace(/ sans ((?:(?!avec |et ).)+?)(?= avec | et | sans |\s*$)/g, (_, w: string) => {
    out.exclude.push(...tokens(w, true).filter((t) => !isFiller(t))); return ' '
  })
  for (const part of q.split(/ (?:et|avec|ou|plus) /)) {
    const group: string[] = []
    for (const t of tokens(part, true)) {
      if (isFiller(t)) continue
      if (SOFT.has(t)) out.soft.push(t); else group.push(t)
    }
    if (group.length) out.groups.push(group)
  }
  return out
}

function wordScore(q: string, words: string[], fuzzy: boolean): number {
  let best = 0
  const family = FAMILY.get(q)
  for (const w of words) {
    if (w === q) return 1
    if (q.length >= 2 && w.startsWith(q)) best = Math.max(best, 0.75)
    else if (family?.has(w)) best = Math.max(best, 0.7)
    else if (fuzzy && q.length >= 5 && closeTo(q, w.length > q.length + 1 ? w.slice(0, q.length) : w, q.length >= 8 ? 2 : 1)) best = Math.max(best, 0.4)
  }
  return best
}

export function search(index: Indexed[], input: string): Hit[] {
  const q = parseQuery(input)
  const vocabulary = new Set(index.flatMap((r) => [...r.title, ...r.ingredients.flat(), ...r.categories, ...r.tags]))
  const vocab = [...vocabulary]
  // La tolérance aux fautes n'intervient que pour un mot introuvable tel quel
  const fuzzy = new Map(q.groups.flat().map((t) => [t, wordScore(t, vocab, false) === 0]))
  const hits: Hit[] = []

  for (const r of index) {
    if (q.noOven && r.usesOven) continue
    if (q.noCook && (r.recipe.cook_minutes > 0 || r.usesOven)) continue
    if (q.easy && r.recipe.difficulty !== 'facile') continue
    // durée non renseignée : on ne peut pas affirmer que la recette est rapide
    if (q.maxTotal != null && !(r.recipe.total_minutes > 0 && r.recipe.total_minutes <= q.maxTotal)) continue
    if (q.exclude.some((t) => r.ingredients.some((i) => wordScore(t, i, false) >= 0.7) || r.title.includes(t))) continue

    let score = 0, ok = true
    const matched = new Set<string>()
    for (const group of q.groups) {
      const all = (words: string[]) => {
        const s = group.map((t) => wordScore(t, words, fuzzy.get(t)!))
        return s.every((x) => x > 0) ? s.reduce((a, b) => a + b, 0) / s.length : 0
      }
      let best = 0
      r.ingredients.forEach((words, i) => {
        const s = all(words)
        if (s) { best = Math.max(best, s * 10); matched.add(r.recipe.ingredients[i].name) }
      })
      const inTitle = all(r.title)
      if (inTitle) best += inTitle * 12
      best = Math.max(best, all(r.categories) * 7, all(r.tags) * 6, all(r.text) * 2)
      if (!best && group.length > 1) {
        // « gratin courgettes thym » : mots répartis entre titre, ingrédients et catégories
        let sum = 0
        for (const t of group) {
          const f = fuzzy.get(t)!
          let s = Math.max(wordScore(t, r.title, f) * 8, wordScore(t, r.categories, f) * 5, wordScore(t, r.tags, f) * 4)
          r.ingredients.forEach((words, i) => {
            const x = wordScore(t, words, f) * 6
            if (x) { matched.add(r.recipe.ingredients[i].name); s = Math.max(s, x) }
          })
          if (!s) { sum = 0; break }
          sum += s
        }
        best = sum / group.length
      }
      if (!best) { ok = false; break }
      score += best
    }
    if (!ok) continue
    for (const t of q.soft) if (r.categories.includes(t) || r.title.includes(t)) score += 2
    hits.push({ recipe: r.recipe, score, matched: [...matched] })
  }
  return hits.sort((a, b) => b.score - a.score || a.recipe.title.localeCompare(b.recipe.title, 'fr'))
}

export interface Suggestion { type: 'recette' | 'ingrédient' | 'catégorie' | 'tag'; label: string; id?: string; count?: number }

export function suggest(index: Indexed[], categories: Category[], input: string, limit = 8): Suggestion[] {
  const q = fold(input)
  if (q.length < 2) return []
  // on complète le dernier élément tapé : « poulet et cham… »
  const last = q.split(/ (?:et|avec) /).pop()!.trim()
  const starts = (s: string) => { const f = fold(s); return f.startsWith(last) || f.includes(' ' + last) }
  const out: Suggestion[] = []
  const seen = new Map<string, { label: string; count: number }>()
  for (const r of index) for (const i of r.recipe.ingredients) {
    if (!last || !starts(i.name)) continue
    const k = tokens(i.name, true).join(' ')
    const e = seen.get(k); if (e) e.count++; else seen.set(k, { label: i.name.toLowerCase(), count: 1 })
  }
  for (const e of [...seen.values()].sort((a, b) => b.count - a.count).slice(0, 4)) out.push({ type: 'ingrédient', ...e })
  for (const r of index) if (starts(r.recipe.title) && out.length < limit) out.push({ type: 'recette', label: r.recipe.title, id: r.recipe.id })
  for (const c of categories) if (starts(c.name) && out.length < limit) out.push({ type: 'catégorie', label: c.name, id: c.id })
  const tags = new Set(index.flatMap((r) => r.recipe.tags))
  for (const t of tags) if (starts(t) && out.length < limit) out.push({ type: 'tag', label: t })
  return out.slice(0, limit)
}
