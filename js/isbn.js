// ISBN-hulp en opzoeken via Google Books en Open Library (gratis, zonder sleutel).
export const schoonIsbn = (s) => String(s ?? "").replace(/[^0-9Xx]/g, "").toUpperCase();

export function isbnGeldig(c) {
  if (/^\d{13}$/.test(c)) {
    let som = 0;
    for (let i = 0; i < 12; i++) som += Number(c[i]) * (i % 2 ? 3 : 1);
    return (10 - (som % 10)) % 10 === Number(c[12]);
  }
  if (/^\d{9}[\dX]$/.test(c)) {
    let som = 0;
    for (let i = 0; i < 9; i++) som += Number(c[i]) * (10 - i);
    som += c[9] === "X" ? 10 : Number(c[9]);
    return som % 11 === 0;
  }
  return false;
}

export function naarIsbn13(c) {
  if (c.length === 13) return c;
  const k = "978" + c.slice(0, 9);
  let som = 0;
  for (let i = 0; i < 12; i++) som += Number(k[i]) * (i % 2 ? 3 : 1);
  return k + ((10 - (som % 10)) % 10);
}

async function googleBooks(isbn) {
  const r = await fetch(`https://www.googleapis.com/books/v1/volumes?q=isbn:${isbn}&maxResults=1`);
  if (!r.ok) return null;
  const v = (await r.json()).items?.[0]?.volumeInfo;
  if (!v) return null;
  const cover = (v.imageLinks?.thumbnail || v.imageLinks?.smallThumbnail || "")
    .replace(/^http:/, "https:").replace("&edge=curl", "");
  return {
    titel: [v.title, v.subtitle].filter(Boolean).join(": "),
    auteur: (v.authors || []).join(", "),
    uitgever: v.publisher || "",
    samenvatting: (v.description || "").replace(/<[^>]+>/g, " ").replace(/\s+/g, " ").trim(),
    coverUrl: cover
  };
}

async function openLibrary(isbn) {
  const r = await fetch(`https://openlibrary.org/api/books?bibkeys=ISBN:${isbn}&format=json&jscmd=data`);
  if (!r.ok) return null;
  const d = (await r.json())["ISBN:" + isbn];
  if (!d) return null;
  return {
    titel: [d.title, d.subtitle].filter(Boolean).join(": "),
    auteur: (d.authors || []).map(a => a.name).join(", "),
    uitgever: (d.publishers || []).map(p => p.name).join(", "),
    samenvatting: "",
    coverUrl: d.cover?.medium || d.cover?.large || ""
  };
}

function afbeeldingBestaat(url) {
  return new Promise((ok) => {
    const i = new Image();
    i.referrerPolicy = "no-referrer";
    i.onload = () => ok(i.naturalWidth > 1);
    i.onerror = () => ok(false);
    setTimeout(() => ok(false), 6000);
    i.src = url;
  });
}

// Beide bronnen tegelijk; lege velden van de ene worden aangevuld door de andere.
export async function zoekIsbn(isbn) {
  const [g, o] = await Promise.allSettled([googleBooks(isbn), openLibrary(isbn)]);
  const a = g.status === "fulfilled" ? g.value : null;
  const b = o.status === "fulfilled" ? o.value : null;
  if (!a && !b) return null;
  const res = {};
  for (const k of ["titel", "auteur", "uitgever", "samenvatting", "coverUrl"]) res[k] = a?.[k] || b?.[k] || "";
  if (!res.coverUrl) {
    const url = `https://covers.openlibrary.org/b/isbn/${isbn}-M.jpg?default=false`;
    if (await afbeeldingBestaat(url)) res.coverUrl = url;
  }
  return res;
}
