import { h, melding, foutTekst, naarSimpel, bewaarBestand, laadXLSX, datumTekst } from "./util.js";
import { laadAlles, COLLECTIES } from "./db-beheer.js";

const lijst = (a) => (a || []).join(", ");
const iso = (t) => t?.toDate ? t.toDate().toISOString().slice(0, 10) : "";

function rijen(ctx, data) {
  const boek = new Map(data.boeken.map(b => [b.id, b]));
  const velden = ctx.school.velden || [];
  return {
    Boeken: [["Medium", "Titel", "Auteur", "ISBN / barcode", "Pagina's", "Publicatiedatum", "Toegevoegd", "Uitgever", "Leesniveau", "Genre", "Thema", "Trefwoorden", "Standplaats", "Exemplaren", "Uitgeleend", "Aantal uitleningen", "Beoordeling personeel", "Samenvatting", "Cover", ...velden.map(v => v.label)],
      ...data.boeken.sort((a, b) => a.titel.localeCompare(b.titel, "nl")).map(b => [b.medium || "Boek", b.titel, b.auteur, b.isbn, b.paginas || "", b.publicatieDatum || "", iso(b.aangemaakt), b.uitgever, b.niveau, lijst(b.genres), lijst(b.themas), lijst(b.trefwoorden), b.standplaats,
        b.aantalExemplaren, b.aantalUitgeleend, b.aantalUitleningen, b.beoordeling || "", b.samenvatting, b.coverUrl, ...velden.map(v => { const w = b.extra?.[v.sleutel]; return typeof w === "boolean" ? (w ? "Ja" : "Nee") : (w ?? ""); })])],
    Exemplaren: [["Titel", "Barcode", "Status"], ...data.exemplaren.map(e => [boek.get(e.boekId)?.titel || "", e.barcode, e.status])],
    Leerlingen: [["Naam", "Klas", "Leerling-ID", "Gearchiveerd", "Laatste klas", "Archief schooljaar"],
      ...data.leerlingen.sort((a, b) => (a.klasNaam || "").localeCompare(b.klasNaam || "", "nl", { numeric: true }) || a.naam.localeCompare(b.naam, "nl"))
        .map(l => [l.naam, l.klasNaam, l.leerlingNr, l.gearchiveerd ? "ja" : "nee", l.laatsteKlas || "", l.archiefSchooljaar || ""])],
    Uitleningen: [["Boek", "Leerling", "Klas", "Uitgeleend", "Vervaldatum", "Teruggebracht", "Status"],
      ...data.uitleningen.sort((a, b) => iso(b.datumUit).localeCompare(iso(a.datumUit))).map(l => [l.boekTitel, l.leerlingNaam, l.klasNaam, iso(l.datumUit), iso(l.vervaldatum), iso(l.datumIn), l.status === "uit" ? "uit" : "terug"])],
    Reservaties: [["Boek", "Leerling", "Klas", "Datum", "Status"], ...data.reservaties.map(r => [r.boekTitel, r.leerlingNaam, r.klasNaam, iso(r.datum), r.status])]
  };
}

export function renderBackup(root, ctx) {
  const status = h("p", { klas: "hint" });
  const taak = (f) => async () => {
    status.textContent = "Gegevens ophalen…";
    try { await f(); status.textContent = "✔ Klaar."; } catch (e) { status.textContent = ""; melding(foutTekst(e), "fout"); }
  };
  const datum = new Date().toISOString().slice(0, 10);
  const excel = (bladen, naam) => async () => {
    const data = await laadAlles(ctx.profiel, ["boeken", "exemplaren", "leerlingen", "uitleningen", "reservaties"]);
    data.boeken = data.boeken.filter(b => !b.verwijderd);
    const r = rijen(ctx, data), X = await laadXLSX(), wb = X.utils.book_new();
    bladen.forEach(b => X.utils.book_append_sheet(wb, X.utils.aoa_to_sheet(r[b]), b));
    X.writeFile(wb, `${naam}-${datum}.xlsx`);
  };
  const knop = (klas, tekst, f) => h("button", { klas: `knop ${klas}`, type: "button", onclick: taak(f) }, tekst);

  root.append(h("a", { klas: "terug", href: "#/beheer" }, "← Beheer"), h("h1", {}, "Uitlijsten en back-up"),
    h("h2", {}, "Volledige back-up"),
    h("p", {}, "Alle gegevens van je school in één bestand. Bewaar het op een veilige plaats (bv. de schoolserver). De geheime codes van de leerlingkaartjes zitten er bewust niet in."),
    h("div", { klas: "acties" },
      knop("", "💾 Back-up (JSON)", async () => {
        const data = await laadAlles(ctx.profiel);
        bewaarBestand(`bibliotheek-backup-${datum}.json`, JSON.stringify(naarSimpel({ school: { ...ctx.school, logo: undefined }, exportDatum: new Date().toISOString(), ...Object.fromEntries(COLLECTIES.map(c => [c, data[c]])) }), null, 1), "application/json");
      }),
      knop("oranje", "📊 Alles naar Excel", excel(["Boeken", "Exemplaren", "Leerlingen", "Uitleningen", "Reservaties"], "bibliotheek-alles"))),
    h("h2", {}, "Lijsten"),
    h("div", { klas: "acties" },
      knop("licht", "📚 Boekenlijst", excel(["Boeken"], "boekenlijst")),
      knop("licht", "🧒 Leerlingenlijst", excel(["Leerlingen"], "leerlingenlijst")),
      knop("licht", "🔄 Alle uitleningen", excel(["Uitleningen"], "uitleningen")),
      knop("licht", "📌 Reservaties", excel(["Reservaties"], "reservaties"))),
    status,
    h("p", { klas: "hint" }, "Persoonsgegevens in deze bestanden vallen onder de GDPR: bewaar ze veilig en verwijder ze als je ze niet meer nodig hebt."));
}
