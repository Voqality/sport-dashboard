import { NavLink, Navigate, useParams } from 'react-router'
import { cx, PageTitle } from '../../components/ui'
import { useMe } from '../../data/hooks'
import { BackupsTab } from './BackupsTab'
import { CategoriesTab } from './CategoriesTab'
import { PricesTab } from './PricesTab'
import { ProfileTab } from './ProfileTab'
import { TrashTab } from './TrashTab'

export default function SettingsPage() {
  const { tab = 'profil' } = useParams(), me = useMe()
  const tabs = [['profil', 'Mon compte'], ['prix', 'Prix'], ['donnees', 'Sauvegardes'], ...(me.isAdmin ? [['categories', 'Catégories'], ['corbeille', 'Corbeille']] : [])]
  if (!tabs.some(([t]) => t === tab)) return <Navigate to="/parametres" replace />
  return (
    <div className="mx-auto max-w-3xl"><PageTitle>Paramètres</PageTitle>
      <nav aria-label="Rubriques des paramètres" className="no-scrollbar -mx-4 mb-8 flex gap-2 overflow-x-auto px-4">{tabs.map(([t, l]) => <NavLink key={t} to={`/parametres/${t}`} className={cx('inline-flex min-h-11 shrink-0 items-center rounded-full border px-4 font-medium', t === tab ? 'border-accent bg-accent text-on-accent' : 'border-line bg-card')}>{l}</NavLink>)}</nav>
      {tab === 'profil' ? <ProfileTab /> : tab === 'prix' ? <PricesTab /> : tab === 'donnees' ? <BackupsTab /> : tab === 'categories' ? <CategoriesTab /> : <TrashTab />}
    </div>
  )
}
