import { initializeApp } from "https://www.gstatic.com/firebasejs/10.12.2/firebase-app.js";
import {
  getAuth, signInWithEmailAndPassword, signOut, onAuthStateChanged,
  setPersistence, browserLocalPersistence, browserSessionPersistence, inMemoryPersistence,
  createUserWithEmailAndPassword, updatePassword, deleteUser, sendPasswordResetEmail
} from "https://www.gstatic.com/firebasejs/10.12.2/firebase-auth.js";
import {
  getFirestore, doc, getDoc, getDocs, collection, query, where,
  setDoc, updateDoc, deleteDoc, writeBatch, runTransaction,
  serverTimestamp, increment, deleteField, Timestamp
} from "https://www.gstatic.com/firebasejs/10.12.2/firebase-firestore.js";
import { firebaseConfig } from "./firebase-config.js";

// Optioneel: een eigen (gratis) Google Books-sleutel verhoogt de ISBN-zoekcapaciteit. Zie docs/installatie.md.
export const googleBooksKey = firebaseConfig.googleBooksKey || "";
const { googleBooksKey: _g, ...firebaseOpties } = firebaseConfig;
const app = initializeApp(firebaseOpties);
export const auth = getAuth(app);
export const db = getFirestore(app);

// Tweede, onzichtbare "app": zo kan personeel leerlingaccounts aanmaken zonder zelf af te melden.
let sec = null;
export async function secundaireAuth() {
  if (!sec) {
    sec = getAuth(initializeApp(firebaseOpties, "secundair"));
    await setPersistence(sec, inMemoryPersistence);
  }
  return sec;
}

export {
  signInWithEmailAndPassword, signOut, onAuthStateChanged,
  setPersistence, browserLocalPersistence, browserSessionPersistence,
  createUserWithEmailAndPassword, updatePassword, deleteUser, sendPasswordResetEmail,
  doc, getDoc, getDocs, collection, query, where,
  setDoc, updateDoc, deleteDoc, writeBatch, runTransaction,
  serverTimestamp, increment, deleteField, Timestamp
};
