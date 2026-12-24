// Kleine hulpfuncties. h() bouwt HTML-elementen veilig (geen innerHTML met gebruikersdata).
export function h(tag, attrs = {}, ...kinderen) {
  const el = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs || {})) {
    if (v === false || v == null) continue;
    if (k === "klas") el.className = v;
    else if (k === "waarde") el.value = v;
    else if (k.startsWith("on")) el.addEventListener(k.slice(2), v);
    else if (typeof v === "boolean") el[k] = v;
    else el.setAttribute(k, v);
  }
  for (const kind of kinderen.flat(Infinity)) {
    if (kind == null || kind === false) continue;
    el.append(kind.nodeType ? kind : document.createTextNode(String(kind)));
  }
  return el;
}

// De ingebouwde append/prepend/replaceChildren begrijpen geen lijsten of lege waarden (null, false):
// ze zouden er de tekst "[object HTMLElement]" van maken. Deze versie schikt dat voor de hele app.
if (typeof Element !== "undefined") {
  for (const naam of ["append", "prepend", "replaceChildren"]) {
    const orig = Element.prototype[naam];
    Element.prototype[naam] = function (...args) { return orig.apply(this, args.flat(Infinity).filter(x => x != null && x !== false)); };
  }
}

export const norm = (s) => String(s ?? "").toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "");
export const splitLijst = (s) => [...new Set(String(s ?? "").split(/[,;\n]/).map(x => x.trim()).filter(Boolean))];
export const uniek = (a) => [...new Set(a)];
export const slug = (s) => norm(s).replace(/[^a-z0-9]+/g, "_").replace(/^_+|_+$/g, "") || "veld";
export const sterren = (n) => "★".repeat(Math.round(n || 0)) + "☆".repeat(5 - Math.round(n || 0));
export const beschikbaar = (b) => (b.aantalExemplaren || 0) - (b.aantalUitgeleend || 0) - (b.aantalKlaar || 0);

export function foutTekst(e) {
  const c = String(e?.code || "");
  const offline = typeof navigator !== "undefined" && navigator.onLine === false;
  if (c.includes("permission-denied")) return "Dit mag je niet doen, of de school is niet actief.";
  if (c.includes("unavailable") || c.includes("network") || offline) return "Geen verbinding. Controleer je internet en probeer opnieuw.";
  if (c.includes("resource-exhausted")) return "De gratis dagelijkse limiet van de database is bereikt. Probeer morgen opnieuw of vraag de beheerder om het gebruik te bekijken.";
  if (c.includes("unauthenticated")) return "Je bent afgemeld. Meld je opnieuw aan.";
  if (c.includes("not-found")) return "Dit bestaat niet (meer).";
  if (c.includes("deadline-exceeded") || c.includes("aborted")) return "Dat duurde te lang. Probeer het nog eens.";
  if (c.includes("failed-precondition")) return "Een eenmalige instelling ontbreekt in Firebase (een index). Zie de installatiehandleiding, onderdeel “Indexen”.";
  if (c.includes("too-many-requests")) return "Te veel pogingen. Wacht even en probeer later opnieuw.";
  if (c) return "Er ging iets mis. Probeer het opnieuw. Blijft het gebeuren? Vernieuw de pagina.";
  return e?.message || "Er ging iets mis. Probeer het opnieuw.";
}

export function melding(tekst, type = "ok") {
  let d = document.getElementById("toast");
  if (!d) { d = h("div", { id: "toast", role: "status" }); document.body.append(d); }
  d.textContent = tekst;
  d.className = "toast " + type;
  clearTimeout(melding.t);
  melding.t = setTimeout(() => { d.className = "toast weg"; }, 4500);
}

export const tijdMs = (t) => t?.toMillis?.() ?? 0;
export function datumTekst(t) {
  const d = t?.toDate ? t.toDate() : t instanceof Date ? t : null;
  return d ? d.toLocaleDateString("nl-BE", { day: "numeric", month: "short", year: "numeric" }) : "";
}
export const teLaat = (l) => l.status === "uit" && tijdMs(l.vervaldatum) > 0 && tijdMs(l.vervaldatum) < Date.now();

export function laadScript(url, klaar) {
  return new Promise((ok, mis) => {
    if (klaar()) return ok();
    const s = document.createElement("script");
    s.src = url; s.onload = ok;
    s.onerror = () => mis(new Error("Een onderdeel kon niet geladen worden. Controleer je internet."));
    document.head.appendChild(s);
  });
}

export function schooljaarVan(d) {
  const y = d.getFullYear();
  return d.getMonth() >= 8 ? `${y}-${y + 1}` : `${y - 1}-${y}`;
}
export function naarSimpel(v) {
  if (v == null) return v;
  if (typeof v.toDate === "function") return v.toDate().toISOString();
  if (Array.isArray(v)) return v.map(naarSimpel);
  if (typeof v === "object") return Object.fromEntries(Object.entries(v).map(([k, x]) => [k, naarSimpel(x)]));
  return v;
}
export function bewaarBestand(naam, inhoud, type) {
  const a = h("a", { href: URL.createObjectURL(new Blob([inhoud], { type })), download: naam });
  document.body.append(a); a.click();
  setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 1500);
}
export async function laadXLSX() {
  await laadScript("vendor/xlsx.full.min.js", () => window.XLSX);
  return window.XLSX;
}

// Eenvoudig venster (sluit met knop, klik naast het venster of Escape).
export function venster(titel, ...inhoud) {
  const sluit = () => { overlay.remove(); document.removeEventListener("keydown", toets); };
  const toets = (e) => { if (e.key === "Escape") sluit(); };
  const overlay = h("div", { klas: "overlay", onclick: (e) => { if (e.target === overlay) sluit(); } },
    h("div", { klas: "dialoog", role: "dialog", "aria-label": titel }, h("h2", {}, titel), inhoud,
      h("button", { klas: "knop licht", type: "button", onclick: sluit }, "Sluiten")));
  document.addEventListener("keydown", toets);
  document.body.append(overlay);
  return { sluit, element: overlay };
}
