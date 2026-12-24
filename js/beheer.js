import { h, melding, foutTekst } from "./util.js";
import { db, doc, updateDoc, deleteField } from "./firebase.js";
import { LAYOUT, layoutVan, pasLayoutToe } from "./layout.js";
import { aanDeSlag } from "./aandeslag.js";

export async function renderBeheer(root, ctx) {
  const t = (href, icoon, tekst, uitleg) => h("a", { klas: "tegel klein", href }, h("span", { klas: "icoon" }, icoon), h("strong", {}, tekst), h("small", {}, uitleg));
  const slag = await aanDeSlag(ctx).catch(() => null);
  root.append(h("h1", {}, "Beheer"), slag, h("div", { klas: "tegels" },
    t("#/beheer/school", "🏫", "Schoolinstellingen", "Naam, logo, uitleentermijn, maximum"),
    t("#/beheer/layout", "🎨", "Layout", "Kleuren, raster, velden en filters"),
    t("#/velden", "🧩", "Extra velden", "Eigen velden bij boeken"),
    t("#/gebruikers", "👥", "Gebruikers en rollen", "Leerkrachten en beheerders"),
    t("#/statistieken", "📊", "Statistieken", "Meest gelezen, per maand, export"),
    t("#/backup", "💾", "Uitlijsten en back-up", "Alles exporteren naar Excel of JSON"),
    t("#/schooljaar", "🎓", "Schooljaarwissel", "Leerlingen doorschuiven of archiveren"),
    t("#/archief", "📦", "Archief", "Gearchiveerde leerlingen"),
    t("#/onderhoud", "🧹", "Onderhoud en privacy", "Opruimen, anonimiseren, wissen"),
    t("#/hulp/privacy", "🔒", "Privacy en GDPR", "Checklist en uitleg"),
    t("#/hulp", "❓", "Handleidingen", "Voor leerkrachten en leerlingen")));
}

function schaalLogo(bestand) {
  return new Promise((ok, mis) => {
    const img = new Image(), url = URL.createObjectURL(bestand);
    img.onload = () => {
      const s = Math.min(1, 200 / Math.max(img.width, img.height));
      const c = document.createElement("canvas");
      c.width = Math.max(1, Math.round(img.width * s)); c.height = Math.max(1, Math.round(img.height * s));
      c.getContext("2d").drawImage(img, 0, 0, c.width, c.height);
      URL.revokeObjectURL(url);
      let d = c.toDataURL("image/png");
      if (d.length > 150000) d = c.toDataURL("image/jpeg", 0.8);
      d.length > 300000 ? mis(new Error("Dit logo is te groot. Kies een eenvoudiger afbeelding.")) : ok(d);
    };
    img.onerror = () => mis(new Error("Dit bestand is geen afbeelding."));
    img.src = url;
  });
}

export function renderSchoolInstellingen(root, ctx) {
  const s = ctx.school;
  let logo = s.logo || null;
  const getal = (w, min, max, d) => h("input", { type: "number", min, max, waarde: w ?? d });
  const naam = h("input", { type: "text", maxlength: 80, required: true, waarde: s.naam || "" });
  const termijn = getal(s.uitleentermijnDagen, 1, 90, 14), max = getal(s.maxBoekenPerLeerling, 1, 20, 3), voor = getal(s.herinneringVoorDagen, 0, 14, 3);
  const modereer = h("input", { type: "checkbox", checked: s.reactiesModereren !== false });
  const voorbeeld = h("div", { klas: "logo-voorbeeld" });
  const toonLogo = () => voorbeeld.replaceChildren(logo ? h("img", { src: logo, alt: "Logo", klas: "logo-groot" }) : h("span", { klas: "hint" }, "Geen logo"));
  const bestand = h("input", { type: "file", accept: "image/*", onchange: async () => {
    if (!bestand.files[0]) return;
    try { logo = await schaalLogo(bestand.files[0]); toonLogo(); } catch (e) { melding(foutTekst(e), "fout"); }
  } });
  toonLogo();

  root.append(h("a", { klas: "terug", href: "#/beheer" }, "← Beheer"), h("h1", {}, "Schoolinstellingen"),
    h("form", { klas: "formulier", onsubmit: async (e) => {
      e.preventDefault();
      const n = (i, min, maxw, d) => Math.max(min, Math.min(maxw, parseInt(i.value, 10) || d));
      const v = { naam: naam.value.trim(), uitleentermijnDagen: n(termijn, 1, 90, 14), maxBoekenPerLeerling: n(max, 1, 20, 3),
        herinneringVoorDagen: n(voor, 0, 14, 3), reactiesModereren: modereer.checked, logo: logo || deleteField(), instellingenBewaard: true };
      try {
        await updateDoc(doc(db, "scholen", s.id), v);
        Object.assign(s, v); if (!logo) delete s.logo;
        ctx.bouwNav(); melding("Instellingen bewaard ✔");
      } catch (err) { melding(foutTekst(err), "fout"); }
    } },
      h("div", { klas: "formrij" }, h("label", {}, "Naam van de school", naam)),
      h("div", { klas: "formrij" }, h("label", {}, "Logo"), voorbeeld, bestand,
        h("button", { klas: "knop licht klein", type: "button", onclick: () => { logo = null; bestand.value = ""; toonLogo(); } }, "Logo verwijderen"),
        h("small", {}, "Het logo wordt verkleind en in de database bewaard.")),
      h("div", { klas: "formrij" }, h("label", {}, "Uitleentermijn (dagen)", termijn), h("small", {}, "Geldt voor nieuwe uitleningen.")),
      h("div", { klas: "formrij" }, h("label", {}, "Maximaal aantal boeken per leerling", max)),
      h("div", { klas: "formrij" }, h("label", {}, "Herinnering: boeken die binnen … dagen vervallen", voor), h("small", {}, "Bepaalt wat als “binnenkort” telt in de herinneringen en de melding bij de leerling.")),
      h("div", { klas: "formrij" }, h("label", { klas: "vink" }, modereer, " Reacties van leerlingen eerst goedkeuren")),
      h("button", { klas: "knop groen", type: "submit" }, "💾 Bewaren")));
}

const FILTERS = { medium: "Medium", genre: "Genre", thema: "Thema", niveau: "Leesniveau", standplaats: "Standplaats", beschik: "Beschikbaarheid", beoordeling: "Beoordeling" };
const VELDEN = { medium: "Medium", paginas: "Pagina’s", publicatie: "Publicatiedatum", isbn: "ISBN", uitgever: "Uitgever", niveau: "Leesniveau", genres: "Genre", themas: "Thema", trefwoorden: "Trefwoorden", standplaats: "Standplaats", exemplaren: "Aantal exemplaren", extra: "Extra velden" };
const SORT = { titel: "Titel", auteur: "Auteur", recent: "Recent toegevoegd", gelezen: "Meest gelezen", score: "Beste beoordeling" };

export function renderLayout(root, ctx) {
  const l = layoutVan(ctx.school);
  const kleur = h("input", { type: "color", waarde: l.kleur }), accent = h("input", { type: "color", waarde: l.accent });
  const kol = h("select", {}, h("option", { value: "0", selected: !l.kolommen }, "Automatisch"),
    [2, 3, 4, 5, 6, 7, 8].map(n => h("option", { value: String(n), selected: l.kolommen === n }, `${n} kolommen`)));
  const breedte = h("input", { type: "range", min: 100, max: 240, step: 10, waarde: l.coverBreedte });
  const breedteTekst = h("span", {}, `${l.coverBreedte} px`);
  const sort = h("select", {}, Object.entries(SORT).map(([k, t]) => h("option", { value: k, selected: l.sortering === k }, t)));
  const vinkjes = (set, bron) => Object.fromEntries(Object.entries(set).map(([k, t]) => [k, h("input", { type: "checkbox", checked: bron[k] !== false })]));
  const fv = vinkjes(FILTERS, l.filters), vv = vinkjes(VELDEN, l.velden);
  const lijstVink = (set, vk) => h("div", { klas: "vinkraster" }, Object.entries(set).map(([k, t]) => h("label", { klas: "vink" }, vk[k], ` ${t}`)));

  const huidig = () => ({
    kleur: kleur.value, accent: accent.value, kolommen: Number(kol.value), coverBreedte: Number(breedte.value), sortering: sort.value,
    filters: Object.fromEntries(Object.entries(fv).map(([k, el]) => [k, el.checked])),
    velden: Object.fromEntries(Object.entries(vv).map(([k, el]) => [k, el.checked]))
  });
  const voorbeeld = () => { breedteTekst.textContent = `${breedte.value} px`; pasLayoutToe(ctx.school, { ...layoutVan({ layout: huidig() }) }); };
  [kleur, accent, breedte].forEach(el => el.addEventListener("input", voorbeeld));

  root.append(h("a", { klas: "terug", href: "#/beheer" }, "← Beheer"), h("h1", {}, "Layout"),
    h("p", { klas: "hint" }, "Kleuren zie je meteen. Kies een kleur die voldoende afsteekt: de letters passen zich automatisch aan."),
    h("form", { klas: "formulier", onsubmit: async (e) => {
      e.preventDefault();
      try { const layout = huidig(); await updateDoc(doc(db, "scholen", ctx.school.id), { layout }); ctx.school.layout = layout; pasLayoutToe(ctx.school); melding("Layout bewaard ✔"); }
      catch (err) { melding(foutTekst(err), "fout"); }
    } },
      h("div", { klas: "formrij" }, h("label", {}, "Hoofdkleur", kleur)), h("div", { klas: "formrij" }, h("label", {}, "Accentkleur", accent)),
      h("div", { klas: "formrij" }, h("label", {}, "Aantal kolommen in het boekenraster", kol), h("small", {}, "Op een smalle smartphone blijft het automatisch.")),
      h("div", { klas: "formrij" }, h("label", {}, "Coverbreedte ", breedteTekst, breedte)),
      h("div", { klas: "formrij" }, h("label", {}, "Standaardsortering", sort)),
      h("h2", {}, "Zichtbare filters"), lijstVink(FILTERS, fv),
      h("h2", {}, "Zichtbare velden in het boekdetail"), lijstVink(VELDEN, vv),
      h("div", { klas: "acties" }, h("button", { klas: "knop groen", type: "submit" }, "💾 Bewaren"),
        h("button", { klas: "knop licht", type: "button", onclick: async () => {
          if (!confirm("Alle layout-instellingen terugzetten naar de standaard?")) return;
          try { await updateDoc(doc(db, "scholen", ctx.school.id), { layout: deleteField() }); delete ctx.school.layout; pasLayoutToe(ctx.school); root.replaceChildren(); renderLayout(root, ctx); }
          catch (err) { melding(foutTekst(err), "fout"); }
        } }, "Standaard herstellen"))));
}
