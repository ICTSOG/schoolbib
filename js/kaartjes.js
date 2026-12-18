import { h, melding, foutTekst, laadScript } from "./util.js";
import { FORMATEN, maakPdf } from "./pdf.js";
import { zorgVoorAccount, laadGeheimen } from "./db-leerlingen.js";
import { getDocs } from "./firebase.js";
import { schoolQuery, laadExemplarenVoorBoek } from "./db.js";

const laadLibs = () => Promise.all([
  laadScript("https://cdn.jsdelivr.net/npm/jspdf@2.5.1/dist/jspdf.umd.min.js", () => window.jspdf),
  laadScript("https://cdn.jsdelivr.net/npm/qrcode-generator@1.4.4/qrcode.js", () => window.qrcode)
]);

function formaatKiezer() {
  const sel = h("select", {}, Object.entries(FORMATEN).map(([k, f]) => h("option", { value: k }, f.naam)));
  const b = h("input", { type: "number", min: 30, max: 200, waarde: 80 }), hh = h("input", { type: "number", min: 20, max: 280, waarde: 50 });
  const rand = h("input", { type: "checkbox", checked: true });
  const eigen = h("div", { klas: "isbnrij verborgen" }, h("label", {}, "Breedte (mm)", b), h("label", {}, "Hoogte (mm)", hh));
  const pas = () => { eigen.classList.toggle("verborgen", sel.value !== "eigen"); rand.checked = FORMATEN[sel.value].rand; };
  sel.addEventListener("change", pas);
  return {
    el: h("div", {}, h("div", { klas: "formrij" }, h("label", {}, "Formaat", sel)), eigen,
      h("label", { klas: "vink" }, rand, " Rand tekenen (als snijlijn)")),
    waarde: () => {
      const f = FORMATEN[sel.value];
      return sel.value === "eigen" ? { ...f, b: Number(b.value), h: Number(hh.value), rand: rand.checked } : { ...f, rand: rand.checked };
    }
  };
}

function download(doc, naam) { doc.save(naam); }

export async function renderKaartjes(root, ctx, param) {
  await ctx.laadLeerlingen();
  let klasId = "", enkel = null;
  if (param?.soort === "klas") klasId = param.id;
  if (param?.soort === "leerling") { enkel = ctx.leerlingen.find(l => l.id === param.id); klasId = enkel?.klasId || ""; }
  const klasSel = h("select", {}, h("option", { value: "" }, "— kies een klas —"),
    ctx.klassen.map(k => h("option", { value: k.id, selected: k.id === klasId }, k.naam)));
  const lijst = h("div", { klas: "kieslijst vinklijst" });
  const status = h("p", { klas: "hint" });
  const fk = formaatKiezer();
  let vinkjes = [];

  function toonLijst() {
    lijst.replaceChildren(); vinkjes = [];
    const l = ctx.leerlingen.filter(x => x.klasId === klasSel.value);
    if (!l.length) { lijst.append(h("p", { klas: "hint" }, klasSel.value ? "Geen leerlingen in deze klas." : "Kies eerst een klas.")); return; }
    l.forEach(x => {
      const cb = h("input", { type: "checkbox", checked: enkel ? x.id === enkel.id : true });
      vinkjes.push({ cb, l: x });
      lijst.append(h("label", { klas: "vink" }, cb, ` ${x.naam}`, x.authUid ? "" : " (nieuw)"));
    });
  }
  klasSel.addEventListener("change", () => { enkel = null; toonLijst(); });

  const knop = h("button", { klas: "knop groen", type: "button", onclick: async () => {
    const gekozen = vinkjes.filter(v => v.cb.checked).map(v => v.l);
    if (!gekozen.length) { melding("Kies minstens één leerling.", "fout"); return; }
    knop.disabled = true;
    try {
      await laadLibs();
      const nieuw = gekozen.filter(l => !l.authUid);
      for (const [i, l] of nieuw.entries()) {
        status.textContent = `Kaartje voorbereiden… ${i + 1} van ${nieuw.length}`;
        await zorgVoorAccount(ctx.profiel, l);
      }
      await ctx.laadLeerlingen(true);
      const codes = await laadGeheimen(gekozen.map(l => l.id));
      const items = gekozen.map(l => {
        if (!codes.has(l.id)) throw new Error(`Geen code gevonden voor ${l.naam}.`);
        return { qr: `BIB1|${l.id}|${codes.get(l.id)}`, titel: l.naam, regel2: l.klasNaam, regel3: `Bibliotheek ${ctx.school.naam}` };
      });
      status.textContent = "PDF maken…";
      const klasNaam = (ctx.klassen.find(x => x.id === klasSel.value)?.naam || "kaartjes").replace(/[^\w-]+/g, "_");
      download(maakPdf({ items, formaat: fk.waarde(), jsPDF: window.jspdf.jsPDF, qrcode: window.qrcode }), `leerlingkaartjes-${klasNaam}.pdf`);
      status.textContent = `✔ ${items.length} kaartjes gemaakt. Bewaar de PDF veilig: de QR-codes zijn de sleutels van de leerlingen.`;
    } catch (e) {
      status.textContent = "";
      melding(String(e.code || "").includes("too-many") ? "Firebase vraagt even te wachten met nieuwe accounts. Wat al klaar is blijft bewaard: probeer later opnieuw." : foutTekst(e), "fout");
    }
    knop.disabled = false;
  } }, "📄 PDF maken");

  root.append(h("a", { klas: "terug", href: "#/leerlingen" }, "← Leerlingen"), h("h1", {}, "Leerlingkaartjes afdrukken"),
    h("p", {}, "Kies een klas en vink de leerlingen aan. Voor leerlingen zonder kaartje wordt het kaartje meteen aangemaakt."),
    h("div", { klas: "formrij" }, h("label", {}, "Klas", klasSel)), lijst, fk.el, knop, status);
  toonLijst();
}

export async function renderEtiketten(root, ctx, boekId) {
  const sp = h("select", {}, h("option", { value: "" }, "Alle standplaatsen"),
    [...new Set(ctx.boeken.map(b => b.standplaats).filter(Boolean))].sort().map(x => h("option", { value: x }, x)));
  const fk = formaatKiezer();
  const status = h("p", { klas: "hint" });
  const knop = h("button", { klas: "knop groen", type: "button", onclick: async () => {
    knop.disabled = true;
    try {
      await laadLibs();
      status.textContent = "Exemplaren laden…";
      const per = (b) => laadExemplarenVoorBoek(ctx.profiel, b.id).then(l => l.map(e => ({ e, b })));
      let paren;
      if (boekId) paren = await per(ctx.boeken.find(b => b.id === boekId));
      else {
        const s = await getDocs(schoolQuery("exemplaren", ctx.profiel));
        const byId = new Map(ctx.boeken.map(b => [b.id, b]));
        paren = s.docs.map(d => ({ e: { id: d.id, ...d.data() }, b: byId.get(d.data().boekId) })).filter(x => x.b && (!sp.value || x.b.standplaats === sp.value));
      }
      if (!paren.length) throw new Error("Geen exemplaren gevonden.");
      paren.sort((x, y) => x.b.titel.localeCompare(y.b.titel, "nl") || x.e.barcode.localeCompare(y.e.barcode));
      const items = paren.map(({ e, b }) => ({ qr: e.barcode, titel: b.titel, regel2: e.barcode, regel3: b.standplaats || ctx.school.naam }));
      download(maakPdf({ items, formaat: fk.waarde(), jsPDF: window.jspdf.jsPDF, qrcode: window.qrcode }), "boeketiketten.pdf");
      status.textContent = `✔ ${items.length} etiketten gemaakt.`;
    } catch (e) { status.textContent = ""; melding(foutTekst(e), "fout"); }
    knop.disabled = false;
  } }, "📄 PDF maken");
  const titel = boekId ? ctx.boeken.find(b => b.id === boekId)?.titel : null;
  root.append(h("a", { klas: "terug", href: boekId ? `#/boek/${boekId}` : "#/boeken" }, "← Terug"), h("h1", {}, "Boeketiketten afdrukken"),
    h("p", {}, titel ? `Etiketten voor alle exemplaren van “${titel}”.` : "Plak een etiket met QR-code op elk exemplaar. Zo kan je het exemplaar scannen bij uitlenen en terugbrengen."),
    !boekId && h("div", { klas: "formrij" }, h("label", {}, "Standplaats", sp)), fk.el, knop, status);
}
