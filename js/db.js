import { db } from './firebase-config.js';
import {
  collection, doc, getDoc, getDocs, addDoc, updateDoc, deleteDoc,
  serverTimestamp, writeBatch, query, where, increment
} from "https://www.gstatic.com/firebasejs/10.12.2/firebase-firestore.js";

// --- SCHOOL & INSTELLINGEN ---
export async function getSchoolInfo(schoolId) {
  const snap = await getDoc(doc(db, 'schools', schoolId));
  return snap.exists() ? { id: snap.id, ...snap.data() } : null;
}

export async function saveCustomFields(schoolId, fieldsArray) {
  await updateDoc(doc(db, 'schools', schoolId), { aangepasteVelden: fieldsArray });
}

export async function saveLoanSettings(schoolId, uitleentermijnDagen, maxBoekenPerLeerling) {
  await updateDoc(doc(db, 'schools', schoolId), {
    uitleentermijnDagen: Number(uitleentermijnDagen),
    maxBoekenPerLeerling: Number(maxBoekenPerLeerling)
  });
}

// --- BOEKEN ---
export async function fetchBooks(schoolId) {
  const snap = await getDocs(collection(db, 'schools', schoolId, 'boeken'));
  return snap.docs.map(d => ({ id: d.id, ...d.data() }));
}

export async function saveBook(schoolId, bookId, data) {
  const colRef = collection(db, 'schools', schoolId, 'boeken');
  if (bookId) {
    await updateDoc(doc(colRef, bookId), { ...data, bijgewerktOp: serverTimestamp() });
    return bookId;
  }
  const ref = await addDoc(colRef, {
    ...data, uitgeleendAantal: 0, keerGelezen: 0,
    aangemaaktOp: serverTimestamp(), bijgewerktOp: serverTimestamp()
  });
  return ref.id;
}

export async function removeBook(schoolId, bookId) {
  await deleteDoc(doc(db, 'schools', schoolId, 'boeken', bookId));
}

export async function bulkImportBooks(schoolId, booksArray) {
  const colRef = collection(db, 'schools', schoolId, 'boeken');
  for (let i = 0; i < booksArray.length; i += 400) {
    const batch = writeBatch(db);
    booksArray.slice(i, i + 400).forEach(b => {
      batch.set(doc(colRef), {
        ...b, uitgeleendAantal: 0, keerGelezen: 0,
        aangemaaktOp: serverTimestamp(), bijgewerktOp: serverTimestamp()
      });
    });
    await batch.commit();
  }
}

// --- LEERLINGEN ---
export async function fetchStudents(schoolId) {
  const snap = await getDocs(collection(db, 'schools', schoolId, 'leerlingen'));
  return snap.docs.map(d => ({ id: d.id, ...d.data() }));
}

export function generateQrCode(klas, leerlingId) {
  const rand = Math.random().toString(36).substring(2, 7).toUpperCase();
  return `SB-${(klas || 'X').replace(/\s+/g, '')}-${leerlingId || rand}-${rand}`;
}

export async function saveStudent(schoolId, docId, data) {
  const colRef = collection(db, 'schools', schoolId, 'leerlingen');
  if (docId) {
    await updateDoc(doc(colRef, docId), data);
    return docId;
  }
  const ref = await addDoc(colRef, {
    ...data,
    qrCode: data.qrCode || generateQrCode(data.klas, data.leerlingId),
    actief: true,
    aangemaaktOp: serverTimestamp()
  });
  return ref.id;
}

export async function removeStudent(schoolId, docId) {
  await deleteDoc(doc(db, 'schools', schoolId, 'leerlingen', docId));
}

export async function bulkImportStudents(schoolId, studentsArray) {
  const colRef = collection(db, 'schools', schoolId, 'leerlingen');
  for (let i = 0; i < studentsArray.length; i += 400) {
    const batch = writeBatch(db);
    studentsArray.slice(i, i + 400).forEach(s => {
      batch.set(doc(colRef), {
        ...s,
        qrCode: s.qrCode || generateQrCode(s.klas, s.leerlingId),
        actief: true,
        aangemaaktOp: serverTimestamp()
      });
    });
    await batch.commit();
  }
}

// --- UITLENINGEN & RESERVATIES ---
export async function fetchLoans(schoolId) {
  const snap = await getDocs(collection(db, 'schools', schoolId, 'uitleningen'));
  return snap.docs.map(d => ({ id: d.id, ...d.data() }));
}

export async function fetchLoansByStudent(schoolId, leerlingDocId) {
  const q = query(collection(db, 'schools', schoolId, 'uitleningen'), where('leerlingDocId', '==', leerlingDocId));
  const snap = await getDocs(q);
  return snap.docs.map(d => ({ id: d.id, ...d.data() }));
}

export async function createLoan(schoolId, book, student, termijnDagen = 14) {
  const verval = new Date();
  verval.setDate(verval.getDate() + Number(termijnDagen));

  await addDoc(collection(db, 'schools', schoolId, 'uitleningen'), {
    boekId: book.id,
    boekTitel: book.titel,
    boekCoverUrl: book.coverUrl || '',
    leerlingDocId: student.id || student.leerlingDocId,
    leerlingNaam: student.naam,
    leerlingKlas: student.klas,
    type: 'uitlening',
    status: 'actief',
    startDatum: serverTimestamp(),
    vervalDatum: verval,
    teruggebrachtOp: null
  });

  await updateDoc(doc(db, 'schools', schoolId, 'boeken', book.id), {
    uitgeleendAantal: increment(1),
    keerGelezen: increment(1)
  });
}

export async function returnLoan(schoolId, loan) {
  await updateDoc(doc(db, 'schools', schoolId, 'uitleningen', loan.id), {
    status: 'teruggebracht',
    teruggebrachtOp: serverTimestamp()
  });
  await updateDoc(doc(db, 'schools', schoolId, 'boeken', loan.boekId), {
    uitgeleendAantal: increment(-1)
  });
}

export async function createReservation(schoolId, book, student) {
  const q = query(
    collection(db, 'schools', schoolId, 'uitleningen'),
    where('boekId', '==', book.id),
    where('type', '==', 'reservatie'),
    where('status', '==', 'actief')
  );
  const existing = await getDocs(q);
  const wachtrijPositie = existing.size + 1;

  await addDoc(collection(db, 'schools', schoolId, 'uitleningen'), {
    boekId: book.id,
    boekTitel: book.titel,
    boekCoverUrl: book.coverUrl || '',
    leerlingDocId: student.id || student.leerlingDocId,
    leerlingNaam: student.naam,
    leerlingKlas: student.klas,
    type: 'reservatie',
    status: 'actief',
    wachtrijPositie,
    startDatum: serverTimestamp(),
    vervalDatum: null,
    teruggebrachtOp: null
  });
  return wachtrijPositie;
}

export async function cancelReservation(schoolId, loanId) {
  await updateDoc(doc(db, 'schools', schoolId, 'uitleningen', loanId), {
    status: 'geannuleerd'
  });
}
