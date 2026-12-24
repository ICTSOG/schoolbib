import { h, norm, uniek, beschikbaar, sterren } from "./util.js";
import { layoutVan } from "./layout.js";
import { MEDIA, ICOON, mediumVan } from "./medium.js";
import { scoreVan } from "./beoordelingen.js";

const STAP = 48;
let waarnemer = null; // IntersectionObserver voor oneindig scrollen
const staat = {
  init: false, zoek: "", medium: "", genre: "", thema: "", niveau: "", standplaats: "",
  beschik: "", minBeoordeling: 0, sorteer: "titel", weergave: "raster", getoond: STAP
};

const plaatshouder = (b) => h("div", { klas: "geen-cover" }, h("span", {}, ICOON[mediumVan(b)]), h("small", {}, b.titel));

// Kleinere coverafbeelding in het raster en de lijst (sneller laden); volledig formaat in het detail.
export function coverKlein(url) {
  return String(url || "").replace(/(covers\.openlibrary\.org\/b\/[^?]*)-L\.jpg/, "$1-M.jpg");
}
export function coverEl(b, klas = "cover") {
  const wrap = h("div", { klas });
  if (b.coverUrl) {
    const src = klas.includes("groot") ? b.coverUrl : coverKlein(b.coverUrl);
    const img = h("img", { src, alt: "", loading: "lazy", decoding: "async", referrerpolicy: "no-referrer" });
    img.onerror = () => { img.remove(); wrap.append(plaatshouder(b)); };
    wrap.append(img);
  } else wrap.append(plaatshouder(b));
  return wrap;
}

export function badge(b) {
  const v = beschikbaar(b), t = b.aantalExemplaren || 0;
  return h("span", { klas: "badge " + (v > 0 ? "ok" : "uit") },
    v > 0 ? (t > 1 ? `${v} van ${t} beschikbaar` : "Beschikbaar") : "Uitgeleend");
}

const nl = (x, y) => String(x || "").localeCompare(String(y || ""), "nl", { sensitivity: "base" });
const sorteerFn = (ctx) => ({
  titel: (a, b) => nl(a.titel, b.titel),
  auteur: (a, b) => nl(a.auteur, b.auteur) || nl(a.titel, b.titel),
  recent: (a, b) => b._ms - a._ms,
  gelezen: (a, b) => (b.aantalUitleningen || 0) - (a.aantalUitleningen || 0) || nl(a.titel, b.titel),
  score: (a, b) => scoreVan(ctx, b).gem - scoreVan(ctx, a).gem || nl(a.titel, b.titel)
});

function gefilterd(ctx, boeken) {
  const woorden = norm(staat.zoek).split(/\s+/).filter(Boolean);
  return boeken.filter(b =>
    woorden.every(w => b._zoek.includes(w)) &&
    (!staat.medium || mediumVan(b) === staat.medium) &&
    (!staat.genre || (b.genres || []).includes(staat.genre)) &&
    (!staat.thema || (b.themas || []).includes(staat.thema)) &&
    (!staat.niveau || b.niveau === staat.niveau) &&
    (!staat.standplaats || b.standplaats === staat.standplaats) &&
    (!staat.beschik || (staat.beschik === "beschikbaar" ? beschikbaar(b) > 0 : beschikbaar(b) <= 0)) &&
    scoreVan(ctx, b).gem >= Number(staat.minBeoordeling || 0)
  ).sort(sorteerFn(ctx)[staat.sorteer] || sorteerFn(ctx).titel);
}

export function renderOverzicht(root, ctx) {
  const layout = layoutVan(ctx.school);
  const kind = ctx.profiel.rol === "leerling"; // kindweergave: enkel zoeken en kijken
  if (!staat.init) { staat.sorteer = layout.sortering; staat.init = true; }
  const lijstWaarden = (veld) => uniek(ctx.boeken.flatMap(b => [].concat(b[veld] ?? [])).filter(Boolean)).sort((x, y) => nl(x, y));
  const resultaten = h("div", { klas: "resultaten" });
  const teller = h("div", { klas: "teller", "aria-live": "polite" });

  const zoek = h("input", {
    type: "search", klas: "zoek", waarde: staat.zoek,
    placeholder: "🔍 Zoek op titel, auteur, ISBN, thema…", "aria-label": "Zoeken"
  });
  let timer;
  zoek.addEventListener("input", () => {
    clearTimeout(timer);
    timer = setTimeout(() => { staat.zoek = zoek.value; staat.getoond = STAP; toon(); }, 150);
  });

  const select = (sleutel, label, veld, opties) => layout.filters[sleutel] === false ? null : h("label", { klas: "filter" }, label,
    h("select", { onchange: (e) => { staat[veld] = e.target.value; staat.getoond = STAP; toon(); } },
      h("option", { value: "" }, "Alle"),
      opties.map(([waarde, tekst]) => h("option", { value: waarde, selected: String(staat[veld]) === String(waarde) }, tekst))));
  const eenvoudig = (l) => l.map(x => [x, x]);

  const filters = h("details", { klas: "filters", open: window.innerWidth > 760 },
    h("summary", {}, "Filters"),
    h("div", { klas: "filterraster" },
      select("medium", "Medium", "medium", MEDIA.map(m => [m, `${ICOON[m]} ${m}`])),
      select("genre", "Genre", "genre", eenvoudig(lijstWaarden("genres"))),
      select("thema", "Thema", "thema", eenvoudig(lijstWaarden("themas"))),
      select("niveau", "Leesniveau", "niveau", eenvoudig(lijstWaarden("niveau"))),
      select("standplaats", "Standplaats", "standplaats", eenvoudig(lijstWaarden("standplaats"))),
      select("beschik", "Beschikbaarheid", "beschik", [["beschikbaar", "Beschikbaar"], ["uitgeleend", "Uitgeleend"]]),
      select("beoordeling", "Beoordeling", "minBeoordeling", [[3, "★★★ of meer"], [4, "★★★★ of meer"], [5, "★★★★★"]])),
    h("button", { klas: "knop licht klein", type: "button", onclick: () => {
      Object.assign(staat, { medium: "", genre: "", thema: "", niveau: "", standplaats: "", beschik: "", minBeoordeling: 0, getoond: STAP });
      root.replaceChildren(); renderOverzicht(root, ctx);
    } }, "Filters wissen"));

  const SORT = [["titel", "Titel"], ["auteur", "Auteur"], ["recent", "Recent toegevoegd"], ["gelezen", "Meest gelezen"], ["score", "Beste beoordeling"]];
  const sorteer = h("label", { klas: "filter" }, "Sorteren",
    h("select", { onchange: (e) => { staat.sorteer = e.target.value; toon(); } },
      SORT.map(([v, t]) => h("option", { value: v, selected: staat.sorteer === v }, t))));

  const zet = (w) => { staat.weergave = w; toon(); };
  const knopRaster = h("button", { type: "button", "aria-label": "Rasterweergave", onclick: () => zet("raster") }, "▦");
  const knopLijst = h("button", { type: "button", "aria-label": "Lijstweergave", onclick: () => zet("lijst") }, "☰");
  const toggle = h("div", { klas: "toggle" }, knopRaster, knopLijst);

  root.append(kind ? h("div", { klas: "balk een" }, zoek) : h("div", { klas: "balk" }, zoek, sorteer, toggle), kind ? null : filters, teller, resultaten);
  if (kind) staat.weergave = "raster";

  const sterRegel = (b) => { const sc = scoreVan(ctx, b); return sc.gem > 0 ? h("span", { klas: "sterren klein" }, sterren(sc.gem)) : null; };

  const kaart = (b) => h("a", { klas: "boekkaart", href: `#/boek/${b.id}` }, coverEl(b), badge(b),
    h("strong", {}, b.titel), h("span", { klas: "sub" }, b.auteur || ""),
    mediumVan(b) !== "Boek" && h("span", { klas: "mediumtag" }, `${ICOON[mediumVan(b)]} ${mediumVan(b)}`), sterRegel(b));
  const rij = (b) => h("tr", { onclick: () => { location.hash = `#/boek/${b.id}`; } },
    h("td", {}, coverEl(b, "cover mini")), h("td", {}, h("a", { href: `#/boek/${b.id}` }, b.titel), " ", sterRegel(b)),
    h("td", {}, b.auteur || ""), h("td", {}, `${ICOON[mediumVan(b)]} ${mediumVan(b)}`), h("td", {}, b.niveau || ""), h("td", {}, b.standplaats || ""), h("td", {}, badge(b)));

  let huidige = [], aantal = 0, container = null, sentinel = null;
  if (waarnemer) waarnemer.disconnect();
  waarnemer = "IntersectionObserver" in window
    ? new IntersectionObserver((es) => { if (es.some(e => e.isIntersecting)) meer(); }, { rootMargin: "600px" }) : null;

  function voegToe(n) {
    const deel = huidige.slice(aantal, aantal + n);
    aantal += deel.length;
    deel.forEach(b => container.append(staat.weergave === "raster" ? kaart(b) : rij(b)));
  }
  function plaatsSentinel() {
    if (sentinel) sentinel.remove();
    sentinel = null;
    if (aantal >= huidige.length) return;
    sentinel = h("div", { klas: "sentinel" }, h("button", { klas: "knop licht", type: "button", onclick: meer }, `Toon meer (nog ${huidige.length - aantal})`));
    resultaten.append(sentinel);
    if (waarnemer) waarnemer.observe(sentinel);
  }
  function meer() { if (waarnemer) waarnemer.disconnect(); voegToe(STAP); plaatsSentinel(); }

  function toon() {
    if (waarnemer) waarnemer.disconnect();
    knopRaster.className = staat.weergave === "raster" ? "actief" : "";
    knopLijst.className = staat.weergave === "lijst" ? "actief" : "";
    huidige = gefilterd(ctx, ctx.boeken); aantal = 0;
    teller.textContent = `${huidige.length} van ${ctx.boeken.length} boeken`;
    resultaten.replaceChildren();
    if (!ctx.boeken.length) {
      resultaten.append(h("div", { klas: "leeg" }, h("p", {}, "📚 De bibliotheek is nog leeg."),
        ctx.personeel && h("a", { klas: "knop", href: "#/boek/nieuw" }, "➕ Voeg het eerste boek toe"),
        ctx.beheerder && h("p", { klas: "hint" }, "Nieuw? Kijk onder Meer → Beheer → “Aan de slag”.")));
      return;
    }
    if (!huidige.length) { resultaten.append(h("div", { klas: "leeg" }, h("p", {}, "🤔 Geen boeken gevonden. Probeer andere woorden of wis de filters."))); return; }
    if (staat.weergave === "raster") {
      const vast = layout.kolommen > 0 && window.innerWidth > 700 ? `grid-template-columns: repeat(${layout.kolommen}, minmax(0, 1fr))` : null;
      container = h("div", { klas: "raster", style: vast });
      resultaten.append(container);
    } else {
      container = h("tbody", {});
      resultaten.append(h("div", { klas: "scroll" }, h("table", { klas: "lijst" },
        h("thead", {}, h("tr", {}, ["", "Titel", "Auteur", "Medium", "Niveau", "Standplaats", "Beschikbaar"].map(t => h("th", {}, t)))), container)));
    }
    voegToe(STAP);
    plaatsSentinel();
  }
  toon();
}
