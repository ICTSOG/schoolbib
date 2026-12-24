import { h, splitLijst, uniek, melding, foutTekst } from "./util.js";
import { schoonIsbn, isbnGeldig, naarIsbn13, zoekIsbn, zoekLinks } from "./isbn.js";
import { googleBooksKey } from "./firebase.js";
import { MEDIA, ICOON, heeftIsbn, mediumVan } from "./medium.js";
import { scanDialoog } from "./scanner.js";
import { bewaarBoek, laadBoek, laadNotitie } from "./db.js";
import { coverEl } from "./boeken.js";

const AVI = ["AVI-Start", "AVI-M3", "AVI-E3", "AVI-M4", "AVI-E4", "AVI-M5", "AVI-E5", "AVI-Plus"];

export async function renderForm(root, ctx, id) {
  const bestaand = id ? ctx.boeken.find(b => b.id === id) : null;
  if (id && !bestaand) throw new Error("Boek niet gevonden.");
  const notitie = bestaand ? await laadNotitie(id) : "";
  const v = bestaand || {};
  const extraWaarden = v.extra || {};
  const f = {};
  const waarschuwing = h("div", {});
  const status = h("small", { klas: "status" });
  const zoekBox = h("div", {});
  const coverBox = h("div", { klas: "cover-voorbeeld" });

  const waarden = (veld) => uniek(ctx.boeken.flatMap(b => [].concat(b[veld] ?? [])).filter(Boolean)).sort();
  const rijVeld = (label, el, hint) => h("div", { klas: "formrij" }, h("label", {}, label, el), hint && h("small", {}, hint));
  const tekst = (naam, waarde, extra = {}) => (f[naam] = h("input", { type: "text", waarde: waarde ?? "", ...extra }));

  const datalist = (idNaam, lijst) => h("datalist", { id: idNaam }, lijst.map(x => h("option", { value: x })));
  function chips(input, lijst) {
    const w = h("div", { klas: "chips" });
    lijst.slice(0, 14).forEach(x => w.append(h("button", { type: "button", klas: "chip", onclick: () => {
      const nu = splitLijst(input.value);
      if (!nu.includes(x)) input.value = [...nu, x].join(", ");
    } }, "+ " + x)));
    return w;
  }

  function vul(el, waarde) { if (waarde && !el.value.trim()) el.value = waarde; }
  function toonCover() {
    coverBox.replaceChildren();
    const url = f.coverUrl.value.trim();
    if (/^https:\/\//i.test(url)) coverBox.append(coverEl({ coverUrl: url, titel: f.titel.value || "Cover" }, "cover groot"));
  }

  async function zoek(tekstIsbn) {
    const schoon = schoonIsbn(tekstIsbn);
    if (!isbnGeldig(schoon)) { melding("Dit ISBN klopt niet. Controleer de cijfers.", "fout"); return; }
    const isbn13 = naarIsbn13(schoon);
    f.isbn.value = isbn13;
    waarschuwing.replaceChildren();
    const dubbel = ctx.boeken.find(b => b.isbn === isbn13 && b.id !== id);
    if (dubbel) waarschuwing.append(h("div", { klas: "melding waarschuwing" }, "Dit boek staat al in de bibliotheek: ",
      h("a", { href: `#/boek/${dubbel.id}` }, dubbel.titel), ". Nog een exemplaar erbij? Open dat boek en verhoog het aantal exemplaren."));
    status.textContent = "Even zoeken bij Google Books en Open Library…";
    zoekBox.replaceChildren();
    const g = await zoekIsbn(isbn13, { googleSleutel: googleBooksKey });
    const probleem = g.mislukt.length ? ` Probleem bij: ${g.mislukt.join(", ")}. Probeer later opnieuw.` : "";
    const links = () => zoekBox.append(h("div", { klas: "chips" }, zoekLinks(isbn13).map(([naam, url]) =>
      h("a", { klas: "chip", href: url, target: "_blank", rel: "noopener noreferrer" }, `${naam} ↗`))),
      h("small", {}, "Deze websites openen in een nieuw tabblad. Kopieer de gegevens zelf over."));
    if (g.leeg) {
      status.textContent = `Niets gevonden bij ${g.geprobeerd.join(" en ")}.${probleem} Vul de gegevens zelf in of zoek verder:`;
      links();
      return;
    }
    vul(f.titel, g.titel); vul(f.auteur, g.auteur); vul(f.uitgever, g.uitgever);
    vul(f.samenvatting, g.samenvatting); vul(f.coverUrl, g.coverUrl); vul(f.paginas, g.paginas); vul(f.publicatieDatum, g.publicatieDatum);
    const mist = [["titel", "titel"], ["auteur", "auteur"], ["uitgever", "uitgever"], ["samenvatting", "samenvatting"], ["coverUrl", "cover"]].filter(([k]) => !g[k]).map(([, t]) => t);
    status.textContent = `Gevonden via ${g.bronnen.join(" en ")}.${mist.length ? ` Ontbreekt nog: ${mist.join(", ")}.` : ""}${probleem} Controleer de gegevens.`;
    if (mist.length) links();
    toonCover();
  }

  f.medium = h("select", {}, MEDIA.map(m => h("option", { value: m, selected: mediumVan(v) === m }, `${ICOON[m]} ${m}`)));
  f.paginas = h("input", { type: "number", min: 1, max: 20000, waarde: v.paginas ?? "" });
  tekst("publicatieDatum", v.publicatieDatum, { placeholder: "bv. 2019 of 05/2019", maxlength: 40 });
  tekst("titel", v.titel, { required: true, maxlength: 250 });
  tekst("auteur", v.auteur);
  tekst("isbn", v.isbn, { placeholder: "bv. 9789044834567" });
  tekst("coverUrl", v.coverUrl, { placeholder: "https://…", oninput: toonCover });
  tekst("uitgever", v.uitgever);
  f.samenvatting = h("textarea", { rows: 5, waarde: v.samenvatting ?? "" });
  tekst("niveau", v.niveau, { list: "dl-niveau" });
  tekst("genres", (v.genres || []).join(", "));
  tekst("themas", (v.themas || []).join(", "));
  tekst("trefwoorden", (v.trefwoorden || []).join(", "));
  tekst("standplaats", v.standplaats, { list: "dl-standplaats", placeholder: "bv. Klas 3A of Kast 2" });
  f.aantal = h("input", { type: "number", min: 1, max: 50, waarde: v.aantalExemplaren ?? 1 });
  f.beoordeling = h("select", {}, [["0", "Geen"], ["1", "★"], ["2", "★★"], ["3", "★★★"], ["4", "★★★★"], ["5", "★★★★★"]]
    .map(([w, t]) => h("option", { value: w, selected: String(v.beoordeling || 0) === w }, t)));
  f.notitie = h("textarea", { rows: 3, waarde: notitie });

  const extraEls = {};
  const extraRijen = (ctx.school.velden || []).map(def => {
    const w = extraWaarden[def.sleutel];
    let el;
    if (def.type === "keuzelijst") el = h("select", {}, h("option", { value: "" }, "—"),
      (def.opties || []).map(o => h("option", { value: o, selected: w === o }, o)));
    else if (def.type === "janee") el = h("select", {}, h("option", { value: "" }, "—"),
      h("option", { value: "ja", selected: w === true }, "Ja"), h("option", { value: "nee", selected: w === false }, "Nee"));
    else if (def.type === "getal") el = h("input", { type: "number", step: "any", waarde: w ?? "" });
    else el = h("input", { type: "text", waarde: w ?? "" });
    extraEls[def.sleutel] = { el, type: def.type };
    return rijVeld(def.label, el);
  });

  function verzamelExtra() {
    const uit = {};
    for (const [sleutel, { el, type }] of Object.entries(extraEls)) {
      const w = el.value.trim();
      if (w === "") continue;
      uit[sleutel] = type === "getal" ? Number(w) : type === "janee" ? w === "ja" : w;
    }
    return uit;
  }

  async function bewaar(nogEen) {
    const titel = f.titel.value.trim();
    if (!titel) { melding("Vul een titel in.", "fout"); f.titel.focus(); return; }
    const medium = f.medium.value, boekachtig = heeftIsbn(medium);
    const ruwIsbn = schoonIsbn(f.isbn.value);
    if (boekachtig && ruwIsbn && !isbnGeldig(ruwIsbn)) { melding("Het ISBN klopt niet. Controleer de cijfers of laat het leeg.", "fout"); f.isbn.focus(); return; }
    if (!boekachtig && ruwIsbn.length > 20) { melding("Deze barcode is te lang.", "fout"); f.isbn.focus(); return; }
    const cover = f.coverUrl.value.trim();
    if (cover && !/^https:\/\//i.test(cover)) { melding("De coverlink moet met https:// beginnen.", "fout"); f.coverUrl.focus(); return; }
    const aantal = Math.max(1, Math.min(50, parseInt(f.aantal.value, 10) || 1));
    const data = {
      titel, medium, auteur: f.auteur.value.trim(), isbn: ruwIsbn ? (boekachtig ? naarIsbn13(ruwIsbn) : ruwIsbn) : "",
      paginas: parseInt(f.paginas.value, 10) > 0 ? parseInt(f.paginas.value, 10) : null, publicatieDatum: f.publicatieDatum.value.trim(),
      coverUrl: cover, uitgever: f.uitgever.value.trim(), samenvatting: f.samenvatting.value.trim(),
      niveau: f.niveau.value.trim(), genres: splitLijst(f.genres.value), themas: splitLijst(f.themas.value),
      trefwoorden: splitLijst(f.trefwoorden.value), standplaats: f.standplaats.value.trim(),
      beoordeling: Number(f.beoordeling.value), aantalExemplaren: aantal, extra: verzamelExtra()
    };
    knoppen.forEach(k => { k.disabled = true; });
    try {
      const nieuwId = await bewaarBoek(ctx.profiel, id, data, f.notitie.value.trim());
      const vers = await laadBoek(nieuwId);
      const i = ctx.boeken.findIndex(b => b.id === nieuwId);
      if (i >= 0) ctx.boeken[i] = vers; else ctx.boeken.push(vers);
      melding("Boek bewaard ✔");
      if (nogEen) { root.replaceChildren(); renderForm(root, ctx, null); window.scrollTo(0, 0); }
      else location.hash = `#/boek/${nieuwId}`;
    } catch (e) {
      melding(foutTekst(e), "fout");
      knoppen.forEach(k => { k.disabled = false; });
    }
  }

  const knopOpslaan = h("button", { klas: "knop groen", type: "submit" }, "💾 Bewaren");
  const knoppen = [knopOpslaan];
  const acties = [knopOpslaan];
  if (!id) {
    const nogEen = h("button", { klas: "knop", type: "button", onclick: () => bewaar(true) }, "💾 Bewaren en volgend boek");
    knoppen.push(nogEen); acties.push(nogEen);
  }
  acties.push(h("a", { klas: "knop licht", href: id ? `#/boek/${id}` : "#/boeken" }, "Annuleren"));

  const isbnKop = h("h2", {}, "Snel invullen met ISBN");
  const zoekKnop = h("button", { klas: "knop", type: "button", onclick: () => zoek(f.isbn.value) }, "🔎 Zoek");
  const pasMedium = () => {
    const boekachtig = heeftIsbn(f.medium.value);
    isbnKop.textContent = boekachtig ? "Snel invullen met ISBN" : "Barcode of ISSN (optioneel)";
    zoekKnop.classList.toggle("verborgen", !boekachtig);
    f.isbn.placeholder = boekachtig ? "bv. 9789044834567" : "barcode van de DVD, CD of het magazine";
  };
  f.medium.addEventListener("change", pasMedium);
  const formulier = h("form", { klas: "formulier", onsubmit: (e) => { e.preventDefault(); bewaar(false); } },
    datalist("dl-niveau", uniek([...AVI, ...waarden("niveau")])),
    datalist("dl-standplaats", waarden("standplaats")),
    h("section", { klas: "isbn-blok" },
      isbnKop,
      h("div", { klas: "isbnrij" }, f.isbn, zoekKnop,
        h("button", { klas: "knop oranje", type: "button", onclick: () =>
          scanDialoog("Houd de streepjescode op de achterkant voor de camera.", async (code) => {
            if (!heeftIsbn(f.medium.value)) { f.isbn.value = schoonIsbn(code); return true; }
            const s = schoonIsbn(code);
            if (!isbnGeldig(s)) return "Dat is geen ISBN-code. Probeer opnieuw.";
            f.isbn.value = s; zoek(s); return true;
          }) }, "📷 Scan")),
      status, zoekBox, waarschuwing),
    rijVeld("Medium", f.medium), rijVeld("Titel *", f.titel), rijVeld("Auteur", f.auteur),
    h("div", { klas: "formrij" }, h("label", {}, "Cover (link)", f.coverUrl),
      h("small", {}, "Wordt automatisch ingevuld bij ISBN-zoeken. Je kan ook zelf een https-link plakken."), coverBox),
    rijVeld("Uitgever", f.uitgever), rijVeld("Aantal pagina’s", f.paginas), rijVeld("Publicatiedatum", f.publicatieDatum), rijVeld("Samenvatting", f.samenvatting),
    rijVeld("AVI-/leesniveau", f.niveau),
    h("div", { klas: "formrij" }, rijVeld("Genre", f.genres, "Meerdere? Scheid met een komma."), chips(f.genres, waarden("genres"))),
    h("div", { klas: "formrij" }, rijVeld("Thema", f.themas, "Meerdere? Scheid met een komma."), chips(f.themas, waarden("themas"))),
    rijVeld("Trefwoorden", f.trefwoorden, "Handig om te zoeken. Scheid met een komma."),
    rijVeld("Standplaats (klas of kast)", f.standplaats),
    rijVeld("Aantal exemplaren", f.aantal, "Elk exemplaar krijgt automatisch een eigen barcode."),
    rijVeld("Beoordeling", f.beoordeling),
    rijVeld("Eigen notities (enkel zichtbaar voor personeel)", f.notitie),
    extraRijen.length > 0 && h("h2", {}, "Extra velden"), extraRijen,
    h("div", { klas: "acties" }, acties));

  root.append(h("a", { klas: "terug", href: id ? `#/boek/${id}` : "#/boeken" }, "← Terug"),
    h("h1", {}, id ? "Bewerken" : "Toevoegen aan de bibliotheek"), formulier);
  pasMedium();
  toonCover();
}
