// Cửa vào của máy chủ: nhìn tên miền để biết khách hàng nào, rồi chuyển tới đúng database của họ.
// gc.gampos.com (trước là gamcoffee.gampos.com) dùng database D1 có sẵn, mã nội bộ vẫn là gamcoffee. Khách hàng khác mỗi người một Durable Object (tenant.js).
import app from './app.js';
import { einvJob } from './index.js';
import { hub, objectOf, tenantOf } from './hub.js';
import { conf } from './bill.js';
// Email, Zalo hỗ trợ của GAMPOS (conf của HUB, đặt ở gampos.com admin), đẩy xuống mọi quán
const supportOf = async (env) => { if (env.SUPPORT) return env.SUPPORT; /* bản xem thử đặt sẵn */ try { const c = await conf(env.HUB); return { email: c.support_email || '', zalo: c.support_zalo || '' }; } catch { return {}; } };
export { Tenant } from './tenant.js';
const FIRST = 'gamcoffee', no = (error, status) => Response.json({ error }, { status, headers: { 'Cache-Control': 'no-store' } });
export default {
  // Mỗi 5 phút: gửi hoá đơn điện tử đã tới giờ gom của từng khách hàng. Không có gì chờ thì chỉ tốn một câu đọc
  async scheduled(ev, env, ctx) {
    const run = (f) => ctx.waitUntil(f().catch((e) => console.error('einv', e?.message)));
    run(() => einvJob(env)); let l = []; try { l = (await env.HUB.prepare('SELECT slug FROM tenants WHERE COALESCE(off, 0) = 0').all()).results; } catch (e) { console.error('hub', e?.message); }
    for (const t of l) if (t.slug !== FIRST) run(() => objectOf(env, t.slug).fetch('https://tenant.internal/einv'));
  },
  async fetch(req, env, ctx) {
    const url = new URL(req.url), base = '.' + (env.BASE || 'gampos.com');
    if (url.hostname === 'hub.internal') return hub(req, env, url); // chỉ tới được qua service binding, tên miền này không có ngoài internet
    let slug = url.hostname.endsWith(base) ? url.hostname.slice(0, -base.length) : FIRST;
    // Địa chỉ cũ: mở trang thì chuyển sang gc. Máy đang mở sẵn vẫn gọi /api được ở đây cho tới khi gửi hết đơn chưa gửi rồi tự chuyển (gam.js)
    if (url.hostname === FIRST + base && req.headers.get('Sec-Fetch-Mode') === 'navigate') { url.hostname = 'gc' + base; return Response.redirect(url.toString(), 301); }
    if (slug === 'gc') slug = FIRST;
    const sup = /^\/api\/(support|gaps)\b/.test(url.pathname) ? await supportOf(env) : {}; // chỉ hai đường này cần, khỏi đọc HUB mỗi request
    if (slug === FIRST) return app.fetch(req, { ...env, WEB: 'https://gamcoffee.com/', SUPPORT: sup }, ctx);
    if (!url.pathname.startsWith('/api/')) return app.fetch(req, env);
    const t = await tenantOf(env, slug); if (!t) return no('Địa chỉ này chưa có quán nào', 404); if (t.off) return no('Tài khoản này đang bị khoá, liên hệ GAMPOS', 403);
    const h = new Headers(req.headers); h.set('X-Gampos-Plan', JSON.stringify({ slug, plan: t.plan, stores: t.stores, until: t.until, auto: t.sub_st === 'active' }));
    h.delete('X-Gampos-New'); if (t.claim) h.set('X-Gampos-New', encodeURIComponent(JSON.stringify({ name: t.name, claim: t.claim, preset: t.preset || '' })));
    h.delete('X-Gampos-Support'); if (sup.email || sup.zalo) h.set('X-Gampos-Support', encodeURIComponent(JSON.stringify(sup)));
    h.delete('X-Gampos-Setup'); if (t.setup) h.set('X-Gampos-Setup', encodeURIComponent(t.setup)); // thiết lập GAMPOS đẩy xuống (danh sách quán...), khách áp dụng một lần theo số v // khách tạo sẵn: database tự dựng ở lần mở đầu tiên
    return objectOf(env, slug).fetch(new Request(req, { headers: h }));
  },
};
