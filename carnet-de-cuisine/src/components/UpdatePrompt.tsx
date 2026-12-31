import { useEffect } from 'react'
import { useRegisterSW } from 'virtual:pwa-register/react'
import { toast } from './toast'

/** Prévient d'une nouvelle version, sans jamais recharger pendant une saisie. */
export function UpdatePrompt() {
  const { needRefresh: [need], updateServiceWorker } = useRegisterSW({
    onRegisteredSW: (_, reg) => { if (reg) setInterval(() => { if (navigator.onLine) void reg.update().catch(() => {}) }, 3600_000) },
  })
  useEffect(() => { if (need) toast('Une nouvelle version est prête.', 'ok', { label: 'Mettre à jour', run: () => void updateServiceWorker(true) }) }, [need, updateServiceWorker])
  return null
}
