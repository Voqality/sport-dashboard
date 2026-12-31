import { useQuery } from '@tanstack/react-query'
import { Download, FileJson, FileSpreadsheet, FileText, Images, Upload } from 'lucide-react'
import { useState } from 'react'
import { attempt, btn, Button, confirmAsk, cx, Notice, Sheet, Switch } from '../../components/ui'
import { toast } from '../../components/toast'
import { useCategoryTree, useMe, useRecipes } from '../../data/hooks'
import { queryClient } from '../../data/queryClient'
import { download, downloadBackup, exportJson, exportPersonal, exportPhotos, toCsv } from '../../lib/backup'
import { formatDateTime, isoDay, plural } from '../../lib/format'
import { supabase } from '../../lib/supabase'

interface Row { id: string; kind: string; created_at: string; recipe_count: number }
const KIND: Record<string, string> = { auto: 'Automatique', manuelle: 'Manuelle', avant_restauration: 'Avant restauration' }

export function BackupsTab() {
  const { isAdmin } = useMe(), recipes = useRecipes(), { byId } = useCategoryTree()
  const [busy, setBusy] = useState(''), [file, setFile] = useState<{ name: string; data: { recipes: unknown[]; created_at?: string } } | null>(null), [overwrite, setOverwrite] = useState(false)
  const list = useQuery({ queryKey: ['backups'], enabled: isAdmin, queryFn: async () => { const { data, error } = await supabase.from('backups').select('id,kind,created_at,recipe_count').order('created_at', { ascending: false }); if (error) throw error; return data as Row[] } })
  const run = async (label: string, fn: () => Promise<unknown>, done?: string) => { setBusy(label); await attempt(fn, done); setBusy(''); void list.refetch() }
  const read = (f: File | undefined) => f && attempt(async () => {
    let data; try { data = JSON.parse(await f.text()) } catch { throw new Error('Ce fichier n’est pas une sauvegarde lisible.') }
    if (data.format !== 'mon-carnet-de-cuisine' || !Array.isArray(data.recipes)) throw new Error('Ce fichier n’est pas une sauvegarde de Mon Carnet de Cuisine.')
    setOverwrite(false); setFile({ name: f.name, data })
  })
  const open = (b: Row) => attempt(async () => { const { data, error } = await supabase.from('backups').select('data').eq('id', b.id).single(); if (error) throw error; setOverwrite(false); setFile({ name: `Sauvegarde du ${formatDateTime(b.created_at)}`, data: data.data }) })
  const restore = async () => {
    if (overwrite && !(await confirmAsk({ title: 'Remettre les recettes dans cet état ?', text: 'Les recettes modifiées depuis reviendront à leur ancienne version. La version actuelle reste dans l’historique de chacune.', confirm: 'Restaurer' }))) return
    await run('restauration', async () => {
      const { data, error } = await supabase.rpc('restore_backup', { p_data: file!.data, p_overwrite: overwrite }); if (error) throw error
      setFile(null); await queryClient.invalidateQueries(); toast(`Restauration terminée : ${plural(data.added, 'recette ajoutée', 'recettes ajoutées')}, ${plural(data.updated, 'remise à jour', 'remises à jour')}, ${plural(data.unchanged, 'inchangée')}`)
    })
  }
  const Export = ({ icon: I, title, text, go, id }: { icon: typeof FileText; title: string; text: string; go: () => Promise<unknown>; id: string }) => <li><button type="button" disabled={!!busy} onClick={() => run(id, go)} className="flex w-full items-center gap-4 rounded-3xl bg-card p-4 text-left hover:bg-sand disabled:opacity-60"><I className="shrink-0 text-accent" /><span className="grow"><b className="block">{title}</b><span className="text-sm text-muted">{busy.startsWith(id) ? busy.slice(id.length) || 'Préparation…' : text}</span></span><Download size={18} className="shrink-0" /></button></li>
  return (
    <div className="space-y-10">
      <section><h2 className="mb-3 text-2xl">Exporter</h2><ul className="space-y-2">
        {isAdmin && <Export id="json" icon={FileJson} title="Sauvegarde complète (JSON)" text="Tout le contenu partagé, réimportable ici" go={exportJson} />}
        <Export id="pdf" icon={FileText} title="Livre de recettes (PDF)" text="À imprimer ou à offrir" go={async () => { const { recipesToPdf } = await import('../../lib/pdf'); recipesToPdf([...recipes].sort((a, b) => a.title.localeCompare(b.title, 'fr')), 'mon-carnet-de-cuisine', undefined, 'Mon Carnet de Cuisine') }} />
        <Export id="csv" icon={FileSpreadsheet} title="Tableau (CSV)" text="Pour Excel ou LibreOffice" go={async () => download(toCsv(recipes, (i) => byId.get(i ?? '')?.name ?? ''), `recettes-${isoDay(new Date())}.csv`, 'text/csv;charset=utf-8')} />
        <Export id="photos" icon={Images} title="Photos (ZIP)" text="Classées par recette" go={async () => { const ko = await exportPhotos(recipes, (d, t) => setBusy(`photos${d} sur ${t}`)); if (ko) toast(`${plural(ko, 'photo')} n’ont pas pu être téléchargées`, 'error') }} />
        <Export id="perso" icon={FileJson} title="Mes données personnelles" text="Favoris, notes et réalisations" go={exportPersonal} />
      </ul></section>
      {isAdmin && <section><h2 className="mb-2 text-2xl">Sauvegardes en ligne</h2><p className="mb-4 text-muted">Une copie est faite chaque nuit s’il y a eu des changements ; les 14 dernières sont gardées. Elles sont dans la même base que vos recettes : téléchargez aussi une copie de temps en temps.</p>
        <div className="mb-4 flex flex-wrap gap-2"><Button variant="primary" busy={busy === 'creer'} onClick={() => run('creer', async () => { const { error } = await supabase.rpc('create_backup'); if (error) throw error }, 'Sauvegarde créée')}>Sauvegarder maintenant</Button><label className={cx(btn(), 'cursor-pointer')}><Upload size={18} />Importer un fichier JSON<input type="file" accept=".json,application/json" className="sr-only" onChange={(e) => { void read(e.target.files?.[0]); e.target.value = '' }} /></label></div>
        <ul className="divide-y divide-line">{list.data?.map((b) => <li key={b.id} className="flex flex-wrap items-center gap-2 py-3"><span className="min-w-52 grow"><b className="font-medium">{formatDateTime(b.created_at)}</b><span className="block text-sm text-muted">{KIND[b.kind]}, {plural(b.recipe_count, 'recette')}</span></span><Button size="sm" onClick={() => attempt(() => downloadBackup(b.id))}>Télécharger</Button><Button size="sm" onClick={() => open(b)}>Restaurer</Button></li>)}</ul></section>}
      <Sheet open={!!file} onClose={() => setFile(null)} title="Restaurer" footer={<><Button onClick={() => setFile(null)}>Annuler</Button><Button variant="primary" busy={busy === 'restauration'} onClick={restore}>Restaurer</Button></>}>{file && <div className="space-y-4"><p><b>{file.name}</b><br />{plural(file.data.recipes.length, 'recette')}{file.data.created_at && `, sauvegarde du ${formatDateTime(file.data.created_at)}`}</p><Switch label="Remplacer aussi les recettes existantes" hint="Sinon, seules les recettes absentes sont ajoutées." checked={overwrite} onChange={setOverwrite} /><Notice>Rien n’est supprimé, et l’état actuel est sauvegardé juste avant.</Notice></div>}</Sheet>
    </div>
  )
}
