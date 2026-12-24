import { auth, onAuthStateChanged, db, doc, getDoc } from "./firebase.js";
import { laadProfiel, uitloggen, isSuper } from "./auth.js";
import { getSchool, laadBoeken, laadBoek, laadStatus, voorbereidBoeken } from "./db.js";
import { laadKlassen, laadLeerlingen } from "./db-leerlingen.js";
import { h, melding, foutTekst } from "./util.js";
import { renderOverzicht } from "./boeken.js";
import { renderDetail } from "./boekdetail.js";
import { renderForm } from "./boekform.js";
import { renderImport } from "./importeren.js";
import { renderVelden } from "./velden.js";
import { renderLeerlingen, renderLeerlingForm, renderLeerling, renderKlassen } from "./leerlingen.js";
import { renderImportLeerlingen } from "./importleerlingen.js";
import { renderKaartjes, renderEtiketten } from "./kaartjes.js";
import { renderUitlenen } from "./uitlenen.js";
import { renderReservaties } from "./reservaties.js";
import { renderHerinneringen } from "./herinneringen.js";
import { renderStatistieken } from "./statistieken.js";
import { renderBeheer, renderSchoolInstellingen, renderLayout } from "./beheer.js";
import { renderGebruikers } from "./gebruikers.js";
import { renderBackup } from "./backup.js";
import { renderSchooljaar, renderArchief } from "./schooljaar.js";
import { renderOnderhoud } from "./onderhoud.js";
import { renderHulp } from "./hulp.js";
import { laadBeoordelingen, bouwScores, renderModeratie } from "./beoordelingen.js";
import { renderStart, renderMijn, renderTerugbrengen } from "./leerling.js";
import { pasLayoutToe } from "./layout.js";
import "./pwa.js";

const ctx = { profiel: null, school: null, boeken: [], klassen: [], leerlingen: [], archief: [], beoordelingen: [], scores: new Map(), leerling: null, personeel: false, beheerder: false, _ll: false };
const inhoud = document.getElementById("inhoud");
let gestart = false, routeNr = 0;

ctx.laadLeerlingen = async (force = false) => {
  if (force || !ctx._ll) {
    const [k, alle] = await Promise.all([laadKlassen(ctx.profiel), laadLeerlingen(ctx.profiel)]);
    ctx.klassen = k;
    ctx.leerlingen = alle.filter(l => !l.gearchiveerd);
    ctx.archief = alle.filter(l => l.gearchiveerd);
    ctx._ll = true;
  }
};
ctx.herlaadBoek = async (id) => {
  const b = await laadBoek(id);
  const i = ctx.boeken.findIndex(x => x.id === id);
  if (b && i >= 0) ctx.boeken[i] = b; else if (b) ctx.boeken.push(b); else if (i >= 0) ctx.boeken.splice(i, 1);
};

const eis = (ok) => { if (!ok) throw new Error("Je hebt hier geen toegang toe."); };
const LEERLING_ROUTES = ["start", "zoeken", "boek", "mijn", "terugbrengen", "hulp"];
const laden = () => h("div", { klas: "laden", role: "status", "aria-live": "polite" }, h("span", { klas: "spinner" }), " Even laden…");

async function route() {
  const nr = ++routeNr;
  const d = (location.hash || "").replace(/^#\/?/, "").split("/");
  const kind = ctx.profiel.rol === "leerling";
  const k = d[0] || (kind ? "start" : "boeken");
  pasLayoutToe(ctx.school); // zet een niet-bewaard layoutvoorbeeld terug
  document.body.classList.toggle("kind", kind);
  document.querySelectorAll("#nav a[data-route]").forEach(a => a.classList.toggle("actief", a.dataset.route === k));
  const doel = h("div", {});
  inhoud.replaceChildren(laden());
  try {
    if (kind && (!LEERLING_ROUTES.includes(k) || (k === "boek" && d[2]))) { location.hash = "#/start"; return; }
    switch (k) {
      case "start": await renderStart(doel, ctx); break;
      case "mijn": await renderMijn(doel, ctx); break;
      case "terugbrengen": renderTerugbrengen(doel, ctx); break;
      case "zoeken": case "boeken": renderOverzicht(doel, ctx); break;
      case "hulp": await renderHulp(doel, ctx, d[1]); break;
      case "boek":
        if (d[1] === "nieuw") { eis(ctx.personeel); await renderForm(doel, ctx, null); }
        else if (d[2] === "bewerk") { eis(ctx.personeel); await renderForm(doel, ctx, d[1]); }
        else await renderDetail(doel, ctx, d[1]);
        break;
      case "importeren": eis(ctx.personeel); renderImport(doel, ctx); break;
      case "velden": eis(ctx.beheerder); renderVelden(doel, ctx); break;
      case "instellingen": location.hash = "#/beheer/school"; return;
      case "beheer":
        eis(ctx.beheerder);
        if (d[1] === "school") renderSchoolInstellingen(doel, ctx);
        else if (d[1] === "layout") renderLayout(doel, ctx);
        else await renderBeheer(doel, ctx);
        break;
      case "gebruikers": eis(ctx.beheerder); await renderGebruikers(doel, ctx, d[1] === "leerlingen" ? "leerlingen" : "personeel"); break;
      case "statistieken": eis(ctx.beheerder); await renderStatistieken(doel, ctx); break;
      case "backup": eis(ctx.beheerder); renderBackup(doel, ctx); break;
      case "schooljaar": eis(ctx.beheerder); await renderSchooljaar(doel, ctx); break;
      case "archief": eis(ctx.beheerder); await renderArchief(doel, ctx); break;
      case "onderhoud": eis(ctx.beheerder); await renderOnderhoud(doel, ctx); break;
      case "herinneringen": eis(ctx.personeel); await renderHerinneringen(doel, ctx); break;
      case "beoordelingen": eis(ctx.personeel); await renderModeratie(doel, ctx); break;
      case "leerlingen":
        eis(ctx.personeel);
        if (d[1] === "nieuw") await renderLeerlingForm(doel, ctx, null);
        else if (d[1] === "importeren") { await ctx.laadLeerlingen(); renderImportLeerlingen(doel, ctx); }
        else await renderLeerlingen(doel, ctx, d[1] === "klas" ? d[2] : "");
        break;
      case "leerling":
        eis(ctx.personeel);
        if (d[2] === "bewerken") await renderLeerlingForm(doel, ctx, d[1]); else await renderLeerling(doel, ctx, d[1]);
        break;
      case "klassen": eis(ctx.personeel); await renderKlassen(doel, ctx); break;
      case "kaartjes": eis(ctx.personeel); await renderKaartjes(doel, ctx, { soort: d[1], id: d[2] }); break;
      case "etiketten": eis(ctx.personeel); await renderEtiketten(doel, ctx, d[1]); break;
      case "uitlenen": eis(ctx.personeel); await renderUitlenen(doel, ctx, d[1]); break;
      case "reservaties": eis(ctx.personeel); await renderReservaties(doel, ctx); break;
      default: location.hash = kind ? "#/start" : "#/boeken"; return;
    }
  } catch (e) {
    doel.append(h("div", { klas: "melding fout" }, foutTekst(e)));
  }
  if (nr !== routeNr) return; // intussen naar een andere pagina gegaan
  inhoud.replaceChildren(doel);
  window.scrollTo(0, 0);
}

function bouwNav() {
  const link = (r, t) => h("a", { href: "#/" + r, "data-route": r.split("/")[0] }, t);
  const afmelden = h("button", { type: "button", klas: "knop licht klein", onclick: async () => { await uitloggen(); location.replace("index.html"); } }, "Afmelden");
  const nav = document.getElementById("nav");
  const logo = ctx.school.logo?.startsWith("data:image/") ? h("img", { src: ctx.school.logo, alt: "", klas: "logo" }) : null;
  if (ctx.profiel.rol === "leerling") {
    nav.replaceChildren(logo, link("start", "🏠 Start"), link("zoeken", "🔍 Zoeken"), link("mijn", "📖 Mijn boeken"), h("span", { klas: "merk" }, ""), afmelden);
    return;
  }
  nav.replaceChildren(logo, h("span", { klas: "merk" }, ctx.school.naam),
    link("boeken", "Boeken"), link("uitlenen", "🔄 Uitlenen"), link("reservaties", "📌 Reservaties"), link("herinneringen", "⏰ Herinneringen"), link("leerlingen", "🧒 Leerlingen"),
    h("details", { klas: "meer" }, h("summary", {}, "Meer ▾"),
      h("div", { klas: "meer-lijst" }, link("boek/nieuw", "➕ Boek toevoegen"), link("importeren", "📥 Boeken importeren"), link("etiketten", "🏷️ Etiketten"),
        link("beoordelingen", "💬 Beoordelingen"), ctx.beheerder && link("statistieken", "📊 Statistieken"), ctx.beheerder && link("beheer", "⚙️ Beheer"), link("hulp", "❓ Hulp"))),
    h("span", { klas: "wie" }, ctx.profiel.naam), afmelden);
  nav.onclick = (e) => { if (e.target.closest(".meer-lijst a")) nav.querySelector(".meer").open = false; };
}
ctx.bouwNav = bouwNav;

// Gedeelde tablet: na 2 minuten niets doen wordt de leerling afgemeld.
function inactiviteit() {
  let t;
  const reset = () => { clearTimeout(t); t = setTimeout(async () => { await uitloggen(); location.replace("index.html"); }, 120000); };
  ["pointerdown", "keydown", "touchstart", "scroll"].forEach(ev => window.addEventListener(ev, reset, { passive: true }));
  reset();
}

const isOffline = (e) => navigator.onLine === false || String(e?.code || "").includes("unavailable");
function toonOffline() {
  inhoud.replaceChildren(h("div", { klas: "leeg" }, h("p", { klas: "groot-tekst" }, "📴 Geen internet"),
    h("p", {}, "De bibliotheek kan nu niet opstarten. Controleer je wifi en probeer opnieuw."),
    h("button", { klas: "knop", type: "button", onclick: () => location.reload() }, "🔄 Opnieuw proberen")));
}

onAuthStateChanged(auth, async (user) => {
  if (!user) { location.replace("index.html"); return; }
  if (gestart) return;
  gestart = true;
  try {
    try { ctx.profiel = await laadProfiel(user); }
    catch (e) { if (await isSuper(user)) { location.replace("super.html"); return; } throw e; }
    try { ctx.school = await getSchool(ctx.profiel.schoolId); }
    catch (e) { if (String(e?.code).includes("permission-denied")) throw new Error("Deze school is uitgeschakeld. Neem contact op met de beheerder van de app."); throw e; }
    if (!ctx.school) throw new Error("Je school is niet gevonden. Vraag hulp aan de beheerder.");
    ctx.personeel = ["verantwoordelijke", "leerkracht"].includes(ctx.profiel.rol);
    ctx.beheerder = ctx.profiel.rol === "verantwoordelijke";
    if (ctx.profiel.rol === "leerling") {
      const s = await getDoc(doc(db, "leerlingen", ctx.profiel.leerlingId));
      ctx.leerling = { id: s.id, ...s.data() };
      inactiviteit();
    }
    pasLayoutToe(ctx.school);
    bouwNav();
    inhoud.replaceChildren(laden());
    ctx.boeken = await laadBoeken(ctx.profiel);
    ctx.beoordelingen = await laadBeoordelingen(ctx.profiel).catch(() => []);
    bouwScores(ctx);

    if (ctx.beheerder && laadStatus.indexLink)
      document.getElementById("banner").append(h("div", { klas: "melding waarschuwing" }, "⚡ Eenmalige instelling voor snel laden: ",
        h("a", { href: laadStatus.indexLink, target: "_blank", rel: "noopener noreferrer" }, "klik hier om de index aan te maken"), " en wacht enkele minuten."));
    // eenmalig: oudere boeken een wijzigingsdatum geven, zodat de snelle synchronisatie werkt
    if (ctx.beheerder && ctx.boeken.some(b => !b._gew))
      setTimeout(() => voorbereidBoeken(ctx.boeken).then(n => n && melding(`${n} boeken voorbereid voor snel laden ✔`)).catch(() => {}), 3000);

    window.addEventListener("hashchange", route);
    route();
  } catch (e) {
    if (isOffline(e)) { gestart = false; toonOffline(); return; }
    await uitloggen().catch(() => {});
    sessionStorage.setItem("bibFout", foutTekst(e));
    location.replace("index.html");
  }
});
