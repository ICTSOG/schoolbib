import { h, norm, melding, foutTekst, venster, datumTekst } from "./util.js";
import { laadPersoneel, maakPersoneel, wijzigGebruiker, stuurResetMail, laadPersoneelGeheimen, zetPersoneelWachtwoord, verwijderPersoneel } from "./db-beheer.js";
import { nieuweKaartcode, laadLeerlingCode, verwijderLeerling, verwijderLeerlingen } from "./db-leerlingen.js";
import { laadUitleningenLeerling } from "./db-uitleen.js";

const ROLLEN = { verantwoordelijke: "Bibliotheekverantwoordelijke", leerkracht: "Leerkracht" };

export async function renderGebruikers(root, ctx, blad = "personeel") {
  const inhoud = h("div", {});
  root.append(h("a", { klas: "terug", href: "#/beheer" }, "← Beheer"), h("h1", {}, "Gebruikers en rollen"),
    h("div", { klas: "tabs" },
      h("a", { klas: "tab" + (blad === "personeel" ? " actief" : ""), href: "#/gebruikers" }, "👩‍🏫 Personeel"),
      h("a", { klas: "tab" + (blad === "leerlingen" ? " actief" : ""), href: "#/gebruikers/leerlingen" }, "🧒 Leerlingen")), inhoud);
  await (blad === "leerlingen" ? tekenLeerlingen(inhoud, ctx) : tekenPersoneel(inhoud, ctx));
}

const rij = (l, w) => h("div", { klas: "info-rij" }, h("dt", {}, l), h("dd", {}, w));

// ---------------- personeel ----------------
async function tekenPersoneel(box, ctx) {
  const [lijst, geheimen] = await Promise.all([laadPersoneel(ctx.profiel), laadPersoneelGeheimen(ctx.profiel).catch(() => new Map())]);
  const ververs = () => { box.replaceChildren(); return tekenPersoneel(box, ctx); };
  const doe = (f, tekst) => async () => { try { await f(); if (tekst) melding(tekst); await ververs(); } catch (e) { melding(foutTekst(e), "fout"); } };

  function inkijken(g) {
    let wachtwoordRij = h("dd", {}, geheimen.has(g.id) ? h("button", { klas: "knop licht klein", type: "button", onclick: (e) => { e.target.replaceWith(h("code", {}, geheimen.get(g.id))); } }, "Tonen") : "niet bekend");
    venster(g.naam, h("dl", { klas: "info" }, rij("E-mail", g.email || "—"), rij("Rol", ROLLEN[g.rol] || g.rol), rij("Status", g.actief ? "actief" : "uitgeschakeld"),
      rij("Gebruikers-ID", h("code", {}, g.id)), h("div", { klas: "info-rij" }, h("dt", {}, "Tijdelijk wachtwoord"), wachtwoordRij)),
      h("p", { klas: "hint" }, "Het tijdelijke wachtwoord is enkel nog geldig als de gebruiker het niet zelf wijzigde. Een wachtwoord dat iemand zelf koos kan niemand inkijken, ook jij niet."));
  }
  function wachtwoord(g) {
    const nieuw = h("input", { type: "text", minlength: 8, autocomplete: "off", placeholder: "minstens 8 tekens" });
    const kan = geheimen.has(g.id) && g.email;
    const v = venster(`Wachtwoord van ${g.naam}`,
      g.email && h("div", {}, h("p", {}, "De gebruiker kiest zelf een nieuw wachtwoord via een mail."),
        h("button", { klas: "knop", type: "button", onclick: async () => { try { await stuurResetMail(g.email); melding("Wachtwoordmail verstuurd."); v.sluit(); } catch (e) { melding(foutTekst(e), "fout"); } } }, "📧 Wachtwoordmail sturen")),
      h("h3", {}, "Zelf een wachtwoord instellen"),
      kan ? h("div", {}, nieuw, h("button", { klas: "knop groen", type: "button", onclick: async () => {
        try { await zetPersoneelWachtwoord(ctx.profiel, g, nieuw.value); melding("Wachtwoord aangepast ✔ Geef het door aan de gebruiker."); v.sluit(); await ververs(); }
        catch (e) { melding(foutTekst(e), "fout"); } } }, "💾 Wachtwoord instellen"))
        : h("p", { klas: "hint" }, "Dit kan niet voor deze gebruiker: Firebase laat enkel toe een wachtwoord te wijzigen als je het huidige kent, en dat is hier niet bewaard (of de gebruiker koos zelf een wachtwoord). Stuur een wachtwoordmail."));
  }

  const naam = h("input", { type: "text", maxlength: 60, required: true }), email = h("input", { type: "email", required: true, autocomplete: "off" });
  const ww = h("input", { type: "text", minlength: 8, required: true, autocomplete: "off" });
  const rol = h("select", {}, Object.entries(ROLLEN).map(([k, t]) => h("option", { value: k, selected: k === "leerkracht" }, t)));

  box.append(h("div", { klas: "scroll" }, h("table", { klas: "lijst import" },
    h("thead", {}, h("tr", {}, ["Naam", "E-mail", "Rol", "Status", ""].map(t => h("th", {}, t)))),
    h("tbody", {}, lijst.map(g => {
      const ikzelf = g.id === ctx.profiel.uid;
      const rolSel = h("select", { disabled: ikzelf, "aria-label": "Rol", onchange: (e) => doe(() => wijzigGebruiker(g.id, { rol: e.target.value }), "Rol aangepast ✔")() },
        Object.entries(ROLLEN).map(([k, t]) => h("option", { value: k, selected: g.rol === k }, t)));
      return h("tr", { klas: g.actief ? "" : "rij-dubbel" }, h("td", {}, g.naam, ikzelf ? " (jij)" : ""), h("td", {}, g.email || "—"), h("td", {}, rolSel),
        h("td", {}, g.actief ? "actief" : "uitgeschakeld"),
        h("td", { klas: "knoppen" },
          h("button", { klas: "knop licht klein", type: "button", title: "Inkijken", onclick: () => inkijken(g) }, "👁️ Inkijken"),
          h("button", { klas: "knop licht klein", type: "button", onclick: () => wachtwoord(g) }, "🔑 Wachtwoord"),
          !ikzelf && h("button", { klas: "knop licht klein", type: "button", onclick: doe(() => wijzigGebruiker(g.id, { actief: !g.actief })) }, g.actief ? "Uitschakelen" : "Inschakelen"),
          !ikzelf && h("button", { klas: "knop gevaar klein", type: "button", onclick: async () => {
            if (!confirm(`“${g.naam}” definitief verwijderen?\nDeze persoon kan daarna niet meer aanmelden. (Liever tijdelijk? Kies dan “Uitschakelen”.)`)) return;
            try {
              const r = await verwijderPersoneel(ctx.profiel, g);
              melding(r.accountVerwijderd ? "Gebruiker volledig verwijderd." : "Gebruiker verwijderd uit de bibliotheek. De login blijft in Firebase staan (zie handleiding om die op te ruimen).");
              await ververs();
            } catch (e) { melding(foutTekst(e), "fout"); }
          } }, "🗑️")));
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
    h("p", { klas: "hint" }, "Je kan jezelf niet uitschakelen, verwijderen of een andere rol geven."));
}

// ---------------- leerlingen ----------------
async function tekenLeerlingen(box, ctx) {
  await ctx.laadLeerlingen();
  const staat = { zoek: "", klas: "" };
  const gekozen = new Set();
  const lijstBox = h("div", {}), teller = h("div", { klas: "teller" });
  const bulkKnop = h("button", { klas: "knop gevaar klein", type: "button" });
  const ververs = async () => { await ctx.laadLeerlingen(true); gekozen.clear(); toon(); };

  function inkijken(l) {
    const extra = h("div", {}, h("p", { klas: "hint" }, "Gegevens laden…"));
    const codeKnop = h("button", { klas: "knop licht klein", type: "button", onclick: async (e) => {
      try { const c = await laadLeerlingCode(l); e.target.replaceWith(c ? h("code", {}, c) : "niet bekend"); } catch (err) { melding(foutTekst(err), "fout"); }
    } }, "Code tonen");
    venster(l.naam, h("dl", { klas: "info" }, rij("Klas", l.klasNaam || "—"), rij("Leerling-ID", l.leerlingNr || "—"),
      rij("Kaartje", l.authUid ? "gemaakt" : "nog niet gemaakt"), l.authUid && h("div", { klas: "info-rij" }, h("dt", {}, "Aanmeldcode"), h("dd", {}, codeKnop))), extra,
      h("a", { klas: "knop klein", href: `#/leerling/${l.id}` }, "Volledig profiel en historiek"));
    laadUitleningenLeerling(ctx.profiel, l.id).then(lenen => {
      extra.replaceChildren(h("dl", { klas: "info" }, rij("Nu uitgeleend", lenen.filter(x => x.status === "uit").length), rij("Al gelezen", lenen.filter(x => x.status === "terug").length)));
    }).catch(() => extra.replaceChildren());
  }
  function wachtwoord(l) {
    if (!l.authUid) { venster(`Wachtwoord van ${l.naam}`, h("p", {}, "Voor deze leerling is nog geen kaartje gemaakt. Maak het eerst via Leerlingen → Kaartjes.")); return; }
    const eigen = h("input", { type: "text", minlength: 8, autocomplete: "off", placeholder: "minstens 8 tekens, zonder spaties" });
    const v = venster(`Wachtwoord van ${l.naam}`,
      h("p", {}, "De leerling meldt zich aan met de QR-code op het kaartje. Het wachtwoord zit in die QR-code. Na een wijziging moet je het kaartje opnieuw afdrukken; het oude kaartje werkt dan niet meer."),
      h("button", { klas: "knop", type: "button", onclick: async () => {
        if (!confirm("Een nieuwe willekeurige code maken? Het oude kaartje werkt dan niet meer.")) return;
        try { await nieuweKaartcode(ctx.profiel, l); v.sluit(); melding("Nieuwe code gemaakt. Druk het kaartje opnieuw af."); location.hash = `#/kaartjes/leerling/${l.id}`; } catch (e) { melding(foutTekst(e), "fout"); }
      } }, "🎲 Nieuwe willekeurige code"),
      h("h3", {}, "Of kies zelf een wachtwoord"), eigen,
      h("button", { klas: "knop groen", type: "button", onclick: async () => {
        try { await nieuweKaartcode(ctx.profiel, l, eigen.value); v.sluit(); melding("Wachtwoord ingesteld. Druk het kaartje opnieuw af."); location.hash = `#/kaartjes/leerling/${l.id}`; } catch (e) { melding(foutTekst(e), "fout"); }
      } }, "💾 Wachtwoord instellen"));
  }

  function toon() {
    const w = norm(staat.zoek).split(/\s+/).filter(Boolean);
    const lijst = ctx.leerlingen.filter(l => (!staat.klas || l.klasId === staat.klas) && w.every(x => norm(`${l.naam} ${l.leerlingNr}`).includes(x)));
    teller.textContent = `${lijst.length} van ${ctx.leerlingen.length} leerlingen`;
    bulkKnop.textContent = `🗑️ Geselecteerde verwijderen (${gekozen.size})`;
    bulkKnop.disabled = gekozen.size === 0;
    const alles = h("input", { type: "checkbox", "aria-label": "Alles selecteren", checked: lijst.length > 0 && lijst.every(l => gekozen.has(l.id)),
      onchange: (e) => { lijst.forEach(l => e.target.checked ? gekozen.add(l.id) : gekozen.delete(l.id)); toon(); } });
    lijstBox.replaceChildren(lijst.length ? h("div", { klas: "scroll" }, h("table", { klas: "lijst import" },
      h("thead", {}, h("tr", {}, [alles, ...["Naam", "Klas", "Leerling-ID", "Kaartje", ""].map(t => h("th", {}, t))].map((c, i) => i === 0 ? h("th", {}, c) : c))),
      h("tbody", {}, lijst.map(l => h("tr", {},
        h("td", {}, h("input", { type: "checkbox", "aria-label": `Selecteer ${l.naam}`, checked: gekozen.has(l.id), onchange: (e) => { e.target.checked ? gekozen.add(l.id) : gekozen.delete(l.id); toon(); } })),
        h("td", {}, l.naam), h("td", {}, l.klasNaam), h("td", {}, l.leerlingNr || ""), h("td", {}, l.authUid ? "✔" : "—"),
        h("td", { klas: "knoppen" },
          h("button", { klas: "knop licht klein", type: "button", onclick: () => inkijken(l) }, "👁️ Inkijken"),
          h("button", { klas: "knop licht klein", type: "button", onclick: () => wachtwoord(l) }, "🔑 Wachtwoord"),
          h("button", { klas: "knop gevaar klein", type: "button", onclick: async () => {
            if (!confirm(`“${l.naam}” verwijderen?\nDe uitleenhistoriek blijft bestaan, maar zonder naam.`)) return;
            try { await verwijderLeerling(ctx.profiel, l); melding("Leerling verwijderd."); await ververs(); } catch (e) { melding(foutTekst(e), "fout"); }
          } }, "🗑️")))))))
      : h("div", { klas: "leeg" }, h("p", {}, "Geen leerlingen gevonden.")));
  }

  bulkKnop.onclick = async () => {
    const teVerwijderen = ctx.leerlingen.filter(l => gekozen.has(l.id));
    if (!teVerwijderen.length || !confirm(`${teVerwijderen.length} leerlingen verwijderen?\nDe uitleenhistoriek blijft bestaan, maar zonder namen.`)) return;
    bulkKnop.disabled = true;
    try {
      const r = await verwijderLeerlingen(ctx.profiel, teVerwijderen, (k, t) => { bulkKnop.textContent = `Bezig… ${k} van ${t}`; });
      await ververs();
      if (r.mislukt.length) venster("Niet alles kon verwijderd worden", h("p", {}, `${r.verwijderd} leerlingen verwijderd. Deze niet:`),
        h("ul", {}, r.mislukt.map(m => h("li", {}, `${m.naam}: ${m.reden}`))));
      else melding(`${r.verwijderd} leerlingen verwijderd.`);
    } catch (e) { melding(foutTekst(e), "fout"); toon(); }
  };

  const zoek = h("input", { type: "search", placeholder: "🔍 Zoek op naam of leerling-ID…", "aria-label": "Zoeken", oninput: (e) => { staat.zoek = e.target.value; toon(); } });
  const klasSel = h("select", { "aria-label": "Klas", onchange: (e) => { staat.klas = e.target.value; toon(); } }, h("option", { value: "" }, "Alle klassen"),
    ctx.klassen.map(k => h("option", { value: k.id }, k.naam)));
  box.append(h("p", { klas: "hint" }, "Leerlingen melden zich aan met de QR-code op hun kaartje. Hier kan je hun gegevens inkijken, hun wachtwoord (code) wijzigen en hen verwijderen."),
    h("div", { klas: "balk twee" }, zoek, klasSel), h("div", { klas: "acties" }, bulkKnop), teller, lijstBox);
  toon();
}
