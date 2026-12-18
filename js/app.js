import { auth, onAuthStateChanged, db, doc, getDoc } from "./firebase.js";
import { laadProfiel, uitloggen } from "./auth.js";
import { getSchool, laadBoeken, laadBoek } from "./db.js";
import { laadKlassen, laadLeerlingen } from "./db-leerlingen.js";
import { h, foutTekst } from "./util.js";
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
import { laadBeoordelingen, bouwScores, renderModeratie } from "./beoordelingen.js";
import { pasLayoutToe } from "./layout.js";
import { renderStart, renderMijn, renderTerugbrengen } from "./leerling.js";

const ctx = { profiel: null, school: null, boeken: [], klassen: [], leerlingen: [], archief: [], beoordelingen: [], scores: new Map(), leerling: null, personeel: false, beheerder: false, _ll: false };
const inhoud = document.getElementById("inhoud");
let gestart = false;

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
  if (b && i >= 0) ctx.boeken[i] = b; else if (b) ctx.boeken.push(b);
};

const eis = (ok) => { if (!ok) throw new Error("Je hebt hier geen toegang toe."); };
const LEERLING_ROUTES = ["start", "zoeken", "boek", "mijn", "terugbrengen"];

async function route() {
  const d = (location.hash || "").replace(/^#\/?/, "").split("/");
  const k = d[0] || (ctx.profiel.rol === "leerling" ? "start" : "boeken");
  inhoud.replaceChildren();
  pasLayoutToe(ctx.school); // zet een niet-bewaard layoutvoorbeeld terug
  const kind = ctx.profiel.rol === "leerling";
  document.body.classList.toggle("kind", kind);
  document.querySelectorAll("#nav a[data-route]").forEach(a => a.classList.toggle("actief", a.dataset.route === k));
  try {
    if (kind && (!LEERLING_ROUTES.includes(k) || d[2])) { location.hash = "#/start"; return; }
    switch (k) {
      case "start": await renderStart(inhoud, ctx); break;
      case "mijn": await renderMijn(inhoud, ctx); break;
      case "terugbrengen": renderTerugbrengen(inhoud, ctx); break;
      case "zoeken": case "boeken": renderOverzicht(inhoud, ctx); break;
      case "boek":
        if (d[1] === "nieuw") { eis(ctx.personeel); await renderForm(inhoud, ctx, null); }
        else if (d[2] === "bewerk") { eis(ctx.personeel); await renderForm(inhoud, ctx, d[1]); }
        else await renderDetail(inhoud, ctx, d[1]);
        break;
      case "importeren": eis(ctx.personeel); renderImport(inhoud, ctx); break;
      case "velden": eis(ctx.beheerder); renderVelden(inhoud, ctx); break;
      case "instellingen": location.hash = "#/beheer/school"; break;
      case "beheer":
        eis(ctx.beheerder);
        if (d[1] === "school") renderSchoolInstellingen(inhoud, ctx);
        else if (d[1] === "layout") renderLayout(inhoud, ctx);
        else renderBeheer(inhoud, ctx);
        break;
      case "gebruikers": eis(ctx.beheerder); await renderGebruikers(inhoud, ctx); break;
      case "statistieken": eis(ctx.beheerder); await renderStatistieken(inhoud, ctx); break;
      case "backup": eis(ctx.beheerder); renderBackup(inhoud, ctx); break;
      case "schooljaar": eis(ctx.beheerder); await renderSchooljaar(inhoud, ctx); break;
      case "archief": eis(ctx.beheerder); await renderArchief(inhoud, ctx); break;
      case "herinneringen": eis(ctx.personeel); await renderHerinneringen(inhoud, ctx); break;
      case "beoordelingen": eis(ctx.personeel); await renderModeratie(inhoud, ctx); break;
      case "leerlingen":
        eis(ctx.personeel);
        if (d[1] === "nieuw") await renderLeerlingForm(inhoud, ctx, null);
        else if (d[1] === "importeren") { await ctx.laadLeerlingen(); renderImportLeerlingen(inhoud, ctx); }
        else await renderLeerlingen(inhoud, ctx, d[1] === "klas" ? d[2] : "");
        break;
      case "leerling":
        eis(ctx.personeel);
        if (d[2] === "bewerken") await renderLeerlingForm(inhoud, ctx, d[1]); else await renderLeerling(inhoud, ctx, d[1]);
        break;
      case "klassen": eis(ctx.personeel); await renderKlassen(inhoud, ctx); break;
      case "kaartjes": eis(ctx.personeel); await renderKaartjes(inhoud, ctx, { soort: d[1], id: d[2] }); break;
      case "etiketten": eis(ctx.personeel); await renderEtiketten(inhoud, ctx, d[1]); break;
      case "uitlenen": eis(ctx.personeel); await renderUitlenen(inhoud, ctx, d[1]); break;
      case "reservaties": eis(ctx.personeel); await renderReservaties(inhoud, ctx); break;
      default: location.hash = kind ? "#/start" : "#/boeken";
    }
  } catch (e) {
    inhoud.append(h("div", { klas: "melding fout" }, foutTekst(e)));
  }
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
        link("beoordelingen", "💬 Beoordelingen"), ctx.beheerder && link("statistieken", "📊 Statistieken"), ctx.beheerder && link("beheer", "⚙️ Beheer"))),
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

onAuthStateChanged(auth, async (user) => {
  if (!user) { location.replace("index.html"); return; }
  if (gestart) return;
  gestart = true;
  try {
    ctx.profiel = await laadProfiel(user);
    ctx.school = await getSchool(ctx.profiel.schoolId);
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
    inhoud.textContent = "Boeken laden…";
    ctx.boeken = await laadBoeken(ctx.profiel);
    ctx.beoordelingen = await laadBeoordelingen(ctx.profiel).catch(() => []);
    bouwScores(ctx);
    window.addEventListener("hashchange", route);
    route();
  } catch (e) {
    sessionStorage.setItem("bibFout", foutTekst(e));
    location.replace("index.html");
  }
});
