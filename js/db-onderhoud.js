import { db, getDocs, where, writeBatch } from "./firebase.js";
import { schoolQuery, wisBoekCache } from "./db.js";
import { tijdMs } from "./util.js";
import { jaarVanLening } from "./stats.js";

async function wisQuery(q) {
  const s = await getDocs(q);
  for (let i = 0; i < s.docs.length; i += 400) {
    const b = writeBatch(db);
    s.docs.slice(i, i + 400).forEach(d => b.delete(d.ref));
    await b.commit();
  }
  return s.docs.length;
}

export const LEERLINGDATA = ["leerlingGeheimen", "uitleningen", "reservaties", "beoordelingen", "reacties", "leerlingen"];
export const BOEKDATA = ["exemplaren", "boekNotities", "boeken", "klassen"];

// Wist alle leerlingdata (of ook alle boeken). De Firebase-logins van leerlingen blijven als lege hulzen staan
// in Authentication; die kan je in de Firebase-console verwijderen (zie handleiding).
export async function wisSchoolData(p, alles, voortgang) {
  const tellers = {};
  tellers.gebruikers = await wisQuery(schoolQuery("gebruikers", p, where("rol", "==", "leerling")));
  for (const n of alles ? [...LEERLINGDATA, ...BOEKDATA] : LEERLINGDATA) { voortgang?.(n); tellers[n] = await wisQuery(schoolQuery(n, p)); }
  if (alles) await wisBoekCache(p.schoolId);
  return tellers;
}

// Namen uit de uitleenhistoriek van teruggebrachte boeken uit schooljaren vóór `voorJaar` halen.
export async function anonimiseerHistoriek(p, voorJaar) {
  const s = await getDocs(schoolQuery("uitleningen", p, where("status", "==", "terug")));
  const doel = s.docs.filter(d => d.data().status === "terug" && d.data().leerlingId !== "anoniem" && jaarVanLening(d.data()) < voorJaar);
  for (let i = 0; i < doel.length; i += 400) {
    const b = writeBatch(db);
    doel.slice(i, i + 400).forEach(d => b.update(d.ref, { leerlingNaam: "(anoniem)", leerlingId: "anoniem" }));
    await b.commit();
  }
  return doel.length;
}

// Zacht verwijderde boeken die al lang door alle toestellen gesynchroniseerd zijn definitief wissen.
export async function ruimVerwijderdeBoeken(p) {
  const grens = Date.now() - 7 * 86400000;
  const s = await getDocs(schoolQuery("boeken", p));
  const doel = s.docs.filter(d => d.data().verwijderd && tijdMs(d.data().gewijzigd) < grens);
  for (let i = 0; i < doel.length; i += 400) {
    const b = writeBatch(db);
    doel.slice(i, i + 400).forEach(d => b.delete(d.ref));
    await b.commit();
  }
  return doel.length;
}

// Inzagerecht: alle gegevens over één leerling.
export async function exportLeerling(p, l, beoordelingen) {
  const [leningen, res, reacties] = await Promise.all(["uitleningen", "reservaties", "reacties"].map(n => getDocs(schoolQuery(n, p, where("leerlingId", "==", l.id)))));
  const lijst = (s) => s.docs.map(d => ({ id: d.id, ...d.data() }));
  return {
    leerling: { naam: l.naam, klas: l.klasNaam || l.laatsteKlas || "", leerlingNr: l.leerlingNr || "", gearchiveerd: !!l.gearchiveerd },
    uitleningen: lijst(leningen), reservaties: lijst(res), reacties: lijst(reacties),
    beoordelingen: beoordelingen.filter(b => b.leerlingId === l.id)
  };
}
