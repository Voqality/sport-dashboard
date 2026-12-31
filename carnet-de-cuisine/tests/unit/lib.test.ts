import { describe, expect, it } from 'vitest'
import type { Category, Recipe, ShoppingItem } from '../../src/types'
import { emptyIngredient as ing, emptyRecipe, emptyStep } from '../../src/lib/recipe'
import { buildIndex, search, suggest } from '../../src/lib/search'
import { formatIngredient, formatQuantity, scaled, sumQuantities } from '../../src/lib/units'
import { ingredientKey } from '../../src/lib/text'
import { groupItems, guessAisle } from '../../src/lib/shopping'
import { matchPantry } from '../../src/lib/pantry'
import { computeCost } from '../../src/lib/costs'
import * as T from '../../src/lib/timers'
import { merge3 } from '../../src/lib/merge'
import { parseDuration, parseIngredient, parseIsoDuration, parseRecipeText, parseSchemaRecipe } from '../../src/lib/importParser'
import { matches, NO_FILTERS } from '../../src/lib/filters'

const cats: Category[] = [
  { id: 'plats', parent_id: null, name: 'Plats', position: 0 }, { id: 'gratins', parent_id: 'plats', name: 'Gratins', position: 0 },
  { id: 'desserts', parent_id: null, name: 'Desserts', position: 1 }, { id: 'gateaux', parent_id: 'desserts', name: 'Gâteaux', position: 0 },
]
const rec = (title: string, ingredients: string[], p: Partial<Recipe> = {}): Recipe => ({
  ...emptyRecipe({ title, ingredients: ingredients.map((l) => parseIngredient(l)) }), version: 1, archived_at: null, deleted_at: null,
  created_by: null, updated_by: null, created_at: new Date().toISOString(), updated_at: '', ...p, total_minutes: p.total_minutes ?? 45,
})
const book = [
  rec('Gratin du soleil', ['2 courgettes', '100 g de fromage râpé', '3 œufs', '20 cl de crème'], { main_category_id: 'gratins', oven_temp: 180 }),
  rec('Poulet forestier', ['4 blancs de poulet', '300 g de champignons', '20 cl de crème', '1 c. à soupe d’huile d’olive'], { main_category_id: 'plats' }),
  rec('Poulet rôti', ['1 poulet', '4 pommes de terre'], { main_category_id: 'plats', steps: [emptyStep({ body: 'Enfourner 1 h.' })] }),
  rec('Fondant', ['200 g de chocolat noir', '4 œufs', '100 g de beurre'], { main_category_id: 'gateaux', oven_temp: 180 }),
  rec('Mousse blanche', ['200 g de chocolat blanc', '1 pincée de poivre noir'], { main_category_id: 'desserts' }),
  rec('Omelette', ['3 œufs', '50 g d’emmental'], { main_category_id: 'plats', total_minutes: 10 }),
  rec('Compote', ['1 kg de pommes'], { main_category_id: 'desserts' }),
  rec('Tapenade', ['200 g d’olives noires', '5 cl d’huile d’olive']),
  rec('Pâtes au beurre', ['200 g de pâtes', '20 g de beurre'], { total_minutes: 12 }),
  rec('Tarte fine', ['1 pâte feuilletée', '250 g de fraises'], { oven_temp: 200 }),
]
const idx = buildIndex(book, cats)
const find = (q: string) => search(idx, q).map((h) => h.recipe.title).sort()

describe('recherche', () => {
  it('trouve par ingrédient absent du titre', () => {
    for (const q of ['courgettes', 'courgette', 'COURGETTE', 'Courgéttes', 'courg']) expect(find(q)).toEqual(['Gratin du soleil'])
    expect(search(idx, 'courgettes')[0].matched).toEqual(['courgettes'])
  })
  it('combine plusieurs ingrédients', () => {
    expect(find('Poulet et champignons')).toEqual(['Poulet forestier'])
    expect(find('Œufs et fromage')).toEqual(['Gratin du soleil', 'Omelette'])
    expect(find('oeuf fromage')).toEqual(['Gratin du soleil', 'Omelette'])
    expect(find('poulet et fraises')).toEqual([])
  })
  it('ne confond pas les aliments composés', () => {
    expect(find('Pommes de terre')).toEqual(['Poulet rôti'])
    expect(find('pommes')).toEqual(['Compote'])
    expect(find('olives')).toEqual(['Tapenade'])
    expect(find('huile d’olive')).toEqual(['Poulet forestier', 'Tapenade'])
    expect(find('pâtes')).toEqual(['Pâtes au beurre'])
  })
  it('place « chocolat noir » devant', () => expect(search(idx, 'Chocolat noir')[0].recipe.title).toBe('Fondant'))
  it('comprend les demandes en phrase', () => {
    expect(find('Recette sans four')).not.toContain('Gratin du soleil')
    expect(find('Recette sans four')).not.toContain('Poulet rôti')
    expect(find('Recette sans four')).toContain('Poulet forestier')
    expect(find('Plat rapide avec du fromage')).toEqual(['Omelette'])
    expect(find('poulet sans champignons')).toEqual(['Poulet rôti'])
    expect(find('moins de 11 minutes')).toEqual(['Omelette'])
  })
  it('tolère les fautes de frappe', () => { expect(find('courgete')).toEqual(['Gratin du soleil']); expect(find('champigons')).toEqual(['Poulet forestier']) })
  it('cherche par catégorie', () => { expect(find('gratins')).toEqual(['Gratin du soleil']); expect(find('dessert')).toEqual(['Compote', 'Fondant', 'Mousse blanche']) })
  it('suggère', () => expect(suggest(idx, cats, 'poulet et cham')[0]).toMatchObject({ type: 'ingrédient', label: 'champignons' }))
  it('filtre', () => {
    const ctx = { favorites: new Set([book[0].id]), logs: [], descendants: new Set(['plats', 'gratins']) }
    expect(book.filter((r) => matches(r, { ...NO_FILTERS, favorites: true }, ctx))).toHaveLength(1)
    expect(book.filter((r) => matches(r, { ...NO_FILTERS, ingredients: 'oeufs, fromage' }, { ...ctx, descendants: null }))).toHaveLength(1)
  })
  it('reste instantanée sur 2 000 recettes', () => {
    const big = buildIndex(Array.from({ length: 200 }).flatMap(() => book), cats)
    const t = performance.now(); search(big, 'poulet et champignons'); expect(performance.now() - t).toBeLessThan(150)
  })
})

describe('quantités', () => {
  it('passe de 4 à 8 personnes', () => {
    expect([200, 3, 100].map((q) => scaled(q, 4, 8))).toEqual([400, 6, 200])
    expect(scaled(200, 4, 8, 250)).toBe(500)
    expect(scaled(null, 4, 8)).toBeNull()
  })
  it('affiche lisiblement', () => {
    expect(formatIngredient('farine', 200, 'g')).toBe('200 g de farine')
    expect(formatIngredient('œufs', 3, 'piece')).toBe('3 œufs')
    expect(formatIngredient('huile', 1.5, 'cas')).toBe('1 ½ c. à s. d’huile')
    expect(formatQuantity(2, 'gousse')).toBe('2 gousses')
    expect(formatQuantity(0.01, 'piece')).toBe('0,01')
    expect(formatQuantity(1.5, 'kg')).toBe('1,5 kg')
  })
  it('additionne ce qui est compatible', () => {
    expect(sumQuantities([{ quantity: 800, unit: 'g' }, { quantity: 0.4, unit: 'kg' }])).toEqual([{ quantity: 1.2, unit: 'kg' }])
    expect(sumQuantities([{ quantity: 200, unit: 'g' }, { quantity: 2, unit: 'cas' }])).toHaveLength(2)
    expect(sumQuantities([{ quantity: 1, unit: 'cas' }, { quantity: 2, unit: 'cas' }])).toEqual([{ quantity: 3, unit: 'cas' }])
  })
})

describe('courses', () => {
  const it_ = (name: string, quantity: number | null, unit: string, p: Partial<ShoppingItem> = {}): ShoppingItem => ({ id: Math.random() + '', list_id: 'l', name, quantity, unit, aisle: guessAisle(name), checked: false, recipe_id: null, ...p })
  it('regroupe et additionne', () => {
    const g = groupItems([it_('Courgettes', 2, 'piece'), it_('courgette', 3, 'piece'), it_('farine', 200, 'g'), it_('Farine', 1, 'kg'), it_('courgette', 1, 'piece', { checked: true })])
    expect(g.filter((x) => !x.checked).map((x) => [x.name.toLowerCase(), x.totals])).toEqual([['courgette', [{ quantity: 5, unit: 'piece' }]], ['farine', [{ quantity: 1.2, unit: 'kg' }]]])
  })
  it('classe par rayon', () => {
    expect(['pommes de terre', 'blancs de poulet', 'lait', 'lait de coco', 'farine', 'baguette', 'épinards surgelés', 'éponge'].map(guessAisle))
      .toEqual(['fruits-legumes', 'viandes-poissons', 'laitiers', 'epicerie', 'epicerie', 'boulangerie', 'surgeles', 'autres'])
  })
  it('ne fusionne pas des produits différents', () => {
    expect(ingredientKey('lait')).not.toBe(ingredientKey('lait de coco'))
    expect(ingredientKey('fromage râpé')).toBe(ingredientKey('Fromages râpés'))
    expect(ingredientKey('crème fraîche')).not.toBe(ingredientKey('crème'))
  })
})

describe('anti-gaspillage', () => {
  const p = (name: string, quantity: number | null, unit = 'piece') => ({ name, quantity, unit })
  const gratin = rec('Gratin', ['2 courgettes', '3 œufs', '100 g de fromage râpé', 'sel', '1 oignon (facultatif)'])
  it('réalisable seulement si rien d’obligatoire ne manque', () => {
    const stock = [p('courgettes', 2), p('œufs', 4), p('fromage râpé', 200, 'g')]
    expect(matchPantry([gratin], stock, [])[0]).toMatchObject({ feasible: false, missing: ['sel'], percent: 75 })
    expect(matchPantry([gratin], stock, ['Sel'])[0]).toMatchObject({ feasible: true, percent: 100 })
  })
  it('quantité insuffisante = non réalisable', () =>
    expect(matchPantry([gratin], [p('courgettes', 1), p('œufs', 4), p('fromage râpé', 200, 'g')], ['Sel'])[0]).toMatchObject({ feasible: false, insufficient: ['courgettes'] }))
  it('signale les unités non comparables', () =>
    expect(matchPantry([gratin], [p('courgettes', 1, 'kg'), p('œufs', 4), p('fromage râpé', 200, 'g')], ['Sel'])[0].unverified).toEqual(['courgettes']))
  it('le lait ne remplace pas le lait de coco', () =>
    expect(matchPantry([rec('Curry', ['20 cl de lait de coco', '1 oignon'])], [p('lait', 1, 'l'), p('oignon', 1)], [])[0].missing).toEqual(['lait de coco']))
})

it('coût : convertit et signale ce qui manque', () => {
  const c = computeCost([ing({ name: 'farine', quantity: 200, unit: 'g' }), ing({ name: 'œufs', quantity: 3, unit: 'piece' }), ing({ name: 'sel', unit: '' })],
    [{ name_key: 'farine', name: 'farine', price: 1.5, per_quantity: 1, unit: 'kg' }, { name_key: 'oeuf', name: 'œufs', price: 3, per_quantity: 12, unit: 'piece' }])
  expect(c.total).toBeCloseTo(1.05); expect(c.complete).toBe(false); expect(c.lines[2].reason).toBe('prix')
})

it('minuteurs : exacts après une mise en arrière-plan', () => {
  let t = T.start(T.newTimer({ id: 'a', recipeId: 'r', recipeTitle: '', label: 'Four', durationMs: 60_000 }), 1000)
  expect(T.remaining(t, 31_000)).toBe(30_000) // aucun « tick » entre-temps
  t = T.pause(t, 31_000); expect(T.remaining(t, 999_999)).toBe(30_000)
  t = T.start(t, 100_000); expect(T.tick([t], 129_999)[0].state).toBe('marche')
  t = T.tick([t], 130_000)[0]; expect(t.state).toBe('fini')
  expect(T.reset(t)).toMatchObject({ state: 'pret', remainingMs: 60_000 })
})

it('fusion : reprend sans conflit, demande quand les deux côtés ont changé', () => {
  const base = emptyRecipe({ title: 'A', servings: 4, tips: '' })
  const r = merge3(base, { ...base, title: 'B', servings: 6 }, { ...base, title: 'C', tips: 'x' })
  expect(r).toMatchObject({ conflicts: ['title'], fromTheirs: ['tips'], merged: { title: 'B', servings: 6, tips: 'x' } })
})

describe('import', () => {
  const p = (l: string) => { const { quantity, unit, name, note, optional } = parseIngredient(l); return [quantity, unit, name, note, optional] }
  it('lit les ingrédients', () => {
    expect(p('- 200 g de farine')).toEqual([200, 'g', 'farine', '', false])
    expect(p('3 œufs')).toEqual([3, 'piece', 'œufs', '', false])
    expect(p('1 cuillère à soupe d’huile d’olive')).toEqual([1, 'cas', 'huile d’olive', '', false])
    expect(p('2 c. à c. de cannelle')).toEqual([2, 'cac', 'cannelle', '', false])
    expect(p('1/2 citron')).toEqual([0.5, 'piece', 'citron', '', false])
    expect(p('1 ½ verre de lait')).toEqual([1.5, 'verre', 'lait', '', false])
    expect(p('2 à 3 gousses d’ail')).toEqual([2, 'gousse', 'ail', '2 à 3', false])
    expect(p('Sel et poivre')).toEqual([null, '', 'Sel et poivre', '', false])
    expect(p('50cl de lait (entier)')).toEqual([50, 'cl', 'lait', 'entier', false])
    expect(p('10 g de persil (facultatif)')).toEqual([10, 'g', 'persil', '', true])
    expect(p('2 grosses pommes')).toEqual([2, 'piece', 'grosses pommes', '', false])
    expect(p('1 lapin')).toEqual([1, 'piece', 'lapin', '', false])
  })
  it('lit les durées', () => {
    expect(['1 h 30', '1h30', '45 min', '2 heures', '1 heure et 15 minutes', 'une nuit'].map(parseDuration)).toEqual([90, 90, 45, 120, 75, null])
    expect(['PT1H30M', 'PT20M', 'P1D', 'x', ''].map(parseIsoDuration)).toEqual([90, 20, 1440, null, null])
  })
  it('lit une recette collée', () => {
    const r = parseRecipeText(`Gratin de courgettes\nPour 4 personnes\nPréparation : 20 min\nCuisson : 45 min\n\nIngrédients :\n- 2 courgettes\n- 200 g de farine\n- 3 œufs\n\nPréparation\n1. Laver les courgettes\npuis les couper.\n2. Cuire au four à 180°C pendant 45 minutes.\n\nAstuce : servir chaud.`, cats)
    expect(r.draft).toMatchObject({ title: 'Gratin de courgettes', servings: 4, prep_minutes: 20, cook_minutes: 45, oven_temp: 180, tips: 'servir chaud.', main_category_id: 'gratins' })
    expect(r.draft.ingredients).toHaveLength(3)
    expect(r.draft.steps.map((s) => s.body)).toEqual(['Laver les courgettes puis les couper.', 'Cuire au four à 180°C pendant 45 minutes.'])
    expect(r.draft.steps[1]).toMatchObject({ timer_minutes: 45, temperature: 180 })
    expect(r.missing).toEqual([])
  })
  it('n’invente rien', () => {
    const r = parseRecipeText('Soupe\n\nIngrédients\npoireaux\n\nÉtapes\nCuire 10 à 15 min.')
    expect(r.draft).toMatchObject({ prep_minutes: 0, cook_minutes: 0, difficulty: null, oven_temp: null })
    expect(r.draft.steps[0].timer_minutes).toBeNull()
    expect(r.missing).toEqual(expect.arrayContaining(['le temps de préparation', 'le temps de cuisson', 'la catégorie', 'la quantité de certains ingrédients']))
  })
  it('lit schema.org', () => {
    const r = parseSchemaRecipe({ name: 'Tarte', recipeYield: ['6 parts'], prepTime: 'PT15M', recipeIngredient: ['1 p&acirc;te', '250 g de fraises'], recipeInstructions: [{ '@type': 'HowToSection', itemListElement: [{ text: 'Étaler.' }, { text: 'Cuire 20 min.' }] }] }, 'https://x.fr')
    expect(r.draft).toMatchObject({ title: 'Tarte', servings: 6, prep_minutes: 15 }); expect(r.draft.steps).toHaveLength(2); expect(r.missing).toContain('le temps de cuisson')
  })
})
