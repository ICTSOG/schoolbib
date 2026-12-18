import { h, norm, melding, foutTekst, laadScript } from "./util.js";
import { importeerLeerlingen } from "./db-leerlingen.js";

const DOELEN = [
  { sleutel: "klas", label: "Klas *", gok: ["klas", "klasgroep", "groep"] },
  { sleutel: "naam", label: "Naam *", gok: ["naam", "leerling", "familienaam", "achternaam"] },
  { sleutel: "voornaam", label: "Voornaam (optioneel, komt vóór de naam)", gok: ["voornaam"] },
  { sleutel: "nr", label: "Leerling-ID", gok: ["leerling-id", "leerlingid", "leerlingnummer", "id", "nummer"] }
];

function gok(koppen, g) {
  const n = koppen.map(k => norm(k).trim());
  let i = n.findIndex(k => g.includes(k));
  if (i < 0) i = n.findIndex(k => g.some(x => k.includes(x)));
  return i;
}

export function renderImportLeerlingen(root, ctx) {
  const inhoud = h("div", {});
  let koppenBew = [];
  root.append(h("a", { klas: "terug", href: "#/leerlingen" }, "← Leerlingen"), h("h1", {}, "Leerlingen importeren"), inhoud);

  function stap1() {
    const invoer = h("input", { type: "file", accept: ".csv,.xlsx,.xls", onchange: async () => {
      const f = invoer.files[0];
      if (!f) return;
      try {
        await laadScript("https://cdn.jsdelivr.net/npm/xlsx@0.18.5/dist/xlsx.full.min.js", () => window.XLSX);
        const wb = /\.csv$/i.test(f.name) ? window.XLSX.read(await f.text(), { type: "string" })
          : window.XLSX.read(await f.arrayBuffer(), { type: "array" });
        const rijen = window.XLSX.utils.sheet_to_json(wb.Sheets[wb.SheetNames[0]], { header: 1, defval: "", raw: false })
          .filter(r => r.some(c => String(c).trim() !== ""));
        if (rijen.length < 2) throw new Error("Het bestand bevat geen leerlingen.");
        stap2(rijen[0].map(String), rijen.slice(1));
      } catch (e) { melding(foutTekst(e), "fout"); }
    } });
    inhoud.replaceChildren(h("p", {}, "Kies een Excel- of CSV-bestand met kolommen voor klas, naam en leerling-ID. De eerste rij bevat de kolomnamen."), invoer);
  }

  function stap2(koppen, rijen) {
    koppenBew = koppen;
    const sel = {};
    inhoud.replaceChildren(h("h2", {}, `Stap 2: koppel de kolommen (${rijen.length} rijen)`),
      h("table", { klas: "lijst" }, h("tbody", {}, DOELEN.map(d => {
        const g = gok(koppen, d.gok);
        sel[d.sleutel] = h("select", {}, h("option", { value: "-1" }, "— niet gebruiken —"),
          koppen.map((k, i) => h("option", { value: String(i), selected: i === g }, `${i + 1}. ${k || "(leeg)"}`)));
        return h("tr", {}, h("td", {}, d.label), h("td", {}, sel[d.sleutel]));
      }))),
      h("div", { klas: "acties" }, h("button", { klas: "knop groen", type: "button", onclick: () => {
        const m = Object.fromEntries(Object.entries(sel).map(([k, s]) => [k, Number(s.value)]));
        if (m.klas < 0 || m.naam < 0) { melding("Koppel minstens klas en naam.", "fout"); return; }
        stap3(rijen, m);
      } }, "Verder naar controle"), h("button", { klas: "knop licht", type: "button", onclick: stap1 }, "Ander bestand")));
  }

  function stap3(rijen, m) {
    const bestaandNr = new Set(ctx.leerlingen.map(l => l.leerlingNr).filter(Boolean));
    const bestaandNK = new Set(ctx.leerlingen.map(l => norm(`${l.naam}|${l.klasNaam}`)));
    const zienNr = new Set(), zienNK = new Set();
    const klasBestaand = new Set(ctx.klassen.map(k => norm(k.naam)));
    const recs = rijen.map((r, i) => {
      const get = (k) => m[k] >= 0 ? String(r[m[k]] ?? "").trim() : "";
      const naam = [get("voornaam"), get("naam")].filter(Boolean).join(" ");
      const klasNaam = get("klas"), leerlingNr = get("nr");
      const fouten = [];
      if (!naam) fouten.push("Naam ontbreekt");
      if (!klasNaam) fouten.push("Klas ontbreekt");
      let dubbel = "";
      const nk = norm(`${naam}|${klasNaam}`);
      if (!fouten.length) {
        if ((leerlingNr && bestaandNr.has(leerlingNr)) || bestaandNK.has(nk)) dubbel = "Staat al in de lijst";
        else if ((leerlingNr && zienNr.has(leerlingNr)) || zienNK.has(nk)) dubbel = "Komt dubbel voor in het bestand";
        if (leerlingNr) zienNr.add(leerlingNr);
        zienNK.add(nk);
      }
      return { nr: i + 2, naam, klasNaam, leerlingNr, fouten, dubbel, kies: !fouten.length && !dubbel };
    });
    const nieuweKlassen = [...new Set(recs.filter(r => r.klasNaam && !klasBestaand.has(norm(r.klasNaam))).map(r => r.klasNaam))];
    const knop = h("button", { klas: "knop groen", type: "button" });
    const bijwerken = () => { const n = recs.filter(r => r.kies).length; knop.textContent = `📥 Importeer ${n} leerlingen`; knop.disabled = n === 0; };
    knop.onclick = async () => {
      const gekozen = recs.filter(r => r.kies);
      knop.disabled = true;
      try {
        await importeerLeerlingen(ctx.profiel, gekozen, ctx.klassen, (k, t) => { knop.textContent = `Bezig… ${k} van ${t}`; });
        await ctx.laadLeerlingen(true);
        inhoud.replaceChildren(h("div", { klas: "melding ok" }, `✔ ${gekozen.length} leerlingen geïmporteerd.`),
          h("p", {}, "De kaartjes maak je daarna via “Kaartjes”."), h("a", { klas: "knop", href: "#/leerlingen" }, "Naar de leerlingen"));
      } catch (e) { melding(foutTekst(e), "fout"); knop.disabled = false; bijwerken(); }
    };
    const nFout = recs.filter(r => r.fouten.length).length, nDub = recs.filter(r => r.dubbel).length;
    inhoud.replaceChildren(h("h2", {}, "Stap 3: controleer"),
      h("p", {}, `${recs.length} rijen: ${recs.length - nFout - nDub} in orde, ${nDub} dubbel, ${nFout} met fouten.`,
        nieuweKlassen.length ? ` Nieuwe klassen die worden aangemaakt: ${nieuweKlassen.join(", ")}.` : ""),
      h("div", { klas: "scroll" }, h("table", { klas: "lijst import" },
        h("thead", {}, h("tr", {}, ["", "Rij", "Naam", "Klas", "Leerling-ID", "Opmerking"].map(t => h("th", {}, t)))),
        h("tbody", {}, recs.map(r => h("tr", { klas: r.fouten.length ? "rij-fout" : r.dubbel ? "rij-dubbel" : "" },
          h("td", {}, h("input", { type: "checkbox", checked: r.kies, disabled: r.fouten.length > 0, "aria-label": `Rij ${r.nr}`, onchange: (e) => { r.kies = e.target.checked; bijwerken(); } })),
          h("td", {}, r.nr), h("td", {}, r.naam), h("td", {}, r.klasNaam), h("td", {}, r.leerlingNr),
          h("td", {}, r.fouten.map(t => h("span", { klas: "tag fout" }, t)), r.dubbel && h("span", { klas: "tag dubbel" }, r.dubbel))))))),
      h("div", { klas: "acties" }, knop, h("button", { klas: "knop licht", type: "button", onclick: () => stap2(koppenBew, rijen) }, "⬅️ Terug")));
    bijwerken();
  }
  stap1();
}
