/* Margin service worker: shows push nudges and opens the item on click. */
const ICON = '/icon-192.png';
const BADGE = '/badge-72.png';

self.addEventListener('install', () => {
  self.skipWaiting();
});

self.addEventListener('activate', (event) => {
  event.waitUntil(self.clients.claim());
});

self.addEventListener('push', (event) => {
  let data = {};
  try {
    data = event.data ? event.data.json() : {};
  } catch {
    data = {};
  }

  const title = typeof data.title === 'string' && data.title ? data.title : 'Margin';
  const body =
    typeof data.body === 'string' && data.body ? data.body : 'You have something due.';
  const tag = typeof data.tag === 'string' && data.tag ? data.tag : 'margin-nudge';
  const url = typeof data.url === 'string' && data.url ? data.url : '/today';

  const options = {
    body,
    icon: ICON,
    badge: BADGE,
    tag,
    data: { url },
  };

  event.waitUntil(
    (async () => {
      try {
        await self.registration.showNotification(title, options);
      } catch {
        // Some systems reject icons; always show the notification without them.
        await self.registration.showNotification(title, { body, tag, data: { url } });
      }
    })(),
  );
});

self.addEventListener('notificationclick', (event) => {
  event.notification.close();

  const target = new URL(
    event.notification.data && event.notification.data.url
      ? event.notification.data.url
      : '/today',
    self.location.origin,
  ).href;

  event.waitUntil(
    (async () => {
      const windows = await self.clients.matchAll({ type: 'window', includeUncontrolled: true });
      for (const client of windows) {
        if (client.url.startsWith(self.location.origin) && 'focus' in client) {
          await client.focus();
          if ('navigate' in client) {
            try {
              await client.navigate(target);
            } catch {
              // The open window already shows the app; focus is enough.
            }
          }
          return;
        }
      }
      await self.clients.openWindow(target);
    })(),
  );
});
