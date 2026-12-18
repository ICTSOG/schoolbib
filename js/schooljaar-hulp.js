// Zuivere hulpfuncties voor de schooljaarwissel (getest zonder browser).
export function voorstelKlas(naam) {
  const n = String(naam || "").trim();
  const m = n.match(/^(\d+)(.*)$/);
  if (!m) return { actie: "klas", naam: n };               // bv. "Kleuters": blijft, de leerkracht past aan
  const jaar = Number(m[1]);
  if (jaar >= 6) return { actie: "archief", naam: "" };    // laatste leerjaar: verlaat de school
  return { actie: "klas", naam: `${jaar + 1}${m[2]}` };
}
export function volgendSchooljaar(label, nu = new Date()) {
  const m = String(label || "").match(/^(\d{4})\s*[-/]\s*(\d{4})$/);
  if (m) return `${Number(m[1]) + 1}-${Number(m[2]) + 1}`;
  const y = nu.getFullYear();
  return nu.getMonth() >= 8 ? `${y + 1}-${y + 2}` : `${y}-${y + 1}`;
}
