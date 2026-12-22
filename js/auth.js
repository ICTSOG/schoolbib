import {
  auth, db, doc, getDoc, signInWithEmailAndPassword, signOut,
  setPersistence, browserLocalPersistence, browserSessionPersistence
} from "./firebase.js";

// Leerlingen hebben een verborgen e-mailadres; ze typen dit nooit zelf.
export const leerlingEmail = (id) => `${id}@leerling.schoolbib.local`.toLowerCase();

function vriendelijkeFout(e) {
  const c = e.code || "";
  if (c.includes("invalid-credential") || c.includes("wrong-password") || c.includes("user-not-found"))
    return "E-mailadres of wachtwoord klopt niet.";
  if (c.includes("too-many-requests")) return "Te veel pogingen. Wacht even en probeer later opnieuw.";
  if (c.includes("network")) return "Geen internet. Controleer je verbinding.";
  if (c.includes("user-disabled")) return "Dit account is uitgeschakeld.";
  return e.message || "Er ging iets mis. Probeer opnieuw.";
}

export async function isSuper(user) {
  try { return (await getDoc(doc(db, "superbeheerders", user.uid))).exists(); } catch { return false; }
}

export async function laadProfiel(user) {
  const snap = await getDoc(doc(db, "gebruikers", user.uid));
  if (!snap.exists() || snap.data().actief !== true)
    throw new Error("Je account is niet actief of nog niet klaar. Vraag het aan de bibliotheekverantwoordelijke.");
  return { uid: user.uid, ...snap.data() };
}

export async function loginPersoneel(email, wachtwoord) {
  try {
    await setPersistence(auth, browserLocalPersistence);
    const { user } = await signInWithEmailAndPassword(auth, email.trim(), wachtwoord);
    if (await isSuper(user)) return { rol: "superbeheerder" };
    const profiel = await laadProfiel(user);
    if (profiel.rol === "leerling") throw new Error("Leerlingen melden zich aan met hun kaartje.");
    return profiel;
  } catch (e) {
    await signOut(auth).catch(() => {});
    throw new Error(vriendelijkeFout(e));
  }
}

// QR-inhoud: BIB1|leerlingId|geheime code
export async function loginLeerling(code) {
  const delen = String(code).trim().split("|");
  if (delen.length !== 3 || delen[0] !== "BIB1")
    throw new Error("Dit is niet jouw bibliotheekkaartje. Probeer opnieuw.");
  try {
    // Sessie-persistentie: op een gedeelde tablet is de leerling weg zodra het tabblad sluit.
    await setPersistence(auth, browserSessionPersistence);
    const { user } = await signInWithEmailAndPassword(auth, leerlingEmail(delen[1]), delen[2]);
    const profiel = await laadProfiel(user);
    if (profiel.rol !== "leerling") throw new Error("Dit kaartje werkt niet voor leerlingen.");
    return profiel;
  } catch (e) {
    await signOut(auth).catch(() => {});
    throw new Error(vriendelijkeFout(e));
  }
}

export const uitloggen = () => signOut(auth);
