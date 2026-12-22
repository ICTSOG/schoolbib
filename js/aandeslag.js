import { h } from "./util.js";
import { laadPersoneel } from "./db-beheer.js";

// Eenvoudige onboarding: een checklist die zichzelf afvinkt op basis van de gegevens.
export async function aanDeSlag(ctx) {
  await ctx.laadLeerlingen();
  const personeel = await laadPersoneel(ctx.profiel).catch(() => []);
  const stappen = [
    [!!ctx.school.instellingenBewaard, "Schoolinstellingen nakijken (naam, logo, uitleentermijn)", "#/beheer/school"],
    [ctx.leerlingen.length > 0, "Leerlingen importeren", "#/leerlingen/importeren"],
    [ctx.boeken.length > 0, "Boeken toevoegen of importeren", "#/boek/nieuw"],
    [ctx.leerlingen.some(l => l.authUid), "Leerlingkaartjes en boeketiketten afdrukken", "#/kaartjes"],
    [ctx.boeken.some(b => b.aantalUitleningen > 0), "Het eerste boek uitlenen", "#/uitlenen"],
    [personeel.length > 1, "Leerkrachten uitnodigen", "#/gebruikers"]
  ];
  const klaar = stappen.filter(s => s[0]).length;
  if (klaar === stappen.length) return null;
  return h("section", { klas: "aandeslag" }, h("h2", {}, `🚀 Aan de slag (${klaar} van ${stappen.length})`),
    h("ul", { klas: "stappen" }, stappen.map(([ok, tekst, href]) => h("li", { klas: ok ? "klaar" : "" }, ok ? "✅ " : "⬜ ", h("a", { href }, tekst)))),
    h("p", { klas: "hint" }, "Hulp nodig? Open ", h("a", { href: "#/hulp/verantwoordelijke" }, "de handleiding"), "."));
}
