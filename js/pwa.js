// App-onderdelen voor alle pagina's: service worker (installeerbaar + offline), offline-melding,
// installatieknop en vriendelijke foutmeldingen bij onverwachte problemen.
import { h, melding, foutTekst } from "./util.js";

let installPrompt = null;
const luisteraars = [];
export function bijInstalleerbaar(f) { luisteraars.push(f); if (installPrompt) f(installPrompt); }
export const isIOS = () => /iphone|ipad|ipod/i.test(navigator.userAgent) && !window.matchMedia("(display-mode: standalone)").matches;

window.addEventListener("beforeinstallprompt", (e) => { e.preventDefault(); installPrompt = e; luisteraars.forEach(f => f(e)); });

if ("serviceWorker" in navigator) window.addEventListener("load", () => navigator.serviceWorker.register("sw.js").catch(() => {}));

// offline-melding
const balk = h("div", { id: "offline", klas: "offline verborgen", role: "status" },
  "📴 Geen internet. Je kan boeken bekijken, maar uitlenen, reserveren en terugbrengen lukt pas als je weer online bent.");
document.addEventListener("DOMContentLoaded", () => document.body.prepend(balk));
if (document.body) document.body.prepend(balk);
const zet = () => balk.classList.toggle("verborgen", navigator.onLine);
window.addEventListener("online", zet); window.addEventListener("offline", zet);
zet();

// onverwachte fouten: nooit een stille mislukking
let laatste = 0;
function onverwacht(reden) {
  const naam = reden?.name || "";
  if (naam === "AbortError" || naam === "NotAllowedError") return; // camera/video: afgehandeld waar het nodig is
  if (Date.now() - laatste < 5000) return;
  laatste = Date.now();
  melding(foutTekst(reden), "fout");
}
window.addEventListener("unhandledrejection", (e) => onverwacht(e.reason));
window.addEventListener("error", (e) => { if (e.error) onverwacht(e.error); });
