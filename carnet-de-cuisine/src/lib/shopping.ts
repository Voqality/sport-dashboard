import type { ShoppingItem } from '../types'
import { fold, ingredientKey, tokens } from './text'
import { sumQuantities } from './units'

export const AISLES = [
  { id: 'fruits-legumes', name: 'Fruits et légumes', words: 'courgette tomate carotte oignon ail echalote _pommedeterre _patatedouce salade laitue epinard poireau champignon poivron aubergine concombre brocoli chou navet radi betterave celeri fenouil _haricotvert _petitpoi avocat citron orange pomme poire banane fraise framboise myrtille cerise abricot peche raisin melon pasteque ananas mangue kiwi prune figue persil basilic ciboulette coriandre menthe thym romarin gingembre potiron courge potimarron asperge artichaut endive mache roquette rhubarbe clementine' },
  { id: 'viandes-poissons', name: 'Viandes et poissons', words: 'boeuf porc veau agneau poulet dinde canard jambon lardon saucisse steak viande merguez chorizo lapin saumon cabillaud thon truite colin merlu crevette moule poisson _saintjacque bacon roti escalope volaille' },
  { id: 'laitiers', name: 'Produits laitiers', words: 'lait beurre creme yaourt fromage gruyere emmental parmesan mozzarella comte chevre feta ricotta mascarpone roquefort cheddar camembert raclette reblochon oeuf margarine skyr' },
  { id: 'boulangerie', name: 'Boulangerie', words: 'pain baguette brioche burger croissant toast' },
  { id: 'surgeles', name: 'Surgelés', words: 'surgele surgelee _cremeglacee glacon sorbet' },
  { id: 'epicerie', name: 'Épicerie', words: 'farine sucre sel poivre huile _huiledolive _huilevegetale vinaigre riz pasta spaghetti penne tagliatelle lasagne semoule lentille chocolat cacao levure vanille miel confiture moutarde ketchup mayonnaise bouillon concentre coulis conserve mai epice curry paprika cumin cannelle muscade _laitdecoco _noixdecoco amande noisette noix maizena gelatine biscuit sauce soja olive cornichon capre _patefeuilletee _patebrisee _patesablee cajou pistache _fleurdoranger the cafe' },
  { id: 'autres', name: 'Autres', words: '' },
]
const LOOKUP = new Map(AISLES.flatMap((a) => a.words.split(' ').filter(Boolean).map((w) => [w, a.id] as const)))

export function guessAisle(name: string): string {
  const t = tokens(name)
  if (t.some((w) => LOOKUP.get(w) === 'surgeles')) return 'surgeles'
  for (const w of t) { const a = LOOKUP.get(w); if (a) return a }
  return 'autres'
}

export interface ShoppingLine { key: string; name: string; aisle: string; checked: boolean; items: ShoppingItem[]; totals: { quantity: number | null; unit: string }[] }

/** Regroupe les ajouts identiques et additionne les quantités compatibles. */
export function groupItems(items: ShoppingItem[]): ShoppingLine[] {
  const map = new Map<string, ShoppingItem[]>()
  for (const i of items) {
    // un article acheté puis redemandé réapparaît comme une nouvelle ligne à acheter
    const k = `${i.checked ? 1 : 0}|${ingredientKey(i.name)}`
    map.set(k, [...(map.get(k) ?? []), i])
  }
  return [...map].map(([key, list]) => ({
    key, items: list, checked: list[0].checked, totals: sumQuantities(list),
    name: list.map((i) => i.name).sort((a, b) => a.length - b.length || a.localeCompare(b))[0],
    aisle: list.find((i) => i.aisle !== 'autres')?.aisle ?? 'autres',
  })).sort((a, b) => fold(a.name).localeCompare(fold(b.name)))
}
