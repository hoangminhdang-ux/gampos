// Giữ sẵn màn hình chính và Order để mở được khi mất mạng. Có mạng thì luôn lấy bản mới nhất. Không bao giờ cache /api.
const C = 'gam-order', FILES = ['', 'gam.css', 'lang.js', 'gam.js', 'order.css', 'promo.js', 'qrcode.js', 'order.js', 'screen.css', 'screen.js', 'kitchen.css', 'kitchen.js', 'icon.png', 'icon-512.png', 'app.webmanifest'].map((f) => '/' + f);
self.addEventListener('install', (e) => { self.skipWaiting(); e.waitUntil(caches.open(C).then((c) => c.addAll(FILES.map((f) => new Request(f, { cache: 'reload' }))))); });
self.addEventListener('activate', (e) => e.waitUntil(Promise.all([self.clients.claim(), caches.open(C).then((c) => c.delete('/order.html'))])));
self.addEventListener('fetch', (e) => {
  const path = new URL(e.request.url).pathname;
  if (e.request.method !== 'GET' || !FILES.includes(path)) return;
  e.respondWith((async () => {
    const cache = await caches.open(C);
    try {
      const r = await fetch(path, { cache: 'no-cache', signal: AbortSignal.timeout(4000) });
      if (!r.ok) throw 0;
      await cache.put(path, r.clone());
      return r;
    } catch { return (await cache.match(path)) || Response.error(); }
  })());
});
// Thông báo mới của Quản lý cho Staff App. Tin đẩy không có nội dung: hỏi lại tiêu đề bằng phiên đã cất trong máy này
self.addEventListener('push', (e) => e.waitUntil((async () => {
  let title = 'GAMPOS', body = 'Có thông báo mới từ Quản lý';
  try {
    const { token, en } = await (await (await caches.open('gam-me')).match('/me-token')).json(), d = await (await fetch('/api/notices', { headers: { Authorization: 'Bearer ' + token }, cache: 'no-store' })).json(), n = d.rows.find((x) => !x.read);
    if (en) body = 'New notice from your manager';
    if (n) { title = n.title; body = n.body ? n.body.slice(0, 140) : en ? 'Open Staff App to read' : 'Mở Staff App để xem'; }
    else { const c = await (await fetch('/api/chat', { headers: { Authorization: 'Bearer ' + token }, cache: 'no-store' })).json(), t = (c.threads || []).find((x) => x.unread); if (t) { title = t.with.name; body = t.last.text.slice(0, 140); } } // tin nhắn nội bộ
  } catch {}
  await self.registration.showNotification(title, { body, icon: '/icon.png', badge: '/icon.png', tag: 'notice', renotify: true, vibrate: [200, 100, 200] });
})()));
self.addEventListener('notificationclick', (e) => { e.notification.close(); e.waitUntil((async () => { const l = await self.clients.matchAll({ type: 'window' }); const w = l.find((c) => c.url.includes('#me')) || l[0]; if (w) { await w.focus(); return w.navigate?.('/#me/news'); } return self.clients.openWindow('/#me/news'); })()); });
