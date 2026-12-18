// PDF met kaartjes of etiketten (QR-code + tekst). Zuivere functie: jsPDF en qrcode worden doorgegeven.
export const FORMATEN = {
  sticker: { naam: "Sticker 70 × 37 mm (3 × 8 per blad)", b: 70, h: 37, rand: false, marge: 0 },
  kaart: { naam: "Kaartje 85 × 54 mm (2 × 5 per blad)", b: 85, h: 54, rand: true, marge: 0 },
  groot: { naam: "Groot kaartje 100 × 68 mm (2 × 4 per blad)", b: 100, h: 68, rand: true, marge: 0 },
  eigen: { naam: "Eigen formaat…", b: 80, h: 50, rand: true, marge: 8 }
};

export function rooster(b, h, marge) {
  const kol = Math.floor((210 - 2 * marge + 0.001) / b), rij = Math.floor((297 - 2 * marge + 0.001) / h);
  if (kol < 1 || rij < 1) throw new Error("Dit formaat past niet op een A4-blad.");
  return { kol, rij, x0: (210 - kol * b) / 2, y0: (297 - rij * h) / 2 };
}

function pasTekst(doc, tekst, breedte, maxHoogte, start) {
  for (let fs = Math.floor(start); fs >= 7; fs--) {
    doc.setFontSize(fs);
    const lines = doc.splitTextToSize(String(tekst), breedte);
    if (lines.length <= 2 && lines.length * fs * 0.3528 * 1.2 <= maxHoogte) return { lines, fs };
  }
  doc.setFontSize(7);
  return { lines: doc.splitTextToSize(String(tekst), breedte).slice(0, 2), fs: 7 };
}

function tekenKaart(doc, qrcode, it, x, y, b, h, rand) {
  const pad = Math.min(3, h * 0.08);
  const qs = Math.min(h - 2 * pad, b * 0.45);
  const qr = qrcode(0, "M");
  qr.addData(it.qr);
  qr.make();
  const n = qr.getModuleCount(), cel = qs / (n + 2);
  doc.setFillColor(0, 0, 0); doc.setDrawColor(0, 0, 0); doc.setLineWidth(0.02);
  for (let r = 0; r < n; r++) {
    for (let c = 0; c < n; c++) {
      if (!qr.isDark(r, c)) continue;
      let e = c; // donkere blokjes op één rij samenvoegen: kleiner bestand
      while (e + 1 < n && qr.isDark(r, e + 1)) e++;
      doc.rect(x + pad + cel * (c + 1), y + pad + cel * (r + 1), cel * (e - c + 1), cel, "FD");
      c = e;
    }
  }

  const tx = x + pad + qs + pad * 1.5, tw = b - (tx - x) - pad;
  doc.setTextColor(30, 30, 40);
  doc.setFont("helvetica", "bold");
  const t = pasTekst(doc, it.titel, tw, h * 0.5, Math.min(16, h * 0.4));
  doc.text(t.lines, tx, y + pad, { baseline: "top" });
  const ty = y + pad + t.lines.length * t.fs * 0.3528 * 1.2 + 1.5;
  doc.setFont("helvetica", "normal");
  doc.setFontSize(Math.min(12, h * 0.28));
  doc.text(String(it.regel2 || ""), tx, ty, { baseline: "top", maxWidth: tw });
  doc.setFontSize(7); doc.setTextColor(110, 110, 120);
  doc.text(doc.splitTextToSize(String(it.regel3 || ""), tw)[0] || "", tx, y + h - pad, { baseline: "bottom" });
  if (rand) { doc.setDrawColor(190, 190, 190); doc.setLineWidth(0.2); doc.rect(x, y, b, h); }
}

// items: [{ qr, titel, regel2, regel3 }]
export function maakPdf({ items, formaat, jsPDF, qrcode }) {
  const { b, h, rand, marge } = formaat;
  const g = rooster(b, h, marge || 0);
  const perBlad = g.kol * g.rij;
  const doc = new jsPDF({ unit: "mm", format: "a4" });
  items.forEach((it, n) => {
    if (n > 0 && n % perBlad === 0) doc.addPage();
    const p = n % perBlad;
    tekenKaart(doc, qrcode, it, g.x0 + (p % g.kol) * b, g.y0 + Math.floor(p / g.kol) * h, b, h, rand);
  });
  return doc;
}
