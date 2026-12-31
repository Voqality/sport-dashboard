import { beforeAll, describe, expect, it } from 'vitest'
import type { SupabaseClient } from '@supabase/supabase-js'
import { admin, client, gratin, login, member, save, service, KEY, PASSWORD, URL_ } from './helpers'

let A: SupabaseClient, B: Awaited<ReturnType<typeof member>>, R: Awaited<ReturnType<typeof member>>
beforeAll(async () => {
  A = await admin()
  ;[B, R] = [await member(A, 'contributor', 'Bruno'), await member(A, 'reader', 'Rose')]
}, 30_000)
const wait = async (f: () => boolean, ms = 8000) => { const t = Date.now(); while (!f()) { if (Date.now() - t > ms) return false; await new Promise((r) => setTimeout(r, 50)) } return true }

describe('comptes', () => {
  it('refuse une inscription sans invitation, même si les inscriptions sont ouvertes', async () => {
    const { data, error } = await client().auth.signUp({ email: `intrus-${Date.now()}@test.local`, password: PASSWORD })
    expect(error).toBeTruthy(); expect(data.user).toBeNull()
  })
  it('attribue le rôle prévu par l’invitation', async () => {
    const { data } = await A.rpc('list_members')
    expect(data.find((m: { id: string }) => m.id === B.id)).toMatchObject({ role: 'contributor', email: B.email, display_name: 'Bruno' })
  })
  it('un non-administrateur ne peut ni inviter ni lister les e-mails', async () => {
    const { error } = await B.c.functions.invoke('admin-users', { body: { action: 'invite', email: 'x@test.local', role: 'admin' } })
    expect(error?.context.status).toBe(403)
    expect((await B.c.rpc('list_members')).data).toEqual([])
    expect((await B.c.rpc('set_member', { p_user: B.id, p_role: 'admin', p_active: true })).error).toBeTruthy()
  })
  it('personne ne peut se promouvoir', async () => {
    expect((await B.c.from('profiles').update({ role: 'admin' }).eq('id', B.id)).error).toBeTruthy()
    expect((await R.c.from('profiles').update({ active: true }).eq('id', R.id)).error).toBeTruthy()
    expect((await R.c.from('profiles').update({ display_name: 'Rose L.' }).eq('id', R.id)).error).toBeNull()
    await R.c.from('profiles').update({ display_name: 'Pirate' }).eq('id', B.id)
    expect((await A.from('profiles').select('display_name').eq('id', B.id).single()).data!.display_name).toBe('Bruno')
  })
  it('garde toujours un administrateur', async () => {
    const id = (await A.auth.getUser()).data.user!.id
    expect((await A.rpc('set_member', { p_user: id, p_role: 'reader', p_active: true })).error?.message).toMatch(/au moins un administrateur/)
  })
  it('désactiver un membre coupe aussitôt son accès, même avec une session ouverte', async () => {
    const m = await member(A, 'contributor', 'Temp')
    expect((await m.c.from('categories').select('id').limit(1)).data).toHaveLength(1)
    await A.rpc('set_member', { p_user: m.id, p_role: 'contributor', p_active: false })
    expect((await m.c.from('categories').select('id').limit(1)).data).toEqual([])
    expect((await save(m.c, gratin(), null)).error).toBeTruthy()
  })
  it('supprimer un membre conserve ses recettes et ses listes partagées', async () => {
    const m = await member(A, 'contributor', 'Parti'), r = gratin()
    await save(m.c, r, null)
    const l = (await m.c.from('shopping_lists').insert({ name: 'Partagée', is_shared: true }).select().single()).data!
    const { error } = await A.functions.invoke('admin-users', { body: { action: 'delete', user_id: m.id } })
    expect(error).toBeNull()
    expect((await B.c.from('recipes').select('created_by').eq('id', r.id).single()).data).toEqual({ created_by: null })
    expect((await B.c.from('shopping_lists').select('id').eq('id', l.id)).data).toHaveLength(1)
  })
  it('génère un lien de réinitialisation de mot de passe', async () => {
    const { data } = await A.functions.invoke('admin-users', { body: { action: 'link', user_id: R.id } })
    expect(data.type).toBe('recovery')
    expect((await client().auth.verifyOtp(data)).error).toBeNull()
    expect((await client().auth.verifyOtp(data)).error).toBeTruthy() // usage unique
  })
})

describe('droits (RLS)', () => {
  it('sans compte : aucune table ni fonction accessible', async () => {
    const anon = client()
    for (const t of ['recipes', 'profiles', 'favorites', 'backups', 'invitations', 'shopping_items', 'categories'])
      expect((await anon.from(t).select('*').limit(1)).error, t).toBeTruthy()
    expect((await anon.rpc('sync_recipes')).error).toBeTruthy()
    expect((await save(anon, gratin(), null)).error).toBeTruthy()
  })
  it('lecteur : lit tout, ne modifie rien', async () => {
    const r = gratin(); await save(A, r, null)
    expect((await R.c.from('recipes').select('id').eq('id', r.id)).data).toHaveLength(1)
    expect((await save(R.c, r, 1)).error?.message).toMatch(/rôle/)
    expect((await R.c.rpc('set_recipe_state', { p_id: r.id, p_action: 'archive' })).error).toBeTruthy()
    expect((await R.c.from('meal_plan').insert({ day: '2026-01-01', slot: 'midi', label: 'x' })).error).toBeTruthy()
    expect((await R.c.from('shopping_lists').insert({ name: 'x' })).error).toBeTruthy()
    expect((await R.c.from('ingredient_prices').insert({ name_key: 'x', name: 'x', price: 1 })).error).toBeTruthy()
    expect((await R.c.from('favorites').insert({ recipe_id: r.id })).error).toBeNull()
    expect((await R.c.from('cook_logs').insert({ recipe_id: r.id, rating: 5 })).error).toBeNull()
  })
  it('contributeur : écrit les recettes, mais ni suppression ni catégories ni sauvegardes', async () => {
    const r = gratin(); expect((await save(B.c, r, null)).data.status).toBe('ok')
    expect((await B.c.rpc('set_recipe_state', { p_id: r.id, p_action: 'trash' })).error).toBeTruthy()
    expect((await B.c.rpc('purge_recipe', { p_id: r.id })).error).toBeTruthy()
    expect((await B.c.from('categories').insert({ name: 'Pirate' })).error).toBeTruthy()
    expect((await B.c.rpc('create_backup')).error).toBeTruthy()
    expect((await B.c.rpc('restore_backup', { p_data: {} })).error).toBeTruthy()
    expect((await B.c.from('backups').select('id')).data).toEqual([])
    expect((await B.c.from('invitations').select('id')).data).toEqual([])
  })
  it('même un administrateur ne peut pas écrire une recette hors du contrôle de version', async () => {
    const r = gratin(); await save(A, r, null)
    for (const c of [A, B.c]) {
      expect((await c.from('recipes').update({ title: 'pirate' }).eq('id', r.id)).error).toBeTruthy()
      expect((await c.from('recipe_ingredients').delete().eq('recipe_id', r.id)).error).toBeTruthy()
      expect((await c.from('recipe_versions').delete().eq('recipe_id', r.id)).error).toBeTruthy()
    }
  })
  it('données personnelles invisibles des autres, administrateur compris', async () => {
    const r = gratin(); await save(A, r, null)
    await B.c.from('favorites').insert({ recipe_id: r.id })
    await B.c.from('recipe_user_data').insert({ recipe_id: r.id, note: 'secret' })
    await B.c.from('cook_logs').insert({ recipe_id: r.id, comment: 'secret' })
    await B.c.from('cooking_sessions').insert({ recipe_id: r.id, state: {} })
    await B.c.from('pantry_items').insert({ name: 'secret' })
    const priv = (await B.c.from('collections').insert({ name: 'Privée' }).select().single()).data!
    for (const t of ['favorites', 'recipe_user_data', 'cook_logs', 'cooking_sessions', 'pantry_items'])
      expect((await A.from(t).select('*').eq('user_id', B.id)).data, t).toEqual([])
    expect((await A.from('collections').select('*').eq('id', priv.id)).data).toEqual([])
    expect((await A.from('favorites').insert({ recipe_id: r.id, user_id: B.id })).error).toBeTruthy()
    expect((await A.rpc('recipe_stats')).data.find((s: { recipe_id: string }) => s.recipe_id === r.id)).toMatchObject({ cooks: 1, favs: 1 })
  })
  it('photos : privées, ajout réservé aux contributeurs, jamais écrasées', async () => {
    const f = new Blob([new Uint8Array([255, 216, 255])], { type: 'image/jpeg' }), path = `recipes/${crypto.randomUUID()}.jpg`
    expect((await R.c.storage.from('photos').upload(path, f)).error).toBeTruthy()
    expect((await B.c.storage.from('photos').upload(path, f)).error).toBeNull()
    expect((await B.c.storage.from('photos').upload(path, f, { upsert: true })).error).toBeTruthy()
    expect((await fetch(`${URL_}/storage/v1/object/public/photos/${path}`)).ok).toBe(false)
    expect((await client().storage.from('photos').createSignedUrl(path, 60)).error).toBeTruthy()
    const s = await R.c.storage.from('photos').createSignedUrl(path, 60)
    expect((await fetch(s.data!.signedUrl)).ok).toBe(true)
    await B.c.storage.from('photos').remove([path])
    expect((await A.storage.from('photos').download(path)).error).toBeNull()
    expect((await R.c.storage.from('photos').upload(`avatars/${B.id}/a.jpg`, f)).error).toBeTruthy()
    expect((await R.c.storage.from('photos').upload(`avatars/${R.id}/a.jpg`, f)).error).toBeNull()
  })
  it('importation : adresses internes et lecteurs refusés', async () => {
    const st = async (c: SupabaseClient, url: string) => (await c.functions.invoke('import-url', { body: { url } })).error?.context.status
    for (const u of ['http://127.0.0.1/', 'http://169.254.169.254/latest', 'http://localhost/', 'http://[::1]/', 'file:///etc/passwd', 'http://x.internal/', 'http://2130706433/'])
      expect(await st(B.c, u), u).toBe(400)
    expect(await st(R.c, 'https://example.com')).toBe(403)
  })
})

describe('collaboration', () => {
  it('détecte deux modifications simultanées sans rien écraser', async () => {
    const r = gratin(); await save(A, r, null)
    const [x, y] = await Promise.all([save(A, { ...r, title: 'Version A' }, 1), save(B.c, { ...r, title: 'Version B' }, 1)])
    expect([x.data.status, y.data.status].sort()).toEqual(['conflict', 'ok'])
    const ok = x.data.status === 'ok' ? x : y, ko = ok === x ? y : x
    expect(ko.data.recipe.title).toBe(ok.data.recipe.title) // la version gagnante est fournie pour comparaison
    expect(ok.data.recipe.version).toBe(2)
  })
  it('un renvoi après coupure réseau n’est ni doublé ni pris pour un conflit', async () => {
    const r = gratin(), m = crypto.randomUUID(), m2 = crypto.randomUUID()
    await save(B.c, r, null, m); expect((await save(B.c, r, null, m)).data).toMatchObject({ status: 'ok', recipe: { version: 1 } })
    await save(B.c, r, 1, m2); expect((await save(B.c, r, 1, m2)).data).toMatchObject({ status: 'ok', recipe: { version: 2 } })
  })
  it('conserve l’historique et restaure une version', async () => {
    const r = gratin(); await save(A, r, null); await save(B.c, { ...r, title: 'Changé', ingredients: [] }, 1)
    const { data } = await A.from('recipe_versions').select('*').eq('recipe_id', r.id).order('version')
    expect(data!.map((v) => [v.version, v.snapshot.title, v.changed_by === B.id])).toEqual([[1, 'Gratin de courgettes', false], [2, 'Changé', true]])
    const back = await save(A, data![0].snapshot, 2)
    expect(back.data.recipe).toMatchObject({ title: 'Gratin de courgettes', version: 3 }); expect(back.data.recipe.ingredients).toHaveLength(4)
  })
  it('un enregistrement invalide ne laisse aucune trace', async () => {
    const r = gratin({ servings: 0 }); expect((await save(A, r, null)).error).toBeTruthy()
    expect((await A.from('recipes').select('id').eq('id', r.id)).data).toEqual([])
    const g = gratin(); await save(A, g, null)
    expect((await save(A, { ...g, steps: [{ ...g.steps[0], body: '' }] }, 1)).error).toBeTruthy()
    expect((await A.from('recipe_ingredients').select('id').eq('recipe_id', g.id)).data).toHaveLength(4)
  })
  it('synchronisation incrémentale', async () => {
    const all = (await B.c.rpc('sync_recipes')).data
    await new Promise((r) => setTimeout(r, 30))
    const r = gratin({ title: 'Nouvelle' }); await save(A, r, null)
    const delta = (await B.c.rpc('sync_recipes', { p_since: all.server_time })).data
    expect(delta.recipes.map((x: { title: string }) => x.title)).toEqual(['Nouvelle']); expect(delta.ids).toContain(r.id)
  })
  it('temps réel : ajout, modification, courses et corbeille arrivent sur l’autre appareil', async () => {
    const seen: string[] = []
    const ch = B.c.channel('t').on('postgres_changes', { event: '*', schema: 'public', table: 'recipes' }, (p) => seen.push(`${p.eventType}:${(p.new as { title?: string }).title}:${!!(p.new as { deleted_at?: string }).deleted_at}`))
      .on('postgres_changes', { event: '*', schema: 'public', table: 'shopping_items' }, (p) => seen.push(`item:${(p.new as { name?: string }).name}`))
      .on('postgres_changes', { event: '*', schema: 'public', table: 'recipe_user_data' }, () => seen.push('FUITE'))
    let up = false; ch.subscribe((s) => { up ||= s === 'SUBSCRIBED' })
    expect(await wait(() => up, 15_000)).toBe(true); await new Promise((r) => setTimeout(r, 2500))
    const r = gratin({ title: 'Direct' }); await save(A, r, null)
    expect(await wait(() => seen.includes('INSERT:Direct:false'))).toBe(true)
    await save(A, { ...r, title: 'Direct 2' }, 1); expect(await wait(() => seen.includes('UPDATE:Direct 2:false'))).toBe(true)
    await A.from('recipe_user_data').insert({ recipe_id: r.id, note: 'privé' })
    const l = (await A.from('shopping_lists').insert({ name: 'S', is_shared: true }).select().single()).data!
    const l2 = (await A.from('shopping_lists').insert({ name: 'P', is_shared: false }).select().single()).data!
    await A.from('shopping_items').insert({ list_id: l2.id, name: 'caché' }); await A.from('shopping_items').insert({ list_id: l.id, name: 'lait' })
    expect(await wait(() => seen.includes('item:lait'))).toBe(true); expect(seen).not.toContain('item:caché'); expect(seen).not.toContain('FUITE')
    await A.rpc('set_recipe_state', { p_id: r.id, p_action: 'trash' }); expect(await wait(() => seen.includes('UPDATE:Direct 2:true'))).toBe(true)
    await B.c.removeAllChannels()
  }, 45_000)
})

describe('sauvegardes', () => {
  it('sauvegarde, purge, restaure à l’identique', async () => {
    const r = gratin({ title: 'À sauver', tags: ['été'] }); await save(A, r, null)
    const id = (await A.rpc('create_backup')).data
    const { data } = await A.from('backups').select('data').eq('id', id).single()
    expect((await A.rpc('purge_recipe', { p_id: r.id })).error?.message).toMatch(/corbeille/)
    await A.rpc('set_recipe_state', { p_id: r.id, p_action: 'trash' }); await A.rpc('purge_recipe', { p_id: r.id })
    expect((await A.from('recipes').select('id').eq('id', r.id)).data).toEqual([])
    const res = await A.rpc('restore_backup', { p_data: data!.data })
    expect(res.data).toMatchObject({ added: 1, updated: 0 })
    const back = (await A.rpc('sync_recipes')).data.recipes.find((x: { id: string }) => x.id === r.id)
    expect(back).toMatchObject({ title: 'À sauver', tags: ['été'], ingredients: r.ingredients.map(({ id, name, quantity }) => ({ id, name, quantity })) })
  })
  it('restauration « remplacer » : réversible par l’historique', async () => {
    const r = gratin({ title: 'Original' }); await save(A, r, null)
    const id = (await A.rpc('create_backup')).data, data = (await A.from('backups').select('data').eq('id', id).single()).data!.data
    await save(B.c, { ...r, title: 'Modifié' }, 1)
    expect((await A.rpc('restore_backup', { p_data: data })).data.updated).toBe(0)
    expect((await A.rpc('restore_backup', { p_data: data, p_overwrite: true })).data.updated).toBe(1)
    expect((await A.from('recipe_versions').select('snapshot->>title').eq('recipe_id', r.id).order('version')).data!.map((v) => Object.values(v)[0])).toEqual(['Original', 'Modifié', 'Original'])
    expect((await A.rpc('restore_backup', { p_data: { recipes: [] } })).error?.message).toMatch(/pas une sauvegarde/)
  })
  it('supprimer une catégorie conserve les recettes et les signale', async () => {
    const c = (await A.from('categories').insert({ name: 'Tmp ' + Date.now() }).select().single()).data!
    const r = gratin({ main_category_id: c.id, category_ids: [c.id] }); await save(A, r, null)
    const t = (await A.rpc('sync_recipes')).data.server_time
    await A.from('categories').delete().eq('id', c.id)
    const d = (await A.rpc('sync_recipes', { p_since: t })).data.recipes
    expect(d).toHaveLength(1); expect(d[0]).toMatchObject({ id: r.id, main_category_id: null, category_ids: [] })
  })
})
it('la clé publique utilisée n’est pas une clé secrète', () => { expect(KEY).not.toBe(process.env.TEST_SUPABASE_SECRET); void service; void login })
