// Shows notifications on this phone or computer, also while the admin is closed. It does not cache
// anything: the admin always loads the current version from the server.
// Sent by server/src/services/web-push.ts as { title, body, link }.

self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', (event) => event.waitUntil(self.clients.claim()));

self.addEventListener('push', (event) => {
  let message = {};
  try {
    message = event.data.json();
  } catch {
    // Shown with the fallback text: iPhones stop delivering to apps that receive without showing.
  }
  const title = message.title || 'Bagstreet Admin';
  event.waitUntil(
    self.registration.showNotification(title, {
      body: message.body || 'Something needs your attention.',
      icon: '/icon-192.png',
      tag: title, // The same alert twice shows once.
      data: { link: message.link || '/' },
    }),
  );
});

self.addEventListener('notificationclick', (event) => {
  event.notification.close();
  const url = new URL(event.notification.data?.link || '/', self.location.origin);
  const link = url.origin === self.location.origin ? url.pathname + url.search : '/';

  event.waitUntil(
    (async () => {
      const windows = await self.clients.matchAll({ type: 'window', includeUncontrolled: true });
      const open = windows.find((client) => client.visibilityState === 'visible') ?? windows[0];
      if (!open) return self.clients.openWindow(link);
      // Already open: move it there without reloading (src/lib/push.ts listens for this).
      await open.focus().catch(() => {});
      open.postMessage({ type: 'bagstreet:open', link });
    })(),
  );
});
