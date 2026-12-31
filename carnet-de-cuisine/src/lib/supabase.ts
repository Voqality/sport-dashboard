import { createClient } from '@supabase/supabase-js'

const url = import.meta.env.VITE_SUPABASE_URL as string | undefined
const key = import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY as string | undefined

/** Une clé secrète publiée par erreur donnerait accès à tout : on refuse de démarrer. */
function isSecret(k: string): boolean {
  if (k.startsWith('sb_secret_')) return true
  try { return JSON.parse(atob(k.split('.')[1])).role === 'service_role' } catch { return false }
}
export const configError = !url || !key ? 'manquante' as const : isSecret(key) ? 'secrete' as const : null

/** Un réseau qui ne répond pas doit échouer franchement, pas laisser l'écran attendre. */
const fetchWithTimeout: typeof fetch = (input, init) => {
  const u = String(input instanceof Request ? input.url : input)
  const ms = /\/storage\/|\/functions\//.test(u) ? 90_000 : 25_000
  const t = AbortSignal.timeout(ms)
  return fetch(input, { ...init, signal: init?.signal ? AbortSignal.any([init.signal, t]) : t })
}

export const supabase = createClient(configError ? 'http://configuration.invalid' : url!, configError ? 'x' : key!, {
  auth: { detectSessionInUrl: false },
  global: { fetch: fetchWithTimeout },
})

type AnyError = { message?: string; status?: number; code?: string; name?: string } | null | undefined

/** Panne passagère : à réessayer, contrairement à un refus du serveur. */
export function isTransient(e: AnyError, status?: number): boolean {
  if (!e) return false
  const s = status ?? e.status ?? 0
  if (s >= 500 || s === 429 || s === 408 || s === 401) return true
  return /failed to fetch|load failed|networkerror|network request|timeout|timed out|aborted|fetch failed|jwt expired|ERR_/i.test(`${e.name} ${e.message}`)
}

const FRIENDLY: [RegExp, string][] = [
  [/invalid login credentials/i, 'Adresse e-mail ou mot de passe incorrect.'],
  [/email not confirmed/i, 'Ce compte n’a pas encore été activé : ouvrez d’abord votre lien d’invitation.'],
  [/link is invalid|otp.*(expired|invalid)|token has expired|invalid.*token/i, 'Ce lien n’est plus valable. Demandez-en un nouveau à l’administrateur.'],
  [/password should be|weak.?password/i, 'Mot de passe trop simple : choisissez au moins 10 caractères.'],
  [/should be different/i, 'Choisissez un mot de passe différent de l’ancien.'],
  [/rate limit|too many/i, 'Trop de tentatives. Patientez quelques minutes.'],
  [/row-level security|permission denied/i, 'Votre rôle ne permet pas cette action.'],
  [/duplicate key/i, 'Cet élément existe déjà.'],
  [/foreign key/i, 'Un élément lié a été supprimé entre-temps.'],
  [/exceeded.*maximum allowed size|payload too large/i, 'Fichier trop volumineux.'],
]
export function friendly(e: unknown): string {
  const x = e as AnyError
  if (isTransient(x) && !/jwt/i.test(x?.message ?? '')) return 'Connexion au serveur impossible. Vérifiez votre réseau et réessayez.'
  const m = x?.message ?? String(e)
  return FRIENDLY.find(([re]) => re.test(m))?.[1] ?? m
}
