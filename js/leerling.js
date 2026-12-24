import { h, melding, foutTekst, datumTekst, teLaat, tijdMs, sterren } from "./util.js";
import { schoonIsbn, isbnGeldig, naarIsbn13 } from "./isbn.js";
import { scanDialoog } from "./scanner.js";
import { laadUitleningenLeerling, laadReservatiesLeerling, meldTerug } from "./db-uitleen.js";
import { db, doc, deleteDoc } from "./firebase.js";
import { coverEl } from "./boeken.js";

const DAG = 86400000;
const voornaam = (n) => String(n || "").split(" ")[0];

export async function renderStart(root, ctx) {
  const tegel = (href, icoon, tekst) => h("a", { klas: "tegel", href }, h("span", { klas: "icoon" }, icoon), h("strong", {}, tekst));
  const melding_ = h("div", {});
  root.append(h("h1", { klas: "welkom" }, `Hallo ${voornaam(ctx.profiel.naam)}! 👋`), melding_,
    h("div", { klas: "tegels" }, tegel("#/zoeken", "🔍", "Boeken zoeken"), tegel("#/mijn", "📖", "Mijn boeken"), tegel("#/terugbrengen", "↩️", "Boek terugbrengen"), tegel("#/hulp", "❓", "Hoe werkt het?")));
  try {
    const grens = Date.now() + (ctx.school.herinneringVoorDagen ?? 3) * DAG;
    const dringend = (await laadUitleningenLeerling(ctx.profiel, ctx.leerling.id)).filter(l => l.status === "uit" && !l.terugmelding && tijdMs(l.vervaldatum) <= grens);
    dringend.forEach(l => melding_.append(h("div", { klas: "groot-bericht " + (teLaat(l) ? "let-op" : "") },
      teLaat(l) ? `⏰ “${l.boekTitel}” moest terug op ${datumTekst(l.vervaldatum)}. Breng het snel terug!` : `📅 “${l.boekTitel}” moet terug tegen ${datumTekst(l.vervaldatum)}.`)));
  } catch { /* geen melding als het laden mislukt */ }
}

export async function renderMijn(root, ctx) {
  const [lenen, res] = await Promise.all([laadUitleningenLeerling(ctx.profiel, ctx.leerling.id), laadReservatiesLeerling(ctx.profiel, ctx.leerling.id)]);
  const nu = lenen.filter(l => l.status === "uit"), hist = lenen.filter(l => l.status === "terug").sort((a, b) => tijdMs(b.datumIn) - tijdMs(a.datumIn));
  const boekVan = (id) => ctx.boeken.find(b => b.id === id);
  const mijnSterren = (boekId) => ctx.beoordelingen.find(x => x.boekId === boekId && x.leerlingId === ctx.leerling.id)?.sterren;
  const ververs = () => { root.replaceChildren(); return renderMijn(root, ctx); };
  const kaart = (l, extra) => h("div", { klas: "mijnkaart" }, coverEl(boekVan(l.boekId) || { titel: l.boekTitel }, "cover mini2"),
    h("div", {}, h("strong", {}, l.boekTitel), extra));

  root.append(h("h1", {}, "📖 Mijn boeken"),
    h("h2", {}, "Nu bij mij"),
    nu.length ? nu.map(l => kaart(l, [
      h("div", { klas: teLaat(l) ? "te-laat" : "" }, `Terug tegen ${datumTekst(l.vervaldatum)}`, teLaat(l) ? " — te laat!" : ""),
      l.terugmelding ? h("div", { klas: "groot-bericht ok" }, "✔ Je hebt gemeld dat je het terugbrengt. Leg het in de bak.")
        : h("button", { klas: "knop", type: "button", onclick: async () => {
          try { await meldTerug(l.id); melding("Bedankt! Leg het boek in de bak. 👍"); ververs(); } catch (e) { melding(foutTekst(e), "fout"); }
        } }, "↩️ Ik breng het terug")])) : h("p", { klas: "hint" }, "Je hebt nu geen boeken. Ga snel eentje zoeken! 🔍"),
    res.length > 0 && h("h2", {}, "Ik wacht op"),
    res.map(r => h("div", { klas: "mijnkaart" }, coverEl(boekVan(r.boekId) || { titel: r.boekTitel }, "cover mini2"),
      h("div", {}, h("strong", {}, r.boekTitel),
        r.status === "klaar" ? h("div", { klas: "groot-bericht ok" }, "🎉 Staat klaar! Vraag het aan je juf of meester.")
          : [h("div", {}, "⏳ Je staat in de wachtrij."), h("button", { klas: "knop licht", type: "button", onclick: async () => {
            await deleteDoc(doc(db, "reservaties", r.id)); ververs();
          } }, "Niet meer nodig")]))),
    h("h2", {}, "Boeken die ik las"),
    hist.length ? h("ul", { klas: "gelezen" }, hist.slice(0, 60).map(l => h("li", {}, h("a", { href: `#/boek/${l.boekId}` }, l.boekTitel), ` — ${datumTekst(l.datumIn)} `,
      mijnSterren(l.boekId) ? h("span", { klas: "sterren" }, sterren(mijnSterren(l.boekId))) : h("a", { href: `#/boek/${l.boekId}` }, "⭐ Geef sterren"))))
      : h("p", { klas: "hint" }, "Hier komt jouw leeslijst."));
}

export function renderTerugbrengen(root, ctx) {
  const uit = h("div", {});
  root.append(h("h1", {}, "↩️ Boek terugbrengen"), h("p", {}, "Scan de code op het boek dat je terugbrengt."),
    h("button", { klas: "knop groen groot", type: "button", onclick: () => scanDialoog("Houd de code op het boek voor de camera.", async (code) => {
      const lenen = (await laadUitleningenLeerling(ctx.profiel, ctx.leerling.id)).filter(l => l.status === "uit");
      const isbn = schoonIsbn(code);
      const boek = isbnGeldig(isbn) ? ctx.boeken.find(b => b.isbn === naarIsbn13(isbn)) : ctx.boeken.find(b => b.isbn && b.isbn === isbn);
      const l = lenen.find(x => x.barcode === code || (boek && x.boekId === boek.id));
      if (!l) return "Dit boek heb jij niet geleend. Probeer een ander boek.";
      await meldTerug(l.id);
      uit.replaceChildren(h("div", { klas: "groot-bericht ok" }, `✔ Bedankt! “${l.boekTitel}” is gemeld. Leg het boek in de bak.`));
      return true;
    }) }, "📷 Scan het boek"), uit,
    h("p", { klas: "hint" }, "Lukt het scannen niet? Ga naar “Mijn boeken” en druk op “Ik breng het terug”."));
}
