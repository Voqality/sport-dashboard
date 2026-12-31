import { useQuery } from '@tanstack/react-query'
import { Copy, Link as LinkIcon, Share2, Trash2, UserPlus } from 'lucide-react'
import { useState } from 'react'
import { attempt, Avatar, Button, confirmAsk, Field, Loading, Notice, PageTitle, Sheet, Switch } from '../../components/ui'
import { useMe } from '../../data/hooks'
import { formatDate, ROLE } from '../../lib/format'
import { friendly, supabase } from '../../lib/supabase'
import type { Role } from '../../types'

interface Member { id: string; email: string; display_name: string; role: Role; active: boolean; confirmed: boolean; last_sign_in_at: string | null }
const RIGHTS: Record<Role, string> = { admin: 'Gère tout : membres, catégories, suppressions, sauvegardes.', contributor: 'Ajoute et modifie les recettes, courses et planning.', reader: 'Consulte, cherche et cuisine, sans rien modifier.' }

async function call(body: object) {
  const { data, error } = await supabase.functions.invoke('admin-users', { body })
  if (error) throw new Error((await error.context?.json?.().catch(() => null))?.error ?? 'Le service de gestion des comptes ne répond pas. Vérifiez que la fonction « admin-users » est déployée.')
  return data
}
export default function UsersPage() {
  const me = useMe()
  const q = useQuery({ queryKey: ['members'], queryFn: async () => { const { data, error } = await supabase.rpc('list_members'); if (error) throw error; return data as Member[] } })
  const [invite, setInvite] = useState<{ email: string; display_name: string; role: Role } | null>(null), [busy, setBusy] = useState(false)
  const [link, setLink] = useState<{ url: string; name: string; type: string } | null>(null)
  const makeLink = async (body: object, name: string) => {
    setBusy(true)
    const ok = await attempt(async () => { const d = await call(body); setLink({ url: `${location.origin}/lien?type=${d.type}&token=${encodeURIComponent(d.token_hash)}`, name, type: d.type }) })
    setBusy(false); void q.refetch(); return ok
  }
  const change = (m: Member, p: Partial<Member>) => attempt(async () => { const { error } = await supabase.rpc('set_member', { p_user: m.id, p_role: p.role ?? m.role, p_active: p.active ?? m.active }); if (error) throw error; await q.refetch() }, 'Droits modifiés')
  const message = link && (link.type === 'invite' ? `Voici ton accès à notre carnet de cuisine (valable 24 h) : ${link.url}` : `Voici le lien pour choisir un nouveau mot de passe (valable 24 h) : ${link.url}`)
  return (
    <div className="mx-auto max-w-3xl">
      <PageTitle actions={<Button variant="primary" onClick={() => setInvite({ email: '', display_name: '', role: 'contributor' })}><UserPlus size={18} />Inviter</Button>}>Gestion des utilisateurs</PageTitle>
      {q.isPending ? <Loading /> : q.error ? <Notice tone="warn">{friendly(q.error)}</Notice> : <ul className="space-y-3">{q.data.map((m) => (
        <li key={m.id} className="rounded-3xl bg-card p-5"><div className="flex items-center gap-4"><Avatar id={m.id} size={48} /><div className="min-w-0 grow"><h2 className="text-xl">{m.display_name}{m.id === me.id && <span className="font-sans text-sm text-muted"> (vous)</span>}</h2><p className="truncate text-muted">{m.email}</p><p className="text-sm text-muted">{!m.active ? 'Accès désactivé' : m.last_sign_in_at ? `Dernière connexion le ${formatDate(m.last_sign_in_at)}` : 'Invitation envoyée, pas encore venu'}</p></div></div>
          <div className="mt-4 grid items-center gap-x-6 gap-y-2 sm:grid-cols-2"><Field label="Rôle" hint={RIGHTS[m.role]}><select className="field" value={m.role} onChange={(e) => change(m, { role: e.target.value as Role })}>{(Object.keys(ROLE) as Role[]).map((r) => <option key={r} value={r}>{ROLE[r]}</option>)}</select></Field>
            {m.id !== me.id && <Switch label="Accès actif" checked={m.active} onChange={(v) => change(m, { active: v })} />}</div>
          {m.id !== me.id && <div className="mt-4 flex flex-wrap gap-2"><Button size="sm" busy={busy} onClick={() => makeLink({ action: 'link', user_id: m.id }, m.display_name)}><LinkIcon size={16} />{m.confirmed ? 'Réinitialiser le mot de passe' : 'Nouveau lien d’invitation'}</Button><Button size="sm" onClick={async () => { if (await confirmAsk({ title: `Supprimer ${m.display_name} ?`, text: 'Son compte, ses favoris, ses notes et ses listes personnelles seront effacés définitivement. Ses recettes et ses listes partagées restent dans le carnet. Pour une absence, désactivez plutôt l’accès.', confirm: 'Supprimer le compte', danger: true })) { await attempt(() => call({ action: 'delete', user_id: m.id }), 'Compte supprimé'); void q.refetch() } }}><Trash2 size={16} />Supprimer</Button></div>}
        </li>))}</ul>}
      <Sheet open={!!invite} onClose={() => setInvite(null)} title="Inviter quelqu’un" footer={<Button variant="primary" busy={busy} disabled={!/^\S+@\S+\.\S+$/.test(invite?.email.trim() ?? '')} onClick={async () => { if (await makeLink({ action: 'invite', ...invite }, invite!.display_name || invite!.email)) setInvite(null) }}>Créer le lien d’invitation</Button>}>{invite && <div className="space-y-4">
        <Field label="Prénom"><input className="field" maxLength={60} value={invite.display_name} onChange={(e) => setInvite({ ...invite, display_name: e.target.value })} /></Field><Field label="Adresse e-mail"><input className="field" type="email" autoCapitalize="none" value={invite.email} onChange={(e) => setInvite({ ...invite, email: e.target.value })} /></Field>
        <Field label="Rôle" hint={RIGHTS[invite.role]}><select className="field" value={invite.role} onChange={(e) => setInvite({ ...invite, role: e.target.value as Role })}>{(Object.keys(ROLE) as Role[]).map((r) => <option key={r} value={r}>{ROLE[r]}</option>)}</select></Field></div>}</Sheet>
      <Sheet open={!!link} onClose={() => setLink(null)} title={`Lien pour ${link?.name}`}>{link && <div className="space-y-4"><p>Envoyez ce lien par message. Il fonctionne une seule fois et expire après 24 h (selon le réglage Supabase).</p><textarea readOnly aria-label="Lien" className="field text-sm break-all" rows={4} value={link.url} onFocus={(e) => e.target.select()} /><div className="flex gap-2"><Button variant="primary" className="grow" onClick={() => attempt(() => navigator.clipboard.writeText(message!), 'Message copié')}><Copy size={18} />Copier</Button>{'share' in navigator && <Button className="grow" onClick={() => navigator.share({ text: message! }).catch(() => {})}><Share2 size={18} />Partager</Button>}</div><Notice tone="warn">Ce lien donne accès au compte : ne l’envoyez qu’à la personne concernée.</Notice></div>}</Sheet>
    </div>
  )
}
