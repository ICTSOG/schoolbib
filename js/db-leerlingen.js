import {
  db, doc, getDoc, getDocs, collection, where, setDoc, updateDoc, writeBatch, serverTimestamp,
  secundaireAuth, signInWithEmailAndPassword, signOut, createUserWithEmailAndPassword, updatePassword, deleteUser
} from "./firebase.js";
import { schoolQuery } from "./db.js";
import { leerlingEmail } from "./auth.js";
import { norm } from "./util.js";

const nl = (a, b) => String(a || "").localeCompare(String(b || ""), "nl", { numeric: true, sensitivity: "base" });
const ALFABET = "ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz23456789";
export function nieuweCode() {
  const a = new Uint8Array(20);
  crypto.getRandomValues(a);
  return [...a].map(x => ALFABET[x % ALFABET.length]).join("");
}

export async function laadKlassen(profiel) {
  const s = await getDocs(schoolQuery("klassen", profiel));
  return s.docs.map(d => ({ id: d.id, ...d.data() })).sort((a, b) => nl(a.naam, b.naam));
}
export async function laadLeerlingen(profiel) {
  const s = await getDocs(schoolQuery("leerlingen", profiel));
  return s.docs.map(d => ({ id: d.id, ...d.data() })).sort((a, b) => nl(a.klasNaam, b.klasNaam) || nl(a.naam, b.naam));
}

export async function maakKlas(profiel, naam) {
  const ref = doc(collection(db, "klassen"));
  await setDoc(ref, { schoolId: profiel.schoolId, naam });
  return ref.id;
}
export async function hernoemKlas(klas, nieuweNaam, leerlingen) {
  const b = writeBatch(db);
  b.update(doc(db, "klassen", klas.id), { naam: nieuweNaam });
  leerlingen.filter(l => l.klasId === klas.id).forEach(l => b.update(doc(db, "leerlingen", l.id), { klasNaam: nieuweNaam }));
  await b.commit();
}

export async function bewaarLeerling(profiel, id, v) {
  const data = { naam: v.naam, klasId: v.klasId, klasNaam: v.klasNaam, leerlingNr: v.leerlingNr || "" };
  if (!id) {
    const ref = doc(collection(db, "leerlingen"));
    await setDoc(ref, { ...data, schoolId: profiel.schoolId, authUid: null, actief: true, aangemaakt: serverTimestamp() });
    return ref.id;
  }
  const b = writeBatch(db);
  b.update(doc(db, "leerlingen", id), data);
  if (v.authUid) b.update(doc(db, "gebruikers", v.authUid), { naam: v.naam });
  await b.commit();
  return id;
}

// Import: maakt ontbrekende klassen aan en schrijft de leerlingen in groepjes.
export async function importeerLeerlingen(profiel, records, klassen, voortgang) {
  const kaart = new Map(klassen.map(k => [norm(k.naam), k.id]));
  for (const r of records) {
    const sleutel = norm(r.klasNaam);
    if (!kaart.has(sleutel)) kaart.set(sleutel, await maakKlas(profiel, r.klasNaam));
  }
  let batch = writeBatch(db), n = 0, klaar = 0;
  for (const r of records) {
    batch.set(doc(collection(db, "leerlingen")), {
      schoolId: profiel.schoolId, naam: r.naam, klasId: kaart.get(norm(r.klasNaam)), klasNaam: r.klasNaam,
      leerlingNr: r.leerlingNr || "", authUid: null, actief: true, aangemaakt: serverTimestamp()
    });
    klaar++; n++;
    if (n >= 400) { await batch.commit(); batch = writeBatch(db); n = 0; }
    voortgang?.(klaar, records.length);
  }
  if (n) await batch.commit();
}

// Maakt (indien nodig) het Firebase-account van een leerling. De geheime code komt in de QR-code.
export async function zorgVoorAccount(profiel, l) {
  if (l.authUid) return l.authUid;
  const gRef = doc(db, "leerlingGeheimen", l.id);
  const g = await getDoc(gRef);
  const code = g.exists() ? g.data().code : nieuweCode();
  if (!g.exists()) await setDoc(gRef, { schoolId: profiel.schoolId, code }); // eerst bewaren, zodat niets verloren gaat
  const sec = await secundaireAuth();
  let uid;
  try {
    uid = (await createUserWithEmailAndPassword(sec, leerlingEmail(l.id), code)).user.uid;
  } catch (e) {
    if (!String(e.code).includes("email-already-in-use")) throw e;
    uid = (await signInWithEmailAndPassword(sec, leerlingEmail(l.id), code)).user.uid;
  }
  await signOut(sec);
  const b = writeBatch(db);
  b.update(doc(db, "leerlingen", l.id), { authUid: uid });
  b.set(doc(db, "gebruikers", uid), { schoolId: profiel.schoolId, rol: "leerling", naam: l.naam, leerlingId: l.id, actief: true });
  await b.commit();
  l.authUid = uid;
  return uid;
}

export async function laadGeheimen(ids) {
  const snaps = await Promise.all(ids.map(id => getDoc(doc(db, "leerlingGeheimen", id))));
  return new Map(snaps.filter(s => s.exists()).map(s => [s.id, s.data().code]));
}

// Verloren kaartje: nieuwe code, het oude kaartje werkt niet meer.
export async function nieuweKaartcode(profiel, l, eigenCode) {
  if (eigenCode !== undefined && (eigenCode.length < 8 || /[|\s]/.test(eigenCode)))
    throw new Error("Kies een wachtwoord van minstens 8 tekens, zonder spaties of het teken |.");
  const gRef = doc(db, "leerlingGeheimen", l.id);
  const g = await getDoc(gRef);
  if (!g.exists()) throw new Error("Voor deze leerling is nog geen kaartje gemaakt.");
  const oud = g.data().code, nieuw = eigenCode || nieuweCode();
  const sec = await secundaireAuth();
  const { user } = await signInWithEmailAndPassword(sec, leerlingEmail(l.id), oud);
  await setDoc(gRef, { schoolId: profiel.schoolId, code: nieuw });
  try { await updatePassword(user, nieuw); }
  catch (e) { await setDoc(gRef, { schoolId: profiel.schoolId, code: oud }); throw e; }
  await signOut(sec);
}

export async function verwijderLeerling(profiel, l) {
  const leningen = await getDocs(schoolQuery("uitleningen", profiel, where("leerlingId", "==", l.id)));
  if (leningen.docs.some(d => d.data().status === "uit")) throw new Error("Deze leerling heeft nog boeken uitgeleend.");
  const res = await getDocs(schoolQuery("reservaties", profiel, where("leerlingId", "==", l.id)));
  if (res.docs.some(d => d.data().status === "klaar")) throw new Error("Er staat nog een boek voor deze leerling klaar. Annuleer eerst die reservatie.");
  const [beoordelingen, reacties] = await Promise.all(["beoordelingen", "reacties"].map(n => getDocs(schoolQuery(n, profiel, where("leerlingId", "==", l.id)))));
  const gRef = doc(db, "leerlingGeheimen", l.id);
  const g = await getDoc(gRef);
  if (l.authUid && g.exists()) {
    try {
      const sec = await secundaireAuth();
      await deleteUser((await signInWithEmailAndPassword(sec, leerlingEmail(l.id), g.data().code)).user);
    } catch { /* het profiel wordt hieronder toch verwijderd, aanmelden kan dan niet meer */ }
  }
  const b = writeBatch(db);
  leningen.docs.forEach(d => b.update(d.ref, { leerlingNaam: "(verwijderde leerling)", klasNaam: "" })); // historiek anonimiseren
  res.docs.forEach(d => b.delete(d.ref));
  beoordelingen.docs.forEach(d => b.delete(d.ref));
  reacties.docs.forEach(d => b.delete(d.ref));
  if (l.authUid) b.delete(doc(db, "gebruikers", l.authUid));
  if (g.exists()) b.delete(gRef);
  b.delete(doc(db, "leerlingen", l.id));
  await b.commit();
}

export async function laadLeerlingCode(l) {
  const g = await getDoc(doc(db, "leerlingGeheimen", l.id));
  return g.exists() ? g.data().code : null;
}

// Meerdere leerlingen verwijderen; wie niet kan (bv. nog een boek uit) wordt gemeld.
export async function verwijderLeerlingen(profiel, lijst, voortgang) {
  const mislukt = [];
  let verwijderd = 0;
  for (const [i, l] of lijst.entries()) {
    voortgang?.(i + 1, lijst.length);
    try { await verwijderLeerling(profiel, l); verwijderd++; }
    catch (e) { mislukt.push({ naam: l.naam, reden: e.message }); }
  }
  return { verwijderd, mislukt };
}
