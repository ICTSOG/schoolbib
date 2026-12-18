import { h, melding, foutTekst, datumTekst, tijdMs } from "./util.js";
import { laadReservaties, annuleerReservatie, zetVoorAan } from "./db-uitleen.js";

export async function renderReservaties(root, ctx) {
  const lijst = await laadReservaties(ctx.profiel);
  const groepen = new Map();
  lijst.forEach(r => { if (!groepen.has(r.boekId)) groepen.set(r.boekId, []); groepen.get(r.boekId).push(r); });
  const ververs = () => { root.replaceChildren(); return renderReservaties(root, ctx); };
  const doe = (f, boekId) => async () => { try { await f(); await ctx.herlaadBoek(boekId); ververs(); } catch (e) { melding(foutTekst(e), "fout"); } };

  root.append(h("h1", {}, "Reservaties"),
    h("p", { klas: "hint" }, "Leerlingen reserveren een boek dat uitgeleend is. Komt het terug, dan wordt het apart gelegd voor de eerste in de rij."),
    groepen.size === 0 ? h("div", { klas: "leeg" }, h("p", {}, "📌 Geen reservaties.")) :
      [...groepen.entries()].sort((a, b) => a[1][0].boekTitel.localeCompare(b[1][0].boekTitel, "nl")).map(([boekId, rs]) => {
        rs.sort((a, b) => (a.status === "klaar" ? 0 : 1) - (b.status === "klaar" ? 0 : 1) || tijdMs(a.datum) - tijdMs(b.datum));
        const wachtend = rs.filter(r => r.status === "wachtend");
        return h("section", { klas: "reskaart" }, h("h2", {}, h("a", { href: `#/boek/${boekId}` }, rs[0].boekTitel)),
          h("ul", { klas: "veldenlijst" }, rs.map(r => h("li", {},
            h("a", { href: `#/leerling/${r.leerlingId}` }, r.leerlingNaam), ` (${r.klasNaam}) — `,
            r.status === "klaar" ? h("span", { klas: "tag opm" }, "staat klaar") : `plaats ${wachtend.indexOf(r) + 1} · ${datumTekst(r.datum)}`,
            r.status === "klaar" && h("a", { klas: "knop klein", href: `#/uitlenen/${r.leerlingId}` }, "📤 Uitlenen"),
            r.status === "wachtend" && wachtend.indexOf(r) > 0 && h("button", { klas: "knop licht klein", type: "button", onclick: doe(() => zetVoorAan(r, wachtend[0]), boekId) }, "⬆️ Eerste"),
            h("button", { klas: "knop licht klein", type: "button", onclick: () => { if (confirm("Deze reservatie annuleren?")) doe(() => annuleerReservatie(ctx.profiel, r), boekId)(); } }, "Annuleren")))));
      }));
}
