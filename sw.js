// Ghar service worker: shows cleaning reminders and opens the app when one is tapped.
// Deliberately no fetch/caching handler: the page always loads fresh from the server,
// so a merged change is live on every phone straight away.
self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', (e) => e.waitUntil(self.clients.claim()));

self.addEventListener('push', (e) => {
  let d = {};
  try { d = e.data ? e.data.json() : {}; } catch (_) { d = { body: e.data && e.data.text() }; }
  // Always show something: iOS cancels subscriptions that receive pushes without a notification.
  e.waitUntil(self.registration.showNotification(d.title || '🧹 Cleaning reminder', {
    body: d.body || 'Open Ghar to see your cleaning turn.',
    tag: d.tag || 'cleaning',
    renotify: true,
    icon: 'icons/icon-192.png',
    badge: 'icons/icon-192.png',
    data: { url: d.url || './' },
  }));
});

self.addEventListener('notificationclick', (e) => {
  e.notification.close();
  const url = new URL(e.notification.data && e.notification.data.url || './', self.registration.scope).href;
  e.waitUntil((async () => {
    const wins = await self.clients.matchAll({ type: 'window', includeUncontrolled: true });
    const open = wins.find(w => w.url.startsWith(self.registration.scope));
    if (open) { await open.focus(); return; }
    await self.clients.openWindow(url);
  })());
});
