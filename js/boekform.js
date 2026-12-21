import { h, splitLijst, uniek, melding, foutTekst } from "./util.js";
import { schoonIsbn, isbnGeldig, naarIsbn13, zoekIsbn, externeBronnen } from "./isbn.js";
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
  const externeLinksBox = h("div", { klas: "chips", style: "margin-top:8px;" });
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

  function toonExterneBronnen(isbnOfTitel) {
    externeLinksBox.replaceChildren();
    const bronnen = externeBronnen(schoonIsbn(isbnOfTitel) && isbnGeldig(schoonIsbn(isbnOfTitel)) ? naarIsbn13(schoonIsbn(isbnOfTitel)) : "", f.titel.value.trim());
    if (!bronnen.length) return;
    externeLinksBox.append(h("small", { style: "width:100%;display:block;margin-bottom:4px;color:#555;" }, "Ook opzoeken bij:"));
    bronnen.forEach(b => {
      externeLinksBox.append(h("a", {
        href: b.url, target: "_blank", rel: "noopener noreferrer",
        klas: "chip", style: "text-decoration:none;display:inline-block;"
      }, "↗ " + b.naam));
    });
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
    status.textContent = "Even zoeken…";
    const g = await zoekIsbn(isbn13);
    toonExterneBronnen(isbn13);
    if (!g) { status.textContent = "Niets automatisch gevonden via Google Books/Open Library. Gebruik een van de knoppen hieronder of vul zelf in."; return; }
    vul(f.titel, g.titel); vul(f.auteur, g.auteur); vul(f.uitgever, g.uitgever);
    vul(f.samenvatting, g.samenvatting); vul(f.coverUrl, g.coverUrl);
    if (g.genres?.length) vul(f.genres, g.genres.join(", "));
    status.textContent = "Gegevens gevonden. Controleer ze en pas aan waar nodig.";
    toonCover();
  if (v.isbn || v.titel) toonExterneBronnen(v.isbn || v.titel);
  }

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
    const ruwIsbn = schoonIsbn(f.isbn.value);
    if (ruwIsbn && !isbnGeldig(ruwIsbn)) { melding("Het ISBN klopt niet. Controleer de cijfers of laat het leeg.", "fout"); f.isbn.focus(); return; }
    const cover = f.coverUrl.value.trim();
    if (cover && !/^https:\/\//i.test(cover)) { melding("De coverlink moet met https:// beginnen.", "fout"); f.coverUrl.focus(); return; }
    const aantal = Math.max(1, Math.min(50, parseInt(f.aantal.value, 10) || 1));
    const data = {
      titel, auteur: f.auteur.value.trim(), isbn: ruwIsbn ? naarIsbn13(ruwIsbn) : "",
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

  const formulier = h("form", { klas: "formulier", onsubmit: (e) => { e.preventDefault(); bewaar(false); } },
    datalist("dl-niveau", uniek([...AVI, ...waarden("niveau")])),
    datalist("dl-standplaats", waarden("standplaats")),
    h("section", { klas: "isbn-blok" },
      h("h2", {}, "Snel invullen met ISBN"),
      h("div", { klas: "isbnrij" }, f.isbn,
        h("button", { klas: "knop", type: "button", onclick: () => zoek(f.isbn.value) }, "🔎 Zoek"),
        h("button", { klas: "knop oranje", type: "button", onclick: () =>
          scanDialoog("Houd de streepjescode op de achterkant van het boek voor de camera.", async (code) => {
            const s = schoonIsbn(code);
            if (!isbnGeldig(s)) return "Dat is geen ISBN-code. Probeer opnieuw.";
            f.isbn.value = s; zoek(s); return true;
          }) }, "📷 Scan")),
      status, waarschuwing, externeLinksBox),
    rijVeld("Titel *", f.titel), rijVeld("Auteur", f.auteur),
    h("div", { klas: "formrij" }, h("label", {}, "Cover (link)", f.coverUrl),
      h("small", {}, "Wordt automatisch ingevuld bij ISBN-zoeken. Je kan ook zelf een https-link plakken."), coverBox),
    rijVeld("Uitgever", f.uitgever), rijVeld("Samenvatting", f.samenvatting),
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
    h("h1", {}, id ? "Boek bewerken" : "Boek toevoegen"), formulier);
  toonCover();
  if (v.isbn || v.titel) toonExterneBronnen(v.isbn || v.titel);
}
