// Toàn bộ API của một khách hàng, đọc ghi ở env.DB. Mọi thứ nằm ở index.js, riêng báo cáo được cộng thêm món bán thời Mepos (bảng old_items) ở đây.
import app from './index.js';
import { shopApi } from './shop.js';
const out = (d, status = 200) => new Response(JSON.stringify(d), { status, headers: { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' } });

// Báo cáo của index.js cộng thêm món đã bán thời Mepos, chỉ những tháng nằm trọn trong khoảng đang xem
async function report(req, env, url, ctx) {
  const r = await app.fetch(req, env, ctx);
  if (!r.ok) return r;
  const d = await r.json(), today = new Date(Date.now() + 252e5).toISOString().slice(0, 10), from = url.searchParams.get('from') || today, to = url.searchParams.get('to') || today;
  const ask = (url.searchParams.get('store') || '').split(',').filter(Boolean), shops = JSON.stringify(d.stores.map((s) => s.id).filter((x) => !ask.length || ask.includes(x)));
  const old = (await env.DB.prepare('SELECT kind, name, SUM(qty) qty, SUM(total) total FROM old_items WHERE day >= ?1 AND till <= ?2 AND store IN (SELECT value FROM json_each(?3)) GROUP BY kind, name ORDER BY SUM(qty) DESC').bind(from, to, shops).all()).results;
  if (old.length) {
    const live = (await env.DB.prepare("SELECT json_extract(j.value, '$.name') name, MAX(json_extract(j.value, '$.hour')) hour, SUM(json_extract(j.value, '$.qty')) qty, SUM(json_extract(j.value, '$.sum')) total FROM orders, json_each(orders.lines) j WHERE day BETWEEN ?1 AND ?2 AND store IN (SELECT value FROM json_each(?3)) AND refund_at IS NULL GROUP BY 1").bind(from, to, shops).all()).results;
    const all = new Map(live.map((x) => [x.name, x]));
    for (const x of old) if (x.kind === 'item') { const y = all.get(x.name); all.set(x.name, y ? { ...y, qty: y.qty + x.qty, total: y.total + x.total } : { name: x.name, hour: null, qty: x.qty, total: x.total }); }
    d.items = [...all.values()].sort((a, b) => b.qty - a.qty || b.total - a.total).slice(0, 20);
    d.tops = old.filter((x) => x.kind === 'top').slice(0, 15).map(({ name, qty }) => ({ name, qty }));
  }
  return out(d);
}

export default {
  async fetch(req, env, ctx) {
    const url = new URL(req.url);
    if (url.pathname === '/api/report' && req.method === 'GET') return report(req, env, url, ctx);
    if (url.pathname.startsWith('/api/shop/')) return shopApi(req, env, url.pathname.slice(9)); // trang khách tự gọi món, dùng chung với gamcoffee.com
    return app.fetch(req, env, ctx);
  },
};
