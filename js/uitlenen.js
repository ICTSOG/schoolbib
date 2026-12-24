import { h, norm, melding, foutTekst, datumTekst, teLaat, tijdMs, beschikbaar } from "./util.js";
import { schoonIsbn, isbnGeldig, naarIsbn13 } from "./isbn.js";
import { scanDialoog } from "./scanner.js";
import { laadExemplarenVoorBoek } from "./db.js";
import {
  laadOpenUitleningen, laadUitleningenLeerling, laadReservatiesLeerling, zoekExemplaar,
  leenUit, neemTerug, voegReservatieToe
} from "./db-uitleen.js";
import { leerlingKiezer } from "./leerlingen.js";

// Tekst (scan of getypt) omzetten naar een boek, eventueel met een bepaald exemplaar.
export async function vindBoek(ctx, tekst) {
  const t = tekst.trim();
  const isbn = schoonIsbn(t);
  if (isbnGeldig(isbn)) { const b = ctx.boeken.find(x => x.isbn === naarIsbn13(isbn)); return b ? { boek: b, ex: null } : null; }
  const cijfers = t.replace(/\s/g, "");
  if (/^\d{8,14}$/.test(cijfers)) { const b = ctx.boeken.find(x => x.isbn === cijfers); if (b) return { boek: b, ex: null }; } // barcode van dvd, cd of magazine
  const ex = await zoekExemplaar(ctx.profiel, t.toUpperCase());
  if (ex) { const b = ctx.boeken.find(x => x.id === ex.boekId); return b ? { boek: b, ex } : null; }
  return null;
}

function boekInvoer(ctx, opdracht, bijBoek) {
  const uit = h("div", { klas: "kieslijst" });
  const veld = h("input", { type: "text", placeholder: "ISBN, exemplaarcode of titel…", "aria-label": "Boek" });
  const verwerk = async (tekst) => {
    uit.replaceChildren();
    const g = await vindBoek(ctx, tekst);
    if (g) { veld.value = ""; return bijBoek(g.boek, g.ex); }
    const w = norm(tekst).split(/\s+/).filter(Boolean);
    const treffers = w.length ? ctx.boeken.filter(b => w.every(x => b._zoek.includes(x))).slice(0, 8) : [];
    if (!treffers.length) { uit.append(h("p", { klas: "hint" }, "Geen boek gevonden.")); return; }
    treffers.forEach(b => uit.append(h("button", { type: "button", klas: "kies", onclick: () => { uit.replaceChildren(); veld.value = ""; bijBoek(b, null); } }, `${b.titel} — ${b.auteur || ""}`)));
  };
  veld.addEventListener("keydown", (e) => { if (e.key === "Enter") { e.preventDefault(); verwerk(veld.value); } });
  return h("div", {}, h("div", { klas: "isbnrij" },
    h("button", { klas: "knop oranje", type: "button", onclick: () => scanDialoog(opdracht, async (code) => { await verwerk(code); return true; }) }, "📷 Scan"),
    veld, h("button", { klas: "knop", type: "button", onclick: () => verwerk(veld.value) }, "Zoek")), uit);
}

export async function renderUitlenen(root, ctx, voorId) {
  await ctx.laadLeerlingen();
  let modus = "uit", leerling = voorId ? ctx.leerlingen.find(l => l.id === voorId) || null : null, banner = null;
  const tabs = h("div", { klas: "tabs" }), inhoud = h("div", {});
  root.append(h("h1", {}, "Uitlenen en terugbrengen"), tabs, inhoud);

  const ververs = async (boekId) => { if (boekId) await ctx.herlaadBoek(boekId); await teken(); };

  async function teken() {
    tabs.replaceChildren(...[["uit", "📤 Uitlenen"], ["terug", "↩️ Terugbrengen"]].map(([m, t]) =>
      h("button", { type: "button", klas: "tab" + (modus === m ? " actief" : ""), onclick: () => { modus = m; banner = null; teken(); } }, t)));
    inhoud.replaceChildren();
    if (banner) inhoud.append(banner);
    try { await (modus === "uit" ? tekenUit() : tekenTerug()); } catch (e) { inhoud.append(h("div", { klas: "melding fout" }, foutTekst(e))); }
  }

  async function terugVan(l) {
    const r = await neemTerug(ctx.profiel, l);
    await ctx.herlaadBoek(l.boekId);
    banner = r.klaarVoor
      ? h("div", { klas: "melding waarschuwing" }, `📌 “${l.boekTitel}” is teruggebracht. Leg het apart: het is gereserveerd voor ${r.klaarVoor} (${r.klas}).`)
      : h("div", { klas: "melding ok" }, `✔ “${l.boekTitel}” van ${l.leerlingNaam} is teruggebracht.`);
  }

  async function tekenUit() {
    if (!leerling) {
      inhoud.append(h("h2", {}, "1. Welke leerling?"),
        h("button", { klas: "knop oranje", type: "button", onclick: () => scanDialoog("Scan het kaartje van de leerling.", (code) => {
          const d = String(code).split("|");
          const l = d[0] === "BIB1" ? ctx.leerlingen.find(x => x.id === d[1]) : null;
          if (!l) return "Dit kaartje hoort bij geen leerling van jouw school.";
          leerling = l; teken(); return true;
        }) }, "📷 Scan leerlingkaartje"),
        leerlingKiezer(ctx, (l) => { leerling = l; banner = null; teken(); }));
      return;
    }
    const [leningen, res] = await Promise.all([laadUitleningenLeerling(ctx.profiel, leerling.id), laadReservatiesLeerling(ctx.profiel, leerling.id)]);
    const nu = leningen.filter(l => l.status === "uit"), max = ctx.school.maxBoekenPerLeerling || 3;
    const klaar = res.filter(r => r.status === "klaar");
    inhoud.append(
      h("div", { klas: "leerlingkaart" }, h("strong", {}, leerling.naam), ` (${leerling.klasNaam}) — ${nu.length} van ${max} boeken`,
        h("button", { klas: "knop licht klein", type: "button", onclick: () => { leerling = null; banner = null; teken(); } }, "Andere leerling")),
      nu.length > 0 && h("ul", { klas: "veldenlijst" }, nu.map(l => h("li", {}, l.boekTitel, ` — tegen ${datumTekst(l.vervaldatum)}`,
        teLaat(l) && h("span", { klas: "tag fout" }, "te laat"),
        h("button", { klas: "knop licht klein", type: "button", onclick: async () => { try { await terugVan(l); await teken(); } catch (e) { melding(foutTekst(e), "fout"); } } }, "↩️ Terug")))),
      klaar.length > 0 && h("div", { klas: "melding waarschuwing" }, `📌 Staat klaar voor ${leerling.naam}: ${klaar.map(r => r.boekTitel).join(", ")}`),
      h("h2", {}, "2. Welk boek?"),
      boekInvoer(ctx, "Scan de QR-code op het boek of de streepjescode (ISBN).", async (boek, ex) => {
        try {
          if (!ex) {
            const lijst = await laadExemplarenVoorBoek(ctx.profiel, boek.id);
            ex = lijst.find(e => e.status === "gereserveerd" && e.gereserveerdVoor === leerling.id) || lijst.find(e => e.status === "beschikbaar");
          }
          if (!ex) {
            banner = h("div", { klas: "melding waarschuwing" }, `Alle exemplaren van “${boek.titel}” zijn uitgeleend. `,
              h("button", { klas: "knop klein", type: "button", onclick: async () => {
                try { await voegReservatieToe(ctx.profiel, boek.id, leerling); melding("Reservatie toegevoegd ✔"); banner = null; await teken(); }
                catch (e) { melding(foutTekst(e), "fout"); }
              } }, "📌 Reserveren voor " + leerling.naam));
            await teken(); return;
          }
          await leenUit(ctx.profiel, ctx.school, leerling, boek, ex);
          banner = h("div", { klas: "melding ok" }, `✔ “${boek.titel}” uitgeleend aan ${leerling.naam}.`);
          await ververs(boek.id);
        } catch (e) { melding(foutTekst(e), "fout"); }
      }));
  }

  async function tekenTerug() {
    const open = (await laadOpenUitleningen(ctx.profiel)).sort((a, b) => tijdMs(a.vervaldatum) - tijdMs(b.vervaldatum));
    const keuze = h("div", {});
    const doeTerug = async (l) => { try { await terugVan(l); await teken(); } catch (e) { melding(foutTekst(e), "fout"); } };
    inhoud.append(h("h2", {}, "Scan het boek dat terugkomt"),
      boekInvoer(ctx, "Scan de QR-code op het boek of de streepjescode (ISBN).", async (boek, ex) => {
        const l = open.filter(x => ex ? x.exemplaarId === ex.id : x.boekId === boek.id);
        if (!l.length) { melding(`“${boek.titel}” is niet uitgeleend.`, "fout"); return; }
        if (l.length === 1) return doeTerug(l[0]);
        keuze.replaceChildren(h("p", {}, "Meerdere exemplaren zijn uit. Van wie komt dit boek terug?"),
          l.map(x => h("button", { type: "button", klas: "kies", onclick: () => doeTerug(x) }, `${x.leerlingNaam} (${x.klasNaam})`)));
      }), keuze,
      h("h2", {}, `Nu uitgeleend (${open.length})`),
      open.length ? h("div", { klas: "scroll" }, h("table", { klas: "lijst import" },
        h("thead", {}, h("tr", {}, ["Leerling", "Klas", "Boek", "Tegen", ""].map(t => h("th", {}, t)))),
        h("tbody", {}, open.map(l => h("tr", { klas: teLaat(l) ? "rij-fout" : l.terugmelding ? "rij-dubbel" : "" },
          h("td", {}, l.leerlingNaam), h("td", {}, l.klasNaam), h("td", {}, l.boekTitel), h("td", {}, datumTekst(l.vervaldatum)),
          h("td", {}, teLaat(l) && h("span", { klas: "tag fout" }, "te laat"), l.terugmelding && h("span", { klas: "tag opm" }, "gemeld door leerling"),
            h("button", { klas: "knop klein", type: "button", onclick: () => doeTerug(l) }, l.terugmelding ? "✔ Bevestig" : "↩️ Terug")))))))
        : h("p", { klas: "hint" }, "Er is niets uitgeleend."));
  }
  await teken();
}
