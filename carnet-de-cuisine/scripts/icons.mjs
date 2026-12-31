// Regénère les icônes PNG à partir de public/icon.svg (nécessite Playwright) : node scripts/icons.mjs
import { createRequire } from 'node:module'
import { readFileSync } from 'node:fs'
const { chromium } = createRequire(import.meta.url)('playwright')
const svg = readFileSync('public/icon.svg', 'utf8'), b = await chromium.launch()
for (const [name, size, full] of [['icon-192', 192], ['icon-512', 512], ['icon-maskable-512', 512, true], ['apple-touch-icon', 180, true]]) {
  const p = await b.newPage({ viewport: { width: size, height: size } })
  const s = full ? svg.replace('rx="112"', '').replace('<g ', '<g transform="translate(51 51) scale(.8)" ') : svg
  await p.setContent(`<style>*{margin:0}svg{display:block;width:${size}px}</style>${s}`)
  await p.screenshot({ path: `public/${name}.png`, omitBackground: true }); await p.close()
}
await b.close()
