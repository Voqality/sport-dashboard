import { QueryClient } from '@tanstack/react-query'
import type { PersistedClient, Persister } from '@tanstack/react-query-persist-client'
import { createStore, del, get, set, type UseStore } from 'idb-keyval'

export const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      staleTime: 60_000, gcTime: Infinity, retry: 2, refetchOnWindowFocus: true, refetchOnReconnect: true,
      // on tente toujours : « hors ligne » vu par le navigateur est parfois faux
      networkMode: 'always',
    },
  },
})

let db: UseStore | null = null
const store = () => (db ??= createStore('carnet-cache', 'cache'))
/** Copie locale du carnet, pour l'ouvrir sans réseau. Séparée par compte. */
export const persisterFor = (userId: string): Persister => ({
  persistClient: (c: PersistedClient) => set('c:' + userId, c, store()).catch(() => {}),
  restoreClient: () => get<PersistedClient>('c:' + userId, store()).catch(() => undefined),
  removeClient: () => del('c:' + userId, store()),
})
