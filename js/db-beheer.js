import {
  auth, db, doc, getDoc, getDocs, collection, where, setDoc, updateDoc, deleteDoc, writeBatch, serverTimestamp,
  secundaireAuth, createUserWithEmailAndPassword, signInWithEmailAndPassword, updatePassword, deleteUser, signOut, sendPasswordResetEmail
} from "./firebase.js";
import { schoolQuery } from "./db.js";
import { laadOpenUitleningen, laadReservaties } from "./db-uitleen.js";
import { norm } from "./util.js";

const nl = (a, b) => String(a || "").localeCompare(String(b || ""), "nl", { sensitivity: "base" });

// ---- gebruikers (personeel) ----
export async function laadPersoneel(p) {
  const delen = await Promise.all(["verantwoordelijke", "leerkracht"].map(r => getDocs(schoolQuery("gebruikers", p, where("rol", "==", r)))));
  return delen.flatMap(s => s.docs.map(d => ({ id: d.id, ...d.data() }))).sort((a, b) => nl(a.naam, b.naam));
}
export async function maakPersoneel(p, v) {
  const sec = await secundaireAuth();
  let uid;
  try { uid = (await createUserWithEmailAndPassword(sec, v.email, v.wachtwoord)).user.uid; }
  catch (e) {
    throw new Error(String(e.code).includes("email-already-in-use") ? "Dit e-mailadres heeft al een account."
      : String(e.code).includes("weak-password") ? "Kies een wachtwoord van minstens 6 tekens." : e.message);
  }
  await signOut(sec);
  await setDoc(doc(db, "gebruikers", uid), { schoolId: p.schoolId, rol: v.rol, naam: v.naam, email: v.email, actief: true });
  // Het tijdelijke wachtwoord blijft bewaard zolang de gebruiker het niet zelf wijzigde (enkel leesbaar voor de verantwoordelijke).
  await setDoc(doc(db, "gebruikersGeheimen", uid), { schoolId: p.schoolId, wachtwoord: v.wachtwoord }).catch(() => {}); // zonder dit kan het wachtwoord later niet door de beheerder aangepast worden
}

export async function laadPersoneelGeheimen(p) {
  const s = await getDocs(schoolQuery("gebruikersGeheimen", p));
  return new Map(s.docs.map(d => [d.id, d.data().wachtwoord]));
}

async function meldAanMetTijdelijk(g, wachtwoord) {
  const sec = await secundaireAuth();
  return (await signInWithEmailAndPassword(sec, g.email, wachtwoord)).user;
}

// Een wachtwoord van een ander kan je in Firebase enkel wijzigen als je het huidige kent.
// Dat is hier alleen het geval zolang de gebruiker het tijdelijke wachtwoord niet zelf veranderde.
export async function zetPersoneelWachtwoord(p, g, nieuw) {
  if (String(nieuw).length < 8) throw new Error("Kies een wachtwoord van minstens 8 tekens.");
  const gRef = doc(db, "gebruikersGeheimen", g.id);
  const s = await getDoc(gRef);
  if (!s.exists() || !g.email) throw new Error("Van deze gebruiker is geen tijdelijk wachtwoord bekend. Stuur een wachtwoordmail.");
  let user;
  try { user = await meldAanMetTijdelijk(g, s.data().wachtwoord); }
  catch { await deleteDoc(gRef); throw new Error("Deze gebruiker koos zelf een wachtwoord en niemand kan dat wijzigen. Stuur een wachtwoordmail."); }
  await updatePassword(user, nieuw);
  await signOut(await secundaireAuth());
  await setDoc(gRef, { schoolId: p.schoolId, wachtwoord: nieuw });
}

// Verwijdert het profiel. Het Firebase-account zelf kan enkel mee verdwijnen als het tijdelijke wachtwoord nog geldt.
export async function verwijderPersoneel(p, g) {
  const gRef = doc(db, "gebruikersGeheimen", g.id);
  const s = await getDoc(gRef);
  let accountVerwijderd = false;
  if (s.exists() && g.email) {
    try { await deleteUser(await meldAanMetTijdelijk(g, s.data().wachtwoord)); accountVerwijderd = true; } catch { /* zelf gekozen wachtwoord */ }
  }
  const b = writeBatch(db);
  b.delete(doc(db, "gebruikers", g.id));
  if (s.exists()) b.delete(gRef);
  await b.commit();
  return { accountVerwijderd };
}
export const wijzigGebruiker = (uid, velden) => updateDoc(doc(db, "gebruikers", uid), velden);
export const stuurResetMail = (email) => sendPasswordResetEmail(auth, email);

// ---- back-up ----
export const COLLECTIES = ["boeken", "exemplaren", "boekNotities", "klassen", "leerlingen", "uitleningen", "reservaties", "beoordelingen", "reacties", "gebruikers"];
export async function laadAlles(p, namen = COLLECTIES) {
  const uit = {};
  await Promise.all(namen.map(async n => { uit[n] = (await getDocs(schoolQuery(n, p))).docs.map(d => ({ id: d.id, ...d.data() })); }));
  return uit;
}

// ---- schooljaarwissel ----
// plan: [{ klas, actie: "klas"|"archief", naam }]
export async function voerWisselUit(p, school, klassen, leerlingen, plan, nieuwSchooljaar, verwijderLege, voortgang) {
  const [open, res] = await Promise.all([laadOpenUitleningen(p), laadReservaties(p)]);
  const heeftOpen = new Set(open.map(l => l.leerlingId));
  const klaar = new Set(res.filter(r => r.status === "klaar").map(r => r.leerlingId));
  const kaart = new Map(klassen.map(k => [norm(k.naam), k]));
  const ops = [], uit = { verplaatst: 0, gearchiveerd: 0, overgeslagen: [], nieuweKlassen: [], verwijderdeKlassen: 0 };

  for (const r of plan) {
    if (r.actie !== "klas" || kaart.has(norm(r.naam))) continue;
    const ref = doc(collection(db, "klassen"));
    ops.push(b => b.set(ref, { schoolId: p.schoolId, naam: r.naam }));
    kaart.set(norm(r.naam), { id: ref.id, naam: r.naam });
    uit.nieuweKlassen.push(r.naam);
  }
  const doelen = new Set(), blijft = new Set();
  for (const r of plan) {
    for (const l of leerlingen.filter(x => x.klasId === r.klas.id)) {
      if (r.actie === "archief") {
        if (heeftOpen.has(l.id)) { uit.overgeslagen.push(`${l.naam}: nog boeken uitgeleend`); blijft.add(r.klas.id); continue; }
        if (klaar.has(l.id)) { uit.overgeslagen.push(`${l.naam}: er staat een boek klaar`); blijft.add(r.klas.id); continue; }
        ops.push(b => b.update(doc(db, "leerlingen", l.id), {
          gearchiveerd: true, laatsteKlas: l.klasNaam, archiefSchooljaar: school.schooljaar || "",
          archiefDatum: serverTimestamp(), klasId: null, klasNaam: ""
        }));
        if (l.authUid) ops.push(b => b.update(doc(db, "gebruikers", l.authUid), { actief: false }));
        res.filter(x => x.leerlingId === l.id && x.status === "wachtend").forEach(x => ops.push(b => b.delete(doc(db, "reservaties", x.id))));
        uit.gearchiveerd++;
      } else {
        const k = kaart.get(norm(r.naam));
        ops.push(b => b.update(doc(db, "leerlingen", l.id), { klasId: k.id, klasNaam: k.naam }));
        doelen.add(k.id); uit.verplaatst++;
      }
    }
  }
  if (verwijderLege) for (const k of klassen)
    if (!doelen.has(k.id) && !blijft.has(k.id)) { ops.push(b => b.delete(doc(db, "klassen", k.id))); uit.verwijderdeKlassen++; }
  ops.push(b => b.update(doc(db, "scholen", p.schoolId), { schooljaar: nieuwSchooljaar }));

  for (let i = 0; i < ops.length; i += 400) {
    const b = writeBatch(db);
    ops.slice(i, i + 400).forEach(f => f(b));
    await b.commit();
    voortgang?.(Math.min(i + 400, ops.length), ops.length);
  }
  return uit;
}

export async function zetTerugUitArchief(l, klas) {
  const b = writeBatch(db);
  b.update(doc(db, "leerlingen", l.id), { gearchiveerd: false, klasId: klas.id, klasNaam: klas.naam });
  if (l.authUid) b.update(doc(db, "gebruikers", l.authUid), { actief: true });
  await b.commit();
}
