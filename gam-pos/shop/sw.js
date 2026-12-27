// Nhận thông báo đẩy khi món xong. Tin đẩy không có nội dung, nên hỏi lại trạng thái đơn rồi mới hiện chữ
self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', (e) => e.waitUntil(self.clients.claim()));
self.addEventListener('push', (e) => e.waitUntil((async () => {
  let title = 'GAM Coffee', body = 'Món xong rồi, mời bạn xuống quầy lấy';
  try {
    const { id, en } = await (await (await caches.open('gam-don')).match('/don')).json(), o = await (await fetch('/api/shop/orders/' + id, { cache: 'no-store' })).json(), no = o.ono ? '#' + String(o.ono).padStart(3, '0') : '#W' + String(o.no).padStart(2, '0');
    title = 'GAM Coffee · ' + no;
    const r = o.st === 'ok' ? o.ready || [] : [], names = r.map((i) => o.lines[i]?.name).filter(Boolean);
    body = o.st === 'no' ? (en ? 'We could not take this order' : 'Quán chưa nhận được đơn này: ' + o.why) : names.length ? (en ? `Ready: ${names.join(', ')} (${r.length}/${o.lines.length})` : `Xong: ${names.join(', ')} (${r.length}/${o.lines.length} món)`) : en ? 'Your order is ready, please pick it up at the counter' : body;
  } catch {}
  await self.registration.showNotification(title, { body, icon: '/icon.png', badge: '/icon.png', tag: 'don', renotify: true, requireInteraction: true, vibrate: [300, 150, 300] });
})()));
self.addEventListener('notificationclick', (e) => { e.notification.close(); e.waitUntil((async () => { const l = await self.clients.matchAll({ type: 'window' }); if (l[0]) return l[0].focus(); return self.clients.openWindow('/'); })()); });
