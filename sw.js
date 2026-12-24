// Gegenereerd door tools/maak-sw.py. Maakt de app installeerbaar en laat ze (beperkt) offline werken.
const VERSIE = "bib-b189aa62f0";
const SHELL = ['./', 'app.html', 'index.html', 'manifest.webmanifest', 'super.html', 'voorbeeld-import.csv', 'css/basis.css', 'css/beheer.css', 'css/leerling.css', 'js/aandeslag.js', 'js/app.js', 'js/auth.js', 'js/backup.js', 'js/beheer.js', 'js/beoordelingen.js', 'js/boekcache.js', 'js/boekdetail.js', 'js/boeken.js', 'js/boekform.js', 'js/datums.js', 'js/db-beheer.js', 'js/db-leerlingen.js', 'js/db-onderhoud.js', 'js/db-super.js', 'js/db-uitleen.js', 'js/db.js', 'js/firebase-config.js', 'js/firebase-config.voorbeeld.js', 'js/firebase.js', 'js/gebruikers.js', 'js/herinneringen.js', 'js/hulp.js', 'js/importeren.js', 'js/importleerlingen.js', 'js/isbn.js', 'js/kaartjes.js', 'js/layout.js', 'js/leerling.js', 'js/leerlingen.js', 'js/login.js', 'js/markdown.js', 'js/medium.js', 'js/onderhoud.js', 'js/pdf.js', 'js/pwa.js', 'js/reservaties.js', 'js/scanner.js', 'js/schooljaar-hulp.js', 'js/schooljaar.js', 'js/statistieken.js', 'js/stats.js', 'js/super.js', 'js/uitlenen.js', 'js/util.js', 'js/velden.js', 'vendor/jspdf.umd.min.js', 'vendor/qrcode.js', 'vendor/xlsx.full.min.js', 'vendor/zxing.min.js', 'icons/apple-touch-icon.png', 'icons/favicon-32.png', 'icons/icon-192.png', 'icons/icon-512.png', 'icons/icon-maskable-512.png', 'docs/installatie.md', 'docs/leerkrachten.md', 'docs/leerlingen.md', 'docs/onderhoud.md', 'docs/privacy-gdpr.md', 'docs/regels-controle.md', 'docs/verantwoordelijke.md'];

self.addEventListener("install", (e) => {
  e.waitUntil(caches.open(VERSIE).then(c => Promise.all(SHELL.map(u => c.add(u).catch(() => {})))).then(() => self.skipWaiting()));
});
self.addEventListener("activate", (e) => {
  e.waitUntil(caches.keys().then(ks => Promise.all(ks.filter(k => k !== VERSIE).map(k => caches.delete(k)))).then(() => self.clients.claim()));
});

// Eigen bestanden: eerst het netwerk (zo zie je updates meteen), anders de bewaarde versie.
// vendor/, icons/ en de Firebase-bibliotheek: eerst de bewaarde versie (veranderen niet).
// Alle andere verzoeken (database, aanmelden, covers) gaan ongewijzigd door.
self.addEventListener("fetch", (e) => {
  const r = e.request;
  if (r.method !== "GET") return;
  const u = new URL(r.url);
  const sdk = u.hostname === "www.gstatic.com" && u.pathname.startsWith("/firebasejs/");
  if (u.origin !== self.location.origin && !sdk) return;
  e.respondWith(sdk || /\/(vendor|icons)\//.test(u.pathname) ? cacheEerst(r) : netwerkEerst(r));
});

async function cacheEerst(r) {
  const c = await caches.open(VERSIE);
  const hit = await c.match(r);
  if (hit) return hit;
  const res = await fetch(r);
  if (res.ok) c.put(r, res.clone());
  return res;
}
async function netwerkEerst(r) {
  const c = await caches.open(VERSIE);
  try {
    const res = await fetch(r);
    if (res.ok) c.put(r, res.clone());
    return res;
  } catch (err) {
    const hit = await c.match(r, { ignoreSearch: true }) || (r.mode === "navigate" ? await c.match("index.html") : null);
    return hit || Response.error();
  }
}
