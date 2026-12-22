import { h, norm, melding, foutTekst, datumTekst, teLaat, tijdMs, naarSimpel, bewaarBestand } from "./util.js";
import { exportLeerling } from "./db-onderhoud.js";
import { laadOpenUitleningen, laadUitleningenLeerling, laadReservatiesLeerling, neemTerug, annuleerReservatie } from "./db-uitleen.js";
import { bewaarLeerling, maakKlas, hernoemKlas, nieuweKaartcode, verwijderLeerling } from "./db-leerlingen.js";
import { db, doc, deleteDoc } from "./firebase.js";

// Zoekveld om snel een leerling te kiezen (ook gebruikt bij uitlenen en reservaties).
export function leerlingKiezer(ctx, bijKeuze) {
  const lijst = h("div", { klas: "kieslijst" });
  const zoek = h("input", { type: "search", placeholder: "🔍 Zoek leerling op naam of klas…", "aria-label": "Zoek leerling" });
  zoek.addEventListener("input", () => {
    const w = norm(zoek.value).split(/\s+/).filter(Boolean);
    lijst.replaceChildren();
    if (!w.length) return;
    ctx.leerlingen.filter(l => w.every(x => norm(`${l.naam} ${l.klasNaam}`).includes(x))).slice(0, 8)
      .forEach(l => lijst.append(h("button", { type: "button", klas: "kies", onclick: () => bijKeuze(l) }, `${l.naam} (${l.klasNaam})`)));
    if (!lijst.children.length) lijst.append(h("p", { klas: "hint" }, "Niemand gevonden."));
  });
  return h("div", {}, zoek, lijst);
}

export async function renderLeerlingen(root, ctx, klasId) {
  await ctx.laadLeerlingen();
  const open = await laadOpenUitleningen(ctx.profiel).catch(() => []);
  const aantal = {};
  open.forEach(l => { aantal[l.leerlingId] = (aantal[l.leerlingId] || 0) + 1; });
  const staat = { zoek: "", klas: klasId || "" };
  const resultaat = h("div", {}), teller = h("div", { klas: "teller" });

  const zoek = h("input", { type: "search", placeholder: "🔍 Zoek op naam of leerling-ID…", "aria-label": "Zoeken" });
  const klasSel = h("select", { "aria-label": "Klas" }, h("option", { value: "" }, "Alle klassen"),
    ctx.klassen.map(k => h("option", { value: k.id, selected: k.id === staat.klas }, k.naam)));
  zoek.addEventListener("input", () => { staat.zoek = zoek.value; toon(); });
  klasSel.addEventListener("change", () => { staat.klas = klasSel.value; toon(); });

  function toon() {
    const w = norm(staat.zoek).split(/\s+/).filter(Boolean);
    const lijst = ctx.leerlingen.filter(l => (!staat.klas || l.klasId === staat.klas) &&
      w.every(x => norm(`${l.naam} ${l.leerlingNr}`).includes(x)));
    teller.textContent = `${lijst.length} van ${ctx.leerlingen.length} leerlingen`;
    resultaat.replaceChildren(lijst.length ? h("div", { klas: "scroll" }, h("table", { klas: "lijst" },
      h("thead", {}, h("tr", {}, ["Naam", "Klas", "Leerling-ID", "Kaartje", "Boeken nu"].map(t => h("th", {}, t)))),
      h("tbody", {}, lijst.map(l => h("tr", { onclick: () => { location.hash = `#/leerling/${l.id}`; } },
        h("td", {}, h("a", { href: `#/leerling/${l.id}` }, l.naam)), h("td", {}, l.klasNaam), h("td", {}, l.leerlingNr || ""),
        h("td", {}, l.authUid ? "✔" : "—"), h("td", {}, aantal[l.id] || 0))))))
      : h("div", { klas: "leeg" }, h("p", {}, ctx.leerlingen.length ? "Geen leerlingen gevonden." : "👧 Nog geen leerlingen. Voeg ze toe of importeer een Excel-bestand.")));
  }

  root.append(h("h1", {}, "Leerlingen"),
    h("div", { klas: "acties" },
      h("a", { klas: "knop", href: "#/leerlingen/nieuw" }, "➕ Leerling"),
      h("a", { klas: "knop", href: "#/leerlingen/importeren" }, "📥 Importeren"),
      h("a", { klas: "knop oranje", href: "#/kaartjes" }, "🪪 Kaartjes"),
      h("a", { klas: "knop licht", href: "#/klassen" }, "🏫 Klassen")),
    h("div", { klas: "balk twee" }, zoek, klasSel), teller, resultaat);
  toon();
}

export async function renderLeerlingForm(root, ctx, id) {
  await ctx.laadLeerlingen();
  const l = id ? ctx.leerlingen.find(x => x.id === id) : null;
  if (id && !l) throw new Error("Leerling niet gevonden.");
  const naam = h("input", { type: "text", required: true, maxlength: 80, waarde: l?.naam || "" });
  const nr = h("input", { type: "text", maxlength: 40, waarde: l?.leerlingNr || "" });
  const nieuweKlas = h("input", { type: "text", maxlength: 30, placeholder: "bv. 3A" });
  const nieuweRij = h("div", { klas: "formrij verborgen" }, h("label", {}, "Naam van de nieuwe klas", nieuweKlas));
  const klasSel = h("select", {}, h("option", { value: "" }, "— kies een klas —"),
    ctx.klassen.map(k => h("option", { value: k.id, selected: l?.klasId === k.id }, k.naam)),
    h("option", { value: "__nieuw" }, "➕ Nieuwe klas…"));
  klasSel.addEventListener("change", () => nieuweRij.classList.toggle("verborgen", klasSel.value !== "__nieuw"));

  const bewaar = async (e) => {
    e.preventDefault();
    try {
      const n = naam.value.trim();
      if (!n) throw new Error("Vul een naam in.");
      if (nr.value.trim() && ctx.leerlingen.some(x => x.id !== id && x.leerlingNr === nr.value.trim()))
        throw new Error("Dit leerling-ID wordt al gebruikt.");
      let klasId = klasSel.value, klasNaam;
      if (!klasId) throw new Error("Kies een klas.");
      if (klasId === "__nieuw") {
        klasNaam = nieuweKlas.value.trim();
        if (!klasNaam) throw new Error("Vul de naam van de nieuwe klas in.");
        const bestaand = ctx.klassen.find(k => norm(k.naam) === norm(klasNaam));
        klasId = bestaand ? bestaand.id : await maakKlas(ctx.profiel, klasNaam);
        if (bestaand) klasNaam = bestaand.naam;
      } else klasNaam = ctx.klassen.find(k => k.id === klasId).naam;
      const nieuwId = await bewaarLeerling(ctx.profiel, id, { naam: n, klasId, klasNaam, leerlingNr: nr.value.trim(), authUid: l?.authUid });
      await ctx.laadLeerlingen(true);
      melding("Leerling bewaard ✔");
      location.hash = `#/leerling/${nieuwId}`;
    } catch (err) { melding(foutTekst(err), "fout"); }
  };

  root.append(h("a", { klas: "terug", href: id ? `#/leerling/${id}` : "#/leerlingen" }, "← Terug"),
    h("h1", {}, id ? "Leerling bewerken" : "Leerling toevoegen"),
    h("form", { klas: "formulier", onsubmit: bewaar },
      h("div", { klas: "formrij" }, h("label", {}, "Naam *", naam)),
      h("div", { klas: "formrij" }, h("label", {}, "Klas *", klasSel)), nieuweRij,
      h("div", { klas: "formrij" }, h("label", {}, "Leerling-ID (optioneel)", nr), h("small", {}, "Het nummer uit je schooladministratie. Handig om dubbels te vermijden.")),
      h("div", { klas: "acties" }, h("button", { klas: "knop groen", type: "submit" }, "💾 Bewaren"),
        h("a", { klas: "knop licht", href: id ? `#/leerling/${id}` : "#/leerlingen" }, "Annuleren"))));
}

export async function renderLeerling(root, ctx, id) {
  await ctx.laadLeerlingen();
  const l = ctx.leerlingen.find(x => x.id === id);
  if (!l) { root.append(h("p", {}, "Deze leerling bestaat niet (meer). ", h("a", { href: "#/leerlingen" }, "Terug"))); return; }
  const [leningen, res] = await Promise.all([laadUitleningenLeerling(ctx.profiel, id), laadReservatiesLeerling(ctx.profiel, id)]);
  const nu = leningen.filter(x => x.status === "uit");
  const hist = leningen.filter(x => x.status === "terug").sort((a, b) => tijdMs(b.datumUit) - tijdMs(a.datumUit));
  const ververs = () => { root.replaceChildren(); return renderLeerling(root, ctx, id); };

  const terug = async (x) => {
    try {
      const r = await neemTerug(ctx.profiel, x);
      await ctx.herlaadBoek(x.boekId);
      melding(r.klaarVoor ? `Teruggebracht. Leg apart voor ${r.klaarVoor} (${r.klas}).` : "Teruggebracht ✔");
      ververs();
    } catch (e) { melding(foutTekst(e), "fout"); }
  };
  const annuleer = async (r) => {
    try { await annuleerReservatie(ctx.profiel, r); await ctx.herlaadBoek(r.boekId); ververs(); } catch (e) { melding(foutTekst(e), "fout"); }
  };

  root.append(h("a", { klas: "terug", href: "#/leerlingen" }, "← Alle leerlingen"),
    h("h1", {}, l.naam),
    h("p", {}, `Klas ${l.klasNaam}`, l.leerlingNr ? ` · leerling-ID ${l.leerlingNr}` : "", ` · kaartje: ${l.authUid ? "gemaakt" : "nog niet gemaakt"}`),
    h("div", { klas: "acties" },
      h("a", { klas: "knop", href: `#/leerling/${id}/bewerken` }, "✏️ Bewerken"),
      h("a", { klas: "knop oranje", href: `#/kaartjes/leerling/${id}` }, "🪪 Kaartje"),
      h("a", { klas: "knop licht", href: `#/uitlenen/${id}` }, "🔄 Uitlenen"),
      h("button", { klas: "knop licht", type: "button", onclick: async () => {
        try { bewaarBestand(`gegevens-${l.naam.replace(/[^\w-]+/g, "_")}.json`, JSON.stringify(naarSimpel(await exportLeerling(ctx.profiel, l, ctx.beoordelingen)), null, 1), "application/json"); }
        catch (e) { melding(foutTekst(e), "fout"); }
      } }, "📄 Gegevens exporteren"),
      l.authUid && h("button", { klas: "knop licht", type: "button", onclick: async () => {
        if (!confirm("Een nieuw kaartje maken? Het oude kaartje werkt dan niet meer.")) return;
        try { await nieuweKaartcode(ctx.profiel, l); melding("Nieuwe code gemaakt. Druk het kaartje opnieuw af."); location.hash = `#/kaartjes/leerling/${id}`; }
        catch (e) { melding(foutTekst(e), "fout"); }
      } }, "🔄 Nieuw kaartje (verloren)"),
      ctx.beheerder && h("button", { klas: "knop gevaar", type: "button", onclick: async () => {
        if (!confirm(`“${l.naam}” verwijderen?\nDe uitleenhistoriek blijft bestaan, maar zonder naam.`)) return;
        try { await verwijderLeerling(ctx.profiel, l); await ctx.laadLeerlingen(true); melding("Leerling verwijderd."); location.hash = "#/leerlingen"; }
        catch (e) { melding(foutTekst(e), "fout"); }
      } }, "🗑️ Verwijderen")),
    h("h2", {}, `Nu uitgeleend (${nu.length})`),
    nu.length ? h("ul", { klas: "veldenlijst" }, nu.map(x => h("li", {},
      h("a", { href: `#/boek/${x.boekId}` }, x.boekTitel), ` — tegen ${datumTekst(x.vervaldatum)}`,
      teLaat(x) && h("span", { klas: "tag fout" }, "te laat"), x.terugmelding && h("span", { klas: "tag opm" }, "leerling meldde terugbrengen"),
      h("button", { klas: "knop klein", type: "button", onclick: () => terug(x) }, "↩️ Terug")))) : h("p", { klas: "hint" }, "Geen boeken."),
    res.length > 0 && h("h2", {}, "Reservaties"),
    res.length > 0 && h("ul", { klas: "veldenlijst" }, res.map(r => h("li", {},
      h("a", { href: `#/boek/${r.boekId}` }, r.boekTitel), r.status === "klaar" ? " — staat klaar" : " — wacht in de rij",
      h("button", { klas: "knop licht klein", type: "button", onclick: () => annuleer(r) }, "Annuleren")))),
    h("h2", {}, "Uitleenhistoriek"),
    hist.length ? h("div", { klas: "scroll" }, h("table", { klas: "lijst" },
      h("thead", {}, h("tr", {}, ["Boek", "Uitgeleend", "Terug"].map(t => h("th", {}, t)))),
      h("tbody", {}, hist.map(x => h("tr", {}, h("td", {}, h("a", { href: `#/boek/${x.boekId}` }, x.boekTitel)),
        h("td", {}, datumTekst(x.datumUit)), h("td", {}, datumTekst(x.datumIn)))))))
      : h("p", { klas: "hint" }, "Nog geen afgeronde uitleningen."));
}

export async function renderKlassen(root, ctx) {
  await ctx.laadLeerlingen();
  const aantal = (k) => ctx.leerlingen.filter(l => l.klasId === k.id).length;
  const naam = h("input", { type: "text", maxlength: 30, placeholder: "bv. 3A" });
  root.append(h("a", { klas: "terug", href: "#/leerlingen" }, "← Leerlingen"), h("h1", {}, "Klassen"),
    ctx.klassen.length ? h("table", { klas: "lijst" }, h("thead", {}, h("tr", {}, ["Klas", "Leerlingen", ""].map(t => h("th", {}, t)))),
      h("tbody", {}, ctx.klassen.map(k => h("tr", {},
        h("td", {}, h("a", { href: `#/leerlingen/klas/${k.id}` }, k.naam)), h("td", {}, aantal(k)),
        h("td", {}, h("a", { klas: "knop licht klein", href: `#/kaartjes/klas/${k.id}` }, "🪪 Kaartjes"),
          h("button", { klas: "knop licht klein", type: "button", onclick: async () => {
            const n = (prompt("Nieuwe naam voor deze klas:", k.naam) || "").trim();
            if (!n || n === k.naam) return;
            try { await hernoemKlas(k, n, ctx.leerlingen); await ctx.laadLeerlingen(true); root.replaceChildren(); renderKlassen(root, ctx); }
            catch (e) { melding(foutTekst(e), "fout"); }
          } }, "✏️ Hernoemen"),
          aantal(k) === 0 && h("button", { klas: "knop gevaar klein", type: "button", onclick: async () => {
            if (!confirm(`Klas “${k.naam}” verwijderen?`)) return;
            try { await deleteDoc(doc(db, "klassen", k.id)); await ctx.laadLeerlingen(true); root.replaceChildren(); renderKlassen(root, ctx); }
            catch (e) { melding(foutTekst(e), "fout"); }
          } }, "🗑️"))))))
      : h("p", {}, "Nog geen klassen. Ze worden vanzelf aangemaakt bij het toevoegen of importeren van leerlingen."),
    h("h2", {}, "Nieuwe klas"), h("div", { klas: "isbnrij" }, naam,
      h("button", { klas: "knop groen", type: "button", onclick: async () => {
        const n = naam.value.trim();
        if (!n) return;
        if (ctx.klassen.some(k => norm(k.naam) === norm(n))) { melding("Deze klas bestaat al.", "fout"); return; }
        try { await maakKlas(ctx.profiel, n); await ctx.laadLeerlingen(true); root.replaceChildren(); renderKlassen(root, ctx); }
        catch (e) { melding(foutTekst(e), "fout"); }
      } }, "➕ Toevoegen")));
}
