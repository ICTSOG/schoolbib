// Soorten items in de bibliotheek.
export const MEDIA = ["Boek", "Magazine", "Strip", "DVD", "CD"];
export const ICOON = { Boek: "📖", Magazine: "📰", Strip: "💬", DVD: "📀", CD: "🎵" };
const SYNONIEMEN = {
  boek: "Boek", boeken: "Boek", book: "Boek", roman: "Boek", prentenboek: "Boek", informatiefboek: "Boek",
  magazine: "Magazine", magazines: "Magazine", tijdschrift: "Magazine", tijdschriften: "Magazine",
  strip: "Strip", strips: "Strip", stripverhaal: "Strip", stripboek: "Strip", comic: "Strip",
  dvd: "DVD", film: "DVD", bluray: "DVD", "blu-ray": "DVD",
  cd: "CD", muziek: "CD", luisterboek: "CD", audio: "CD"
};
// null = onbekende tekst; lege tekst = standaard "Boek"
export function normaliseerMedium(tekst) {
  const k = String(tekst ?? "").toLowerCase().trim();
  if (!k) return "Boek";
  return SYNONIEMEN[k.replace(/[^a-z-]/g, "")] || null;
}
export const mediumVan = (b) => MEDIA.includes(b?.medium) ? b.medium : "Boek";
// Enkel boeken en strips hebben een ISBN dat online opgezocht kan worden.
export const heeftIsbn = (m) => m === "Boek" || m === "Strip";
