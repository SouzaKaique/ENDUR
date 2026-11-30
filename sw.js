/*
 * ENDUR — service worker (cache-first)
 * IMPORTANTE: sempre que mudar QUALQUER arquivo do app, suba a versão abaixo
 * (endur-v1 → endur-v2 → ...). É isso que faz o iPhone baixar a atualização.
 */
const CACHE_NAME = 'endur-v5';

const ASSETS = [
  './',
  './index.html',
  './css/styles.css',
  './js/icons.js',
  './js/data.js',
  './js/parser.js',
  './js/share.js',
  './js/app.js',
  './manifest.webmanifest',
  './icons/icon.svg',
  './apple-touch-icon.png',
  './icons/apple-touch-icon.png',
  './icons/icon-192.png',
  './icons/icon-512.png',
  './icons/icon-maskable-512.png'
];

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(CACHE_NAME)
      .then((cache) => cache.addAll(ASSETS))
      .then(() => self.skipWaiting())
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(
        keys.filter((key) => key !== CACHE_NAME).map((key) => caches.delete(key))
      ))
      .then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', (event) => {
  const req = event.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  if (url.origin !== self.location.origin) return;

  event.respondWith(
    caches.match(req, { ignoreSearch: true }).then((cached) => {
      if (cached) return cached;
      return fetch(req).then((res) => {
        // guarda novos arquivos do próprio app no cache
        if (res && res.ok && res.type === 'basic') {
          const copy = res.clone();
          caches.open(CACHE_NAME).then((cache) => cache.put(req, copy));
        }
        return res;
      }).catch(() => {
        // offline e sem cache: para navegação, devolve a página principal
        if (req.mode === 'navigate') return caches.match('./index.html');
        return Response.error();
      });
    })
  );
});
