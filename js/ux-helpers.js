export function initNetworkBanner() {
  const bar = document.createElement('div');
  bar.id = 'offlineBar';
  bar.style.cssText = 'position:fixed;bottom:0;left:0;right:0;background:#d97706;color:#fff;text-align:center;padding:10px;font-weight:600;z-index:999;display:none;';
  bar.textContent = '⚠️ Je hebt even geen internet. Sommige functies wachten tot je terug online bent.';
  document.body.appendChild(bar);
  const update = () => { bar.style.display = navigator.onLine ? 'none' : 'block'; };
  window.addEventListener('online', update);
  window.addEventListener('offline', update);
  update();
}

export function registerPwa() {
  if ('serviceWorker' in navigator) {
    navigator.serviceWorker.register('./sw.js').catch(() => {});
  }
}

export function friendlyError(err) {
  const msg = err?.message || String(err);
  if (msg.includes('permission-denied')) return 'Je hebt geen rechten om deze actie uit te voeren.';
  if (msg.includes('network') || !navigator.onLine) return 'Geen internetverbinding. Probeer het straks opnieuw.';
  if (msg.includes('not-found')) return 'Dit item bestaat niet meer.';
  return `Oeps, er ging iets mis: ${msg}`;
}
