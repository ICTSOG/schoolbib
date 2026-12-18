import { h, melding, foutTekst, laadXLSX, tijdMs } from "./util.js";
import { laadAlleUitleningen } from "./db-uitleen.js";
import { bereken, jaarOpties } from "./stats.js";

const balken = (rijen, label) => {
  const max = Math.max(1, ...rijen.map(r => r.n));
  return h("div", { klas: "balken" }, rijen.map(r => h("div", { klas: "balkrij" }, h("span", { klas: "balklabel" }, label(r)),
    h("span", { klas: "balkvak" }, h("span", { klas: "balk", style: `width:${Math.round((r.n / max) * 100)}%` })), h("span", { klas: "balkgetal" }, r.n))));
};
const kolommen = (rijen) => {
  const max = Math.max(1, ...rijen.map(r => r.n));
  return h("div", { klas: "kolommen" }, rijen.map(r => h("div", { klas: "kolom" }, h("span", { klas: "kolgetal" }, r.n || ""),
    h("span", { klas: "kolbalk", style: `height:${Math.round((r.n / max) * 100)}%` }), h("span", { klas: "kollabel" }, r.naam))));
};

export async function renderStatistieken(root, ctx) {
  const loans = (await laadAlleUitleningen(ctx.profiel)).filter(l => tijdMs(l.datumUit) > 0);
  await ctx.laadLeerlingen();
  const jaren = jaarOpties(loans);
  let jaar = jaren.includes(ctx.school.schooljaar) ? ctx.school.schooljaar : (jaren[0] || "");
  const uit = h("div", {});
  let s;

  const sel = h("select", { "aria-label": "Schooljaar", onchange: (e) => { jaar = e.target.value; toon(); } },
    h("option", { value: "" }, "Alle schooljaren"), jaren.map(j => h("option", { value: j, selected: j === jaar }, j)));

  function toon() {
    s = bereken(loans, ctx.boeken, ctx.leerlingen, jaar);
    uit.replaceChildren(
      h("div", { klas: "cijfers" },
        h("div", { klas: "cijfer" }, h("strong", {}, s.totaal), h("span", {}, "uitleningen")),
        h("div", { klas: "cijfer" }, h("strong", {}, s.lezers), h("span", {}, "leerlingen lazen")),
        h("div", { klas: "cijfer" }, h("strong", {}, s.gemiddeld), h("span", {}, "boeken per lezer")),
        h("div", { klas: "cijfer" }, h("strong", {}, s.nooit.length), h("span", {}, "boeken nooit uitgeleend"))),
      h("h2", {}, jaar ? `Uitleningen per maand (${jaar})` : "Uitleningen per schooljaar"), kolommen(s.perPeriode),
      h("h2", {}, "Meest gelezen boeken"), s.boeken.length ? balken(s.boeken.slice(0, 10), r => r.naam) : h("p", { klas: "hint" }, "Nog geen uitleningen."),
      h("h2", {}, "Actiefste klassen"), s.klassen.length ? balken(s.klassen.slice(0, 10), r => r.leerlingen ? `${r.naam} (${r.leerlingen} leerlingen)` : r.naam) : h("p", { klas: "hint" }, "Nog geen gegevens."),
      h("h2", {}, "Actiefste leerlingen"), s.leerlingen.length ? balken(s.leerlingen.slice(0, 10), r => `${r.naam}${r.klas ? ` (${r.klas})` : ""}`) : h("p", { klas: "hint" }, "Nog geen gegevens."),
      h("h2", {}, `Boeken die nooit uitgeleend werden (${s.nooit.length})`),
      s.nooit.length ? h("ul", { klas: "gelezen" }, s.nooit.slice(0, 40).map(b => h("li", {}, h("a", { href: `#/boek/${b.id}` }, b.titel), b.auteur ? ` — ${b.auteur}` : "")),
        s.nooit.length > 40 && h("li", { klas: "hint" }, `… en nog ${s.nooit.length - 40} (zie het Excel-bestand)`)) : h("p", { klas: "hint" }, "Alle boeken werden al eens uitgeleend. 🎉"));
  }

  const exporteer = async () => {
    try {
      const X = await laadXLSX(), wb = X.utils.book_new();
      const blad = (naam, rijen) => X.utils.book_append_sheet(wb, X.utils.aoa_to_sheet(rijen), naam);
      blad("Samenvatting", [["Schooljaar", jaar || "alle"], ["Uitleningen", s.totaal], ["Leerlingen die lazen", s.lezers], ["Boeken per lezer", s.gemiddeld], ["Boeken nooit uitgeleend", s.nooit.length]]);
      blad("Per periode", [["Periode", "Uitleningen"], ...s.perPeriode.map(p => [p.naam, p.n])]);
      blad("Meest gelezen", [["Titel", "Uitleningen"], ...s.boeken.map(b => [b.naam, b.n])]);
      blad("Klassen", [["Klas", "Leerlingen", "Uitleningen"], ...s.klassen.map(k => [k.naam, k.leerlingen, k.n])]);
      blad("Leerlingen", [["Naam", "Klas", "Uitleningen"], ...s.leerlingen.map(l => [l.naam, l.klas || "", l.n])]);
      blad("Nooit uitgeleend", [["Titel", "Auteur", "Standplaats", "Exemplaren"], ...s.nooit.map(b => [b.titel, b.auteur || "", b.standplaats || "", b.aantalExemplaren || 0])]);
      X.writeFile(wb, `statistieken-${jaar || "alle-jaren"}.xlsx`);
    } catch (e) { melding(foutTekst(e), "fout"); }
  };

  root.append(h("a", { klas: "terug", href: "#/beheer" }, "← Beheer"), h("h1", {}, "Statistieken"),
    h("div", { klas: "balk twee" }, sel, h("button", { klas: "knop licht klein", type: "button", onclick: exporteer }, "📊 Exporteren naar Excel")), uit);
  toon();
}
