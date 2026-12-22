// Klein, veilig markdown-naar-DOM (koppen, lijsten, vet, links). Geen innerHTML.
import { h } from "./util.js";

function inline(tekst) {
  const uit = [];
  const re = /(\*\*[^*]+\*\*|\[[^\]]+\]\([^)\s]+\)|`[^`]+`)/g;
  let laatste = 0, m;
  while ((m = re.exec(tekst))) {
    if (m.index > laatste) uit.push(tekst.slice(laatste, m.index));
    const t = m[0];
    if (t.startsWith("**")) uit.push(h("strong", {}, t.slice(2, -2)));
    else if (t.startsWith("`")) uit.push(h("code", {}, t.slice(1, -1)));
    else {
      const [, label, url] = t.match(/\[([^\]]+)\]\(([^)\s]+)\)/);
      if (/^(https:\/\/|#\/|docs\/)/.test(url)) uit.push(h("a", { href: url, target: url.startsWith("https") ? "_blank" : null, rel: url.startsWith("https") ? "noopener noreferrer" : null }, label));
      else uit.push(label);
    }
    laatste = m.index + t.length;
  }
  if (laatste < tekst.length) uit.push(tekst.slice(laatste));
  return uit;
}

export function markdownNaarDom(bron) {
  const wortel = h("div", { klas: "handleiding" });
  let lijst = null, alinea = [];
  const sluitAlinea = () => { if (alinea.length) { wortel.append(h("p", {}, inline(alinea.join(" ")))); alinea = []; } };
  const sluitLijst = () => { lijst = null; };
  for (const ruw of String(bron).split(/\r?\n/)) {
    const regel = ruw.trimEnd();
    let m;
    if (!regel.trim()) { sluitAlinea(); sluitLijst(); continue; }
    if ((m = regel.match(/^(#{1,3})\s+(.*)$/))) { sluitAlinea(); sluitLijst(); wortel.append(h(`h${m[1].length}`, {}, inline(m[2]))); continue; }
    if ((m = regel.match(/^\s*(?:[-*]|(\d+)\.)\s+(.*)$/))) {
      sluitAlinea();
      const soort = m[1] ? "ol" : "ul";
      if (!lijst || lijst.tagName.toLowerCase() !== soort) { lijst = h(soort, {}); wortel.append(lijst); }
      lijst.append(h("li", {}, inline(m[2])));
      continue;
    }
    sluitLijst();
    alinea.push(regel.trim());
  }
  sluitAlinea();
  return wortel;
}
