import type { Ingredient, Recipe, RecipeContent, Step } from '../types'

export const uid = () => crypto.randomUUID()
export const emptyIngredient = (p: Partial<Ingredient> = {}): Ingredient => ({ id: uid(), name: '', quantity: null, unit: 'g', optional: false, note: '', ...p })
export const emptyStep = (p: Partial<Step> = {}): Step => ({ id: uid(), title: '', body: '', photo_path: null, duration_minutes: null, temperature: null, timer_minutes: null, ...p })
export const emptyRecipe = (p: Partial<RecipeContent> = {}): RecipeContent => ({
  id: uid(), title: '', description: '', main_category_id: null, category_ids: [], cuisine: '', servings: 4, difficulty: null,
  prep_minutes: 0, cook_minutes: 0, rest_minutes: 0, oven_temp: null, cooking_mode: '', equipment: [], tips: '', variants: '',
  storage: '', allergens: [], tags: [], source_url: '', photos: [], ingredients: [], steps: [], ...p,
})

/** Ne garde que les champs modifiables. */
export function toContent(r: Recipe | RecipeContent): RecipeContent {
  const e = emptyRecipe()
  return Object.fromEntries(Object.keys(e).map((k) => [k, structuredClone((r as never)[k] ?? (e as never)[k])])) as unknown as RecipeContent
}

/** Retire les lignes laissées vides avant l'envoi. */
export function clean(r: RecipeContent): RecipeContent {
  return {
    ...r, title: r.title.trim(),
    ingredients: r.ingredients.filter((i) => i.name.trim()).map((i) => ({ ...i, name: i.name.trim() })),
    steps: r.steps.filter((s) => s.body.trim() || s.title.trim()).map((s) => (s.body.trim() ? s : { ...s, body: s.title, title: '' })),
  }
}

export function validate(r: RecipeContent): string[] {
  const e: string[] = []
  if (!r.title.trim()) e.push('Donnez un nom à la recette.')
  if (r.title.length > 160) e.push('Le nom est trop long (160 caractères maximum).')
  if (!(r.servings >= 1 && r.servings <= 200)) e.push('Le nombre de personnes doit être compris entre 1 et 200.')
  if (r.source_url && !/^https?:\/\//i.test(r.source_url)) e.push('La source doit être une adresse web commençant par https://')
  if (r.ingredients.some((i) => !i.name.trim() && i.quantity != null)) e.push('Un ingrédient a une quantité mais pas de nom.')
  return e
}

/** Copie indépendante : nouveaux identifiants partout. */
export const duplicate = (r: Recipe): RecipeContent => {
  const c = toContent(r)
  return { ...c, id: uid(), title: `${c.title} (copie)`.slice(0, 160), photos: c.photos.map((p) => ({ ...p, id: uid() })), ingredients: c.ingredients.map((i) => ({ ...i, id: uid() })), steps: c.steps.map((s) => ({ ...s, id: uid() })) }
}

export function toPlainText(r: Recipe, lines: string[]): string {
  return [r.title, r.description, `Pour ${r.servings} personne${r.servings > 1 ? 's' : ''}`, '', 'INGRÉDIENTS', ...lines.map((l) => '• ' + l), '',
    'PRÉPARATION', ...r.steps.map((s, i) => `${i + 1}. ${s.title ? s.title + ' — ' : ''}${s.body}`), ...(r.tips ? ['', 'ASTUCES', r.tips] : [])].filter((l, i) => l || i > 2).join('\n')
}
