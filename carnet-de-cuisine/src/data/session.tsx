import type { User } from '@supabase/supabase-js'
import { createContext, useContext, useEffect, useState, type ReactNode } from 'react'
import { openOutbox } from '../lib/outbox'
import { supabase } from '../lib/supabase'
import { queryClient } from './queryClient'

interface Ctx { user: User | null; loading: boolean; signOut: () => Promise<void> }
const SessionContext = createContext<Ctx>(null!)
export const useSession = () => useContext(SessionContext)

export function SessionProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<User | null>(null)
  const [loading, setLoading] = useState(true)
  useEffect(() => {
    let current: string | null | undefined
    const { data } = supabase.auth.onAuthStateChange((_, session) => {
      const next = session?.user ?? null
      setUser((u) => (u?.id === next?.id ? u : next))
      setLoading(false)
      if (current !== (next?.id ?? null)) { current = next?.id ?? null; void openOutbox(current) }
    })
    return () => data.subscription.unsubscribe()
  }, [])
  const signOut = async () => {
    const id = user?.id
    await supabase.auth.signOut({ scope: 'local' })
    // rien ne doit rester lisible par la personne suivante sur cet appareil
    queryClient.clear()
    if (id) { localStorage.removeItem('carnet-cuisine:' + id); localStorage.removeItem('carnet-photos') }
    if ('caches' in window) await caches.delete('photos')
    location.assign('/')
  }
  return <SessionContext value={{ user, loading, signOut }}>{children}</SessionContext>
}
