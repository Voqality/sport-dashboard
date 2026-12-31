import { useState, type FormEvent, type ReactNode } from 'react'
import { Link, useNavigate, useSearchParams } from 'react-router'
import { Logo } from '../../components/AppShell'
import { Button, Field, Notice, PageTitle } from '../../components/ui'
import { toast } from '../../components/toast'
import { friendly, supabase } from '../../lib/supabase'

function Frame({ title, children }: { title: string; children: ReactNode }) {
  return (
    <main className="flex min-h-dvh items-center justify-center px-5 py-10"><div className="w-full max-w-sm">
      <div className="mb-10 flex items-center gap-4"><Logo /><p className="font-display text-2xl leading-tight">Mon Carnet<br />de Cuisine</p></div>
      <h1 className="mb-6 text-3xl">{title}</h1>{children}
    </div></main>
  )
}
function useSubmit(fn: () => Promise<void>) {
  const [busy, setBusy] = useState(false), [error, setError] = useState('')
  const submit = async (e?: FormEvent) => { e?.preventDefault(); setBusy(true); setError(''); try { await fn() } catch (x) { setError(friendly(x)) } finally { setBusy(false) } }
  return { busy, submit, alert: error && <div role="alert"><Notice tone="warn">{error}</Notice></div> }
}

export function LoginPage() {
  const [email, setEmail] = useState(''), [password, setPassword] = useState('')
  const { busy, submit, alert } = useSubmit(async () => { const { error } = await supabase.auth.signInWithPassword({ email: email.trim(), password }); if (error) throw error })
  return (
    <Frame title="Connexion"><form onSubmit={submit} className="space-y-4">
      <Field label="Adresse e-mail"><input className="field" type="email" autoComplete="username" required value={email} onChange={(e) => setEmail(e.target.value)} /></Field>
      <Field label="Mot de passe"><input className="field" type="password" autoComplete="current-password" required value={password} onChange={(e) => setPassword(e.target.value)} /></Field>
      {alert}<Button type="submit" variant="primary" size="lg" className="w-full" busy={busy}>Se connecter</Button>
      <p className="text-center"><Link to="/mot-de-passe-oublie" className="inline-block py-2 underline underline-offset-4">Mot de passe oublié</Link></p>
      <p className="text-center text-sm text-muted">L’accès se fait sur invitation de l’administrateur.</p>
    </form></Frame>
  )
}
export function ForgotPage() {
  const [email, setEmail] = useState(''), [sent, setSent] = useState(false)
  const { busy, submit, alert } = useSubmit(async () => { const { error } = await supabase.auth.resetPasswordForEmail(email.trim(), { redirectTo: `${location.origin}/lien` }); if (error) throw error; setSent(true) })
  return (
    <Frame title="Mot de passe oublié">{sent
      ? <div className="space-y-4"><Notice>Si un compte existe pour cette adresse, un e-mail vient d’être demandé. Pensez à regarder dans les indésirables.</Notice><p>Rien reçu ? L’administrateur peut vous donner un lien immédiatement, depuis « Gestion des utilisateurs ».</p></div>
      : <form onSubmit={submit} className="space-y-4"><Field label="Adresse e-mail"><input className="field" type="email" autoComplete="username" required value={email} onChange={(e) => setEmail(e.target.value)} /></Field>{alert}<Button type="submit" variant="primary" size="lg" className="w-full" busy={busy}>Recevoir un lien</Button><p className="text-sm text-muted">Plus rapide : demandez un lien à l’administrateur du carnet.</p></form>}
      <p className="mt-6"><Link to="/" className="underline underline-offset-4">Retour à la connexion</Link></p>
    </Frame>
  )
}

/**
 * Arrivée par un lien d'invitation ou de réinitialisation.
 * Le jeton n'est consommé qu'au clic : les aperçus automatiques de WhatsApp ou des
 * messageries ouvrent la page et rendraient sinon le lien inutilisable.
 */
export function LinkPage() {
  const [q] = useSearchParams()
  const [ready, setReady] = useState(false)
  const nav = useNavigate()
  const type = q.get('type') === 'invite' ? 'invite' : 'recovery'
  const token = q.get('token')
  // Lien venant de l'e-mail standard de Supabase : la session est dans l'adresse (#access_token=…)
  const hash = new URLSearchParams(location.hash.slice(1))
  const { busy, submit, alert } = useSubmit(async () => {
    if (token) { const { error } = await supabase.auth.verifyOtp({ token_hash: token, type }); if (error) throw error }
    else {
      const access_token = hash.get('access_token'), refresh_token = hash.get('refresh_token')
      if (!access_token || !refresh_token) throw new Error('Ce lien est incomplet ou n’est plus valable. Demandez-en un nouveau à l’administrateur.')
      const { error } = await supabase.auth.setSession({ access_token, refresh_token }); if (error) throw error
    }
    history.replaceState(null, '', '/lien'); setReady(true)
  })
  if (ready) return <Frame title={type === 'invite' ? 'Choisissez votre mot de passe' : 'Nouveau mot de passe'}><PasswordForm onDone={() => nav('/', { replace: true })} /></Frame>
  return (
    <Frame title={type === 'invite' ? 'Bienvenue dans le carnet' : 'Réinitialiser le mot de passe'}>
      <p className="mb-6 text-lg text-muted">{type === 'invite' ? 'Vous êtes invité à partager ce livre de recettes. Il ne reste qu’à choisir votre mot de passe.' : 'Continuez pour choisir un nouveau mot de passe.'}</p>
      <div className="space-y-4">{alert}<Button variant="primary" size="lg" className="w-full" busy={busy} onClick={() => void submit()}>Continuer</Button></div>
    </Frame>
  )
}
function PasswordForm({ onDone }: { onDone: () => void }) {
  const [a, setA] = useState(''), [b, setB] = useState('')
  const { busy, submit, alert } = useSubmit(async () => {
    if (a.length < 10) throw new Error('Choisissez au moins 10 caractères.')
    if (a !== b) throw new Error('Les deux mots de passe sont différents.')
    const { error } = await supabase.auth.updateUser({ password: a }); if (error) throw error
    toast('Mot de passe enregistré'); onDone()
  })
  return (
    <form onSubmit={submit} className="space-y-4">
      <Field label="Mot de passe" hint="10 caractères minimum. Trois mots au hasard font un bon mot de passe."><input className="field" type="password" autoComplete="new-password" required value={a} onChange={(e) => setA(e.target.value)} /></Field>
      <Field label="Le même, une seconde fois"><input className="field" type="password" autoComplete="new-password" required value={b} onChange={(e) => setB(e.target.value)} /></Field>
      {alert}<Button type="submit" variant="primary" size="lg" className="w-full" busy={busy}>Enregistrer</Button>
    </form>
  )
}
export function NewPasswordPage() {
  const nav = useNavigate()
  return <div className="max-w-sm"><PageTitle back>Changer de mot de passe</PageTitle><PasswordForm onDone={() => nav('/parametres')} /></div>
}
