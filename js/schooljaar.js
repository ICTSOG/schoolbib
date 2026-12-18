import { h, norm, melding, foutTekst } from "./util.js";
import { voorstelKlas, volgendSchooljaar } from "./schooljaar-hulp.js";
import { voerWisselUit, zetTerugUitArchief } from "./db-beheer.js";
import { verwijderLeerling } from "./db-leerlingen.js";
import { laadOpenUitleningen } from "./db-uitleen.js";

export async function renderSchooljaar(root, ctx) {
  await ctx.laadLeerlingen();
  const open = await laadOpenUitleningen(ctx.profiel);
  const rijen = ctx.klassen.map(k => {
    const v = voorstelKlas(k.naam);
    const actie = h("select", { "aria-label": `Wat gebeurt met ${k.naam}` },
      h("option", { value: "klas", selected: v.actie === "klas" }, "Schuift door naar klas:"), h("option", { value: "archief", selected: v.actie === "archief" }, "📦 Archiveren (verlaat de school)"));
    const naam = h("input", { type: "text", maxlength: 30, list: "dl-klassen", waarde: v.naam });
    actie.addEventListener("change", () => naam.classList.toggle("verborgen", actie.value === "archief"));
    naam.classList.toggle("verborgen", v.actie === "archief");
    return { k, actie, naam, aantal: ctx.leerlingen.filter(l => l.klasId === k.id).length };
  });
  const jaar = h("input", { type: "text", waarde: volgendSchooljaar(ctx.school.schooljaar), maxlength: 9 });
  const lege = h("input", { type: "checkbox", checked: true }), back = h("input", { type: "checkbox" });
  const status = h("p", { klas: "hint" });
  const knop = h("button", { klas: "knop groen", type: "button", onclick: async () => {
    const plan = rijen.map(r => ({ klas: r.k, actie: r.actie.value, naam: r.naam.value.trim() }));
    if (plan.some(p => p.actie === "klas" && !p.naam)) { melding("Vul bij elke klas een nieuwe klasnaam in of kies archiveren.", "fout"); return; }
    if (!back.checked) { melding("Bevestig eerst dat je een back-up hebt gemaakt.", "fout"); return; }
    const verplaats = plan.filter(p => p.actie === "klas").reduce((n, p) => n + rijen.find(r => r.k.id === p.klas.id).aantal, 0);
    const arch = plan.filter(p => p.actie === "archief").reduce((n, p) => n + rijen.find(r => r.k.id === p.klas.id).aantal, 0);
    if (!confirm(`Schooljaarwissel naar ${jaar.value}?\n\n${verplaats} leerlingen schuiven door, ${arch} worden gearchiveerd.\nDe uitleenhistoriek blijft bewaard.`)) return;
    knop.disabled = true;
    try {
      const r = await voerWisselUit(ctx.profiel, ctx.school, ctx.klassen, ctx.leerlingen, plan, jaar.value.trim(), lege.checked, (k, t) => { status.textContent = `Bezig… ${k} van ${t}`; });
      ctx.school.schooljaar = jaar.value.trim();
      await ctx.laadLeerlingen(true);
      root.replaceChildren(h("h1", {}, "Schooljaarwissel klaar ✔"),
        h("p", {}, `${r.verplaatst} leerlingen doorgeschoven, ${r.gearchiveerd} gearchiveerd.`, r.nieuweKlassen.length ? ` Nieuwe klassen: ${r.nieuweKlassen.join(", ")}.` : "", r.verwijderdeKlassen ? ` ${r.verwijderdeKlassen} lege klassen verwijderd.` : ""),
        r.overgeslagen.length > 0 && h("div", { klas: "melding waarschuwing" }, h("strong", {}, "Niet gearchiveerd (die leerlingen blijven in hun klas):"),
          h("ul", {}, r.overgeslagen.map(t => h("li", {}, t))), "Los dit op en archiveer ze later met de hand."),
        h("p", {}, "Tip: druk nu de nieuwe kaartjes niet opnieuw af. De bestaande kaartjes blijven werken."),
        h("a", { klas: "knop", href: "#/leerlingen" }, "Naar de leerlingen"));
    } catch (e) { melding(foutTekst(e), "fout"); knop.disabled = false; status.textContent = "De wissel is niet volledig uitgevoerd. Controleer de klassen bij de leerlingen en herstel zo nodig met de back-up."; }
  } }, "🎓 Schooljaarwissel uitvoeren");

  root.append(h("a", { klas: "terug", href: "#/beheer" }, "← Beheer"), h("h1", {}, "Schooljaarwissel"),
    h("p", {}, `Huidig schooljaar: ${ctx.school.schooljaar || "niet ingesteld"}. Kies voor elke klas wat er gebeurt. We doen een voorstel; pas aan waar nodig.`),
    open.length > 0 && h("div", { klas: "melding waarschuwing" }, `Er zijn nog ${open.length} boeken uitgeleend. Leerlingen met openstaande boeken kunnen niet gearchiveerd worden. Laat ze eerst terugbrengen.`),
    h("datalist", { id: "dl-klassen" }, ctx.klassen.map(k => h("option", { value: k.naam }))),
    ctx.klassen.length ? h("table", { klas: "lijst import" }, h("thead", {}, h("tr", {}, ["Klas", "Leerlingen", "Wat gebeurt er?"].map(t => h("th", {}, t)))),
      h("tbody", {}, rijen.map(r => h("tr", {}, h("td", {}, r.k.naam), h("td", {}, r.aantal), h("td", {}, r.actie, r.naam)))))
      : h("p", {}, "Er zijn nog geen klassen."),
    h("div", { klas: "formulier" },
      h("div", { klas: "formrij" }, h("label", {}, "Nieuw schooljaar", jaar)),
      h("label", { klas: "vink" }, lege, " Klassen die leeg raken verwijderen"),
      h("label", { klas: "vink" }, back, " Ik heb eerst een back-up gemaakt (", h("a", { href: "#/backup" }, "Uitlijsten en back-up"), ")"),
      knop, status),
    h("p", { klas: "hint" }, "Gearchiveerde leerlingen kunnen niet meer aanmelden en verdwijnen uit de lijsten. Hun uitleenhistoriek blijft bewaard. Definitief verwijderen doe je in het archief."));
}

export async function renderArchief(root, ctx) {
  await ctx.laadLeerlingen();
  const lijst = [...(ctx.archief || [])].sort((a, b) => (b.archiefSchooljaar || "").localeCompare(a.archiefSchooljaar || "") || a.naam.localeCompare(b.naam, "nl"));
  const ververs = async () => { await ctx.laadLeerlingen(true); root.replaceChildren(); return renderArchief(root, ctx); };
  const klasSel = h("select", { "aria-label": "Klas om naar terug te zetten" }, ctx.klassen.map(k => h("option", { value: k.id }, k.naam)));

  const terugzetten = (l) => async () => {
    const k = ctx.klassen.find(x => x.id === klasSel.value);
    if (!k) { melding("Maak eerst een klas aan.", "fout"); return; }
    try { await zetTerugUitArchief(l, k); await ververs(); } catch (e) { melding(foutTekst(e), "fout"); }
  };
  const verwijder = (l) => async () => {
    if (!confirm(`“${l.naam}” definitief verwijderen?`)) return;
    try { await verwijderLeerling(ctx.profiel, l); await ververs(); } catch (e) { melding(foutTekst(e), "fout"); }
  };
  const alleVerwijderen = async () => {
    if (!confirm(`Alle ${lijst.length} gearchiveerde leerlingen definitief verwijderen?`) || !confirm("Echt zeker? Dit kan niet ongedaan gemaakt worden.")) return;
    try { for (const l of lijst) await verwijderLeerling(ctx.profiel, l); melding("Archief verwijderd."); await ververs(); }
    catch (e) { melding(foutTekst(e), "fout"); }
  };

  const rij = (l) => h("tr", {}, h("td", {}, l.naam), h("td", {}, l.laatsteKlas || ""), h("td", {}, l.archiefSchooljaar || ""),
    h("td", {}, h("button", { klas: "knop licht klein", type: "button", onclick: terugzetten(l) }, "↩️ Terugzetten"),
      h("button", { klas: "knop gevaar klein", type: "button", onclick: verwijder(l) }, "🗑️")));
  const inhoud = lijst.length
    ? h("div", {},
      h("div", { klas: "balk twee" }, h("label", {}, "Terugzetten in klas", klasSel),
        h("button", { klas: "knop gevaar klein", type: "button", onclick: alleVerwijderen }, "🗑️ Alles verwijderen")),
      h("div", { klas: "scroll" }, h("table", { klas: "lijst import" },
        h("thead", {}, h("tr", {}, ["Naam", "Laatste klas", "Schooljaar", ""].map(t => h("th", {}, t)))),
        h("tbody", {}, lijst.map(rij)))))
    : h("div", { klas: "leeg" }, h("p", {}, "📦 Het archief is leeg."));

  root.append(h("a", { klas: "terug", href: "#/beheer" }, "← Beheer"), h("h1", {}, "Archief"),
    h("p", { klas: "hint" }, "Bewaar persoonsgegevens niet langer dan nodig. Verwijder gearchiveerde leerlingen als je ze niet meer nodig hebt: hun uitleenhistoriek blijft dan anoniem bewaard."),
    inhoud);
}
