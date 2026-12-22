import { h, melding } from "./util.js";
import { markdownNaarDom } from "./markdown.js";
import { wisBoekCache } from "./db.js";

const BLADEN = {
  leerlingen: { titel: "Voor leerlingen", bestand: "docs/leerlingen.md" },
  leerkrachten: { titel: "Voor leerkrachten", bestand: "docs/leerkrachten.md" },
  verantwoordelijke: { titel: "Voor de bibliotheekverantwoordelijke", bestand: "docs/verantwoordelijke.md" },
  privacy: { titel: "Privacy en GDPR", bestand: "docs/privacy-gdpr.md" }
};

export async function renderHulp(root, ctx, blad) {
  const rol = ctx.profiel.rol;
  const beschikbaar = rol === "leerling" ? ["leerlingen"]
    : rol === "verantwoordelijke" ? ["leerkrachten", "verantwoordelijke", "privacy", "leerlingen"] : ["leerkrachten", "leerlingen"];
  const kies = beschikbaar.includes(blad) ? blad : beschikbaar[0];
  const inhoud = h("div", {});
  root.append(h("h1", {}, "❓ Hulp"),
    beschikbaar.length > 1 && h("div", { klas: "tabs" }, beschikbaar.map(b =>
      h("a", { klas: "tab" + (b === kies ? " actief" : ""), href: `#/hulp/${b}` }, BLADEN[b].titel))),
    inhoud);
  try {
    const r = await fetch(BLADEN[kies].bestand);
    if (!r.ok) throw new Error("niet gevonden");
    inhoud.append(markdownNaarDom(await r.text()));
  } catch { inhoud.append(h("div", { klas: "melding fout" }, "De handleiding kon niet geladen worden. Controleer je internet en probeer opnieuw.")); }
  if (rol !== "leerling")
    inhoud.append(h("h2", {}, "Werkt iets niet goed?"),
      h("p", {}, "Probeer eerst de gegevens op dit toestel te vernieuwen:"),
      h("button", { klas: "knop licht", type: "button", onclick: async () => { await wisBoekCache(ctx.profiel.schoolId); melding("Vernieuwd. De pagina laadt opnieuw…"); setTimeout(() => location.reload(), 800); } }, "🔄 Gegevens op dit toestel vernieuwen"));
}
