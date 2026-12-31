/** Synchronisation en direct, avec reprise après coupure. */
import { useEffect } from 'react'
import { create } from 'zustand'
import { configureOutbox, flush, startFlushTriggers } from '../lib/outbox'
import { supabase } from '../lib/supabase'
import { toast } from '../components/toast'
import { KEYS, type TableName } from './hooks'
import { queryClient } from './queryClient'

export const useLive = create<{ live: boolean; online: boolean }>(() => ({ live: false, online: navigator.onLine }))

const waiting = new Map<string, ReturnType<typeof setTimeout>>()
/** Regroupe les rafales d'événements en une seule relecture. */
function refresh(table: string) {
  if (waiting.has(table)) return
  waiting.set(table, setTimeout(() => {
    waiting.delete(table)
    void queryClient.invalidateQueries({ queryKey: table === 'recipes' ? ['catalog'] : ['rows', table] })
  }, 150))
}
/** Après une coupure, des événements ont pu être manqués : on relit tout. */
export function resyncAll() { void queryClient.invalidateQueries(); void flush() }

export function useRealtime(userId: string | undefined) {
  useEffect(() => {
    if (!userId) return
    let stopped = false, retry: ReturnType<typeof setTimeout>, attempt = 0
    let channel: ReturnType<typeof supabase.channel> | null = null
    const connect = async () => {
      if (stopped) return
      await supabase.realtime.setAuth()
      let ch = supabase.channel('carnet:' + crypto.randomUUID())
      for (const table of ['recipes', ...Object.keys(KEYS)] as ('recipes' | TableName)[])
        ch = ch.on('postgres_changes', { event: '*', schema: 'public', table }, () => refresh(table))
      channel = ch
      ch.subscribe((status) => {
        if (stopped || channel !== ch) return
        if (status === 'SUBSCRIBED') { attempt = 0; useLive.setState({ live: true }); resyncAll() }
        else {
          useLive.setState({ live: false })
          channel = null
          void supabase.removeChannel(ch)
          clearTimeout(retry)
          retry = setTimeout(connect, Math.min(30_000, 1000 * 2 ** attempt++))
        }
      })
    }
    void connect()
    const online = () => { useLive.setState({ online: true }); resyncAll(); if (!channel) { clearTimeout(retry); attempt = 0; void connect() } }
    const offline = () => useLive.setState({ online: false })
    // le téléphone suspend la connexion en veille : on relit au réveil
    const visible = () => { if (!document.hidden) resyncAll() }
    // filet de sécurité si le temps réel est indisponible
    const poll = setInterval(() => { if (!useLive.getState().live && !document.hidden) resyncAll() }, 60_000)
    window.addEventListener('online', online); window.addEventListener('offline', offline); document.addEventListener('visibilitychange', visible)
    return () => {
      stopped = true; clearTimeout(retry); clearInterval(poll)
      window.removeEventListener('online', online); window.removeEventListener('offline', offline); document.removeEventListener('visibilitychange', visible)
      if (channel) void supabase.removeChannel(channel)
      useLive.setState({ live: false })
    }
  }, [userId])
}

export function setupSync() {
  configureOutbox(
    (tables) => tables.forEach(refresh),
    (op) => toast(op.status === 'conflit' ? 'Une recette a été modifiée par quelqu’un d’autre : à vous de choisir.' : `Une modification a été refusée : ${op.error}`, 'error'),
  )
  startFlushTriggers()
}
