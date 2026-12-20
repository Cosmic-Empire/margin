/* Orbit service worker: shows push reminders and opens Today on click. */

self.addEventListener('push', (event) => {
  let data = {};
  try {
    data = event.data ? event.data.json() : {};
  } catch {
    data = {};
  }

  const title = typeof data.title === 'string' && data.title ? data.title : 'Orbit';
  const options = {
    body:
      typeof data.body === 'string' && data.body
        ? data.body
        : 'You have a follow-up due today.',
    icon: '/icon.svg',
    badge: '/icon.svg',
    tag: typeof data.tag === 'string' && data.tag ? data.tag : 'orbit-reminder',
    data: { url: typeof data.url === 'string' && data.url ? data.url : '/today' },
  };

  event.waitUntil(self.registration.showNotification(title, options));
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
      const windows = await self.clients.matchAll({
        type: 'window',
        includeUncontrolled: true,
      });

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
