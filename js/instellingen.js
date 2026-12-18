import { h, melding, foutTekst } from "./util.js";
import { db, doc, updateDoc } from "./firebase.js";

export function renderInstellingen(root, ctx) {
  const termijn = h("input", { type: "number", min: 1, max: 90, waarde: ctx.school.uitleentermijnDagen || 14 });
  const max = h("input", { type: "number", min: 1, max: 20, waarde: ctx.school.maxBoekenPerLeerling || 3 });
  root.append(h("h1", {}, "Instellingen"),
    h("form", { klas: "formulier", onsubmit: async (e) => {
      e.preventDefault();
      const v = { uitleentermijnDagen: Math.max(1, Math.min(90, parseInt(termijn.value, 10) || 14)), maxBoekenPerLeerling: Math.max(1, Math.min(20, parseInt(max.value, 10) || 3)) };
      try { await updateDoc(doc(db, "scholen", ctx.school.id), v); Object.assign(ctx.school, v); melding("Instellingen bewaard ✔"); }
      catch (err) { melding(foutTekst(err), "fout"); }
    } },
      h("div", { klas: "formrij" }, h("label", {}, "Uitleentermijn (dagen)", termijn), h("small", {}, "Geldt voor nieuwe uitleningen.")),
      h("div", { klas: "formrij" }, h("label", {}, "Maximaal aantal boeken per leerling", max)),
      h("button", { klas: "knop groen", type: "submit" }, "💾 Bewaren")));
}
