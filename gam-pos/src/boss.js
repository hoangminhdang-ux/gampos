// gampos.com/admin: chủ GAMPOS quản lý khách hàng. Một tài khoản, một mật khẩu do chủ tự đặt lần đầu.
// Lần đầu phải nhập mã thiết lập GAMPOS_SETUP (secret trên Cloudflare, chủ GAMPOS tự đặt), nên người lạ mở trang trước cũng không chiếm được. GAMPOS là công ty riêng, không dính tới GAM Coffee.
import { conf, renew } from './bill.js';
const enc = new TextEncoder(), DAY = 864e5, WEEK = 7 * DAY, LOCK = 15 * 60000;
const out = (d, status = 200, h = {}) => Response.json(d, { status, headers: { 'Cache-Control': 'no-store', ...h } });
const hex = (b) => [...new Uint8Array(b)].map((x) => x.toString(16).padStart(2, '0')).join('');
const derive = async (pass, salt) => hex(await crypto.subtle.deriveBits({ name: 'PBKDF2', hash: 'SHA-256', salt: enc.encode(salt), iterations: 100000 }, await crypto.subtle.importKey('raw', enc.encode(pass), 'PBKDF2', false, ['deriveBits']), 256));
const sign = async (env, t) => hex(await crypto.subtle.sign('HMAC', await crypto.subtle.importKey('raw', enc.encode(env.GAM_SECRET + ':boss'), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']), enc.encode(t)));
const cookie = (v, age) => ({ 'Set-Cookie': `boss=${v}; Path=/api/admin; Max-Age=${age}; HttpOnly; Secure; SameSite=Strict` });
async function session(env, ver) { const t = `${ver}.${Date.now() + WEEK}`; return cookie(`${t}.${await sign(env, t)}`, WEEK / 1000); }
async function signed(req, env, me) {
  const [ver, till, sig] = ((req.headers.get('Cookie') || '').match(/(?:^|;\s*)boss=([^;]+)/)?.[1] || '').split('.');
  return !!me && !!sig && ver === String(me.ver) && Number(till) > Date.now() && (await sign(env, `${ver}.${till}`)) === sig;
}
// Kiểm thẻ đăng nhập Google: đúng chữ ký của Google, đúng trang của mình, còn hạn, email đã xác minh
const b64 = (t) => Uint8Array.from(atob(t.replace(/-/g, '+').replace(/_/g, '/')), (c) => c.charCodeAt(0)), CLIENT = /^[0-9]{6,}-[a-z0-9]+\.apps\.googleusercontent\.com$/;
export async function google(jwt, client) {
  try {
    const [h, p, s] = String(jwt).split('.'), dec = (x) => JSON.parse(new TextDecoder().decode(b64(x))), { kid, alg } = dec(h), c = dec(p), now = Date.now() / 1000;
    if (alg !== 'RS256' || !client || c.aud !== client || !['accounts.google.com', 'https://accounts.google.com'].includes(c.iss) || !(c.exp > now) || !(c.iat > now - 600) || c.email_verified !== true || !c.email) return '';
    const jwk = (await (await fetch('https://www.googleapis.com/oauth2/v3/certs')).json()).keys.find((k) => k.kid === kid); if (!jwk) return '';
    const key = await crypto.subtle.importKey('jwk', { kty: jwk.kty, n: jwk.n, e: jwk.e, alg: 'RS256', ext: true }, { name: 'RSASSA-PKCS1-v1_5', hash: 'SHA-256' }, false, ['verify']);
    return (await crypto.subtle.verify('RSASSA-PKCS1-v1_5', key, b64(s), enc.encode(`${h}.${p}`))) ? c.email.toLowerCase() : '';
  } catch (e) { console.error(e); return ''; }
}
const PLANS = ['trial', 'one', 'chain', 'free'];

export async function boss(req, env, url, objectOf) {
  const DB = env.HUB, m = req.method, [, , a, slug] = url.pathname.split('/'), me = await DB.prepare('SELECT * FROM boss WHERE id = 1').first(), ip = req.headers.get('CF-Connecting-IP') || 'local', now = Date.now();
  if ((env.GAM_SECRET || '').length < 32) return out({ error: 'server' }, 500);
  const body = async () => { try { const d = await req.json(); return d && typeof d === 'object' ? d : {}; } catch { return {}; } };
  const k = 'boss:' + ip, tries = async () => { const t = await DB.prepare('SELECT n, until FROM tries WHERE k = ?').bind(k).first(); return t && t.until > now && t.n >= 5; };
  const miss = () => DB.prepare('INSERT INTO tries (k, n, until) VALUES (?1, 1, ?2) ON CONFLICT(k) DO UPDATE SET n = CASE WHEN until > ?3 THEN n + 1 ELSE 1 END, until = ?2').bind(k, now + LOCK, now).run();

  // Lần đầu: có GOOGLE_CLIENT_ID và GAMPOS_EMAIL trên Cloudflare thì đăng nhập thẳng bằng Gmail đó, không cần mật khẩu. Không có thì dùng mã thiết lập GAMPOS_SETUP rồi đặt mật khẩu
  const gm = CLIENT.test(env.GOOGLE_CLIENT_ID || '') && /^[^@\s]+@[^@\s]+$/.test(env.GAMPOS_EMAIL || '');
  if (a === 'me') return me ? ((await signed(req, env, me)) ? out({ ok: true, client: me.client, email: me.email }) : out({ error: 'login', client: me.email ? me.client : '' }, 401)) : out({ none: true, ...(gm ? { client: env.GOOGLE_CLIENT_ID } : {}) });
  if (a === 'setup' && m === 'POST') {
    if (me) return out({ error: 'done' }, 409); if (await tries()) return out({ error: 'wait' }, 429);
    const d = await body();
    if (gm) { // Gmail: email trong token phải đúng GAMPOS_EMAIL
      const email = await google(d.google, env.GOOGLE_CLIENT_ID); if (!email) { await miss(); return out({ error: 'google' }, 400); } if (email !== env.GAMPOS_EMAIL.toLowerCase()) { await miss(); return out({ error: 'other' }, 400); }
      const w = await DB.prepare('INSERT INTO boss (id, salt, hash, at, client, email) VALUES (1, ?, ?, ?, ?, ?) ON CONFLICT DO NOTHING').bind(crypto.randomUUID(), 'gmail', now, env.GOOGLE_CLIENT_ID, email).run();
      return w.meta.changes ? out({ ok: true }, 200, await session(env, 1)) : out({ error: 'done' }, 409);
    }
    if (typeof d.pass !== 'string' || d.pass.length < 10 || d.pass.length > 200) return out({ error: 'short' }, 400);
    // Mã thiết lập: secret GAMPOS_SETUP trên Cloudflare, hoặc mã dùng một lần đã băm sẵn trong conf (setup_code). Dùng xong thì xoá
    const code = (await DB.prepare("SELECT v FROM conf WHERE k = 'setup_code'").first())?.v || '', key = typeof d.key === 'string' ? d.key.trim() : '';
    const okKey = key && ((env.GAMPOS_SETUP || '').length >= 8 && key === env.GAMPOS_SETUP || (code && (await derive(key, 'setup')) === code));
    if (!okKey) { await miss(); return out({ error: (env.GAMPOS_SETUP || '').length >= 8 || code ? 'key' : 'nokey' }, (env.GAMPOS_SETUP || '').length >= 8 || code ? 400 : 500); }
    const salt = crypto.randomUUID(), w = await DB.prepare('INSERT INTO boss (id, salt, hash, at) VALUES (1, ?, ?, ?) ON CONFLICT DO NOTHING').bind(salt, await derive(d.pass, salt), now).run();
    if (w.meta.changes) await DB.prepare("DELETE FROM conf WHERE k = 'setup_code'").run();
    return w.meta.changes ? out({ ok: true }, 200, await session(env, 1)) : out({ error: 'done' }, 409);
  }
  if (a === 'login' && m === 'POST') {
    if (!me) return out({ error: 'login' }, 401); if (await tries()) return out({ error: 'wait' }, 429);
    const d = await body();
    if (me.email) { const e = await google(d.google, me.client); if (e !== me.email) { await miss(); return out({ error: e ? 'other' : 'wrong' }, 400); } }
    else if (typeof d.pass !== 'string' || d.pass.length > 200 || (await derive(d.pass, me.salt)) !== me.hash) { await miss(); return out({ error: 'wrong' }, 400); }
    await DB.prepare('DELETE FROM tries WHERE k = ?').bind(k).run(); return out({ ok: true }, 200, await session(env, me.ver));
  }
  if (!(await signed(req, env, me))) return out({ error: 'login' }, 401);
  if (a === 'logout' && m === 'POST') return out({ ok: true }, 200, cookie('', 0));
  if (a === 'google' && m === 'POST') { // nối Gmail: dán Client ID, rồi bấm nút Google chọn tài khoản. Nối xong mọi máy khác phải đăng nhập lại
    const d = await body(), client = String(d.client || '').trim(); if (!CLIENT.test(client)) return out({ error: 'client' }, 400);
    const email = await google(d.google, client); if (!email) return out({ error: 'google' }, 400);
    await DB.prepare('UPDATE boss SET client = ?, email = ?, ver = ver + 1 WHERE id = 1').bind(client, email).run(); return out({ ok: true, email }, 200, await session(env, me.ver + 1));
  }
  if (a === 'pass' && m === 'POST') { // đổi mật khẩu: mọi máy khác phải đăng nhập lại
    const d = await body(); if (await tries()) return out({ error: 'wait' }, 429); if (typeof d.old !== 'string' || (await derive(d.old, me.salt)) !== me.hash) { await miss(); return out({ error: 'wrong' }, 400); }
    if (typeof d.pass !== 'string' || d.pass.length < 10 || d.pass.length > 200) return out({ error: 'short' }, 400);
    const salt = crypto.randomUUID(); await DB.prepare('UPDATE boss SET salt = ?, hash = ?, ver = ver + 1 WHERE id = 1').bind(salt, await derive(d.pass, salt)).run(); return out({ ok: true }, 200, await session(env, me.ver + 1));
  }
  if (a === 'conf') { // tài khoản ngân hàng nhận tiền ở Việt Nam, mã giá và mã công khai của Paddle. Khoá bí mật của Paddle không nằm ở đây mà là secret PADDLE_SECRET
    const KEYS = ['bank_bin', 'bank_acc', 'bank_name', 'paddle_token', 'price_one', 'price_chain', 'price_extra', 'support_email', 'support_zalo']; // support_*: nơi nhận yêu cầu hỗ trợ từ Admin các quán
    if (m === 'GET') { const c = await conf(DB); return out({ ...Object.fromEntries(KEYS.map((x) => [x, c[x] || ''])), hook: !!env.PADDLE_SECRET }); }
    const d = await body(), v = Object.fromEntries(KEYS.filter((x) => typeof d[x] === 'string').map((x) => [x, d[x].trim().slice(0, 100)]));
    if ((v.bank_acc && !/^[A-Za-z0-9]{4,30}$/.test(v.bank_acc)) || (v.bank_bin && !/^\d{6}$/.test(v.bank_bin))) return out({ error: 'bank' }, 400);
    if ((v.support_email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(v.support_email)) || (v.support_zalo && !/^https:\/\/[^\s"'<>]+$/.test(v.support_zalo))) return out({ error: 'support' }, 400);
    if ((v.paddle_token && !/^(live|test)_[A-Za-z0-9]+$/.test(v.paddle_token)) || ['price_one', 'price_chain', 'price_extra'].some((x) => v[x] && !/^pri_[a-z0-9]+$/.test(v[x]))) return out({ error: 'paddle' }, 400);
    if (Object.keys(v).length) await DB.batch(Object.entries(v).map(([x, y]) => DB.prepare('INSERT INTO conf (k, v) VALUES (?, ?) ON CONFLICT(k) DO UPDATE SET v = excluded.v').bind(x, y))); return out({ ok: true });
  }
  if (a === 'pays' && m === 'POST') { // tiền chuyển khoản đã vào hay không
    const d = await body(), p = await DB.prepare("SELECT * FROM pays WHERE id = ? AND st = 'new'").bind(slug || '').first(), t = p && (await DB.prepare('SELECT * FROM tenants WHERE slug = ?').bind(p.slug).first()); if (!t) return out({ error: 'none' }, 404);
    const r = await DB.prepare("UPDATE pays SET st = ? WHERE id = ? AND st = 'new'").bind(d.ok ? 'ok' : 'no', p.id).run();
    if (d.ok && r.meta.changes) await DB.batch(renew(DB, t, p.plan, p.stores, `paid ${p.amount.toLocaleString('en-US')} ${p.cur} (${p.memo}), ${p.plan} ${p.stores}, +1 year`, now)); return out({ ok: true });
  }
  if (a !== 'tenants') return out({ error: 'none' }, 404);
  if (m === 'GET' && !slug) return out({ now, pays: (await DB.prepare("SELECT p.*, t.name FROM pays p JOIN tenants t ON t.slug = p.slug WHERE p.st = 'new' AND p.said IS NOT NULL ORDER BY p.said").all()).results, tenants: (await DB.prepare('SELECT slug, name, owner, phone, plan, stores, until, off, lang, at FROM tenants ORDER BY at DESC').all()).results });
  const t = await DB.prepare('SELECT * FROM tenants WHERE slug = ?').bind(slug || '').first(); if (!t) return out({ error: 'none' }, 404);
  if (m === 'GET') {
    let use = null; try { use = slug === 'gamcoffee' ? await usage(env.DB) : await (await objectOf(env, slug).fetch('https://tenant.internal/usage')).json(); } catch (e) { console.error(e); }
    return out({ ...t, use, log: (await DB.prepare('SELECT at, what FROM log WHERE slug = ? ORDER BY at DESC LIMIT 30').bind(slug).all()).results });
  }
  if (m === 'PUT') {
    const d = await body(), n = { plan: PLANS.includes(d.plan) ? d.plan : t.plan, stores: Number.isInteger(d.stores) && d.stores > 0 && d.stores < 1000 ? d.stores : t.stores, until: d.until === null ? null : Number.isSafeInteger(d.until) && d.until > 0 ? d.until : t.until, off: d.off ? 1 : 0, note: typeof d.note === 'string' ? d.note.trim().slice(0, 500) : t.note };
    if (slug === 'gamcoffee') n.off = 0; // quán số một dùng database riêng, không đi qua cửa khoá
    const day = (x) => (x ? new Date(x + 7 * 36e5).toISOString().slice(0, 10) : '-'), what = [n.plan !== t.plan && `plan ${t.plan} → ${n.plan}`, n.stores !== t.stores && `stores ${t.stores} → ${n.stores}`, day(n.until) !== day(t.until) && `until ${day(t.until)} → ${day(n.until)}`, n.off !== t.off && (n.off ? 'locked' : 'unlocked')].filter(Boolean).join(', ');
    await DB.batch([DB.prepare('UPDATE tenants SET plan = ?, stores = ?, until = ?, off = ?, note = ? WHERE slug = ?').bind(n.plan, n.stores, n.until, n.off, n.note, slug), ...(what ? [DB.prepare('INSERT INTO log (slug, at, what) VALUES (?, ?, ?)').bind(slug, now, what)] : [])]);
    return out({ ok: true });
  }
  return out({ error: 'none' }, 404);
}
// Vài con số để biết khách có đang dùng thật không. Không lấy doanh thu của khách.
export const usage = async (DB) => DB.prepare('SELECT (SELECT COUNT(*) FROM stores WHERE active = 1) stores, (SELECT COUNT(*) FROM users WHERE active = 1) users, (SELECT COUNT(*) FROM items WHERE gone = 0) items, (SELECT COUNT(*) FROM orders WHERE received > ?1) orders30, (SELECT MAX(received) FROM orders) last').bind(Date.now() - 30 * DAY).first();
