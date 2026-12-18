import { h, melding, foutTekst } from "./util.js";
import { laadPersoneel, maakPersoneel, wijzigGebruiker, stuurResetMail } from "./db-beheer.js";

const ROLLEN = { verantwoordelijke: "Bibliotheekverantwoordelijke", leerkracht: "Leerkracht" };

export async function renderGebruikers(root, ctx) {
  const lijst = await laadPersoneel(ctx.profiel);
  const ververs = () => { root.replaceChildren(); return renderGebruikers(root, ctx); };
  const doe = (f, tekst) => async () => { try { await f(); if (tekst) melding(tekst); await ververs(); } catch (e) { melding(foutTekst(e), "fout"); } };

  const naam = h("input", { type: "text", maxlength: 60, required: true }), email = h("input", { type: "email", required: true, autocomplete: "off" });
  const ww = h("input", { type: "text", minlength: 8, required: true, autocomplete: "off" });
  const rol = h("select", {}, Object.entries(ROLLEN).map(([k, t]) => h("option", { value: k, selected: k === "leerkracht" }, t)));

  root.append(h("a", { klas: "terug", href: "#/beheer" }, "← Beheer"), h("h1", {}, "Gebruikers en rollen"),
    h("div", { klas: "scroll" }, h("table", { klas: "lijst import" },
      h("thead", {}, h("tr", {}, ["Naam", "E-mail", "Rol", "Status", ""].map(t => h("th", {}, t)))),
      h("tbody", {}, lijst.map(g => {
        const ikzelf = g.id === ctx.profiel.uid;
        const rolSel = h("select", { disabled: ikzelf, "aria-label": "Rol", onchange: (e) => doe(() => wijzigGebruiker(g.id, { rol: e.target.value }), "Rol aangepast ✔")() },
          Object.entries(ROLLEN).map(([k, t]) => h("option", { value: k, selected: g.rol === k }, t)));
        return h("tr", { klas: g.actief ? "" : "rij-dubbel" }, h("td", {}, g.naam, ikzelf ? " (jij)" : ""), h("td", {}, g.email || "—"), h("td", {}, rolSel),
          h("td", {}, g.actief ? "actief" : "uitgeschakeld"),
          h("td", {}, g.email && h("button", { klas: "knop licht klein", type: "button", onclick: doe(() => stuurResetMail(g.email), "Mail om het wachtwoord te wijzigen is verstuurd.") }, "🔑 Wachtwoord-mail"),
            !ikzelf && h("button", { klas: "knop licht klein", type: "button", onclick: doe(() => wijzigGebruiker(g.id, { actief: !g.actief })) }, g.actief ? "Uitschakelen" : "Inschakelen")));
      })))),
    h("h2", {}, "Nieuwe gebruiker"),
    h("form", { klas: "formulier", onsubmit: async (e) => {
      e.preventDefault();
      try {
        await maakPersoneel(ctx.profiel, { naam: naam.value.trim(), email: email.value.trim(), wachtwoord: ww.value, rol: rol.value });
        melding("Gebruiker aangemaakt ✔"); await ververs();
      } catch (err) { melding(foutTekst(err), "fout"); }
    } },
      h("div", { klas: "formrij" }, h("label", {}, "Naam", naam)), h("div", { klas: "formrij" }, h("label", {}, "E-mailadres", email)),
      h("div", { klas: "formrij" }, h("label", {}, "Tijdelijk wachtwoord (minstens 8 tekens)", ww), h("small", {}, "Geef dit door aan de persoon. Via “Wachtwoord vergeten” op de aanmeldpagina kan die een eigen wachtwoord kiezen.")),
      h("div", { klas: "formrij" }, h("label", {}, "Rol", rol)),
      h("button", { klas: "knop groen", type: "submit" }, "➕ Gebruiker aanmaken")),
    h("p", { klas: "hint" }, "Uitgeschakelde gebruikers kunnen niet meer aanmelden. Je kan jezelf niet uitschakelen of een andere rol geven."));
}
