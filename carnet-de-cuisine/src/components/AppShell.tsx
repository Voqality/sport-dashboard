import { BookOpen, CalendarDays, CloudOff, CookingPot, FolderHeart, Heart, House, Leaf, LogOut, Menu, Plus, RefreshCw, Settings, ShoppingBasket, Trophy, Users, type LucideIcon } from 'lucide-react'
import { useEffect, useState } from 'react'
import { Link, NavLink, Outlet, useLocation } from 'react-router'
import { useCategoryTree, useMe, useRows } from '../data/hooks'
import { useLive } from '../data/realtime'
import { useSession } from '../data/session'
import { dropOp, flush, retryOp, useOutbox, type Op } from '../lib/outbox'
import { plural } from '../lib/format'
import { Avatar, btn, Button, categoryIcon, confirmAsk, cx, Sheet } from './ui'

function useMenu() {
  const me = useMe()
  const { roots } = useCategoryTree()
  const item = (to: string, label: string, icon: LucideIcon) => ({ to, label, icon })
  return {
    main: [item('/', 'Accueil', House), item('/recettes', 'Toutes les recettes', BookOpen)],
    sections: roots.map((c) => item(`/categorie/${c.id}`, c.name, categoryIcon(c.name))),
    tools: [item('/favoris', 'Favoris', Heart), item('/collections', 'Collections', FolderHeart), item('/testees', 'Mes recettes testées', Trophy), item('/courses', 'Liste de courses', ShoppingBasket), item('/planning', 'Planning', CalendarDays), item('/anti-gaspillage', 'Anti-gaspillage', Leaf)],
    admin: [item('/parametres', 'Paramètres', Settings), ...(me.isAdmin ? [item('/utilisateurs', 'Gestion des utilisateurs', Users)] : [])],
  }
}
type Item = ReturnType<typeof useMenu>['main'][number]

export function AppShell() {
  const menu = useMenu()
  const me = useMe()
  const { pathname } = useLocation()
  const [open, setOpen] = useState(false)
  useEffect(() => { setOpen(false); window.scrollTo(0, 0) }, [pathname])
  const household = useRows('app_settings')[0]?.household_name
  const Nav = ({ items }: { items: Item[] }) => <ul>{items.map(({ to, label, icon: I }) => <li key={to}><NavLink to={to} end={to === '/'} className={({ isActive }) => cx('flex min-h-11 items-center gap-3 rounded-xl px-3 lg:min-h-10', isActive ? 'bg-sage-soft font-semibold text-accent' : 'hover:bg-sand')}><I size={19} strokeWidth={1.75} className="shrink-0" /><span className="truncate">{label}</span></NavLink></li>)}</ul>
  const all = <nav aria-label="Menu principal" className="space-y-3"><Nav items={menu.main} /><Nav items={menu.sections} /><Nav items={menu.tools} /><Nav items={menu.admin} /></nav>
  const Tab = ({ to, label, icon: I }: Item) => <NavLink to={to} end={to === '/'} className={({ isActive }) => cx('flex min-h-14 flex-1 flex-col items-center justify-center gap-0.5 text-xs', isActive ? 'font-semibold text-accent' : 'text-muted')}><I size={22} strokeWidth={1.75} />{label}</NavLink>

  return (
    <div className="lg:grid lg:grid-cols-[17rem_1fr]">
      <aside className="no-print sticky top-0 hidden h-dvh flex-col overflow-y-auto border-r border-line px-4 py-6 lg:flex">
        <Link to="/" className="mb-6 flex items-center gap-3 px-2"><Logo /><span className="font-display text-lg leading-tight">Mon Carnet<br />de Cuisine</span></Link>
        {me.canEdit && <Link to="/recettes/nouvelle" className={cx(btn('primary'), 'mb-5')}><Plus size={18} />Ajouter une recette</Link>}
        {all}
        <div className="mt-auto pt-6"><Account household={household} /></div>
      </aside>
      <div className="min-w-0">
        <SyncBar />
        <main className="mx-auto max-w-6xl px-4 pt-[calc(env(safe-area-inset-top)+1.25rem)] pb-[calc(env(safe-area-inset-bottom)+7rem)] sm:px-8 lg:pt-10 lg:pb-16"><Outlet /></main>
      </div>
      <nav aria-label="Navigation" className="no-print fixed inset-x-0 bottom-0 z-30 flex items-center border-t border-line bg-paper px-1 pb-[env(safe-area-inset-bottom)] lg:hidden">
        <Tab to="/" label="Accueil" icon={House} /><Tab to="/recettes" label="Recettes" icon={BookOpen} />
        {me.canEdit && <Link to="/recettes/nouvelle" aria-label="Ajouter une recette" className="mx-1 grid size-14 shrink-0 -translate-y-3 place-items-center rounded-full bg-accent text-on-accent shadow-lg"><Plus size={26} /></Link>}
        <Tab to="/courses" label="Courses" icon={ShoppingBasket} />
        <button type="button" onClick={() => setOpen(true)} className="flex min-h-14 flex-1 flex-col items-center justify-center gap-0.5 text-xs text-muted"><Menu size={22} strokeWidth={1.75} />Menu</button>
      </nav>
      <Sheet open={open} onClose={() => setOpen(false)} title="Menu">{all}<div className="mt-5"><Account household={household} /></div></Sheet>
    </div>
  )
}

export const Logo = () => <span className="grid size-11 shrink-0 place-items-center rounded-2xl bg-accent text-on-accent"><CookingPot size={24} strokeWidth={1.6} /></span>

function Account({ household }: { household?: string }) {
  const me = useMe()
  const { signOut } = useSession()
  const leave = async () => {
    const n = useOutbox.getState().ops.length
    if (n && !(await confirmAsk({ title: 'Des modifications ne sont pas envoyées', text: `${plural(n, 'modification')} en attente sur cet appareil. Elles seront conservées et envoyées à votre prochaine connexion ici. Se déconnecter quand même ?`, confirm: 'Se déconnecter' }))) return
    await signOut()
  }
  return (
    <div className="flex items-center gap-3 border-t border-line px-2 pt-4">
      <Link to="/parametres" className="flex min-w-0 grow items-center gap-3"><Avatar id={me.id} /><span className="min-w-0"><span className="block truncate font-medium">{me.profile?.display_name}</span><span className="block truncate text-sm text-muted">{household}</span></span></Link>
      <button type="button" aria-label="Se déconnecter" title="Se déconnecter" onClick={leave} className="grid size-11 place-items-center rounded-full hover:bg-sand"><LogOut size={19} /></button>
    </div>
  )
}

const describe = (o: Op) => o.kind === 'recipe' ? `Recette « ${o.recipe.title} »` : ({ shopping_items: 'Liste de courses', shopping_lists: 'Liste de courses', favorites: 'Favori', meal_plan: 'Planning', cooking_sessions: 'Progression en cuisine', cook_logs: 'Réalisation', recipe_user_data: 'Note personnelle', categories: 'Catégorie', collections: 'Collection', collection_recipes: 'Collection', ingredient_prices: 'Prix', pantry_items: 'Garde-manger', profiles: 'Profil' } as Record<string, string>)[o.table] ?? o.table

/** N'apparaît que lorsqu'il y a quelque chose à savoir : hors connexion, attente, conflit, refus. */
function SyncBar() {
  const ops = useOutbox((s) => s.ops)
  const { online } = useLive()
  const [open, setOpen] = useState(false)
  const [slow, setSlow] = useState(false)
  const waiting = ops.filter((o) => o.status === 'attente'), problems = ops.filter((o) => o.status !== 'attente')
  // un envoi normal dure moins d'une seconde : inutile de le signaler
  useEffect(() => { if (!waiting.length) { setSlow(false); return } const t = setTimeout(() => setSlow(true), 2500); return () => clearTimeout(t) }, [waiting.length])
  if (online && !problems.length && !slow) return null
  return (
    <>
      <button type="button" onClick={() => setOpen(true)} className={cx('no-print flex w-full items-center justify-center gap-2 px-4 pt-[calc(env(safe-area-inset-top)+0.5rem)] pb-2 text-sm font-medium', problems.length ? 'bg-danger text-paper' : 'bg-warn-bg text-warn')}>
        {online ? <RefreshCw size={15} /> : <CloudOff size={15} />}
        {problems.length ? `${plural(problems.length, 'modification')} à vérifier` : online ? `Envoi de ${plural(waiting.length, 'modification')}…` : waiting.length ? `Hors connexion : ${plural(waiting.length, 'modification')} en attente` : 'Hors connexion : vos recettes restent consultables'}
      </button>
      <Sheet open={open} onClose={() => setOpen(false)} title="Synchronisation" footer={waiting.length > 0 && <Button onClick={() => void flush()}>Envoyer maintenant</Button>}>
        {!ops.length && <p className="text-muted">Rien en attente. Les nouveautés arriveront dès le retour du réseau.</p>}
        <ul className="space-y-3">{ops.map((o) => (
          <li key={o.id} className="rounded-2xl bg-card p-4">
            <p className="font-medium">{describe(o)}</p>
            <p className="text-sm text-muted">{o.status === 'attente' ? 'Enregistré sur cet appareil, en attente d’envoi' : o.status === 'conflit' ? 'Modifiée entre-temps par quelqu’un d’autre' : `Refusé : ${o.error}`}</p>
            {o.status !== 'attente' && <div className="mt-3 flex flex-wrap gap-2">
              {o.kind === 'recipe' ? <Link onClick={() => setOpen(false)} to={`/recettes/${o.recipe.id}/modifier?attente=${o.id}`} className={btn('primary', 'sm')}>{o.status === 'conflit' ? 'Comparer et choisir' : 'Corriger'}</Link> : <Button size="sm" onClick={() => void retryOp(o)}>Réessayer</Button>}
              <Button size="sm" onClick={async () => { if (await confirmAsk({ title: 'Abandonner cette modification ?', text: 'Elle sera retirée de cet appareil et ne sera pas envoyée.', confirm: 'Abandonner', danger: true })) await dropOp(o.id) }}>Abandonner</Button>
            </div>}
          </li>
        ))}</ul>
      </Sheet>
    </>
  )
}
