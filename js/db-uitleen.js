import {
  db, doc, getDoc, getDocs, collection, where, setDoc, updateDoc, deleteDoc, runTransaction,
  serverTimestamp, increment, deleteField, Timestamp
} from "./firebase.js";
import { schoolQuery, laadBoek } from "./db.js";
import { beschikbaar, tijdMs } from "./util.js";

const lijst = (s) => s.docs.map(d => ({ id: d.id, ...d.data() }));
export const resId = (boekId, leerlingId) => `${boekId}_${leerlingId}`;

export async function laadOpenUitleningen(p) { return lijst(await getDocs(schoolQuery("uitleningen", p, where("status", "==", "uit")))); }
export async function laadUitleningenLeerling(p, id) { return lijst(await getDocs(schoolQuery("uitleningen", p, where("leerlingId", "==", id)))); }
export async function laadUitleningenBoek(p, id) { return lijst(await getDocs(schoolQuery("uitleningen", p, where("boekId", "==", id), where("status", "==", "uit")))); }
export async function laadReservaties(p) { return lijst(await getDocs(schoolQuery("reservaties", p))); }
export async function laadReservatiesLeerling(p, id) { return lijst(await getDocs(schoolQuery("reservaties", p, where("leerlingId", "==", id)))); }
export async function laadReservatiesBoek(p, id) {
  return lijst(await getDocs(schoolQuery("reservaties", p, where("boekId", "==", id))))
    .sort((a, b) => (a.status === "klaar" ? 0 : 1) - (b.status === "klaar" ? 0 : 1) || tijdMs(a.datum) - tijdMs(b.datum));
}
export async function zoekExemplaar(p, barcode) {
  const s = await getDocs(schoolQuery("exemplaren", p, where("barcode", "==", barcode)));
  return s.docs[0] ? { id: s.docs[0].id, ...s.docs[0].data() } : null;
}

export async function leenUit(p, school, leerling, boek, ex) {
  const max = school.maxBoekenPerLeerling || 3;
  const open = (await laadUitleningenLeerling(p, leerling.id)).filter(l => l.status === "uit");
  if (open.length >= max) throw new Error(`${leerling.naam} heeft al ${open.length} boeken (maximum ${max}).`);
  if (open.some(l => l.boekId === boek.id)) throw new Error(`${leerling.naam} heeft dit boek al.`);
  const verval = new Date();
  verval.setDate(verval.getDate() + (school.uitleentermijnDagen || 14));
  verval.setHours(23, 59, 59, 0);
  const leenRef = doc(collection(db, "uitleningen"));
  const exRef = doc(db, "exemplaren", ex.id), boekRef = doc(db, "boeken", boek.id);
  const resRef = doc(db, "reservaties", resId(boek.id, leerling.id));
  await runTransaction(db, async (t) => {
    const [e, b, r] = await Promise.all([t.get(exRef), t.get(boekRef), t.get(resRef)]);
    if (!e.exists() || !b.exists()) throw new Error("Boek of exemplaar niet gevonden.");
    const ed = e.data();
    const mijnHold = ed.status === "gereserveerd" && ed.gereserveerdVoor === leerling.id;
    if (ed.status !== "beschikbaar" && !mijnHold)
      throw new Error(ed.status === "gereserveerd" ? "Dit exemplaar staat klaar voor een andere leerling." : "Dit exemplaar is al uitgeleend.");
    if (r.exists() && r.data().status === "klaar" && r.data().exemplaarId !== ex.id)
      throw new Error("Voor deze leerling staat een ander exemplaar klaar. Scan dat exemplaar.");
    t.update(exRef, { status: "uitgeleend", gereserveerdVoor: deleteField() });
    t.update(boekRef, { gewijzigd: serverTimestamp(), ...(mijnHold
      ? { aantalUitgeleend: increment(1), aantalKlaar: increment(-1), aantalUitleningen: increment(1) }
      : { aantalUitgeleend: increment(1), aantalUitleningen: increment(1) }) });
    if (r.exists()) t.delete(resRef);
    t.set(leenRef, {
      schoolId: p.schoolId, boekId: boek.id, boekTitel: boek.titel, exemplaarId: ex.id, barcode: ex.barcode,
      leerlingId: leerling.id, leerlingNaam: leerling.naam, klasNaam: leerling.klasNaam || "",
      datumUit: serverTimestamp(), vervaldatum: Timestamp.fromDate(verval), datumIn: null, status: "uit"
    });
  });
}

// Terugbrengen. Staat er een wachtrij, dan wordt het exemplaar meteen apart gelegd voor de eerste leerling.
export async function neemTerug(p, leen) {
  const volgende = (await laadReservatiesBoek(p, leen.boekId)).find(r => r.status === "wachtend") || null;
  const leenRef = doc(db, "uitleningen", leen.id), exRef = doc(db, "exemplaren", leen.exemplaarId), boekRef = doc(db, "boeken", leen.boekId);
  const resRef = volgende ? doc(db, "reservaties", volgende.id) : null;
  return runTransaction(db, async (t) => {
    const l = await t.get(leenRef);
    const r = resRef ? await t.get(resRef) : null;
    if (!l.exists() || l.data().status !== "uit") throw new Error("Dit boek is al teruggebracht.");
    t.update(leenRef, { status: "terug", datumIn: serverTimestamp(), terugmelding: deleteField() });
    if (r && r.exists() && r.data().status === "wachtend") {
      t.update(exRef, { status: "gereserveerd", gereserveerdVoor: r.data().leerlingId });
      t.update(resRef, { status: "klaar", exemplaarId: leen.exemplaarId, klaarSinds: serverTimestamp() });
      t.update(boekRef, { gewijzigd: serverTimestamp(), aantalUitgeleend: increment(-1), aantalKlaar: increment(1) });
      return { klaarVoor: r.data().leerlingNaam, klas: r.data().klasNaam };
    }
    t.update(exRef, { status: "beschikbaar", gereserveerdVoor: deleteField() });
    t.update(boekRef, { gewijzigd: serverTimestamp(), aantalUitgeleend: increment(-1) });
    return {};
  });
}

export async function annuleerReservatie(p, res) {
  const resRef = doc(db, "reservaties", res.id);
  if (res.status !== "klaar") { await deleteDoc(resRef); return; }
  // Het apart gelegde exemplaar gaat naar de volgende in de rij, of wordt weer beschikbaar.
  const volgende = (await laadReservatiesBoek(p, res.boekId)).find(r => r.status === "wachtend" && r.id !== res.id) || null;
  const exRef = doc(db, "exemplaren", res.exemplaarId), boekRef = doc(db, "boeken", res.boekId);
  const volgRef = volgende ? doc(db, "reservaties", volgende.id) : null;
  await runTransaction(db, async (t) => {
    const r = await t.get(resRef);
    const v = volgRef ? await t.get(volgRef) : null;
    if (!r.exists()) return;
    t.delete(resRef);
    if (v && v.exists() && v.data().status === "wachtend") {
      t.update(exRef, { gereserveerdVoor: v.data().leerlingId });
      t.update(volgRef, { status: "klaar", exemplaarId: res.exemplaarId, klaarSinds: serverTimestamp() });
    } else {
      t.update(exRef, { status: "beschikbaar", gereserveerdVoor: deleteField() });
      t.update(boekRef, { gewijzigd: serverTimestamp(), aantalKlaar: increment(-1) });
    }
  });
}

export async function maakReservatie(p, boek, leerling) {
  await setDoc(doc(db, "reservaties", resId(boek.id, leerling.id)), {
    schoolId: p.schoolId, boekId: boek.id, boekTitel: boek.titel,
    leerlingId: leerling.id, leerlingNaam: leerling.naam, klasNaam: leerling.klasNaam || "",
    datum: serverTimestamp(), status: "wachtend"
  });
}

// Door personeel: met controles.
export async function voegReservatieToe(p, boekId, leerling) {
  const boek = await laadBoek(boekId);
  if (!boek) throw new Error("Boek niet gevonden.");
  if (beschikbaar(boek) > 0) throw new Error("Er is nog een exemplaar beschikbaar: leen het gewoon uit.");
  if ((await laadUitleningenLeerling(p, leerling.id)).some(l => l.boekId === boekId && l.status === "uit"))
    throw new Error(`${leerling.naam} heeft dit boek al.`);
  if ((await getDoc(doc(db, "reservaties", resId(boekId, leerling.id)))).exists())
    throw new Error(`${leerling.naam} staat al in de wachtrij.`);
  await maakReservatie(p, boek, leerling);
}

export async function zetVoorAan(res, eerste) {
  await updateDoc(doc(db, "reservaties", res.id), { datum: Timestamp.fromMillis(tijdMs(eerste.datum) - 1000) });
}

// Door de leerling zelf: enkel een melding. Het personeel bevestigt na controle van het boek.
export async function meldTerug(leenId) {
  await updateDoc(doc(db, "uitleningen", leenId), { terugmelding: serverTimestamp() });
}

export async function laadAlleUitleningen(p) { return lijst(await getDocs(schoolQuery("uitleningen", p))); }
