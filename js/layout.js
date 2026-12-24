// Layout-instellingen van de school (kleuren, raster, zichtbare velden en filters).
export const LAYOUT = {
  kleur: "#3f7fe8", accent: "#ffb347", kolommen: 0, coverBreedte: 150, sortering: "titel",
  filters: { medium: true, genre: true, thema: true, niveau: true, standplaats: true, beschik: true, beoordeling: true },
  velden: { medium: true, paginas: true, publicatie: true, isbn: true, uitgever: true, niveau: true, genres: true, themas: true, trefwoorden: true, standplaats: true, exemplaren: true, extra: true }
};
const hex = (x, d) => /^#[0-9a-f]{6}$/i.test(x || "") ? x : d;

export function layoutVan(school) {
  const l = school?.layout || {};
  return {
    ...LAYOUT, ...l, kleur: hex(l.kleur, LAYOUT.kleur), accent: hex(l.accent, LAYOUT.accent),
    filters: { ...LAYOUT.filters, ...l.filters }, velden: { ...LAYOUT.velden, ...l.velden }
  };
}

// Leesbare tekstkleur (zwart of wit) op een gekozen achtergrondkleur.
export function tekstOp(kleur) {
  const [r, g, b] = [1, 3, 5].map(i => parseInt(kleur.slice(i, i + 2), 16) / 255)
    .map(c => c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4);
  return 0.2126 * r + 0.7152 * g + 0.0722 * b > 0.4 ? "#1b1b1b" : "#ffffff";
}

export function pasLayoutToe(school, voorbeeld) {
  const l = voorbeeld || layoutVan(school), s = document.documentElement.style;
  s.setProperty("--blauw", l.kleur); s.setProperty("--op-blauw", tekstOp(l.kleur));
  s.setProperty("--oranje", l.accent); s.setProperty("--op-oranje", tekstOp(l.accent));
  s.setProperty("--cover-min", `${l.coverBreedte}px`);
}
