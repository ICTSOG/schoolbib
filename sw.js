const CACHE_NAME = 'schoolbib-v1';
const ASSETS = [
  './', './index.html', './app.html', './leerling.html',
  './css/style.css', './js/firebase-config.js', './js/auth.js', './js/db.js'
];
self.addEventListener('install', (e) => {
  e.waitUntil(caches.open(CACHE_NAME).then((cache) => cache.addAll(ASSETS)));
});
self.addEventListener('fetch', (e) => {
  e.respondWith(fetch(e.request).catch(() => caches.match(e.request)));
});
