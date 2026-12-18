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

export const norm = (s) => String(s ?? "").toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "");
export const splitLijst = (s) => [...new Set(String(s ?? "").split(/[,;\n]/).map(x => x.trim()).filter(Boolean))];
export const uniek = (a) => [...new Set(a)];
export const slug = (s) => norm(s).replace(/[^a-z0-9]+/g, "_").replace(/^_+|_+$/g, "") || "veld";
export const sterren = (n) => "★".repeat(Math.round(n || 0)) + "☆".repeat(5 - Math.round(n || 0));
export const beschikbaar = (b) => (b.aantalExemplaren || 0) - (b.aantalUitgeleend || 0) - (b.aantalKlaar || 0);

export function foutTekst(e) {
  const c = e?.code || "";
  if (c.includes("permission-denied")) return "Dit mag je niet doen (geen toegang).";
  if (c.includes("unavailable") || c.includes("network")) return "Geen verbinding. Controleer je internet.";
  return e?.message || "Er ging iets mis.";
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
