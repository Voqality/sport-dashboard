/** Normalisation du français : accents, majuscules, pluriels, aliments composés. */

export function fold(s: string): string {
  return s.toLowerCase().replace(/œ/g, 'oe').replace(/æ/g, 'ae').normalize('NFD').replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9]+/g, ' ').trim()
}

const IRREGULAR: Record<string, string> = { pates: 'pastas', oeufs: 'oeuf', bocaux: 'bocal', yeux: 'oeil', yaourts: 'yaourt', yogourt: 'yaourt', patate: '_pommedeterre', patates: '_pommedeterre' }

/** Singulier approximatif : ne sert qu'à comparer, jamais à afficher. */
export function stem(w: string): string {
  if (IRREGULAR[w]) return IRREGULAR[w]
  return w.length > 3 ? w.replace(/[sx]$/, '') : w
}

/**
 * Aliments composés : « pomme de terre » ne doit pas répondre à « pomme »,
 * ni « huile d'olive » à « olives ». Le premier mot est l'identité, les suivants
 * sont les recherches plus larges qui restent acceptées. Le « _ » empêche la saisie
 * en cours « pomme » de correspondre au début de « pommedeterre ».
 */
const COMPOUNDS: [RegExp, string][] = ([
  ['pommes? de terre', '_pommedeterre'],
  ['patates? douces?', '_patatedouce'],
  ['noix de coco', '_noixdecoco coco'],
  ['lait de coco', '_laitdecoco coco lait'],
  ['noix de muscade', 'muscade'],
  ['noix de cajou', 'cajou'],
  ['noix de (?:saint|st) jacques', '_saintjacque'],
  ['(?:coquilles? )?(?:saint|st) jacques', '_saintjacque'],
  ['huiles? d olives?', '_huiledolive huile'],
  ['huiles? de (?:tournesol|colza|sesame|coco|noix|arachide)', '_huilevegetale huile'],
  ['vinaigres? de (?:cidre|vin|riz|framboises?)', 'vinaigre'],
  ['bouillons? (?:cubes? )?(?:de|d) (?:poulet|volaille|legumes?|boeuf|poisson)', 'bouillon'],
  ['cubes? de bouillon(?: (?:de|d) (?:poulet|volaille|legumes?|boeuf|poisson))?', 'bouillon'],
  ['farine de (?:coco|chataignes?|riz|mais|pois chiches?)', '_farinespeciale farine'],
  ['fleur d oranger', '_fleurdoranger'],
  ['petits? pois', '_petitpois'],
  ['haricots? verts?', '_haricotvert haricot'],
  ['pates? feuilletees?', '_patefeuilletee pate feuilletee'],
  ['pates? brisees?', '_patebrisee pate brisee'],
  ['pates? sablees?', '_patesablee pate sablee'],
  ['pates? a (pizza|pain|tartiner|crepes?)', 'pate $1'],
  ['cremes? glacees?', '_cremeglacee glace'],
] as [string, string][]).map(([p, r]) => [new RegExp(`\\b${p}\\b`, 'g'), r])

/** Mots de comparaison d'un texte. `query` : ne garde que l'identité des aliments composés. */
export function tokens(s: string, query = false): string[] {
  let t = fold(s)
  for (const [re, rep] of COMPOUNDS) t = t.replace(re, query && !rep.includes('$1') ? rep.split(' ')[0] : rep)
  return t.split(' ').filter(Boolean).map(stem)
}

const FILLER = new Set(['de', 'du', 'des', 'd', 'la', 'le', 'les', 'l', 'un', 'une', 'a', 'au', 'aux', 'en', 'et', 'ou', 'pour'])
/** Adjectifs de préparation : « courgettes râpées » et « courgette » sont le même produit. */
const PREP = new Set(['rape', 'rapee', 'hache', 'hachee', 'emince', 'emincee', 'coupe', 'coupee', 'frai', 'fraiche', 'moyen', 'moyenne', 'gro', 'grosse', 'petit', 'petite', 'entier', 'entiere', 'bio', 'mou', 'fondu', 'fondue', 'pele', 'pelee', 'cuit', 'cuite', 'moulu', 'moulue', 'beau', 'belle', 'tranche', 'environ', 'fin', 'fine', 'tamise', 'tamisee', 'battu'])

export function isFiller(w: string) { return FILLER.has(w) }

/** Clé d'un ingrédient, pour regrouper les courses et retrouver un prix. */
export function ingredientKey(name: string): string {
  const t = tokens(name.replace(/\(.*?\)/g, ' ').split(',')[0], true).filter((w) => !FILLER.has(w))
  // « crème fraîche » garde son adjectif : ce n'est pas une crème « fraîchement préparée »
  const kept = t.filter((w, i) => !PREP.has(w) || (w === 'fraiche' && t[i - 1] === 'creme'))
  return (kept.length ? kept : t).join(' ')
}

/** Distance d'édition bornée (fautes de frappe). */
export function closeTo(a: string, b: string, max: number): boolean {
  if (Math.abs(a.length - b.length) > max) return false
  let prev = Array.from({ length: b.length + 1 }, (_, i) => i)
  for (let i = 1; i <= a.length; i++) {
    const cur = [i]
    for (let j = 1; j <= b.length; j++) cur[j] = Math.min(prev[j] + 1, cur[j - 1] + 1, prev[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1))
    if (Math.min(...cur) > max) return false
    prev = cur
  }
  return prev[b.length] <= max
}
