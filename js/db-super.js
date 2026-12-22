import {
  db, doc, getDoc, getDocs, collection, query, where, setDoc, updateDoc, deleteDoc, writeBatch, serverTimestamp
} from "./firebase.js";
import { maakPersoneel } from "./db-beheer.js";
import { slug, schooljaarVan } from "./util.js";

const nl = (a, b) => String(a || "").localeCompare(String(b || ""), "nl", { sensitivity: "base" });

export async function laadScholen() {
  const s = await getDocs(collection(db, "scholen"));
  return s.docs.map(d => ({ id: d.id, ...d.data() })).sort((a, b) => nl(a.naam, b.naam));
}
export async function laadBeheerders(schoolId) {
  const s = await getDocs(query(collection(db, "gebruikers"), where("schoolId", "==", schoolId), where("rol", "==", "verantwoordelijke")));
  return s.docs.map(d => ({ id: d.id, ...d.data() })).sort((a, b) => nl(a.naam, b.naam));
}

// Nieuwe school + eerste beheerder. De data van elke school blijft gescheiden via het schoolId.
export async function maakSchool(v) {
  const basis = slug(v.naam).replace(/_/g, "-");
  let id = basis, n = 2;
  while ((await getDoc(doc(db, "scholen", id))).exists()) id = `${basis}-${n++}`;
  await setDoc(doc(db, "scholen", id), {
    naam: v.naam, schooljaar: schooljaarVan(new Date()), actief: true,
    uitleentermijnDagen: 14, maxBoekenPerLeerling: 3, herinneringVoorDagen: 3, reactiesModereren: true,
    aangemaakt: serverTimestamp()
  });
  try {
    await maakPersoneel({ schoolId: id }, { naam: v.beheerderNaam, email: v.email, wachtwoord: v.wachtwoord, rol: "verantwoordelijke" });
  } catch (e) {
    await deleteDoc(doc(db, "scholen", id)).catch(() => {}); // niets half laten staan
    throw e;
  }
  return id;
}

export const zetSchoolActief = (id, actief) => updateDoc(doc(db, "scholen", id), { actief });
export const hernoemSchool = (id, naam) => updateDoc(doc(db, "scholen", id), { naam });

// Verwijdert enkel de schoolgegevens en de beheerdersprofielen; de gegevens van de school zelf
// (boeken, leerlingen, ...) wist de school zelf via Beheer > Onderhoud. De superbeheerder leest die nooit.
export async function verwijderSchool(id) {
  const beheerders = await laadBeheerders(id);
  const b = writeBatch(db);
  beheerders.forEach(g => b.delete(doc(db, "gebruikers", g.id)));
  b.delete(doc(db, "scholen", id));
  await b.commit();
}
