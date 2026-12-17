import { h, norm, uniek, beschikbaar, sterren, melding, foutTekst } from "./util.js";
import { laadNotitie, laadExemplarenVoorBoek, verwijderBoek } from "./db.js";

const STAP = 60;
const staat = {
  zoek: "", genre: "", thema: "", niveau: "", standplaats: "",
  beschik: "", minBeoordeling: 0, sorteer: "titel", weergave: "raster", getoond: STAP
};

const plaatshouder = (b) => h("div", { klas: "geen-cover" }, h("span", {}, "📖"), h("small", {}, b.titel));

export function coverEl(b, klas = "cover") {
  const wrap = h("div", { klas });
  if (b.coverUrl) {
    const img = h("img", { src: b.coverUrl, alt: "", loading: "lazy", referrerpolicy: "no-referrer" });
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
const SORTEER = {
  titel: (a, b) => nl(a.titel, b.titel),
  auteur: (a, b) => nl(a.auteur, b.auteur) || nl(a.titel, b.titel),
  recent: (a, b) => b._ms - a._ms,
  gelezen: (a, b) => (b.aantalUitleningen || 0) - (a.aantalUitleningen || 0) || nl(a.titel, b.titel)
};

function gefilterd(boeken) {
  const woorden = norm(staat.zoek).split(/\s+/).filter(Boolean);
  return boeken.filter(b =>
    woorden.every(w => b._zoek.includes(w)) &&
    (!staat.genre || (b.genres || []).includes(staat.genre)) &&
    (!staat.thema || (b.themas || []).includes(staat.thema)) &&
    (!staat.niveau || b.niveau === staat.niveau) &&
    (!staat.standplaats || b.standplaats === staat.standplaats) &&
    (!staat.beschik || (staat.beschik === "beschikbaar" ? beschikbaar(b) > 0 : beschikbaar(b) <= 0)) &&
    (b.beoordeling || 0) >= staat.minBeoordeling
  ).sort(SORTEER[staat.sorteer]);
}

export function renderOverzicht(root, ctx) {
  const lijstWaarden = (veld) => uniek(ctx.boeken.flatMap(b => [].concat(b[veld] ?? [])).filter(Boolean))
    .sort((x, y) => nl(x, y));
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

  const select = (label, veld, opties) => h("label", { klas: "filter" }, label,
    h("select", { onchange: (e) => { staat[veld] = e.target.value; staat.getoond = STAP; toon(); } },
      h("option", { value: "" }, "Alle"),
      opties.map(([waarde, tekst]) => h("option", { value: waarde, selected: String(staat[veld]) === String(waarde) }, tekst))));
  const eenvoudig = (l) => l.map(x => [x, x]);

  const filters = h("details", { klas: "filters", open: window.innerWidth > 760 },
    h("summary", {}, "Filters"),
    h("div", { klas: "filterraster" },
      select("Genre", "genre", eenvoudig(lijstWaarden("genres"))),
      select("Thema", "thema", eenvoudig(lijstWaarden("themas"))),
      select("Leesniveau", "niveau", eenvoudig(lijstWaarden("niveau"))),
      select("Standplaats", "standplaats", eenvoudig(lijstWaarden("standplaats"))),
      select("Beschikbaarheid", "beschik", [["beschikbaar", "Beschikbaar"], ["uitgeleend", "Uitgeleend"]]),
      select("Beoordeling", "minBeoordeling", [[3, "★★★ of meer"], [4, "★★★★ of meer"], [5, "★★★★★"]])),
    h("button", { klas: "knop licht klein", type: "button", onclick: () => {
      Object.assign(staat, { genre: "", thema: "", niveau: "", standplaats: "", beschik: "", minBeoordeling: 0, getoond: STAP });
      root.replaceChildren(); renderOverzicht(root, ctx);
    } }, "Filters wissen"));

  const sorteer = h("label", { klas: "filter" }, "Sorteren",
    h("select", { onchange: (e) => { staat.sorteer = e.target.value; toon(); } },
      [["titel", "Titel"], ["auteur", "Auteur"], ["recent", "Recent toegevoegd"], ["gelezen", "Meest gelezen"]]
        .map(([v, t]) => h("option", { value: v, selected: staat.sorteer === v }, t))));

  const knopRaster = h("button", { type: "button", "aria-label": "Rasterweergave", onclick: () => zet("raster") }, "▦");
  const knopLijst = h("button", { type: "button", "aria-label": "Lijstweergave", onclick: () => zet("lijst") }, "☰");
  const zet = (w) => { staat.weergave = w; toon(); };
  const toggle = h("div", { klas: "toggle" }, knopRaster, knopLijst);

  root.append(h("div", { klas: "balk" }, zoek, sorteer, toggle), filters, teller, resultaten);

  function raster(deel) {
    return h("div", { klas: "raster" }, deel.map(b =>
      h("a", { klas: "boekkaart", href: `#/boek/${b.id}` }, coverEl(b), badge(b),
        h("strong", {}, b.titel), h("span", { klas: "sub" }, b.auteur || ""))));
  }
  function tabel(deel) {
    return h("div", { klas: "scroll" }, h("table", { klas: "lijst" },
      h("thead", {}, h("tr", {}, ["", "Titel", "Auteur", "Niveau", "Standplaats", "Beschikbaar"].map(t => h("th", {}, t)))),
      h("tbody", {}, deel.map(b => h("tr", { onclick: () => { location.hash = `#/boek/${b.id}`; } },
        h("td", {}, coverEl(b, "cover mini")),
        h("td", {}, h("a", { href: `#/boek/${b.id}` }, b.titel)),
        h("td", {}, b.auteur || ""), h("td", {}, b.niveau || ""), h("td", {}, b.standplaats || ""),
        h("td", {}, badge(b)))))));
  }

  function toon() {
    knopRaster.className = staat.weergave === "raster" ? "actief" : "";
    knopLijst.className = staat.weergave === "lijst" ? "actief" : "";
    const lijst = gefilterd(ctx.boeken);
    teller.textContent = `${lijst.length} van ${ctx.boeken.length} boeken`;
    resultaten.replaceChildren();
    if (!ctx.boeken.length) {
      resultaten.append(h("div", { klas: "leeg" }, h("p", {}, "📚 De bibliotheek is nog leeg."),
        ctx.personeel && h("a", { klas: "knop", href: "#/boek/nieuw" }, "➕ Voeg het eerste boek toe")));
      return;
    }
    if (!lijst.length) { resultaten.append(h("div", { klas: "leeg" }, h("p", {}, "🤔 Geen boeken gevonden. Probeer andere woorden of wis de filters."))); return; }
    const deel = lijst.slice(0, staat.getoond);
    resultaten.append(staat.weergave === "raster" ? raster(deel) : tabel(deel));
    if (lijst.length > deel.length)
      resultaten.append(h("button", { klas: "knop licht", type: "button", onclick: () => { staat.getoond += STAP; toon(); } },
        `Toon meer (nog ${lijst.length - deel.length})`));
  }
  toon();
}

const toonWaarde = (w) => typeof w === "boolean" ? (w ? "Ja" : "Nee") : w;

export function renderDetail(root, ctx, id) {
  const b = ctx.boeken.find(x => x.id === id);
  if (!b) {
    root.append(h("p", {}, "Dit boek bestaat niet (meer). ", h("a", { href: "#/boeken" }, "Terug naar alle boeken")));
    return;
  }
  const leeg = (w) => w === undefined || w === null || w === "" || (Array.isArray(w) && !w.length);
  const rij = (l, w) => leeg(w) ? null : h("div", { klas: "info-rij" }, h("dt", {}, l), h("dd", {}, Array.isArray(w) ? w.join(", ") : toonWaarde(w)));

  const notBox = h("p", { klas: "notitie" }, "…");
  const exBox = h("div", {}, h("p", {}, "Laden…"));
  if (ctx.personeel) {
    laadNotitie(id).then(t => { notBox.textContent = t || "Geen notities."; });
    laadExemplarenVoorBoek(ctx.profiel, id).then(l => {
      exBox.replaceChildren(h("ul", { klas: "exlijst" }, l.map(e => h("li", {}, h("code", {}, e.barcode), ` — ${e.status}`))));
    }).catch(e => { exBox.textContent = foutTekst(e); });
  }

  const verwijder = async () => {
    if (!confirm(`Ben je zeker dat je “${b.titel}” wilt verwijderen?\nAlle ${b.aantalExemplaren} exemplaren verdwijnen ook.`)) return;
    try {
      await verwijderBoek(ctx.profiel, b);
      ctx.boeken = ctx.boeken.filter(x => x.id !== id);
      melding("Boek verwijderd.");
      location.hash = "#/boeken";
    } catch (e) { melding(foutTekst(e), "fout"); }
  };

  root.append(
    h("a", { klas: "terug", href: "#/boeken" }, "← Alle boeken"),
    h("article", { klas: "detail" },
      h("div", { klas: "detail-cover" }, coverEl(b, "cover groot"), badge(b)),
      h("div", { klas: "detail-info" },
        h("h1", {}, b.titel),
        b.auteur && h("p", { klas: "auteur" }, b.auteur),
        h("p", { klas: "sterren", title: "Beoordeling" }, b.beoordeling ? sterren(b.beoordeling) : "Nog geen beoordeling"),
        b.samenvatting && h("p", { klas: "samenvatting" }, b.samenvatting),
        h("dl", { klas: "info" },
          rij("ISBN", b.isbn), rij("Uitgever", b.uitgever), rij("Leesniveau", b.niveau),
          rij("Genre", b.genres), rij("Thema", b.themas), rij("Trefwoorden", b.trefwoorden),
          rij("Standplaats", b.standplaats),
          rij("Exemplaren", `${beschikbaar(b)} beschikbaar van ${b.aantalExemplaren || 0}`),
          (ctx.school.velden || []).map(v => rij(v.label, b.extra?.[v.sleutel]))),
        ctx.personeel && h("section", {}, h("h2", {}, "Eigen notities"), notBox,
          h("h2", {}, "Exemplaren"), exBox,
          h("div", { klas: "acties" },
            h("a", { klas: "knop", href: `#/boek/${id}/bewerk` }, "✏️ Bewerken"),
            h("button", { klas: "knop gevaar", type: "button", onclick: verwijder }, "🗑️ Verwijderen"))))));
}
