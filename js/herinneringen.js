import { h, datumTekst, tijdMs, teLaat } from "./util.js";
import { laadOpenUitleningen } from "./db-uitleen.js";
import { groepeerHerinneringen } from "./stats.js";

const DAG = 86400000;
const status = (l) => {
  if (!teLaat(l)) return `vervalt ${datumTekst(l.vervaldatum)}`;
  const d = Math.max(1, Math.ceil((Date.now() - tijdMs(l.vervaldatum)) / DAG));
  return `te laat (${d} ${d === 1 ? "dag" : "dagen"})`;
};

export async function renderHerinneringen(root, ctx) {
  await ctx.laadLeerlingen();
  const voor = ctx.school.herinneringVoorDagen ?? 3;
  const open = await laadOpenUitleningen(ctx.profiel);
  const klasVan = (l) => ctx.leerlingen.find(x => x.id === l.leerlingId)?.klasNaam || l.klasNaam;
  const staat = { klas: "", enkelTeLaat: false, weergave: "klas" };
  const scherm = h("div", { klas: "scherm" }), zoneLijst = h("div", { klas: "printzone lijst" }), zoneBrief = h("div", { klas: "printzone briefjes" });
  const samen = h("p", {});

  function data() {
    const g = groepeerHerinneringen(open.filter(l => !staat.enkelTeLaat || teLaat(l)), Date.now(), voor, klasVan);
    if (staat.klas) g.klassen = g.klassen.filter(k => k.klas === staat.klas);
    return g;
  }
  const tabel = (leerlingen, metKlas) => h("table", { klas: "lijst import" },
    h("thead", {}, h("tr", {}, ["Leerling", metKlas ? "Klas" : null, "Boek", "Status"].filter(Boolean).map(t => h("th", {}, t)))),
    h("tbody", {}, leerlingen.flatMap(le => le.leningen.map((l, i) => h("tr", { klas: teLaat(l) ? "rij-fout" : "" },
      h("td", {}, i === 0 ? le.naam : ""), metKlas && h("td", {}, i === 0 ? le.klas : ""), h("td", {}, l.boekTitel), h("td", {}, status(l)))))));

  function toon() {
    const g = data();
    const aantalLeerlingen = g.klassen.reduce((n, k) => n + k.leerlingen.length, 0);
    samen.textContent = `${g.teLaat} te laat · ${g.binnenkort} vervallen binnen ${voor} dagen · ${aantalLeerlingen} leerlingen`;
    scherm.replaceChildren(g.klassen.length ? (staat.weergave === "klas"
      ? g.klassen.map(k => h("section", { klas: "reskaart" }, h("h2", {}, `Klas ${k.klas}`), h("div", { klas: "scroll" }, tabel(k.leerlingen, false))))
      : h("div", { klas: "scroll" }, tabel(g.klassen.flatMap(k => k.leerlingen).sort((a, b) => a.naam.localeCompare(b.naam, "nl")), true)))
      : h("div", { klas: "leeg" }, h("p", {}, "✅ Geen boeken te laat of bijna vervallen.")));

    const datum = new Date().toLocaleDateString("nl-BE", { day: "numeric", month: "long", year: "numeric" });
    zoneLijst.replaceChildren(g.klassen.map(k => h("section", { klas: "klasblok" },
      h("h1", {}, `Herinneringslijst – klas ${k.klas}`), h("p", {}, `${ctx.school.naam} · afgedrukt op ${datum}`), tabel(k.leerlingen, false))));
    zoneBrief.replaceChildren(h("div", { klas: "briefjes-raster" }, g.klassen.flatMap(k => k.leerlingen).map(le => h("div", { klas: "briefje" },
      h("strong", {}, `📚 ${le.naam} (${le.klas})`), h("p", {}, "Je moet nog boeken terugbrengen naar de bibliotheek:"),
      h("ul", {}, le.leningen.map(l => h("li", {}, `${l.boekTitel} — ${status(l)}`))), h("p", {}, "Alvast bedankt!")))));
  }

  const druk = (klasse) => {
    document.body.classList.add(klasse);
    const klaar = () => { document.body.classList.remove(klasse); window.removeEventListener("afterprint", klaar); };
    window.addEventListener("afterprint", klaar);
    window.print();
  };
  const mail = () => {
    const g = data();
    const tekst = g.klassen.map(k => `Klas ${k.klas}\n` + k.leerlingen.map(le => `- ${le.naam}: ` + le.leningen.map(l => `${l.boekTitel} (${status(l)})`).join("; ")).join("\n")).join("\n\n");
    location.href = `mailto:?subject=${encodeURIComponent("Herinneringen bibliotheek")}&body=${encodeURIComponent(tekst.slice(0, 1800))}`;
  };

  const klasSel = h("select", { "aria-label": "Klas", onchange: (e) => { staat.klas = e.target.value; toon(); } }, h("option", { value: "" }, "Alle klassen"),
    ctx.klassen.map(k => h("option", { value: k.naam }, k.naam)));
  const weergave = h("select", { "aria-label": "Weergave", onchange: (e) => { staat.weergave = e.target.value; toon(); } },
    h("option", { value: "klas" }, "Per klas"), h("option", { value: "leerling" }, "Per leerling"));
  const enkel = h("input", { type: "checkbox", onchange: (e) => { staat.enkelTeLaat = e.target.checked; toon(); } });

  root.append(h("h1", {}, "Herinneringen"),
    h("div", { klas: "noprint" },
      h("p", { klas: "hint" }, "E-mails versturen kan niet gratis en veilig vanuit deze app. Druk daarom de lijst of de briefjes af, of mail het overzicht naar jezelf."),
      h("div", { klas: "balk drie" }, klasSel, weergave, h("label", { klas: "vink" }, enkel, " Enkel te laat")), samen,
      h("div", { klas: "acties" },
        h("button", { klas: "knop", type: "button", onclick: () => druk("print-lijst") }, "🖨️ Lijst per klas afdrukken"),
        h("button", { klas: "knop oranje", type: "button", onclick: () => druk("print-briefjes") }, "✂️ Briefjes per leerling"),
        h("button", { klas: "knop licht", type: "button", onclick: mail }, "📧 Mail naar mezelf"))),
    scherm, zoneLijst, zoneBrief);
  toon();
}
