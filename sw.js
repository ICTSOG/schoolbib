const CACHE_NAME = 'schoolbib-v1';
const STATIC_ASSETS = [
  './',
  './index.html',
  './app.html',
  './leerling.html',
  './manifest.json',
  './css/style.css',
  './js/firebase-config.js',
  './js/auth.js',
  './js/db.js',
  './js/app.js',
  './js/isbn-lookup.js',
  './js/import-excel.js',
  './js/ui-uitlenen.js',
  './js/ui-leerlingen.js',
  './js/ui-herinneringen.js',
  './js/ui-statistieken.js',
  './js/ui-beheer.js',
  './js/ui-superadmin.js',
  './js/ux-helpers.js'
];

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(CACHE_NAME).then((cache) => cache.addAll(STATIC_ASSETS))
  );
  self.skipWaiting();
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys().then((keys) =>
      Promise.all(keys.filter((k) => k !== CACHE_NAME).map((k) => caches.delete(k)))
    )
  );
  self.clients.claim();
});

self.addEventListener('fetch', (event) => {
  const url = event.request.url;
  // Firebase, ISBN-API's en niet-GET verzoeken altijd rechtstreeks via het netwerk
  if (
    event.request.method !== 'GET' ||
    url.includes('firestore.googleapis.com') ||
    url.includes('identitytoolkit.googleapis.com') ||
    url.includes('openlibrary.org') ||
    url.includes('googleapis.com/books')
  ) {
    return;
  }

  // Network-first met cache fallback voor lokale bestanden
  event.respondWith(
    fetch(event.request)
      .then((res) => {
        if (res && res.status === 200 && res.type === 'basic') {
          const clone = res.clone();
          caches.open(CACHE_NAME).then((cache) => cache.put(event.request, clone));
        }
        return res;
      })
      .catch(() => caches.match(event.request))
  );
});
