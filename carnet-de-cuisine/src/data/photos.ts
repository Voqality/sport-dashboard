/** Photos : réduction sur l'appareil, envoi, et liens signés réutilisés pour ménager le quota. */
import { useQuery } from '@tanstack/react-query'
import { supabase } from '../lib/supabase'
import { uid } from '../lib/recipe'
import type { Photo } from '../types'

const WEEK = 7 * 24 * 3600
type Signed = Record<string, { url: string; exp: number }>
let cache: Signed = {}
try { cache = JSON.parse(localStorage.getItem('carnet-photos') ?? '{}') } catch { /* cache illisible : on repart à vide */ }

let queue = new Set<string>(), batch: Promise<void> | null = null
/** Les demandes d'un même écran partent en un seul appel. */
async function sign(path: string): Promise<string | null> {
  const hit = cache[path]
  if (hit && hit.exp > Date.now()) return hit.url
  queue.add(path)
  batch ??= new Promise<void>((r) => setTimeout(r, 20)).then(async () => {
    const paths = [...queue]; queue = new Set(); batch = null
    const { data, error } = await supabase.storage.from('photos').createSignedUrls(paths, WEEK)
    if (error) throw error
    const exp = Date.now() + (WEEK - 86400) * 1000
    for (const d of data) if (d.path && d.signedUrl) cache[d.path] = { url: d.signedUrl, exp }
    for (const k in cache) if (cache[k].exp < Date.now()) delete cache[k]
    try { localStorage.setItem('carnet-photos', JSON.stringify(cache)) } catch { /* plein : sans gravité */ }
  })
  try { await batch } catch (e) { if (hit) return hit.url; throw e } // hors ligne : l'image peut être en cache
  return cache[path]?.url ?? null
}
export function usePhotoUrl(path: string | null | undefined) {
  return useQuery({ queryKey: ['photo', path], queryFn: () => sign(path!), enabled: !!path, staleTime: 5 * 864e5, meta: { persist: false } }).data ?? null
}

async function shrink(bitmap: ImageBitmap | HTMLImageElement, max: number, quality: number): Promise<Blob> {
  const k = Math.min(1, max / Math.max(bitmap.width, bitmap.height))
  const c = document.createElement('canvas')
  c.width = Math.max(1, Math.round(bitmap.width * k)); c.height = Math.max(1, Math.round(bitmap.height * k))
  const g = c.getContext('2d')!
  g.fillStyle = '#fff'; g.fillRect(0, 0, c.width, c.height)
  g.imageSmoothingQuality = 'high'; g.drawImage(bitmap, 0, 0, c.width, c.height)
  return new Promise((ok, ko) => c.toBlob((b) => (b ? ok(b) : ko(new Error('Image illisible.'))), 'image/jpeg', quality))
}
async function decode(file: Blob): Promise<ImageBitmap | HTMLImageElement> {
  try { return await createImageBitmap(file, { imageOrientation: 'from-image' }) } catch { /* certains HEIC : seul <img> sait les lire */ }
  const img = new Image()
  img.src = URL.createObjectURL(file)
  try { await img.decode(); return img } catch { throw new Error('Ce format d’image n’est pas lisible par votre navigateur. Essayez avec une photo JPEG ou PNG.') }
}
async function put(path: string, blob: Blob) {
  const { error } = await supabase.storage.from('photos').upload(path, blob, { contentType: 'image/jpeg', cacheControl: '31536000' })
  if (error) throw error
}
/** ~300 Ko + ~30 Ko par photo ; le passage par le canevas retire aussi la position GPS. */
export async function uploadPhoto(file: Blob): Promise<Photo> {
  const img = await decode(file), id = uid()
  const [full, thumb] = await Promise.all([shrink(img, 1600, 0.8), shrink(img, 480, 0.72)])
  const path = `recipes/${id}.jpg`, thumb_path = `recipes/${id}-mini.jpg`
  await Promise.all([put(path, full), put(thumb_path, thumb)])
  return { id, path, thumb_path }
}
export async function uploadAvatar(file: Blob, userId: string): Promise<string> {
  const path = `avatars/${userId}/${uid()}.jpg`
  await put(path, await shrink(await decode(file), 256, 0.8))
  return path
}
