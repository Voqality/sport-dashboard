// Service worker : l'app s'ouvre et fonctionne sans réseau (à la salle, en mode avion).
const VERSION = 'hybrid-v2.8.0';
const SHELL = [
  '/',
  '/index.html',
  '/manifest.webmanifest',
  '/css/app.css',
  '/js/app.js',
  '/js/db.js',
  '/js/plan.js',
  '/js/season2027.js',
  '/js/body.js',
  '/js/equipment.js',
  '/js/trophies.js',
  '/js/badge.js',
  '/js/racemedal.js',
  '/js/hybrid.js',
  '/js/athletecard.js',
  '/js/offseason.js',
  '/js/recipes.js',
  '/js/stats.js',
  '/js/strava.js',
  '/icons/icon-192.png',
  '/icons/icon-512.png',
  '/icons/apple-touch-icon.png',
];

self.addEventListener('install', (event) => {
  event.waitUntil(caches.open(VERSION).then(c => c.addAll(SHELL)).then(() => self.skipWaiting()));
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys()
      .then(keys => Promise.all(keys.filter(k => k !== VERSION && !k.startsWith('fonts') && !k.startsWith('anatomie')).map(k => caches.delete(k))))
      .then(() => self.clients.claim()),
  );
});

self.addEventListener('fetch', (event) => {
  const req = event.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);

  // Strava : toujours le réseau, jamais de cache.
  if (url.origin === location.origin && url.pathname.startsWith('/api/')) return;

  // Polices Google : cache puis réseau.
  if (url.hostname === 'fonts.googleapis.com' || url.hostname === 'fonts.gstatic.com') {
    event.respondWith(caches.open('fonts').then(async (c) => {
      const hit = await c.match(req);
      if (hit) return hit;
      const res = await fetch(req);
      if (res.ok || res.type === 'opaque') c.put(req, res.clone());
      return res;
    }));
    return;
  }

  if (url.origin !== location.origin) return;

  // Corps 3D (modèle de 7 Mo et moteur 3D) : téléchargés une seule fois, gardés d'une version à l'autre.
  if (url.pathname.startsWith('/models/') || url.pathname.startsWith('/vendor/')) {
    event.respondWith(caches.open('anatomie-v1').then(async (c) => {
      const hit = await c.match(req);
      if (hit) return hit;
      const res = await fetch(req);
      if (res.ok) c.put(req, res.clone());
      return res;
    }));
    return;
  }

  // Pages : le réseau d'abord (pour recevoir les mises à jour), le cache si hors-ligne.
  if (req.mode === 'navigate') {
    event.respondWith(fetch(req).catch(() => caches.match('/index.html')));
    return;
  }

  // Fichiers de l'app : réponse immédiate depuis le cache, mise à jour en arrière-plan.
  event.respondWith(caches.open(VERSION).then(async (c) => {
    const hit = await c.match(req);
    const net = fetch(req).then((res) => { if (res.ok) c.put(req, res.clone()); return res; }).catch(() => hit);
    return hit ?? net;
  }));
});
