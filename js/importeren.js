import { h, norm, splitLijst, melding, foutTekst } from "./util.js";
import { schoonIsbn, isbnGeldig, naarIsbn13, zoekIsbn } from "./isbn.js";
import { googleBooksKey } from "./firebase.js";
import { importeerBoeken, laadBoeken } from "./db.js";

function laadXLSX() {
  return new Promise((ok, mis) => {
    if (window.XLSX) return ok();
    const s = document.createElement("script");
    s.src = "vendor/xlsx.full.min.js";
    s.onload = ok; s.onerror = mis;
    document.head.appendChild(s);
  });
}

const BASIS = [
  { sleutel: "titel", label: "Titel *", gok: ["titel", "title"] },
  { sleutel: "auteur", label: "Auteur", gok: ["auteur", "author", "schrijver"] },
  { sleutel: "isbn", label: "ISBN", gok: ["isbn", "ean"] },
  { sleutel: "uitgever", label: "Uitgever", gok: ["uitgever", "publisher"] },
  { sleutel: "samenvatting", label: "Samenvatting", gok: ["samenvatting", "omschrijving", "beschrijving", "description", "inhoud"] },
  { sleutel: "niveau", label: "AVI-/leesniveau", gok: ["avi", "leesniveau", "niveau"] },
  { sleutel: "genres", label: "Genre", lijst: true, gok: ["genre"] },
  { sleutel: "themas", label: "Thema", lijst: true, gok: ["thema", "themas", "onderwerp"] },
  { sleutel: "trefwoorden", label: "Trefwoorden", lijst: true, gok: ["trefwoord", "trefwoorden", "tags"] },
  { sleutel: "standplaats", label: "Standplaats", gok: ["standplaats", "plaats", "locatie", "kast"] },
  { sleutel: "aantalExemplaren", label: "Aantal exemplaren", gok: ["aantal", "exemplaren"] },
  { sleutel: "beoordeling", label: "Beoordeling (0-5)", gok: ["beoordeling", "score", "sterren"] },
  { sleutel: "coverUrl", label: "Cover (https-link)", gok: ["cover", "afbeelding", "omslag"] },
  { sleutel: "notities", label: "Eigen notities", gok: ["notitie", "notities", "opmerking", "opmerkingen"] }
];

const sleutelTA = (t, a) => norm(`${t}|${a}`).replace(/\s+/g, " ").trim();

function gokKolom(koppen, gok) {
  const n = koppen.map(norm);
  let i = n.findIndex(k => gok.includes(k.trim()));
  if (i < 0) i = n.findIndex(k => gok.some(g => k.includes(g)));
  return i;
}

export function renderImport(root, ctx) {
  const doel = ctx.school.velden || [];
  const DOELEN = [...BASIS, ...doel.map(v => ({ sleutel: "extra:" + v.sleutel, label: v.label + " (extra)", extra: v, gok: [norm(v.label)] }))];
  const inhoud = h("div", {});
  let bewaardeKoppen = [];
  const verrijkt = new Map(); // rij-index -> gegevens die online gevonden zijn
  root.append(h("a", { klas: "terug", href: "#/boeken" }, "← Alle boeken"), h("h1", {}, "Boeken importeren"), inhoud);

  // STAP 1: bestand kiezen
  function stap1() {
    const invoer = h("input", { type: "file", accept: ".csv,.xlsx,.xls", onchange: lees });
    inhoud.replaceChildren(
      h("p", {}, "Kies een Excel- of CSV-bestand. De eerste rij moet kolomnamen bevatten."),
      h("p", {}, h("a", { href: "voorbeeld-import.csv", download: true }, "⬇️ Voorbeeldbestand downloaden")),
      h("p", { klas: "hint" }, "Tip: zet de ISBN-kolom in Excel op ‘Tekst’, anders worden lange cijfers soms afgekort."),
      invoer);
    async function lees() {
      const bestand = invoer.files[0];
      if (!bestand) return;
      try {
        await laadXLSX();
        const wb = /\.csv$/i.test(bestand.name)
          ? window.XLSX.read(await bestand.text(), { type: "string" })
          : window.XLSX.read(await bestand.arrayBuffer(), { type: "array" });
        const rijen = window.XLSX.utils.sheet_to_json(wb.Sheets[wb.SheetNames[0]], { header: 1, defval: "", raw: false })
          .filter(r => r.some(c => String(c).trim() !== ""));
        if (rijen.length < 2) throw new Error("Het bestand bevat geen boeken (enkel een kopregel of niets).");
        stap2(rijen[0].map(String), rijen.slice(1));
      } catch (e) { melding(foutTekst(e), "fout"); }
    }
  }

  // STAP 2: kolommen koppelen
  function stap2(koppen, rijen) {
    bewaardeKoppen = koppen;
    const kiezers = {};
    const tabel = h("table", { klas: "lijst" }, h("thead", {}, h("tr", {}, h("th", {}, "In de bibliotheek"), h("th", {}, "Kolom in je bestand"))),
      h("tbody", {}, DOELEN.map(d => {
        const gok = gokKolom(koppen, d.gok);
        const sel = h("select", {}, h("option", { value: "-1" }, "— niet importeren —"),
          koppen.map((k, i) => h("option", { value: String(i), selected: i === gok }, `${i + 1}. ${k || "(leeg)"}`)));
        kiezers[d.sleutel] = sel;
        return h("tr", {}, h("td", {}, d.label), h("td", {}, sel));
      })));
    inhoud.replaceChildren(h("h2", {}, `Stap 2: koppel de kolommen (${rijen.length} rijen gevonden)`),
      h("p", {}, "We hebben al een voorstel gedaan. Pas aan waar nodig."), h("div", { klas: "scroll" }, tabel),
      h("div", { klas: "acties" },
        h("button", { klas: "knop groen", type: "button", onclick: () => {
          const mapping = Object.fromEntries(Object.entries(kiezers).map(([k, s]) => [k, Number(s.value)]));
          if (mapping.titel < 0) { melding("Koppel minstens de titel.", "fout"); return; }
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
        coverUrl: get("coverUrl"), isbn: "", aantalExemplaren: 1, beoordeling: 0, extra: {}
      };
      const online = verrijkt.get(i);
      if (online) {
        const was = data.titel;
        for (const k of ["titel", "auteur", "uitgever", "samenvatting", "coverUrl"]) if (!data[k] && online[k]) data[k] = online[k];
        if (!was || online.bronnen?.length) opm.push(`Aangevuld via ${online.bronnen.join(" en ")}`);
      }
      if (!data.titel) fouten.push("Titel ontbreekt");
      if (data.titel.length > 250) fouten.push("Titel is te lang");
      const ruw = schoonIsbn(get("isbn"));
      if (ruw) {
        if (isbnGeldig(ruw)) data.isbn = naarIsbn13(ruw); else { data.isbn = ruw; opm.push("ISBN lijkt niet te kloppen"); }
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
      return { nr: i + 2, data, notitie: get("notities"), fouten, opm, dubbel, kies: fouten.length === 0 && !dubbel };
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
    const kandidaten = () => recs.filter(r => isbnGeldig(schoonIsbn(r.data.isbn)) && mist(r) && !verrijkt.has(r.nr - 2));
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
        h("td", {}, r.data.aantalExemplaren), h("td", {}, melding_));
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
        h("thead", {}, h("tr", {}, ["", "Rij", "Titel", "Auteur", "ISBN", "Aantal", "Opmerking"].map(t => h("th", {}, t)))),
        h("tbody", {}, rijEls))),
      aantalKandidaten > 0 && h("div", { klas: "melding waarschuwing" }, `${aantalKandidaten} rijen hebben een geldig ISBN maar missen gegevens. Je kan die online laten aanvullen (Google Books en Open Library). Niet alles wordt gevonden: Vlaamse jeugdboeken staan er soms niet in.`),
      h("div", { klas: "acties" }, aantalKandidaten > 0 && verrijkKnop, knop, h("button", { klas: "knop licht", type: "button", onclick: () => stap2(bewaardeKoppen, rijen) }, "⬅️ Terug")));
    bijwerken();
  }
  stap1();
}
