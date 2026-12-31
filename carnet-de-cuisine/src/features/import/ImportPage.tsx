import { Camera, ClipboardPaste, FileText, Link as LinkIcon } from 'lucide-react'
import { useState } from 'react'
import { useNavigate } from 'react-router'
import { Button, Chip, Field, Notice, PageTitle } from '../../components/ui'
import { useRows } from '../../data/hooks'
import { extractText } from '../../lib/extract'
import { parseRecipeText, parseSchemaRecipe, type ImportResult } from '../../lib/importParser'
import { friendly, supabase } from '../../lib/supabase'

const MODES = [['texte', 'Coller un texte', ClipboardPaste], ['lien', 'Adresse web', LinkIcon], ['fichier', 'PDF ou Word', FileText], ['photo', 'Photo', Camera]] as const
type Mode = (typeof MODES)[number][0]

export default function ImportPage() {
  const nav = useNavigate()
  const categories = useRows('categories')
  const [mode, setMode] = useState<Mode>('texte'), [text, setText] = useState(''), [url, setUrl] = useState('')
  const [busy, setBusy] = useState(''), [error, setError] = useState('')
  // toujours le formulaire de vérification : rien n'est enregistré ici
  const review = ({ draft, missing, warnings }: ImportResult) => nav('/recettes/nouvelle', { state: { draft, missing, warnings } })
  const run = async (label: string, fn: () => Promise<void>) => { setBusy(label); setError(''); try { await fn() } catch (e) { setError(friendly(e)) } finally { setBusy('') } }

  const fromUrl = () => run('Lecture de la page…', async () => {
    const link = /^https?:\/\//i.test(url.trim()) ? url.trim() : 'https://' + url.trim()
    const { data, error } = await supabase.functions.invoke('import-url', { body: { url: link } })
    if (error) throw new Error((await error.context?.json?.().catch(() => null))?.error ?? 'Le service d’importation ne répond pas. Copiez-collez le texte de la recette à la place.')
    if (data.recipe) return review(parseSchemaRecipe(data.recipe, link, categories))
    setText(data.text.split('\n').map((l: string) => l.trim()).filter(Boolean).join('\n')); setMode('texte')
    setError('Cette page ne décrit pas sa recette de façon exploitable. Son texte est ci-dessous : gardez seulement la recette, puis analysez.')
  })
  const fromFile = (f: File | undefined) => f && run('Lecture du document…', async () => {
    const t = await extractText(f, (p) => setBusy(`Reconnaissance du texte… ${p} %`))
    if (t.trim().length < 20) throw new Error('Aucun texte lisible dans ce document. S’il s’agit d’une page scannée, importez-la comme photo.')
    setText(t); setMode('texte')
  })
  return (
    <div className="mx-auto max-w-2xl">
      <PageTitle back sub="Le contenu est analysé, puis vous vérifiez tout avant d’enregistrer.">Importer une recette</PageTitle>
      <div className="mb-6 flex flex-wrap gap-2">{MODES.map(([m, l, I]) => <Chip key={m} active={mode === m} onClick={() => { setMode(m); setError('') }}><span className="inline-flex items-center gap-2"><I size={16} />{l}</span></Chip>)}</div>
      {error && <div role="alert" className="mb-4"><Notice tone="warn">{error}</Notice></div>}
      {mode === 'texte' && <div className="space-y-4"><Field label="Texte de la recette" hint="Le nom en première ligne, puis les titres « Ingrédients » et « Préparation » donnent les meilleurs résultats."><textarea className="field" rows={16} value={text} onChange={(e) => setText(e.target.value)} /></Field><Button variant="primary" size="lg" className="w-full" disabled={text.trim().length < 3} onClick={() => review(parseRecipeText(text, categories))}>Analyser et vérifier</Button></div>}
      {mode === 'lien' && <form className="space-y-4" onSubmit={(e) => { e.preventDefault(); void fromUrl() }}><Field label="Adresse de la recette"><input className="field" type="text" inputMode="url" autoCapitalize="none" value={url} onChange={(e) => setUrl(e.target.value)} placeholder="https://" /></Field><Button type="submit" variant="primary" size="lg" className="w-full" busy={!!busy} disabled={!url.trim()}>{busy || 'Lire la page'}</Button></form>}
      {(mode === 'fichier' || mode === 'photo') && <div className="space-y-4">
        <label className="grid min-h-48 cursor-pointer place-content-center justify-items-center gap-3 rounded-[2rem] border-2 border-dashed border-line px-6 text-center hover:bg-sand">{mode === 'photo' ? <Camera size={34} /> : <FileText size={34} />}<span className="text-lg font-medium">{busy || (mode === 'photo' ? 'Prendre ou choisir une photo' : 'Choisir un fichier PDF ou .docx')}</span><input type="file" className="sr-only" disabled={!!busy} accept={mode === 'photo' ? 'image/*' : '.pdf,.docx,.txt,application/pdf'} onChange={(e) => { void fromFile(e.target.files?.[0]); e.target.value = '' }} /></label>
        <p className="text-sm text-muted">{mode === 'photo' ? 'Le texte imprimé, net et bien éclairé, se lit bien. L’écriture manuscrite, très mal. La lecture se fait sur votre appareil et prend jusqu’à une minute ; la première fois, elle télécharge quelques mégaoctets.' : 'Les anciens fichiers .doc doivent d’abord être enregistrés au format .docx.'}</p>
      </div>}
    </div>
  )
}
