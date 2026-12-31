// Sert dist/ comme l'hébergeur : mêmes en-têtes de sécurité (public/_headers) et retour vers index.html.
import http from 'node:http'
import { existsSync, readFileSync, statSync } from 'node:fs'
import { extname, join, normalize } from 'node:path'
const api = process.env.VITE_SUPABASE_URL ?? 'http://127.0.0.1:54321'
const headers = {}
for (const l of readFileSync('public/_headers', 'utf8').split('/sw.js')[0].split('\n')) { const m = /^\s+([\w-]+): (.*)$/.exec(l); if (m) headers[m[1]] = m[2].replaceAll('https://*.supabase.co', api).replaceAll('wss://*.supabase.co', api.replace('http', 'ws')) }
const types = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.mjs': 'text/javascript', '.css': 'text/css', '.svg': 'image/svg+xml', '.png': 'image/png', '.woff2': 'font/woff2', '.webmanifest': 'application/manifest+json', '.gz': 'application/octet-stream' }
http.createServer((q, r) => {
  let f = join('dist', normalize(decodeURIComponent(new URL(q.url, 'http://x').pathname)))
  if (!existsSync(f) || statSync(f).isDirectory()) f = 'dist/index.html'
  r.writeHead(200, { ...headers, 'Content-Type': types[extname(f)] ?? 'application/octet-stream' }); r.end(readFileSync(f))
}).listen(4173, () => console.log('http://localhost:4173'))
