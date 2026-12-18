import { h, melding, foutTekst, datumTekst, tijdMs, sterren } from "./util.js";
import { db, doc, getDocs, where, setDoc, deleteDoc, updateDoc, serverTimestamp } from "./firebase.js";
import { schoolQuery } from "./db.js";

const lijst = (s) => s.docs.map(d => ({ id: d.id, ...d.data() }));
export const beoordId = (boekId, leerlingId) => `${boekId}_${leerlingId}`;
const moderatie = (ctx) => ctx.school.reactiesModereren !== false;

export async function laadBeoordelingen(p) { return lijst(await getDocs(schoolQuery("beoordelingen", p))); }
export async function laadReacties(p) { return lijst(await getDocs(schoolQuery("reacties", p))); }
export async function laadReactiesBoek(p, boekId) {
  return lijst(await getDocs(schoolQuery("reacties", p, where("boekId", "==", boekId), where("status", "==", "goedgekeurd"))))
    .sort((a, b) => tijdMs(b.datum) - tijdMs(a.datum));
}
async function laadMijnReactie(p, boekId, leerlingId) {
  return lijst(await getDocs(schoolQuery("reacties", p, where("boekId", "==", boekId), where("leerlingId", "==", leerlingId))))[0] || null;
}

// Gemiddelde van de leerlingen per boek. Zonder leerlingscores geldt de beoordeling van het personeel.
export function bouwScores(ctx) {
  const m = new Map();
  for (const b of ctx.beoordelingen || []) {
    const x = m.get(b.boekId) || { som: 0, n: 0 };
    x.som += b.sterren; x.n++; m.set(b.boekId, x);
  }
  ctx.scores = m;
}
export function scoreVan(ctx, b) {
  const s = ctx.scores?.get(b.id);
  if (s && s.n > 0) return { gem: s.som / s.n, n: s.n };
  return { gem: b.beoordeling || 0, n: 0 };
}
export const scoreTekst = (sc) => sc.gem > 0 ? `${sterren(sc.gem)}${sc.n ? ` (${sc.n})` : ""}` : "";

// Leerling: sterren en een korte reactie
export async function renderBeoordeelBlok(ctx, boek, bijKlaar) {
  const id = beoordId(boek.id, ctx.leerling.id);
  const bestaand = ctx.beoordelingen.find(x => x.id === id);
  const reactie = await laadMijnReactie(ctx.profiel, boek.id, ctx.leerling.id).catch(() => null);
  let gekozen = bestaand?.sterren || 0;
  const knoppen = [1, 2, 3, 4, 5].map(n => h("button", { type: "button", klas: "ster", "aria-label": `${n} ster${n > 1 ? "ren" : ""}`,
    onclick: () => { gekozen = n; teken(); } }, "★"));
  const teken = () => knoppen.forEach((k, i) => k.classList.toggle("aan", i < gekozen));
  const tekst = h("input", { type: "text", maxlength: 140, placeholder: "Schrijf iets over dit boek (mag leeg)", waarde: reactie?.tekst || "" });
  const basis = { schoolId: ctx.profiel.schoolId, boekId: boek.id, leerlingId: ctx.leerling.id };

  const bewaar = async () => {
    if (!gekozen) { melding("Kies eerst hoeveel sterren je geeft.", "fout"); return; }
    try {
      await setDoc(doc(db, "beoordelingen", id), { ...basis, sterren: gekozen, datum: serverTimestamp() });
      const t = tekst.value.trim();
      if (t) await setDoc(doc(db, "reacties", id), { ...basis, tekst: t, status: moderatie(ctx) ? "wachtend" : "goedgekeurd", datum: serverTimestamp() });
      else if (reactie) await deleteDoc(doc(db, "reacties", id));
      ctx.beoordelingen = [...ctx.beoordelingen.filter(x => x.id !== id), { id, ...basis, sterren: gekozen }];
      bouwScores(ctx);
      melding(t && moderatie(ctx) ? "Bedankt! Je reactie wordt eerst bekeken door de juf of meester. ⭐" : "Bedankt voor je beoordeling! ⭐");
      bijKlaar();
    } catch (e) { melding(foutTekst(e), "fout"); }
  };
  const wis = async () => {
    try {
      await deleteDoc(doc(db, "beoordelingen", id));
      if (reactie) await deleteDoc(doc(db, "reacties", id));
      ctx.beoordelingen = ctx.beoordelingen.filter(x => x.id !== id);
      bouwScores(ctx); bijKlaar();
    } catch (e) { melding(foutTekst(e), "fout"); }
  };
  teken();
  return h("section", { klas: "beoordeel" }, h("h2", {}, "Wat vond jij ervan?"),
    h("div", { klas: "sterren-rij" }, knoppen), tekst,
    reactie && reactie.status === "wachtend" && h("p", { klas: "hint" }, "⏳ Je reactie wordt nog bekeken door de juf of meester."),
    h("div", { klas: "acties" }, h("button", { klas: "knop groen", type: "button", onclick: bewaar }, "⭐ Bewaren"),
      bestaand && h("button", { klas: "knop licht", type: "button", onclick: wis }, "Wissen")));
}

export async function toonReacties(ctx, boekId) {
  const rs = await laadReactiesBoek(ctx.profiel, boekId).catch(() => []);
  if (!rs.length) return null;
  return h("section", {}, h("h2", {}, "Wat anderen vonden"),
    rs.slice(0, 20).map(r => {
      const b = ctx.beoordelingen.find(x => x.id === r.id);
      return h("div", { klas: "reactie" }, h("span", { klas: "sterren" }, b ? sterren(b.sterren) : ""), " Een lezer: ", h("em", {}, `“${r.tekst}”`));
    }));
}

// Personeel: reacties goedkeuren of verwijderen
export async function renderModeratie(root, ctx) {
  await ctx.laadLeerlingen();
  const reacties = (await laadReacties(ctx.profiel)).sort((a, b) => (a.status === "wachtend" ? 0 : 1) - (b.status === "wachtend" ? 0 : 1) || tijdMs(b.datum) - tijdMs(a.datum));
  const wie = (id) => [...ctx.leerlingen, ...(ctx.archief || [])].find(l => l.id === id);
  const ververs = () => { root.replaceChildren(); return renderModeratie(root, ctx); };
  const doe = (f) => async () => { try { await f(); await ververs(); } catch (e) { melding(foutTekst(e), "fout"); } };
  const wachtend = reacties.filter(r => r.status === "wachtend").length;

  root.append(h("h1", {}, "Beoordelingen en reacties"),
    h("p", { klas: "hint" }, ctx.school.reactiesModereren === false
      ? "Reacties zijn meteen zichtbaar voor andere leerlingen. Je kan ze hier achteraf verwijderen."
      : "Reacties zijn pas zichtbaar voor andere leerlingen nadat je ze goedkeurt."),
    h("p", {}, `${wachtend} wachten op goedkeuring · ${reacties.length} reacties in totaal · ${ctx.beoordelingen.length} beoordelingen`),
    reacties.length ? h("div", { klas: "scroll" }, h("table", { klas: "lijst import" },
      h("thead", {}, h("tr", {}, ["Boek", "Leerling", "Sterren", "Reactie", "Status", ""].map(t => h("th", {}, t)))),
      h("tbody", {}, reacties.map(r => {
        const l = wie(r.leerlingId), b = ctx.boeken.find(x => x.id === r.boekId), s = ctx.beoordelingen.find(x => x.id === r.id);
        return h("tr", { klas: r.status === "wachtend" ? "rij-dubbel" : "" },
          h("td", {}, b ? h("a", { href: `#/boek/${b.id}` }, b.titel) : "(boek verwijderd)"),
          h("td", {}, l ? `${l.naam} (${l.klasNaam || l.laatsteKlas || ""})` : "(onbekend)"),
          h("td", {}, s ? sterren(s.sterren) : ""), h("td", {}, r.tekst), h("td", {}, r.status === "wachtend" ? "wacht" : "zichtbaar"),
          h("td", {}, r.status === "wachtend"
            ? h("button", { klas: "knop klein", type: "button", onclick: doe(() => updateDoc(doc(db, "reacties", r.id), { status: "goedgekeurd" })) }, "✔ Goedkeuren")
            : h("button", { klas: "knop licht klein", type: "button", onclick: doe(() => updateDoc(doc(db, "reacties", r.id), { status: "wachtend" })) }, "Verbergen"),
          h("button", { klas: "knop gevaar klein", type: "button", onclick: () => { if (confirm("Deze reactie verwijderen?")) doe(() => deleteDoc(doc(db, "reacties", r.id)))(); } }, "🗑️")));
      }))))
      : h("div", { klas: "leeg" }, h("p", {}, "💬 Nog geen reacties.")));
}
