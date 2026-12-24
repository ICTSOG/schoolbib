import { h, melding, foutTekst, laadXLSX, tijdMs, datumTekst, uniek } from "./util.js";
import { laadAlleUitleningen } from "./db-uitleen.js";
import { bereken, jaarOpties, jaarVanLening } from "./stats.js";
import { coverEl } from "./boeken.js";
import { MEDIA, ICOON } from "./medium.js";

const TABS = [["overzicht", "📊 Overzicht"], ["boeken", "📚 Meest gelezen boeken"], ["genres", "🎭 Genres"], ["auteurs", "✍️ Auteurs"], ["recent", "🆕 Recent toegevoegd"]];
const nl = (a, b) => String(a).localeCompare(String(b), "nl", { numeric: true, sensitivity: "base" });

const balken = (rijen, label) => {
  const max = Math.max(1, ...rijen.map(r => r.n));
  return h("div", { klas: "balken" }, rijen.map((r, i) => h("div", { klas: "balkrij" }, h("span", { klas: "balklabel" }, `${i + 1}. ${label(r)}`),
    h("span", { klas: "balkvak" }, h("span", { klas: "balk", style: `width:${Math.round((r.n / max) * 100)}%` })), h("span", { klas: "balkgetal" }, r.n))));
};
const kolommen = (rijen) => {
  const max = Math.max(1, ...rijen.map(r => r.n));
  return h("div", { klas: "kolommen" }, rijen.map(r => h("div", { klas: "kolom" }, h("span", { klas: "kolgetal" }, r.n || ""),
    h("span", { klas: "kolbalk", style: `height:${Math.round((r.n / max) * 100)}%` }), h("span", { klas: "kollabel" }, r.naam))));
};

// Coverkaart met rangnummer en aantal
function wandKaart(r, i, ondertitel) {
  return h("a", { klas: "coverkaart", href: `#/boek/${r.id}` },
    i != null && h("span", { klas: "rang" + (i < 3 ? ` rang${i + 1}` : "") }, i + 1),
    coverEl({ coverUrl: r.coverUrl, titel: r.naam || r.titel, medium: r.medium }, "cover"),
    h("strong", {}, r.naam || r.titel), h("span", { klas: "sub" }, r.auteur || ""), h("span", { klas: "aantal" }, ondertitel));
}

export async function renderStatistieken(root, ctx) {
  const loans = (await laadAlleUitleningen(ctx.profiel)).filter(l => tijdMs(l.datumUit) > 0);
  await ctx.laadLeerlingen();
  const jaren = jaarOpties(loans);
  const f = { jaar: jaren.includes(ctx.school.schooljaar) ? ctx.school.schooljaar : (jaren[0] || ""), klassen: new Set(), leerlingId: "", medium: "" };
  let tab = "overzicht", s;
  const filterBalk = h("div", { klas: "statfilters" }), tabbalk = h("div", { klas: "tabs" }), uit = h("div", {});
  const inJaar = (l) => !f.jaar || jaarVanLening(l) === f.jaar;

  function tekenFilters() {
    const klasNamen = uniek([...loans.filter(inJaar).map(l => l.klasNaam).filter(Boolean)]).sort(nl);
    [...f.klassen].forEach(k => { if (!klasNamen.includes(k)) f.klassen.delete(k); });
    const inKlas = (l) => !f.klassen.size || f.klassen.has(l.klasNaam);
    const lezers = new Map();
    loans.filter(l => inJaar(l) && inKlas(l) && l.leerlingId !== "anoniem").forEach(l => lezers.set(l.leerlingId, l.leerlingNaam));
    if (f.leerlingId && !lezers.has(f.leerlingId)) f.leerlingId = "";

    const jaarSel = h("select", { "aria-label": "Schooljaar", onchange: (e) => { f.jaar = e.target.value; ververs(); } },
      h("option", { value: "" }, "Alle schooljaren"), jaren.map(j => h("option", { value: j, selected: j === f.jaar }, j)));
    const klasTekst = f.klassen.size ? `Klassen: ${[...f.klassen].sort(nl).join(", ")}` : "Alle klassen";
    const klasKeuze = h("details", { klas: "klasfilter" }, h("summary", {}, klasTekst),
      h("div", { klas: "klaslijst" }, klasNamen.length ? klasNamen.map(k => h("label", { klas: "vink" },
        h("input", { type: "checkbox", checked: f.klassen.has(k), onchange: (e) => { e.target.checked ? f.klassen.add(k) : f.klassen.delete(k); ververs(true); } }), ` ${k}`))
        : h("span", { klas: "hint" }, "Geen klassen in deze periode.")),
      f.klassen.size > 0 && h("button", { klas: "knop licht klein", type: "button", onclick: () => { f.klassen.clear(); ververs(); } }, "Alle klassen"));
    const leerlingSel = h("select", { "aria-label": "Leerling", onchange: (e) => { f.leerlingId = e.target.value; ververs(true); } },
      h("option", { value: "" }, "Alle leerlingen"), [...lezers.entries()].sort((a, b) => nl(a[1], b[1])).map(([id, naam]) => h("option", { value: id, selected: id === f.leerlingId }, naam)));
    const mediumSel = h("select", { "aria-label": "Medium", onchange: (e) => { f.medium = e.target.value; ververs(); } },
      h("option", { value: "" }, "Alle media"), MEDIA.map(m => h("option", { value: m, selected: m === f.medium }, `${ICOON[m]} ${m}`)));
    filterBalk.replaceChildren(jaarSel, klasKeuze, leerlingSel, mediumSel,
      h("button", { klas: "knop licht klein", type: "button", onclick: () => { Object.assign(f, { klassen: new Set(), leerlingId: "", medium: "" }); ververs(); } }, "Filters wissen"));
  }

  function tekenTabs() {
    tabbalk.replaceChildren(TABS.map(([k, t]) => h("button", { type: "button", klas: "tab" + (k === tab ? " actief" : ""), onclick: () => { tab = k; tekenTabs(); toon(); } }, t)));
  }

  function toon() {
    s = bereken(loans, ctx.boeken, ctx.leerlingen, f.jaar, { klassen: [...f.klassen], leerlingId: f.leerlingId, medium: f.medium });
    const leeg = h("p", { klas: "hint" }, "Geen uitleningen voor deze keuze.");
    const cijfers = h("div", { klas: "cijfers" },
      h("div", { klas: "cijfer" }, h("strong", {}, s.totaal), h("span", {}, "uitleningen")),
      h("div", { klas: "cijfer" }, h("strong", {}, s.lezers), h("span", {}, "leerlingen lazen")),
      h("div", { klas: "cijfer" }, h("strong", {}, s.gemiddeld), h("span", {}, "per lezer")),
      h("div", { klas: "cijfer" }, h("strong", {}, s.nooit.length), h("span", {}, "nooit uitgeleend")));
    if (tab === "overzicht") uit.replaceChildren(cijfers,
      h("h2", {}, f.jaar ? `Uitleningen per maand (${f.jaar})` : "Uitleningen per schooljaar"), kolommen(s.perPeriode),
      h("h2", {}, "Actiefste klassen"), s.klassen.length ? balken(s.klassen.slice(0, 10), r => r.leerlingen ? `${r.naam} (${r.leerlingen} leerlingen)` : r.naam) : leeg,
      h("h2", {}, "Actiefste leerlingen"), s.leerlingen.length ? balken(s.leerlingen.slice(0, 10), r => `${r.naam}${r.klas ? ` (${r.klas})` : ""}`) : leeg,
      h("h2", {}, `Nooit uitgeleend (${s.nooit.length})`),
      s.nooit.length ? h("ul", { klas: "gelezen" }, s.nooit.slice(0, 40).map(b => h("li", {}, h("a", { href: `#/boek/${b.id}` }, b.titel), b.auteur ? ` — ${b.auteur}` : "")),
        s.nooit.length > 40 && h("li", { klas: "hint" }, `… en nog ${s.nooit.length - 40} (zie het Excel-bestand)`)) : h("p", { klas: "hint" }, "Alles werd al eens uitgeleend. 🎉"));
    else if (tab === "boeken") {
      const top = s.boeken.slice(0, 20);
      const volgorde = top.length >= 3 ? [1, 0, 2] : top.map((_, i) => i); // podium: nr. 2 – nr. 1 – nr. 3
      uit.replaceChildren(h("h2", {}, "Top 20 meest gelezen"), top.length ? [
        h("div", { klas: "podium" }, volgorde.map(i => h("div", { klas: `podiumplek p${i + 1}` }, wandKaart(top[i], i, `${top[i].n}× gelezen`)))),
        h("div", { klas: "coverwand" }, top.slice(3).map((r, i) => wandKaart(r, i + 3, `${r.n}× gelezen`))),
        h("details", { klas: "lijstdetails" }, h("summary", {}, "Toon als lijst"), balken(top, r => r.naam))] : leeg);
    } else if (tab === "genres") uit.replaceChildren(h("h2", {}, "Top 20 meest gelezen genres"), s.genres.length ? balken(s.genres.slice(0, 20), r => r.naam) : leeg,
      h("p", { klas: "hint" }, "Een boek met meerdere genres telt voor elk genre mee."));
    else if (tab === "auteurs") uit.replaceChildren(h("h2", {}, "Top 20 meest gelezen auteurs"), s.auteurs.length ? balken(s.auteurs.slice(0, 20), r => r.naam) : leeg);
    else uit.replaceChildren(h("h2", {}, "Meest recente toevoegingen"),
      s.recent.length ? h("div", { klas: "coverwand" }, s.recent.slice(0, 20).map(b => h("a", { klas: "coverkaart", href: `#/boek/${b.id}` },
        coverEl(b, "cover"), h("strong", {}, b.titel), h("span", { klas: "sub" }, b.auteur || ""), h("span", { klas: "aantal" }, `${ICOON[b.medium] || ICOON.Boek} ${datumTekst(new Date(b._ms))}`))))
        : h("p", { klas: "hint" }, "Nog niets toegevoegd."));
  }
  function ververs(houdFilters = false) { tekenFilters(); toon(); if (houdFilters) filterBalk.querySelector("details")?.setAttribute("open", ""); }

  const exporteer = async () => {
    try {
      const X = await laadXLSX(), wb = X.utils.book_new();
      const blad = (naam, rijen) => X.utils.book_append_sheet(wb, X.utils.aoa_to_sheet(rijen), naam);
      const lez = f.leerlingId ? (ctx.leerlingen.find(l => l.id === f.leerlingId)?.naam || "1 leerling") : "alle";
      blad("Samenvatting", [["Schooljaar", f.jaar || "alle"], ["Klassen", f.klassen.size ? [...f.klassen].join(", ") : "alle"], ["Leerling", lez], ["Medium", f.medium || "alle"],
        ["Uitleningen", s.totaal], ["Leerlingen die lazen", s.lezers], ["Per lezer", s.gemiddeld], ["Nooit uitgeleend", s.nooit.length]]);
      blad("Per periode", [["Periode", "Uitleningen"], ...s.perPeriode.map(p => [p.naam, p.n])]);
      blad("Meest gelezen boeken", [["Titel", "Auteur", "Medium", "Uitleningen"], ...s.boeken.map(b => [b.naam, b.auteur, b.medium, b.n])]);
      blad("Genres", [["Genre", "Uitleningen"], ...s.genres.map(g => [g.naam, g.n])]);
      blad("Auteurs", [["Auteur", "Uitleningen"], ...s.auteurs.map(a => [a.naam, a.n])]);
      blad("Klassen", [["Klas", "Leerlingen", "Uitleningen"], ...s.klassen.map(k => [k.naam, k.leerlingen, k.n])]);
      blad("Leerlingen", [["Naam", "Klas", "Uitleningen"], ...s.leerlingen.map(l => [l.naam, l.klas || "", l.n])]);
      blad("Recent toegevoegd", [["Titel", "Auteur", "Medium", "Toegevoegd"], ...s.recent.map(b => [b.titel, b.auteur || "", b.medium || "Boek", new Date(b._ms).toISOString().slice(0, 10)])]);
      blad("Nooit uitgeleend", [["Titel", "Auteur", "Medium", "Standplaats", "Exemplaren"], ...s.nooit.map(b => [b.titel, b.auteur || "", b.medium || "Boek", b.standplaats || "", b.aantalExemplaren || 0])]);
      X.writeFile(wb, `statistieken-${f.jaar || "alle-jaren"}.xlsx`);
    } catch (e) { melding(foutTekst(e), "fout"); }
  };

  root.append(h("a", { klas: "terug", href: "#/beheer" }, "← Beheer"), h("h1", {}, "Statistieken"),
    filterBalk, h("div", {}, h("button", { klas: "knop licht klein", type: "button", onclick: exporteer }, "📊 Exporteren naar Excel")), tabbalk, uit);
  tekenFilters(); tekenTabs(); toon();
}
