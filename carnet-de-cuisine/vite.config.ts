import tailwindcss from '@tailwindcss/vite'
import react from '@vitejs/plugin-react'
import { copyFileSync, mkdirSync, readdirSync } from 'node:fs'
import { defineConfig } from 'vite'
import { VitePWA } from 'vite-plugin-pwa'

/** Le moteur de lecture des photos est servi par notre site : aucun service tiers n'est contacté. */
function copyOcr() {
  mkdirSync('public/ocr', { recursive: true })
  copyFileSync('node_modules/tesseract.js/dist/worker.min.js', 'public/ocr/worker.min.js')
  copyFileSync('node_modules/@tesseract.js-data/fra/4.0.0_best_int/fra.traineddata.gz', 'public/ocr/fra.traineddata.gz')
  for (const f of readdirSync('node_modules/tesseract.js-core')) if (/lstm\.wasm\.js$/.test(f)) copyFileSync(`node_modules/tesseract.js-core/${f}`, `public/ocr/${f}`)
}

export default defineConfig(({ isPreview }) => {
  if (!process.env.VITEST && !isPreview) copyOcr()
  return {
    plugins: [react(), tailwindcss(), VitePWA({
      registerType: 'prompt',
      manifest: {
        id: '/', name: 'Mon Carnet de Cuisine', short_name: 'Mon Carnet', description: 'Notre livre de recettes partagé.', lang: 'fr', start_url: '/', scope: '/', display: 'standalone',
        background_color: '#faf7f0', theme_color: '#faf7f0', categories: ['food', 'lifestyle'],
        icons: [{ src: '/icon-192.png', sizes: '192x192', type: 'image/png' }, { src: '/icon-512.png', sizes: '512x512', type: 'image/png' }, { src: '/icon-maskable-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' }],
        shortcuts: [{ name: 'Ajouter une recette', url: '/recettes/nouvelle' }, { name: 'Liste de courses', url: '/courses' }],
      },
      workbox: {
        globPatterns: ['**/*.{js,css,html,svg,png,woff2}'],
        // chargés à la demande, seulement par ceux qui importent ou exportent
        globIgnores: ['ocr/**', '**/pdf*', '**/mammoth*', '**/jspdf*', '**/html2canvas*', '**/lib-*', '**/index.es-*', '**/purify*'],
        navigateFallback: '/index.html', cleanupOutdatedCaches: true,
        runtimeCaching: [
          { urlPattern: ({ url }) => url.pathname.includes('/storage/v1/object/sign/photos/'), handler: 'CacheFirst', options: { cacheName: 'photos', matchOptions: { ignoreSearch: true }, expiration: { maxEntries: 600, maxAgeSeconds: 90 * 86400, purgeOnQuotaError: true }, cacheableResponse: { statuses: [200] } } },
          { urlPattern: ({ url, sameOrigin }) => sameOrigin && /^\/(ocr|assets)\//.test(url.pathname), handler: 'CacheFirst', options: { cacheName: 'modules', expiration: { maxEntries: 40, purgeOnQuotaError: true } } },
        ],
      },
    })],
    build: { target: ['es2022', 'safari16'], chunkSizeWarningLimit: 700 },
  }
})
