import { defineConfig, devices } from '@playwright/test'
// WebKit (moteur de Safari) n'est lancé que s'il est installé : E2E_WEBKIT=1 npm run test:e2e
const webkit = process.env.E2E_WEBKIT === '1'
export default defineConfig({
  testDir: 'tests/e2e', timeout: 60_000, expect: { timeout: 8000 }, workers: 4, fullyParallel: true, reporter: 'list',
  use: { baseURL: 'http://localhost:4173', locale: 'fr-FR', timezoneId: 'Europe/Paris', screenshot: 'only-on-failure', launchOptions: { args: [] } },
  projects: [
    { name: 'iphone', use: { ...devices['iPhone 14'], browserName: webkit ? 'webkit' : 'chromium' } },
    { name: 'android', use: { ...devices['Pixel 7'] } },
    { name: 'ordinateur', use: { ...devices['Desktop Chrome'] }, grep: /@ordi/ },
  ],
  webServer: { command: 'node tests/e2e/serve.mjs', url: 'http://localhost:4173', reuseExistingServer: true },
})
