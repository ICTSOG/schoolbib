import { auth } from "./firebase.js";
import { loginPersoneel } from "./auth.js";

const $ = (id) => document.getElementById(id);
const fout = (t) => { $("melding").textContent = t; $("melding").classList.remove("verborgen"); };

await auth.authStateReady();
if (auth.currentUser) location.replace("app.html");

const eerder = sessionStorage.getItem("bibFout");
if (eerder) { fout(eerder); sessionStorage.removeItem("bibFout"); }

$("loginForm").addEventListener("submit", async (e) => {
  e.preventDefault();
  $("melding").classList.add("verborgen");
  $("knopInloggen").disabled = true;
  try {
    await loginPersoneel($("email").value, $("ww").value);
    location.replace("app.html");
  } catch (err) {
    fout(err.message);
    $("knopInloggen").disabled = false;
  }
});
