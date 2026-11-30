'use strict';
/* PWA – enregistrement du service worker + rechargement auto quand une nouvelle version prend la main. */
(function () {
  if (!('serviceWorker' in navigator)) return;
  const had = !!navigator.serviceWorker.controller;   // pas de rechargement à la toute première installation
  let reloaded = false;
  navigator.serviceWorker.addEventListener('controllerchange', () => {
    if (!had || reloaded) return;
    reloaded = true; location.reload();
  });
  addEventListener('load', () => {
    navigator.serviceWorker.register('/service-worker.js').then(reg => {
      reg.update();
      setInterval(() => reg.update(), 30 * 60 * 1000);
      document.addEventListener('visibilitychange', () => { if (!document.hidden) reg.update(); });
    }).catch(() => {});
  });
})();
