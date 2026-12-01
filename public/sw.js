// 누가복음 24일 · 서비스 워커
// 푸시를 받아 알림을 띄우고, 알림을 누르면 사이트를 연다. 파일을 캐시하지 않는다.

self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', (event) => event.waitUntil(self.clients.claim()));

self.addEventListener('push', (event) => {
  let data = {};
  try { data = event.data ? event.data.json() : {}; }
  catch { data = { body: event.data ? event.data.text() : '' }; }
  const title = data.title || '누가복음 24일';
  event.waitUntil(self.registration.showNotification(title, {
    body: data.body || '오늘 읽을 장이 기다리고 있어요',
    icon: 'icons/icon-192.png',
    badge: 'icons/favicon-32.png',
    tag: 'luke24-daily',
    lang: 'ko',
    data: { url: data.url || './' },
  }));
});

self.addEventListener('notificationclick', (event) => {
  event.notification.close();
  const target = new URL(event.notification.data?.url || './', self.registration.scope).href;
  event.waitUntil((async () => {
    const wins = await self.clients.matchAll({ type: 'window', includeUncontrolled: true });
    for (const w of wins) {
      if (w.url.startsWith(self.registration.scope) && 'focus' in w) return w.focus();
    }
    return self.clients.openWindow(target);
  })());
});
