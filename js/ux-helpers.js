export function initNetworkBanner() {
  const banner = document.createElement('div');
  banner.id = 'offlineBanner';
  banner.style.cssText = 'display:none;position:fixed;bottom:0;left:0;right:0;background:#d97706;color:#fff;text-align:center;padding:10px;font-weight:600;z-index:9999;';
  banner.textContent = '📡 Je bent momenteel offline. Sommige functies werken pas terug wanneer er weer internet is.';
  document.body.appendChild(banner);

  const update = () => {
    banner.style.display = navigator.onLine ? 'none' : 'block';
  };
  window.addEventListener('online', update);
  window.addEventListener('offline', update);
  update();
}

export function registerPwa() {
  if ('serviceWorker' in navigator) {
    navigator.serviceWorker.register('./service-worker.js').catch(() => {});
  }
}

export function friendlyError(err) {
  const msg = String(err?.message || err || '');
  if (msg.includes('permission-denied')) return 'Je hebt geen rechten om deze actie uit te voeren.';
  if (msg.includes('network') || msg.includes('Failed to fetch')) return 'Geen internetverbinding. Probeer het zo opnieuw.';
  if (msg.includes('quota')) return 'De dagelijkse gratis limiet van Firebase is tijdelijk bereikt.';
  return msg || 'Er ging iets mis. Probeer de pagina te vernieuwen.';
}
