import { PersistQueryClientProvider } from '@tanstack/react-query-persist-client'
import { QueryClientProvider } from '@tanstack/react-query'
import { Component, lazy, Suspense, useEffect, useMemo, type ReactNode } from 'react'
import { BrowserRouter, Navigate, Outlet, Route, Routes, useLocation } from 'react-router'
import { AppShell } from './components/AppShell'
import { ConfirmHost, Empty, Button, Loading } from './components/ui'
import { Toaster } from './components/toast'
import { UpdatePrompt } from './components/UpdatePrompt'
import { persisterFor, queryClient } from './data/queryClient'
import { useCatalogQuery, useMe, useRowsQuery } from './data/hooks'
import { useRealtime } from './data/realtime'
import { SessionProvider, useSession } from './data/session'
import { ForgotPage, LinkPage, LoginPage, NewPasswordPage } from './features/auth/AuthPages'
import { openCook, reconcile } from './features/cook/cookStore'
import { TimerEngine } from './features/cook/TimerEngine'
import HomePage from './features/home/HomePage'
import RecipePage from './features/recipes/RecipePage'
import RecipesPage from './features/recipes/RecipesPage'
import { configError, friendly } from './lib/supabase'

const CookPage = lazy(() => import('./features/cook/CookPage'))
const EditPage = lazy(() => import('./features/recipes/EditPage'))
const ImportPage = lazy(() => import('./features/import/ImportPage'))
const CollectionsPage = lazy(() => import('./features/collections/CollectionsPage'))
const CollectionPage = lazy(() => import('./features/collections/CollectionPage'))
const ShoppingPage = lazy(() => import('./features/shopping/ShoppingPage'))
const PlanningPage = lazy(() => import('./features/planning/PlanningPage'))
const PantryPage = lazy(() => import('./features/pantry/PantryPage'))
const TestedPage = lazy(() => import('./features/recipes/TestedPage'))
const SettingsPage = lazy(() => import('./features/settings/SettingsPage'))
const UsersPage = lazy(() => import('./features/settings/UsersPage'))

export default function App() {
  if (configError) return <SetupNeeded secret={configError === 'secrete'} />
  return (
    <ErrorBoundary>
      <BrowserRouter><SessionProvider><Gate /></SessionProvider><Toaster /><UpdatePrompt /></BrowserRouter>
    </ErrorBoundary>
  )
}

function Gate() {
  const { user, loading } = useSession()
  const { pathname } = useLocation()
  const persister = useMemo(() => user && persisterFor(user.id), [user])
  if (loading) return <Loading />
  if (pathname === '/lien') return <LinkPage />
  if (!user || !persister) return (
    <QueryClientProvider client={queryClient}><Routes>
      <Route path="/mot-de-passe-oublie" element={<ForgotPage />} />
      <Route path="*" element={<LoginPage />} />
    </Routes></QueryClientProvider>
  )
  return (
    <PersistQueryClientProvider client={queryClient} key={user.id} persistOptions={{
      persister, maxAge: 90 * 864e5, buster: 'v1',
      dehydrateOptions: { shouldDehydrateQuery: (q) => q.state.status === 'success' && q.meta?.persist !== false },
    }}>
      <Member />
    </PersistQueryClientProvider>
  )
}

/** Charge le strict nécessaire, puis ouvre l'application. */
function Member() {
  const { user, signOut } = useSession()
  const { profile, prefs } = useMe()
  const profiles = useRowsQuery('profiles')
  const catalog = useCatalogQuery()
  const cooking = useRowsQuery('cooking_sessions')
  useRealtime(user?.id)
  useEffect(() => { openCook(user!.id) }, [user])
  // seules des données fraîches peuvent indiquer qu'une préparation a été terminée ailleurs
  useEffect(() => { if (cooking.data && cooking.isFetchedAfterMount) reconcile(cooking.data) }, [cooking.data, cooking.isFetchedAfterMount])
  useEffect(() => {
    const mq = matchMedia('(prefers-color-scheme: dark)')
    const apply = () => {
      const dark = prefs.theme === 'dark' || ((prefs.theme ?? 'light') === 'auto' && mq.matches)
      document.documentElement.classList.toggle('dark', dark)
      document.querySelector('meta[name=theme-color]')?.setAttribute('content', dark ? '#1b1e1c' : '#faf7f0')
    }
    apply(); mq.addEventListener('change', apply)
    return () => mq.removeEventListener('change', apply)
  }, [prefs.theme])

  const error = (!profiles.data && profiles.error) || (!catalog.data && catalog.error)
  if (error) return <Empty title="Impossible d’ouvrir le carnet"><p>{friendly(error)}</p><Button variant="primary" onClick={() => { void profiles.refetch(); void catalog.refetch() }}>Réessayer</Button></Empty>
  if (!profiles.data || !catalog.data) return <Loading text="Ouverture du carnet…" />
  if (!profile) return <Empty title="Accès désactivé"><p>Votre compte n’a plus accès à ce carnet. Contactez l’administrateur.</p><Button onClick={signOut}>Se déconnecter</Button></Empty>
  return (
    <>
      <Suspense fallback={<Loading />}>
        <Routes>
          <Route path="/cuisine/:id" element={<CookPage />} />
          <Route element={<AppShell />}>
            <Route index element={<HomePage />} />
            <Route path="/recettes" element={<RecipesPage />} />
            <Route path="/categorie/:categoryId" element={<RecipesPage />} />
            <Route path="/favoris" element={<RecipesPage favoritesOnly />} />
            <Route path="/recettes/:id" element={<RecipePage />} />
            <Route element={<Only editors />}>
              <Route path="/recettes/nouvelle" element={<EditPage />} />
              <Route path="/recettes/:id/modifier" element={<EditPage />} />
              <Route path="/importer" element={<ImportPage />} />
            </Route>
            <Route path="/collections" element={<CollectionsPage />} />
            <Route path="/collections/:id" element={<CollectionPage />} />
            <Route path="/courses" element={<ShoppingPage />} />
            <Route path="/planning" element={<PlanningPage />} />
            <Route path="/anti-gaspillage" element={<PantryPage />} />
            <Route path="/testees" element={<TestedPage />} />
            <Route path="/parametres/:tab?" element={<SettingsPage />} />
            <Route path="/nouveau-mot-de-passe" element={<NewPasswordPage />} />
            <Route element={<Only />}><Route path="/utilisateurs" element={<UsersPage />} /></Route>
            <Route path="*" element={<Empty title="Page introuvable"><p>Cette page n’existe pas ou plus.</p></Empty>} />
          </Route>
        </Routes>
      </Suspense>
      <TimerEngine /><ConfirmHost />
    </>
  )
}
/** Confort d'affichage seulement : la vraie barrière est dans la base (RLS). */
function Only({ editors }: { editors?: boolean }) {
  const me = useMe()
  return (editors ? me.canEdit : me.isAdmin) ? <Outlet /> : <Navigate to="/" replace />
}

class ErrorBoundary extends Component<{ children: ReactNode }, { failed: boolean }> {
  state = { failed: false }
  static getDerivedStateFromError() { return { failed: true } }
  componentDidCatch(e: unknown) { console.error(e) }
  render() {
    return this.state.failed
      ? <Empty title="Un problème est survenu"><p>Vos recettes sont en sécurité. Rechargez la page pour continuer.</p><Button variant="primary" onClick={() => location.assign('/')}>Recharger</Button></Empty>
      : this.props.children
  }
}
function SetupNeeded({ secret }: { secret: boolean }) {
  return <Empty title={secret ? 'Clé secrète détectée' : 'Configuration à terminer'}>{secret
    ? <p>La clé fournie est une clé <b>secrète</b>. L’application refuse de démarrer. Révoquez-la dans Supabase, puis utilisez la clé publique « sb_publishable_… ».</p>
    : <p>Renseignez <code>VITE_SUPABASE_URL</code> et <code>VITE_SUPABASE_PUBLISHABLE_KEY</code>, puis relancez la construction. La marche à suivre est dans <code>docs/INSTALLATION.md</code>.</p>}</Empty>
}
