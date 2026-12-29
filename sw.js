'use strict';

// Only app files are cached here; the collection itself stays in local storage.
const CACHE = 'postmark-app-v1';
const FILES = [
  './', 'index.html', 'rare.html', 'style.css', 'collection.js', 'app.js', 'rare.js',
  'manifest.webmanifest', 'icons/icon-192.png', 'icons/icon-512.png'
];
const urls = new Set(FILES.map(file => new URL(file, self.registration.scope).href));
const NETWORK_WAIT = 3000;

self.addEventListener('install', event => {
  event.waitUntil(caches.open(CACHE).then(cache => cache.addAll(FILES)).then(() => self.skipWaiting()));
});

self.addEventListener('activate', event => {
  // Other sites can share this origin, so only remove Postmark's own old caches.
  event.waitUntil(caches.keys()
    .then(keys => Promise.all(keys.filter(key => key.startsWith('postmark-app-') && key !== CACHE).map(key => caches.delete(key))))
    .then(() => self.clients.claim()));
});

self.addEventListener('fetch', event => {
  const url = new URL(event.request.url);
  url.search = '';
  url.hash = '';
  if (event.request.method !== 'GET' || !urls.has(url.href)) return;

  // Prefer the latest deployment, but fall back quickly when there is little or no signal.
  const network = fetch(event.request).then(async response => {
    if (response.ok) {
      const copy = response.clone();
      const cache = await caches.open(CACHE);
      await cache.put(url.href, copy).catch(() => {});
    }
    return response;
  });
  event.waitUntil(network.catch(() => {}));
  event.respondWith((async () => {
    const cached = await (await caches.open(CACHE)).match(url.href);
    if (!cached) return network;
    const timeout = new Promise(resolve => setTimeout(resolve, NETWORK_WAIT, cached));
    return Promise.race([network.then(response => response.ok ? response : cached, () => cached), timeout]);
  })());
});
