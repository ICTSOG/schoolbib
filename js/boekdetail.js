import { h, melding, foutTekst, beschikbaar, sterren, datumTekst, teLaat } from "./util.js";
import { layoutVan } from "./layout.js";
import { ICOON, mediumVan, heeftIsbn } from "./medium.js";
import { scoreVan, scoreTekst, renderBeoordeelBlok, toonReacties } from "./beoordelingen.js";
import { laadNotitie, laadExemplarenVoorBoek, verwijderBoek } from "./db.js";
import {
  laadUitleningenBoek, laadReservatiesBoek, neemTerug, annuleerReservatie, voegReservatieToe,
  laadUitleningenLeerling, laadReservatiesLeerling, maakReservatie
} from "./db-uitleen.js";
import { db, doc, deleteDoc } from "./firebase.js";
import { coverEl, badge } from "./boeken.js";
import { leerlingKiezer } from "./leerlingen.js";
import { resId } from "./db-uitleen.js";

const toonWaarde = (w) => typeof w === "boolean" ? (w ? "Ja" : "Nee") : w;

export async function renderDetail(root, ctx, id) {
  const b = ctx.boeken.find(x => x.id === id);
  if (!b) { root.append(h("p", {}, "Dit boek bestaat niet (meer). ", h("a", { href: ctx.personeel ? "#/boeken" : "#/zoeken" }, "Terug"))); return; }
  const kind = ctx.profiel.rol === "leerling";
  const ververs = async () => { await ctx.herlaadBoek(id); root.replaceChildren(); await renderDetail(root, ctx, id); };
  const leeg = (w) => w === undefined || w === null || w === "" || (Array.isArray(w) && !w.length);
  const rij = (l, w) => leeg(w) ? null : h("div", { klas: "info-rij" }, h("dt", {}, l), h("dd", {}, Array.isArray(w) ? w.join(", ") : toonWaarde(w)));

  const lay = layoutVan(ctx.school).velden, zie = (k) => lay[k] !== false;
  const info = kind
    ? h("dl", { klas: "info" }, zie("medium") && rij("Soort", `${ICOON[mediumVan(b)]} ${mediumVan(b)}`), zie("niveau") && rij("Leesniveau", b.niveau), zie("themas") && rij("Thema", b.themas), rij("Waar staat het?", b.standplaats))
    : h("dl", { klas: "info" }, zie("medium") && rij("Medium", `${ICOON[mediumVan(b)]} ${mediumVan(b)}`),
      zie("isbn") && rij(heeftIsbn(mediumVan(b)) ? "ISBN" : "Barcode / ISSN", b.isbn), zie("uitgever") && rij("Uitgever", b.uitgever),
      zie("paginas") && rij("Pagina’s", b.paginas), zie("publicatie") && rij("Publicatiedatum", b.publicatieDatum), rij("Toegevoegd op", datumTekst(new Date(b._ms))), zie("niveau") && rij("Leesniveau", b.niveau),
      zie("genres") && rij("Genre", b.genres), zie("themas") && rij("Thema", b.themas), zie("trefwoorden") && rij("Trefwoorden", b.trefwoorden),
      zie("standplaats") && rij("Standplaats", b.standplaats),
      zie("exemplaren") && rij("Exemplaren", `${beschikbaar(b)} beschikbaar van ${b.aantalExemplaren || 0}`),
      zie("extra") && (ctx.school.velden || []).map(v => rij(v.label, b.extra?.[v.sleutel])));
  const sc = scoreVan(ctx, b);

  const zone = h("div", { klas: "reserveer" });
  const beoordeelBox = h("div", {}), reactieBox = h("div", {});
  const personeelBlok = h("div", {});
  const kolom = h("div", { klas: "detail-info" },
    h("h1", {}, b.titel), b.auteur && h("p", { klas: "auteur" }, b.auteur),
    h("p", { klas: "sterren" }, sc.gem > 0 ? scoreTekst(sc) : (kind ? "" : "Nog geen beoordeling")),
    b.samenvatting && h("p", { klas: "samenvatting" }, b.samenvatting), info, zone, beoordeelBox, reactieBox, personeelBlok);

  root.append(h("a", { klas: "terug", href: kind ? "#/zoeken" : "#/boeken" }, "← Terug naar de boeken"),
    h("article", { klas: "detail" }, h("div", { klas: "detail-cover" }, coverEl(b, "cover groot"), badge(b)), kolom));

  const reacties = await toonReacties(ctx, id);
  if (reacties) reactieBox.append(reacties);
  if (kind) { await tekenLeerlingZone(); return; }
  if (!ctx.personeel) return;

  // Personeel: notities, exemplaren, uitleningen, wachtrij
  const notBox = h("p", { klas: "notitie" }, "…"), exBox = h("div", {}), uitBox = h("div", {}), wachtBox = h("div", {});
  laadNotitie(id).then(t => { notBox.textContent = t || "Geen notities."; });
  laadExemplarenVoorBoek(ctx.profiel, id).then(l => exBox.replaceChildren(h("ul", { klas: "exlijst" },
    l.map(e => h("li", {}, h("code", {}, e.barcode), ` — ${e.status}`)))), e => { exBox.textContent = foutTekst(e); });

  const [uit, res] = await Promise.all([laadUitleningenBoek(ctx.profiel, id), laadReservatiesBoek(ctx.profiel, id)]);
  uitBox.append(uit.length ? h("ul", { klas: "veldenlijst" }, uit.map(l => h("li", {},
    h("a", { href: `#/leerling/${l.leerlingId}` }, l.leerlingNaam), ` (${l.klasNaam}) — tegen ${datumTekst(l.vervaldatum)}`,
    teLaat(l) && h("span", { klas: "tag fout" }, "te laat"),
    h("button", { klas: "knop klein", type: "button", onclick: async () => {
      try { const r = await neemTerug(ctx.profiel, l); melding(r.klaarVoor ? `Teruggebracht. Leg apart voor ${r.klaarVoor} (${r.klas}).` : "Teruggebracht ✔"); await ververs(); }
      catch (e) { melding(foutTekst(e), "fout"); }
    } }, "↩️ Terug")))) : h("p", { klas: "hint" }, "Niet uitgeleend."));

  const wacht = res.filter(r => r.status === "wachtend");
  wachtBox.append(res.length ? h("ul", { klas: "veldenlijst" }, res.map(r => h("li", {},
    h("a", { href: `#/leerling/${r.leerlingId}` }, r.leerlingNaam), ` (${r.klasNaam}) — `,
    r.status === "klaar" ? "staat klaar" : `plaats ${wacht.indexOf(r) + 1}`,
    h("button", { klas: "knop licht klein", type: "button", onclick: async () => {
      try { await annuleerReservatie(ctx.profiel, r); await ververs(); } catch (e) { melding(foutTekst(e), "fout"); }
    } }, "Annuleren")))) : h("p", { klas: "hint" }, "Geen reservaties."));

  await ctx.laadLeerlingen();
  const voegToe = h("details", {}, h("summary", {}, "📌 Reservatie toevoegen voor een leerling"),
    leerlingKiezer(ctx, async (l) => {
      try { await voegReservatieToe(ctx.profiel, id, l); melding("Reservatie toegevoegd ✔"); await ververs(); }
      catch (e) { melding(foutTekst(e), "fout"); }
    }));

  personeelBlok.append(h("section", {},
    h("h2", {}, "Nu uitgeleend"), uitBox, h("h2", {}, "Wachtrij"), wachtBox, voegToe,
    h("h2", {}, "Eigen notities"), notBox, h("h2", {}, "Exemplaren"), exBox,
    h("div", { klas: "acties" },
      h("a", { klas: "knop", href: `#/boek/${id}/bewerk` }, "✏️ Bewerken"),
      h("a", { klas: "knop oranje", href: `#/etiketten/${id}` }, "🏷️ Etiketten"),
      h("button", { klas: "knop gevaar", type: "button", onclick: async () => {
        if (!confirm(`Ben je zeker dat je “${b.titel}” wilt verwijderen?\nAlle ${b.aantalExemplaren} exemplaren verdwijnen ook.`)) return;
        try {
          await verwijderBoek(ctx.profiel, b);
          ctx.boeken = ctx.boeken.filter(x => x.id !== id);
          melding("Boek verwijderd."); location.hash = "#/boeken";
        } catch (e) { melding(foutTekst(e), "fout"); }
      } }, "🗑️ Verwijderen"))));

  // Leerlingweergave: reserveren of weten waar het boek staat
  async function tekenLeerlingZone() {
    zone.replaceChildren();
    try {
      const [lenen, res] = await Promise.all([laadUitleningenLeerling(ctx.profiel, ctx.leerling.id), laadReservatiesLeerling(ctx.profiel, ctx.leerling.id)]);
      const heeft = lenen.some(l => l.boekId === id && l.status === "uit");
      if (lenen.some(l => l.boekId === id)) beoordeelBox.replaceChildren(await renderBeoordeelBlok(ctx, b, ververs));
      const mijn = res.find(r => r.boekId === id);
      if (heeft) zone.append(h("div", { klas: "groot-bericht" }, "📖 Dit boek heb jij nu."));
      else if (mijn && mijn.status === "klaar") zone.append(h("div", { klas: "groot-bericht ok" }, "🎉 Dit boek staat klaar voor jou! Vraag het aan je juf of meester."));
      else if (mijn) zone.append(h("div", { klas: "groot-bericht" }, "⏳ Je staat in de wachtrij."),
        h("button", { klas: "knop licht", type: "button", onclick: async () => { await deleteDoc(doc(db, "reservaties", resId(id, ctx.leerling.id))); tekenLeerlingZone(); } }, "Niet meer nodig"));
      else if (beschikbaar(b) > 0) zone.append(h("div", { klas: "groot-bericht ok" }, `✅ Dit boek is er! Zoek het in: ${b.standplaats || "de bibliotheek"}. Laat het uitlenen door je juf of meester.`));
      else zone.append(h("button", { klas: "knop groen groot", type: "button", onclick: async () => {
        try { await maakReservatie(ctx.profiel, b, ctx.leerling); melding("Gelukt! Je staat in de wachtrij 🎉"); tekenLeerlingZone(); }
        catch { melding("Reserveren lukt niet. Misschien is het boek net beschikbaar geworden.", "fout"); }
      } }, "📌 Reserveren"));
    } catch (e) { zone.append(h("div", { klas: "melding fout" }, foutTekst(e))); }
  }
}
