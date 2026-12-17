import {
  db, doc, getDoc, getDocs, collection, query, where, writeBatch, serverTimestamp
} from "./firebase.js";
import { norm } from "./util.js";

// Elke zoekopdracht filtert op de eigen school (de regels eisen dit).
export function schoolQuery(naam, profiel, ...extra) {
  return query(collection(db, naam), where("schoolId", "==", profiel.schoolId), ...extra);
}

export async function getSchool(schoolId) {
  const snap = await getDoc(doc(db, "scholen", schoolId));
  return snap.exists() ? { id: snap.id, velden: [], ...snap.data() } : null;
}

function metZoek(id, data) {
  const b = { id, ...data };
  b._zoek = norm([b.titel, b.auteur, b.isbn, b.uitgever, b.niveau, b.standplaats,
    ...(b.themas || []), ...(b.genres || []), ...(b.trefwoorden || [])].join(" "));
  b._ms = data.aangemaakt?.toMillis?.() ?? Date.now();
  return b;
}

export async function laadBoeken(profiel) {
  const snap = await getDocs(schoolQuery("boeken", profiel));
  return snap.docs.map(d => metZoek(d.id, d.data()));
}
export async function laadBoek(id) {
  const snap = await getDoc(doc(db, "boeken", id));
  return snap.exists() ? metZoek(snap.id, snap.data()) : null;
}

export async function laadNotitie(boekId) {
  try {
    const s = await getDoc(doc(db, "boekNotities", boekId));
    return s.exists() ? s.data().tekst || "" : "";
  } catch { return ""; }
}

export async function laadExemplarenVoorBoek(profiel, boekId) {
  const snap = await getDocs(schoolQuery("exemplaren", profiel, where("boekId", "==", boekId)));
  return snap.docs.map(d => ({ id: d.id, ...d.data() })).sort((a, b) => a.barcode.localeCompare(b.barcode));
}

const ALFABET = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789"; // zonder 0/O/1/I
function nieuweBarcode() {
  const a = new Uint8Array(8);
  crypto.getRandomValues(a);
  return "B" + [...a].map(x => ALFABET[x % ALFABET.length]).join("");
}
const nieuwExemplaar = (profiel, boekId) => ({
  schoolId: profiel.schoolId, boekId, barcode: nieuweBarcode(),
  status: "beschikbaar", aangemaakt: serverTimestamp()
});

// Nieuw boek (id = null) of bestaand boek bewaren, inclusief exemplaren en privé-notitie.
export async function bewaarBoek(profiel, id, velden, notitie) {
  const batch = writeBatch(db);
  const gewenst = velden.aantalExemplaren;
  let boekRef;
  if (!id) {
    boekRef = doc(collection(db, "boeken"));
    batch.set(boekRef, {
      ...velden, schoolId: profiel.schoolId,
      aantalUitgeleend: 0, aantalUitleningen: 0, aangemaakt: serverTimestamp()
    });
    for (let i = 0; i < gewenst; i++) batch.set(doc(collection(db, "exemplaren")), nieuwExemplaar(profiel, boekRef.id));
  } else {
    boekRef = doc(db, "boeken", id);
    const ex = await getDocs(schoolQuery("exemplaren", profiel, where("boekId", "==", id)));
    const huidig = ex.docs.length;
    if (gewenst > huidig) {
      for (let i = 0; i < gewenst - huidig; i++) batch.set(doc(collection(db, "exemplaren")), nieuwExemplaar(profiel, id));
    } else if (gewenst < huidig) {
      const vrij = ex.docs.filter(d => d.data().status === "beschikbaar");
      const weg = huidig - gewenst;
      if (vrij.length < weg) throw new Error("Te veel exemplaren zijn uitgeleend om het aantal te verlagen.");
      vrij.slice(0, weg).forEach(d => batch.delete(d.ref));
    }
    batch.update(boekRef, velden);
  }
  batch.set(doc(db, "boekNotities", boekRef.id), { schoolId: profiel.schoolId, tekst: notitie || "" });
  await batch.commit();
  return boekRef.id;
}

export async function verwijderBoek(profiel, boek) {
  if ((boek.aantalUitgeleend || 0) > 0) throw new Error("Dit boek is nog uitgeleend en kan niet verwijderd worden.");
  const ex = await getDocs(schoolQuery("exemplaren", profiel, where("boekId", "==", boek.id)));
  const batch = writeBatch(db);
  ex.docs.forEach(d => batch.delete(d.ref));
  const n = await getDoc(doc(db, "boekNotities", boek.id));
  if (n.exists()) batch.delete(n.ref);
  batch.delete(doc(db, "boeken", boek.id));
  await batch.commit();
}

// Import: records = [{ data, notitie }]; schrijft in groepjes (max. 500 bewerkingen per batch).
export async function importeerBoeken(profiel, records, voortgang) {
  let batch = writeBatch(db);
  let ops = 0, klaar = 0;
  const leeg = async () => { if (ops) { await batch.commit(); batch = writeBatch(db); ops = 0; } };
  for (const r of records) {
    const n = r.data.aantalExemplaren;
    if (ops + n + 2 > 450) await leeg();
    const ref = doc(collection(db, "boeken"));
    batch.set(ref, {
      ...r.data, schoolId: profiel.schoolId,
      aantalUitgeleend: 0, aantalUitleningen: 0, aangemaakt: serverTimestamp()
    });
    for (let i = 0; i < n; i++) batch.set(doc(collection(db, "exemplaren")), nieuwExemplaar(profiel, ref.id));
    batch.set(doc(db, "boekNotities", ref.id), { schoolId: profiel.schoolId, tekst: r.notitie || "" });
    ops += n + 2; klaar++;
    voortgang?.(klaar, records.length);
  }
  await leeg();
}
