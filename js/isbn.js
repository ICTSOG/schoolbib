// ISBN-hulp en opzoeken via openbare API's (gratis, zonder sleutel) + optionele Cloudflare Worker proxy.
// Vul hieronder de URL van je eigen Cloudflare Worker in (zie cloudflare-worker.js).
const PROXY_URL = "https://schoolbib-isbn-proxy.dominique-fortain.workers.dev/"; // bv. "https://schoolbib-isbn-proxy.<jouw-naam>.workers.dev"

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

// Externe zoekbronnen voor snelle handmatige controle of aanvulling (openen in nieuw tabblad).
export function externeBronnen(isbn, titel = "") {
  const q = encodeURIComponent(isbn || titel || "");
  if (!q) return [];
  const i = encodeURIComponent(schoonIsbn(isbn));
  return [
    { naam: "Standaard Boekhandel", url: `https://www.standaardboekhandel.be/s/?q=${q}` },
    { naam: "Amazon.com.be", url: `https://www.amazon.com.be/s?k=${q}` },
    { naam: "ISBNsearch.org", url: i ? `https://isbnsearch.org/isbn/${i}` : `https://isbnsearch.org/search?s=${q}` },
    { naam: "De Slegte", url: `https://www.deslegte.com/boeken/?q=${q}` },
    { naam: "Bol.com", url: `https://www.bol.com/be/nl/s/?searchtext=${q}` },
    { naam: "Bibliotheek.be", url: `https://www.bibliotheek.be/catalogus?q=${q}` },
    { naam: "Van In", url: `https://www.vanin.be/search?query=${q}` },
    { naam: "Die Keure", url: `https://www.diekeure.be/nl-be/onderwijs/zoeken?q=${q}` },
    { naam: "Plantyn", url: `https://www.plantyn.com/web/nl/zoeken?q=${q}` },
    { naam: "Pelckmans", url: `https://www.pelckmans.be/search?q=${q}` },
    { naam: "Zwijsen", url: `https://www.zwijsen.be/?s=${q}` }
  ];
}

async function viaProxy(isbn) {
  if (!PROXY_URL) return null;
  const r = await fetch(`${PROXY_URL.replace(/\/$/, "")}?isbn=${encodeURIComponent(isbn)}`);
  if (!r.ok) return null;
  const d = await r.json();
  if (!d?.gevonden) return null;
  return {
    titel: d.titel || "",
    auteur: d.auteur || "",
    uitgever: d.uitgever || "",
    samenvatting: d.samenvatting || "",
    coverUrl: d.coverUrl || "",
    genres: []
  };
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
    coverUrl: cover,
    genres: (v.categories || []).slice(0, 3)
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
    coverUrl: d.cover?.large || d.cover?.medium || "",
    genres: (d.subjects || []).slice(0, 3).map(s => s.name)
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

// Alle bronnen tegelijk; lege velden van de ene worden aangevuld door de andere.
export async function zoekIsbn(isbn) {
  const [p, g, o] = await Promise.allSettled([viaProxy(isbn), googleBooks(isbn), openLibrary(isbn)]);
  const proxy = p.status === "fulfilled" ? p.value : null;
  const a = g.status === "fulfilled" ? g.value : null;
  const b = o.status === "fulfilled" ? o.value : null;
  if (!proxy && !a && !b) return null;
  const res = {};
  for (const k of ["titel", "auteur", "uitgever", "samenvatting", "coverUrl"]) {
    res[k] = proxy?.[k] || a?.[k] || b?.[k] || "";
  }
  res.genres = [...new Set([...(a?.genres || []), ...(b?.genres || [])])];
  if (!res.coverUrl) {
    const url = `https://covers.openlibrary.org/b/isbn/${isbn}-L.jpg?default=false`;
    if (await afbeeldingBestaat(url)) res.coverUrl = url;
  }
  if (!res.coverUrl) {
    const url = `https://covers.openlibrary.org/b/isbn/${isbn}-M.jpg?default=false`;
    if (await afbeeldingBestaat(url)) res.coverUrl = url;
  }
  return res;
}
