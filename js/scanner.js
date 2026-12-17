import { h } from "./util.js";

let stream = null;
let bezig = false;

function laadZXing() {
  return new Promise((ok, mis) => {
    if (window.ZXing) return ok();
    const s = document.createElement("script");
    s.src = "https://cdn.jsdelivr.net/npm/@zxing/library@0.21.3/umd/index.min.js";
    s.onload = ok; s.onerror = mis;
    document.head.appendChild(s);
  });
}

function maakZXingLezer() {
  const Z = window.ZXing;
  const hints = new Map();
  hints.set(Z.DecodeHintType.POSSIBLE_FORMATS, [
    Z.BarcodeFormat.EAN_13, Z.BarcodeFormat.EAN_8, Z.BarcodeFormat.CODE_128,
    Z.BarcodeFormat.CODE_39, Z.BarcodeFormat.QR_CODE
  ]);
  hints.set(Z.DecodeHintType.TRY_HARDER, true);
  const lezer = new Z.MultiFormatReader();
  lezer.setHints(hints);
  return (canvas) => {
    const bmp = new Z.BinaryBitmap(new Z.HybridBinarizer(new Z.HTMLCanvasElementLuminanceSource(canvas)));
    return lezer.decode(bmp).getText();
  };
}

export function stopScanner() {
  bezig = false;
  if (stream) { stream.getTracks().forEach(t => t.stop()); stream = null; }
}

export async function startScanner(video, bijCode) {
  stopScanner();
  stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: "environment" }, audio: false });
  bezig = true;
  video.srcObject = stream;
  video.setAttribute("playsinline", "");
  await video.play();

  const native = "BarcodeDetector" in window;
  const detector = native
    ? new BarcodeDetector({ formats: ["qr_code", "ean_13", "ean_8", "code_128", "code_39"] })
    : null;
  let lees = null;
  if (!native) { await laadZXing(); lees = maakZXingLezer(); } // terugval voor iPad/iPhone

  const canvas = document.createElement("canvas");
  const ctx = canvas.getContext("2d", { willReadFrequently: true });

  const lus = async () => {
    if (!bezig) return;
    let tekst = null;
    try {
      if (detector) {
        const r = await detector.detect(video);
        if (r.length) tekst = r[0].rawValue;
      } else if (video.videoWidth) {
        canvas.width = video.videoWidth; canvas.height = video.videoHeight;
        ctx.drawImage(video, 0, 0);
        tekst = lees(canvas);
      }
    } catch { /* niets gevonden in dit beeld */ }
    if (tekst) { stopScanner(); bijCode(tekst); return; }
    setTimeout(lus, 120);
  };
  lus();
}

// Scherm met camera. bijCode(code) geeft true (klaar) of een tekst (foutmelding, opnieuw proberen).
export function scanDialoog(opdracht, bijCode) {
  const video = h("video", { muted: true });
  const bericht = h("p", {}, opdracht);
  const sluit = () => { stopScanner(); overlay.remove(); };
  const overlay = h("div", { klas: "overlay" },
    h("div", { klas: "dialoog" }, h("h2", {}, "📷 Scannen"), bericht, video,
      h("button", { klas: "knop licht", type: "button", onclick: sluit }, "Sluiten")));
  document.body.append(overlay);
  const start = async () => {
    try {
      await startScanner(video, async (code) => {
        const res = await bijCode(code);
        if (typeof res === "string") { bericht.textContent = res; setTimeout(start, 1500); }
        else sluit();
      });
    } catch {
      bericht.textContent = "De camera start niet. Geef toestemming voor de camera in je browser.";
    }
  };
  start();
}
