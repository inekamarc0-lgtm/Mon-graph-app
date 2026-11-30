'use strict';
/*
  Service worker – PWA « Terminal graphique ».
  __BUILD__ et __PRECACHE__ sont remplacés par server/static.js à chaque démarrage (commit Render ou date) :
  chaque déploiement = nouveau nom de cache = anciens caches supprimés = mise à jour automatique.
*/
const BUILD = '__BUILD__';
const CACHE = 'gt-' + BUILD;
const PRECACHE = __PRECACHE__;   // liste injectée par server/static.js (tous les fichiers de public/)

self.addEventListener('install', e => {
  e.waitUntil(caches.open(CACHE).then(c => c.addAll(PRECACHE)).then(() => self.skipWaiting()));
});

self.addEventListener('activate', e => {
  e.waitUntil(
    caches.keys()
      .then(keys => Promise.all(keys.filter(k => k.startsWith('gt-') && k !== CACHE).map(k => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', e => {
  const req = e.request, url = new URL(req.url);
  if (req.method !== 'GET' || url.origin !== location.origin) return;
  if (url.pathname.startsWith('/api/')) return;               // données : toujours le réseau, jamais le cache

  if (req.mode === 'navigate' || url.pathname === '/') {      // pages HTML : réseau d'abord
    e.respondWith(
      fetch(req).then(r => { const c = r.clone(); caches.open(CACHE).then(x => x.put('/', c)); return r; })
        .catch(() => caches.match('/'))
    );
    return;
  }
  e.respondWith(                                              // fichiers statiques : cache d'abord
    caches.match(req).then(hit => hit || fetch(req).then(r => {
      if (r.ok) { const c = r.clone(); caches.open(CACHE).then(x => x.put(req, c)); }
      return r;
    }))
  );
});
