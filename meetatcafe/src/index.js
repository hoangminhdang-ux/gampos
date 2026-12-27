// meetatcafe.com: đặt phòng riêng ở quán cà phê. Trang tĩnh (public/index.html) và API.
// Quán dùng GAMPOS (hiện là GAM Coffee): phòng = Dịch vụ, giờ trống và lượt đặt lấy thẳng từ database POS qua code shop.js dùng chung (binding DB).
// Quán ngoài: tự đăng ký, tạo phòng, menu, duyệt yêu cầu; dữ liệu ở database riêng của Meet at Cafe (binding MAC).
import { shopApi } from '../../gam-pos/src/shop.js';
import { bestPromo } from '../../gam-pos/public/promo.js';

class No extends Error { constructor(status, msg) { super(msg); this.status = status; } }
const json = (d, status = 200, headers = {}) => new Response(JSON.stringify(d), { status, headers: { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store', ...headers } });
const ID = /^[A-Za-z0-9_-]{4,60}$/, PHONE = /^0\d{9}$/, DAY = /^\d{4}-\d{2}-\d{2}$/;
const KINDS = ['private', 'zone', 'whole'], LAYS = ['', 'meeting', 'class', 'group', 'theater', 'stand'], STS = ['wait', 'ok', 'no', 'off'];
const uid = () => crypto.randomUUID(), now = () => Date.now();
const str = (v, max, what) => { const s = String(v ?? '').trim(); if (!s) throw new No(400, 'Nhập ' + what); if (s.length > max) throw new No(400, what + ' dài quá'); return s; };
const opt = (v, max) => String(v ?? '').trim().slice(0, max);
const int = (v, lo, hi, what) => { const n = Number(v); if (!Number.isInteger(n) || n < lo || n > hi) throw new No(400, what + ' không hợp lệ'); return n; };
const vnDay = (t) => new Date(t + 7 * 36e5).toISOString().slice(0, 10), todayVN = () => vnDay(now()), hourVN = () => new Date(now() + 7 * 36e5).getUTCHours();
const past = (day, h) => day < todayVN() || (day === todayVN() && h <= hourVN());
const GAM = 'gam:'; // mã quán GAMPOS trên Meet at Cafe: gam:<mã cửa hàng>

// ---------- mật khẩu và phiên chủ quán ----------
const hex = (b) => [...new Uint8Array(b)].map((x) => x.toString(16).padStart(2, '0')).join('');
async function hashPass(pass, salt) {
  const key = await crypto.subtle.importKey('raw', new TextEncoder().encode(pass), 'PBKDF2', false, ['deriveBits']);
  return hex(await crypto.subtle.deriveBits({ name: 'PBKDF2', hash: 'SHA-256', salt: new TextEncoder().encode(salt), iterations: 100000 }, key, 256));
}
const cookieOf = (req) => Object.fromEntries((req.headers.get('Cookie') || '').split(';').map((c) => c.trim().split('=')).filter((x) => x[0]));
async function whoAmI(env, req) {
  const t = cookieOf(req).mac; if (!t || !/^[a-f0-9-]{36}$/.test(t)) return null;
  const s = await env.MAC.prepare('SELECT m.id, m.phone, m.name FROM sessions s JOIN merchants m ON m.id = s.merchant WHERE s.token = ? AND s.at > ?').bind(t, now() - 90 * 864e5).first();
  return s || null;
}
const setCookie = (t, u) => ({ 'Set-Cookie': `mac=${t}; Path=/; HttpOnly;${u.protocol === 'https:' ? ' Secure;' : ''} SameSite=Lax; Max-Age=${90 * 86400}` }); // Secure trừ khi chạy thử ở máy

// ---------- quán GAMPOS: đọc qua shop.js (menu, busy, orders) ----------
async function pos(env, path, init) { // gọi API công khai của POS như gamcoffee.com gọi, không qua mạng
  const req = new Request('https://gamcoffee.com/api/shop/' + path, { ...init, headers: { 'Content-Type': 'application/json', Origin: 'https://gamcoffee.com', ...(init?.headers || {}) } });
  const r = await shopApi(req, env, '/' + path.split('?')[0]);
  if (r.headers.get('Content-Type')?.includes('json')) { const d = await r.json(); if (!r.ok) throw new No(r.status, d.error || d.message || 'Lỗi POS'); return d; }
  return r;
}
const fullName = (shop, s) => (s.full && s.full.toLowerCase().includes(shop.toLowerCase()) ? s.full : `${shop} - ${s.full || s.name}`); // tên đầy đủ đã có tên thương hiệu thì không lặp
const hourOf = (t) => Number(String(t || '').slice(0, 2)) || 0;
// Một cửa hàng GAMPOS thành một quán trên Meet at Cafe, nếu có dịch vụ phòng
async function gamCafes(env) {
  const base = await pos(env, 'menu?store='); const out = [];
  for (const s of base.stores) {
    if (s.shut === 'Đã đóng vĩnh viễn') continue;
    const m = await pos(env, 'menu?store=' + s.id), svc = (m.svc || []).filter((i) => i.ok), rooms = svc.filter((i) => i.people > 0), extras = svc.filter((i) => i.stock > 0); // dịch vụ có sức chứa là phòng; có số lượng là thiết bị thuê kèm (TV, máy chiếu)
    if (!rooms.length) continue;
    const [open, close] = (s.hours || '07:00–21:00').split('–').map(hourOf);
    out.push({ id: GAM + s.id, pos: true, name: fullName(base.shop, s), addr: s.address || '', area: areaOf(s.address || ''), phone: '', open: open || 7, close: close || 21, auto: true,
      pic: s.pics?.c ? `/api/gam/sphoto/sc:${s.id}?v=${s.pics.c}` : '', cats: m.cats, items: m.items, promos: m.promos, rooms: rooms.map((i) => room(s.id, i, extras)) });
  }
  return out;
}
const room = (sid, i, extras = []) => ({ id: i.id, cafe: GAM + sid, name: i.name, kind: 'private', lay: '', lo: 0, hi: i.people || 0, price: i.unit === 'hour' ? i.price : 0, per: i.unit === 'hour' ? 'hour' : 'once', once: i.unit === 'hour' ? 0 : i.price, min: 0, has: [], ex: extras.map((x) => ({ n: x.name, p: x.price, id: x.id })), text: i.descr || '', pic: i.pic ? `/api/gam/photo/${i.id}?v=${i.pic}` : '', on: true });
const areaOf = (addr) => { const p = addr.split(',').map((x) => x.trim()).filter(Boolean); const q = p.find((x) => /^(Q\.|Quận|Bình Thạnh|Phú Nhuận|Thủ Đức|Tân Bình|Gò Vấp|Thảo Điền)/i.test(x)); return q || p[p.length - 2] || p[p.length - 1] || ''; };
// Giờ đã có người đặt của một phòng GAMPOS trong một ngày: [[a, b], ...] theo giờ
async function gamBusy(env, sid, item, day) {
  const r = await pos(env, `busy?day=${day}&item=${encodeURIComponent(item)}&store=${encodeURIComponent(sid)}`);
  return r.busy.map(([a, b]) => [hourOf(a), b === '00:00' ? 24 : hourOf(b)]);
}
async function gamMenu(c) { return c.items.filter((i) => !c.cats.find((k) => k.id === i.cat)?.service).map((i) => ({ g: c.cats.find((k) => k.id === i.cat)?.name || 'Khác', n: i.name, p: i.price })); }

// ---------- quán ngoài: database MAC ----------
const parseRoom = (r) => ({ ...r, has: JSON.parse(r.has || '[]'), ex: JSON.parse(r.ex || '[]'), on: !!r.on, pic: r.pic ? `/api/pic/${r.pic}` : '' });
async function macCafes(env, id) {
  const cs = (await env.MAC.prepare('SELECT * FROM cafes' + (id ? ' WHERE id = ?' : '') + ' ORDER BY created').bind(...(id ? [id] : [])).all()).results;
  if (!cs.length) return [];
  const rs = (await env.MAC.prepare('SELECT * FROM rooms WHERE on_ = 1' + (id ? ' AND cafe = ?' : '') + ' ORDER BY pos, name').bind(...(id ? [id] : [])).all()).results.map((r) => parseRoom({ ...r, on: r.on_ }));
  return cs.map((c) => ({ id: c.id, pos: false, name: c.name, addr: c.addr, area: c.area, phone: c.phone, open: c.open, close: c.close, auto: !!c.auto, pic: c.pic ? `/api/pic/${c.pic}` : '', rooms: rs.filter((r) => r.cafe === c.id) }));
}
async function macBusy(env, roomIds, day) { // lượt đặt còn hiệu lực của các phòng trong một ngày
  if (!roomIds.length) return [];
  return (await env.MAC.prepare(`SELECT room, a, b FROM books WHERE day = ?1 AND st IN ('wait', 'ok') AND room IN (SELECT value FROM json_each(?2))`).bind(day, JSON.stringify(roomIds)).all()).results;
}
const free = (c, busy, day, a, b) => a >= c.open && b <= c.close && !past(day, a) && !busy.some((x) => x[0] < b && a < x[1]);

// ---------- danh sách quán theo ngày giờ ----------
async function cafesFor(env, q) {
  const day = DAY.test(q.day) ? q.day : todayVN(), at = q.at === '' || q.at === undefined ? null : int(q.at, 0, 23, 'Giờ'), len = int(q.len || 2, 1, 12, 'Số giờ'), n = q.n ? int(q.n, 1, 1000, 'Số người') : 0;
  const all = [...(await gamCafes(env)), ...(await macCafes(env))];
  const busyMac = await macBusy(env, all.filter((c) => !c.pos).flatMap((c) => c.rooms.map((r) => r.id)), day);
  const out = [];
  for (const c of all) {
    if (q.area && c.area !== q.area) continue;
    const rooms = [];
    for (const r of c.rooms) {
      if (q.kind && r.kind !== q.kind) continue; if (n && r.hi && r.hi < n) continue;
      const busy = c.pos ? await gamBusy(env, c.id.slice(GAM.length), r.id, day) : busyMac.filter((x) => x.room === r.id).map((x) => [x.a, x.b]);
      let ok = false;
      if (at !== null) ok = free(c, busy, day, at, at + len); else for (let h = c.open; h + len <= c.close && !ok; h++) ok = free(c, busy, day, h, h + len);
      if (ok) rooms.push({ ...r, busy });
    }
    if (rooms.length) out.push({ id: c.id, pos: c.pos, name: c.name, addr: c.addr, area: c.area, open: c.open, close: c.close, auto: c.auto, pic: c.pic, rooms: rooms.map(({ busy, ...r }) => r) });
  }
  return { day, cafes: out, areas: [...new Set(all.map((c) => c.area).filter(Boolean))] };
}
async function cafeOne(env, id, day) {
  day = DAY.test(day) ? day : todayVN();
  const c = id.startsWith(GAM) ? (await gamCafes(env)).find((x) => x.id === id) : (await macCafes(env, id))[0];
  if (!c) throw new No(404, 'Không có quán này');
  const busyMac = c.pos ? [] : await macBusy(env, c.rooms.map((r) => r.id), day);
  const rooms = [];
  for (const r of c.rooms) rooms.push({ ...r, busy: c.pos ? await gamBusy(env, c.id.slice(GAM.length), r.id, day) : busyMac.filter((x) => x.room === r.id).map((x) => [x.a, x.b]) });
  const menu = c.pos ? await gamMenu(c) : (await env.MAC.prepare('SELECT g, n, p FROM dishes WHERE cafe = ? ORDER BY pos, rowid').bind(id).all()).results;
  return { id: c.id, pos: c.pos, name: c.name, addr: c.addr, area: c.area, phone: c.phone, open: c.open, close: c.close, auto: c.auto, pic: c.pic, day, rooms, menu };
}

// ---------- đặt phòng ----------
const total = (r, a, b, ex = []) => r.per === 'once' ? r.once : (r.price + ex.reduce((s, n) => s + (r.ex.find((e) => e.n === n)?.p || 0), 0)) * (b - a);
async function bookRoom(env, b, ip) {
  const day = DAY.test(b.day) ? b.day : null, a = int(b.a, 0, 23, 'Giờ'), e = int(b.b, 1, 24, 'Giờ'); if (!day || e <= a || e - a > 12) throw new No(400, 'Chọn giờ bắt đầu và kết thúc');
  const name = str(b.name, 60, 'tên để quán biết ai đặt'), phone = String(b.phone || '').replace(/[\s.]/g, ''); if (!PHONE.test(phone)) throw new No(400, 'Số điện thoại cần đủ 10 số, bắt đầu bằng 0');
  const n = int(b.n, 1, 1000, 'Số người'), what = opt(b.what, 40), note = opt(b.note, 300), me = /^[a-f0-9-]{36}$/.test(b.me || '') ? b.me : uid();
  const c = await cafeOne(env, String(b.cafe || ''), day), r = c.rooms.find((x) => x.id === b.room); if (!r) throw new No(404, 'Không có phòng này');
  if (r.hi && n > r.hi) throw new No(400, `Phòng này chứa tối đa ${r.hi} người`);
  if (!free(c, r.busy, day, a, e)) throw new No(409, 'Giờ này vừa có người đặt. Chọn giờ khác giúp quán nhé');
  if (c.pos) { // đặt vào POS như khách đặt trên gamcoffee.com: một đơn web, chờ quầy xác nhận, trả tại quán
    const sid = c.id.slice(GAM.length), m = await pos(env, 'menu?store=' + sid), it = m.svc.find((i) => i.id === r.id), hrs = e - a;
    const t = String(a).padStart(2, '0') + ':00', ex = (Array.isArray(b.ex) ? b.ex : []).map((x) => r.ex.find((y) => y.n === x)).filter(Boolean), picks = [it, ...ex.map((x) => m.svc.find((i) => i.id === x.id)).filter(Boolean)];
    const lines = picks.map((p) => ({ item: p.id, qty: p.unit === 'hour' ? hrs : 1, book: { day, t, h: hrs }, note: '' })), sum = picks.reduce((s, p) => s + p.price * (p.unit === 'hour' ? hrs : 1), 0);
    const pr = bestPromo(m.promos || [], { store: sid, ch: 'dine_in', app: false, at: now(), pick: '', lines: picks.map((p, i) => ({ item: p.id, cat: p.cat, qty: lines[i].qty, base: p.price, sum: p.price * lines[i].qty })) });
    const o = await pos(env, 'orders', { method: 'POST', headers: { 'CF-Connecting-IP': ip }, body: JSON.stringify({ id: uid(), store: sid, ch: 'dine_in', name, phone, lines, total: sum - (pr?.off || 0), pay: 'cash', note: [what, n + ' người', note].filter(Boolean).join(' · ') }) });
    return { id: o.id, pos: true, cafe: c.id, room: r.id, day, a, b: e, st: 'wait', total: o.total, me, track: 'https://gamcoffee.com/?don=' + o.id };
  }
  const ex = Array.isArray(b.ex) ? b.ex.filter((x) => r.ex.some((y) => y.n === x)).slice(0, 10) : [], st = c.auto ? 'ok' : 'wait', id = 'M' + String(1000 + Math.floor(Math.random() * 9000)) + Math.random().toString(36).slice(2, 5);
  await env.MAC.prepare('INSERT INTO books (id, cafe, room, day, a, b, name, phone, n, what, note, ex, st, src, at, me) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)').bind(id, c.id, r.id, day, a, e, name, phone, n, what, note, JSON.stringify(ex), st, 'web', now(), me).run();
  return { id, pos: false, cafe: c.id, room: r.id, day, a, b: e, st, total: total(r, a, e, ex), me };
}
// Lượt đặt của một máy khách (me) ở quán ngoài, và các đơn POS theo mã
async function mine(env, me, ids) {
  const out = [];
  if (/^[a-f0-9-]{36}$/.test(me)) {
    const rows = (await env.MAC.prepare('SELECT b.*, c.name cname, r.name rname, r.price, r.ex rex FROM books b JOIN cafes c ON c.id = b.cafe JOIN rooms r ON r.id = b.room WHERE b.me = ? ORDER BY b.day DESC, b.a DESC LIMIT 50').bind(me).all()).results;
    for (const x of rows) out.push({ id: x.id, pos: false, cafe: x.cafe, cname: x.cname, room: x.rname, day: x.day, a: x.a, b: x.b, st: x.st, total: total({ price: x.price, ex: JSON.parse(x.rex || '[]') }, x.a, x.b, JSON.parse(x.ex || '[]')) });
  }
  const base = ids.length ? await pos(env, 'menu?store=').catch(() => null) : null, nameOf = (sid, name) => { const st = base?.stores.find((x) => x.id === sid); return base && st ? fullName(base.shop, st) : name; };
  for (const id of ids.slice(0, 30)) {
    try { const o = await pos(env, 'orders/' + encodeURIComponent(id)); const l = o.lines.find((x) => x.book); if (!l) continue; const [t1, t2] = [l.book.t, l.book.end].map(hourOf); out.push({ id, pos: true, cafe: GAM + o.store.id, cname: nameOf(o.store.id, o.store.name), room: l.name, day: l.book.day, a: t1, b: t2 || 24, st: o.st === 'no' ? 'no' : o.st === 'wait' ? 'wait' : 'ok', total: o.total, track: 'https://gamcoffee.com/?don=' + id }); } catch {}
  }
  return out.sort((x, y) => (y.day + String(y.a).padStart(2, '0')).localeCompare(x.day + String(x.a).padStart(2, '0')));
}

// ---------- chủ quán ----------
async function register(env, b) {
  const phone = String(b.phone || '').replace(/[\s.]/g, ''); if (!PHONE.test(phone)) throw new No(400, 'Số điện thoại cần đủ 10 số, bắt đầu bằng 0');
  const pass = String(b.pass || ''); if (pass.length < 6) throw new No(400, 'Mật khẩu ít nhất 6 ký tự');
  if (await env.MAC.prepare('SELECT 1 FROM merchants WHERE phone = ?').bind(phone).first()) throw new No(409, 'Số này đã đăng ký, mời đăng nhập');
  const c = cafeOf({ ...b, cphone: b.cphone ?? '' }), id = uid(), salt = uid(), hash = await hashPass(pass, salt), cid = 'c' + Math.random().toString(36).slice(2, 10), t = now();
  await env.MAC.batch([
    env.MAC.prepare('INSERT INTO merchants (id, phone, name, pass, salt, created) VALUES (?, ?, ?, ?, ?, ?)').bind(id, phone, c.name, hash, salt, t),
    env.MAC.prepare('INSERT INTO cafes (id, owner, name, addr, area, phone, open, close, auto, pic, created) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)').bind(cid, id, c.name, c.addr, c.area, c.phone, c.open, c.close, c.auto, '', t),
  ]);
  return { token: await session(env, id), cafe: cid };
}
async function session(env, mid) { const t = uid(); await env.MAC.prepare('INSERT INTO sessions (token, merchant, at) VALUES (?, ?, ?)').bind(t, mid, now()).run(); return t; }
async function login(env, b) {
  const phone = String(b.phone || '').replace(/[\s.]/g, ''), m = await env.MAC.prepare('SELECT * FROM merchants WHERE phone = ?').bind(phone).first();
  if (!m || (await hashPass(String(b.pass || ''), m.salt)) !== m.pass) throw new No(401, 'Sai số điện thoại hoặc mật khẩu');
  return { token: await session(env, m.id) };
}
const cafeOf = (b) => ({ name: str(b.name, 60, 'tên quán'), addr: str(b.addr, 120, 'địa chỉ quán'), area: opt(b.area, 40) || areaOf(String(b.addr || '')), phone: (() => { const p = String(b.cphone ?? b.phone ?? '').replace(/[\s.]/g, ''); if (p && !PHONE.test(p)) throw new No(400, 'Số điện thoại quán cần đủ 10 số'); return p; })(), open: int(b.open ?? 8, 0, 23, 'Giờ mở cửa'), close: int(b.close ?? 22, 1, 24, 'Giờ đóng cửa'), auto: b.auto ? 1 : 0 });
const PIC = /^data:image\/jpeg;base64,[A-Za-z0-9+/=]{100,400000}$/;
async function savePic(env, data, old) { if (data === undefined) return old || ''; if (!data) { if (old) await env.MAC.prepare('DELETE FROM photos WHERE k = ?').bind(old).run(); return ''; } if (!PIC.test(data)) throw new No(400, 'Ảnh không hợp lệ'); const k = uid(); await env.MAC.batch([...(old ? [env.MAC.prepare('DELETE FROM photos WHERE k = ?').bind(old)] : []), env.MAC.prepare('INSERT INTO photos (k, data) VALUES (?, ?)').bind(k, data.slice(23))]); return k; }
async function myCafe(env, who, cid) { const c = await env.MAC.prepare('SELECT * FROM cafes WHERE id = ? AND owner = ?').bind(cid, who.id).first(); if (!c) throw new No(403, 'Không phải quán của bạn'); return c; }
async function merchantApi(env, req, who, parts, body) {
  const [a, b, oid] = parts, cid = a, M = req.method; // /api/m/me, /api/m/cafes, /api/m/<quán>/<rooms|menu|books>/<id>
  if (a === 'me' && M === 'GET') { const cs = (await env.MAC.prepare('SELECT * FROM cafes WHERE owner = ? ORDER BY created').bind(who.id).all()).results; return { name: who.name, phone: who.phone, cafes: cs.map((c) => ({ id: c.id, name: c.name, addr: c.addr, area: c.area, phone: c.phone, open: c.open, close: c.close, auto: !!c.auto, pic: c.pic ? `/api/pic/${c.pic}` : '' })) }; }
  if (a === 'cafes' && M === 'POST') { const c = cafeOf(body), id = 'c' + Math.random().toString(36).slice(2, 10); await env.MAC.prepare('INSERT INTO cafes (id, owner, name, addr, area, phone, open, close, auto, pic, created) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)').bind(id, who.id, c.name, c.addr, c.area, c.phone, c.open, c.close, c.auto, await savePic(env, body.pic, ''), now()).run(); return { id }; }
  if (!cid) throw new No(404, 'Không có');
  const cafe = await myCafe(env, who, cid);
  if (!b && M === 'PUT') { const c = cafeOf(body); await env.MAC.prepare('UPDATE cafes SET name = ?, addr = ?, area = ?, phone = ?, open = ?, close = ?, auto = ?, pic = ? WHERE id = ?').bind(c.name, c.addr, c.area, c.phone, c.open, c.close, c.auto, await savePic(env, body.pic, cafe.pic), cid).run(); return { ok: true }; }
  if (b === 'rooms' && M === 'GET') return { rooms: (await env.MAC.prepare('SELECT * FROM rooms WHERE cafe = ? ORDER BY pos, name').bind(cid).all()).results.map((r) => parseRoom({ ...r, on: r.on_ })) };
  if (b === 'rooms' && (M === 'PUT' || M === 'POST')) {
    const id = M === 'PUT' ? oid : 'r' + Math.random().toString(36).slice(2, 10), old = M === 'PUT' ? await env.MAC.prepare('SELECT pic FROM rooms WHERE id = ? AND cafe = ?').bind(id, cid).first() : null; if (M === 'PUT' && !old) throw new No(404, 'Không có phòng này');
    const r = { name: str(body.name, 60, 'tên phòng'), kind: KINDS.includes(body.kind) ? body.kind : 'private', lay: LAYS.includes(body.lay) ? body.lay : '', lo: int(body.lo || 0, 0, 1000, 'Số người'), hi: int(body.hi || 0, 0, 1000, 'Số người'), price: int(body.price || 0, 0, 1e9, 'Giá'), min: int(body.min || 0, 0, 1e9, 'Mức gọi nước'), has: (Array.isArray(body.has) ? body.has : []).map((x) => opt(x, 40)).filter(Boolean).slice(0, 12), text: opt(body.text, 400), on: body.on === false ? 0 : 1 };
    if (!r.hi && M === 'POST') throw new No(400, 'Nhập số người tối đa'); if (r.lo > r.hi && r.hi) throw new No(400, 'Số người tối thiểu đang lớn hơn tối đa');
    const pic = await savePic(env, body.pic, old?.pic || '');
    await env.MAC.prepare('INSERT INTO rooms (id, cafe, name, kind, lay, lo, hi, price, min, has, ex, text, pic, on_, pos) VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?9, ?10, ?11, ?12, ?13, ?14, (SELECT COUNT(*) FROM rooms WHERE cafe = ?2)) ON CONFLICT(id) DO UPDATE SET name = ?3, kind = ?4, lay = ?5, lo = ?6, hi = ?7, price = ?8, min = ?9, has = ?10, text = ?12, pic = ?13, on_ = ?14').bind(id, cid, r.name, r.kind, r.lay, r.lo, r.hi, r.price, r.min, JSON.stringify(r.has), '[]', r.text, pic, r.on).run();
    return { id };
  }
  if (b === 'rooms' && M === 'DELETE') { await env.MAC.batch([env.MAC.prepare('DELETE FROM rooms WHERE id = ? AND cafe = ?').bind(oid, cid), env.MAC.prepare("UPDATE books SET st = 'off' WHERE room = ? AND st IN ('wait', 'ok') AND day >= ?").bind(oid, todayVN())]); return { ok: true }; }
  if (b === 'menu' && M === 'GET') return { menu: (await env.MAC.prepare('SELECT rowid id, g, n, p FROM dishes WHERE cafe = ? ORDER BY pos, rowid').bind(cid).all()).results };
  if (b === 'menu' && M === 'POST') { const d = { g: opt(body.g, 40) || 'Khác', n: str(body.n, 60, 'tên món'), p: int(body.p, 0, 1e9, 'Giá') }; if (oid) await env.MAC.prepare('UPDATE dishes SET g = ?, n = ?, p = ? WHERE rowid = ? AND cafe = ?').bind(d.g, d.n, d.p, Number(oid), cid).run(); else await env.MAC.prepare('INSERT INTO dishes (cafe, g, n, p, pos) VALUES (?1, ?2, ?3, ?4, (SELECT COUNT(*) FROM dishes WHERE cafe = ?1))').bind(cid, d.g, d.n, d.p).run(); return { ok: true }; }
  if (b === 'menu' && M === 'DELETE') { await env.MAC.prepare('DELETE FROM dishes WHERE rowid = ? AND cafe = ?').bind(Number(oid), cid).run(); return { ok: true }; }
  if (b === 'books' && M === 'GET') { // lịch một ngày và các yêu cầu đang chờ
    const url = new URL(req.url), day = DAY.test(url.searchParams.get('day') || '') ? url.searchParams.get('day') : todayVN();
    const rows = (await env.MAC.prepare("SELECT b.*, r.name rname FROM books b JOIN rooms r ON r.id = b.room WHERE b.cafe = ?1 AND ((b.day = ?2 AND b.st IN ('wait', 'ok')) OR (b.st = 'wait' AND b.day >= ?3)) ORDER BY b.day, b.a").bind(cid, day, todayVN()).all()).results;
    return { day, books: rows.map((x) => ({ id: x.id, room: x.room, rname: x.rname, day: x.day, a: x.a, b: x.b, name: x.name, phone: x.phone, n: x.n, what: x.what, note: x.note, ex: JSON.parse(x.ex || '[]'), st: x.st, src: x.src })) };
  }
  if (b === 'books' && M === 'POST' && !oid) { // quán tự giữ chỗ cho khách gọi điện
    const r = await env.MAC.prepare('SELECT id FROM rooms WHERE id = ? AND cafe = ?').bind(body.room, cid).first(); if (!r) throw new No(404, 'Không có phòng này');
    const day = DAY.test(body.day) ? body.day : todayVN(), a = int(body.a, 0, 23, 'Giờ'), e = int(body.b, 1, 24, 'Giờ'); if (e <= a) throw new No(400, 'Giờ kết thúc phải sau giờ bắt đầu');
    if ((await macBusy(env, [r.id], day)).some((x) => x.a < e && a < x.b)) throw new No(409, 'Khung giờ này đã có người đặt');
    const id = 'M' + String(1000 + Math.floor(Math.random() * 9000)) + Math.random().toString(36).slice(2, 5);
    await env.MAC.prepare('INSERT INTO books (id, cafe, room, day, a, b, name, phone, n, what, note, ex, st, src, at, me) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)').bind(id, cid, r.id, day, a, e, str(body.name, 60, 'tên khách'), opt(body.phone, 15), int(body.n || 0, 0, 1000, 'Số người'), '', opt(body.note, 300), '[]', 'ok', 'quán', now(), '').run(); return { id };
  }
  if (b === 'books' && M === 'POST' && oid) { const st = String(body.st); if (!STS.includes(st)) throw new No(400, 'Trạng thái không hợp lệ'); await env.MAC.prepare('UPDATE books SET st = ? WHERE id = ? AND cafe = ?').bind(st, oid, cid).run(); return { ok: true }; }
  throw new No(404, 'Không có');
}

export default {
  async fetch(req, env) {
    const u = new URL(req.url);
    if (u.hostname.startsWith('www.')) return Response.redirect('https://' + u.hostname.slice(4) + u.pathname + u.search, 301);
    if (!u.pathname.startsWith('/api/')) return env.ASSETS.fetch(req);
    try {
      const parts = u.pathname.slice(5).split('/').map(decodeURIComponent), a = parts[0], M = req.method, ip = req.headers.get('CF-Connecting-IP') || '';
      if (a === 'gam') return shopApi(new Request('https://gamcoffee.com/api/shop/' + parts.slice(1).join('/') + u.search, req), env, '/' + parts.slice(1).join('/')); // ảnh quán, ảnh phòng của GAM
      if (a === 'pic' && M === 'GET') { const p = /^[a-f0-9-]{36}$/.test(parts[1] || '') && (await env.MAC.prepare('SELECT data FROM photos WHERE k = ?').bind(parts[1]).first()); if (!p) throw new No(404, 'Không có ảnh'); return new Response(Uint8Array.from(atob(p.data), (c) => c.charCodeAt(0)), { headers: { 'Content-Type': 'image/jpeg', 'Cache-Control': 'public, max-age=31536000, immutable' } }); }
      if (M !== 'GET') { const o = req.headers.get('Origin'); if (!o || new URL(o).host !== u.host) throw new No(403, 'Sai nguồn truy cập'); }
      const body = M === 'GET' ? {} : await req.json().catch(() => ({}));
      if (a === 'cafes' && M === 'GET') return json(await cafesFor(env, Object.fromEntries(u.searchParams)));
      if (a === 'cafe' && M === 'GET') return json(await cafeOne(env, parts[1] || '', u.searchParams.get('day') || ''));
      if (a === 'book' && M === 'POST') return json(await bookRoom(env, body, ip));
      if (a === 'mine' && M === 'GET') return json({ books: await mine(env, u.searchParams.get('me') || '', (u.searchParams.get('ids') || '').split(',').filter((x) => ID.test(x))) });
      if (a === 'cancel' && M === 'POST') { const r = await env.MAC.prepare("UPDATE books SET st = 'off' WHERE id = ? AND me = ? AND st IN ('wait', 'ok')").bind(String(body.id || ''), String(body.me || '')).run(); if (!r.meta.changes) throw new No(404, 'Không huỷ được lượt này'); return json({ ok: true }); }
      if (a === 'register' && M === 'POST') { const r = await register(env, body); return json({ ok: true, cafe: r.cafe }, 200, setCookie(r.token, u)); }
      if (a === 'login' && M === 'POST') { const r = await login(env, body); return json({ ok: true }, 200, setCookie(r.token, u)); }
      if (a === 'logout' && M === 'POST') { const t = cookieOf(req).mac; if (t) await env.MAC.prepare('DELETE FROM sessions WHERE token = ?').bind(t).run(); return json({ ok: true }, 200, { 'Set-Cookie': 'mac=; Path=/; Max-Age=0' }); }
      if (a === 'm') { const who = await whoAmI(env, req); if (!who) throw new No(401, 'Mời đăng nhập'); return json(await merchantApi(env, req, who, parts.slice(1), body)); }
      throw new No(404, 'Không có');
    } catch (e) { return json({ error: e.status ? e.message : 'Lỗi máy chủ', ...(e.status ? {} : { detail: String(e.message).slice(0, 200) }) }, e.status || 500); }
  },
};
