export type Role = 'admin' | 'contributor' | 'reader'
export type Difficulty = 'facile' | 'moyen' | 'difficile'

export interface Profile {
  id: string; display_name: string; avatar_path: string | null; role: Role; active: boolean
  preferences: Preferences
}
export interface Preferences {
  theme?: 'auto' | 'light' | 'dark'
  cookDark?: boolean; cookBig?: boolean; keepAwake?: boolean
  showRemainingSteps?: boolean; showRemainingTime?: boolean; showEquipment?: boolean
  /** Ingrédients de base que la personne déclare toujours avoir (anti-gaspillage) */
  staples?: string[]
}
export interface Ingredient {
  id: string; name: string; quantity: number | null; unit: string; optional: boolean; note: string
}
export interface Step {
  id: string; title: string; body: string; photo_path: string | null
  duration_minutes: number | null; temperature: number | null; timer_minutes: number | null
}
export interface Photo { id: string; path: string; thumb_path: string }

/** Partie modifiable d'une recette : ce que le formulaire édite et envoie. */
export interface RecipeContent {
  id: string; title: string; description: string; main_category_id: string | null; category_ids: string[]
  cuisine: string; servings: number; difficulty: Difficulty | null
  prep_minutes: number; cook_minutes: number; rest_minutes: number
  oven_temp: number | null; cooking_mode: string; equipment: string[]
  tips: string; variants: string; storage: string; allergens: string[]; tags: string[]; source_url: string
  photos: Photo[]; ingredients: Ingredient[]; steps: Step[]
}
export interface Recipe extends RecipeContent {
  total_minutes: number; version: number
  archived_at: string | null; deleted_at: string | null
  created_by: string | null; updated_by: string | null; created_at: string; updated_at: string
  /** Présent quand un enregistrement attend le retour du réseau sur cet appareil. */
  pending?: 'attente' | 'conflit'
}
export interface RecipeVersion { recipe_id: string; version: number; snapshot: Recipe; summary: string; changed_by: string | null; changed_at: string }

export interface Category { id: string; parent_id: string | null; name: string; position: number }
export interface Favorite { user_id: string; recipe_id: string; created_at?: string }
export interface UserData { user_id: string; recipe_id: string; note: string; overrides: Record<string, number>; last_viewed_at: string | null }
export interface CookLog { id: string; user_id: string; recipe_id: string; cooked_at: string; servings: number | null; rating: number | null; comment: string; created_at?: string }
export interface Collection { id: string; owner_id: string | null; name: string; is_shared: boolean }
export interface CollectionRecipe { collection_id: string; recipe_id: string }
export interface ShoppingList { id: string; owner_id: string | null; name: string; is_shared: boolean; created_at?: string }
export interface ShoppingItem { id: string; list_id: string; name: string; quantity: number | null; unit: string; aisle: string; checked: boolean; recipe_id: string | null; created_at?: string }
export interface Meal { id: string; day: string; slot: 'midi' | 'soir'; recipe_id: string | null; label: string; servings: number }
export interface PantryItem { id: string; user_id: string; name: string; quantity: number | null; unit: string }
export interface Price { name_key: string; name: string; price: number; per_quantity: number; unit: string }
export interface AppSettings { id: boolean; household_name: string; default_servings: number }

export interface Timer {
  id: string; recipeId: string; recipeTitle: string; label: string; durationMs: number
  /** Heure de fin (horodatage absolu) quand il tourne, sinon null. */
  endsAt: number | null
  /** Temps restant figé, quand il est à l'arrêt ou en pause. */
  remainingMs: number
  state: 'pret' | 'marche' | 'pause' | 'fini'
  acknowledged: boolean
}
export interface CookingState {
  recipeId: string; step: number; done: string[]; checked: string[]; servings: number
  timers: Timer[]; startedAt: number; updatedAt: number
}
export interface CookingSessionRow { user_id: string; recipe_id: string; state: CookingState; updated_at: string }
