// Zuivere hulpfuncties voor het inlezen van bestanden (getest zonder browser).
function maak(j, m, d) {
  const dt = new Date(Date.UTC(j, m - 1, d, 12));
  return dt.getUTCFullYear() === j && dt.getUTCMonth() === m - 1 && dt.getUTCDate() === d ? dt : null;
}
// Ondersteunt 2024-05-17, 17/05/2024, 17-5-24, 17.05.2024 (dag eerst, zoals in België) en een los jaartal.
export function parseDatum(tekst) {
  const s = String(tekst ?? "").trim();
  let m;
  if (!s) return null;
  if ((m = s.match(/^(\d{4})-(\d{1,2})-(\d{1,2})(?:\D|$)/))) return maak(+m[1], +m[2], +m[3]);
  if ((m = s.match(/^(\d{1,2})[/.-](\d{1,2})[/.-](\d{2}|\d{4})(?:\D|$)/))) {
    let j = +m[3]; if (j < 100) j += j > 50 ? 1900 : 2000;
    return maak(j, +m[2], +m[1]);
  }
  if (/^\d{4}$/.test(s)) return maak(+s, 1, 1);
  return null;
}

// CSV lezen: komma, puntkomma of tab; aanhalingstekens; BOM.
export function parseCsv(tekst) {
  const t = String(tekst).replace(/^\uFEFF/, "");
  const kop = t.split(/\r?\n/, 1)[0] || "";
  const tel = (c) => kop.split(c).length - 1;
  const sep = [";", ",", "\t"].sort((a, b) => tel(b) - tel(a))[0];
  const rijen = [];
  let rij = [], veld = "", citaat = false;
  for (let i = 0; i < t.length; i++) {
    const c = t[i];
    if (citaat) {
      if (c === '"') { if (t[i + 1] === '"') { veld += '"'; i++; } else citaat = false; } else veld += c;
    } else if (c === '"') citaat = true;
    else if (c === sep) { rij.push(veld); veld = ""; }
    else if (c === "\n") { rij.push(veld); rijen.push(rij); rij = []; veld = ""; }
    else if (c !== "\r") veld += c;
  }
  if (veld !== "" || rij.length) { rij.push(veld); rijen.push(rij); }
  return rijen.filter(r => r.some(c => c.trim() !== ""));
}
