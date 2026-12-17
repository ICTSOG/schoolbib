import { auth, db } from './firebase-config.js';
import {
  signInWithEmailAndPassword,
  signInAnonymously,
  onAuthStateChanged,
  signOut
} from "https://www.gstatic.com/firebasejs/10.12.2/firebase-auth.js";
import { doc, getDoc, collection, query, where, getDocs } from "https://www.gstatic.com/firebasejs/10.12.2/firebase-firestore.js";

const tabLeerling = document.getElementById('tabLeerling');
const tabPersoneel = document.getElementById('tabPersoneel');
const panelLeerling = document.getElementById('panelLeerling');
const loginForm = document.getElementById('loginForm');
const loginError = document.getElementById('loginError');
const qrError = document.getElementById('qrError');
let qrScanner = null;

if (tabLeerling && tabPersoneel) {
  tabLeerling.onclick = () => {
    tabLeerling.className = 'btn btn-primary';
    tabPersoneel.className = 'btn btn-outline';
    panelLeerling.hidden = false;
    loginForm.hidden = true;
  };
  tabPersoneel.onclick = () => {
    tabPersoneel.className = 'btn btn-primary';
    tabLeerling.className = 'btn btn-outline';
    panelLeerling.hidden = true;
    loginForm.hidden = false;
    stopQr();
  };
}

async function stopQr() {
  if (qrScanner) {
    try { await qrScanner.stop(); } catch (e) {}
    qrScanner = null;
  }
  const el = document.getElementById('qrLoginReader');
  if (el) el.hidden = true;
}

async function loginStudentWithCode(schoolId, qrCode) {
  if (!qrError) return;
  qrError.hidden = true;
  try {
    // Ondersteun QR-inhoud in formaat "schoolId|qrCode" of losse code
    let targetSchool = schoolId;
    let targetCode = qrCode.trim();
    if (targetCode.includes('|')) {
      [targetSchool, targetCode] = targetCode.split('|');
    }
    if (!auth.currentUser) {
      await signInAnonymously(auth);
    }
    const q = query(
      collection(db, 'schools', targetSchool, 'leerlingen'),
      where('qrCode', '==', targetCode),
      where('actief', '==', true)
    );
    const snap = await getDocs(q);
    if (snap.empty) {
      throw new Error('Pasje niet herkend. Vraag hulp aan je leerkracht.');
    }
    const docSnap = snap.docs[0];
    sessionStorage.setItem('studentSession', JSON.stringify({
      schoolId: targetSchool,
      leerlingDocId: docSnap.id,
      ...docSnap.data()
    }));
    window.location.href = 'leerling.html';
  } catch (err) {
    qrError.textContent = err.message;
    qrError.hidden = false;
  }
}

const btnStartQr = document.getElementById('btnStartQrLogin');
if (btnStartQr) {
  btnStartQr.onclick = async () => {
    if (qrScanner) { await stopQr(); return; }
    const el = document.getElementById('qrLoginReader');
    el.hidden = false;
    qrScanner = new Html5Qrcode('qrLoginReader');
    await qrScanner.start(
      { facingMode: 'environment' },
      { fps: 10, qrbox: { width: 220, height: 220 } },
      async (decoded) => {
        await stopQr();
        const fallbackSchool = document.getElementById('manualSchoolId').value.trim() || 'school-gent-1';
