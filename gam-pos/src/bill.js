// Khách trả tiền theo năm cho GAMPOS ở gampos.com/pay. Giá nằm ở đây, trang web chỉ hiện lại.
const DAY = 864e5, YEAR = 365 * DAY, GRACE = 3 * DAY, enc = new TextEncoder();
export const PRICE = { USD: { one: 100, chain: 250, extra: 80 }, VND: { one: 2600000, chain: 6500000, extra: 2000000 } };
const out = (d, status = 200) => Response.json(d, { status, headers: { 'Cache-Control': 'no-store' } });
export const conf = async (DB) => Object.fromEntries((await DB.prepare('SELECT k, v FROM conf').all()).results.map((r) => [r.k, r.v]));
const total = (cur, plan, stores) => PRICE[cur][plan] + (plan === 'chain' ? (stores - 3) * PRICE[cur].extra : 0);
// Trả thêm một năm: còn ngày thì cộng dồn, hết rồi thì tính từ hôm nay
export const renew = (DB, t, plan, stores, what, now = Date.now()) => [DB.prepare('UPDATE tenants SET plan = ?, stores = ?, until = ? WHERE slug = ?').bind(plan, stores, Math.max(now, t.until || 0) + YEAR, t.slug), DB.prepare('INSERT INTO log (slug, at, what) VALUES (?, ?, ?)').bind(t.slug, now, what)];

export async function pay(req, env, url) {
  const DB = env.HUB, now = Date.now(), ip = 'pay:' + (req.headers.get('CF-Connecting-IP') || 'local');
  if (url.pathname === '/paddle') return paddle(req, env);
  const of = (slug) => DB.prepare('SELECT * FROM tenants WHERE slug = ? AND off = 0').bind(String(slug || '').slice(0, 40)).first();
  if (req.method === 'GET') {
    const t = await of(url.searchParams.get('store')); if (!t || t.plan === 'free') return out({ error: 'none' }, 404);
    const c = await conf(DB), card = c.paddle_token && c.price_one && c.price_chain && c.price_extra ? { token: c.paddle_token, one: c.price_one, chain: c.price_chain, extra: c.price_extra } : null;
    return out({ name: t.name, slug: t.slug, auto: ['active', 'trialing', 'past_due'].includes(t.sub_st), price: PRICE, card, vn_bank: !!(c.bank_bin && c.bank_acc) });
  }
  let d; try { d = JSON.parse(await req.text()); } catch { return out({ error: 'bad' }, 400); }
  if (url.pathname === '/pay/vn_bank') { // tạo lần chuyển khoản, trả về số tiền và nội dung để vẽ mã QR
    const t = await of(d.store), plan = d.plan, stores = plan === 'one' ? 1 : d.stores; if (!t || t.plan === 'free') return out({ error: 'none' }, 404);
    if (!['one', 'chain'].includes(plan) || !Number.isInteger(stores) || (plan === 'chain' && (stores < 3 || stores > 200))) return out({ error: 'bad' }, 400);
    const c = await conf(DB); if (!c.bank_bin || !c.bank_acc) return out({ error: 'none' }, 404);
    let p = await DB.prepare("SELECT * FROM pays WHERE slug = ? AND way = 'vn_bank' AND plan = ? AND stores = ? AND st = 'new' AND at > ? ORDER BY at DESC LIMIT 1").bind(t.slug, plan, stores, now - 7 * DAY).first();
    if (!p) {
      const n = await DB.prepare('SELECT n, until FROM tries WHERE k = ?').bind(ip).first(); if (n && n.until > now && n.n >= 20) return out({ error: 'wait' }, 429);
      await DB.prepare('INSERT INTO tries (k, n, until) VALUES (?1, 1, ?2) ON CONFLICT(k) DO UPDATE SET n = CASE WHEN until > ?3 THEN n + 1 ELSE 1 END, until = CASE WHEN until > ?3 THEN until ELSE ?2 END').bind(ip, now + 36e5, now).run();
      const r = crypto.getRandomValues(new Uint8Array(6)), memo = 'GAMPOS ' + [...r].map((x) => 'ABCDEFGHJKMNPQRSTUVWXYZ23456789'[x % 31]).join('');
      p = { id: crypto.randomUUID(), amount: total('VND', plan, stores), memo }; await DB.prepare("INSERT INTO pays (id, slug, way, plan, stores, amount, cur, memo, at) VALUES (?, ?, 'vn_bank', ?, ?, ?, 'VND', ?, ?)").bind(p.id, t.slug, plan, stores, p.amount, memo, now).run();
    }
    return out({ id: p.id, amount: p.amount, memo: p.memo, said: !!p.said, bank: { bin: c.bank_bin, acc: c.bank_acc, name: c.bank_name || '' } });
  }
  if (url.pathname === '/pay/said') { await DB.prepare("UPDATE pays SET said = ? WHERE id = ? AND st = 'new' AND said IS NULL").bind(now, String(d.id || '')).run(); return out({ ok: true }); }
  return out({ error: 'none' }, 404);
}

// Paddle báo gói tự gia hạn vừa tạo, gia hạn, trễ tiền hay huỷ. Chữ ký sai thì bỏ
async function paddle(req, env) {
  if (!env.PADDLE_SECRET) return out({ error: 'off' }, 503);
  const raw = await req.text(), part = (req.headers.get('Paddle-Signature') || '').split(';').map((x) => x.split('=')), ts = part.find(([k]) => k === 'ts')?.[1], sigs = part.filter(([k]) => k === 'h1').map(([, v]) => v);
  if (!ts || Math.abs(Date.now() / 1000 - Number(ts)) > 300) return out({ error: 'sign' }, 401);
  const key = await crypto.subtle.importKey('raw', enc.encode(env.PADDLE_SECRET), { name: 'HMAC', hash: 'SHA-256' }, false, ['verify']), bin = (h) => Uint8Array.from((h || '').match(/../g) || [], (x) => parseInt(x, 16));
  let ok = false; for (const s of sigs) if (await crypto.subtle.verify('HMAC', key, bin(s), enc.encode(`${ts}:${raw}`))) ok = true; if (!ok) return out({ error: 'sign' }, 401);
  const e = JSON.parse(raw), s = e.data || {}; if (!String(e.event_type).startsWith('subscription.')) return out({ ok: true });
  const DB = env.HUB, c = await conf(DB), slug = String(s.custom_data?.store || ''), t = await DB.prepare("SELECT * FROM tenants WHERE (sub <> '' AND sub = ?1) OR slug = ?2 ORDER BY sub = ?1 DESC LIMIT 1").bind(String(s.id), slug).first();
  if (!t) { console.error('paddle: không biết khách nào', s.id, slug); return out({ ok: true }); }
  if (t.sub === s.id && t.sub_at >= e.occurred_at) return out({ ok: true }); // tới trễ hoặc gửi lại
  if (t.sub && t.sub !== s.id && s.status === 'canceled') return out({ ok: true }); // gói cũ bị huỷ, khách đang dùng gói mới
  const now = Date.now(), n = (id) => (s.items || []).filter((i) => i.price?.id === id).reduce((a, i) => a + (i.quantity || 1), 0), chain = n(c.price_chain), one = n(c.price_one);
  const good = ['active', 'trialing'].includes(s.status) && (chain || one), end = Date.parse(s.current_billing_period?.ends_at || '') || 0;
  const plan = !good ? t.plan : chain ? 'chain' : 'one', stores = !good ? t.stores : chain ? 3 + n(c.price_extra) : 1, until = good && end > now ? Math.max(t.plan === 'trial' ? 0 : t.until || 0, end + GRACE) : t.until; // thêm ba ngày phòng khi thẻ trừ tiền trễ
  await DB.batch([DB.prepare('UPDATE tenants SET plan = ?, stores = ?, until = ?, sub = ?, sub_st = ?, sub_at = ? WHERE slug = ?').bind(plan, stores, until, String(s.id), String(s.status), String(e.occurred_at), t.slug), DB.prepare('INSERT INTO log (slug, at, what) VALUES (?, ?, ?)').bind(t.slug, now, `card: ${s.status}, ${plan} ${stores}${s.scheduled_change?.action === 'cancel' ? ', will not renew' : ''}`)]);
  return out({ ok: true });
}
