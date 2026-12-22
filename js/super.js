import { auth, onAuthStateChanged } from "./firebase.js";
import { isSuper, uitloggen } from "./auth.js";
import { h, melding, foutTekst, datumTekst } from "./util.js";
import { laadScholen, laadBeheerders, maakSchool, zetSchoolActief, hernoemSchool, verwijderSchool } from "./db-super.js";
import { maakPersoneel, stuurResetMail } from "./db-beheer.js";
import "./pwa.js";

const inhoud = document.getElementById("inhoud");

function onboardingTekst(naam, email, ww) {
  const url = new URL("index.html", location.href).href;
  return `Welkom bij de schoolbibliotheek van ${naam}!\n\n1. Ga naar ${url}\n2. Kies “Ik ben leerkracht” en meld je aan met:\n   e-mailadres: ${email}\n   tijdelijk wachtwoord: ${ww}\n3. Kies daarna zelf een nieuw wachtwoord via “Wachtwoord vergeten?”.\n4. In de app: Meer → Beheer → “Aan de slag” toont de volgende stappen.\n5. De handleiding vind je in de app onder Meer → Hulp.\n\nTip: stuur het wachtwoord via een ander kanaal dan het e-mailadres.`;
}

export async function toon() {
  inhoud.replaceChildren(h("div", { klas: "laden" }, h("span", { klas: "spinner" }), " Scholen laden…"));
  try {
    const scholen = await laadScholen();
    const beheerders = await Promise.all(scholen.map(s => laadBeheerders(s.id).catch(() => [])));
    const kaarten = scholen.map((s, i) => {
      const inactief = s.actief === false;
      return h("section", { klas: "reskaart" + (inactief ? " uit" : "") },
        h("h2", {}, s.naam, inactief && h("span", { klas: "tag fout" }, "uitgeschakeld")),
        h("p", { klas: "hint" }, `ID: ${s.id} · schooljaar ${s.schooljaar || "?"} · aangemaakt ${datumTekst(s.aangemaakt) || "vroeger"}`),
        h("p", {}, h("strong", {}, "Beheerders: "), beheerders[i].length ? beheerders[i].map(g => `${g.naam} (${g.email || "geen e-mail"})${g.actief ? "" : " – uit"}`).join(", ") : "geen"),
        h("div", { klas: "acties" },
          h("button", { klas: "knop licht klein", type: "button", onclick: async () => {
            const n = (prompt("Nieuwe naam van de school:", s.naam) || "").trim();
            if (n && n !== s.naam) { await hernoemSchool(s.id, n).catch(e => melding(foutTekst(e), "fout")); toon(); }
          } }, "✏️ Hernoemen"),
          h("button", { klas: "knop licht klein", type: "button", onclick: async () => {
            if (!inactief && !confirm(`“${s.naam}” uitschakelen? Niemand van deze school kan nog aanmelden. De gegevens blijven bewaard.`)) return;
            try { await zetSchoolActief(s.id, inactief); toon(); } catch (e) { melding(foutTekst(e), "fout"); }
          } }, inactief ? "▶️ Inschakelen" : "⏸️ Uitschakelen"),
          beheerders[i].filter(g => g.email).slice(0, 1).map(g => h("button", { klas: "knop licht klein", type: "button", onclick: async () => {
            try { await stuurResetMail(g.email); melding("Wachtwoordmail verstuurd."); } catch (e) { melding(foutTekst(e), "fout"); }
          } }, "🔑 Wachtwoordmail")),
          h("button", { klas: "knop licht klein", type: "button", onclick: () => extraBeheerder(s) }, "➕ Beheerder"),
          inactief && h("button", { klas: "knop gevaar klein", type: "button", onclick: async () => {
            if (prompt(`Typ de naam van de school (“${s.naam}”) om te bevestigen.\nDit verwijdert de school en de beheerdersprofielen. De gegevens van de school zelf worden niet gewist.`) !== s.naam) return;
            try { await verwijderSchool(s.id); toon(); } catch (e) { melding(foutTekst(e), "fout"); }
          } }, "🗑️ Verwijderen")));
    });
    inhoud.replaceChildren(h("h1", {}, "Scholen"),
      kaarten.length ? kaarten : h("div", { klas: "leeg" }, h("p", {}, "Nog geen scholen. Maak hieronder de eerste aan.")),
      h("h2", {}, "Nieuwe school registreren"), nieuweSchoolFormulier());
  } catch (e) { inhoud.replaceChildren(h("div", { klas: "melding fout" }, foutTekst(e))); }
}

function nieuweSchoolFormulier() {
  const naam = h("input", { type: "text", required: true, maxlength: 80 }), bNaam = h("input", { type: "text", required: true, maxlength: 60 });
  const email = h("input", { type: "email", required: true, autocomplete: "off" }), ww = h("input", { type: "text", required: true, minlength: 8, autocomplete: "off" });
  return h("div", {}, h("form", { klas: "formulier", onsubmit: async (e) => {
    e.preventDefault();
    const knop = e.target.querySelector("button[type=submit]"); knop.disabled = true;
    try {
      const v = { naam: naam.value.trim(), beheerderNaam: bNaam.value.trim(), email: email.value.trim(), wachtwoord: ww.value };
      await maakSchool(v);
      const tekst = onboardingTekst(v.naam, v.email, v.wachtwoord);
      e.target.reset();
      await toon();
      inhoud.prepend(h("section", { klas: "reskaart" }, h("div", { klas: "melding ok" }, `✔ “${v.naam}” is aangemaakt.`),
        h("p", {}, "Stuur dit bericht naar de nieuwe beheerder:"), h("pre", { klas: "onboarding" }, tekst),
        h("button", { klas: "knop licht klein", type: "button", onclick: () => navigator.clipboard?.writeText(tekst).then(() => melding("Gekopieerd ✔")) }, "📋 Kopiëren")));
      window.scrollTo(0, 0);
    } catch (err) { melding(foutTekst(err), "fout"); }
    knop.disabled = false;
  } },
    h("div", { klas: "formrij" }, h("label", {}, "Naam van de school", naam)),
    h("div", { klas: "formrij" }, h("label", {}, "Naam van de beheerder", bNaam)),
    h("div", { klas: "formrij" }, h("label", {}, "E-mailadres van de beheerder", email)),
    h("div", { klas: "formrij" }, h("label", {}, "Tijdelijk wachtwoord (minstens 8 tekens)", ww)),
    h("button", { klas: "knop groen", type: "submit" }, "🏫 School aanmaken")));
}

async function extraBeheerder(s) {
  const naam = (prompt("Naam van de nieuwe beheerder:") || "").trim(); if (!naam) return;
  const email = (prompt("E-mailadres:") || "").trim(); if (!email) return;
  const ww = prompt("Tijdelijk wachtwoord (minstens 8 tekens):") || ""; if (ww.length < 8) { melding("Wachtwoord te kort.", "fout"); return; }
  try { await maakPersoneel({ schoolId: s.id }, { naam, email, wachtwoord: ww, rol: "verantwoordelijke" }); melding("Beheerder toegevoegd ✔"); toon(); }
  catch (e) { melding(foutTekst(e), "fout"); }
}

document.getElementById("uit").onclick = async () => { await uitloggen(); location.replace("index.html"); };
onAuthStateChanged(auth, async (user) => {
  if (!user || !(await isSuper(user))) { location.replace("index.html"); return; }
  toon();
});
