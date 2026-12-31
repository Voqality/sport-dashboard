import { expect, test } from '@playwright/test'
import { readFileSync } from 'node:fs'
import { admin, gratin, member, save, signIn, watch } from './helpers'

test('invitation : lien, mot de passe, connexion', async ({ page, browser }) => {
  await admin(); const errors = watch(page), email = `invite-${crypto.randomUUID().slice(0, 8)}@test.local`
  await signIn(page, 'admin@test.local'); await page.goto('/utilisateurs')
  await page.getByRole('button', { name: 'Inviter' }).click(); await page.getByLabel('Prénom').fill('Camille'); await page.getByLabel('Adresse e-mail').fill(email); await page.getByRole('button', { name: 'Créer le lien' }).click()
  const url = await page.getByRole('textbox', { name: 'Lien' }).inputValue()
  const ctx = await browser.newContext({ locale: 'fr-FR' }), p = await ctx.newPage()
  await p.goto(url); await p.reload() // un aperçu automatique ne consomme pas le lien
  await p.getByRole('button', { name: 'Continuer' }).click(); await p.getByLabel('Mot de passe').fill('trois mots au hasard'); await p.getByLabel('Le même').fill('trois mots au hasard'); await p.getByRole('button', { name: 'Enregistrer' }).click()
  await expect(p.getByRole('heading', { level: 1 })).toContainText('Camille')
  await p.goto(url); await p.getByRole('button', { name: 'Continuer' }).click(); await expect(p.getByRole('alert')).toContainText('n’est plus valable')
  await ctx.close(); expect(errors).toEqual([])
})

test('planning : ajouter, déplacer, liste de courses', async ({ page }) => {
  const A = await admin(), m = await member(A, 'contributor', 'Eve'), r = gratin({ title: 'Plan ' + crypto.randomUUID().slice(0, 6) }); await save(A, r, null)
  await signIn(page, m.email); await page.goto('/planning')
  await page.getByRole('button', { name: 'Ajouter un repas mardi midi' }).click(); await page.getByLabel('Choisir une recette').fill(r.title); await page.getByRole('button', { name: r.title }).click(); await page.getByRole('button', { name: 'Enregistrer' }).click()
  const slot = (n: string) => page.getByRole('region', { name: n }).getByRole('button', { name: r.title }); await expect(slot('mardi Midi')).toBeVisible()
  await slot('mardi Midi').click(); await page.getByRole('button', { name: /^jeu/ }).click(); await page.getByRole('button', { name: 'Soir', exact: true }).click(); await page.getByRole('button', { name: 'Enregistrer' }).click()
  await expect(slot('jeudi Soir')).toBeVisible(); await expect(slot('mardi Midi')).toBeHidden()
  await page.getByRole('button', { name: 'Faire la liste de courses' }).click(); await expect(page.getByRole('dialog').getByText('courgettes')).toBeVisible(); await page.getByRole('button', { name: 'Fermer' }).click()
  await slot('jeudi Soir').click(); await page.getByRole('button', { name: 'Retirer' }).click(); await expect(slot('jeudi Soir')).toBeHidden()
})

test('anti-gaspillage et coût', async ({ page }) => {
  const A = await admin(), m = await member(A, 'contributor', 'Max'), tag = 'topinambour' + crypto.randomUUID().slice(0, 4), base = gratin()
  const r = gratin({ title: 'AG ' + tag, ingredients: [{ ...base.ingredients[0], name: tag, quantity: 500, unit: 'g' }, { ...base.ingredients[1], name: 'œufs', quantity: 3 }] }); await save(A, r, null)
  await signIn(page, m.email); await page.goto('/anti-gaspillage'); const add = async (t: string) => { await page.getByLabel('Aliment disponible').fill(t); await page.getByRole('button', { name: 'Ajouter l’aliment' }).click() }
  await add('1 kg de ' + tag); await expect(page.getByRole('region', { name: 'Il manque peu' })).toContainText('Manque : œufs')
  await add('2 œufs'); await expect(page.getByRole('region', { name: 'Il manque peu' })).toContainText('Pas assez de : œufs')
  await add('4 œufs'); await expect(page.getByRole('region', { name: 'Réalisables' })).toContainText('100 %')
  await page.goto(`/recettes/${r.id}`); await page.getByRole('button', { name: 'Coût estimé' }).click(); await page.getByRole('button', { name: new RegExp(tag) }).click()
  await page.getByLabel('Prix payé').fill('4'); await page.getByRole('button', { name: 'Enregistrer' }).click(); await expect(page.getByRole('dialog').getByText('2,00 €').first()).toBeVisible()
})

test('import : texte, PDF, Word, photo', async ({ page }) => {
  test.setTimeout(90_000)
  const m = await member(await admin(), 'contributor', 'Ana'), errors = watch(page); await signIn(page, m.email)
  const check = async () => { await page.getByRole('button', { name: 'Analyser' }).click(); await expect(page.getByText('Vérifiez avant d’enregistrer.')).toBeVisible(); await expect(page.getByLabel('Nom de la recette')).toHaveValue(/Soupe de poireaux/i); await expect(page.getByLabel('Ingrédient', { exact: true })).toHaveCount(3); await expect(page.getByLabel('Texte de l’étape 1')).toHaveValue(/Laver/) }
  await page.goto('/importer'); await page.getByLabel('Texte de la recette').fill('Soupe de poireaux\nPour 4 personnes\nIngrédients\n3 poireaux\n1 l d’eau\n20 g de beurre\nPréparation\n1. Laver les poireaux.\n2. Cuire 30 min.'); await check(); await expect(page.getByText('le temps de cuisson')).toBeVisible()
  for (const [mode, f] of [['PDF ou Word', 'soupe.pdf'], ['PDF ou Word', 'soupe.docx'], ['Photo', 'soupe.png']]) { await page.goto('/importer'); await page.getByRole('button', { name: mode }).click(); await page.locator('input[type=file]').setInputFiles('tests/e2e/fichiers/' + f); await expect(page.getByLabel('Texte de la recette')).toHaveValue(/poireaux/i, { timeout: 40_000 }); await check() }
  expect(errors).toEqual([])
})

test('test 19 : exports, corbeille et restauration depuis un fichier', async ({ page }) => {
  const A = await admin(), errors = watch(page), r = gratin({ title: 'Sauvée ' + crypto.randomUUID().slice(0, 6) }); await save(A, r, null)
  await signIn(page, 'admin@test.local'); await page.goto('/parametres/donnees')
  const get = async (n: string) => { const [d] = await Promise.all([page.waitForEvent('download', { timeout: 30_000 }), page.getByRole('button', { name: n }).click()]); return readFileSync(await d.path()) }
  const json = await get('Sauvegarde complète'); expect(JSON.parse(json.toString()).recipes.some((x: { id: string }) => x.id === r.id)).toBe(true)
  expect((await get('Livre de recettes')).subarray(0, 4).toString()).toBe('%PDF'); expect((await get('Tableau (CSV)')).toString()).toContain(r.title)
  await page.goto(`/recettes/${r.id}`); await page.getByRole('button', { name: 'Plus d’actions' }).click(); await page.getByRole('button', { name: 'Supprimer' }).click(); await page.getByRole('dialog', { name: 'Supprimer cette recette ?' }).getByRole('button', { name: 'Supprimer' }).click()
  await expect(page).toHaveURL('/recettes'); await page.goto('/parametres/corbeille'); const row = page.getByRole('listitem').filter({ hasText: r.title }); await row.getByRole('button', { name: 'Supprimer définitivement' }).click(); await page.getByRole('dialog').getByRole('button', { name: 'Supprimer définitivement' }).click(); await expect(row).toBeHidden()
  await page.goto('/parametres/donnees'); await page.locator('input[accept*=json]').setInputFiles({ name: 's.json', mimeType: 'application/json', buffer: json }); await page.getByRole('dialog').getByRole('button', { name: 'Restaurer' }).click(); await expect(page.getByText(/Restauration terminée/)).toBeVisible()
  await page.goto(`/recettes/${r.id}`); await expect(page.locator('article h1:visible')).toHaveText(r.title); await expect(page.getByText('200 g de farine')).toBeVisible(); expect(errors).toEqual([])
})

test('collections et catégories @ordi', async ({ page }) => {
  const A = await admin(), r = gratin({ title: 'Coll ' + crypto.randomUUID().slice(0, 6) }), n = 'Dimanche ' + crypto.randomUUID().slice(0, 6); await save(A, r, null)
  await signIn(page, 'admin@test.local'); await page.goto(`/recettes/${r.id}`); await page.getByRole('button', { name: 'Plus d’actions' }).click(); await page.getByRole('button', { name: 'Ajouter à une collection' }).click()
  await page.getByLabel('Nouvelle collection').fill(n); await page.getByRole('button', { name: 'Créer' }).click(); await expect(page.getByRole('checkbox', { name: n })).toBeChecked()
  await page.goto('/collections'); await page.getByRole('link', { name: n }).click(); await expect(page.getByRole('link', { name: r.title })).toBeVisible()
  await page.goto('/parametres/categories'); await page.getByRole('button', { name: 'Nouvelle rubrique' }).click(); await page.getByRole('textbox', { name: 'Nom' }).fill(n); await page.getByRole('button', { name: 'Enregistrer' }).click(); await expect(page.getByText(n).filter({ visible: true }).first()).toBeVisible()
  await page.getByText(n).filter({ visible: true }).last().click(); await page.getByRole('button', { name: `Supprimer ${n}` }).click(); await page.getByRole('dialog').getByRole('button', { name: 'Supprimer' }).click(); await expect(page.getByRole('button', { name: `Supprimer ${n}` })).toHaveCount(0)
})
