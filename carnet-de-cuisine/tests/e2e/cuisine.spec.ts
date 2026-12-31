import { expect, test } from '@playwright/test'
import { emptyIngredient, emptyStep } from '../../src/lib/recipe'
import { admin, gratin, member, save, signIn, watch, device } from './helpers'

test('tests 7 à 10 : Mode Cuisine, étapes, minuteurs, reprise', async ({ page, browser }) => {
  const A = await admin(), m = await member(A, 'reader', 'Léa'), errors = watch(page) // un lecteur peut tout faire ici
  const r = gratin({ title: 'Gratin minuté ' + (Date.now() % 1e5), equipment: ['Plat à gratin'], ingredients: [emptyIngredient({ name: 'farine', quantity: 200 }), emptyIngredient({ name: 'œufs', quantity: 3, unit: 'piece' })],
    steps: [emptyStep({ title: 'Préparer les courgettes', body: 'Laver puis couper en rondelles.' }), emptyStep({ title: 'Repos', body: 'Laisser reposer.', timer_minutes: 30 }), emptyStep({ title: 'Cuisson', body: 'Enfourner.', timer_minutes: 0.05, temperature: 180 }), emptyStep({ body: 'Servir.' })] })
  await save(A, r, null)
  await signIn(page, m.email); await page.goto(`/recettes/${r.id}`)
  await page.getByRole('link', { name: 'Lancer le Mode Cuisine' }).click()
  const bar = page.getByRole('progressbar', { name: 'Progression' })
  await expect(bar).toHaveAttribute('aria-valuenow', '0'); await expect(page.getByText('Plat à gratin')).toBeVisible()

  // ingrédients interactifs et quantités
  await page.getByRole('checkbox', { name: '200 g de farine' }).click()
  for (let i = 0; i < 4; i++) await page.getByRole('button', { name: 'Plus', exact: true }).click()
  await expect(page.getByRole('checkbox', { name: '400 g de farine' })).toBeChecked(); await expect(page.getByRole('checkbox', { name: '6 œufs' })).not.toBeChecked()

  // TEST 8 — navigation
  await page.getByRole('button', { name: 'Commencer' }).click(); await expect(page.getByText('Étape 1 sur 4')).toBeVisible()
  await page.getByRole('button', { name: 'Étape terminée' }).click(); await expect(page.getByText('Étape 2 sur 4')).toBeVisible(); await expect(bar).toHaveAttribute('aria-valuenow', '25')
  await page.getByRole('button', { name: 'Étape précédente' }).click(); await expect(page.getByText('Étape 1 sur 4')).toBeVisible()
  await page.getByRole('button', { name: 'Étapes', exact: true }).click(); await page.getByRole('button', { name: /Repos/ }).click()

  // TEST 9 — plusieurs minuteurs, qui survivent au changement d'étape
  await page.getByRole('button', { name: 'Démarrer Repos' }).click(); await expect(page.getByRole('timer')).toHaveText(/29:5\d/)
  await page.getByRole('button', { name: 'Étape terminée' }).click(); await page.getByRole('button', { name: 'Démarrer Cuisson' }).click()
  await page.getByRole('button', { name: 'Étape terminée' }).click(); await expect(page.getByText('Étape 4 sur 4')).toBeVisible()
  await expect(page.getByRole('alertdialog', { name: 'Minuteur terminé' })).toContainText('Cuisson'); await page.getByRole('button', { name: 'Arrêter' }).click()
  await page.getByRole('button', { name: /Minuteurs/ }).click(); const repos = page.locator('[data-timer="Repos"]')
  await expect(repos.getByRole('timer')).toHaveText(/29:/); await repos.getByRole('button', { name: 'Pause' }).click()
  const frozen = await repos.getByRole('timer').textContent(); await page.waitForTimeout(1500); await expect(repos.getByRole('timer')).toHaveText(frozen!)
  await repos.getByRole('button', { name: 'Reprendre' }).click(); await page.getByRole('button', { name: 'Fermer', exact: true }).click()
  await expect(bar).toHaveAttribute('aria-valuenow', '75')

  // TEST 10 — reprise après fermeture, sur le même appareil puis sur un autre
  await page.waitForTimeout(1800); await page.reload(); await expect(page.getByText('Reprendre où vous en étiez ?')).toBeVisible()
  const other = await device(browser, m.email); await expect(other.page.getByText('En cours : étape 4 sur 4')).toBeVisible()
  await other.page.getByRole('link', { name: /Reprendre/ }).first().click(); await other.page.getByRole('button', { name: 'Reprendre', exact: true }).click(); await expect(other.page.getByText('Étape 4 sur 4')).toBeVisible()
  await other.page.getByRole('button', { name: /Minuteurs/ }).click(); await expect(other.page.locator('[data-timer="Repos"]').getByRole('timer')).toHaveText(/29:/)
  await other.ctx.close()
  await page.getByRole('button', { name: 'Reprendre', exact: true }).click(); await expect(page.getByText('8 pers. · 75 %')).toBeVisible()

  // 9.8 — fin de recette
  await page.getByRole('button', { name: 'Terminer la recette' }).click(); await expect(page.getByText('Bravo ! Ta recette est terminée.')).toBeVisible()
  await page.getByRole('radio', { name: '4 étoiles' }).click(); await page.getByLabel('Commentaire').fill('Très bon'); await page.getByRole('button', { name: 'Marquer comme réalisée' }).click()
  await expect(page.getByText('C’est noté dans')).toBeVisible(); await page.getByRole('button', { name: 'Retourner à la fiche' }).click(); await expect(page.getByText('Très bon')).toBeVisible()
  await page.goto('/testees'); await expect(page.getByRole('heading', { name: r.title })).toBeVisible()
  await page.goto('/'); await expect(page.getByText('En cours :')).toBeHidden()
  // la progression n'a pas touché la recette commune
  expect((await A.from('recipes').select('version,servings').eq('id', r.id).single()).data).toEqual({ version: 1, servings: 4 })
  expect(errors).toEqual([])
})

test('un minuteur reste exact quand la page a été suspendue', async ({ page }) => {
  const A = await admin(), m = await member(A, 'reader', 'Tom'), r = gratin({ title: 'Veille', steps: [emptyStep({ body: 'Cuire.', timer_minutes: 20 })] }); await save(A, r, null)
  await page.clock.install(); await signIn(page, m.email); await page.goto(`/cuisine/${r.id}`)
  await page.getByRole('button', { name: 'Commencer' }).click(); await page.getByRole('button', { name: 'Démarrer Étape 1' }).click()
  await page.clock.fastForward('15:00') // saut d'horloge, comme au réveil du téléphone
  await expect(page.getByRole('timer')).toHaveText(/0(4:5|5:0)\d/)
  await page.clock.fastForward('06:00'); await expect(page.getByRole('alertdialog', { name: 'Minuteur terminé' })).toBeVisible()
})
