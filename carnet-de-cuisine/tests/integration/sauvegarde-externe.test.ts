import { execFileSync } from 'node:child_process'
import { existsSync, mkdtempSync, readFileSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { expect, test } from 'vitest'
import { admin, client, gratin, member, save, SECRET, service, URL_ } from './helpers'

const run = (script: string, dir: string) => execFileSync('node', [`scripts/${script}.mjs`, dir], { env: { ...process.env, SUPABASE_URL: URL_, SUPABASE_SECRET_KEY: SECRET }, encoding: 'utf8' })

test('copie externe : tout perdre, recréer le compte, tout retrouver', async () => {
  const A = await admin(), m = await member(A, 'contributor', 'Rose'), dir = mkdtempSync(join(tmpdir(), 'carnet-'))
  const id = crypto.randomUUID(), path = `recettes/${id}.png`, png = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==', 'base64')
  expect((await service.storage.from('photos').upload(path, png, { contentType: 'image/png' })).error).toBeNull()
  const r = gratin({ id, photos: [{ id: crypto.randomUUID(), path }] } as never); await save(A, r, null)
  const col = crypto.randomUUID()
  for (const [t, row] of [['favorites', { recipe_id: r.id }], ['recipe_user_data', { recipe_id: r.id, note: 'moins de sel' }], ['collections', { id: col, name: 'À moi', is_shared: false }], ['collection_recipes', { collection_id: col, recipe_id: r.id }]] as const) expect((await m.c.from(t).insert(row as never)).error, t).toBeNull()
  try {
    run('sauvegarde-externe', dir)
    expect(readFileSync(join(dir, 'photos', path)).equals(png)).toBe(true)

    // perte : compte, recette et photo
    await service.storage.from('photos').remove([path]); await service.from('recipes').delete().eq('id', r.id); await service.auth.admin.deleteUser(m.id)
    expect((await A.from('recipes').select('id').eq('id', r.id)).data).toEqual([])

    // reprise : invitation à la même adresse, JSON dans l'application, puis script
    const { data: link } = await A.functions.invoke('admin-users', { body: { action: 'invite', email: m.email, role: 'contributor', display_name: 'Rose' } })
    const again = client(), v = await again.auth.verifyOtp({ token_hash: link.token_hash, type: link.type }); expect(v.error).toBeNull(); expect(v.data.user!.id).not.toBe(m.id)
    const all = JSON.parse(readFileSync(join(dir, 'carnet-de-cuisine.json'), 'utf8'))
    expect((await A.rpc('restore_backup', { p_data: { ...all, recipes: all.recipes.filter((x: { id: string }) => x.id === r.id) } })).data.added).toBe(1)
    run('restauration-externe', dir)
    expect((await again.from('recipe_user_data').select('note').eq('recipe_id', r.id).single()).data).toEqual({ note: 'moins de sel' })
    expect((await again.from('favorites').select('recipe_id')).data).toEqual([{ recipe_id: r.id }])
    expect((await again.from('collection_recipes').select('recipe_id').eq('collection_id', col)).data).toEqual([{ recipe_id: r.id }])
    expect(Buffer.from(await (await again.storage.from('photos').download(path)).data!.arrayBuffer()).equals(png)).toBe(true)
    run('restauration-externe', dir) // relançable sans doublon ni erreur
  } finally { if (existsSync(dir)) rmSync(dir, { recursive: true }) }
}, 60_000)

test('la copie externe est refusée à tout compte, administrateur compris', async () => {
  const A = await admin(); expect((await A.rpc('export_backup')).error?.code).toBe('42501')
  expect((await client().rpc('export_backup')).error).not.toBeNull()
})
