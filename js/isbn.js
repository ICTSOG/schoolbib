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

// ---------- ISBN-varianten ----------
export function naarIsbn10(isbn13) {
  if (!/^978\d{10}$/.test(isbn13)) return null; // enkel 978-nummers hebben een ISBN-10
  const k = isbn13.slice(3, 12);
  let som = 0;
  for (let i = 0; i < 9; i++) som += Number(k[i]) * (10 - i);
  const c = (11 - (som % 11)) % 11;
  return k + (c === 10 ? "X" : String(c));
}
export function isbnVarianten(isbn) {
  const s = schoonIsbn(isbn);
  const i13 = s.length === 10 ? naarIsbn13(s) : s;
  return [...new Set([i13, naarIsbn10(i13)].filter(Boolean))];
}

// ---------- bronnen (allemaal gratis, zonder aanmelding, rechtstreeks vanuit de browser toegestaan) ----------
class BronFout extends Error {}

async function haal(url, ms = 8000) {
  const ac = new AbortController();
  const t = setTimeout(() => ac.abort(), ms);
  try {
    const r = await fetch(url, { signal: ac.signal });
    if (r.status === 404) return null;
    if (!r.ok) throw new BronFout(`status ${r.status}`);
    return await r.json();
  } catch (e) {
    throw e instanceof BronFout ? e : new BronFout(e.name === "AbortError" ? "te traag" : "geen verbinding");
  } finally { clearTimeout(t); }
}

const schoonHtml = (t) => String(t || "").replace(/<[^>]+>/g, " ").replace(/\s+/g, " ").trim();
const https = (u) => String(u || "").replace(/^http:/, "https:").replace("&edge=curl", "");

async function googleBooks(varianten, sleutel) {
  const key = sleutel ? `&key=${encodeURIComponent(sleutel)}` : "";
  const zoek = async (q) => (await haal(`https://www.googleapis.com/books/v1/volumes?q=${q}&maxResults=5&printType=books${key}`))?.items || [];
  let items = [];
  for (const v of varianten) { items = await zoek(`isbn:${v}`); if (items.length) break; }
  if (!items.length) { // vrije zoekopdracht; enkel resultaten die dit ISBN echt vermelden
    items = (await zoek(varianten[0])).filter(it => (it.volumeInfo?.industryIdentifiers || []).some(x => varianten.includes(x.identifier)));
  }
  const gekozen = items.find(it => (it.volumeInfo?.industryIdentifiers || []).some(x => varianten.includes(x.identifier))) || items[0];
  const v = gekozen?.volumeInfo;
  if (!v) return null;
  return {
    titel: [v.title, v.subtitle].filter(Boolean).join(": "), auteur: (v.authors || []).join(", "), uitgever: v.publisher || "",
    samenvatting: schoonHtml(v.description), coverUrl: https(v.imageLinks?.thumbnail || v.imageLinks?.smallThumbnail),
    paginas: v.pageCount || "", publicatieDatum: v.publishedDate || ""
  };
}

const olTekst = (d) => typeof d === "string" ? d : d?.value || "";

async function openLibrary(varianten) {
  const sleutels = varianten.map(v => `ISBN:${v}`).join(",");
  const data = (await haal(`https://openlibrary.org/api/books?bibkeys=${sleutels}&format=json&jscmd=data`)) || {};
  const d = varianten.map(v => data[`ISBN:${v}`]).find(Boolean);
  let res = d ? {
    titel: [d.title, d.subtitle].filter(Boolean).join(": "), auteur: (d.authors || []).map(a => a.name).join(", "),
    uitgever: (d.publishers || []).map(p => p.name).join(", "), samenvatting: "",
    coverUrl: d.cover?.medium || d.cover?.large || "",
    paginas: d.number_of_pages || "", publicatieDatum: d.publish_date || ""
  } : null;
  if (!res) { // tweede ingang van Open Library: de zoekindex
    for (const v of varianten) {
      const doc = (await haal(`https://openlibrary.org/search.json?isbn=${v}&fields=title,subtitle,author_name,publisher,cover_i,number_of_pages_median,first_publish_year&limit=1`))?.docs?.[0];
      if (doc) {
        res = { titel: [doc.title, doc.subtitle].filter(Boolean).join(": "), auteur: (doc.author_name || []).join(", "), uitgever: (doc.publisher || [])[0] || "",
          samenvatting: "", coverUrl: doc.cover_i ? `https://covers.openlibrary.org/b/id/${doc.cover_i}-M.jpg` : "",
          paginas: doc.number_of_pages_median || "", publicatieDatum: doc.first_publish_year ? String(doc.first_publish_year) : "" };
        break;
      }
    }
  }
  if (!res) return null;
  // beschrijving staat bij de uitgave of het werk
  try {
    for (const v of varianten) {
      const ed = await haal(`https://openlibrary.org/isbn/${v}.json`);
      if (!ed) continue;
      let tekst = olTekst(ed.description);
      const werk = ed.works?.[0]?.key;
      if (!tekst && werk) tekst = olTekst((await haal(`https://openlibrary.org${werk}.json`))?.description);
      res.samenvatting = res.samenvatting || schoonHtml(tekst).split("\n")[0];
      if (!res.uitgever && ed.publishers?.length) res.uitgever = ed.publishers[0];
      break;
    }
  } catch { /* beschrijving is een extraatje */ }
  return res;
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

export const BRONNEN = [
  { naam: "Google Books", zoek: (v, o) => googleBooks(v, o.googleSleutel) },
  { naam: "Open Library", zoek: (v) => openLibrary(v) }
];
const VELDEN = ["titel", "auteur", "uitgever", "samenvatting", "coverUrl", "paginas", "publicatieDatum"];

// Alle bronnen tegelijk; lege velden van de ene bron worden aangevuld door de andere.
// Resultaat: { titel, auteur, uitgever, samenvatting, coverUrl, bronnen: [...gevonden], mislukt: [...], geprobeerd: [...], leeg: boolean }
export async function zoekIsbn(isbn, opties = {}) {
  const varianten = isbnVarianten(isbn);
  const bronnen = opties.bronnen || BRONNEN;
  const uitslag = await Promise.allSettled(bronnen.map(b => b.zoek(varianten, opties)));
  const res = Object.fromEntries(VELDEN.map(k => [k, ""]));
  const gevonden = [], mislukt = [];
  uitslag.forEach((u, i) => {
    if (u.status === "rejected") { mislukt.push(`${bronnen[i].naam} (${u.reason?.message || "fout"})`); return; }
    if (!u.value) return;
    const nuttig = VELDEN.some(k => u.value[k]);
    if (nuttig) gevonden.push(bronnen[i].naam);
    for (const k of VELDEN) if (!res[k] && u.value[k]) res[k] = u.value[k];
  });
  if (!res.coverUrl && gevonden.length && !opties.zonderCoverTest && typeof Image !== "undefined") {
    for (const v of varianten) {
      const url = `https://covers.openlibrary.org/b/isbn/${v}-M.jpg?default=false`;
      if (await afbeeldingBestaat(url)) { res.coverUrl = url; break; }
    }
  }
  return { ...res, bronnen: gevonden, mislukt, geprobeerd: bronnen.map(b => b.naam), leeg: !VELDEN.some(k => res[k]) };
}

// Links om zelf verder te zoeken als de automatische bronnen niets vinden (opent een nieuw tabblad).
export function zoekLinks(isbn) {
  const i13 = isbnVarianten(isbn)[0];
  const g = (site) => `https://www.google.com/search?q=${i13}+site:${site}`;
  return [
    ["Google Books", `https://books.google.com/books?vid=ISBN${i13}`],
    ["Open Library", `https://openlibrary.org/isbn/${i13}`],
    ["ISBNsearch", `https://isbnsearch.org/isbn/${i13}`],
    ["bol.com", `https://www.bol.com/be/nl/s/?searchtext=${i13}`],
    ["bibliotheek.be", g("bibliotheek.be")],
    ["De Slegte", g("deslegte.com")],
    ["Standaard Boekhandel", g("standaardboekhandel.be")]
  ];
}
