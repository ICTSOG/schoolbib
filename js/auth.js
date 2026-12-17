import {
  auth, db, doc, getDoc, signInWithEmailAndPassword, signOut,
  setPersistence, browserLocalPersistence
} from "./firebase.js";

function vriendelijkeFout(e) {
  const c = e.code || "";
  if (c.includes("invalid-credential") || c.includes("wrong-password") || c.includes("user-not-found"))
    return "E-mailadres of wachtwoord klopt niet.";
  if (c.includes("too-many-requests")) return "Te veel pogingen. Wacht even en probeer later opnieuw.";
  if (c.includes("network")) return "Geen internet. Controleer je verbinding.";
  return e.message || "Er ging iets mis. Probeer opnieuw.";
}

export async function laadProfiel(user) {
  const snap = await getDoc(doc(db, "gebruikers", user.uid));
  if (!snap.exists() || snap.data().actief !== true) {
    await signOut(auth);
    throw new Error("Je account is nog niet klaar. Vraag het aan de bibliotheekverantwoordelijke.");
  }
  return { uid: user.uid, ...snap.data() };
}

export async function loginPersoneel(email, wachtwoord) {
  try {
    await setPersistence(auth, browserLocalPersistence);
    const { user } = await signInWithEmailAndPassword(auth, email.trim(), wachtwoord);
    const profiel = await laadProfiel(user);
    if (profiel.rol === "leerling") {
      await signOut(auth);
      throw new Error("Aanmelden voor leerlingen komt in een volgende fase.");
    }
    return profiel;
  } catch (e) {
    throw new Error(vriendelijkeFout(e));
  }
}

export const uitloggen = () => signOut(auth);
