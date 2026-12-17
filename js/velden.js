import { h, slug, melding, foutTekst } from "./util.js";
import { db, doc, updateDoc } from "./firebase.js";

const TYPES = { tekst: "Tekst", keuzelijst: "Keuzelijst", getal: "Getal", janee: "Ja/nee" };

export function renderVelden(root, ctx) {
  const lijst = h("div", {});
  const bewaar = async (velden) => {
    try {
      await updateDoc(doc(db, "scholen", ctx.school.id), { velden });
      ctx.school.velden = velden;
      toon();
    } catch (e) { melding(foutTekst(e), "fout"); }
  };

  function toon() {
    const velden = ctx.school.velden || [];
    lijst.replaceChildren(velden.length
      ? h("ul", { klas: "veldenlijst" }, velden.map((v, i) => h("li", {},
        h("strong", {}, v.label), ` — ${TYPES[v.type]}`, v.opties?.length ? ` (${v.opties.join(", ")})` : "",
        h("button", { klas: "knop gevaar klein", type: "button", onclick: () => {
          if (confirm(`Veld “${v.label}” verwijderen?\nDe ingevulde waarden blijven bewaard maar zijn niet meer zichtbaar.`))
            bewaar(velden.filter((_, j) => j !== i));
        } }, "Verwijderen"))))
      : h("p", {}, "Nog geen extra velden."));
  }

  const label = h("input", { type: "text", maxlength: 40 });
  const type = h("select", {}, Object.entries(TYPES).map(([k, t]) => h("option", { value: k }, t)));
  const opties = h("input", { type: "text", placeholder: "bv. nieuw, goed, versleten" });
  const optiesRij = h("div", { klas: "formrij verborgen" }, h("label", {}, "Keuzes (scheid met komma)", opties));
  type.addEventListener("change", () => optiesRij.classList.toggle("verborgen", type.value !== "keuzelijst"));

  const voegToe = () => {
    const naam = label.value.trim();
    if (!naam) { melding("Geef het veld een naam.", "fout"); return; }
    const velden = ctx.school.velden || [];
    if (velden.length >= 20) { melding("Maximaal 20 extra velden.", "fout"); return; }
    let sleutel = slug(naam), n = 2;
    while (velden.some(v => v.sleutel === sleutel)) sleutel = `${slug(naam)}_${n++}`;
    const veld = { sleutel, label: naam, type: type.value };
    if (type.value === "keuzelijst") {
      veld.opties = [...new Set(opties.value.split(",").map(x => x.trim()).filter(Boolean))];
      if (!veld.opties.length) { melding("Geef minstens één keuze.", "fout"); return; }
    }
    label.value = ""; opties.value = "";
    bewaar([...velden, veld]);
  };

  root.append(h("a", { klas: "terug", href: "#/boeken" }, "← Alle boeken"), h("h1", {}, "Extra velden"),
    h("p", {}, "Maak eigen velden aan die bij elk boek ingevuld kunnen worden."), lijst,
    h("h2", {}, "Nieuw veld"),
    h("div", { klas: "formrij" }, h("label", {}, "Naam van het veld", label)),
    h("div", { klas: "formrij" }, h("label", {}, "Soort", type)), optiesRij,
    h("button", { klas: "knop groen", type: "button", onclick: voegToe }, "➕ Veld toevoegen"));
  toon();
}
