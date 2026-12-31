import { create } from 'zustand'
import { CircleAlert, CircleCheck, X } from 'lucide-react'

interface T { id: number; text: string; kind: 'ok' | 'error'; action?: { label: string; run: () => void } }
const useToasts = create<{ list: T[] }>(() => ({ list: [] }))
let n = 0
const close = (id: number) => useToasts.setState((s) => ({ list: s.list.filter((t) => t.id !== id) }))
export function toast(text: string, kind: T['kind'] = 'ok', action?: T['action']) {
  const id = ++n
  useToasts.setState((s) => ({ list: [...s.list.filter((t) => t.text !== text).slice(-2), { id, text, kind, action }] }))
  setTimeout(() => close(id), kind === 'error' || action ? 8000 : 3500)
}
export function Toaster() {
  const list = useToasts((s) => s.list)
  return (
    <div aria-live="polite" className="no-print pointer-events-none fixed inset-x-0 top-[calc(env(safe-area-inset-top)+0.75rem)] z-[100] flex flex-col items-center gap-2 px-4">
      {list.map((t) => (
        <div key={t.id} role={t.kind === 'error' ? 'alert' : 'status'} className="toast pointer-events-auto flex max-w-md items-center gap-3 rounded-2xl bg-ink py-3 pr-2 pl-4 text-sm text-paper shadow-lg">
          {t.kind === 'ok' ? <CircleCheck size={18} className="shrink-0 text-sage-soft" /> : <CircleAlert size={18} className="shrink-0 text-[#f0a58f]" />}
          <span className="grow">{t.text}</span>
          {t.action && <button className="shrink-0 rounded-lg px-2 py-1 font-semibold underline underline-offset-2" onClick={() => { t.action!.run(); close(t.id) }}>{t.action.label}</button>}
          <button aria-label="Fermer" className="grid size-9 shrink-0 place-items-center rounded-lg opacity-70" onClick={() => close(t.id)}><X size={16} /></button>
        </div>
      ))}
    </div>
  )
}
