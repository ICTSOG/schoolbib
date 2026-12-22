#!/usr/bin/env python3
"""Maakt sw.js met de lijst van alle bestanden van de app (uitvoeren na elke wijziging aan de bestanden)."""
import hashlib, os
root = os.path.join(os.path.dirname(os.path.abspath(__file__)), "..")
os.chdir(root)
uitgesloten = {"sw.js", "firestore.rules", "firestore.indexes.json"}
bestanden = []
for map_ in [".", "css", "js", "vendor", "icons", "docs"]:
    for f in sorted(os.listdir(map_)):
        pad = os.path.normpath(os.path.join(map_, f)).replace("\\", "/")
        if os.path.isfile(pad) and pad not in uitgesloten and not pad.endswith((".py", ".md")) or (map_ == "docs" and pad.endswith(".md")):
            if pad not in uitgesloten and not pad.startswith("tools/"): bestanden.append(pad)
h = hashlib.sha1()
for b in bestanden:
    if os.path.exists(b): h.update(open(b, "rb").read())
versie = "bib-" + h.hexdigest()[:10]
shell = ["./"] + bestanden
sw = f'''// Gegenereerd door tools/maak-sw.py. Maakt de app installeerbaar en laat ze (beperkt) offline werken.
const VERSIE = "{versie}";
const SHELL = {shell!r};

self.addEventListener("install", (e) => {{
  e.waitUntil(caches.open(VERSIE).then(c => Promise.all(SHELL.map(u => c.add(u).catch(() => {{}})))).then(() => self.skipWaiting()));
}});
self.addEventListener("activate", (e) => {{
  e.waitUntil(caches.keys().then(ks => Promise.all(ks.filter(k => k !== VERSIE).map(k => caches.delete(k)))).then(() => self.clients.claim()));
}});

// Eigen bestanden: eerst het netwerk (zo zie je updates meteen), anders de bewaarde versie.
// vendor/, icons/ en de Firebase-bibliotheek: eerst de bewaarde versie (veranderen niet).
// Alle andere verzoeken (database, aanmelden, covers) gaan ongewijzigd door.
self.addEventListener("fetch", (e) => {{
  const r = e.request;
  if (r.method !== "GET") return;
  const u = new URL(r.url);
  const sdk = u.hostname === "www.gstatic.com" && u.pathname.startsWith("/firebasejs/");
  if (u.origin !== self.location.origin && !sdk) return;
  e.respondWith(sdk || /\\/(vendor|icons)\\//.test(u.pathname) ? cacheEerst(r) : netwerkEerst(r));
}});

async function cacheEerst(r) {{
  const c = await caches.open(VERSIE);
  const hit = await c.match(r);
  if (hit) return hit;
  const res = await fetch(r);
  if (res.ok) c.put(r, res.clone());
  return res;
}}
async function netwerkEerst(r) {{
  const c = await caches.open(VERSIE);
  try {{
    const res = await fetch(r);
    if (res.ok) c.put(r, res.clone());
    return res;
  }} catch (err) {{
    const hit = await c.match(r, {{ ignoreSearch: true }}) || (r.mode === "navigate" ? await c.match("index.html") : null);
    return hit || Response.error();
  }}
}}
'''
open("sw.js", "w").write(sw)
print(versie, len(shell), "bestanden in de lijst")
