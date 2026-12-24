import {
  db, doc, getDoc, getDocs, collection, query, where, writeBatch, serverTimestamp, Timestamp
} from "./firebase.js";
import { norm } from "./util.js";
import { leesCache, bewaarCache, wisCache } from "./boekcache.js";
import { mediumVan } from "./medium.js";

// Elke zoekopdracht filtert op de eigen school (de regels eisen dit).
export function schoolQuery(naam, profiel, ...extra) {
  return query(collection(db, naam), where("schoolId", "==", profiel.schoolId), ...extra);
}

export async function getSchool(schoolId) {
  const snap = await getDoc(doc(db, "scholen", schoolId));
  return snap.exists() ? { id: snap.id, velden: [], ...snap.data() } : null;
}

const ms = (t) => typeof t === "number" ? t : t?.toMillis?.() ?? 0;
const plat = (data) => {
  const d = { ...data };
  for (const k of ["aangemaakt", "gewijzigd"]) if (d[k] !== undefined) d[k] = ms(d[k]);
  return d;
};

function metZoek(id, data) {
  const b = { id, ...data };
  b._zoek = norm([b.titel, b.auteur, b.isbn, b.uitgever, b.niveau, b.standplaats, mediumVan(b),
    ...(b.themas || []), ...(b.genres || []), ...(b.trefwoorden || [])].join(" "));
  b._ms = ms(data.aangemaakt) || Date.now();
  b._gew = ms(data.gewijzigd);
  return b;
}

// Boekenlijst: eerst van het toestel, daarna enkel wat sinds de vorige keer gewijzigd is (veel minder lezingen).
export const laadStatus = { bron: "", indexLink: "", offline: false };
const ZES_DAGEN = 6 * 86400000;
export const wisBoekCache = (schoolId) => wisCache(`boeken:${schoolId}`);

export async function laadBoeken(profiel) {
  const sleutel = `boeken:${profiel.schoolId}`;
  const cache = await leesCache(sleutel);
  const kaart = new Map();
  let delta = false;
  Object.assign(laadStatus, { bron: "", indexLink: "", offline: false });

  if (cache?.boeken?.length && cache.maxGewijzigd > 0 && Date.now() - cache.laatsteSync < ZES_DAGEN) {
    cache.boeken.forEach(b => kaart.set(b.id, b));
    if (typeof navigator !== "undefined" && navigator.onLine === false) {
      Object.assign(laadStatus, { bron: "toestel (offline)", offline: true }); delta = true;
    } else {
      try {
        const snap = await getDocs(schoolQuery("boeken", profiel, where("gewijzigd", ">", Timestamp.fromMillis(cache.maxGewijzigd - 60000))));
        snap.docs.forEach(d => kaart.set(d.id, { id: d.id, ...plat(d.data()) }));
        laadStatus.bron = `toestel + ${snap.size} gewijzigd`; delta = true;
      } catch (e) {
        const c = e?.code || "";
        if (c.includes("unavailable")) { Object.assign(laadStatus, { bron: "toestel (offline)", offline: true }); delta = true; }
        else if (c.includes("failed-precondition")) { laadStatus.indexLink = (String(e.message).match(/https:\/\/\S+/) || [""])[0]; kaart.clear(); }
        else throw e;
      }
    }
  }
  if (!delta) {
    const snap = await getDocs(schoolQuery("boeken", profiel));
    snap.docs.forEach(d => kaart.set(d.id, { id: d.id, ...plat(d.data()) }));
    laadStatus.bron = "volledig";
  }
  let max = delta && cache ? cache.maxGewijzigd : 0;
  kaart.forEach(b => { if (b.gewijzigd > max) max = b.gewijzigd; });
  for (const [id, b] of [...kaart]) if (b.verwijderd) kaart.delete(id);
  const lijst = [...kaart.values()];
  if (!laadStatus.offline) bewaarCache(sleutel, { boeken: lijst, maxGewijzigd: max, laatsteSync: Date.now() }).catch(() => {});
  return lijst.map(b => metZoek(b.id, b));
}

export async function laadBoek(id) {
  const snap = await getDoc(doc(db, "boeken", id));
  return snap.exists() && !snap.data().verwijderd ? metZoek(snap.id, plat(snap.data())) : null;
}

// Eenmalig: boeken van vóór fase 4 een wijzigingsdatum geven, zodat de snelle synchronisatie werkt.
export async function voorbereidBoeken(boeken) {
  const open = boeken.filter(b => !b._gew);
  for (let i = 0; i < open.length; i += 400) {
    const batch = writeBatch(db);
    open.slice(i, i + 400).forEach(b => batch.update(doc(db, "boeken", b.id), { gewijzigd: serverTimestamp() }));
    await batch.commit();
  }
  return open.length;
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
      aantalUitgeleend: 0, aantalUitleningen: 0, aangemaakt: serverTimestamp(), gewijzigd: serverTimestamp()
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
    batch.update(boekRef, { ...velden, gewijzigd: serverTimestamp() });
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
  // zacht verwijderen: andere toestellen merken dit bij hun volgende synchronisatie
  batch.update(doc(db, "boeken", boek.id), { verwijderd: true, gewijzigd: serverTimestamp() });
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
      aantalUitgeleend: 0, aantalUitleningen: 0, gewijzigd: serverTimestamp(),
      aangemaakt: r.aangemaakt ? Timestamp.fromDate(r.aangemaakt) : serverTimestamp() // datum uit het bestand behouden
    });
    for (let i = 0; i < n; i++) batch.set(doc(collection(db, "exemplaren")), nieuwExemplaar(profiel, ref.id));
    batch.set(doc(db, "boekNotities", ref.id), { schoolId: profiel.schoolId, tekst: r.notitie || "" });
    ops += n + 2; klaar++;
    voortgang?.(klaar, records.length);
  }
  await leeg();
}
