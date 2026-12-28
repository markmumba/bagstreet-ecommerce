// Keeps the admin's own files (code, styles, fonts) on the phone or computer so it opens at once, and
// shows notifications while the admin is closed. Orders, stock and everything else from the API is
// never kept: it always comes from the server.
//
// A new version is downloaded in the background and waits; src/lib/app-updates.ts decides when to
// switch to it.

// Filled in by vite-plugins/offline-files.ts. Empty while developing: nothing is kept then.
const BUILD = { version: 'dev', files: [] };
const PREFIX = 'admin-files-';
const CACHE = PREFIX + BUILD.version;

self.addEventListener('install', (event) => {
  if (BUILD.files.length === 0) self.skipWaiting();
  else event.waitUntil(download().catch(async (error) => {
    // Nothing half finished stays behind; the version in use carries on.
    await caches.delete(CACHE);
    throw error;
  }));
});

async function download() {
  const cache = await caches.open(CACHE);
  await Promise.all(
    BUILD.files.map(async (file) => {
      // Names change with their content, so what the last version had is still good.
      const kept = file.startsWith('/assets/') && (await caches.match(file, { ignoreVary: true }));
      await cache.put(file, kept || (await get(file)));
    }),
  );
  const page = await get('/');
  // A deploy in the middle of this could mix two versions. Failing here means trying again later.
  const entry = (await page.clone().text()).match(/src="(\/assets\/[^"]+\.js)"/)?.[1];
  if (!BUILD.files.includes(entry)) throw new Error('The page belongs to another version.');
  await cache.put('/', page);
}

async function get(file) {
  const response = await fetch(file, { cache: 'no-cache' });
  // The server answers with the page itself when a file doesn't exist.
  const isPage = response.headers.get('content-type')?.includes('text/html');
  if (!response.ok || (file !== '/' && isPage)) throw new Error(`Couldn't download ${file}`);
  return response;
}

self.addEventListener('activate', (event) => {
  event.waitUntil(
    (async () => {
      // The version before this one stays: another open tab may still be running it.
      const versions = (await caches.keys()).filter((name) => name.startsWith(PREFIX) && name !== CACHE);
      await Promise.all(versions.slice(0, -1).map((name) => caches.delete(name)));
      await self.clients.claim();
    })(),
  );
});

self.addEventListener('fetch', (event) => {
  const { request } = event;
  const url = new URL(request.url);
  if (BUILD.files.length === 0 || request.method !== 'GET' || url.origin !== self.location.origin) return;
  if (request.mode === 'navigate') {
    // Every address of the admin is the same page.
    event.respondWith(caches.open(CACHE).then((cache) => cache.match('/', { ignoreVary: true })).then((page) => page || fetch(request)));
  } else if (url.pathname.startsWith('/assets/') || BUILD.files.includes(url.pathname)) {
    event.respondWith(caches.match(request, { ignoreVary: true }).then((file) => file || fetch(request)));
  }
});

self.addEventListener('message', (event) => {
  if (event.data?.type === 'bagstreet:use-update') self.skipWaiting();
});

// Notifications are sent by server/src/services/web-push.ts as { title, body, link }.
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
