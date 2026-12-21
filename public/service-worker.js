// Retired. An early Trigon build (September 2025) registered a site-wide service worker here.
// This replacement removes that registration and its old cache, so it can never serve stale pages.
// Trigon now uses its own worker at /Trigon_Game/service-worker.js.
self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.delete('trigon-cache-v1').then(() => self.registration.unregister())
  );
});
