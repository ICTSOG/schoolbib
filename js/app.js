import { auth, onAuthStateChanged } from "./firebase.js";
import { laadProfiel, uitloggen } from "./auth.js";
import { getSchool, laadBoeken } from "./db.js";
import { h, melding, foutTekst } from "./util.js";
import { renderOverzicht, renderDetail } from "./boeken.js";
import { renderForm } from "./boekform.js";
import { renderImport } from "./importeren.js";
import { renderVelden } from "./velden.js";

const ctx = { profiel: null, school: null, boeken: [], personeel: false, beheerder: false };
const inhoud = document.getElementById("inhoud");
let gestart = false;

function eis(toegestaan) { if (!toegestaan) throw new Error("Je hebt hier geen toegang toe."); }

async function route() {
  const delen = (location.hash || "#/boeken").replace(/^#\/?/, "").split("/");
  inhoud.replaceChildren();
  document.querySelectorAll("#nav a[data-route]").forEach(a => a.classList.toggle("actief", a.dataset.route === delen[0] || (delen[0] === "boek" && a.dataset.route === "boeken" && delen[1] !== "nieuw")));
  try {
    if (delen[0] === "boeken" || delen[0] === "") renderOverzicht(inhoud, ctx);
    else if (delen[0] === "boek" && delen[1] === "nieuw") { eis(ctx.personeel); await renderForm(inhoud, ctx, null); }
    else if (delen[0] === "boek" && delen[2] === "bewerk") { eis(ctx.personeel); await renderForm(inhoud, ctx, delen[1]); }
    else if (delen[0] === "boek" && delen[1]) renderDetail(inhoud, ctx, delen[1]);
    else if (delen[0] === "importeren") { eis(ctx.personeel); renderImport(inhoud, ctx); }
    else if (delen[0] === "velden") { eis(ctx.beheerder); renderVelden(inhoud, ctx); }
    else location.hash = "#/boeken";
  } catch (e) {
    inhoud.append(h("div", { klas: "melding fout" }, foutTekst(e)));
  }
  window.scrollTo(0, 0);
}

function bouwNav() {
  const link = (route, tekst) => h("a", { href: "#/" + route, "data-route": route.split("/")[0] }, tekst);
  const nav = document.getElementById("nav");
  nav.replaceChildren(
    h("span", { klas: "merk" }, `📚 ${ctx.school.naam}`),
    link("boeken", "Boeken"),
    ctx.personeel && link("boek/nieuw", "➕ Boek"),
    ctx.personeel && link("importeren", "📥 Importeren"),
    ctx.beheerder && link("velden", "🧩 Extra velden"),
    h("span", { klas: "wie" }, ctx.profiel.naam),
    h("button", { type: "button", klas: "knop licht klein", onclick: async () => { await uitloggen(); location.replace("index.html"); } }, "Afmelden"));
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
    bouwNav();
    inhoud.textContent = "Boeken laden…";
    ctx.boeken = await laadBoeken(ctx.profiel);
    window.addEventListener("hashchange", route);
    route();
  } catch (e) {
    sessionStorage.setItem("bibFout", foutTekst(e));
    location.replace("index.html");
  }
});
