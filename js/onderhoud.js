import { h, melding, foutTekst } from "./util.js";
import { laadStatus, voorbereidBoeken, wisBoekCache } from "./db.js";
import { wisSchoolData, anonimiseerHistoriek, ruimVerwijderdeBoeken } from "./db-onderhoud.js";
import { laadAlleUitleningen } from "./db-uitleen.js";
import { jaarOpties } from "./stats.js";

export async function renderOnderhoud(root, ctx) {
  const zonderDatum = ctx.boeken.filter(b => !b._gew).length;
  const taak = (f, klaarTekst) => async (e) => {
    const knop = e.currentTarget; knop.disabled = true;
    try { const r = await f(); melding(klaarTekst(r)); } catch (err) { melding(foutTekst(err), "fout"); }
    knop.disabled = false;
  };
  const bevestig = (vraag) => (prompt(`${vraag}\n\nTyp de naam van de school (“${ctx.school.naam}”) om te bevestigen.`) || "") === ctx.school.naam;
  const jaren = jaarOpties(await laadAlleUitleningen(ctx.profiel).catch(() => []));
  const jaarSel = h("select", { "aria-label": "Schooljaar" }, jaren.map(j => h("option", { value: j }, j)));

  root.append(h("a", { klas: "terug", href: "#/beheer" }, "← Beheer"), h("h1", {}, "Onderhoud en privacy-opruiming"),

    h("h2", {}, "⚡ Snel laden van de boeken"),
    h("p", {}, `Laatste synchronisatie: ${laadStatus.bron || "onbekend"}.`),
    laadStatus.indexLink && h("div", { klas: "melding waarschuwing" }, "Er ontbreekt een eenmalige instelling in Firebase (een index). ",
      h("a", { href: laadStatus.indexLink, target: "_blank", rel: "noopener noreferrer" }, "Klik hier om die aan te maken"), " en wacht enkele minuten."),
    zonderDatum > 0 && h("div", {}, h("p", {}, `${zonderDatum} boeken hebben nog geen wijzigingsdatum (nodig voor snel laden).`),
      h("button", { klas: "knop", type: "button", onclick: taak(() => voorbereidBoeken(ctx.boeken), n => `${n} boeken voorbereid ✔`) }, "Boeken voorbereiden")),
    h("button", { klas: "knop licht", type: "button", onclick: async () => { await wisBoekCache(ctx.profiel.schoolId); melding("Cache gewist. Pagina laadt opnieuw…"); setTimeout(() => location.reload(), 800); } }, "🔄 Boekenlijst op dit toestel vernieuwen"),
    h("button", { klas: "knop licht", type: "button", onclick: taak(() => ruimVerwijderdeBoeken(ctx.profiel), n => `${n} verwijderde boeken definitief opgeruimd.`) }, "🧹 Verwijderde boeken opruimen"),

    h("h2", {}, "🔒 Privacy-opruiming"),
    h("p", { klas: "hint" }, "Bewaar persoonsgegevens niet langer dan nodig. Maak eerst een back-up als je gegevens nog nodig kan hebben."),
    h("div", { klas: "formrij" }, h("label", {}, "Namen anonimiseren in de uitleenhistoriek van schooljaren vóór:", jaarSel),
      h("button", { klas: "knop licht", type: "button", onclick: taak(async () => {
        if (!jaarSel.value) throw new Error("Er is nog geen uitleenhistoriek."); 
        if (!confirm(`Namen van teruggebrachte uitleningen vóór ${jaarSel.value} onomkeerbaar anoniem maken?`)) return 0;
        return anonimiseerHistoriek(ctx.profiel, jaarSel.value);
      }, n => `${n} uitleningen geanonimiseerd.`) }, "Anonimiseren")),
    h("p", {}, "Gearchiveerde leerlingen verwijder je in het ", h("a", { href: "#/archief" }, "archief"), "."),

    h("h2", {}, "⚠️ Gegevens wissen"),
    h("div", { klas: "melding waarschuwing" }, "Dit kan niet ongedaan gemaakt worden. De logins van leerlingen blijven als lege accounts in Firebase Authentication staan; zie de handleiding om die op te ruimen."),
    h("div", { klas: "acties" },
      h("button", { klas: "knop gevaar", type: "button", onclick: taak(async () => {
        if (!bevestig("ALLE leerlingdata wissen: leerlingen, klassen blijven, uitleningen, reservaties, beoordelingen, reacties en kaartjes.")) throw new Error("Niet bevestigd.");
        const r = await wisSchoolData(ctx.profiel, false); ctx._ll = false; return r;
      }, r => `Gewist: ${r.leerlingen} leerlingen, ${r.uitleningen} uitleningen.`) }, "🗑️ Alle leerlingdata wissen"),
      h("button", { klas: "knop gevaar", type: "button", onclick: taak(async () => {
        if (!bevestig("ALLES wissen: boeken, exemplaren, klassen en alle leerlingdata.")) throw new Error("Niet bevestigd.");
        const r = await wisSchoolData(ctx.profiel, true); ctx._ll = false; ctx.boeken = []; return r;
      }, r => `Alles gewist (${r.boeken} boeken, ${r.leerlingen} leerlingen).`) }, "🗑️ Alles wissen")));
}
