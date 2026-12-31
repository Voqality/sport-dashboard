import { expect, test } from '@playwright/test'
import { admin, device, gratin, member, save, signIn, watch } from './helpers'

test('tests 11 à 15 : deux téléphones synchronisés', async ({ page, browser }) => {
  const A = await admin(), un = await member(A, 'contributor', 'Paul'), deux = await member(A, 'contributor', 'Nina'), errors = watch(page), title = 'Gâteau ' + crypto.randomUUID().slice(0, 6)
  await signIn(page, un.email); const { page: p2, ctx } = await device(browser, deux.email) // 11
  await p2.goto('/recettes'); await p2.getByRole('combobox', { name: 'Rechercher' }).fill(title); await p2.waitForTimeout(3000)
  await page.goto('/recettes/nouvelle'); await page.getByLabel('Nom de la recette').fill(title); await page.getByRole('button', { name: 'Enregistrer la recette' }).click() // 12
  await expect(p2.getByRole('link', { name: title })).toBeVisible() // 13, sans recharger
  await p2.getByRole('link', { name: title }).click(); await expect(p2.getByText('Ajoutée par Paul')).toBeVisible()
  await p2.getByRole('link', { name: 'Modifier' }).click(); await p2.getByLabel('Nom de la recette').fill(title + ' au chocolat'); await p2.getByRole('button', { name: 'Enregistrer la recette' }).click() // 14
  await expect(page.locator('article h1:visible')).toHaveText(title + ' au chocolat') // 15, sans recharger
  await expect(page.getByText('Modifiée par Nina')).toBeVisible()
  await ctx.close(); expect(errors).toEqual([])
})

test('test 17 : modifications simultanées, comparaison et choix', async ({ page, browser }) => {
  const A = await admin(), un = await member(A, 'contributor', 'Paul'), deux = await member(A, 'contributor', 'Nina'), r = gratin({ title: 'Conflit ' + crypto.randomUUID().slice(0, 6) }); await save(A, r, null)
  await signIn(page, un.email); const { page: p2, ctx } = await device(browser, deux.email)
  for (const p of [page, p2]) await p.goto(`/recettes/${r.id}/modifier`)
  await page.getByLabel('Nom de la recette').fill(r.title + ' de Paul'); await page.getByLabel('Astuces').fill('Astuce de Paul')
  await p2.getByLabel('Nom de la recette').fill(r.title + ' de Nina'); await p2.getByLabel('Variantes').fill('Variante de Nina')
  await page.getByRole('button', { name: 'Enregistrer la recette' }).click(); await expect(page.getByText('Recette enregistrée')).toBeVisible()
  await expect(p2.getByText('vient d’enregistrer une nouvelle version')).toBeVisible()
  await p2.getByRole('button', { name: 'Enregistrer la recette' }).click()
  const d = p2.getByRole('dialog', { name: 'Modifiée en même temps' }); await expect(d).toContainText('Paul'); await expect(d).toContainText('astuces')
  await expect(d.getByRole('button', { name: 'Encore 1 choix' })).toBeDisabled()
  await d.getByRole('radio', { name: /Ma version/ }).check(); await d.getByRole('button', { name: 'Enregistrer', exact: true }).click()
  await expect(p2.locator('article h1:visible')).toHaveText(r.title + ' de Nina')
  for (const t of ['Astuce de Paul', 'Variante de Nina']) await expect(p2.getByText(t)).toBeVisible() // les deux apports sont réunis
  // historique : trois versions, retour à la première
  await p2.getByRole('button', { name: 'Plus d’actions' }).click(); await p2.getByRole('button', { name: 'Historique' }).click()
  await p2.getByRole('button', { name: /Création/ }).click(); await p2.getByRole('button', { name: 'Restaurer cette version' }).click(); await p2.getByRole('button', { name: 'Restaurer', exact: true }).click()
  await expect(p2.locator('article h1:visible')).toHaveText(r.title); await ctx.close()
})

test('test 18 : hors connexion, puis reconnexion sans perte', async ({ page, context }) => {
  const A = await admin(), m = await member(A, 'contributor', 'Hugo'), tag = crypto.randomUUID().slice(0, 6), r = gratin({ title: 'Existante ' + tag }); await save(A, r, null)
  const l = crypto.randomUUID(); await m.c.from('shopping_lists').insert({ id: l, name: 'L' + tag, is_shared: true }); await m.c.from('shopping_items').insert({ list_id: l, name: 'lait', aisle: 'laitiers' })
  await signIn(page, m.email); await page.goto(`/courses?liste=${l}`); await expect(page.getByRole('checkbox', { name: /lait/ })).toBeVisible()
  await page.evaluate(() => navigator.serviceWorker.ready); await page.waitForTimeout(2500)
  await context.setOffline(true); await expect(page.getByText(/Hors connexion/)).toBeVisible()
  await page.getByRole('checkbox', { name: /lait/ }).click()
  await page.reload() // l'application s'ouvre sans réseau, la case cochée est conservée
  await expect(page.getByRole('checkbox', { name: /lait/ })).toBeChecked()
  await page.goto(`/recettes/${r.id}/modifier`); await page.getByLabel('Nom de la recette').fill('Modifiée ' + tag); await page.getByRole('button', { name: 'Enregistrer la recette' }).click()
  await expect(page.getByText('Vos modifications sont sur cet appareil')).toBeVisible()
  await page.goto('/recettes/nouvelle'); await page.getByLabel('Nom de la recette').fill('Créée ' + tag); await page.getByRole('button', { name: 'Enregistrer la recette' }).click()
  await expect(page.getByText(/modifications en attente/)).toBeVisible()
  expect((await A.from('recipes').select('title').like('title', '%' + tag)).data).toEqual([{ title: 'Existante ' + tag }])
  await context.setOffline(false)
  await expect.poll(async () => (await A.from('recipes').select('title').like('title', '%' + tag).order('title')).data?.map((x) => x.title), { timeout: 25_000 }).toEqual(['Créée ' + tag, 'Modifiée ' + tag])
  expect((await A.from('shopping_items').select('checked').eq('list_id', l).single()).data).toEqual({ checked: true })
  await expect(page.getByText(/en attente|Hors connexion/)).toBeHidden()
})

test('conflit né hors connexion : signalé, jamais écrasé', async ({ page, context }) => {
  const A = await admin(), m = await member(A, 'contributor', 'Ines'), r = gratin({ title: 'HC ' + crypto.randomUUID().slice(0, 6) }); await save(A, r, null)
  await signIn(page, m.email); await page.goto(`/recettes/${r.id}/modifier`); await page.waitForTimeout(500); await context.setOffline(true)
  await page.getByLabel('Nom de la recette').fill(r.title + ' Ines'); await page.getByRole('button', { name: 'Enregistrer la recette' }).click(); await expect(page.getByText('Vos modifications sont sur cet appareil')).toBeVisible()
  await save(A, { ...r, title: r.title + ' Alice' }, 1); await context.setOffline(false)
  await page.getByRole('button', { name: '1 modification à vérifier' }).click({ timeout: 25_000 }); await page.getByRole('link', { name: 'Comparer et choisir' }).click()
  await page.getByRole('radio', { name: /Version de Alice/ }).check(); await page.getByRole('button', { name: 'Enregistrer', exact: true }).click()
  await expect(page.locator('article h1:visible')).toHaveText(r.title + ' Alice'); await expect(page.getByText('à vérifier')).toBeHidden()
})

test('test 16 : interface d’un lecteur', async ({ page }) => {
  const A = await admin(), m = await member(A, 'reader', 'Lou'), r = gratin({ title: 'Lecture' }); await save(A, r, null)
  await signIn(page, m.email); await expect(page.getByRole('link', { name: 'Ajouter une recette' })).toHaveCount(0)
  await page.goto(`/recettes/${r.id}`); await expect(page.getByRole('link', { name: 'Lancer le Mode Cuisine' })).toBeVisible(); await expect(page.getByRole('link', { name: 'Modifier' })).toHaveCount(0)
  await page.goto('/utilisateurs'); await expect(page).toHaveURL('/')
})

test('la liste de courses affichée ne change pas quand un autre membre en crée une', async ({ page }) => {
  const A = await admin(), m = await member(A, 'contributor', 'Jo'); await A.from('shopping_lists').insert({ name: 'Marché', is_shared: true })
  await signIn(page, m.email); await page.goto('/courses')
  const h2 = page.getByRole('heading', { level: 2 }); await expect(h2).toBeVisible(); const before = await h2.textContent()
  await page.waitForTimeout(2500); const name = 'Nouvelle ' + crypto.randomUUID().slice(0, 6); expect((await A.from('shopping_lists').insert({ name, is_shared: true })).error).toBeNull()
  await expect(page.getByRole('button', { name })).toBeVisible(); await expect(h2).toHaveText(before!)
})
