// Zuivere rekenfuncties voor statistieken en herinneringen (getest zonder browser).
import { schooljaarVan, tijdMs } from "./util.js";

const MAANDEN = ["sep", "okt", "nov", "dec", "jan", "feb", "mrt", "apr", "mei", "jun", "jul", "aug"];
const nl = (a, b) => String(a).localeCompare(String(b), "nl", { numeric: true });

export const jaarVanLening = (l) => schooljaarVan(new Date(tijdMs(l.datumUit)));
export const jaarOpties = (loans) => [...new Set(loans.map(jaarVanLening))].sort().reverse();

function top(map, n) { return [...map.values()].sort((a, b) => b.n - a.n || nl(a.naam, b.naam)).slice(0, n); }
function tel(map, sleutel, naam, extra = {}) {
  const x = map.get(sleutel) || { naam, n: 0, ...extra };
  x.n++; map.set(sleutel, x);
}

export function bereken(loans, boeken, leerlingen, jaar) {
  const sel = loans.filter(l => tijdMs(l.datumUit) > 0 && (!jaar || jaarVanLening(l) === jaar));
  const boekMap = new Map(), klasMap = new Map(), leerlingMap = new Map();
  sel.forEach(l => {
    tel(boekMap, l.boekId, l.boekTitel, { id: l.boekId });
    if (l.klasNaam) tel(klasMap, l.klasNaam, l.klasNaam);
    if (l.leerlingId !== "anoniem") tel(leerlingMap, l.leerlingId, l.leerlingNaam, { klas: l.klasNaam });
  });
  const aantalPerKlas = new Map();
  leerlingen.forEach(l => aantalPerKlas.set(l.klasNaam, (aantalPerKlas.get(l.klasNaam) || 0) + 1));
  const klassen = [...klasMap.values()].map(k => ({ ...k, leerlingen: aantalPerKlas.get(k.naam) || 0 }))
    .sort((a, b) => b.n - a.n || nl(a.naam, b.naam));

  let perPeriode;
  if (jaar) {
    perPeriode = MAANDEN.map(m => ({ naam: m, n: 0 }));
    sel.forEach(l => { perPeriode[(new Date(tijdMs(l.datumUit)).getMonth() + 4) % 12].n++; });
  } else {
    const m = new Map();
    sel.forEach(l => tel(m, jaarVanLening(l), jaarVanLening(l)));
    perPeriode = [...m.values()].sort((a, b) => nl(a.naam, b.naam));
  }
  return {
    totaal: sel.length, lezers: leerlingMap.size,
    gemiddeld: leerlingMap.size ? Math.round((sel.length / leerlingMap.size) * 10) / 10 : 0,
    boeken: top(boekMap, 1e9), klassen,
    leerlingen: top(leerlingMap, 1e9), perPeriode,
    nooit: boeken.filter(b => !(b.aantalUitleningen > 0)).sort((a, b) => nl(a.titel, b.titel))
  };
}

// Herinneringen: te late en bijna vervallen uitleningen, gegroepeerd per klas en leerling.
export function groepeerHerinneringen(loans, nu, voorDagen, klasVan = (l) => l.klasNaam) {
  const grens = nu + voorDagen * 86400000;
  const relevant = loans.filter(l => l.status === "uit" && tijdMs(l.vervaldatum) > 0 && tijdMs(l.vervaldatum) <= grens);
  const klassen = new Map();
  relevant.forEach(l => {
    const k = klasVan(l) || "(zonder klas)";
    if (!klassen.has(k)) klassen.set(k, new Map());
    const m = klassen.get(k);
    if (!m.has(l.leerlingId)) m.set(l.leerlingId, { id: l.leerlingId, naam: l.leerlingNaam, klas: k, leningen: [] });
    m.get(l.leerlingId).leningen.push(l);
  });
  return {
    teLaat: relevant.filter(l => tijdMs(l.vervaldatum) < nu).length,
    binnenkort: relevant.filter(l => tijdMs(l.vervaldatum) >= nu).length,
    klassen: [...klassen.entries()].sort((a, b) => nl(a[0], b[0]))
      .map(([klas, m]) => ({ klas, leerlingen: [...m.values()].sort((a, b) => nl(a.naam, b.naam)).map(x => ({ ...x, leningen: x.leningen.sort((p, q) => tijdMs(p.vervaldatum) - tijdMs(q.vervaldatum)) })) }))
  };
}
