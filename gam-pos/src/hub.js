// Sổ khách hàng của GAMPOS: đăng ký dùng thử, tìm quán ở Client Zone, gói và hạn dùng
import { boss } from './boss.js';
import { pay } from './bill.js';
const TRIAL = 90 * 864e5, LOCK = 36e5;
const NO = new Set('gc gamcoffee www api app admin hub mail smtp ftp help support status blog docs dev test demo staging gampos static cdn assets billing pay login signup client clients zone'.split(' '));
const plain = (t) => String(t || '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/đ/g, 'd');
const out = (d, status = 200) => Response.json(d, { status, headers: { 'Cache-Control': 'no-store' } });
const SLUG = /^[a-z0-9][a-z0-9-]{1,28}[a-z0-9]$/;

// Nhớ 30 giây cho đỡ hỏi database, nên đổi gói thì chậm nhất 30 giây là có hiệu lực
const seen = new Map();
export async function tenantOf(env, slug) {
  const m = seen.get(slug); if (m && m.till > Date.now()) return m.t;
  const t = SLUG.test(slug) ? await env.HUB.prepare('SELECT slug, name, plan, stores, until, off, sub_st, claim, preset, setup FROM tenants WHERE slug = ?').bind(slug).first() : null;
  if (seen.size > 5000) seen.clear(); seen.set(slug, { t, till: Date.now() + (t ? 30000 : 5000) }); return t;
}
export const objectOf = (env, slug) => env.TENANT.get(env.TENANT.idFromName(slug), { locationHint: 'apac' });

// Chỉ trang gampos.com gọi được, qua service binding tới hub.internal
export async function hub(req, env, url) {
  if (url.pathname.startsWith('/admin/')) return boss(req, env, url, objectOf);
  if (url.pathname === '/paddle' || url.pathname === '/pay' || url.pathname.startsWith('/pay/')) return pay(req, env, url);
  const ip = 'ip:' + (req.headers.get('CF-Connecting-IP') || 'local'), DB = env.HUB;
  if (url.pathname === '/find') {
    const q = plain((url.searchParams.get('q') || '').slice(0, 120)).replace(/^https?:\/\//, '').split('/')[0].replace(/\.gampos\.com$/, ''), k = q.replace(/[^a-z0-9-]/g, ''), k2 = q.replace(/[^a-z0-9]/g, '');
    const t = k && (await DB.prepare("SELECT slug FROM tenants WHERE off = 0 AND (slug IN (?1, ?2) OR ' ' || alias || ' ' LIKE '% ' || ?2 || ' %') ORDER BY slug = ?1 DESC LIMIT 1").bind(k, k2).first());
    return t ? out({ slug: t.slug }) : out({ error: 'none' }, 404);
  }
  if (url.pathname === '/signup' && req.method === 'POST') {
    let d; try { d = await req.json(); } catch { return out({ error: 'bad' }, 400); }
    const s = (v, n) => (typeof v === 'string' ? v.trim().replace(/\s+/g, ' ') : '').slice(0, n + 1), name = s(d.name, 60), store = s(d.store, 30) || name.slice(0, 30), owner = s(d.owner, 60), slug = s(d.slug, 40), phone = s(d.phone, 30).replace(/[\s.()-]/g, '');
    const bad = (f) => out({ error: 'bad', field: f }, 400);
    if (!name || name.length > 60) return bad('name'); if (!SLUG.test(slug) || NO.has(slug) || slug.includes('--')) return bad('slug'); if (!owner || owner.length > 60) return bad('owner'); if (store.length > 30) return bad('store');
    if (!/^\+?\d{8,15}$/.test(phone)) return bad('phone'); if (!/^\d{6}$/.test(d.pin) || /^(\d)\1+$/.test(d.pin) || d.pin === '123456') return bad('pin');
    const now = Date.now(), t = await DB.prepare('SELECT n, until FROM tries WHERE k = ?').bind(ip).first(); if (t && t.until > now && t.n >= 5) return out({ error: 'wait' }, 429);
    const r = await DB.prepare("INSERT INTO tenants (slug, name, owner, phone, plan, stores, until, lang, at) VALUES (?, ?, ?, ?, 'trial', 3, ?, ?, ?) ON CONFLICT DO NOTHING").bind(slug, name, owner, phone, now + TRIAL, /^[a-z]{2}$/.test(d.lang) ? d.lang : 'en', now).run();
    if (!r.meta.changes) return out({ error: 'taken' }, 409);
    await DB.prepare('INSERT INTO tries (k, n, until) VALUES (?1, 1, ?2) ON CONFLICT(k) DO UPDATE SET n = CASE WHEN until > ?3 THEN n + 1 ELSE 1 END, until = CASE WHEN until > ?3 THEN until ELSE ?2 END').bind(ip, now + LOCK, now).run();
    try { const c = await (await objectOf(env, slug).fetch('https://tenant.internal/create', { method: 'POST', body: JSON.stringify({ slug, name, store, owner, pin: d.pin, preset: d.preset === 'cooky' ? 'cooky' : '' }) })).json(); if (!c.ok) throw new Error(c.error); }
    catch (e) { console.error(e.stack || e); await DB.prepare('DELETE FROM tenants WHERE slug = ? AND at = ?').bind(slug, now).run(); return out({ error: 'server' }, 500); }
    seen.delete(slug); return out({ slug });
  }
  return out({ error: 'none' }, 404);
}
