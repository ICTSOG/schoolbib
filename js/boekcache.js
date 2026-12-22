// Bewaart de boekenlijst op het toestel (IndexedDB), zodat niet elke keer alle boeken opnieuw gelezen worden.
const DB = "bibliotheek-cache", STORE = "kv";

function open() {
  return new Promise((ok, mis) => {
    const r = indexedDB.open(DB, 1);
    r.onupgradeneeded = () => r.result.createObjectStore(STORE);
    r.onsuccess = () => ok(r.result);
    r.onerror = () => mis(r.error);
  });
}
async function bewerking(modus, f) {
  const db = await open();
  return new Promise((ok, mis) => {
    const t = db.transaction(STORE, modus), q = f(t.objectStore(STORE));
    t.oncomplete = () => { db.close(); ok(q?.result ?? null); };
    t.onerror = () => { db.close(); mis(t.error); };
  });
}
export const leesCache = (sleutel) => bewerking("readonly", s => s.get(sleutel)).catch(() => null);
export const bewaarCache = (sleutel, waarde) => bewerking("readwrite", s => s.put(waarde, sleutel));
export const wisCache = (sleutel) => bewerking("readwrite", s => s.delete(sleutel)).catch(() => null);
