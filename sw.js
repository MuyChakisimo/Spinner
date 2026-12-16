// Offline support. Network first (so updates show up right away), cached copy when offline.
// Bump VERSION when files are renamed or removed.

const VERSION = 'ratwheel-v4';
const SHELL = [
  './',
  'index.html',
  'manifest.webmanifest',
  'src/style.css',
  'src/app.js',
  'src/audio.js',
  'src/editor.js',
  'src/engine.js',
  'src/model.js',
  'src/mode-dart.js',
  'src/mode-roulette.js',
  'src/mode-spin.js',
  'src/panels.js',
  'src/rng.js',
  'src/screen-lock.js',
  'src/stage.js',
  'src/store.js',
  'src/util.js',
  'src/wheel-render.js',
  'src/icons/icon.svg',
  'src/icons/icon-192.png',
  'src/icons/icon-512.png',
];

self.addEventListener('install', (e) => {
  e.waitUntil(caches.open(VERSION).then((c) => c.addAll(SHELL)).then(() => self.skipWaiting()));
});

self.addEventListener('activate', (e) => {
  e.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(keys.filter((k) => k !== VERSION).map((k) => caches.delete(k))))
      .then(() => self.clients.claim()),
  );
});

self.addEventListener('fetch', (e) => {
  if (e.request.method !== 'GET' || new URL(e.request.url).origin !== location.origin) return;
  e.respondWith(
    fetch(e.request)
      .then((res) => {
        const copy = res.clone();
        caches.open(VERSION).then((c) => c.put(e.request, copy));
        return res;
      })
      .catch(() => caches.match(e.request, { ignoreSearch: true })),
  );
});
