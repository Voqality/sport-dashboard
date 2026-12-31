import { expect, test } from '@playwright/test'
import { admin, member, signIn, watch } from './helpers'

test('tests 1 à 6 : créer, chercher, ajuster, favoris, courses', async ({ page }, info) => {
  const A = await admin(), m = await member(A, 'contributor', 'Marie'), errors = watch(page)
  const title = `Gratin du jardin ${info.project.name} ${Date.now() % 1e5}`
  await signIn(page, m.email)

  // TEST 1 — création par le formulaire
  await page.getByRole('link', { name: 'Ajouter une recette' }).filter({ visible: true }).first().click()
  await page.getByLabel('Nom de la recette').fill(title)
  await page.getByLabel('Ajouter une photo').setInputFiles({ name: 'p.png', mimeType: 'image/png', buffer: Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAoAAAAKCAYAAACNMs+9AAAAFUlEQVR42mNk+M9Qz0AEYBxVSF+FABJADveWkH6oAAAAAElFTkSuQmCC', 'base64') })
  await expect(page.getByText('Principale', { exact: true })).toBeVisible()
  await page.getByLabel('Catégorie principale').selectOption({ label: 'Gratins' })
  await page.getByLabel('Préparation').fill('20'); await page.getByLabel('Cuisson').first().fill('45')
  await expect(page.getByText('Temps total : 1 h 05')).toBeVisible()
  await page.getByRole('button', { name: 'Facile' }).click()
  const quick = page.getByLabel('Ajout rapide')
  for (const i of ['200 g de farine', '3 œufs', '100 ml de lait', '2 courgettes', '100 g de fromage râpé']) { await quick.fill(i); await quick.press('Enter') }
  await expect(page.getByLabel('Ingrédient', { exact: true })).toHaveCount(5)
  for (const [i, t] of ['Laver les courgettes puis les couper en rondelles fines.', 'Cuire au four.'].entries()) { await page.getByRole('button', { name: 'Ajouter une étape' }).click(); await page.getByLabel(`Texte de l’étape ${i + 1}`).fill(t) }
  await page.getByRole('button', { name: 'Enregistrer la recette' }).click()
  await expect(page.getByText('Recette enregistrée')).toBeVisible()
  await expect(page.locator('article h1:visible')).toHaveText(title)
  await expect(page.locator('article img').first()).toBeVisible()

  // TEST 4 — de 4 à 8 personnes
  for (const t of ['200 g de farine', '3 œufs', '100 ml de lait']) await expect(page.getByText(t, { exact: true })).toBeVisible()
  for (let i = 0; i < 4; i++) await page.getByRole('button', { name: 'Plus', exact: true }).click()
  for (const t of ['400 g de farine', '6 œufs', '200 ml de lait', '4 courgettes']) await expect(page.getByText(t, { exact: true })).toBeVisible()

  // Quantité ajustée à la main, personnelle, conservée après rechargement
  await page.getByRole('button', { name: 'Ajuster mes quantités' }).click()
  await page.getByLabel('Quantité de farine').fill('500'); await page.getByRole('button', { name: 'Terminé' }).click()
  await expect(page.getByText('500 g de farine')).toBeVisible()
  await page.waitForTimeout(800); await page.reload()
  await expect(page.getByText('250 g de farine')).toBeVisible()

  // TEST 5 — favoris
  await page.getByRole('button', { name: 'Ajouter aux favoris' }).click()
  await page.goto('/favoris'); await expect(page.getByRole('link', { name: title })).toBeVisible()

  // TESTS 2 et 3 — recherche ; « courgettes » n'est pas dans le titre
  await page.goto('/recettes')
  const q = page.getByRole('combobox', { name: 'Rechercher' })
  for (const s of ['courgettes', 'COURGÉTTE', 'œufs et fromage', 'oeufs fromage courgettes farine', title.toLowerCase()]) { await q.fill(s); await expect(page.getByRole('link', { name: title }), s).toBeVisible() }
  await q.fill('courgettes et saumon'); await expect(page.getByRole('link', { name: title })).toBeHidden()
  await q.fill('courgettes sans fromage'); await expect(page.getByRole('link', { name: title })).toBeHidden()

  // TEST 6 — liste de courses pour 8, puis regroupement avec un ajout manuel
  await q.fill(title); await page.getByRole('link', { name: title }).click()
  await page.getByRole('button', { name: 'Courses', exact: true }).click()
  const list = `Courses ${title}`
  await page.getByRole('button', { name: 'Nouvelle liste' }).click(); await page.getByLabel('Nom de la liste').fill(list)
  await page.getByRole('button', { name: 'Ajouter 5 produits' }).click()
  await expect(page.getByText('5 produits ajoutés aux courses')).toBeVisible()
  await page.goto('/courses'); const chip = page.getByRole('button', { name: list }); await expect(chip.or(page.getByRole('heading', { name: list })).first()).toBeVisible(); if (await chip.count()) await chip.first().click()
  await expect(page.getByRole('heading', { name: list })).toBeVisible()
  await page.getByLabel('Ajouter un produit').fill('3 courgettes'); await page.getByRole('button', { name: 'Ajouter', exact: true }).click()
  const veg = page.getByRole('region', { name: 'Fruits et légumes' })
  await expect(veg.getByRole('checkbox')).toHaveText(/courgettes\s*5/)
  await veg.getByRole('checkbox').click()
  await expect(page.getByRole('region', { name: 'Dans le panier' }).getByRole('checkbox', { name: /courgettes/ })).toBeChecked()
  expect(errors).toEqual([])
})

test('brouillon conservé après une fermeture accidentelle', async ({ page }) => {
  const m = await member(await admin(), 'contributor', 'Zoé'); await signIn(page, m.email)
  await page.goto('/recettes/nouvelle'); await page.getByLabel('Nom de la recette').fill('Tarte oubliée'); await page.waitForTimeout(700)
  await page.reload(); await page.getByRole('button', { name: 'Reprendre le brouillon' }).click()
  await expect(page.getByLabel('Nom de la recette')).toHaveValue('Tarte oubliée')
})
