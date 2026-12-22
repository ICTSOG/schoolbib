import { auth, sendPasswordResetEmail } from "./firebase.js";
import { loginPersoneel, loginLeerling } from "./auth.js";
import { startScanner, stopScanner } from "./scanner.js";
import { bijInstalleerbaar, isIOS } from "./pwa.js";

const $ = (id) => document.getElementById(id);
const naarApp = () => location.replace("app.html");
const fout = (t) => { $("melding").textContent = t; $("melding").classList.remove("verborgen"); };
const wisFout = () => $("melding").classList.add("verborgen");
function toon(scherm) {
  for (const s of ["keuze", "scan", "personeel"]) $(s).classList.toggle("verborgen", s !== scherm);
  if (scherm !== "scan") stopScanner();
}

await auth.authStateReady();
if (auth.currentUser) naarApp();

const eerder = sessionStorage.getItem("bibFout");
if (eerder) { fout(eerder); sessionStorage.removeItem("bibFout"); }

async function scan() {
  try {
    await startScanner($("video"), async (code) => {
      try { await loginLeerling(code); naarApp(); }
      catch (e) { fout(e.message); setTimeout(() => { wisFout(); scan(); }, 2500); }
    });
  } catch {
    fout("De camera start niet. Geef toestemming voor de camera in je browser.");
    toon("keuze");
  }
}

$("knopLeerling").onclick = () => { wisFout(); toon("scan"); scan(); };
$("scanTerug").onclick = () => { wisFout(); toon("keuze"); };
$("knopPersoneel").onclick = () => { wisFout(); toon("personeel"); };
$("personeelTerug").onclick = () => { wisFout(); toon("keuze"); };

$("loginForm").addEventListener("submit", async (e) => {
  e.preventDefault();
  wisFout();
  $("knopInloggen").disabled = true;
  try { const p = await loginPersoneel($("email").value, $("ww").value); location.replace(p.rol === "superbeheerder" ? "super.html" : "app.html"); }
  catch (err) { fout(err.message); $("knopInloggen").disabled = false; }
});

$("vergeten").addEventListener("click", async () => {
  wisFout();
  const e = $("email").value.trim();
  if (!e) { fout("Vul eerst je e-mailadres in."); return; }
  try { await sendPasswordResetEmail(auth, e); } catch { /* we tonen altijd hetzelfde bericht */ }
  fout("Als dit e-mailadres bekend is, kreeg je een mail om je wachtwoord te wijzigen.");
});

bijInstalleerbaar((e) => { $("installeer").classList.remove("verborgen"); $("installeer").onclick = () => e.prompt(); });
if (isIOS()) $("iosHint").classList.remove("verborgen");
