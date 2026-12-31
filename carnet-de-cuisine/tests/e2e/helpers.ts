import { expect, type Browser, type BrowserContext, type Page } from '@playwright/test'
import { admin, gratin, member, PASSWORD, save } from '../integration/helpers'
export { admin, gratin, member, save }
export async function signIn(page: Page, email: string) {
  await page.goto('/')
  await page.getByLabel('Adresse e-mail').fill(email)
  await page.getByLabel('Mot de passe').fill(PASSWORD)
  await page.getByRole('button', { name: 'Se connecter' }).click()
  await expect(page.getByRole('heading', { level: 1 })).toContainText(/Bon(jour|soir)/)
}
/** Un second appareil indépendant : autre stockage, autre session. */
export async function device(browser: Browser, email: string, use: object = {}): Promise<{ page: Page; ctx: BrowserContext }> {
  const ctx = await browser.newContext({ baseURL: 'http://localhost:4173', locale: 'fr-FR', viewport: { width: 412, height: 839 }, hasTouch: true, isMobile: true, ...use })
  const page = await ctx.newPage()
  await signIn(page, email)
  return { page, ctx }
}
/** Relève toute erreur de page ou blocage de sécurité (CSP). */
export function watch(page: Page): string[] {
  const errors: string[] = []
  page.on('pageerror', (e) => errors.push(e.message))
  page.on('console', (m) => { if (m.type() === 'error' && !/Failed to load resource|ERR_INTERNET|WebSocket connection/.test(m.text())) errors.push(m.text()) })
  return errors
}
