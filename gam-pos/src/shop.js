// Phần công khai cho khách ở gamcoffee.com/order: xem menu của một quán, đặt món, xem đơn của mình. Không cần đăng nhập nên chỉ trả những gì khách được xem.
// Giá và khuyến mãi luôn tính lại ở đây, không tin số tiền trình duyệt gửi lên. Đơn chỉ tới bếp sau khi thu ngân bấm nhận.
import { bestPromo, soldIn, withWeb } from '../public/promo.js';
const atStore = (sold, store) => !sold || !Object.keys(sold).length || !!sold[store]?.length; // món có bán ở quán này, kênh nào cũng được
import { okPush, pushKey } from './push.js';
import { einvOf, einvBuyer, EvErr } from './einv.js';
const WAIT = 60 * 60000, LIVE = 30 * 60000, WAYS = ['dine_in', 'takeaway'], HIDE = /\((?:[^)]*\b(?:grab|spf)\b[^)]*)\)/i;
const ID = /^[A-Za-z0-9-]{8,40}$/;
// Tài khoản khách: số điện thoại làm tên đăng nhập. Phiên đăng nhập là chuỗi ký (id.hạn.chữ ký), chữ ký gồm cả mật khẩu băm nên đổi mật khẩu thì các máy khác tự đăng xuất
const enc = new TextEncoder(), TOKEN_DAYS = 180, LOCK = 15 * 60000;
const hex = (b) => [...new Uint8Array(b)].map((x) => x.toString(16).padStart(2, '0')).join('');
const derive = async (pass, salt) => hex(await crypto.subtle.deriveBits({ name: 'PBKDF2', hash: 'SHA-256', salt: enc.encode(salt), iterations: 100000 }, await crypto.subtle.importKey('raw', enc.encode(pass), 'PBKDF2', false, ['deriveBits']), 256));
// Khoá ký là chuỗi ngẫu nhiên máy chủ tự tạo một lần, giữ trong otps: gamcoffee.com và POS dùng chung database nên ký giống nhau
async function signKey(env) {
  await env.DB.prepare("INSERT OR IGNORE INTO otps (k, code) VALUES ('key', ?)").bind(hex(crypto.getRandomValues(new Uint8Array(32)))).run();
  return (await env.DB.prepare("SELECT code FROM otps WHERE k = 'key'").first()).code;
}
const signTok = async (env, t) => hex(await crypto.subtle.sign('HMAC', await crypto.subtle.importKey('raw', enc.encode((await signKey(env)) + ':client'), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']), enc.encode(t)));
const sealOf = (c) => c.pass + (c.email_ok ? '|' + c.email : ''); // đổi mật khẩu hoặc gắn email thì phiên cũ hết hiệu lực
const plain = (t) => t.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/đ/g, 'd');
async function tokenFor(env, c, now) { const t = `${c.id}.${now + TOKEN_DAYS * 864e5}`; return t + '.' + (await signTok(env, t + '.' + sealOf(c))); }
async function whoAmI(env, req, now) {
  const [id, exp, sig] = String(req.headers.get('X-Shop-Token') || '').split('.'); if (!id || !(+exp > now)) return null;
  const c = await env.DB.prepare('SELECT * FROM clients WHERE id = ?').bind(id).first(); return c && sig === (await signTok(env, `${id}.${exp}.${sealOf(c)}`)) ? c : null;
}
const meOf = (c) => ({ name: c.name, phone: c.phone, email: c.email || '', emailOk: !!c.email_ok, hasPass: !!c.pass, verified: !!c.verified });
// Lịch sử đơn: đơn ở quầy gắn với khách (orders.client) và đơn đặt trên app theo số điện thoại, mới nhất trước
async function history(env, c) {
  const [a, b] = (await env.DB.batch([
    env.DB.prepare("SELECT o.id, o.no, o.at, o.total, o.lines, o.refund_at, s.name store, s.full FROM orders o LEFT JOIN stores s ON s.id = o.store WHERE o.client = ?1 ORDER BY o.at DESC LIMIT 40").bind(c.id),
    env.DB.prepare("SELECT w.id, w.no, w.at, w.total, w.lines, w.st, s.name store, s.full FROM web_orders w LEFT JOIN stores s ON s.id = w.store WHERE w.phone = ?1 ORDER BY w.at DESC LIMIT 40").bind(c.phone),
  ])).map((x) => x.results);
  const seen = new Set(a.map((o) => o.id)), sum = (l) => JSON.parse(l).map((x) => ({ q: x.qty, n: x.name + (x.size?.name ? ` (${x.size.name})` : '') }));
  return [...a.map((o) => ({ id: o.id, no: o.no, at: o.at, total: o.total, items: sum(o.lines), store: o.full || o.store, st: o.refund_at ? 'no' : 'done', web: false })),
    ...b.filter((w) => !seen.has(w.id)).map((w) => ({ id: w.id, no: 'W' + String(w.no).padStart(2, '0'), at: w.at, total: w.total, items: sum(w.lines), store: w.full || w.store, st: w.st === 'no' ? 'no' : 'wait', web: true }))].sort((x, y) => y.at - x.at).slice(0, 40);
}
// Gửi mã 6 số tới email. Mỗi email cách nhau 60 giây, 6 lần mỗi giờ; mỗi mạng 20 lần mỗi giờ; cả quán 400 lần mỗi ngày. Mã sống 10 phút, sai 5 lần thì bỏ
const OTP_MS = 10 * 60000;
async function sendCode(env, req, b, now) {
  const email = String(b.email || '').trim().toLowerCase(); if (!MAIL_OK.test(email)) throw new No(400, 'Email chưa đúng');
  if (!env.EMAIL) throw new No(503, 'Quán chưa bật gửi email');
  const DB = env.DB, k = 'm:' + email, old = await DB.prepare('SELECT at, n FROM otps WHERE k = ?').bind(k).first(), same = old && now - old.at < 36e5;
  if (old && now - old.at < 6e4) throw new No(429, 'Vừa gửi mã rồi, chờ một phút rồi thử lại'); if (same && old.n >= 6) throw new No(429, 'Gửi mã nhiều lần quá, thử lại sau một giờ');
  await DB.prepare("DELETE FROM otps WHERE k <> 'key' AND at < ?").bind(now - 2 * 864e5).run();
  const hit = async (key, max) => { const r = await DB.prepare('INSERT INTO otps (k, at, n) VALUES (?1, ?2, 1) ON CONFLICT(k) DO UPDATE SET n = n + 1 RETURNING n').bind(key, now).first(); if (r.n > max) throw new No(429, 'Gửi mã nhiều lần quá, thử lại sau một giờ'); };
  await hit('ip:' + (req.headers.get('CF-Connecting-IP') || '') + ':' + Math.floor(now / 36e5), 20); await hit('all:' + dayOf(now), 400);
  let n; do n = crypto.getRandomValues(new Uint32Array(1))[0]; while (n >= 4294000000); const code = String(n % 1000000).padStart(6, '0');
  await DB.prepare('INSERT INTO otps (k, code, exp, tries, at, n) VALUES (?1, ?2, ?3, 0, ?4, ?5) ON CONFLICT(k) DO UPDATE SET code = ?2, exp = ?3, tries = 0, at = ?4, n = ?5').bind(k, await signTok(env, `otp.${email}.${code}`), now + OTP_MS, now, same ? old.n + 1 : 1).run();
  const shop = (await DB.prepare("SELECT v FROM settings WHERE k = 'shop'").first())?.v || 'GAMPOS', en = b.lang === 'en', esc = (t) => String(t).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  const line = en ? `Your ${shop} sign-in code` : `Mã đăng nhập ${shop} của bạn`, foot = en ? 'The code works for 10 minutes. Do not share it. If you did not ask for it, ignore this email.' : 'Mã dùng được trong 10 phút. Đừng đưa mã cho ai. Nếu bạn không yêu cầu thì bỏ qua email này.';
  try { await env.EMAIL.send({ to: email, from: { email: env.MAIL_FROM || 'bill@gampos.com', name: shop }, subject: `${code} · ${line}`, text: `${line}: ${code}\n\n${foot}`, html: `<div style="font-family:-apple-system,Segoe UI,Roboto,sans-serif;max-width:420px;margin:0 auto;color:#1c1b1a"><p>${esc(line)}</p><p style="font-size:34px;font-weight:700;letter-spacing:8px;margin:8px 0 16px">${code}</p><p style="color:#666">${esc(foot)}</p></div>` }); }
  catch (e) { await DB.prepare('UPDATE otps SET code = \'\', at = 0 WHERE k = ?').bind(k).run(); throw new No(502, 'Chưa gửi được email'); }
  return { ok: true };
}
// Đúng mã: email đã có tài khoản thì vào luôn; chưa có thì trả vé (15 phút) để nhập tên và số điện thoại
async function checkCode(env, b, now) {
  const email = String(b.email || '').trim().toLowerCase(), code = String(b.code || '').replace(/\D/g, ''), k = 'm:' + email;
  const r = code.length === 6 && (await env.DB.prepare("UPDATE otps SET tries = tries + 1 WHERE k = ?1 AND code <> '' AND exp > ?2 AND tries < 5 RETURNING code").bind(k, now).first());
  if (!r) throw new No(400, 'Mã không đúng hoặc đã hết hạn, gửi mã mới giúp nhé'); if (r.code !== (await signTok(env, `otp.${email}.${code}`))) throw new No(400, 'Mã chưa đúng');
  await env.DB.prepare("UPDATE otps SET code = '' WHERE k = ?").bind(k).run();
  const c = await env.DB.prepare('SELECT * FROM clients WHERE email = ? AND email_ok = 1').bind(email).first(); if (c) return { token: await tokenFor(env, c, now), me: meOf(c) };
  const exp = now + 15 * 60000; return { ticket: `${exp}.${await signTok(env, `new.${email}.${exp}`)}` };
}
async function joinMail(env, b, now) {
  const email = String(b.email || '').trim().toLowerCase(), [exp, sig] = String(b.ticket || '').split('.'), name = txt(b.name, 40), phone = phoneOf(b.phone);
  if (!(+exp > now) || sig !== (await signTok(env, `new.${email}.${exp}`))) throw new No(400, 'Hết giờ rồi, bạn đăng nhập lại giúp nhé');
  if (!name) throw new No(400, 'Nhập tên của bạn'); if (!phone) throw new No(400, 'Số điện thoại không hợp lệ');
  if (await env.DB.prepare('SELECT 1 FROM clients WHERE email = ? AND email_ok = 1').bind(email).first()) throw new No(409, 'Email này đã có tài khoản, bạn đăng nhập lại giúp nhé');
  // Số đã có tài khoản riêng thì không cho email lạ chiếm; trừ khi chính tài khoản đó đã ghi email này
  const old = await env.DB.prepare('SELECT * FROM clients WHERE phone = ?').bind(phone).first(); if (old && (old.email_ok || (old.pass && old.email !== email))) throw new No(409, old.pass ? 'Số này đã có tài khoản. Đăng nhập bằng số điện thoại, thêm email này trong Cài đặt tài khoản, rồi đăng nhập lại bằng email' : 'Số này đã gắn với một email khác');
  await env.DB.prepare('INSERT INTO clients (id, phone, name, find, created, email, email_ok) VALUES (?1, ?2, ?3, ?4, ?5, ?6, 1) ON CONFLICT(phone) DO UPDATE SET name = ?3, find = ?4, email = ?6, email_ok = 1').bind(old?.id || crypto.randomUUID(), phone, name, plain(name) + ' ' + phone, now, email).run();
  const c = await env.DB.prepare('SELECT * FROM clients WHERE phone = ?').bind(phone).first(); return { token: await tokenFor(env, c, now), me: meOf(c) };
}
async function account(env, req, act, b, now) {
  if (act === 'code') return sendCode(env, req, b, now); if (act === 'check') return checkCode(env, b, now); if (act === 'join') return joinMail(env, b, now);
  const phone = phoneOf(b.phone), pass = typeof b.pass === 'string' ? b.pass : '';
  if (act === 'login') {
    if (!phone || !pass) throw new No(400, 'Nhập số điện thoại và mật khẩu');
    const c = await env.DB.prepare('SELECT * FROM clients WHERE phone = ?').bind(phone).first();
    if (c && c.lock_until > now) throw new No(429, 'Sai nhiều lần, thử lại sau 15 phút');
    if (!c || !c.pass || (await derive(pass, c.salt)) !== c.pass) {
      if (c) await env.DB.prepare('UPDATE clients SET fails = fails + 1, lock_until = CASE WHEN fails + 1 >= 5 THEN ?2 ELSE lock_until END WHERE id = ?1').bind(c.id, now + LOCK).run();
      throw new No(400, c && !c.pass ? (c.email_ok ? 'Số này đăng nhập bằng email' : 'Số này chưa đặt mật khẩu, bấm Tạo tài khoản') : 'Sai số điện thoại hoặc mật khẩu');
    }
    await env.DB.prepare('UPDATE clients SET fails = 0, lock_until = 0 WHERE id = ?').bind(c.id).run();
    return { token: await tokenFor(env, c, now), me: meOf(c) };
  }
  if (act === 'signup') { // đủ số là tạo được; xác minh số điện thoại làm sau trong tài khoản
    const name = txt(b.name, 40); if (!name) throw new No(400, 'Nhập tên của bạn'); if (!phone) throw new No(400, 'Số điện thoại không hợp lệ'); if (pass.length < 6) throw new No(400, 'Mật khẩu ít nhất 6 ký tự');
    const old = await env.DB.prepare('SELECT * FROM clients WHERE phone = ?').bind(phone).first(); if (old?.pass || old?.email_ok) throw new No(409, old.pass ? 'Số này đã có tài khoản, bấm Đăng nhập' : 'Số này đăng nhập bằng email, bấm Đăng nhập');
    const salt = hex(crypto.getRandomValues(new Uint8Array(16))), h = await derive(pass, salt), id = old?.id || crypto.randomUUID();
    await env.DB.prepare("INSERT INTO clients (id, phone, name, find, created, pass, salt) VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7) ON CONFLICT(phone) DO UPDATE SET name = ?3, find = ?4, pass = ?6, salt = ?7, fails = 0, lock_until = 0").bind(id, phone, name, plain(name) + ' ' + phone, now, h, salt).run();
    const c = await env.DB.prepare('SELECT * FROM clients WHERE id = ?').bind(id).first(); return { token: await tokenFor(env, c, now), me: meOf(c) };
  }
  const c = await whoAmI(env, req, now); if (!c) throw new No(401, 'Mời bạn đăng nhập lại');
  if (act === 'me') return { me: meOf(c), orders: await history(env, c) };
  if (act === 'pass') { // tài khoản tạo lúc đặt đơn chưa có mật khẩu thì đặt mới; có rồi thì phải nhập mật khẩu cũ
    if (c.pass && (await derive(String(b.old || ''), c.salt)) !== c.pass) throw new No(400, 'Mật khẩu cũ chưa đúng'); if (pass.length < 6) throw new No(400, 'Mật khẩu ít nhất 6 ký tự');
    const salt = hex(crypto.getRandomValues(new Uint8Array(16))), h = await derive(pass, salt); await env.DB.prepare('UPDATE clients SET pass = ?2, salt = ?3 WHERE id = ?1').bind(c.id, h, salt).run();
    return { token: await tokenFor(env, { ...c, pass: h }, now), me: { ...meOf(c), hasPass: true } };
  }
  if (act === 'profile') { // Cài đặt tài khoản: tên, số điện thoại (cũng là tên đăng nhập), email. Đổi số thì số mới phải chưa có ai dùng và chờ xác minh lại
    const name = txt(b.name, 40), email = c.email_ok ? c.email : txt(b.email, 120).toLowerCase(); if (!name) throw new No(400, 'Nhập tên của bạn'); if (!phone) throw new No(400, 'Số điện thoại không hợp lệ');
    if (email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) throw new No(400, 'Email không hợp lệ');
    if (phone !== c.phone && (await env.DB.prepare('SELECT 1 FROM clients WHERE phone = ?').bind(phone).first())) throw new No(409, 'Số này đã có tài khoản khác dùng');
    await env.DB.prepare('UPDATE clients SET name = ?2, phone = ?3, email = ?4, find = ?5, verified = CASE WHEN phone = ?3 THEN verified ELSE 0 END WHERE id = ?1').bind(c.id, name, phone, email, plain(name) + ' ' + phone).run();
    const n = await env.DB.prepare('SELECT * FROM clients WHERE id = ?').bind(c.id).first(); return { token: await tokenFor(env, n, now), me: meOf(n) };
  }
  throw new No(404, 'Không tìm thấy');
}
class No extends Error { constructor(status, msg) { super(msg); this.status = status; } }
const json = (d, status = 200) => new Response(JSON.stringify(d), { status, headers: { 'Content-Type': 'application/json', 'Cache-Control': 'no-store', 'X-Content-Type-Options': 'nosniff' } });
const txt = (v, max) => (typeof v === 'string' ? v.replace(/[\u0000-\u001f]/g, ' ').trim().slice(0, max) : '');
const vn = (ms) => new Date(ms + 7 * 36e5).toISOString(), dayOf = (ms) => vn(ms).slice(0, 10);
const phoneOf = (v) => { const t = String(v || '').replace(/[\s.()-]/g, '').replace(/^\+?84(?=\d{9,10}$)/, '0'); return /^(0\d{8,10}|\+\d{8,15})$/.test(t) ? t : ''; };
// Quán có đang nhận đơn web không. Trả về lý do, trống là nhận được
function shut(s, now) {
  if (!s.web) return 'Chưa nhận đơn online'; // chưa có tài khoản ngân hàng thì khách trả tiền mặt ở quầy
  const hm = vn(now).slice(11, 16);
  if (s.open && !(s.open <= s.close ? hm >= s.open && hm < s.close : hm >= s.open || hm < s.close)) return 'Chưa mở cửa';
  // Không có máy Cashier nào mở quá 30 phút thì đơn vào không ai thấy. iPad tắt màn hình một lúc vẫn nhận đơn bình thường.
  // Có đặt giờ mở cửa mà đang trong giờ thì không nói là chưa mở cửa
  return now - s.wseen > LIVE ? (s.open ? 'Chưa nhận đơn online' : 'Chưa mở cửa') : '';
}
const bankOf = (s) => (s.bank_bin && s.bank_acc ? { bank_bin: s.bank_bin, bank_acc: s.bank_acc, bank_name: s.bank_name } : null);
const STORES = 'SELECT s.*, c.bank_bin, c.bank_acc, c.bank_name FROM stores s LEFT JOIN companies c ON c.id = s.company WHERE s.active = 1 AND s.depot = 0';
const svcOk = (i) => i.sale && !i.gone && i.price > 0; // dịch vụ: bán theo giờ cũng được
const shown = (i) => i.sale && !i.gone && !i.rd && i.unit !== 'hour' && i.price > 0 && !HIDE.test(i.name); // rd: món R&D đang thử, chưa bán

// Số ly đã bán của mỗi món, cộng mọi quán: đơn trên GAMPOS (trừ đơn hoàn) và số bán thời MePOS (old_items, khớp theo tên). Tính lại mỗi giờ, giữ ở settings 'shop_sold'
async function soldCounts(env, now) {
  const c = await env.DB.prepare("SELECT v FROM settings WHERE k = 'shop_sold'").first(), o = c && JSON.parse(c.v);
  if (o && now - o.at < 36e5) return o.n;
  const rows = (await env.DB.prepare("SELECT i.id, COALESCE((SELECT SUM(qty) FROM old_items x WHERE x.kind = 'item' AND x.name = i.name), 0) + COALESCE(s.n, 0) n FROM items i LEFT JOIN (SELECT l.value ->> 'item' id, SUM(l.value ->> 'qty') n FROM orders o, json_each(o.lines) l WHERE o.refund_at IS NULL GROUP BY 1) s ON s.id = i.id WHERE i.gone = 0").all()).results;
  const n = Object.fromEntries(rows.filter((r) => r.n > 0).map((r) => [r.id, Math.round(r.n)]));
  await env.DB.prepare("INSERT INTO settings (k, v) VALUES ('shop_sold', ?) ON CONFLICT(k) DO UPDATE SET v = excluded.v").bind(JSON.stringify({ at: now, n })).run();
  return n;
}
// Quán tắt Bookings (stores.booking = 0) thì không có nhóm dịch vụ, phòng, thiết bị trên trang khách
async function menu(env, sid, now) {
  const stores = (await env.DB.prepare(STORES + ' ORDER BY s.pos, s.name').all()).results, s = stores.find((x) => x.id === sid);
  const cfgRows = (await env.DB.prepare("SELECT k, v FROM settings WHERE k IN ('shop', 'web_pct', 'web_cap', 'brand_sold', 'voice_swaps')").all()).results, cfg = Object.fromEntries(cfgRows.map((r) => [r.k, r.v])), brand = cfg.shop || 'GAM Coffee'; // tên thương hiệu hiện trên đầu trang
  const out = { shop: brand, stores: stores.map((x) => ({ id: x.id, name: x.name, full: x.full || '', pics: JSON.parse(x.pics || '{}'), address: x.address, hours: x.open ? `${x.open}–${x.close}` : '', shut: shut(x, now), pays: bankOf(x) ? ['cash', 'transfer'] : ['cash'] })) };
  if (!s) return out;
  const [cats, items, tops, promos, channels, brands] = (await env.DB.batch(['SELECT id, name, service, ptype, brand FROM cats WHERE gone = 0 ORDER BY pos, name', 'SELECT id, cat, name, price, sizes, tops, sale, sold, unit, gone, pic, descr, people, stock, area, rd, says FROM items WHERE gone = 0 ORDER BY pos, name', 'SELECT id, name, one, list FROM tops WHERE gone = 0 ORDER BY rowid', 'SELECT data FROM promos WHERE gone = 0 ORDER BY name', 'SELECT id, name FROM channels WHERE gone = 0', 'SELECT id, sold FROM brands WHERE gone = 0'].map((q) => env.DB.prepare(q)))).map((r) => r.results);
  const sold = await soldCounts(env, now).catch(() => ({}));
  // Giờ hôm nay đã có người đặt của từng dịch vụ ở quán này, để trang Dịch vụ ghi ngay dưới tên
  const bk = (await env.DB.prepare("SELECT k.item, k.t1, k.t2 FROM bookings k JOIN web_orders w ON w.id = k.oid WHERE k.store = ?1 AND k.day = ?2 AND w.st <> 'no' ORDER BY k.t1").bind(s.id, dayOf(now)).all().catch(() => ({ results: [] }))).results;
  // Phòng/tầng cho thuê tháng: chỉ hiện khi đang trống (chưa có hợp đồng) và được bật hiện, để khách biết mà hỏi thuê; không đặt online
  const leased = new Set((await env.DB.prepare("SELECT item FROM leases WHERE store = ?1 AND gone = 0 AND (till = '' OR till >= ?2)").bind(s.id, dayOf(now)).all().catch(() => ({ results: [] }))).results.map((x) => x.item));
  const svcShow = (i) => (i.unit === 'month' ? i.sale && !leased.has(i.id) : true);
  const ways = JSON.parse(s.channels).filter((c) => WAYS.includes(c) && channels.some((x) => x.id === c)), svcCat = new Set(s.booking ? cats.filter((c) => c.service).map((c) => c.id) : []), brandSold = (bid) => { try { const m = bid ? JSON.parse(brands.find((b) => b.id === bid)?.sold || '{}') : JSON.parse(cfg.brand_sold || '{}'); return ways.some((c) => soldIn(m, s.id, c)); } catch { return true; } }, noCat = new Set(cats.filter((c) => (c.ptype === 'partner' && !s.partner) || (c.service && !s.booking) || !brandSold(c.brand || '')).map((c) => c.id)), // thương hiệu chỉ bán ở quán, kênh đã bật
    list = items.filter((i) => !noCat.has(i.cat) && (svcCat.has(i.cat) ? svcOk(i) && atStore(JSON.parse(i.sold), s.id) : shown(i) && ways.some((c) => soldIn(JSON.parse(i.sold), s.id, c)))); // hàng ký gửi chỉ ở quán có bật
  return { ...out, voice: JSON.parse(cfg.voice_swaps || '{}'), store: s.id, ways: ways.map((c) => ({ id: c, name: channels.find((x) => x.id === c).name })), cats: cats.filter((c) => !noCat.has(c.id) && (list.some((i) => i.cat === c.id) || (c.service && items.some((i) => i.cat === c.id && atStore(JSON.parse(i.sold), s.id))))).map((c) => ({ ...c, ptype: c.ptype || (c.service ? 'space' : 'food') })), // nhóm dịch vụ giữ lại cả khi chưa cho đặt online, để trang Dịch vụ vẫn hiện và khách gọi quán
    items: list.map((i) => ({ id: i.id, cat: i.cat, name: i.name, pic: i.pic, price: i.price, unit: i.unit, n: sold[i.id] || 0, sizes: JSON.parse(i.sizes), tops: JSON.parse(i.tops), says: JSON.parse(i.says || '[]'), ways: ways.filter((c) => soldIn(JSON.parse(i.sold), s.id, c)) })),
    // Dịch vụ (thuê phòng họp, thuê TV...): hiện ở menu trái nếu quán này có (Bán ở trong Admin). Đặt online được thì ok, chưa thì khách gọi quán
    svc: items.filter((i) => s.booking && svcCat.has(i.cat) && atStore(JSON.parse(i.sold), s.id) && svcShow(i)).map((i) => ({ id: i.id, cat: i.cat, name: i.name, descr: i.descr, pic: i.pic, unit: i.unit, people: i.people || 0, stock: i.stock || 0, area: i.area || 0, price: JSON.parse(i.sizes)[0]?.price ?? i.price, ok: i.unit !== 'month' && list.some((x) => x.id === i.id), busy: bk.filter((k) => k.item === i.id).map((k) => [vn(k.t1).slice(11, 16), vn(k.t2).slice(11, 16)]) })),
    tops: tops.map((t) => ({ id: t.id, name: t.name, one: !!t.one, list: JSON.parse(t.list) })),
    promos: withWeb(promos.map((p) => JSON.parse(p.data)), cfg).filter((p) => p.on && !p.hand && p.sources.some((c) => c === 'web' || ways.includes(c)) && (!p.stores?.length || p.stores.includes(s.id))) };
}

async function place(env, b, ip, now, req) {
  const oid = ID.test(b.id) ? b.id : ''; if (!oid) throw new No(400, 'Đơn không hợp lệ');
  if (await env.DB.prepare('SELECT 1 FROM web_orders WHERE id = ?').bind(oid).first()) return look(env, oid); // bấm hai lần hay gửi lại vẫn là một đơn
  const s = await env.DB.prepare(STORES + ' AND s.web = 1 AND s.id = ?').bind(String(b.store)).first(); if (!s) throw new No(409, 'Quán này chưa nhận đơn online');
  const why = shut(s, now); // đơn chỉ có đặt phòng (dịch vụ) thì đặt được cả ngoài giờ mở cửa, kiểm tra sau khi đọc món
  const ch = String(b.ch), name = txt(b.name, 40), phone = phoneOf(b.phone);
  if (!WAYS.includes(ch) || !JSON.parse(s.channels).includes(ch)) throw new No(400, 'Chọn tại quán hoặc mang đi');
  if (!name) throw new No(400, 'Nhập tên để quán gọi bạn'); if (!phone) throw new No(400, b.phone ? 'Số điện thoại không hợp lệ' : 'Nhập số điện thoại để quán gọi lại khi cần');
  if (!Array.isArray(b.lines) || !b.lines.length || b.lines.length > 30) throw new No(400, 'Đơn chưa có món');
  const ids = JSON.stringify([...new Set(b.lines.map((l) => String(l?.item)))]);
  const [items, tops, promos, sc] = (await env.DB.batch([env.DB.prepare('SELECT * FROM items WHERE id IN (SELECT value FROM json_each(?))').bind(ids), env.DB.prepare('SELECT * FROM tops WHERE gone = 0'), env.DB.prepare('SELECT data FROM promos WHERE gone = 0'), env.DB.prepare('SELECT id FROM cats WHERE service = 1 AND gone = 0')])).map((r) => r.results);
  const svc = new Set(sc.map((c) => c.id)), bks = [];
  const lines = b.lines.map((l) => {
    const it = items.find((x) => x.id === l.item), isSvc = it && svc.has(it.cat);
    if (!it || (isSvc ? !svcOk(it) || !atStore(JSON.parse(it.sold), s.id) : !shown(it) || !soldIn(JSON.parse(it.sold), s.id, ch))) throw new No(409, `${it ? it.name : 'Một món'} vừa hết hoặc không bán ở đây, bỏ ra khỏi giỏ giúp quán nhé`);
    if (!Number.isInteger(l.qty) || l.qty < 1 || l.qty > 30) throw new No(400, 'Số lượng không hợp lệ');
    if (isSvc && !s.booking) throw new No(409, 'Quán này không nhận đặt phòng');
    let book = null; // dịch vụ: ngày, giờ bắt đầu, số giờ. Giá theo giờ thì số giờ là số lượng; giá theo lần thì số lượng 1, số giờ ghi ở book.h
    if (isSvc) {
      const d = String(l.book?.day || ''), t = String(l.book?.t || ''), hrs = it.unit === 'hour' ? l.qty : Number(l.book?.h);
      if (!/^\d{4}-\d{2}-\d{2}$/.test(d) || !/^([01]\d|2[0-3]):[0-5]\d$/.test(t) || !Number.isInteger(hrs) || hrs < 1 || hrs > 12 || (it.unit !== 'hour' && l.qty !== 1)) throw new No(400, `${it.name}: chọn ngày, giờ bắt đầu và số giờ`);
      const t1 = Date.parse(`${d}T${t}:00+07:00`), t2 = t1 + hrs * 36e5;
      if (!(t1 > now - 15 * 60000) || t1 > now + 60 * 864e5) throw new No(400, `${it.name}: giờ đặt đã qua hoặc xa quá`);
      book = { day: d, t, end: vn(t2).slice(11, 16), ...(it.unit === 'hour' ? {} : { h: hrs }) }; bks.push({ item: it.id, name: it.name, day: d, t1, t2, stock: it.stock || 1 }); // thiết bị có số lượng: trùng giờ được tới khi hết
    }
    const sizes = JSON.parse(it.sizes), sz = sizes.length ? sizes.find((z) => z.id === l.size) : null; if (sizes.length && !sz) throw new No(409, `${it.name}: chọn lại size`);
    const own = JSON.parse(it.tops), want = [...new Set(Array.isArray(l.tops) ? l.tops : [])].slice(0, 20), got = [];
    for (const g of tops) { const on = JSON.parse(g.list).filter((t) => want.includes(t.id) && (own.includes(g.id) || own.includes(t.id))); if (g.one && on.length > 1) throw new No(400, `${it.name}: ${g.name} chỉ chọn một`); got.push(...on); }
    if (got.length !== want.length) throw new No(409, `${it.name}: lựa chọn thêm đã đổi, chọn lại giúp quán nhé`);
    return { item: it.id, cat: it.cat, name: it.name, size: sz ? { id: sz.id, name: sz.name } : null, tops: got.map((t) => ({ id: t.id, name: t.name, price: t.price })), note: book ? `${book.day.slice(8)}/${book.day.slice(5, 7)} ${book.t}–${book.end}` : txt(l.note, 80), qty: l.qty, ...(book ? { book } : {}), unit: (sz ? sz.price : it.price) + got.reduce((n, t) => n + t.price, 0) };
  });
  if (why && !(bks.length && lines.every((l) => l.book))) throw new No(409, why);
  if (lines.reduce((n, l) => n + l.qty, 0) > 50) throw new No(400, 'Đơn lớn quá, mời bạn đặt ở quầy');
  const ptcats = {}; for (const c of (await env.DB.prepare('SELECT id, service, ptype FROM cats').all()).results) (ptcats[c.ptype || (c.service ? 'space' : 'food')] ||= []).push(c.id);
  const gross = lines.reduce((n, l) => n + l.unit * l.qty, 0), pr = bestPromo(withWeb(promos.map((p) => JSON.parse(p.data)), Object.fromEntries((await env.DB.prepare("SELECT k, v FROM settings WHERE k IN ('web_pct', 'web_cap')").all()).results.map((r) => [r.k, r.v]))), { store: s.id, ch, web: true, app: false, at: now, pick: '', ptcats, lines: lines.map((l) => ({ item: l.item, cat: l.cat, qty: l.qty, base: l.unit - l.tops.reduce((n, t) => n + t.price, 0), sum: l.unit * l.qty })) }), total = gross - (pr?.off || 0);
  if (b.total !== total) throw new No(409, 'Giá vừa thay đổi, xem lại giỏ hàng giúp quán nhé');
  // Giờ đặt không được trùng với đơn khác còn hiệu lực, hay trùng nhau trong cùng đơn
  for (const [i, x] of bks.entries()) {
    const same = bks.filter((y, j) => j < i && y.item === x.item && y.t1 < x.t2 && y.t2 > x.t1).length; if (same >= x.stock) throw new No(409, `${x.name}: hai lần đặt trong giỏ bị trùng giờ`);
    const used = (await env.DB.prepare("SELECT COUNT(*) n FROM bookings k JOIN web_orders w ON w.id = k.oid WHERE k.item = ?1 AND k.store = ?4 AND k.t1 < ?3 AND k.t2 > ?2 AND w.st <> 'no'").bind(x.item, x.t1, x.t2, s.id).first()).n; if (used + same >= x.stock) throw new No(409, x.stock > 1 ? `${x.name}: giờ này đã hết, chọn giờ khác giúp quán nhé` : `${x.name}: giờ này vừa có người đặt, chọn giờ khác giúp quán nhé`);
  }
  // Chặn phá: mỗi số điện thoại tối đa 2 đơn đang chờ, mỗi mạng (wifi quán dùng chung) tối đa 30 đơn trong 10 phút, mỗi quán tối đa 60 đơn đang chờ
  const pay = b.pay === 'transfer' && bankOf(s) ? 'transfer' : 'cash'; // tiền mặt: khách ra quầy trả, thu ngân thu tiền rồi mới nhận đơn
  const k = 'web:' + ip, day = dayOf(now), [mine, all, t] = (await env.DB.batch([env.DB.prepare("SELECT COUNT(*) n FROM web_orders WHERE store = ?1 AND st = 'wait' AND at > ?2 AND phone = ?3 AND phone <> ''").bind(s.id, now - WAIT, phone), env.DB.prepare("SELECT COUNT(*) n FROM web_orders WHERE store = ?1 AND st = 'wait' AND at > ?2").bind(s.id, now - WAIT), env.DB.prepare('SELECT n, until FROM tries WHERE k = ?').bind(k)])).map((r) => r.results[0]);
  if (mine.n >= 2) throw new No(429, 'Bạn đang có 2 đơn chờ quán nhận, mời bạn tới quầy'); if (all.n >= 60 || (t && t.until > now && t.n >= 30)) throw new No(429, 'Đang có nhiều đơn quá, mời bạn gọi món ở quầy');
  await env.DB.batch([
    env.DB.prepare('INSERT INTO tries (k, n, until) VALUES (?1, 1, ?2) ON CONFLICT(k) DO UPDATE SET n = CASE WHEN until > ?3 THEN n + 1 ELSE 1 END, until = CASE WHEN until > ?3 THEN until ELSE ?2 END').bind(k, now + 600000, now),
    env.DB.prepare('INSERT INTO web_orders (id, store, day, no, at, ch, name, phone, lines, discount, cuts, total, memo, pay) VALUES (?1, ?2, ?3, (SELECT COALESCE(MAX(no), 0) + 1 FROM web_orders WHERE store = ?2 AND day = ?3), ?4, ?5, ?6, ?7, ?8, ?9, ?10, ?11, ?12, ?13) ON CONFLICT(id) DO NOTHING').bind(oid, s.id, day, now, lines.length && lines.every((l) => svc.has(l.cat)) ? 'booking' : ch, name, phone, JSON.stringify(lines.map(({ cat, ...l }) => l)), pr?.off || 0, JSON.stringify(pr?.cuts || []), total, 'GAM' + String(now).slice(-6), pay),
    env.DB.prepare("DELETE FROM web_orders WHERE at < ?1 AND st <> 'ok' AND NOT EXISTS (SELECT 1 FROM bookings k WHERE k.oid = web_orders.id AND k.t2 > ?2)").bind(now - 7 * 864e5, now),
    ...bks.map((x) => env.DB.prepare('INSERT INTO bookings (id, oid, store, item, name, day, t1, t2, at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)').bind(crypto.randomUUID(), oid, s.id, x.item, x.name, x.day, x.t1, x.t2, now)),
  ]);
  // Đặt đơn không đăng nhập: tự tạo tài khoản theo số điện thoại (chưa có mật khẩu). Máy vừa đặt được giữ phiên để xem lịch sử, khi số đó chưa có mật khẩu
  await env.DB.prepare("INSERT INTO clients (id, phone, name, find, created) VALUES (?1, ?2, ?3, ?4, ?5) ON CONFLICT(phone) DO UPDATE SET name = ?3, find = ?4 WHERE clients.name = ''").bind(crypto.randomUUID(), phone, name, plain(name) + ' ' + phone, now).run();
  const c = await env.DB.prepare('SELECT * FROM clients WHERE phone = ?').bind(phone).first(), who = await whoAmI(env, req, now);
  const out = await look(env, oid); if (c && ((!c.pass && !c.email_ok) || who?.id === c.id)) { out.auth = { token: who?.id === c.id ? req.headers.get('X-Shop-Token') : await tokenFor(env, c, now), me: meOf(c) }; }
  return out;
}
// Đơn tại quầy: khách quét mã QR trên bill để xem món nào xong và nhận thông báo. Chỉ xem được trong một ngày
async function counter(env, oid) {
  const o = await env.DB.prepare('SELECT o.id, o.no, o.store, o.at, o.ch, o.lines, o.total, o.mode, o.discount, o.promo, o.refund_at, o.buyer, s.name sname, s.address, k.done, k.ticks, t.push FROM orders o LEFT JOIN stores s ON s.id = o.store LEFT JOIN kitchen k ON k.id = o.id LEFT JOIN track_push t ON t.id = o.id WHERE o.id = ?').bind(oid).first();
  if (!o || Date.now() - o.at > 30 * 864e5) throw new No(404, 'Không tìm thấy đơn'); // bill điện tử xem được 30 ngày
  const st = o.refund_at ? 'no' : o.done ? 'done' : 'ok', einv = o.refund_at ? null : await einvOf(env, o.id);
  return { id: o.id, st, why: o.refund_at ? 'Đơn đã huỷ' : null, no: o.no, ono: o.no, at: o.at, store: { id: o.store, name: o.sname, address: o.address }, ch: o.ch, name: '', counter: true, einv: einv && { series: einv.series, no: einv.no, code: einv.code, link: einv.link, test: einv.mode === 'sandbox' }, buyer: o.buyer ? JSON.parse(o.buyer) : null, buyer_ok: Date.now() - o.at < 864e5,
    lines: JSON.parse(o.lines).filter((l) => !l.hour).map((l) => ({ name: l.name, size: typeof l.size === 'string' ? { name: l.size } : l.size || null, tops: (l.tops || []).map((t) => ({ name: t.name })), qty: l.qty, unit: l.unit ?? (l.sum && l.qty ? Math.round(l.sum / l.qty) : 0), note: l.note || '', sum: l.sum })),
    discount: o.discount || 0, cuts: o.discount ? [{ name: o.promo || 'Giảm giá', off: o.discount }] : [], total: o.total, memo: '', said: true, pay: o.mode, paid: true, bank: null, bell: !!o.push, ready: st === 'ok' ? JSON.parse(o.ticks || '[]') : [] };
}
// Đơn của khách. Ai có mã đơn (dãy ngẫu nhiên dài) mới xem được, không trả số điện thoại
async function look(env, oid) {
  const w = await env.DB.prepare('SELECT w.*, s.name sname, s.address, c.bank_bin, c.bank_acc, c.bank_name, o.no ono, o.refund_at, o.buyer obuyer, k.done, k.ticks FROM web_orders w LEFT JOIN stores s ON s.id = w.store LEFT JOIN companies c ON c.id = s.company LEFT JOIN orders o ON o.id = w.id LEFT JOIN kitchen k ON k.id = w.id WHERE w.id = ?').bind(oid).first();
  if (!w) return counter(env, oid);
  const st = w.st === 'no' ? 'no' : w.ono ? (w.refund_at ? 'no' : w.done ? 'done' : 'ok') : w.st === 'ok' || Date.now() - w.at > WAIT ? 'gone' : 'wait';
  const einv = w.ono && !w.refund_at ? await einvOf(env, w.id) : null;
  return { id: w.id, st, why: w.why, no: w.no, ono: w.ono, at: w.at, store: { id: w.store, name: w.sname, address: w.address }, ch: w.ch, name: w.name, lines: JSON.parse(w.lines), discount: w.discount, cuts: JSON.parse(w.cuts), total: w.total, memo: w.memo, said: !!w.said, pay: w.pay, bank: st === 'wait' && w.pay === 'transfer' ? bankOf(w) : null, bell: !!w.push, ready: st === 'ok' ? JSON.parse(w.ticks || '[]') : [], einv: einv && { series: einv.series, no: einv.no, code: einv.code, link: einv.link, test: einv.mode === 'sandbox' }, buyer: w.obuyer ? JSON.parse(w.obuyer) : null, buyer_ok: !!w.ono && Date.now() - w.at < 864e5 };
}
// path: phần sau /api/shop
// ---- Nghe khách gọi món: nhận một câu (wav 16k), trả về chữ. Không lưu tiếng, không lưu chữ ----
// Đang tắt (1/1/2027): AI lúc nhanh lúc chậm (0,5 tới 7 giây) và có lúc tự thêm món khách không gọi, nên quay về bộ nghe của máy. Đổi thành true là mở lại
const HEAR_ON = false, HEAR_MODEL = '@cf/openai/whisper-large-v3-turbo', HEAR_MAX = 420000, HEAR_TEXT = new WeakMap(); // nhớ theo từng database, để menu của thương hiệu này không lẫn sang thương hiệu khác
// Câu mớm cho bộ nghe: tên món trong menu, tên tiếng Anh đặt cuối vì bộ nghe nhớ phần cuối nhất. Càng ngắn càng nhanh và càng đúng, nên chỉ lấy khoảng 300 chữ cái
async function hearHint(env, now) {
  const c = HEAR_TEXT.get(env.DB); if (c && now - c.at < 3e5) return c.t;
  const rows = (await env.DB.prepare("SELECT i.name FROM items i JOIN cats c ON c.id = i.cat WHERE i.sale = 1 AND i.gone = 0 AND i.rd = '' AND c.service = 0 AND c.ptype <> 'partner'").all().catch(async () => env.DB.prepare('SELECT name FROM items WHERE sale = 1').all())).results;
  const plain = (n) => n.replace(/\(.*?\)|["“”]|premium/gi, ' ').replace(/\s*-\s*/g, ' ').replace(/[.\s]+/g, ' ').trim(), names = [...new Set(rows.map((r) => plain(r.name)))].filter((n) => n.length > 2 && n.length < 26 && !/whis|grab|250/i.test(n));
  const eng = names.filter((n) => /latte|cappu|espress|americ|cold ?brew|matcha|macchi|almond|oat|romand|mocha|caramel|croissant|wasan|smoothie|soda/i.test(n)), viet = names.filter((n) => !eng.includes(n)), seen = new Set(), take = (l, max) => { let t = ''; for (const n of l) { const w = n.toLowerCase().split(' '); if ((t + n).length < max && w.some((x) => !seen.has(x))) { w.forEach((x) => seen.add(x)); t += (t ? ', ' : '') + n; } } return t; }; // mỗi tên phải góp ít nhất một chữ mới
  const t = `Cho một ly nóng, hai ly ít đá, ba ly ít ngọt. ${take(viet, 110)}, ${take(eng, 200)}.`; HEAR_TEXT.set(env.DB, { t, at: now }); return t;
}
async function hearOne(req, env, now) {
  if (!HEAR_ON || !env.AI) throw new No(503, 'Chưa bật bộ nghe'); const len = Number(req.headers.get('Content-Length') || 0); if (len > HEAR_MAX) throw new No(413, 'Câu nói dài quá');
  const buf = new Uint8Array(await req.arrayBuffer()); if (buf.length > HEAR_MAX || buf.length < 4000 || String.fromCharCode(...buf.slice(0, 4)) !== 'RIFF') throw new No(400, 'Tiếng ghi không đúng');
  // Chặn phá: mỗi mạng 150 câu trong 10 phút, cả hệ thống 6000 câu một ngày
  const ip = req.headers.get('CF-Connecting-IP') || '', hit = async (k, max) => { const r = await env.DB.prepare('INSERT INTO otps (k, at, n) VALUES (?1, ?2, 1) ON CONFLICT(k) DO UPDATE SET n = n + 1 RETURNING n').bind(k, now).first(); if (r.n > max) throw new No(429, 'Nói hơi nhiều, thử lại sau ít phút'); };
  const gate = Promise.all([hit(`ear:${ip}:${Math.floor(now / 6e5)}`, 150), hit(`ear:${dayOf(now)}`, 6000), Math.random() < 0.02 && env.DB.prepare("DELETE FROM otps WHERE k LIKE 'ear:%' AND at < ?").bind(now - 2 * 864e5).run()]); // đếm lượt cùng lúc với nghe cho khỏi chờ
  let bin = ''; for (let i = 0; i < buf.length; i += 32768) bin += String.fromCharCode(...buf.subarray(i, i + 32768));
  const lang = new URL(req.url).searchParams.get('lang') === 'en' ? 'en' : 'vi', hint = await hearHint(env, now), [r] = await Promise.all([Promise.race([env.AI.run(HEAR_MODEL, { audio: btoa(bin), language: lang, initial_prompt: hint, beam_size: 1, condition_on_previous_text: false }), new Promise((_, no) => setTimeout(() => no(new No(504, 'Bộ nghe chậm quá')), 10000))]), gate]);
  const text = String(r?.text || '').replace(/\s+/g, ' ').trim(), sec = (buf.length - 44) / 32000, seg = r?.segments?.[0];
  // Bộ nghe hay tự bịa khi chỉ có tiếng ồn: câu quen của video, câu dài vô lý so với thời lượng, hoặc nó tự báo là không có tiếng người
  if (/subscribe|đăng ký kênh|theo dõi|la la school|ghiền mì gõ|video hấp dẫn|cảm ơn các bạn/i.test(text) || text.split(' ').length > sec * 7 + 3 || seg?.no_speech_prob > 0.8) return { text: '' };
  // Chỉ có tiếng ồn thì nó hay chép lại câu mớm: trúng nguyên một đoạn từ 3 món trở lên là bỏ
  const flat = (x) => x.toLowerCase().replace(/[^\p{L}\d]+/gu, ' ').trim(); if (text.split(',').length > 2 && flat(hint).includes(flat(text))) return { text: '' };
  return { text: text.slice(0, 300), ms: Date.now() - now };
}
export async function shopApi(req, env, path) {
  try {
    const now = Date.now(), url = new URL(req.url), [, a, oid, act] = path.split('/');
    if (req.method === 'POST') { const o = req.headers.get('Origin'); if (o && new URL(o).host !== url.host) throw new No(403, 'Sai nguồn truy cập'); }
    if (a === 'menu' && req.method === 'GET') return json(await menu(env, url.searchParams.get('store') || '', now));
    if (a === 'miss' && req.method === 'POST') { // câu voice chưa hiểu, mỗi câu một dòng đếm số lần, giữ tối đa 60 ngày
      const b = await req.json().catch(() => null), t = String(b?.t || '').replace(/\s+/g, ' ').trim().slice(0, 80), day = `miss:${dayOf(now)}`; if (t.length < 3 || /\d{3}/.test(t)) return json({ ok: 1 });
      const c = await env.DB.prepare('INSERT INTO otps (k, at, n) VALUES (?1, ?2, 1) ON CONFLICT(k) DO UPDATE SET n = n + 1 RETURNING n').bind(day, now).first(); if (c.n > 500) return json({ ok: 1 }); if (c.n === 1) await env.DB.prepare('DELETE FROM voice_miss WHERE at < ?').bind(now - 60 * 864e5).run();
      await env.DB.prepare('INSERT INTO voice_miss (t, n, at, src, got) VALUES (?1, 1, ?2, ?3, ?4) ON CONFLICT(t) DO UPDATE SET n = n + 1, at = ?2, got = ?4').bind(t, now, url.host === 'gamcoffee.com' ? 'guest' : 'pos', String(b.got || '').slice(0, 120)).run(); return json({ ok: 1 });
    }
    if (a === 'hear') { if (req.method === 'GET') return json({ on: HEAR_ON && !!env.AI }); if (req.method === 'POST') return json(await hearOne(req, env, now)); }
    if (a === 'busy' && req.method === 'GET') { // giờ đã có người đặt của một dịch vụ trong một ngày
      const d = url.searchParams.get('day') || '', it = url.searchParams.get('item') || ''; if (!/^\d{4}-\d{2}-\d{2}$/.test(d)) throw new No(400, 'Ngày không hợp lệ');
      const t0 = Date.parse(d + 'T00:00:00+07:00'), { results } = await env.DB.prepare("SELECT k.t1, k.t2 FROM bookings k JOIN web_orders w ON w.id = k.oid WHERE k.item = ?1 AND k.t1 < ?3 AND k.t2 > ?2 AND (?4 = '' OR k.store = ?4) AND w.st <> 'no' ORDER BY k.t1").bind(it, t0, t0 + 864e5, url.searchParams.get('store') || '').all();
      return json({ busy: results.map((r) => [vn(r.t1).slice(11, 16), vn(r.t2).slice(11, 16)]) });
    }
    if (a === 'orders' && req.method === 'POST' && !oid) { const b = await req.json().catch(() => null); if (!b || typeof b !== 'object') throw new No(400, 'Đơn không hợp lệ'); return json(await place(env, b, req.headers.get('CF-Connecting-IP') || '-', now, req)); }
    if (a === 'account' && (req.method === 'POST' || (req.method === 'GET' && oid === 'me'))) { const b = req.method === 'POST' ? await req.json().catch(() => ({})) : {}; return json(await account(env, req, oid, b && typeof b === 'object' ? b : {}, now)); }
    if (a === 'photo' && req.method === 'GET') { // ảnh món, ai cũng xem được. Đổi ảnh thì đường link đổi theo (?v=) nên máy khách giữ được lâu
      const p = ID.test(oid || '') && (await env.DB.prepare('SELECT data FROM photos WHERE item = ?').bind(oid).first()); if (!p) throw new No(404, 'Không tìm thấy');
      return new Response(Uint8Array.from(atob(p.data), (c) => c.charCodeAt(0)), { headers: { 'Content-Type': 'image/jpeg', 'Cache-Control': 'public, max-age=31536000, immutable', 'X-Content-Type-Options': 'nosniff' } });
    }
    if (a === 'sphoto' && req.method === 'GET') { // ảnh bìa và bộ ảnh của quán
      const p = /^s[cg]:[A-Za-z0-9-]{8,40}(:[a-f0-9]{8})?$/.test(oid || '') && (await env.DB.prepare('SELECT data FROM photos WHERE item = ?').bind(oid).first()); if (!p) throw new No(404, 'Không tìm thấy');
      return new Response(Uint8Array.from(atob(p.data), (c) => c.charCodeAt(0)), { headers: { 'Content-Type': 'image/jpeg', 'Cache-Control': 'public, max-age=31536000, immutable', 'X-Content-Type-Options': 'nosniff' } });
    }
    if ((a === 'logo' || a === 'brand') && req.method === 'GET') { // logo kênh bán (logo/<kênh>) hay thương hiệu (brand/<thương hiệu>)
      const p = /^[A-Za-z0-9_-]{2,40}$/.test(oid || '') && (await env.DB.prepare('SELECT data FROM photos WHERE item = ?').bind((a === 'logo' ? 'ch:' : 'br:') + oid).first()); if (!p) throw new No(404, 'Không tìm thấy');
      return new Response(Uint8Array.from(atob(p.data), (c) => c.charCodeAt(0)), { headers: { 'Content-Type': 'image/jpeg', 'Cache-Control': 'public, max-age=31536000, immutable', 'X-Content-Type-Options': 'nosniff' } });
    }
    if (a === 'key' && req.method === 'GET') return json({ key: await pushKey(env) });
    if (a === 'orders' && ID.test(oid || '')) {
      if (req.method === 'GET' && !act) return json(await look(env, oid));
      if (req.method === 'POST' && act === 'mail') return json(await mailBill(env, oid, (await req.json().catch(() => ({}))).email));
      if (req.method === 'POST' && act === 'buyer') { // khách tự nhập thông tin công ty để lấy hoá đơn, trong ngày mua
        const o = await env.DB.prepare('SELECT at, refund_at FROM orders WHERE id = ?').bind(oid).first(); if (!o || o.refund_at || now - o.at > 864e5) throw new No(409, 'Chỉ lấy hoá đơn công ty trong ngày mua, mời bạn liên hệ quán');
        try { await einvBuyer(env, oid, await req.json().catch(() => ({}))); } catch (e) { if (e instanceof EvErr) throw new No(400, e.message); throw e; }
        return json(await look(env, oid));
      }
      if (req.method === 'POST' && act === 'said') { await env.DB.prepare("UPDATE web_orders SET said = ? WHERE id = ? AND st = 'wait' AND said IS NULL").bind(now, oid).run(); return json(await look(env, oid)); }
      if (req.method === 'POST' && act === 'push') { const b = await req.json().catch(() => ({})); if (!okPush(b.endpoint)) throw new No(400, 'Trình duyệt này chưa nhận được thông báo'); const r = await env.DB.prepare('UPDATE web_orders SET push = ? WHERE id = ?').bind(b.endpoint, oid).run(); if (!r.meta.changes) await env.DB.prepare('INSERT INTO track_push (id, push, at) SELECT id, ?2, ?3 FROM orders WHERE id = ?1 AND at > ?3 - 864e5 ON CONFLICT(id) DO UPDATE SET push = ?2, at = ?3').bind(oid, b.endpoint, now).run(); await env.DB.prepare('DELETE FROM track_push WHERE at < ?').bind(now - 2 * 864e5).run(); return json(await look(env, oid)); }
      if (req.method === 'POST' && act === 'cancel') { // chỉ huỷ được trong 30 giây đầu (thêm 5 giây cho mạng chậm)
        const w = await env.DB.prepare('SELECT at, st, lines FROM web_orders WHERE id = ?').bind(oid).first(), onlyBk = !!w && JSON.parse(w.lines || '[]').every((l) => l.book); // đơn chỉ có đặt chỗ: huỷ được tới khi quán nhận
        if (w?.st === 'wait' && !onlyBk && now - w.at > 35000) throw new No(409, 'Đã quá 30 giây, muốn huỷ đơn mời bạn báo quầy');
        await env.DB.prepare("UPDATE web_orders SET st = 'no', why = 'Bạn đã huỷ đơn' WHERE id = ?1 AND st = 'wait' AND NOT EXISTS (SELECT 1 FROM orders WHERE id = ?1)").bind(oid).run(); return json(await look(env, oid)); }
    }
    throw new No(404, 'Không tìm thấy');
  } catch (e) { if (e instanceof No) return json({ error: e.message }, e.status); console.error(e); return json({ error: 'Có lỗi xảy ra, thử lại giúp quán nhé' }, 500); }
}
// Gửi bill qua email cho khách (khách tự nhập email trên trang bill). Cần bật Email Sending cho tên miền gửi trên Cloudflare, có binding EMAIL
const MAIL_OK = /^[^\s@]{1,64}@[^\s@]{1,190}\.[A-Za-z]{2,}$/;
async function mailBill(env, oid, email) {
  email = String(email || '').trim().toLowerCase(); if (!MAIL_OK.test(email)) throw new No(400, 'Email chưa đúng');
  if (!env.EMAIL) throw new No(503, 'Quán chưa bật gửi email');
  const o = await look(env, oid), code = o.ono ? '#' + String(o.ono).padStart(3, '0') : '#W' + String(o.no).padStart(2, '0'), vnd = (n) => Math.round(n).toLocaleString('vi-VN') + 'đ', esc = (t) => String(t ?? '').replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  const biz = await env.DB.prepare("SELECT v FROM settings WHERE k = 'shop'").first(), shop = biz?.v || 'GAMPOS', from = (env.MAIL_FROM || 'bill@gampos.com');
  const when = new Date(o.at).toLocaleString('vi-VN', { timeZone: 'Asia/Ho_Chi_Minh', dateStyle: 'short', timeStyle: 'short' });
  const rows = o.lines.map((l) => [`${l.qty} x ${l.name}${l.size?.name ? ` (${l.size.name})` : ''}${l.tops?.length ? ' + ' + l.tops.map((t) => t.name).join(', ') : ''}`, vnd(l.sum ?? (l.unit || 0) * l.qty)]);
  const sums = [...(o.cuts.length ? [['Tạm tính', vnd(o.total + o.discount)], ...o.cuts.map((c) => [c.name, '−' + vnd(c.off)])] : []), ['Tổng', vnd(o.total)]];
  const text = [`${shop} · ${o.store.name}`, o.store.address, `Đơn ${code} · ${when}`, '', ...rows.map((r) => r.join('  ')), '', ...sums.map((r) => r.join(': ')), o.paid ? `Đã thanh toán · ${o.pay === 'transfer' ? 'Chuyển khoản' : 'Tiền mặt'}` : '', '', 'Cảm ơn bạn!'].filter((x) => x !== undefined).join('\n');
  const tr = (a, b, bold) => `<tr><td style="padding:6px 0;${bold ? 'font-weight:700' : ''}">${esc(a)}</td><td style="padding:6px 0;text-align:right;white-space:nowrap;${bold ? 'font-weight:700' : ''}">${esc(b)}</td></tr>`;
  const html = `<div style="font-family:-apple-system,Segoe UI,Roboto,sans-serif;max-width:480px;margin:0 auto;color:#1c1b1a"><h2 style="margin:0 0 4px">${esc(shop)} · ${esc(o.store.name)}</h2><p style="margin:0 0 16px;color:#666">${esc(o.store.address || '')}<br>Đơn ${esc(code)} · ${esc(when)}</p><table style="width:100%;border-collapse:collapse;border-top:1px solid #eee;border-bottom:1px solid #eee">${rows.map((r) => tr(r[0], r[1])).join('')}</table><table style="width:100%;border-collapse:collapse">${sums.map((r, i) => tr(r[0], r[1], i === sums.length - 1)).join('')}</table>${o.paid ? `<p style="color:#666">Đã thanh toán · ${o.pay === 'transfer' ? 'Chuyển khoản' : 'Tiền mặt'}</p>` : ''}<p>Cảm ơn bạn!</p></div>`;
  try { await env.EMAIL.send({ to: email, from: { email: from, name: shop }, subject: `Bill ${code} · ${shop} ${o.store.name}`, text, html }); } catch (e) { throw new No(502, e.code === 'E_RATE_LIMIT_EXCEEDED' || e.code === 'E_DAILY_LIMIT_EXCEEDED' ? 'Quán gửi email hơi nhiều, thử lại sau ít phút' : 'Chưa gửi được email'); }
  return { ok: true };
}
