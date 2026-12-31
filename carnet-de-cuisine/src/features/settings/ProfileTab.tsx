import { useState } from 'react'
import { Link } from 'react-router'
import { attempt, Avatar, btn, Button, Chip, Field } from '../../components/ui'
import { setPrefs, updateRow, useMe, useRows } from '../../data/hooks'
import { uploadAvatar } from '../../data/photos'
import { resyncAll, useLive } from '../../data/realtime'
import { useSession } from '../../data/session'
import { ROLE } from '../../lib/format'

export function ProfileTab() {
  const me = useMe(), { user } = useSession(), s = useRows('app_settings')[0], { live, online } = useLive()
  const [name, setName] = useState(me.profile!.display_name), [busy, setBusy] = useState(false)
  const [house, setHouse] = useState(s?.household_name ?? ''), [servings, setServings] = useState(String(s?.default_servings ?? 4))
  return (
    <div className="space-y-10">
      <section className="space-y-5"><div className="flex items-center gap-5"><Avatar id={me.id} size={80} /><div><label className={btn('outline', 'sm') + ' cursor-pointer'}>{busy ? 'Envoi…' : 'Changer la photo'}<input type="file" accept="image/*" className="sr-only" disabled={busy} onChange={async (e) => { const f = e.target.files?.[0]; if (!f) return; setBusy(true); await attempt(async () => updateRow('profiles', { id: me.id }, { avatar_path: await uploadAvatar(f, me.id) }), 'Photo enregistrée'); setBusy(false) }} /></label><p className="mt-2 text-sm text-muted">{user?.email}<br />{ROLE[me.role!]}</p></div></div>
        <form className="flex items-end gap-2" onSubmit={(e) => { e.preventDefault(); void attempt(() => updateRow('profiles', { id: me.id }, { display_name: name.trim() }), 'Nom enregistré') }}><Field label="Nom affiché" className="grow"><input className="field" required maxLength={60} value={name} onChange={(e) => setName(e.target.value)} /></Field><Button type="submit" disabled={!name.trim() || name === me.profile!.display_name}>Enregistrer</Button></form>
        <Link to="/nouveau-mot-de-passe" className={btn()}>Changer de mot de passe</Link></section>
      <section><h2 className="mb-3 text-2xl">Affichage</h2><div className="flex flex-wrap gap-2">{([['light', 'Clair'], ['dark', 'Sombre'], ['auto', 'Comme l’appareil']] as const).map(([v, l]) => <Chip key={v} active={(me.prefs.theme ?? 'light') === v} onClick={() => attempt(() => setPrefs(me, { theme: v }))}>{l}</Chip>)}</div><p className="mt-2 text-sm text-muted">Le Mode Cuisine a ses propres réglages, dans ses options.</p></section>
      {me.isAdmin && <section><h2 className="mb-3 text-2xl">Le carnet</h2><form className="grid items-end gap-3 sm:grid-cols-[1fr_12rem_auto]" onSubmit={(e) => { e.preventDefault(); void attempt(() => updateRow('app_settings', { id: true }, { household_name: house.trim(), default_servings: Math.min(100, Math.max(1, Number(servings) || 4)) }), 'Réglages enregistrés') }}><Field label="Nom du foyer"><input className="field" maxLength={60} value={house} onChange={(e) => setHouse(e.target.value)} /></Field><Field label="Personnes par défaut"><input className="field" type="number" min={1} max={100} value={servings} onChange={(e) => setServings(e.target.value)} /></Field><Button type="submit">Enregistrer</Button></form></section>}
      <section><h2 className="mb-3 text-2xl">Synchronisation</h2><p className="mb-3">{!online ? 'Hors connexion. Les changements partiront au retour du réseau.' : live ? 'En direct : les ajouts des autres arrivent immédiatement.' : 'Connexion en direct en cours. En attendant, actualisation chaque minute.'}</p><Button onClick={resyncAll}>Actualiser maintenant</Button></section>
    </div>
  )
}
