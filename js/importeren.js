import { h, norm, splitLijst, melding, foutTekst } from "./util.js";
import { schoonIsbn, isbnGeldig, naarIsbn13, zoekIsbn } from "./isbn.js";
import { googleBooksKey } from "./firebase.js";
import { importeerBoeken, laadBoeken } from "./db.js";
import { ICOON, heeftIsbn, normaliseerMedium } from "./medium.js";
import { parseDatum, parseCsv } from "./datums.js";

function laadXLSX() {
  return new Promise((ok, mis) => {
    if (window.XLSX) return ok();
    const s = document.createElement("script");
    s.src = "vendor/xlsx.full.min.js";
    s.onload = ok; s.onerror = mis;
    document.head.appendChild(s);
  });
}

// De standaardvolgorde van een bestand (zoals bij een export uit een bibliotheekprogramma)
const STANDAARD_VOLGORDE = ["auteur", "titel", "isbn", "medium", "paginas", "uitgever", "publicatieDatum", "genres", "toegevoegd"];

const BASIS = [
  { sleutel: "auteur", label: "Auteur", gok: ["auteur", "author", "schrijver", "makers"] },
  { sleutel: "titel", label: "Titel *", gok: ["titel", "title"] },
  { sleutel: "isbn", label: "ISBN / barcode", gok: ["isbn", "ean", "barcode", "issn"] },
  { sleutel: "medium", label: "Medium (boek, magazine, strip, DVD, CD)", gok: ["medium", "type", "soort", "materiaal"] },
  { sleutel: "paginas", label: "Pagina’s", gok: ["paginas", "pagina", "aantalpaginas", "bladzijden", "blz", "pages"] },
  { sleutel: "uitgever", label: "Uitgever", gok: ["uitgever", "publisher"] },
  { sleutel: "publicatieDatum", label: "Publicatiedatum", gok: ["publicatiedatum", "publicatiejaar", "uitgiftedatum", "verschijningsdatum", "published", "jaar"] },
  { sleutel: "genres", label: "Genre", lijst: true, gok: ["genre", "genres"] },
  { sleutel: "toegevoegd", label: "Toegevoegd op (datum)", gok: ["toegevoegddatum", "toegevoegd", "datumtoegevoegd", "dateadded"] },
  { sleutel: "samenvatting", label: "Samenvatting", gok: ["samenvatting", "omschrijving", "beschrijving", "description", "inhoud"] },
  { sleutel: "niveau", label: "AVI-/leesniveau", gok: ["avi", "leesniveau", "niveau"] },
  { sleutel: "themas", label: "Thema", lijst: true, gok: ["thema", "themas", "onderwerp"] },
  { sleutel: "trefwoorden", label: "Trefwoorden", lijst: true, gok: ["trefwoord", "trefwoorden", "tags"] },
  { sleutel: "standplaats", label: "Standplaats", gok: ["standplaats", "plaats", "locatie", "kast"] },
  { sleutel: "aantalExemplaren", label: "Aantal exemplaren", gok: ["aantal", "exemplaren"] },
  { sleutel: "beoordeling", label: "Beoordeling (0-5)", gok: ["beoordeling", "score", "sterren"] },
  { sleutel: "coverUrl", label: "Cover (https-link)", gok: ["cover", "afbeelding", "omslag"] },
  { sleutel: "notities", label: "Eigen notities", gok: ["notitie", "notities", "opmerking", "opmerkingen"] }
];

const sleutelTA = (t, a) => norm(`${t}|${a}`).replace(/\s+/g, " ").trim();
const sl = (x) => norm(x).replace(/[^a-z0-9]/g, "");

// Koppelt elke kolom aan hooguit één veld: eerst exacte namen, daarna "bevat" (enkel voor langere woorden).
export function wijsToe(koppen, doelen) {
  const n = koppen.map(sl), gebruikt = new Set(), uit = doelen.map(() => -1);
  doelen.forEach((d, i) => {
    const j = n.findIndex((k, idx) => !gebruikt.has(idx) && d.gok.map(sl).includes(k));
    if (j >= 0) { uit[i] = j; gebruikt.add(j); }
  });
  doelen.forEach((d, i) => {
    if (uit[i] >= 0) return;
    const j = n.findIndex((k, idx) => k && !gebruikt.has(idx) && d.gok.map(sl).some(g => g.length >= 5 && k.includes(g)));
    if (j >= 0) { uit[i] = j; gebruikt.add(j); }
  });
  return uit;
}

export function renderImport(root, ctx) {
  const doel = ctx.school.velden || [];
  const DOELEN = [...BASIS, ...doel.map(v => ({ sleutel: "extra:" + v.sleutel, label: v.label + " (extra)", extra: v, gok: [norm(v.label)] }))];
  const inhoud = h("div", {});
  let bewaardeAlle = [], bewaardeMetKop = true;
  const verrijkt = new Map(); // rij-index -> gegevens die online gevonden zijn
  root.append(h("a", { klas: "terug", href: "#/boeken" }, "← Alle boeken"), h("h1", {}, "Boeken importeren"), inhoud);

  // STAP 1: bestand kiezen
  function stap1() {
    const invoer = h("input", { type: "file", accept: ".csv,.xlsx,.xls", onchange: lees });
    inhoud.replaceChildren(
      h("p", {}, "Kies een Excel- of CSV-bestand."),
      h("p", {}, h("strong", {}, "Standaardvolgorde van de kolommen: "), "Auteur, Titel, ISBN, Medium, Pagina’s, Uitgever, Publicatie Datum, Genre, Toegevoegd Datum. We herkennen die volgorde automatisch; andere kolommen kan je in de volgende stap koppelen."),
      h("p", {}, h("a", { href: "voorbeeld-import.csv", download: true }, "⬇️ Voorbeeldbestand downloaden")),
      h("p", { klas: "hint" }, "Tip: zet de ISBN-kolom in Excel op ‘Tekst’, anders worden lange cijfers soms afgekort."),
      invoer);
    async function lees() {
      const bestand = invoer.files[0];
      if (!bestand) return;
      try {
        let rijen;
        if (/\.csv$/i.test(bestand.name)) rijen = parseCsv(await bestand.text());
        else {
          await laadXLSX();
          const wb = window.XLSX.read(await bestand.arrayBuffer(), { type: "array" });
          rijen = window.XLSX.utils.sheet_to_json(wb.Sheets[wb.SheetNames[0]], { header: 1, defval: "", raw: false })
            .filter(r => r.some(c => String(c).trim() !== ""));
        }
        if (rijen.length < 1) throw new Error("Het bestand is leeg.");
        stap2(rijen, true);
      } catch (e) { melding(foutTekst(e), "fout"); }
    }
  }

  // STAP 2: kolommen koppelen
  function stap2(alle, metKop = true) {
    bewaardeAlle = alle; bewaardeMetKop = metKop;
    const breedte = Math.max(...alle.map(r => r.length));
    const koppen = metKop ? Array.from({ length: breedte }, (_, i) => String(alle[0][i] ?? "")) : Array.from({ length: breedte }, (_, i) => `Kolom ${i + 1}`);
    const rijen = metKop ? alle.slice(1) : alle;
    const naam = wijsToe(koppen, DOELEN);
    const positioneel = naam.filter(i => i >= 0).length < 3; // geen herkenbare kolomnamen: standaardvolgorde gebruiken
    const kiezers = {};
    const kopVink = h("input", { type: "checkbox", checked: metKop, onchange: () => stap2(alle, kopVink.checked) });
    const tabel = h("table", { klas: "lijst" }, h("thead", {}, h("tr", {}, h("th", {}, "In de bibliotheek"), h("th", {}, "Kolom in je bestand"))),
      h("tbody", {}, DOELEN.map((d, di) => {
        const pos = STANDAARD_VOLGORDE.indexOf(d.sleutel);
        const keuze = positioneel ? (pos >= 0 && pos < koppen.length ? pos : -1) : naam[di];
        const sel = h("select", {}, h("option", { value: "-1" }, "— niet importeren —"),
          koppen.map((k, i) => h("option", { value: String(i), selected: i === keuze }, `${i + 1}. ${k || "(leeg)"}`)));
        kiezers[d.sleutel] = sel;
        return h("tr", {}, h("td", {}, d.label), h("td", {}, sel));
      })));
    inhoud.replaceChildren(h("h2", {}, `Stap 2: koppel de kolommen (${rijen.length} rijen gevonden)`),
      h("p", {}, positioneel ? "De kolomnamen werden niet herkend: we gebruikten de standaardvolgorde (Auteur, Titel, ISBN, Medium, Pagina’s, Uitgever, Publicatie Datum, Genre, Toegevoegd Datum). Pas aan waar nodig."
        : "We hebben de kolommen herkend. Pas aan waar nodig."),
      h("label", { klas: "vink" }, kopVink, " De eerste rij bevat kolomnamen"),
      rijen.length === 0 && h("div", { klas: "melding waarschuwing" }, "Er zijn geen gegevensrijen. Staat er geen rij met kolomnamen in je bestand? Haal dan het vinkje weg."),
      h("div", { klas: "scroll" }, tabel),
      h("div", { klas: "acties" },
        h("button", { klas: "knop groen", type: "button", onclick: () => {
          const mapping = Object.fromEntries(Object.entries(kiezers).map(([k, s]) => [k, Number(s.value)]));
          if (mapping.titel < 0 && mapping.isbn < 0) { melding("Koppel minstens de titel of het ISBN.", "fout"); return; }
          if (!rijen.length) { melding("Er zijn geen rijen om te importeren.", "fout"); return; }
          stap3(rijen, mapping);
        } }, "Verder naar controle"),
        h("button", { klas: "knop licht", type: "button", onclick: stap1 }, "Ander bestand")));
  }

  // STAP 3: controleren
  function bouw(rijen, mapping) {
    const bibIsbn = new Set(ctx.boeken.map(b => b.isbn).filter(Boolean));
    const bibTA = new Set(ctx.boeken.map(b => sleutelTA(b.titel, b.auteur)));
    const zienIsbn = new Set(), zienTA = new Set();
    return rijen.map((rij, i) => {
      const get = (k) => mapping[k] >= 0 ? String(rij[mapping[k]] ?? "").trim() : "";
      const fouten = [], opm = [];
      const data = {
        titel: get("titel"), auteur: get("auteur"), uitgever: get("uitgever"), samenvatting: get("samenvatting"),
        niveau: get("niveau"), standplaats: get("standplaats"),
        genres: splitLijst(get("genres")), themas: splitLijst(get("themas")), trefwoorden: splitLijst(get("trefwoorden")),
        coverUrl: get("coverUrl"), isbn: "", aantalExemplaren: 1, beoordeling: 0, extra: {},
        medium: "Boek", publicatieDatum: get("publicatieDatum").slice(0, 40)
      };
      const online = verrijkt.get(i);
      if (online) {
        const was = data.titel;
        for (const k of ["titel", "auteur", "uitgever", "samenvatting", "coverUrl", "paginas", "publicatieDatum"]) if (!data[k] && online[k]) data[k] = online[k];
        if (!was || online.bronnen?.length) opm.push(`Aangevuld via ${online.bronnen.join(" en ")}`);
      }
      const mTxt = get("medium"), med = normaliseerMedium(mTxt);
      if (med === null) { opm.push(`Medium “${mTxt}” onbekend: boek gebruikt`); data.medium = "Boek"; } else data.medium = med;
      const pTxt = get("paginas");
      if (pTxt) { const n = parseInt(pTxt.replace(/\D/g, ""), 10); if (n > 0 && n < 20000) data.paginas = n; else opm.push("Aantal pagina’s genegeerd"); }
      let aangemaakt = null;
      const dTxt = get("toegevoegd");
      if (dTxt) { aangemaakt = parseDatum(dTxt); if (!aangemaakt) opm.push("Toegevoegd-datum niet herkend (genegeerd)"); }
      if (!data.titel) fouten.push("Titel ontbreekt");
      if (data.titel.length > 250) fouten.push("Titel is te lang");
      const ruw = schoonIsbn(get("isbn"));
      if (ruw) {
        if (!heeftIsbn(data.medium)) data.isbn = ruw; // barcode of ISSN van een dvd, cd of magazine
        else if (isbnGeldig(ruw)) data.isbn = naarIsbn13(ruw); else { data.isbn = ruw; opm.push("ISBN lijkt niet te kloppen"); }
      }
      const aantalTxt = get("aantalExemplaren");
      if (aantalTxt) {
        const n = parseInt(aantalTxt, 10);
        if (!(n >= 1)) opm.push("Aantal ongeldig, 1 gebruikt"); else if (n > 50) fouten.push("Maximaal 50 exemplaren"); else data.aantalExemplaren = n;
      }
      const bTxt = get("beoordeling");
      if (bTxt) {
        const n = parseInt(bTxt, 10);
        if (n >= 0 && n <= 5) data.beoordeling = n; else opm.push("Beoordeling genegeerd");
      }
      if (data.coverUrl && !/^https:\/\//i.test(data.coverUrl)) { opm.push("Coverlink moet met https:// beginnen (genegeerd)"); data.coverUrl = ""; }
      for (const d of DOELEN.filter(x => x.extra)) {
        const w = get(d.sleutel);
        if (!w) continue;
        const t = d.extra.type;
        if (t === "getal") { const n = Number(w.replace(",", ".")); if (Number.isFinite(n)) data.extra[d.extra.sleutel] = n; else opm.push(`${d.extra.label}: geen getal`); }
        else if (t === "janee") data.extra[d.extra.sleutel] = /^(ja|yes|true|1|x|j)$/i.test(w);
        else if (t === "keuzelijst") { const m = (d.extra.opties || []).find(o => norm(o) === norm(w)); if (m) data.extra[d.extra.sleutel] = m; else opm.push(`${d.extra.label}: onbekende keuze`); }
        else data.extra[d.extra.sleutel] = w;
      }
      let dubbel = "";
      const ta = sleutelTA(data.titel, data.auteur);
      if (data.titel) {
        if ((data.isbn && bibIsbn.has(data.isbn)) || bibTA.has(ta)) dubbel = "Staat al in de bibliotheek";
        else if ((data.isbn && zienIsbn.has(data.isbn)) || zienTA.has(ta)) dubbel = "Komt dubbel voor in het bestand";
        if (data.isbn) zienIsbn.add(data.isbn);
        zienTA.add(ta);
      }
      return { nr: i + 2, data, notitie: get("notities"), aangemaakt, fouten, opm, dubbel, kies: fouten.length === 0 && !dubbel };
    });
  }

  function stap3(rijen, mapping) {
    const recs = bouw(rijen, mapping);
    const aantalKies = () => recs.filter(r => r.kies).length;
    const knop = h("button", { klas: "knop groen", type: "button" });
    const bijwerken = () => { knop.textContent = `📥 Importeer ${aantalKies()} boeken`; knop.disabled = aantalKies() === 0; };
    const nFout = recs.filter(r => r.fouten.length).length, nDub = recs.filter(r => r.dubbel).length;

    // Ontbrekende gegevens (titel, auteur, uitgever, samenvatting, cover) online aanvullen via het ISBN
    const mist = (r) => !r.data.titel || !r.data.auteur || !r.data.uitgever || !r.data.samenvatting || !r.data.coverUrl;
    const kandidaten = () => recs.filter(r => heeftIsbn(r.data.medium) && isbnGeldig(schoonIsbn(r.data.isbn)) && mist(r) && !verrijkt.has(r.nr - 2));
    const aantalKandidaten = kandidaten().length;
    let bezig = false, stop = false;
    const verrijkKnop = h("button", { klas: "knop oranje", type: "button" }, `🔎 Ontbrekende gegevens aanvullen via ISBN (${aantalKandidaten})`);
    verrijkKnop.onclick = async () => {
      if (bezig) { stop = true; return; }
      const lijst = kandidaten().slice(0, 150); // per keer maximaal 150, om de bronnen niet te overbelasten
      bezig = true; stop = false;
      let k = 0, gevonden = 0, problemen = 0;
      for (const r of lijst) {
        if (stop) break;
        verrijkKnop.textContent = `⏹️ Stop (${++k} van ${lijst.length})`;
        try {
          const g = await zoekIsbn(r.data.isbn, { googleSleutel: googleBooksKey, zonderCoverTest: true });
          if (g.leeg && g.mislukt.length) problemen++; else { verrijkt.set(r.nr - 2, g); if (!g.leeg) gevonden++; }
        } catch { problemen++; }
        await new Promise(ok => setTimeout(ok, 350));
      }
      bezig = false;
      melding(`${gevonden} boeken aangevuld.${problemen ? ` ${problemen} keer lukte het opzoeken niet (probeer later opnieuw).` : ""}`, problemen ? "fout" : "ok");
      stap3(rijen, mapping);
    };

    const rijEls = recs.map(r => {
      const cb = h("input", { type: "checkbox", checked: r.kies, disabled: r.fouten.length > 0, "aria-label": `Rij ${r.nr} importeren`,
        onchange: (e) => { r.kies = e.target.checked; bijwerken(); } });
      const melding_ = [...r.fouten.map(t => h("span", { klas: "tag fout" }, t)),
        ...(r.dubbel ? [h("span", { klas: "tag dubbel" }, r.dubbel)] : []), ...r.opm.map(t => h("span", { klas: "tag opm" }, t))];
      return h("tr", { klas: r.fouten.length ? "rij-fout" : r.dubbel ? "rij-dubbel" : "" },
        h("td", {}, cb), h("td", {}, r.nr), h("td", {}, r.data.titel), h("td", {}, r.data.auteur), h("td", {}, r.data.isbn),
        h("td", {}, `${ICOON[r.data.medium]} ${r.data.medium}`), h("td", {}, r.data.aantalExemplaren), h("td", {}, melding_));
    });

    knop.onclick = async () => {
      const gekozen = recs.filter(r => r.kies);
      knop.disabled = true;
      try {
        await importeerBoeken(ctx.profiel, gekozen, (k, t) => { knop.textContent = `Bezig… ${k} van ${t}`; });
        ctx.boeken = await laadBoeken(ctx.profiel);
        inhoud.replaceChildren(h("div", { klas: "melding ok" }, `✔ ${gekozen.length} boeken geïmporteerd.`),
          h("a", { klas: "knop", href: "#/boeken" }, "Naar de boeken"));
      } catch (e) { melding(foutTekst(e), "fout"); knop.disabled = false; bijwerken(); }
    };

    inhoud.replaceChildren(h("h2", {}, "Stap 3: controleer"),
      h("p", {}, `${recs.length} rijen: ${recs.length - nFout - nDub} in orde, ${nDub} dubbel, ${nFout} met fouten.`,
        " Rijen met fouten kunnen niet geïmporteerd worden. Dubbels staan standaard uit; vink ze aan als je ze toch wil."),
      h("div", { klas: "scroll" }, h("table", { klas: "lijst import" },
        h("thead", {}, h("tr", {}, ["", "Rij", "Titel", "Auteur", "ISBN", "Medium", "Aantal", "Opmerking"].map(t => h("th", {}, t)))),
        h("tbody", {}, rijEls))),
      aantalKandidaten > 0 && h("div", { klas: "melding waarschuwing" }, `${aantalKandidaten} rijen hebben een geldig ISBN maar missen gegevens. Je kan die online laten aanvullen (Google Books en Open Library). Niet alles wordt gevonden: Vlaamse jeugdboeken staan er soms niet in.`),
      h("div", { klas: "acties" }, aantalKandidaten > 0 && verrijkKnop, knop, h("button", { klas: "knop licht", type: "button", onclick: () => stap2(bewaardeAlle, bewaardeMetKop) }, "⬅️ Terug")));
    bijwerken();
  }
  stap1();
}
