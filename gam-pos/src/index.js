// GAMPOS trên Cloudflare Workers + D1. Giao diện nằm trong public/, file này là toàn bộ máy chủ.
const enc = new TextEncoder();
const LOCK = 15 * 60000, EXPIRE = 30 * 60000, LEASE = 90000;
import { bestPromo, soldIn, cutOff, withWeb } from '../public/promo.js';
import { payTermsOf } from '../public/terms.js';
import { tellGuest, tellUser } from './push.js';
import { bizRoute, BK_SQL } from './biz.js';
import { vatSplit } from './vat.js';
import { netTarget, flushNet } from './netprint.js';
import { stockSoft, reverseOrder, loadBook, lineUse, otypeOf, KHO_PERMS } from './kho.js';
import { PERMS, TILL, addTills, planToday, punch, staffRoute } from './staff.js';
import { meposRoute, tick as meposTick } from './mepos.js';
import { appsSave, appsPublic } from './apps.js';
import { grabRoute, appHook } from './grab.js';
import { voucherRoute, voucherLoad } from './voucher.js';
import { einvRoute, einvPay, einvQueue, einvCancel, einvOf, einvTick, einvSave, einvPublic, parseBuyer, EvErr, EINV_DUE, upsertBuyer } from './einv.js';

const CFG = { brand_sold: '{}', vat_plan: '[{"from":"2025-07-01","rate":8},{"from":"2027-01-01","rate":10}]', shop: 'GAMPOS', hello: 'Chúc bạn một ca làm thật vui! Chấm công, xem lịch ca và phục vụ khách, tất cả ở đây.', ot_pay: '30000', xfer_markup: '3', cut_max: '50', partner_cats: '', cit_rate: '20', whys: 'Sắp hết hạn, Món bị lỗi, Chăm sóc khách, Khách quen', ot_whys: 'Đông khách, Thay người nghỉ, Đóng cửa trễ, Chuẩn bị hàng', off_whys: 'Bị ốm, Việc gia đình, Lịch học, Việc cá nhân', exp_whys: 'Tiền thuê, Tiền điện, Tiền nước, Internet, Sửa chữa, Quảng cáo, Vật dụng, Phí quản lý, Khác', till_peek: '1', app_off: '1', web_pct: '0', web_cap: '0' }; // web_pct: chương trình có sẵn cho khách tự đặt trên User App, % giảm cả đơn (0 là tắt), web_cap: giảm tối đa // app_off 1: thu ngân được nhập số giảm app (Grab, ShopeeFood, Be) báo trên từng đơn // till_peek 1: thu ngân xem được số két phải có trước khi đếm, 0: đếm mù
const dayOf = (ms) => new Date(ms + 7 * 3600000).toISOString().slice(0, 10); // giờ Việt Nam

class Stop extends Error { constructor(status, msg, extra) { super(msg); this.status = status; this.extra = extra; } }
const bad = (msg) => new Stop(400, msg);
const json = (d, status = 200, h = {}) => new Response(JSON.stringify(d), { status, headers: { 'Content-Type': 'application/json', 'Cache-Control': 'no-store', 'X-Content-Type-Options': 'nosniff', ...h } });
const b64 = (buf) => btoa(String.fromCharCode(...new Uint8Array(buf))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
async function mac(env, text) {
  const k = await crypto.subtle.importKey('raw', enc.encode(env.GAM_SECRET), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']);
  return b64(await crypto.subtle.sign('HMAC', k, enc.encode(text)));
}
// So sánh qua HMAC nên thời gian trả lời không lộ nội dung.

const str = (v, max, name) => { const s = typeof v === 'string' ? v.trim() : ''; if (!s || s.length > max) throw bad(`${name} không hợp lệ`); return s; };
const opt = (v, max) => (typeof v === 'string' ? v.trim().slice(0, max) : '');
const vnd = (v, name = 'Giá') => { if (!Number.isSafeInteger(v) || v < 0 || v > 1e9) throw bad(`${name} không hợp lệ`); return v; };
// Ảnh gửi lên (món, logo kênh): bỏ trống là giữ ảnh cũ (null), '' là xoá, còn lại là ảnh JPEG mới
const picOf = (v) => (v === undefined ? null : v === '' ? '' : /^data:image\/jpeg;base64,\/9j\/[A-Za-z0-9+/]+={0,2}$/.test(v) && v.length < 600000 ? v.slice(23) : (() => { throw bad('Ảnh không hợp lệ'); })());

const picRows = (DB, key, data, mark) => [data ? DB.prepare('INSERT INTO photos (item, data) VALUES (?1, ?2) ON CONFLICT(item) DO UPDATE SET data = ?2').bind(key, data) : DB.prepare('DELETE FROM photos WHERE item = ?').bind(key), mark];
const CH = /^[A-Za-z0-9_-]{2,40}$/, chId = (v) => { if (typeof v !== 'string' || !CH.test(v)) throw bad('Kênh bán không hợp lệ'); return v; };
const plain = (t) => t.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/đ/g, 'd');
// 090 123 4567, +84901234567 -> 0901234567. Số nước ngoài giữ dấu +
const phoneOf = (v) => { const t = String(v || '').replace(/[\s.()-]/g, '').replace(/^\+?84(?=\d{9,10}$)/, '0'); return /^(0\d{8,10}|\+\d{8,15})$/.test(t) ? t : ''; };
const ID = /^[A-Za-z0-9-]{8,40}$/;
const id = (v) => { if (typeof v !== 'string' || !ID.test(v)) throw bad('Mã không hợp lệ'); return v; };
const list = (v, max, f) => { if (!Array.isArray(v) || v.length > max) throw bad('Danh sách không hợp lệ'); return v.map(f); };
const DAY = /^\d{4}-\d\d-\d\d$/;
let TICKED = 0, ETICK = 0;

// ---- Chống dò mã ----
async function guard(env, k, max) {
  const t = await env.DB.prepare('SELECT n, until FROM tries WHERE k = ?').bind(k).first();
  if (t && t.until > Date.now() && t.n >= max) throw new Stop(429, 'Nhập sai quá nhiều lần, chờ 15 phút');
}
const miss = (env, k) => env.DB.prepare('INSERT INTO tries (k, n, until) VALUES (?1, 1, ?2) ON CONFLICT(k) DO UPDATE SET n = CASE WHEN until > ?3 THEN n + 1 ELSE 1 END, until = CASE WHEN until > ?3 THEN until ELSE ?2 END').bind(k, Date.now() + LOCK, Date.now()).run();
const clear = (env, k) => env.DB.prepare('DELETE FROM tries WHERE k = ?').bind(k).run();

export const hashPin = (env, uid, pin) => mac(env, `pin:${uid}:${pin}`);
const okPin = (p) => typeof p === 'string' && /^\d{4,6}$/.test(p);
// Nhân viên chưa đặt PIN riêng thì check in bằng 123456. PIN này không đăng nhập được.
// Việc ở quán (đếm hàng, nhận hàng, báo huỷ…): vai trò chỉ có những quyền này thì được tự đặt PIN lần đầu. Có quyền xem tiền, báo cáo, bán hàng thì Quản lý phải tạo PIN
const FLOOR = ['count', 'receive', 'waste', 'togo', 'void_mark'];
const NO_PIN = 'chua-dat-pin', FIRST_PIN = '123456';
const FEE = 'fee-line'; // dòng phụ thu trên bill (item giả): tên 'Phụ thu: …', tiền tự nhập
async function checkPin(env, u, pin, first) {
  const k = 'pin:' + u.id;
  await guard(env, k, 5);
  if (!okPin(pin) || !(first && u.pin === NO_PIN ? pin === FIRST_PIN : (await hashPin(env, u.id, pin)) === u.pin)) { await miss(env, k); throw new Stop(400, 'Sai PIN'); }
  await clear(env, k);
}
async function token(env, u) {
  const p = `${u.id}.${u.ver}.${Math.floor(Date.now() / 1000) + 30 * 86400}`;
  return `${p}.${await mac(env, 'token:' + p)}`;
}
async function whoami(req, env) {
  const [uid, ver, exp, sig] = (req.headers.get('Authorization') || '').replace(/^Bearer /, '').split('.');
  if (!sig || Number(exp) < Date.now() / 1000 || (await mac(env, `token:${uid}.${ver}.${exp}`)) !== sig) throw new Stop(401, 'Cần đăng nhập lại');
  const u = await env.DB.prepare(USERS + ' WHERE u.id = ? AND u.active = 1').bind(uid).first();
  if (!u || String(u.ver) !== ver) throw new Stop(401, 'Cần đăng nhập lại');
  return u;
}
const boss = (u) => u.role === 'owner';
const USERS = "SELECT u.*, r.name role_name, r.perms, r.menus, r.pay_trial, r.pay_official, (SELECT json_group_array(s.id) FROM stores s WHERE instr(',' || u.company || ',', ',' || s.company || ',') > 0) co_stores, (SELECT v FROM settings WHERE k = 'super') super_id FROM users u LEFT JOIN roles r ON r.id = u.role";
// Chủ (super): một Quản lý duy nhất được sửa, cho nghỉ, đặt PIN các Quản lý khác và sửa Phân quyền. Chưa đặt (quán cũ) thì mọi Quản lý đều là Chủ
const isSuper = (u) => boss(u) && (!u.super_id || u.super_id === u.id);
const perms = (u) => (boss(u) ? PERMS : JSON.parse(u.perms || '[]'));
const can = (u, p) => perms(u).includes(p);
const need = (u, ...ps) => { if (!ps.some((p) => can(u, p))) throw new Stop(403, 'Vai trò của bạn không có quyền này'); };
const pub = (u) => ({ id: u.id, name: u.name, role: u.role, role_name: boss(u) ? 'Quản lý' : u.role_name, super: isSuper(u), perms: perms(u), menus: boss(u) || !u.menus ? null : JSON.parse(u.menus), active: !!u.active, store: u.store || '', company: u.company || '', av: u.av || '' });

async function settings(env) {
  const { results } = await env.DB.prepare('SELECT k, v FROM settings').all();
  return Object.fromEntries(results.map((r) => [r.k, r.v]));
}
const put = (env, k, v) => env.DB.prepare('INSERT INTO settings (k, v) VALUES (?, ?) ON CONFLICT(k) DO UPDATE SET v = excluded.v').bind(k, String(v));
const config = (s) => Object.fromEntries(Object.keys(CFG).map((k) => [k, s[k] ?? CFG[k]]));

// ---- Máy in Epson (Server Direct Print): máy tự hỏi vài giây một lần và lấy bill về ----
function printerState(s) {
  if (s.net) return { online: !s.perr, error: s.perr ? 'Máy in Wi‑Fi: ' + s.perr : '' }; // máy in qua Internet: cloud gửi thẳng, lỗi lần gửi cuối
  const online = Date.now() - s.seen < 90000, e = s.perr;
  return { online, error: !online ? 'Máy in mất kết nối' : /REC_EMPTY/.test(e) ? 'Máy in hết giấy' : /COVER_OPEN/.test(e) ? 'Nắp máy in đang mở' : e ? 'Máy in báo lỗi' : '' };
}
// Mỗi quán có hai máy in, cột trong bảng stores bắt đầu bằng: '' máy in bill (kèm phiếu bếp), 't' máy in tem dán ly
const PRN = { '': '', t: 'tem' };
const prnState = (s, k) => printerState({ seen: s[k + 'seen'], perr: s[k + 'perr'] });
const storeBy = (env, v) => (typeof v === 'string' && ID.test(v) ? env.DB.prepare('SELECT * FROM stores WHERE id = ?').bind(v).first() : null);
const printKey = () => b64(crypto.getRandomValues(new Uint8Array(18)));
// Kết quả một lệnh in về trạng thái in của đơn (bảng prints): ok → đã in, lỗi → chờ in lại; lệnh không gắn đơn thì không ghi gì
const printDone = (DB, jobId, ok, err = '') => DB.prepare('UPDATE prints SET st = ?2, at = ?3, err = ?4 WHERE job = ?1').bind(jobId, ok ? 'ok' : 'fail', Date.now(), ok ? '' : String(err || 'ERROR').slice(0, 80));
async function epson(req, env, key) {
  const now = Date.now(), s = key ? await env.DB.prepare('SELECT * FROM stores WHERE pkey = ?1 OR tkey = ?1').bind(key).first() : null;
  if (!s) return new Response(null, { status: 404 });
  const k = s.tkey === key ? 't' : '', kind = PRN[k], SEEN = k + 'seen', PERR = k + 'perr';
  const xml = (t) => new Response(t, { headers: { 'Content-Type': 'text/xml; charset=utf-8' } });
  const b = new URLSearchParams(await req.text()), w = [];
  if (now - s[SEEN] > 30000) w.push(env.DB.prepare(`UPDATE stores SET ${SEEN} = ? WHERE id = ?`).bind(now, s.id));
  if (b.get('ConnectionType') === 'SetResponse') {
    for (const part of (b.get('ResponseFile') || '').split('</ePOSPrint>')) {
      const j = part.match(/<printjobid>([A-Za-z0-9]+)</)?.[1], ok = part.match(/<response[^>]*\bsuccess="(\w+)"/)?.[1];
      if (!j || !ok) continue;
      const good = ok === 'true' || ok === '1';
      w.push(good ? env.DB.prepare('DELETE FROM jobs WHERE id = ? AND store = ?').bind(j, s.id) : env.DB.prepare('UPDATE jobs SET sent = 0 WHERE id = ? AND store = ?').bind(j, s.id));
      const err = good ? '' : part.match(/\bcode="([^"]*)"/)?.[1] || 'ERROR'; w.push(printDone(env.DB, j, good, err));
      if (err !== s[PERR]) { w.push(env.DB.prepare(`UPDATE stores SET ${PERR} = ? WHERE id = ?`).bind(err, s.id)); s[PERR] = err; }
    }
    if (w.length) await env.DB.batch(w);
    return xml('');
  }
  if (w.length) await env.DB.batch(w);
  if (b.get('ConnectionType') !== 'GetRequest') return xml('');
  const j = await env.DB.prepare('SELECT id, body FROM jobs WHERE store = ? AND kind = ? AND created > ? AND sent < ? ORDER BY created LIMIT 1').bind(s.id, kind, now - EXPIRE, now - LEASE).first();
  if (!j) return xml('');
  await env.DB.prepare('UPDATE jobs SET sent = ? WHERE id = ?').bind(now, j.id).run();
  return xml(`<?xml version="1.0" encoding="utf-8"?><PrintRequestInfo Version="2.00"><ePOSPrint><Parameter><devid>local_printer</devid><timeout>10000</timeout><printjobid>${j.id}</printjobid></Parameter><PrintData><epos-print xmlns="http://www.epson-pos.com/schemas/2011/03/epos-print">${j.body}</epos-print></PrintData></ePOSPrint></PrintRequestInfo>`);
}

// App GAM Print trên máy tính Windows của quán: một lần hỏi nhận lệnh in của mọi máy in đã chọn, đồng thời báo lệnh nào in xong, lệnh nào lỗi
async function pcPrint(env, key, d) {
  const now = Date.now(), s = key ? await env.DB.prepare('SELECT * FROM stores WHERE pkey = ?').bind(key).first() : null;
  if (!s) throw new Stop(404, 'Mã kết nối không đúng');
  const ids = (v) => list(v || [], 50, (x) => { if (!/^[A-Za-z0-9]{1,40}$/.test(x)) throw bad('Dữ liệu không hợp lệ'); return x; }), ok = ids(d.ok), fail = ids(d.bad), ks = Object.keys(PRN).filter((k) => list(d.want || [], 5, (v) => v).includes(PRN[k]));
  const w = [...ok.flatMap((j) => [env.DB.prepare('DELETE FROM jobs WHERE id = ? AND store = ?').bind(j, s.id), printDone(env.DB, j, true)]), ...fail.flatMap((j) => [env.DB.prepare('UPDATE jobs SET sent = 0 WHERE id = ? AND store = ?').bind(j, s.id), printDone(env.DB, j, false)])];
  for (const k of ks) {
    if (now - s[k + 'seen'] > 30000) w.push(env.DB.prepare(`UPDATE stores SET ${k}seen = ? WHERE id = ?`).bind(now, s.id));
    const err = fail.length ? 'ERROR' : ok.length ? '' : s[k + 'perr']; if (err !== s[k + 'perr']) w.push(env.DB.prepare(`UPDATE stores SET ${k}perr = ? WHERE id = ?`).bind(err, s.id));
  }
  if (w.length) await env.DB.batch(w);
  if (!ks.length) return json({ store: s.name, jobs: [] });
  const { results } = await env.DB.prepare(`SELECT id, kind, body FROM jobs WHERE store = ? AND kind IN (${ks.map(() => '?').join()}) AND created > ? AND sent < ? ORDER BY created LIMIT 5`).bind(s.id, ...ks.map((k) => PRN[k]), now - EXPIRE, now - LEASE).all();
  if (results.length) await env.DB.batch(results.map((j) => env.DB.prepare('UPDATE jobs SET sent = ? WHERE id = ?').bind(now, j.id)));
  // Lệnh lưu theo định dạng Epson, đổi sang [rộng, [[cao, ảnh base64], ...]] cho từng tờ
  const pages = (x) => x.split('<cut type="feed"/>').map((p) => [...p.matchAll(/<image width="(\d+)" height="(\d+)"[^>]*>([^<]*)</g)]).filter((m) => m.length).map((m) => [+m[0][1], m.map((i) => [+i[2], i[3]])]);
  return json({ store: s.name, jobs: results.map((j) => ({ id: j.id, kind: j.kind, drawer: j.body.startsWith('<pulse'), pages: pages(j.body) })) });
}

// ---- Đơn hàng ----
const MODES = ['cash', 'transfer', 'app'];
// Đơn có đặt phòng mà hoàn tiền hay huỷ bill thì đơn web chuyển sang 'no', giờ đó trống lại trên lịch và Meet at Cafe
const freeBooking = (DB, oid, by, why) => DB.prepare("UPDATE web_orders SET st = 'no', why = ?3, by = ?2 WHERE id = ?1 AND st <> 'no' AND EXISTS (SELECT 1 FROM bookings k WHERE k.oid = ?1)").bind(oid, by, why).run().catch(() => {});
// Mã thương hiệu hợp lệ ('' = chung)
const brandOf = async (DB, v) => { if (!v) return ''; const r = await DB.prepare('SELECT id FROM brands WHERE id = ? AND gone = 0').bind(id(v)).first(); if (!r) throw bad('Thương hiệu không tồn tại'); return r.id; };
const VOIDS = { wrong: 'Bấm sai, đã bấm lại bill khác', not_made: 'Khách hủy, chưa pha', made: 'Khách hủy, đã pha' };
// Sửa hình thức thanh toán, đánh dấu chờ hủy, hủy bill, khách đổi sang mang đi. Kho đảo theo giờ bán gốc
// Bill thay thế: gõ số bill (cùng quán, cùng ngày) thay vì mã
const repOf = async (DB, oid, no) => { if (!no) return null; const r = await DB.prepare('SELECT b.id FROM orders a JOIN orders b ON b.store = a.store AND b.day = a.day AND b.no = ?2 WHERE a.id = ?1 AND b.id <> a.id').bind(oid, Number(no)).first(); if (!r) throw bad(`Không thấy bill #${no} cùng quán, cùng ngày`); return r.id; };
const KHO_ACTS = {
  async paymode(env, u, oid, d) {
    need(u, 'pay_fix'); const o = await env.DB.prepare('SELECT id, day, mode, refund_at FROM orders WHERE id = ?').bind(oid).first();
    if (!o || o.refund_at) throw new Stop(409, 'Đơn không tồn tại hoặc đã hủy'); if (!MODES.includes(d.to)) throw bad('Chọn hình thức thanh toán'); if (d.to === o.mode) return { ok: true };
    await env.DB.batch([env.DB.prepare('UPDATE orders SET mode = ? WHERE id = ?').bind(d.to, oid), env.DB.prepare('INSERT INTO pay_log (oid, day, from_mode, to_mode, by, at, note) VALUES (?, ?, ?, ?, ?, ?, ?)').bind(oid, o.day, o.mode, d.to, u.name, Date.now(), opt(d.note, 200))]);
    await einvPay(env, oid).catch((e) => console.error('einv', e?.message)); return { ok: true };
  },
  // Đổi kênh bán của bill đã thanh toán (vd bill nhập tạm vào kênh Khác). Tiền bill giữ nguyên, kho không đổi. Ghi vào pay_log để còn dấu vết
  async chfix(env, u, oid, d) {
    need(u, 'pay_fix'); const DB = env.DB, o = await DB.prepare('SELECT id, day, ch, ch_name, mode, refund_at FROM orders WHERE id = ?').bind(oid).first();
    if (!o || o.refund_at) throw new Stop(409, 'Đơn không tồn tại hoặc đã hủy');
    const c = await DB.prepare('SELECT id, name, kind FROM channels WHERE id = ? AND gone = 0').bind(String(d.to || '')).first(); if (!c) throw bad('Chọn kênh bán'); if (c.id === o.ch) return { ok: true };
    const app = c.kind === 'app', mode = app ? 'app' : o.mode === 'app' ? (MODES.includes(d.mode) && d.mode !== 'app' ? d.mode : null) : o.mode; if (!mode) throw bad('Chọn hình thức thanh toán');
    await DB.batch([DB.prepare('UPDATE orders SET ch = ?, ch_name = ?, type = ?, app = ?, mode = ? WHERE id = ?').bind(c.id, c.name, app ? 'app' : c.id, app ? c.name : null, mode, oid),
      DB.prepare('INSERT INTO pay_log (oid, day, from_mode, to_mode, by, at, note) VALUES (?, ?, ?, ?, ?, ?, ?)').bind(oid, o.day, o.mode, mode, u.name, Date.now(), `Đổi kênh: ${o.ch_name || o.ch} → ${c.name}` + (d.note ? '. ' + opt(d.note, 150) : ''))]);
    return { ok: true };
  },
  // Báo lại cho khách là món đã xong (khách bật thông báo trên trang đặt món hoặc quét QR trên bill). Thu ngân và bếp đều bấm được
  async ring(env, u, oid) {
    need(u, 'sell', 'kitchen'); const r = await tellGuest(env, oid);
    if (r === 'none') throw new Stop(409, 'Khách chưa bật thông báo trên điện thoại'); if (r === 'fail') throw new Stop(502, 'Chưa gửi được, thử lại sau');
    return { ok: true };
  },
  async wait(env, u, oid, d) {
    need(u, 'void_mark', 'void'); const off = d.off === true, rep = await repOf(env.DB, oid, d.no);
    const r = await env.DB.prepare(off ? 'UPDATE orders SET wait_at = NULL, wait_by = NULL, wait_for = NULL WHERE id = ? AND refund_at IS NULL' : 'UPDATE orders SET wait_at = ?2, wait_by = ?3, wait_for = ?4 WHERE id = ?1 AND refund_at IS NULL').bind(...(off ? [oid] : [oid, Date.now(), u.name, rep])).run();
    if (!r.meta.changes) throw new Stop(409, 'Đơn không tồn tại hoặc đã hủy');
    await freeBooking(env.DB, oid, u.name, 'Huỷ bill'); return { ok: true };
  },
  async void(env, u, oid, d) {
    need(u, 'void'); if (!VOIDS[d.why]) throw bad('Chọn lý do hủy'); await checkPin(env, u, d.pin);
    const rep = await repOf(env.DB, oid, d.no), note = opt(d.note, 200);
    const r = await env.DB.prepare("UPDATE orders SET refund_at = ?2, refund_how = 'void', refund_why = ?3, refund_by = ?4, void_kind = ?5, void_for = COALESCE(?6, wait_for), wait_at = NULL WHERE id = ?1 AND refund_at IS NULL").bind(oid, Date.now(), VOIDS[d.why] + (note ? ': ' + note : ''), u.name, d.why, rep).run();
    if (!r.meta.changes) throw new Stop(409, 'Đơn không tồn tại hoặc đã hủy');
    await env.DB.prepare('UPDATE vouchers SET used_at = NULL, used_oid = NULL, used_store = \'\' WHERE used_oid = ?').bind(oid).run(); // mã giảm giá của bill huỷ dùng lại được
    await reverseOrder(env.DB, oid, d.why === 'made', u.name); return { ok: true };
  },
  // Khách ngồi tại chỗ rồi xin mang đi: trừ thêm bao bì mang đi cho đúng số ly, mỗi ly một lần. Không đổi tiền bill
  async togo(env, u, oid, d) {
    need(u, 'togo', 'sell'); const DB = env.DB; await stockSoft(DB, [oid]);
    const o = await DB.prepare('SELECT * FROM orders WHERE id = ?').bind(oid).first(); if (!o || o.refund_at) throw new Stop(409, 'Đơn không tồn tại hoặc đã hủy');
    if (!o.stocked) throw new Stop(409, 'Bill chưa ghi kho xong, thử lại sau vài giây');
    const lines = JSON.parse(o.lines), want = list(d.lines || lines.map((l, i) => ({ line: i, n: l.qty })), 50, (x) => ({ line: Number(x.line), n: Number(x.n) })), B = await loadBook(DB), now = Date.now(), w = [];
    const done = new Map(); for (const r of (await DB.prepare("SELECT line, k FROM ledger WHERE src = 'switch' AND src_id = ?").bind(oid).all()).results) { if (!done.has(r.line)) done.set(r.line, new Set()); done.get(r.line).add(r.k.split(':')[3]); } // k = switch:đơn:dòng:ly:mã
    let added = 0;
    for (const x of want) {
      const l = lines[x.line]; if (!l || !(x.n > 0)) continue; const used = done.get(x.line) || new Set(), free = []; for (let k = 0; k < l.qty && free.length < x.n; k++) if (!used.has(String(k))) free.push(k);
      if (!free.length) continue; const pk = lineUse(B, { ...l, qty: 1 }, 'takeaway', o.at, 'pack');
      let c = 0; for (const k of free) for (const p of pk.use) { const cost = B.priceAt(p.ing, o.at, o.store); c += cost == null ? 0 : p.qty * cost; w.push(env.DB.prepare('INSERT OR IGNORE INTO ledger (k, at, made, store, ing, qty, cost, kind, src, src_id, line, rset, by) VALUES (?, ?, ?, ?, ?, ?, ?, \'SALE\', \'switch\', ?, ?, ?, ?)').bind(`switch:${oid}:${x.line}:${k}:${p.ing}`, o.at, now, o.store, p.ing, -p.qty, cost, oid, x.line, p.rset, u.name)); }
      w.push(DB.prepare('UPDATE sale_costs SET pack_cost = pack_cost + ? WHERE oid = ? AND line = ?').bind(c, oid, x.line)); added += free.length;
    }
    if (!added) throw new Stop(409, 'Các ly này đã đổi sang mang đi rồi'); await DB.batch(w); return { ok: true, n: added };
  },
};
// Hoa hồng app của một bill: % kênh (riêng quán hoặc chung) + % thêm của các chương trình khuyến mãi app đang chạy ở kênh/quán/ngày đó. Tải thiết lập một lần, tính nhiều bill
const vatFee = (v, plan, day) => (v && plan.some((p) => p.rate === v) ? plan.filter((p) => p.from <= day).sort((a, b) => (a.from < b.from ? 1 : -1))[0]?.rate ?? v : v);
async function feeCalc(DB) {
  const [st, ch, pr, vp] = await DB.batch([DB.prepare('SELECT id, fees FROM stores'), DB.prepare('SELECT id, fee, fvat FROM channels'), DB.prepare('SELECT data FROM promos WHERE gone = 0'), DB.prepare("SELECT v FROM settings WHERE k = 'vat_plan'")]);
  const fees = new Map(st.results.map((s) => [s.id, JSON.parse(s.fees || '{}')])), base = new Map(ch.results.map((c) => [c.id, c.fee || 0]));
  const promos = pr.results.map((p) => JSON.parse(p.data)).filter((p) => p.on !== false && p.fee > 0), fvat0 = new Map(ch.results.map((c) => [c.id, c.fvat || 0])), plan = planOf({ vat_plan: vp.results[0]?.v || '[]' });
  // VAT app thu trên phí đi theo kỳ VAT chung (8% tới hết 2026, 10% từ 1/1/2027): kênh ghi mức nào trong các kỳ thì tính theo kỳ của ngày bill; ghi mức khác thì giữ nguyên
  const fvat = { get: (c, day) => vatFee(fvat0.get(c) || 0, plan, day) };
  const rate = (c, s, day) => { const v = fees.get(s)?.[c]; let r = v ?? base.get(c) ?? 0; for (const p of promos) if (p.sources.includes(c) && (!p.stores.length || p.stores.includes(s)) && (!p.from || p.from <= day) && (!p.to || p.to >= day)) r += p.fee; return r; };
  // of: { fee: tổng app trừ (hoa hồng + VAT trên phí), fvat: phần VAT trên phí }
  return { rate, of: (c, s, day, total) => { if (!c) return { fee: 0, fvat: 0 }; const f0 = Math.round((total * rate(c, s, day)) / 100), fv = Math.round((f0 * fvat.get(c, day)) / 100); return { fee: f0 + fv, fvat: fv }; },
    given: (c, s, day, total, amount) => { const v = fvat.get(c, day), f0 = Math.round((total * rate(c, s, day)) / 100), want = f0 + Math.round((f0 * v) / 100); return { fee: amount, fvat: v ? amount - Math.round(amount / (1 + v / 100)) : 0, fx: Math.max(0, amount - want) }; } }; // thu ngân gõ tổng app trừ (hoa hồng + chương trình + VAT): tách phần VAT ước tính theo % VAT phí
}
function orderOut(o) { const { uid, received, ...r } = o; return { ...r, lines: JSON.parse(o.lines), buyer: o.buyer ? JSON.parse(o.buyer) : null }; } // buyer: khách lấy hoá đơn công ty; einv_no: số hoá đơn điện tử đang hiệu lực (danh sách đơn)

const planOf = (c) => { try { const l = JSON.parse(c.vat_plan); return Array.isArray(l) ? l : []; } catch { return []; } };
async function createOrder(env, u, b) {
  const oid = id(b.id), now = Date.now(), label = /^T\d{2,4}$/.test(b.label) ? b.label : null;
  const find = () => env.DB.prepare('SELECT o.*, c.name client_name, c.phone client_phone FROM orders o LEFT JOIN clients c ON c.id = o.client WHERE o.id = ?').bind(oid).first();
  const old = await find();
  if (old) {
    if (label && !old.label) await env.DB.prepare('UPDATE orders SET label = ? WHERE id = ?').bind(label, oid).run();
    return orderOut(old);
  }
  // Đơn quản lý đã xoá mà tablet gửi lại thì coi như đã nhận, không ghi lại lần nữa
  const cut = await env.DB.prepare('SELECT data FROM trash WHERE id = ?').bind(oid).first();
  if (cut) return orderOut(JSON.parse(cut.data));
  const chan = await env.DB.prepare('SELECT * FROM channels WHERE id = ?').bind(chId(b.ch ?? (b.type === 'app' ? String(b.app).toLowerCase() : b.type))).first(); // đơn còn kẹt từ bản cũ chỉ có type
  if (!chan || !MODES.includes(b.mode) || (chan.kind === 'app') !== (b.mode === 'app')) throw bad('Đơn không hợp lệ');
  const ch = chan.id, chName = chan.name, type = chan.kind === 'app' ? 'app' : ch, app = type === 'app' ? chName : null, appId = app ? (chan.noid ? opt(b.app_id, 30) : str(b.app_id, 30, 'Mã đơn app')).toUpperCase() || null : null;
  const phone = b.client ? phoneOf(b.client.phone) : '';
  if (b.client && !phone && !label) throw bad('Số điện thoại không hợp lệ');
  const shop = b.store ? await env.DB.prepare('SELECT * FROM stores WHERE id = ?').bind(id(b.store)).first() : null;
  if (!label && !shop) throw bad('Chọn quán cho tablet này trước');
  const mine = only(u); if (!label && mine && !mine.includes(shop.id)) throw new Stop(403, 'Tài khoản này chỉ bán ở cửa hàng của mình');
  if (!label && !shop.active) throw new Stop(409, `Quán ${shop.name} đang đóng`);
  // Bàn khách ngồi, chỉ đơn tại quán. Ghi kèm vào tên kênh để bếp, tem, lịch sử đều thấy
  const n = Number(b.tbl), tbl = ch === 'dine_in' && shop?.tables && Number.isInteger(n) && n >= 1 && n <= shop.tables ? String(n) : '', chText = tbl ? `${chName} · Bàn ${tbl}` : chName;
  if (!label && ch !== 'lease' && ch !== 'booking' && (chan.gone || !JSON.parse(shop.channels).includes(ch))) throw new Stop(409, `Quán ${shop.name} không bán kênh ${chName}`); // 'lease': tiền thuê tháng, 'booking': đặt phòng — kênh riêng, không qua Cashier
  const total = vnd(b.total, 'Tổng tiền'), given = b.mode === 'cash' ? vnd(b.given, 'Tiền khách đưa') : total;
  if (given < total) throw bad('Tiền khách đưa chưa đủ');
  const want = list(b.lines, 100, (l) => ({
    item: id(l.item), size: l.size ? { id: id(l.size.id), name: str(l.size.name, 40, 'Size') } : null, name: str(l.name, 80, 'Tên món'),
    tops: list(l.tops || [], 20, (t) => ({ id: id(t.id), name: str(t.name, 60, 'Topping'), price: vnd(t.price) })),
    note: opt(l.note, 80), cut: l.cut ? { kind: l.cut.kind === 'amt' ? 'amt' : 'pct', v: vnd(l.cut.v, 'Mức giảm'), why: str(l.cut.why, 90, 'Lý do giảm') } : null, unit: vnd(l.unit), qty: Number.isInteger(l.qty * 2) && l.qty > 0 && l.qty < 1000 ? l.qty : (() => { throw bad('Số lượng không hợp lệ'); })(),
  }));
  if (!want.length) throw bad('Đơn chưa có món');
  const gross = want.reduce((s, l) => s + Math.round(l.unit * l.qty), 0), discount = vnd(b.discount ?? 0, 'Khuyến mãi');
  if (gross - discount !== total) throw bad('Tổng tiền không khớp');

  // Tính lại theo menu trên máy chủ. Lệch giá thì giữ lại cho quản lý duyệt, không âm thầm sửa số tiền đã thu.
  const fix = b.fix === true && can(u, 'refund');
  let fixed = 0;
  const cfg = config(await settings(env)), most = can(u, 'refund') ? 100 : Number(cfg.cut_max);
  for (const l of want) if (l.cut && !l.book && (l.cut.kind === 'pct' ? l.cut.v : (l.cut.v * 100) / (l.unit || 1)) > (label || fix ? 100 : most)) throw bad(`Thu ngân chỉ được giảm tối đa ${most}% một món`);
  const ids = JSON.stringify([...new Set(want.map((l) => l.item))]);
  const [items, tops, promos, svcs, webRow] = await env.DB.batch([env.DB.prepare('SELECT * FROM items WHERE id IN (SELECT value FROM json_each(?))').bind(ids), env.DB.prepare('SELECT * FROM tops'), env.DB.prepare('SELECT data FROM promos WHERE gone = 0'), env.DB.prepare('SELECT id, service, ptype FROM cats'), env.DB.prepare('SELECT 1 FROM web_orders WHERE id = ?').bind(oid)]);
  const ptcats = {}; for (const c of svcs.results) (ptcats[c.ptype || (c.service ? 'space' : 'food')] ||= []).push(c.id); // nhóm theo loại sản phẩm cho khuyến mãi "cả đơn"
  const isWeb = !!webRow.results.length; // đơn khách tự đặt trên User App: được hưởng chương trình kênh 'web'
  const allTops = tops.results.flatMap((t) => JSON.parse(t.list));
  // Combo: chép danh sách món con vào dòng để bill, bếp, lịch sử hiện được
  const parts = items.results.flatMap((it) => JSON.parse(it.combo || '[]')), sub = parts.length ? (await env.DB.prepare('SELECT id, name, sizes FROM items WHERE id IN (SELECT value FROM json_each(?))').bind(JSON.stringify(parts.map((p) => p.item))).all()).results : [];
  const comboOf = (it) => JSON.parse(it.combo || '[]').map((p) => { const x = sub.find((y) => y.id === p.item); return { name: x?.name || '?', size: x ? JSON.parse(x.sizes).find((z) => z.id === p.size)?.name || '' : '', qty: p.qty }; });
  for (const l of want) {
    if (l.item === FEE) { if (!(l.unit > 0) || l.qty !== 1 || l.size || l.tops.length || l.cut) throw bad('Phụ thu không hợp lệ'); l.cat = FEE; l.hour = false; continue; } // phụ thu: vỡ ly, hư đồ… số tiền tự nhập, không có món, không trừ kho, không VAT
    const it = items.results.find((x) => x.id === l.item);
    if (!it) throw bad('Món không tồn tại');
    l.hour = it.unit === 'hour';
    if (!l.hour && !Number.isInteger(l.qty)) throw bad('Số lượng không hợp lệ');
    // Dịch vụ tắt đặt online thì thu ngân vẫn bán được
    if (!label && !fix && (it.gone || (!it.sale && !svcs.results.some((c) => c.id === it.cat && c.service)))) throw new Stop(409, `${it.name} đã ngừng bán`);
    const soldAt = JSON.parse(it.sold); if (!label && !fix && !(ch === 'lease' || ch === 'booking' ? !Object.keys(soldAt).length || soldAt[shop.id]?.length : soldIn(soldAt, shop.id, ch))) throw new Stop(409, `${it.name} không bán ở ${shop.name}, kênh ${chName}`); // thuê tháng: phòng có ở quán là được
    const sizes = JSON.parse(it.sizes), sz = l.size && sizes.find((x) => x.id === l.size.id);
    const tp = l.tops.map((t) => allTops.find((x) => x.id === t.id));
    const real = (l.size && !sz) || (!l.size && sizes.length) || tp.includes(undefined) ? null : (sz ? sz.price : it.price) + tp.reduce((s, t) => s + t.price, 0);
    if (ch === 'lease') { l.name = it.name; l.tops = []; } // tiền thuê theo hợp đồng, không theo giá niêm yết của phòng
    else if (real !== l.unit) {
      if (!fix) throw new Stop(409, real === null ? `${it.name}: size hoặc topping đã đổi trên menu` : `${it.name} đã đổi giá: lúc bán ${l.unit.toLocaleString('vi-VN')}đ, menu mới ${real.toLocaleString('vi-VN')}đ`, { price: true });
      fixed = 1;
    } else { l.name = it.name; if (sz) l.size.name = sz.name; l.tops = tp.map(({ id, name, price }) => ({ id, name, price })); }
    l.cat = it.cat; const cb = comboOf(it); if (cb.length) l.combo = cb;
  }
  const at = (label || b.back) && Number.isSafeInteger(b.at) && b.at > now - (b.back ? 92 : 30) * 86400000 ? Math.min(b.at, now) : now; // back: quản lý ghi bill lùi ngày (đặt phòng đã qua), tối đa 3 tháng
  if (env.PLAN?.until && at > env.PLAN.until) throw new Stop(402, 'Gói GAMPOS đã hết hạn nên chưa bán tiếp được. Liên hệ GAMPOS để gia hạn'); // đơn bán lúc còn hạn mà gửi trễ vẫn nhận
  // Giờ tính khuyến mãi: lúc bấm bán trên tablet, nếu đồng hồ tablet không lệch quá 2 phút hoặc là đơn bán lúc mất mạng
  const appoff = app && cfg.app_off !== '0' && Number.isInteger(b.appoff) && b.appoff > 0 ? b.appoff : 0; // Giảm theo app: thu ngân gõ số giảm app báo, tắt ở Marketing › Khuyến mãi
  // Mã giảm giá: thu ngân nhập mã, máy chủ kiểm tra còn hạn, chưa dùng, đúng quán; tính như một dòng giảm trên đơn
  const vcode = typeof b.voucher === 'string' ? b.voucher.trim().toUpperCase() : '', voucher = vcode ? await voucherLoad(env, vcode, shop?.id, dayOf(now)) : null;
  const promo = bestPromo(withWeb(promos.results.map((p) => JSON.parse(p.data)), cfg), { store: shop?.id, ch, web: isWeb, ptcats, app: !!app, appoff, appName: chName, voucher, at: label || Math.abs(b.at - now) < 120000 ? (label ? at : b.at) : now, pick: typeof b.pick === 'string' ? b.pick : '', lines: want.filter((l) => l.item !== FEE).map((l) => ({ item: l.item, cat: items.results.find((x) => x.id === l.item)?.cat, qty: l.qty, base: l.unit - l.tops.reduce((s, t) => s + t.price, 0), sum: Math.round(l.unit * l.qty), cut: l.cut })) });
  let promoName = promo?.name || null;
  if ((promo?.off || 0) !== discount) {
    if (!fix) throw new Stop(409, `Khuyến mãi đã đổi: lúc bán giảm ${discount.toLocaleString('vi-VN')}đ, hiện tại giảm ${(promo?.off || 0).toLocaleString('vi-VN')}đ`, { price: true });
    fixed = 1; promoName = discount ? opt(b.promo, 200) || 'Khuyến mãi' : null;
  }
  const lines = JSON.stringify(want.map((l) => ({ item: l.item, name: l.name, size: l.size?.name || '', ...(l.size ? { sid: l.size.id } : {}), tops: l.tops.map((t) => ({ id: t.id, name: t.name, price: t.price })), ...(l.combo ? { combo: l.combo } : {}), note: l.note, qty: l.qty, ...(l.hour ? { hour: true } : {}), sum: Math.round(l.unit * l.qty), ...(l.cut ? { cut: { ...l.cut, off: cutOff({ ...l, sum: Math.round(l.unit * l.qty) }) } } : {}) })));
  // Đơn bán lúc mất mạng thì vẫn nhận, không để kẹt trên tablet
  if (appId && !label) {
    const dup = await env.DB.prepare('SELECT no FROM orders WHERE day = ? AND ch = ? AND app_id = ? AND refund_at IS NULL').bind(dayOf(at), ch, appId).first();
    if (dup) throw new Stop(409, `Mã ${appId} đã nhập ở đơn #${String(dup.no).padStart(3, '0')}`);
  }
  let buyer = null; if (b.buyer && typeof b.buyer === 'object' && (b.buyer.tax || b.buyer.idno)) { try { buyer = parseBuyer(b.buyer); } catch (e) { if (e instanceof EvErr) throw bad(e.message); throw e; } } // khách lấy hoá đơn công ty
  const cname = opt(b.client?.name, 60), catRows = (await env.DB.prepare('SELECT id, vat, brand FROM cats').all()).results, cv = new Map([...catRows.map((c) => [c.id, c.vat]), [FEE, 'none']]); // phụ thu không có VAT
  // Thương hiệu của đơn: theo kênh (gian hàng sàn của thương hiệu), không thì theo nhóm món của dòng đầu có thương hiệu
  const cb = new Map(catRows.map((c) => [c.id, c.brand || ''])), brand = chan?.brand || items.results.map((it) => cb.get(it.cat)).find(Boolean) || '';
  // Đặt cọc trước (đặt phòng): một phần của total đã thu từ lúc đặt, bill ghi lại để kết ca và dòng tiền trừ đúng
  const deposit = Number.isSafeInteger(b.deposit) && b.deposit > 0 ? Math.min(b.deposit, total) : 0, depMode = deposit ? (['cash', 'transfer'].includes(b.dep_mode) ? b.dep_mode : 'cash') : '', depAt = deposit && Number.isSafeInteger(b.dep_at) ? b.dep_at : deposit ? now : null;
  const tax = vatSplit(want.map((l) => ({ cat: l.cat, sum: Math.round(l.unit * l.qty) })), total, cv, planOf(cfg), dayOf(at)), fc = await feeCalc(env.DB), appfee = app && Number.isInteger(b.appfee) && b.appfee >= 0 && b.appfee <= total ? b.appfee : null, fee = appfee !== null ? fc.given(ch, shop?.id || '', dayOf(at), total, appfee) : { ...fc.of(ch, shop?.id || '', dayOf(at), total), fx: 0 }; // appfee: số app trừ thu ngân gõ (kênh bật askfee)
  if (voucher) { const r = await env.DB.prepare('UPDATE vouchers SET used_at = ?2, used_oid = ?3, used_store = ?4 WHERE code = ?1 AND used_at IS NULL AND gone = 0').bind(voucher.code, now, oid, shop?.id || '').run(); if (!r.meta.changes) throw new Stop(409, `Mã ${voucher.code} vừa được dùng ở bill khác`); }
  await env.DB.batch([...(phone ? [env.DB.prepare("INSERT INTO clients (id, phone, name, find, created) VALUES (?1, ?2, ?3, ?4, ?5) ON CONFLICT(phone) DO UPDATE SET name = ?3, find = ?4 WHERE clients.name = ''").bind(crypto.randomUUID(), phone, cname, plain(cname) + ' ' + phone, now)] : []), env.DB.prepare(`INSERT INTO orders (id, day, no, at, received, uid, seller, type, mode, given, total, memo, label, lines, fixed, app, app_id, discount, promo, store, ch, ch_name, client, tag, tbl, brand, buyer, fee, fee_vat, fee_x, deposit, dep_mode, dep_at)
    SELECT ?1, ?2, (SELECT COALESCE(MAX(no), 0) + 1 FROM (SELECT no FROM orders WHERE day = ?2 AND store = ?19 UNION ALL SELECT no FROM trash WHERE day = ?2 AND store = ?19)), ?3, ?4, ?5, ?6, ?7, ?8, ?9, ?10, ?11, ?12, ?13, ?14, ?15, ?16, ?17, ?18, ?19, ?20, ?21, (SELECT id FROM clients WHERE phone = ?22), ?23, ?24, ?25, ?26, ?27, ?28, ?29, ?30, ?31, ?32 WHERE true ON CONFLICT(id) DO NOTHING`)
    .bind(oid, dayOf(at), at, now, u.id, u.name, type, b.mode, given, total, opt(b.memo, 30), label, lines, fixed, app, appId, discount, promoName, shop?.id || '', ch, chText, phone, opt(b.tag, 160), tbl, brand, buyer, fee.fee, fee.fvat, fee.fx || 0, deposit, depMode, depAt), env.DB.prepare("UPDATE web_orders SET st = 'ok', by = ?2 WHERE id = ?1 AND EXISTS (SELECT 1 FROM orders WHERE id = ?1)").bind(oid, u.name), env.DB.prepare('UPDATE orders SET vat = ?2, vat_json = ?3 WHERE id = ?1 AND vat IS NULL').bind(oid, tax.vat, JSON.stringify(tax.json)), env.DB.prepare('DELETE FROM tabs WHERE id = ?').bind(oid)]); // đơn web dùng luôn mã của nó nên nhận hai lần vẫn chỉ là một đơn; bill treo ở bàn thanh toán xong thì đóng
  if (buyer) await upsertBuyer(env.DB, JSON.parse(buyer), now, phone); // khách công ty: nhớ theo MST, gắn với số điện thoại nếu có
  return orderOut(await find());
}

// ?store=a,b: lọc theo một hoặc nhiều quán, bỏ trống là tất cả
// Người thuộc một cửa hàng chỉ thấy cửa hàng đó, người thuộc một công ty chỉ thấy các cửa hàng của công ty. null là thấy hết.
const only = (u) => (boss(u) ? null : u.store ? [u.store] : u.company ? JSON.parse(u.co_stores) : null);
const places = (url, u) => {
  const ask = (url.searchParams.get('store') || '').split(',').filter((x) => ID.test(x)), mine = only(u);
  if (!mine) return JSON.stringify(ask);
  const l = ask.length ? ask.filter((x) => mine.includes(x)) : mine;
  return JSON.stringify(l.length ? l : ['-']);
};
// Trang Đơn hàng: trả đúng một trang đơn, kèm tổng tiền theo cửa hàng + kênh (sum=0 thì bỏ, khi chỉ chuyển trang). Lọc và tìm làm ở đây, máy không tải cả tháng.
// pick: cửa hàng đang chọn trong danh sách ('-' là bill không thuộc cửa hàng nào); tổng thì luôn đủ mọi cửa hàng trong store
async function orderPage(DB, url, u) {
  need(u, 'sell', 'orders', 'report');
  const p = (k) => (url.searchParams.get(k) || '').slice(0, 80), [from, to] = range(url, u), at = places(url, u), size = Math.min(100, Math.max(5, Number(p('size')) || 15)), page = Math.max(1, Math.floor(Number(p('page')) || 1)), how = p('how'), pick = p('pick');
  const EINV = "FROM einvs e WHERE e.oid = o.id AND e.st = 'ok' AND e.kind <> 'cancel' AND e.no IS NOT NULL AND NOT EXISTS (SELECT 1 FROM einvs x WHERE x.of_id = e.id AND x.kind = 'cancel' AND x.st = 'ok') ORDER BY e.done_at DESC LIMIT 1", INV = `(SELECT COALESCE(e.series || ' ', '') || e.no ${EINV})`;
  const W = [`o.day BETWEEN ?1 AND ?2 AND (?3 = '[]' OR o.store IN (SELECT value FROM json_each(?3))) AND NOT (${BK_SQL})`], v = [from, to, at], add = (sql, x) => { v.push(x); W.push(sql.replaceAll('?', '?' + v.length)); };
  if (p('ch')) add('o.ch = ?', p('ch')); if (p('br')) add('o.brand = ?', p('br'));
  if (how === 'refund') W.push('o.refund_at IS NOT NULL'); else if (how === 'einv') W.push(`o.refund_at IS NULL AND (o.buyer IS NOT NULL OR ${INV} IS NOT NULL)`); else if (how) add('o.refund_at IS NULL AND (o.mode = ? OR o.type = ?)', how);
  const q = plain(p('q')).trim();
  if (q) { // tìm không dấu nên so chữ ở đây, từng đợt 5.000 bill, chỉ lấy các cột cần tìm. Gõ số tới 4 chữ số là tìm đúng số đơn (hoặc mã app)
    const no = q.match(/^#?0*(\d{1,4})$/)?.[1], ids = [], sql = `SELECT o.id, o.no, o.app_id, COALESCE(o.label, '') || ' ' || COALESCE(o.memo, '') || ' ' || COALESCE(o.ch_name, '') || ' ' || COALESCE(o.app_id, '') || ' ' || COALESCE(o.seller, '') || ' ' || COALESCE(c.name, '') || ' ' || COALESCE(c.phone, '') || ' ' || COALESCE(${INV}, '') || ' ' || COALESCE(o.buyer ->> 'legal', '') || ' ' || COALESCE(o.buyer ->> 'tax', '') || ' ' || COALESCE((SELECT GROUP_CONCAT((l.value ->> 'name') || COALESCE(' (' || (l.value ->> 'size') || ')', ''), ' ') FROM json_each(o.lines) l), '') t FROM orders o LEFT JOIN clients c ON c.id = o.client WHERE ${W.join(' AND ')} ORDER BY o.day DESC, o.at DESC, o.id LIMIT 5000 OFFSET `;
    for (let skip = 0; skip < 100000; skip += 5000) { const { results } = await DB.prepare(sql + skip).bind(...v).all(); for (const r of results) if ((no && String(r.no) === no) || ((!no || r.app_id) && plain(r.t).includes(q))) ids.push(r.id); if (results.length < 5000) break; }
    if (ids.length > 40000) throw bad('Khớp quá nhiều đơn, chọn khoảng ngày ngắn hơn'); // giới hạn cỡ tham số của database
    add('o.id IN (SELECT value FROM json_each(?))', JSON.stringify(ids));
  }
  const all = W.join(' AND '), sv = v.slice(), known = "(SELECT id FROM stores)"; if (pick === '-') W.push(`(o.store IS NULL OR o.store NOT IN ${known})`); else if (pick) add('o.store = ?', pick);
  const list = DB.prepare(`SELECT o.*, (SELECT 1 FROM web_orders w WHERE w.id = o.id AND w.memo <> 'Quản lý đặt') web, c.name client_name, c.phone client_phone, ${INV} einv_no FROM orders o LEFT JOIN clients c ON c.id = o.client WHERE ${W.join(' AND ')} ORDER BY o.day DESC, o.at DESC, o.id LIMIT ${size} OFFSET ${(page - 1) * size}`).bind(...v);
  const sums = DB.prepare(`SELECT CASE WHEN o.store IN ${known} THEN o.store ELSE '-' END store, o.ch, MAX(o.ch_name) ch_name, COUNT(*) - COUNT(o.refund_at) n, COALESCE(SUM(CASE WHEN o.refund_at IS NULL THEN o.total END), 0) total, COALESCE(SUM(CASE WHEN o.refund_at IS NULL THEN o.vat END), 0) vat, COALESCE(SUM(CASE WHEN o.refund_at IS NULL THEN o.fee END), 0) fee, COALESCE(SUM(CASE WHEN o.refund_at IS NULL THEN o.fee_x END), 0) fx, COALESCE(SUM(o.discount), 0) off, COUNT(o.refund_at) backs, COALESCE(SUM(CASE WHEN o.refund_at IS NOT NULL THEN o.total END), 0) back FROM orders o WHERE ${all} GROUP BY 1, 2`).bind(...sv);
  const r = await DB.batch(p('sum') === '0' ? [list] : [list, sums]);
  return json({ orders: r[0].results.map(orderOut), ...(r[1] ? { sums: r[1].results } : {}) });
}
function range(url, u) {
  const today = dayOf(Date.now()), from = url.searchParams.get('from') || today, to = url.searchParams.get('to') || today;
  if (!DAY.test(from) || !DAY.test(to) || from > to) throw bad('Khoảng ngày không hợp lệ');
  if (!can(u, 'report') && (from !== today || to !== today)) throw new Stop(403, 'Vai trò của bạn chỉ xem được hôm nay');
  return [from, to];
}

// Nhật ký: ai đổi gì trong Admin. Bán hàng, in, chấm công có sổ riêng nên không ghi ở đây
const LOGGED = { config: '', stores: 'stores', storepics: 'stores', depot: 'stores', channels: 'channels', brands: 'brands', companies: 'companies', cats: 'cats', items: 'items', tops: 'tops', partners: 'partners', promos: 'promos', import: '', staff: 'users', roles: 'roles', pin: 'users', shifts: 'shifts', clock: '', adj: '', ings: 'ings', ingimport: '', sups: 'sups', recipes: 'items', moves: '', buys: '', expenses: '', gear: 'gear', gearlog: 'gear', gearmove: 'gear' };
async function route(req, env, url, log = {}) {
  const m = req.method, p = url.pathname.slice(4), [, a, b, c] = p.split('/');
  const key = `${m} /${a}`;
  if (m !== 'GET') {
    const o = req.headers.get('Origin');
    if (o && new URL(o).host !== url.host) throw new Stop(403, 'Sai nguồn truy cập');
  }
  const body = async () => { try { const d = await req.json(); if (d && typeof d === 'object') { log.what ||= [d.name, d.cat, d.note].find((x) => typeof x === 'string' && x) || ''; return d; } } catch {} throw bad('Dữ liệu không hợp lệ'); };
  const DB = env.DB;

  if (key === 'POST /epson') return epson(req, env, b || '');
  if (key === 'POST /hooks') return appHook(env, req, b || '', c || '', url); // Grab / Shopee đẩy đơn về, khoá riêng từng công ty
  if (key === 'POST /pc') return pcPrint(env, b || '', await body());
  if (key === 'GET /partner') { // báo cáo cho đối tác ký gửi qua link bí mật (partner.html?k=): hàng của họ bán được theo tháng, phần họ nhận
    const k = String(url.searchParams.get('k') || ''); const pt = k.length >= 12 ? await DB.prepare('SELECT * FROM partners WHERE key = ? AND active = 1').bind(k).first() : null; if (!pt) throw new Stop(404, 'Link không đúng hoặc đã tắt');
    const m = /^\d{4}-\d{2}$/.test(url.searchParams.get('month') || '') ? url.searchParams.get('month') : dayOf(Date.now()).slice(0, 7), cats = (await DB.prepare('SELECT id, name, share FROM cats WHERE partner = ? AND gone = 0').bind(pt.id).all()).results, cid = JSON.stringify(cats.map((c) => c.id));
    const { results } = await DB.prepare("SELECT o.day, o.no, o.store, o.at, l.value ->> 'name' name, l.value ->> 'size' size, l.value ->> 'qty' qty, l.value ->> 'sum' sum, i.cat FROM orders o, json_each(o.lines) l JOIN items i ON i.id = l.value ->> 'item' WHERE o.day BETWEEN ?1 AND ?2 AND o.refund_at IS NULL AND i.cat IN (SELECT value FROM json_each(?3)) ORDER BY o.at DESC").bind(m + '-01', m + '-31', cid).all();
    const names = Object.fromEntries((await DB.prepare('SELECT id, name FROM stores').all()).results.map((x) => [x.id, x.name])), shareOf = (c) => { const x = cats.find((y) => y.id === c); return x && x.share ? x.share : pt.share; };
    const rows = results.map((r) => ({ day: r.day, no: r.no, store: names[r.store] || r.store, at: r.at, name: r.name + (r.size ? ' (' + (typeof r.size === 'string' ? r.size : JSON.parse(r.size)?.name || '') + ')' : ''), qty: Number(r.qty) || 0, sum: Number(r.sum) || 0, share: Math.round((Number(r.sum) || 0) * shareOf(r.cat) / 100) }));
    return json({ partner: pt.name, month: m, stores: JSON.parse(pt.stores || '[]').map((x) => names[x] || x), rows, total: rows.reduce((n, r) => n + r.sum, 0), share: rows.reduce((n, r) => n + r.share, 0), qty: rows.reduce((n, r) => n + r.qty, 0) });
  }
  // Thử kết nối. none: chưa có tài khoản nào, cần cài đặt lần đầu. shop, hello: tên thương hiệu và lời chào cho màn hình chính, xem được trước khi đăng nhập
  if (key === 'GET /device') { const { shop, hello } = config(await settings(env)); return json({ ok: true, none: !(await DB.prepare('SELECT 1 FROM users LIMIT 1').first()), shop, hello: hello || CFG.hello }); }

  if (key === 'GET /avatar') { // ảnh đại diện: thẻ img không gửi được phiên đăng nhập nên đường link là mã ngẫu nhiên không đoán được, đổi ảnh là mã cũ hết dùng
    const p = /^[a-f0-9]{24}$/.test(b || '') && (await DB.prepare('SELECT data FROM photos WHERE item = ?').bind('av:' + b).first()); if (!p) throw new Stop(404, 'Không tìm thấy');
    return new Response(Uint8Array.from(atob(p.data), (x) => x.charCodeAt(0)), { headers: { 'Content-Type': 'image/jpeg', 'Cache-Control': 'private, max-age=31536000, immutable', 'X-Content-Type-Options': 'nosniff', 'X-Robots-Tag': 'noindex' } });
  }
  if (key === 'GET /users') {
    const me = await whoami(req, env); need(me, 'sell', 'staff'); const plan = await planToday(env, dayOf(Date.now()));
    // at: quán khác mà người này được xếp ca hôm nay, hoặc đang trong ca, để hiện đúng trong danh sách Check in
    const { results } = await DB.prepare(USERS.replace(' FROM users u', ", (SELECT json_group_array(store) FROM (SELECT store FROM roster WHERE uid = u.id AND day = ?1 UNION SELECT store FROM clock WHERE uid = u.id AND t_out IS NULL)) at_stores, (SELECT json_object('store', store, 'in', t_in, 'out', t_out, 'shift', shift, 't1', t1, 't2', t2, 'hourly', u.pay_type = 'hour', 'claim', claim, 'ot', ot, 'pic', CASE WHEN t_out IS NULL THEN (SELECT small FROM shots s WHERE s.clock = clock.id AND kind = 'in') END) FROM clock WHERE uid = u.id AND ((t_out IS NULL AND t_in > ?2) OR (t_out IS NOT NULL AND day = ?1)) ORDER BY t_out IS NULL DESC, t_in DESC LIMIT 1) last FROM users u") + ' WHERE u.active = 1 ORDER BY u.name').bind(dayOf(Date.now()), Date.now() - 16 * 36e5).all();
    // last: lần vào ca gần nhất hôm nay, out trống là đang trong ca. pic: ảnh selfie lúc vào ca. plan: ca được xếp hôm nay
    // shifts: biểu tượng của các ca, để vẽ nhãn ca
    return json({ shifts: (await DB.prepare('SELECT name, icon, store, t1, t2 FROM shifts WHERE gone = 0 ORDER BY t1').all()).results, users: results.map((x) => ({ ...pub(x), at: JSON.parse(x.at_stores), last: x.last && can(me, 'sell') ? JSON.parse(x.last) : null, plan: (plan[x.id] || []).map(({ who, ...p }) => p) })) });
  }
  if (key === 'POST /setup') {
    const d = await body(), uid = crypto.randomUUID(), name = str(d.name, 60, 'Tên'), shop = str(d.shop, 60, 'Tên quán');
    if (env.CLAIM && d.claim !== env.CLAIM) throw new Stop(403, 'Mở bằng đường link mời của GAMPOS để đặt PIN chủ quán');
    if (!/^\d{6}$/.test(d.pin)) throw bad('PIN đăng nhập phải đủ 6 số');
    const r = await DB.prepare("INSERT INTO users (id, name, role, pin) SELECT ?, ?, 'owner', ? WHERE NOT EXISTS (SELECT 1 FROM users)").bind(uid, name, await hashPin(env, uid, d.pin)).run();
    if (!r.meta.changes) throw new Stop(409, 'Quán đã được cài đặt rồi');
    await DB.batch([put(env, 'shop', shop), put(env, 'super', uid), addTills(DB)]); // người cài đặt là Chủ
    const u = { id: uid, name, role: 'owner', ver: 1, active: 1, super_id: uid };
    return json({ token: await token(env, u), user: pub(u) });
  }
  if (key === 'POST /login') {
    // Gõ tên rồi PIN. Không phân biệt hoa thường và dấu. Sai tên hay sai PIN đều báo giống nhau để không lộ tên tài khoản.
    const d = await body(), name = typeof d.name === 'string' ? plain(d.name).trim().replace(/\s+/g, ' ') : '', wrong = () => new Stop(400, 'Sai tên hoặc PIN');
    const ip = 'ip:' + (req.headers.get('CF-Connecting-IP') || 'local'); await guard(env, ip, 20);
    const same = (await DB.prepare(USERS + ' WHERE u.active = 1').all()).results.filter((x) => (name ? plain(x.name).replace(/\s+/g, ' ') === name : x.id === d.id));
    let u = same[0]; if (same.length > 1 && okPin(d.pin)) for (const x of same) if ((await hashPin(env, x.id, d.pin)) === x.pin) u = x; // trùng tên thì PIN quyết định
    if (!u) { await miss(env, ip); throw wrong(); }
    // Nhân viên chỉ có Lịch của tôi: lần đầu dùng 123456 rồi phải đặt PIN riêng, từ đó check in cũng bằng PIN này
    if (u.pin === NO_PIN && perms(u).every((p) => FLOOR.includes(p))) {
      try { await checkPin(env, u, d.pin, true); } catch (e) { if (e.status !== 400) throw e; await miss(env, ip); throw wrong(); }
      if (!d.new_pin) return json({ need_pin: true });
      if (!/^\d{6}$/.test(d.new_pin) || d.new_pin === FIRST_PIN) throw bad('Chọn PIN 6 số khác 123456');
      const r = await DB.prepare('UPDATE users SET pin = ?2 WHERE id = ?1 AND pin = ?3').bind(u.id, await hashPin(env, u.id, d.new_pin), NO_PIN).run();
      if (!r.meta.changes) throw wrong();
      return json({ token: await token(env, u), user: pub(u) });
    }
    if (u.pin === NO_PIN) throw new Stop(403, 'Tài khoản chưa có PIN, nhờ Quản lý tạo ở Admin › Nhân sự › Mã PIN');
    try { await checkPin(env, u, d.pin); } catch (e) { if (e.status !== 400) throw e; await miss(env, ip); throw wrong(); }
    return json({ token: await token(env, u), user: pub(u) });
  }

  // Đẩy việc đọc MePOS đi một lượt, không cần đăng nhập (chỉ đọc khi tới lượt, tự khoá 20 giây)
  if (key === 'GET /mepos' && b === 'tick') return json((await meposTick(env, null, { dayOf, reverseOrder, vatSplit, planOf, config, feeCalc }, true)) || { idle: true });
  const u = await whoami(req, env);
  if (m !== 'GET' && a in LOGGED) { log.by = u.name; log.act = `${m} ${a}`; if (LOGGED[a] && ID.test(b || '')) log.old = (await DB.prepare(`SELECT name FROM ${LOGGED[a]} WHERE id = ?`).bind(b).first())?.name; }
  // Nhân viên không có quyền nào chỉ dùng được Lịch của tôi
  if (!perms(u).length && a !== 'my') throw new Stop(403, 'Vai trò của bạn không có quyền này');
  // Hỗ trợ: email và Zalo của GAMPOS (cấu hình ở gampos.com admin, đẩy xuống qua env.SUPPORT); ai đăng nhập cũng gửi yêu cầu được, có kèm ảnh chụp màn hình
  if (key === 'GET /support') { const sp = env.SUPPORT || {}; return json({ on: !!(sp.email && env.EMAIL), zalo: sp.zalo || '' }); }
  if (key === 'POST /support') {
    const sp = env.SUPPORT || {}; if (!sp.email || !env.EMAIL) throw new Stop(409, 'GAMPOS chưa cấu hình email hỗ trợ');
    const d = await body(), subject = str(d.subject, 120, 'Vấn đề'), text = str(d.text, 4000, 'Mô tả'), page = opt(d.page, 60), shot = typeof d.shot === 'string' && /^data:image\/(png|jpeg|webp);base64,[A-Za-z0-9+/=]+$/.test(d.shot) && d.shot.length < 2_000_000 ? d.shot : '';
    const biz = await DB.prepare("SELECT v FROM settings WHERE k = 'shop'").first(), build = (await DB.prepare("SELECT v FROM settings WHERE k = 'build'").first())?.v || '', shop = biz?.v || 'GAMPOS', slug = env.PLAN?.slug || 'gamcoffee', who = `${u.name} (${u.role})`, ua = req.headers.get('User-Agent') || '';
    const esc = (t) => String(t ?? '').replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c])), lines = [['Quán', `${shop} · ${slug}`], ['Người gửi', who], ['Trang', page], ['Bản', build.slice(0, 8)], ['Thiết bị', ua]];
    const mail = { to: sp.email, from: { email: env.MAIL_FROM || 'bill@gampos.com', name: `GAMPOS · ${shop}` }, subject: `[Hỗ trợ] ${shop}: ${subject}`, text: [subject, '', text, '', ...lines.map(([a, b]) => `${a}: ${b}`)].join('\n'), html: `<div style="font-family:-apple-system,Segoe UI,Roboto,sans-serif;max-width:640px;color:#1c1b1a"><h2 style="margin:0 0 10px">${esc(subject)}</h2><p style="white-space:pre-wrap;margin:0 0 16px">${esc(text)}</p><table style="border-collapse:collapse;color:#666;font-size:13px">${lines.map(([a, b]) => `<tr><td style="padding:3px 12px 3px 0">${esc(a)}</td><td style="padding:3px 0">${esc(b)}</td></tr>`).join('')}</table>${shot ? '<p style="margin-top:16px">Ảnh chụp màn hình đính kèm.</p>' : ''}</div>` };
    if (shot) { const [head, b64] = shot.split(','), type = head.slice(5, head.indexOf(';')); mail.attachments = [{ filename: 'screenshot.' + (type === 'image/jpeg' ? 'jpg' : type.slice(6)), content: b64, type, disposition: 'attachment' }]; }
    try { await env.EMAIL.send(mail); } catch (e) { throw new Stop(502, 'Gửi email không được: ' + (e.message || e.code || '')); }
    return json({ ok: true });
  }
  if (key === 'POST /punch') { need(u, 'sell'); return json(await punch(env, await body(), { bad, Stop, checkPin, dayOf, OT_WHYS: CFG.ot_whys })); }
  // Máy thu ngân là máy chung của quán: ai đăng nhập (chủ, quản lý) thì Tin nhắn trên màn Cashier vẫn là của tài khoản quầy (Cashier NGT…), vì người ngồi quầy mới là người đọc và trả lời. as=<mã quán> → đóng vai tài khoản quầy của quán đó, nếu được bán ở quán đó
  const chatAs = async (u, as) => { if (!as) return u; const lim = only(u); if (lim && !lim.includes(as)) throw new Stop(403, 'Không bán ở quán này'); const t = await DB.prepare('SELECT id, name, store FROM users WHERE role = ?1 AND store = ?2 AND active = 1 ORDER BY id LIMIT 1').bind(TILL, id(as)).first(); if (!t) return u; return { id: t.id, name: t.name, store: t.store, role: TILL, company: '', co_stores: '[]' }; };
  switch (key) {
    case 'GET /menu': {
      const [cats, items, tops, promos, stores, companies, channels, brands] = await DB.batch(['SELECT id, name, tem, vat, service, brand, ptype, share, partner FROM cats WHERE gone = 0 ORDER BY pos, name', 'SELECT id, cat, name, price, sizes, tops, sale, sold, unit, pic, combo, descr, people, stock, area, rd, rd_note, cost, says FROM items WHERE gone = 0 ORDER BY pos, name', 'SELECT id, name, one, list FROM tops WHERE gone = 0 ORDER BY rowid', 'SELECT data FROM promos WHERE gone = 0 ORDER BY name', 'SELECT s.*, c.name company_name, c.bank_bin, c.bank_acc, c.bank_name, c.bank_url FROM stores s LEFT JOIN companies c ON c.id = s.company ORDER BY s.pos, s.name', 'SELECT id, name, bank_bin, bank_acc, bank_name, legal, tax, address, rep, rep_title, email, phone, einv, apps, mfee, hq, pay_terms FROM companies ORDER BY hq DESC, pos, name', 'SELECT id, name, kind, fee, fvat, askfee, noid, pic, brand FROM channels WHERE gone = 0 ORDER BY pos, name', 'SELECT id, name, color, pic, sold FROM brands WHERE gone = 0 ORDER BY pos, name'].map((q) => DB.prepare(q)));
      const s = await settings(env), hour = Math.floor(Date.now() / 36e5);
      // Bán chạy 30 ngày, tính lại mỗi giờ một lần để khỏi đọc hết đơn mỗi lần tải menu
      let best = JSON.parse(s.best || '{}');
      if (best.hour !== hour) {
        const { results } = await DB.prepare("SELECT json_extract(j.value, '$.item') id FROM orders, json_each(orders.lines) j WHERE day >= ? AND refund_at IS NULL GROUP BY 1 ORDER BY SUM(json_extract(j.value, '$.qty')) DESC LIMIT 12").bind(dayOf(Date.now() - 30 * 864e5)).all();
        best = { hour, ids: results.map((r) => r.id) };
        await put(env, 'best', JSON.stringify(best)).run();
      }
      return json({
        stores: stores.results.map(({ pkey, seen, perr, tkey, tseen, tperr, wseen, pos, ...x }) => ({ ...x, active: !!x.active, channels: JSON.parse(x.channels), printer: !!x.printer, tprinter: !!x.tprinter, tlate: x.tlate || 0, web: !!x.web, ticket: !!x.ticket, drawer: !!x.drawer, ...(can(u, 'settings') ? { path: '/api/epson/' + pkey, status: printerState({ seen, perr }), pcpath: '/api/pc/' + pkey, tpath: '/api/epson/' + tkey, tstatus: prnState({ tseen, tperr }, 't') } : {}) })),
        cos: companies.results.map(({ id, name }) => ({ id, name })), ...(can(u, 'menu') ? { partners: (await DB.prepare('SELECT * FROM partners ORDER BY active DESC, name').all()).results.map((x) => ({ ...x, stores: JSON.parse(x.stores || '[]') })) } : {}), ...(can(u, 'settings') ? { companies: companies.results.map((x) => ({ ...x, einv: einvPublic(x), apps: appsPublic(x), mfee: (() => { try { return JSON.parse(x.mfee || '{}'); } catch { return {}; } })(), pay_terms: payTermsOf(x) })) } : {}), promos: withWeb(promos.results.map((p) => JSON.parse(p.data)), config(s)), best: best.ids, cats: cats.results, items: items.results.map((i) => ({ ...i, sale: !!i.sale, sizes: JSON.parse(i.sizes), tops: JSON.parse(i.tops), sold: JSON.parse(i.sold), combo: JSON.parse(i.combo || '[]'), says: JSON.parse(i.says || '[]'), cost: can(u, 'recipe') || can(u, 'cost') ? i.cost : undefined })),
        tops: tops.results.map((t) => ({ ...t, one: !!t.one, list: JSON.parse(t.list) })), voice: JSON.parse(s.voice_swaps || '{}'), cfg: config(s), channels: channels.results.map((c) => ({ ...c, fvat: vatFee(c.fvat || 0, planOf(config(s)), dayOf(Date.now())) })), brands: brands.results.map((b) => { try { return { ...b, sold: JSON.parse(b.sold || '{}') }; } catch { return { ...b, sold: {} }; } }), web: env.WEB || '', ...(env.PLAN && boss(u) ? { plan: env.PLAN } : {}),
      });
    }
    case 'GET /trash': {
      if (!boss(u)) throw new Stop(403, 'Chỉ quản lý xem được đơn đã xoá');
      const { results } = await DB.prepare('SELECT data, del_at, del_by, del_why FROM trash ORDER BY del_at DESC LIMIT 300').all();
      return json({ orders: results.map(({ data, ...x }) => ({ ...orderOut(JSON.parse(data)), ...x })) });
    }
    case 'POST /orders':
      if (c === 'delete') {
        // Chuyển nguyên đơn sang bảng trash kèm lý do, trong cùng một lần ghi nên không bao giờ mất đơn mà thiếu nhật ký
        if (!boss(u)) throw new Stop(403, 'Chỉ quản lý xoá được đơn');
        const d = await body(), why = str(d.why, 120, 'Lý do');
        if (why.length < 3) throw bad('Ghi lý do rõ hơn một chút');
        await checkPin(env, u, d.pin);
        const o = await DB.prepare('SELECT o.*, c.name client_name, c.phone client_phone FROM orders o LEFT JOIN clients c ON c.id = o.client WHERE o.id = ?').bind(id(b)).first();
        if (!o) throw new Stop(409, 'Đơn không tồn tại hoặc đã xoá');
        await reverseOrder(DB, o.id, false, u.name); // xóa đơn thì đảo phần kho đã trừ, giờ đảo = giờ bán
        await DB.batch([DB.prepare('INSERT INTO trash (id, day, store, no, total, data, del_at, del_by, del_uid, del_why) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)').bind(o.id, o.day, o.store, o.no, o.total, JSON.stringify(o), Date.now(), u.name, u.id, why), DB.prepare('DELETE FROM orders WHERE id = ?').bind(o.id)]);
        return json({ ok: true });
      }
      if (c === 'refund') {
        need(u, 'refund');
        const d = await body(), why = str(d.why, 120, 'Lý do');
        if (!MODES.includes(d.how)) throw bad('Chọn cách hoàn tiền');
        await checkPin(env, u, d.pin);
        const r = await DB.prepare('UPDATE orders SET refund_at = ?, refund_how = ?, refund_why = ?, refund_by = ? WHERE id = ? AND refund_at IS NULL').bind(Date.now(), d.how, why, u.name, id(b)).run();
        if (!r.meta.changes) throw new Stop(409, 'Đơn không tồn tại hoặc đã hoàn tiền');
        await DB.prepare('UPDATE vouchers SET used_at = NULL, used_oid = NULL, used_store = \'\' WHERE used_oid = ?').bind(id(b)).run();
        await freeBooking(DB, id(b), u.name, 'Hoàn tiền'); await einvCancel(env, id(b));
        return json({ ok: true });
      }
      if (c && KHO_ACTS[c]) { const r = await KHO_ACTS[c](env, u, id(b), await body()); if (c === 'void') await einvCancel(env, id(b)); return json(r); }
      if (c === 'buyer' || c === 'einv' || c === 'mail') break; // hoá đơn điện tử của bill: xử lý ở einvRoute
      need(u, 'sell');
      { const order = await createOrder(env, u, await body()); await stockSoft(DB, [order.id]); try { await einvQueue(env, order.id); } catch (e) { console.error('einv', e?.message); } return json({ order }); } // hoá đơn điện tử xếp hàng đợi, gửi ngay sau khi trả lời // ghi kho ngay; lỗi thì lần quét sau bù, không chặn bán
    // Admin › Đặt phòng: giờ đặt đã qua, quản lý bấm Hoàn tất và chọn hình thức nhận tiền → ghi bill y như thu ngân nhận đơn web (cùng id, giá đã đặt). Khuyến mãi đổi từ lúc đặt thì vẫn giữ giá đã đặt nếu được sửa giá
    case 'POST /svcdone': {
      need(u, 'orders'); const d = await body(), w = await DB.prepare("SELECT * FROM web_orders WHERE id = ?1 AND st <> 'no' AND EXISTS (SELECT 1 FROM bookings k WHERE k.oid = ?1)").bind(id(b)).first(); if (!w) throw new Stop(409, 'Đặt phòng không tồn tại hoặc đã huỷ');
      if (await DB.prepare('SELECT 1 FROM orders WHERE id = ? AND refund_at IS NULL').bind(w.id).first()) throw new Stop(409, 'Đặt phòng này đã thu tiền rồi');
      const mode = ['cash', 'transfer'].includes(d.mode) ? d.mode : null; if (!mode) throw bad('Chọn hình thức nhận tiền');
      // when = 'book': bill ghi đúng ngày giờ đặt phòng (nhập lại đặt phòng cũ); chỉ quản lý có quyền hoàn tiền; mặc định ghi hôm nay
      const bk = d.when === 'book' ? await DB.prepare('SELECT MAX(t2) t2 FROM bookings WHERE oid = ?').bind(w.id).first() : null; if (bk && !can(u, 'refund')) throw new Stop(403, 'Chỉ quản lý ghi bill lùi ngày được');
      const mk = (fix) => createOrder(env, u, { id: w.id, store: w.store, ch: w.ch, tag: w.name, ...(bk?.t2 ? { back: true, at: Math.min(bk.t2, Date.now()) } : {}), ...(w.phone ? { client: { phone: w.phone, name: w.name } } : {}), discount: w.discount || 0, mode, given: w.total, total: w.total, memo: w.memo, fix, ...(w.deposit ? { deposit: w.deposit, dep_mode: w.dep_mode, dep_at: w.dep_at } : {}), lines: JSON.parse(w.lines || '[]').map((l) => ({ item: l.item, name: l.name, size: l.size || null, tops: l.tops || [], note: l.note || '', qty: l.qty, unit: l.unit, ...(l.cut ? { cut: l.cut } : {}) })) });
      let order; try { order = await mk(false); } catch (e) { if (!(e instanceof Stop && e.status === 409 && e.extra?.price && can(u, 'refund'))) throw e; order = await mk(true); }
      await stockSoft(DB, [order.id]); try { await einvQueue(env, order.id); } catch (e) { console.error('einv', e?.message); } return json({ order });
    }
    // ---- Tin nhắn nội bộ: 1-1 giữa người dùng. Quản lý, văn phòng (tài khoản không bị giới hạn quán) nhắn ai cũng được; nhân viên quán chỉ trả lời trong cuộc đã có ----
    case 'GET /chat': {
      const mu = await chatAs(u, url.searchParams.get('as')), me = mu.id, th = url.searchParams.get('th') || '';
      if (th) { // một cuộc: 200 tin gần nhất, và đánh dấu đã đọc tới giờ
        if (!th.split('|').includes(me)) throw new Stop(403, 'Không phải cuộc trò chuyện của bạn');
        const { results } = await DB.prepare('SELECT id, uid, name, text, ref, at FROM msgs WHERE th = ?1 ORDER BY at DESC LIMIT 200').bind(th).all();
        await DB.prepare('INSERT INTO msg_seen (uid, th, at) VALUES (?1, ?2, ?3) ON CONFLICT(uid, th) DO UPDATE SET at = ?3').bind(me, th, Date.now()).run();
        return json({ msgs: results.reverse() });
      }
      const { results } = await DB.prepare("SELECT m.th, m.uid, m.name, m.text, m.at, (SELECT COUNT(*) FROM msgs x WHERE x.th = m.th AND x.uid <> ?1 AND x.at > COALESCE((SELECT s.at FROM msg_seen s WHERE s.uid = ?1 AND s.th = m.th), 0)) unread FROM msgs m WHERE (m.th LIKE ?2 OR m.th LIKE ?3) AND m.at = (SELECT MAX(y.at) FROM msgs y WHERE y.th = m.th) ORDER BY m.at DESC LIMIT 100").bind(me, me + '|%', '%|' + me).all();
      const names = new Map((await DB.prepare("SELECT u.id, u.name, u.av, COALESCE(NULLIF(r.name, ''), u.role) role, COALESCE(s.name, '') store FROM users u LEFT JOIN roles r ON r.id = u.role LEFT JOIN stores s ON s.id = u.store").all()).results.map((x) => [x.id, x])); // vai trò: tên trong bảng roles (Thu ngân, Pha chế…), chủ thì 'owner'
      const threads = results.map((r) => { const o = r.th.split('|').find((x) => x !== me), w = names.get(o); return { th: r.th, with: { id: o, name: w?.name || '?', role: w?.role || '', store: w?.store || '', av: w?.av || '' }, last: { uid: r.uid, name: r.name, text: r.text, at: r.at }, unread: r.unread }; });
      // Danh bạ: quản lý, văn phòng thấy mọi người; nhân viên quán (tài khoản gắn quán / công ty) chỉ thấy quản lý (vai trò owner) để nhắn, không thấy văn phòng
      const peerW = only(mu) ? " AND u.role = 'owner'" : '';
      return json({ threads, peers: (await DB.prepare("SELECT u.id, u.name, u.av, COALESCE(NULLIF(r.name, ''), u.role) role, COALESCE(s.name, '') store FROM users u LEFT JOIN roles r ON r.id = u.role LEFT JOIN stores s ON s.id = u.store WHERE u.active = 1 AND u.id <> ?1" + peerW + " ORDER BY u.name").bind(me).all()).results, me, av: names.get(u.id)?.av || '' });
    }
    case 'POST /chat': {
      const d = await body(), mu = await chatAs(u, url.searchParams.get('as')), text = str(d.text, 2000, 'Tin nhắn'), ref = opt(d.ref, 120) || '';
      let to = typeof d.to === 'string' && ID.test(d.to) ? await DB.prepare('SELECT id, name, store, company, role FROM users WHERE id = ?1 AND active = 1').bind(d.to).first() : null;
      if (!to && d.name) to = await DB.prepare('SELECT id, name, store, company, role FROM users WHERE name = ?1 AND active = 1 ORDER BY id LIMIT 1').bind(String(d.name).slice(0, 80)).first(); // nút chat cạnh tên người tạo: chỉ có tên
      if (!to) throw bad('Không tìm thấy người nhận'); if (to.id === mu.id) throw bad('Không tự nhắn cho mình được');
      const th = [mu.id, to.id].sort().join('|'), toMng = to.role === 'owner'; // nhân viên quán nhắn trước được cho quản lý; người khác thì chỉ trả lời tin đã nhận
      if (only(mu) && !toMng && !(await DB.prepare('SELECT 1 FROM msgs WHERE th = ?1 LIMIT 1').bind(th).first())) throw new Stop(403, 'Nhân viên quán chỉ nhắn trước được cho quản lý');
      const dup = await DB.prepare('SELECT id FROM msgs WHERE th = ?1 AND uid = ?2 AND text = ?3 AND at > ?4').bind(th, mu.id, text, Date.now() - 5000).first(); if (dup) return json({ msg: { id: dup.id }, th, with: to }); // gửi trùng trong 5 giây (bấm hai lần) thì bỏ
      const m = { id: crypto.randomUUID(), th, uid: mu.id, name: mu.name, text, ref, at: Date.now() };
      await DB.batch([DB.prepare('INSERT INTO msgs (id, th, uid, name, text, ref, at) VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7)').bind(m.id, th, m.uid, m.name, text, ref, m.at), DB.prepare('INSERT INTO msg_seen (uid, th, at) VALUES (?1, ?2, ?3) ON CONFLICT(uid, th) DO UPDATE SET at = ?3').bind(mu.id, th, m.at)]);
      await tellUser(env, to.id); return json({ msg: m, th, with: to });
    }
    case 'GET /orders': {
      if (b === 'page') return orderPage(DB, url, u);
      need(u, 'sell', 'orders', 'report');
      const [from, to] = range(url, u), limit = Math.min(500, Math.max(1, Number(url.searchParams.get('limit')) || 100)), skip = Math.max(0, Number(url.searchParams.get('skip')) || 0);
      const at = places(url, u), one = url.searchParams.get('id');
      if (one) { const o = await DB.prepare("SELECT o.*, (SELECT 1 FROM web_orders w WHERE w.id = o.id AND w.memo <> 'Quản lý đặt') web, c.name client_name, c.phone client_phone FROM orders o LEFT JOIN clients c ON c.id = o.client WHERE o.id = ?1 AND (?2 = '[]' OR store IN (SELECT value FROM json_each(?2)))").bind(one, at).first(); return json({ orders: o ? [orderOut(o)] : [], prints: o ? (await DB.prepare('SELECT what, st, at, err FROM prints WHERE ord = ?').bind(o.id).all()).results : [], einv: o ? await einvOf(env, o.id) : null, einvs: o ? (await DB.prepare('SELECT id, kind, st, at, done_at, err, series, no, code, link, mode FROM einvs WHERE oid = ? ORDER BY at').bind(o.id).all()).results : [] }); }
      const { results } = await DB.prepare("SELECT o.*, (SELECT 1 FROM web_orders w WHERE w.id = o.id AND w.memo <> 'Quản lý đặt') web, c.name client_name, c.phone client_phone, (SELECT COALESCE(e.series || ' ', '') || e.no FROM einvs e WHERE e.oid = o.id AND e.st = 'ok' AND e.kind <> 'cancel' AND e.no IS NOT NULL AND NOT EXISTS (SELECT 1 FROM einvs x WHERE x.of_id = e.id AND x.kind = 'cancel' AND x.st = 'ok') ORDER BY e.done_at DESC LIMIT 1) einv_no FROM orders o LEFT JOIN clients c ON c.id = o.client WHERE day BETWEEN ?1 AND ?2 AND (?3 = '[]' OR store IN (SELECT value FROM json_each(?3)))" + (url.searchParams.get('food') === '1' ? ` AND NOT (${BK_SQL})` : '') + " ORDER BY day DESC, at DESC, o.id LIMIT ?4 OFFSET ?5").bind(from, to, at, limit, skip).all(); // food=1: bỏ bill đặt phòng, cho thuê (tab Đặt phòng lo riêng)
      return json({ orders: results.map(orderOut) });
    }
    // Ai đang trong ca ở từng quán, cho trang Realtime. Ảnh chỉ gửi cho người được xem chấm công.
    case 'GET /working': {
      need(u, 'report', 'staff');
      const { results } = await DB.prepare(`SELECT c.uid id, u.name, u.av, c.store, c.t_in "in", c.shift, c.t1, c.t2, ${can(u, 'staff') ? "(SELECT small FROM shots s WHERE s.clock = c.id AND s.kind = 'in')" : 'NULL'} pic FROM clock c JOIN users u ON u.id = c.uid WHERE c.t_out IS NULL AND c.t_in > ?1 AND u.active = 1 AND (?2 = '[]' OR c.store IN (SELECT value FROM json_each(?2))) ORDER BY c.t_in`).bind(Date.now() - 16 * 36e5, places(url, u)).all();
      return json({ staff: results });
    }
    case 'GET /report': {
      need(u, 'report');
      const r = [...range(url, u), places(url, u)], q = (s) => DB.prepare(s).bind(...r);
      // Kỳ trước để so sánh: cùng số ngày, liền trước kỳ này. Một ngày thì chia theo giờ, dài hơn thì theo ngày
      const dUtc = (d) => Date.parse(d + 'T00:00:00Z'), len = Math.round((dUtc(r[1]) - dUtc(r[0])) / 864e5) + 1, qpf = url.searchParams.get('pf'), qpt = url.searchParams.get('pt'), own = DAY.test(qpf) && DAY.test(qpt) && qpf <= qpt && qpt < r[0] && dUtc(r[0]) - dUtc(qpf) < 800 * 864e5;
      const pf = own ? qpf : new Date(dUtc(r[0]) - len * 864e5).toISOString().slice(0, 10), pt = own ? qpt : new Date(dUtc(r[0]) - 864e5).toISOString().slice(0, 10);
      const pts = DB.prepare(len === 1 ? "SELECT store, day, CAST(strftime('%H', at / 1000, 'unixepoch', '+7 hours') AS INTEGER) h, COUNT(*) n, SUM(total) total, COALESCE(SUM(vat), 0) vat, COALESCE(SUM(fee), 0) fee, COALESCE(SUM(fee_x), 0) fx FROM orders o WHERE NOT (" + BK_SQL + ") AND day BETWEEN ?1 AND ?2 AND (?3 = '[]' OR store IN (SELECT value FROM json_each(?3))) AND refund_at IS NULL GROUP BY store, day, h" : "SELECT store, day, 0 h, COUNT(*) n, SUM(total) total, COALESCE(SUM(vat), 0) vat, COALESCE(SUM(fee), 0) fee, COALESCE(SUM(fee_x), 0) fx FROM orders o WHERE NOT (" + BK_SQL + ") AND day BETWEEN ?1 AND ?2 AND (?3 = '[]' OR store IN (SELECT value FROM json_each(?3))) AND refund_at IS NULL GROUP BY store, day").bind(pf, r[1], r[2]);
      const [ptRows, sum, modes, days, items, sources, promos, cuts, cards, stores, brandRows] = await DB.batch([pts,
        q("SELECT COUNT(*) n, COALESCE(SUM(total), 0) gross, COALESCE(SUM(CASE WHEN refund_at IS NULL THEN 0 ELSE total END), 0) refunded, COUNT(refund_at) refunds FROM orders o WHERE NOT (" + BK_SQL + ") AND day BETWEEN ?1 AND ?2 AND (?3 = '[]' OR store IN (SELECT value FROM json_each(?3)))"),
        q("SELECT mode, COUNT(*) n, SUM(total) total, COALESCE(SUM(vat), 0) vat, COALESCE(SUM(fee), 0) fee, COALESCE(SUM(fee_x), 0) fx FROM orders o WHERE NOT (" + BK_SQL + ") AND day BETWEEN ?1 AND ?2 AND (?3 = '[]' OR store IN (SELECT value FROM json_each(?3))) AND refund_at IS NULL GROUP BY mode ORDER BY mode"),
        q("SELECT day, COUNT(*) n, SUM(total) total, COALESCE(SUM(vat), 0) vat, COALESCE(SUM(fee), 0) fee, COALESCE(SUM(fee_x), 0) fx FROM orders o WHERE NOT (" + BK_SQL + ") AND day BETWEEN ?1 AND ?2 AND (?3 = '[]' OR store IN (SELECT value FROM json_each(?3))) AND refund_at IS NULL GROUP BY day ORDER BY day DESC"),
        q("SELECT json_extract(j.value, '$.name') name, MAX(json_extract(j.value, '$.hour')) hour, SUM(json_extract(j.value, '$.qty')) qty, SUM(json_extract(j.value, '$.sum')) total FROM orders o, json_each(o.lines) j WHERE NOT (" + BK_SQL + ") AND day BETWEEN ?1 AND ?2 AND (?3 = '[]' OR store IN (SELECT value FROM json_each(?3))) AND refund_at IS NULL GROUP BY 1 ORDER BY qty DESC, total DESC LIMIT 10"),
        q("SELECT ch, COALESCE((SELECT name FROM channels WHERE id = o.ch), MAX(ch_name)) ch_name, COUNT(*) n, SUM(total) total, COALESCE(SUM(vat), 0) vat, COALESCE(SUM(fee), 0) fee, COALESCE(SUM(fee_x), 0) fx FROM orders o WHERE NOT (" + BK_SQL + ") AND day BETWEEN ?1 AND ?2 AND (?3 = '[]' OR store IN (SELECT value FROM json_each(?3))) AND refund_at IS NULL GROUP BY ch ORDER BY total DESC"),
        q("SELECT promo name, COUNT(*) n, SUM(discount) off FROM orders o WHERE NOT (" + BK_SQL + ") AND day BETWEEN ?1 AND ?2 AND (?3 = '[]' OR store IN (SELECT value FROM json_each(?3))) AND refund_at IS NULL AND discount > 0 GROUP BY promo ORDER BY off DESC"),
        q("SELECT seller, json_extract(j.value, '$.cut.why') why, SUM(json_extract(j.value, '$.qty')) qty, SUM(json_extract(j.value, '$.cut.off')) off FROM orders o, json_each(o.lines) j WHERE NOT (" + BK_SQL + ") AND day BETWEEN ?1 AND ?2 AND (?3 = '[]' OR store IN (SELECT value FROM json_each(?3))) AND refund_at IS NULL AND discount > 0 AND json_extract(j.value, '$.cut.off') > 0 GROUP BY 1, 2 ORDER BY off DESC LIMIT 30"),
        // Ô cửa hàng: mọi cửa hàng người này được xem, không phụ thuộc cửa hàng đang chọn
        DB.prepare("SELECT store, ch, COALESCE((SELECT name FROM channels WHERE id = o.ch), MAX(ch_name)) ch_name, COUNT(*) - COUNT(refund_at) n, COALESCE(SUM(CASE WHEN refund_at IS NULL THEN total END), 0) total, COALESCE(SUM(CASE WHEN refund_at IS NULL THEN vat END), 0) vat, COALESCE(SUM(CASE WHEN refund_at IS NULL THEN fee END), 0) fee, COALESCE(SUM(discount), 0) off, COUNT(refund_at) backs, COALESCE(SUM(CASE WHEN refund_at IS NOT NULL THEN total END), 0) back FROM orders o WHERE NOT (" + BK_SQL + ") AND day BETWEEN ?1 AND ?2 AND (?3 = '[]' OR store IN (SELECT value FROM json_each(?3))) GROUP BY store, ch").bind(r[0], r[1], JSON.stringify(only(u) ? (only(u).length ? only(u) : ['-']) : [])),
        DB.prepare('SELECT s.id, s.name, s.company, c.name company_name FROM stores s LEFT JOIN companies c ON c.id = s.company ORDER BY s.pos, s.name'),
        q("SELECT brand, COUNT(*) n, SUM(total) total, COALESCE(SUM(vat), 0) vat, COALESCE(SUM(fee), 0) fee, COALESCE(SUM(fee_x), 0) fx FROM orders o WHERE NOT (" + BK_SQL + ") AND day BETWEEN ?1 AND ?2 AND (?3 = '[]' OR store IN (SELECT value FROM json_each(?3))) AND refund_at IS NULL GROUP BY brand ORDER BY total DESC"), // theo thương hiệu (cloud kitchen); brand '' là chung
      ]);
      return json({ ...sum.results[0], span: { from: r[0], to: r[1], pf, pt, len, now: Date.now() }, pts: ptRows.results, brands: brandRows.results, modes: modes.results, days: days.results, items: items.results, sources: sources.results, promos: promos.results, cuts: cuts.results, cards: cards.results, stores: stores.results.filter((x) => !only(u) || only(u).includes(x.id)) });
    }
    case 'PUT /buyers': { // sửa hồ sơ khách công ty (không đổi MST)
      need(u, 'clients'); const d = await body(), t = String(b || '').replace(/[\s.]/g, ''); if (!/^\d{10}(-\d{3})?$/.test(t)) throw bad('Mã số thuế gồm 10 số, chi nhánh thêm -3 số');
      const legal = opt(d.legal, 160), address = opt(d.address, 240), email = opt(d.email, 120), phone = opt(d.phone, 20), note = opt(d.note, 200); if (legal.length < 4) throw bad('Nhập tên công ty');
      if (email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) throw bad('Email chưa đúng');
      await DB.prepare("INSERT INTO buyers (tax, legal, address, email, phone, note, find, created, last) VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?8) ON CONFLICT(tax) DO UPDATE SET legal = ?2, address = ?3, email = ?4, phone = ?5, note = ?6, find = ?7").bind(t, legal, address, email, phone, note, plain(legal) + ' ' + t, Date.now()).run();
      return json({ ok: true });
    }
    case 'GET /clients':
      if (b === 'find') { // thu ngân chỉ tra được khi biết đúng số điện thoại
        need(u, 'sell', 'clients');
        const k = phoneOf(url.searchParams.get('phone'));
        const c = k ? await DB.prepare('SELECT c.name, c.phone, c.note, c.buyer_tax, COUNT(o.id) n FROM clients c LEFT JOIN orders o ON o.client = c.id AND o.refund_at IS NULL WHERE c.phone = ? GROUP BY c.id').bind(k).first() : null;
        return json({ client: c ? { ...c, buyer: c.buyer_tax ? await DB.prepare('SELECT tax, legal, address, email FROM buyers WHERE tax = ?').bind(c.buyer_tax).first() : null } : null });
      }
      if (b === 'buyer') { // thu ngân gõ mã số thuế → tự điền tên, địa chỉ, email công ty
        need(u, 'sell', 'clients'); const t = String(url.searchParams.get('tax') || '').replace(/[\s.]/g, '');
        return json({ buyer: /^\d{10}(-\d{3})?$/.test(t) ? await DB.prepare('SELECT tax, legal, address, email FROM buyers WHERE tax = ?').bind(t).first() : null });
      }
      if (b === 'buyers') { // Khách hàng › Công ty: mỗi MST một dòng, số hoá đơn và tổng tiền từ các bill ghi MST đó
        need(u, 'clients'); const q = plain(opt(url.searchParams.get('q'), 60));
        return json({ buyers: (await DB.prepare("SELECT b.*, (SELECT COUNT(*) FROM orders o WHERE json_extract(o.buyer, '$.tax') = b.tax AND o.refund_at IS NULL) n, (SELECT COALESCE(SUM(o.total), 0) FROM orders o WHERE json_extract(o.buyer, '$.tax') = b.tax AND o.refund_at IS NULL) total, (SELECT COUNT(*) FROM clients c WHERE c.buyer_tax = b.tax) people FROM buyers b WHERE ?1 = '' OR instr(b.find, ?1) ORDER BY b.last DESC LIMIT 200").bind(q).all()).results });
      }
      need(u, 'clients');
      if (b) return json({ orders: (await DB.prepare('SELECT * FROM orders WHERE client = ? ORDER BY at DESC LIMIT 20').bind(id(b)).all()).results.map(orderOut) });
      // Chọn cửa hàng thì chỉ tính khách từng mua ở đó. Khách chưa mua lần nào chỉ hiện khi không lọc.
      const at = places(url, u), ask = url.searchParams.get('store') ? 1 : 0;
      const scope = url.searchParams.get('scope') || '', all = JSON.stringify(only(u) ? (only(u).length ? only(u) : ['-']) : scope.split(',').filter((x) => ID.test(x)));
      const [found, cards, total] = await DB.batch([
        DB.prepare("SELECT c.id, c.name, c.phone, c.note, COUNT(o.id) n, COALESCE(SUM(o.total), 0) total, MAX(o.at) last, (SELECT group_concat(store) FROM (SELECT x.store FROM orders x WHERE x.client = c.id AND x.refund_at IS NULL GROUP BY x.store ORDER BY COUNT(*) DESC)) stores FROM clients c LEFT JOIN orders o ON o.client = c.id AND o.refund_at IS NULL AND (?2 = '[]' OR o.store IN (SELECT value FROM json_each(?2))) WHERE ?1 = '' OR instr(c.find, ?1) GROUP BY c.id HAVING ?2 = '[]' OR COUNT(o.id) > 0 OR (?3 = 0 AND NOT EXISTS (SELECT 1 FROM orders x WHERE x.client = c.id)) ORDER BY COALESCE(last, c.created) DESC LIMIT 200").bind(plain(opt(url.searchParams.get('q'), 60)), at, ask),
        DB.prepare('SELECT store, COUNT(DISTINCT client) n, COUNT(*) orders, SUM(total) total FROM orders WHERE client IS NOT NULL AND refund_at IS NULL GROUP BY store'),
        // Ô Tổng: mỗi khách đếm một lần dù mua ở nhiều cửa hàng; không lọc công ty thì tính cả khách chưa mua
        DB.prepare("SELECT CASE WHEN ?1 = '[]' THEN (SELECT COUNT(*) FROM clients) ELSE COUNT(DISTINCT client) END n, COUNT(*) orders FROM orders WHERE client IS NOT NULL AND refund_at IS NULL AND (?1 = '[]' OR store IN (SELECT value FROM json_each(?1)))").bind(all)]);
      return json({ clients: found.results, total: total.results[0], cards: cards.results.filter((x) => !only(u) || only(u).includes(x.store)) });
    case 'GET /print-status': { const s = await storeBy(env, url.searchParams.get('store')); if (!s) return json({ online: false, error: '' });
      // on: số nhân viên đang trong ca ở quán này, hiện trên nút Check in
      const { n } = await DB.prepare('SELECT COUNT(DISTINCT c.uid) n FROM clock c JOIN users u ON u.id = c.uid WHERE c.store = ? AND c.t_out IS NULL AND c.t_in > ? AND u.active = 1').bind(s.id, Date.now() - 16 * 36e5).first();
      // Cashier hỏi mỗi 15 giây: tiện bù các bill chưa ghi kho (mất mạng, lỗi)
      await stockSoft(DB, null); if (s.net) s.perr = await flushNet(DB, s, EXPIRE, LEASE); // bill chờ của máy in Wi‑Fi được gửi lại mỗi lần Cashier hỏi
      return json({ ...printerState(s), terror: s.tprinter ? prnState(s, 't').error : '', on: n }); }
    // Màn hình khách: Cashier ghi bill đang làm, màn hình khách đọc lại. at: lần ghi mà màn hình đã có, chưa đổi thì không gửi lại
    // Đơn khách tự gọi ở gamcoffee.com đang chờ thu ngân. Máy thu ngân hỏi mỗi 5 giây, nhờ vậy website biết quán đang có người trực
    case 'GET /web': case 'PUT /web': {
      need(u, 'sell');
      const d = m === 'PUT' ? await body() : null, s = await storeBy(env, d ? d.store : url.searchParams.get('store')), mine = only(u), now = Date.now();
      if (!s) throw bad('Quán không tồn tại'); if (mine && !mine.includes(s.id)) throw new Stop(403, 'Tài khoản này chỉ bán ở cửa hàng của mình');
      if (d) { const r = await DB.prepare("UPDATE web_orders SET st = 'no', why = ?3, by = ?4 WHERE id = ?1 AND store = ?2 AND st = 'wait' AND NOT EXISTS (SELECT 1 FROM orders WHERE id = ?1)").bind(id(b), s.id, str(d.why, 80, 'Lý do'), u.name).run(); if (!r.meta.changes) throw new Stop(409, 'Đơn này đã được nhận hoặc đã huỷ'); await tellGuest(env, b); return json({ ok: true }); }
      if (now - s.wseen > 30000) await DB.prepare('UPDATE stores SET wseen = ? WHERE id = ?').bind(now, s.id).run();
      // Đơn khách tự đặt đang chờ (1 giờ gần đây) + đặt phòng quản lý đặt giúp cho hôm nay chưa thu tiền: thu ngân nhận là ra bill đúng giá đã chốt (kể cả giảm tay)
      const { results } = await DB.prepare("SELECT id, no, at, ch, name, phone, lines, total, memo, said, pay, deposit, dep_mode, dep_at FROM web_orders WHERE store = ?1 AND ((st = 'wait' AND at > ?2) OR (st = 'ok' AND memo = 'Quản lý đặt' AND json_extract(lines, '$[0].book.day') = ?3 AND NOT EXISTS (SELECT 1 FROM orders o WHERE o.id = web_orders.id))) ORDER BY at").bind(s.id, now - 36e5, dayOf(now)).all();
      return json({ on: !!s.web, now, orders: results.map((w) => ({ ...w, lines: JSON.parse(w.lines) })) });
    }
    // Màn hình bếp: đơn của một quán trong 3 giờ gần đây, không có giá. v là dấu của lần đọc trước, chưa có gì mới thì trả {}
    // Bill treo ở bàn: Cashier mở bàn, gửi món xuống bếp dần, cuối mới thanh toán (POST /orders với cùng id thì bill này tự đóng)
    case 'GET /tabs': case 'PUT /tabs': case 'DELETE /tabs': {
      need(u, 'sell');
      const d = m === 'PUT' ? await body() : null, s = await storeBy(env, d ? d.store : url.searchParams.get('store')), mine = only(u), now = Date.now();
      if (!s) throw bad('Quán không tồn tại'); if (mine && !mine.includes(s.id)) throw new Stop(403, 'Tài khoản này chỉ bán ở cửa hàng của mình');
      if (m === 'DELETE') { const r = await DB.prepare('DELETE FROM tabs WHERE id = ? AND store = ?').bind(id(b), s.id).run(); if (!r.meta.changes) throw new Stop(409, 'Bàn này đã đóng'); await DB.batch([DB.prepare('DELETE FROM made WHERE id = ?').bind(b), DB.prepare('DELETE FROM kitchen WHERE id = ?').bind(b)]); return json({ ok: true }); }
      if (m === 'PUT') {
        const tn = Number(d.tbl); if (!(Number.isInteger(tn) && tn >= 1 && tn <= (s.tables || 0))) throw bad('Chọn bàn');
        const items = new Map((await DB.prepare('SELECT id, name FROM items WHERE gone = 0').all()).results.map((x) => [x.id, x]));
        const old = await DB.prepare('SELECT lines FROM tabs WHERE id = ? AND store = ?').bind(id(b), s.id).first(), was = old ? JSON.parse(old.lines) : [];
        const lines = list(d.lines, 100, (l, i) => {
          if (!l || typeof l !== 'object' || !items.has(l.item)) throw bad('Món không hợp lệ');
          const qty = Number(l.qty); if (!(qty > 0 && qty <= 99)) throw bad('Số lượng không hợp lệ');
          const sent = was[i]?.sent === 1 || (d.send ? 1 : 0); // dòng đã gửi bếp thì giữ nguyên là đã gửi
          return { item: l.item, name: items.get(l.item).name, size: opt(l.size, 30), ...(l.sid ? { sid: id(l.sid) } : {}), tops: list(l.tops || [], 20, (t) => ({ id: id(t.id), name: str(t.name, 60, 'Topping'), price: vnd(t.price, 'Giá topping') })), note: opt(l.note, 60), qty, unit: vnd(l.unit, 'Đơn giá'), ...(l.hour ? { hour: true } : {}), sent };
        });
        if (was.some((l, i) => l.sent && (!lines[i] || lines[i].item !== l.item || lines[i].qty < l.qty))) throw new Stop(409, 'Món đã gửi bếp thì không bỏ được, chỉ thêm');
        const other = await DB.prepare('SELECT id FROM tabs WHERE store = ? AND tbl = ? AND id <> ?').bind(s.id, String(tn), b).first(); if (other) throw new Stop(409, `Bàn ${tn} đang có bill khác`);
        await DB.prepare('INSERT INTO tabs (id, store, tbl, opened, by, lines, note, guests, at) VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?4) ON CONFLICT(id) DO UPDATE SET tbl = ?3, lines = ?6, note = ?7, guests = ?8, at = ?4').bind(id(b), s.id, String(tn), now, u.name, JSON.stringify(lines), opt(d.note, 120), Math.max(0, Math.min(99, Number(d.guests) || 0))).run();
      }
      const { results } = await DB.prepare('SELECT t.*, k.done, k.ticks FROM tabs t LEFT JOIN kitchen k ON k.id = t.id WHERE t.store = ? ORDER BY CAST(t.tbl AS INTEGER)').bind(s.id).all();
      return json({ tables: s.tables || 0, tabs: results.map((t) => ({ ...t, lines: JSON.parse(t.lines), ticks: JSON.parse(t.ticks || '[]') })) });
    }
    case 'GET /kitchen': case 'PUT /kitchen': case 'POST /kitchen': {
      need(u, 'sell');
      const d = m !== 'GET' ? await body() : null, s = await storeBy(env, d ? d.store : url.searchParams.get('store')), mine = only(u), now = Date.now();
      if (!s) throw bad('Quán không tồn tại'); if (mine && !mine.includes(s.id)) throw new Stop(403, 'Tài khoản này chỉ bán ở cửa hàng của mình');
      // Bắt đầu làm một mẻ: list là [đơn, vị trí món]. Trả về các món vừa được nhận, món iPad khác đã nhận trước thì không có, nên mỗi tem chỉ in một lần. back: bỏ, chưa làm nữa
      if (m === 'POST') {
        const l = JSON.stringify(list(d.list, 300, (x) => { if (!Array.isArray(x) || !Number.isInteger(x[1]) || x[1] < 0 || x[1] > 99) throw bad('Dữ liệu không hợp lệ'); return [id(x[0]), x[1]]; }));
        const [r] = await DB.batch([
          d.back ? DB.prepare("DELETE FROM made WHERE (id, line) IN (SELECT value ->> 0, value ->> 1 FROM json_each(?1)) AND id IN (SELECT id FROM orders WHERE store = ?2)").bind(l, s.id)
            : DB.prepare("INSERT INTO made (id, line, at) SELECT j.value ->> 0, j.value ->> 1, ?3 FROM json_each(?1) j WHERE EXISTS (SELECT 1 FROM orders WHERE id = j.value ->> 0 AND store = ?2 AND refund_at IS NULL) OR EXISTS (SELECT 1 FROM tabs WHERE id = j.value ->> 0 AND store = ?2) ON CONFLICT DO NOTHING RETURNING id, line").bind(l, s.id, now),
          DB.prepare("INSERT INTO kitchen (id, store, at) SELECT DISTINCT id, store, ?3 FROM (SELECT id, store FROM orders WHERE store = ?2 UNION ALL SELECT id, store FROM tabs WHERE store = ?2) WHERE id IN (SELECT value ->> 0 FROM json_each(?1)) ON CONFLICT(id) DO UPDATE SET at = MAX(?3, at + 1)").bind(l, s.id, now),
          DB.prepare('DELETE FROM made WHERE at < ?').bind(now - 2 * 864e5)]);
        return json({ at: now, mine: d.back ? [] : r.results.map((x) => [x.id, x.line]) });
      }
      if (d) {
        const o = await DB.prepare('SELECT x.id, k.done, k.ticks FROM (SELECT id FROM orders WHERE id = ?1 AND store = ?2 UNION ALL SELECT id FROM tabs WHERE id = ?1 AND store = ?2) x LEFT JOIN kitchen k ON k.id = x.id').bind(id(b), s.id).first(); if (!o) throw new Stop(404, 'Không tìm thấy đơn');
        if (d.ring) { const r = await tellGuest(env, o.id); if (r === 'none') throw new Stop(409, 'Khách chưa bật thông báo trên điện thoại'); if (r === 'fail') throw new Stop(502, 'Chưa gửi được, thử lại sau'); return json({ ok: true }); } // bếp báo lại khách
        const ticks = list(d.ticks || [], 100, (x) => { if (!Number.isInteger(x) || x < 0 || x > 99) throw bad('Dữ liệu không hợp lệ'); return x; });
        await DB.batch([DB.prepare('INSERT INTO kitchen (id, store, ticks, done, at) VALUES (?1, ?2, ?3, ?4, ?5) ON CONFLICT(id) DO UPDATE SET ticks = ?3, done = ?4, at = MAX(?5, at + 1)').bind(o.id, s.id, JSON.stringify(ticks), d.done ? now : null, now), DB.prepare('DELETE FROM kitchen WHERE at < ?').bind(now - 2 * 864e5)]);
        // đơn web: điện thoại khách nhận thông báo. Xong từng món thì báo món đó xong, xong cả đơn thì mời xuống quầy lấy
        const had = JSON.parse(o.ticks || '[]');
        if ((d.done && !o.done) || (!d.done && ticks.some((x) => !had.includes(x)))) await tellGuest(env, o.id);
        return json({ ok: true });
      }
      // Bill treo ở bàn (tabs) cũng vào bếp: món chưa gửi mang cờ hold, bếp không hiện. Thanh toán xong thành đơn cùng id nên tem, trạng thái giữ nguyên
      const { results } = await DB.prepare(`SELECT * FROM (SELECT o.id, o.no, o.label, o.at, o.received, o.ch_name, o.app, o.app_id, o.lines, o.tag, o.brand, c.name client_name, k.ticks, k.done, k.at kat, (SELECT json_group_object(line, at) FROM made WHERE id = o.id) made, EXISTS (SELECT 1 FROM web_orders w WHERE w.id = o.id) web, 0 tab FROM orders o LEFT JOIN clients c ON c.id = o.client LEFT JOIN kitchen k ON k.id = o.id WHERE o.day IN (?1, ?2) AND o.store = ?3 AND o.refund_at IS NULL AND o.received > ?4
        UNION ALL SELECT t.id, 0 no, 'Bàn ' || t.tbl label, t.opened at, t.at received, 'Tại quán · Bàn ' || t.tbl ch_name, NULL app, NULL app_id, t.lines, '' tag, '' brand, NULL client_name, k.ticks, k.done, k.at kat, (SELECT json_group_object(line, at) FROM made WHERE id = t.id) made, 0 web, 1 tab FROM tabs t LEFT JOIN kitchen k ON k.id = t.id WHERE t.store = ?3 AND EXISTS (SELECT 1 FROM json_each(t.lines) j WHERE json_extract(j.value, '$.sent') = 1)) ORDER BY received, no`).bind(dayOf(now), dayOf(now - 3 * 36e5), s.id, now - 3 * 36e5).all();
      const v = [results.length, results[0]?.id || '', ...['received', 'kat'].map((k) => results.reduce((n, o) => Math.max(n, o[k] || 0), 0))].join(':');
      if (v === url.searchParams.get('v')) return json({});
      return json({ v, now, orders: results.map(({ kat, received, ticks, lines, made, ...o }) => ({ ...o, in: received, made: JSON.parse(made || '{}'), ticks: JSON.parse(ticks || '[]'), lines: JSON.parse(lines).map(({ sum, cut, base, sent, ...l }) => ({ ...l, ...(o.tab && !sent ? { hold: true } : {}), tops: (l.tops || []).map(({ name }) => ({ name })) })) })) });
    }
    case 'GET /screen': case 'PUT /screen': {
      need(u, 'sell');
      const d = m === 'PUT' ? await body() : null, s = await storeBy(env, d ? d.store : url.searchParams.get('store')), mine = only(u), now = Date.now();
      if (!s) throw bad('Quán không tồn tại'); if (mine && !mine.includes(s.id)) throw new Stop(403, 'Tài khoản này chỉ bán ở cửa hàng của mình');
      if (d) {
        const t = JSON.stringify(d.data); if (!d.data || typeof d.data !== 'object' || t.length > 60000) throw bad('Dữ liệu không hợp lệ');
        await DB.prepare('INSERT INTO screens (store, data, at) VALUES (?1, ?2, ?3) ON CONFLICT(store) DO UPDATE SET data = ?2, at = MAX(?3, at + 1)').bind(s.id, t, now).run(); return json({ ok: true });
      }
      const r = await DB.prepare('SELECT data, at FROM screens WHERE store = ?').bind(s.id).first(), old = !!r && now - r.at > EXPIRE;
      return json(!r || (String(r.at) === url.searchParams.get('at') && !old) ? {} : { at: r.at, old, data: old ? null : JSON.parse(r.data) });
    }
    case 'POST /print': {
      need(u, 'sell', 'orders', 'report', 'settings');
      const d = await body(), now = Date.now(), at = await storeBy(env, d.store);
      if (!at) throw bad('Quán không tồn tại');
      const slip = (pages, max = 4) => { // các tờ của một máy in, ảnh 1-bit
        let x = '';
        for (const g of list(pages || [], max, (v) => v)) {
          const w = Number(g?.width), bands = list(g?.bands, 30, (v) => v);
          if (![280, 384, 576].includes(w) || !bands.length) throw bad('Nội dung in không hợp lệ');
          for (const [h, data] of bands) {
            if (!Number.isInteger(h) || h < 1 || h > 800 || typeof data !== 'string' || data.length !== Math.ceil((h * w) / 8 / 3) * 4 || !/^[A-Za-z0-9+/]+={0,2}$/.test(data)) throw bad('Nội dung in không hợp lệ');
            x += `<image width="${w}" height="${h}" color="color_1" mode="mono">${data}</image>`;
          }
          x += '<cut type="feed"/>';
        }
        return x;
      };
      const bill = (d.drawer === true ? '<pulse drawer="drawer_1" time="pulse_100"/>' : '') + slip(d.pages), tem = slip(d.tem, 60);
      if ([bill, tem].some((x) => x.length > 1900000)) throw bad('Bill quá dài');
      if (!bill && !tem) throw bad('Nội dung in không hợp lệ');
      const oid = typeof d.oid === 'string' && ID.test(d.oid) ? d.oid : '', whats = oid ? list(d.what || [], 3, (v) => { if (!['bill', 'kit', 'tem'].includes(v)) throw bad('Dữ liệu không hợp lệ'); return v; }) : [];
      const jid = () => 'gam' + now.toString(36) + b64(crypto.getRandomValues(new Uint8Array(6))).replace(/[-_]/g, 'x'), bid = jid(), tid = jid();
      const job = (id2, x, kind, what) => DB.prepare('INSERT INTO jobs (id, created, body, store, kind, ord, what) VALUES (?, ?, ?, ?, ?, ?, ?)').bind(id2, now, x, at.id, kind, oid, what);
      const mark = (id2, what) => DB.prepare("INSERT INTO prints (ord, what, job, st, at, err) VALUES (?1, ?2, ?3, 'wait', ?4, '') ON CONFLICT(ord, what) DO UPDATE SET job = ?3, st = 'wait', at = ?4, err = ''").bind(oid, what, id2, now);
      const bw = whats.filter((x) => x !== 'tem'), tw = whats.filter((x) => x === 'tem');
      await DB.batch([DB.prepare('DELETE FROM jobs WHERE created < ?').bind(now - EXPIRE), DB.prepare('DELETE FROM prints WHERE at < ?').bind(now - 90 * 864e5), ...(bill ? [job(bid, bill, '', bw.join('+')), ...bw.map((x) => mark(bid, x))] : []), ...(tem ? [job(tid, tem, 'tem', 'tem'), ...tw.map((x) => mark(tid, x))] : [])]);
      if (bill && at.net) at.perr = await flushNet(DB, at, EXPIRE, LEASE);
      return json({ error: bill ? printerState(at).error : '', terror: tem ? prnState(at, 't').error : '' });
    }
  }

  // ---- Quản trị ----
  const staff = await staffRoute(key, b, c, u, url, { env, body, json, bad, Stop, id, str, opt, vnd, list, can, boss, isSuper, need, pub, USERS, DAY, okPin, hashPin, dayOf, NO_PIN, createOrder, parseBuyer, EvErr, OT_PAY: CFG.ot_pay, OT_WHYS: CFG.ot_whys, OFF_WHYS: CFG.off_whys });
  if (staff) return staff;
  const biz = await bizRoute(key, b, c, u, url, { env, body, json, bad, Stop, id, str, opt, vnd, list, can, boss, need, pub, USERS, DAY, okPin, hashPin, dayOf, NO_PIN, only, OT_PAY: CFG.ot_pay, OT_WHYS: CFG.ot_whys, OFF_WHYS: CFG.off_whys });
  if (biz) return biz;
  const ev = await einvRoute(key, b, c, u, url, { env, body, json, bad, Stop, need, can, boss, dayOf, settings, config, planOf }); if (ev) return ev;
  const mp = await meposRoute(key, b, c, u, url, { env, body, json, bad, Stop, boss, DAY, dayOf, reverseOrder, vatSplit, planOf, config, feeCalc });
  if (mp) return mp;
  const gr = await grabRoute(key, b, u, { env, body, json, bad, Stop, boss });
  if (gr) return gr;
  const vc = await voucherRoute(key, b, c, u, url, { env, body, json, bad, Stop, need, can, boss, list, opt, str, vnd, id, DAY, dayOf }); if (vc) return vc;
  need(u, { config: 'settings', stores: 'settings', storepics: 'settings', companies: 'settings', depot: 'settings', channels: 'settings', brands: 'settings', promos: 'promo', clients: 'clients' }[a] || 'menu');
  switch (key) {
    case 'PUT /super': { // Chủ chuyển quyền Chủ cho một Quản lý khác
      if (!isSuper(u)) throw new Stop(403, 'Chỉ Chủ làm được việc này');
      const to = await DB.prepare(USERS + ' WHERE u.id = ?').bind(id(b)).first();
      if (!to || !to.active || !boss(to)) throw bad('Chọn một Quản lý đang làm');
      await DB.batch([put(env, 'super', to.id), DB.prepare('UPDATE users SET ver = ver + 1 WHERE id IN (?1, ?2)').bind(u.id, to.id)]);
      return json({ ok: true, out: to.id !== u.id });
    }
    case 'PUT /config': {
      const d = await body(), v = {};
      for (const k of Object.keys(CFG)) if (d[k] !== undefined) v[k] = opt(String(d[k]), k.endsWith('whys') ? 400 : k === 'brand_sold' ? 2000 : k === 'hello' ? 200 : 120); // brand_sold: thương hiệu chính bán ở quán nào, kênh nào ({} = mọi nơi)
      const now = { ...config(await settings(env)), ...v };
      if (!now.shop) throw bad('Nhập tên quán');
      { let p; try { p = JSON.parse(now.vat_plan); } catch { p = null; } if (!Array.isArray(p) || !p.length || p.length > 20 || p.some((x) => !DAY.test(x?.from || '') || typeof x.rate !== 'number' || x.rate < 0 || x.rate > 20)) throw bad('Lịch thuế VAT không hợp lệ'); now.vat_plan = JSON.stringify(p.map(({ from, rate }) => ({ from, rate })).sort((a, z) => (a.from < z.from ? -1 : 1))); }
      if (!['0', '1'].includes(now.till_peek)) throw bad('Cài đặt kết ca không hợp lệ');
      if (!/^\d{1,7}$/.test(now.ot_pay)) throw bad('Mức OT không hợp lệ');
      if (!/^\d{1,3}$/.test(now.cut_max) || +now.cut_max > 100) throw bad('Mức giảm tối đa từ 0 đến 100%');
      if (!/^\d{1,2}(\.\d{1,2})?$/.test(String(now.cit_rate).replace(',', '.'))) throw bad('Thuế suất TNDN từ 0 đến 99%'); now.cit_rate = String(now.cit_rate).replace(',', '.');
      if (!/^\d{1,3}$/.test(now.web_pct) || +now.web_pct > 100 || !/^\d{0,9}$/.test(now.web_cap)) throw bad('Mức giảm khách tự đặt từ 0 đến 100%');
      if (+now.cut_max && !now.whys.split(',').some((w) => w.trim())) throw bad('Cần ít nhất một lý do giảm');
      for (const k of ['whys', 'ot_whys', 'off_whys', 'exp_whys']) if (v[k]) v[k] = v[k].split(',').map((w) => w.trim().slice(0, 40)).filter(Boolean).join(', ');
      if (!now.ot_whys.split(',').some((w) => w.trim())) throw bad('Cần ít nhất một lý do tăng ca');
      if (!now.off_whys.split(',').some((w) => w.trim())) throw bad('Cần ít nhất một lý do xin nghỉ');
      if (!now.exp_whys.split(',').some((w) => w.trim())) throw bad('Cần ít nhất một loại chi phí');
      if (Object.keys(v).length) await DB.batch(Object.entries(v).map(([k, x]) => put(env, k, x)));
      return json({ ok: true });
    }
    case 'PUT /stores': {
      const d = await body(), sid = id(b), name = str(d.name, 30, 'Tên quán'), on = d.active === false ? 0 : 1;
      const { results } = await DB.prepare('SELECT id, name, active FROM stores WHERE id <> ?').bind(sid).all();
      const chs = [...new Set(list(d.channels, 50, chId))];
      if (!chs.length) throw bad('Chọn ít nhất một kênh');
      const company = opt(d.company, 40), paper = d.paper === '58' ? '58' : '80', bit = (x) => (x ? 1 : 0);
      // Giờ mở cửa và các ca của quán. Đóng cửa sau nửa đêm thì giờ đóng nhỏ hơn giờ mở.
      const hour = (x) => { if (!/^([01]\d|2[0-3]):[0-5]\d$/.test(x)) throw bad('Giờ không hợp lệ'); return x; }, open = d.open || d.close ? hour(d.open) : '', close = open && hour(d.close);
      if (open && open === close) throw bad('Giờ không hợp lệ');
      if (!(await DB.prepare('SELECT 1 FROM companies WHERE id = ?').bind(company).first())) throw bad('Chọn công ty cho cửa hàng');
      if (results.some((x) => x.name.toLocaleLowerCase('vi') === name.toLocaleLowerCase('vi'))) throw new Stop(409, 'Đã có quán trùng tên');
      if (!on && !results.some((x) => x.active)) throw new Stop(409, 'Phải còn ít nhất một quán đang mở');
      if (on && env.PLAN?.stores && (await DB.prepare('SELECT COUNT(*) n FROM stores WHERE active = 1 AND id <> ?').bind(sid).first()).n >= env.PLAN.stores) throw new Stop(402, `Gói đang dùng có tối đa ${env.PLAN.stores} quán. Liên hệ GAMPOS để nâng gói`);
      const was = (await DB.prepare('SELECT name FROM stores WHERE id = ?').bind(sid).first())?.name;
      await DB.prepare('INSERT INTO stores (id, name, address, phone, active, channels, company, printer, paper, ticket, drawer, pkey, open, close, tprinter, tpaper, tkey, web, tlate, tables, pos, net, full, bill, booking, city, depot, partner, grab_id, grab_mid, shopee_id, lease, wifi, wifi_pass) VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?9, ?10, ?11, ?12, ?13, ?14, ?15, ?16, ?17, ?18, ?19, ?20, (SELECT COUNT(*) FROM stores), ?21, ?22, ?23, ?24, ?25, ?26, ?27, ?28, ?29, ?30, ?31, ?32, ?33) ON CONFLICT(id) DO UPDATE SET lease = ?31, wifi = ?32, wifi_pass = ?33, grab_id = ?28, grab_mid = ?29, shopee_id = ?30, bill = ?23, booking = ?24, city = ?25, depot = ?26, partner = ?27, name = ?2, address = ?3, phone = ?4, active = ?5, channels = ?6, company = ?7, printer = ?8, paper = ?9, ticket = ?10, drawer = ?11, open = ?13, close = ?14, tprinter = ?15, tpaper = ?16, web = ?18, tlate = ?19, tables = ?20, full = ?22, perr = CASE WHEN net <> ?21 THEN substr(perr, 1, 0) ELSE perr END, net = ?21').bind(sid, name, opt(d.address, 120), opt(d.phone, 20), on, JSON.stringify(chs), company, bit(d.printer), paper, bit(d.ticket), bit(d.drawer), printKey(), open, close, bit(d.tprinter), d.tpaper === '40' ? '40' : '58', printKey(), bit(d.web), d.tlate === '0' || d.tlate === false ? 0 : d.tlate === '2' ? 2 : 1, (() => { const t = Number(d.tables || 0); if (!(Number.isInteger(t) && t >= 0 && t <= 200)) throw bad('Số bàn từ 0 đến 200'); return t; })(), (() => { const v = String(d.net || '').trim(); if (v && !netTarget(v)) throw bad('Địa chỉ máy in Wi‑Fi chưa đúng, ví dụ 113.161.20.5:39100'); return v.toLowerCase(); })(), opt(d.full, 60).trim(), ['qr', 'both'].includes(d.bill) ? d.bill : 'print', bit(d.booking), opt(d.city, 40).trim(), bit(d.depot), bit(d.partner), (() => { const v = opt(d.grab_id, 40).trim(); if (v && !/^[A-Za-z0-9\-]{4,40}$/.test(v)) throw bad('Mã quán Grab dạng 5-C8ATRFJWJCDDAN (lấy từ địa chỉ trang Grab Merchant)'); return v; })(), opt(d.grab_mid, 40).trim(), opt(d.shopee_id, 40).trim(), bit(d.lease), opt(d.wifi, 40).trim(), opt(d.wifi_pass, 40).trim()).run();
      if (d.einv_from !== undefined) { const f = String(d.einv_from || ''); if (f && !/^\d{4}-\d{2}-\d{2}$/.test(f)) throw bad('Ngày bắt đầu hoá đơn điện tử không đúng'); await DB.prepare('UPDATE stores SET einv_from = ?2 WHERE id = ?1').bind(sid, f).run(); }
      if (was === undefined) await DB.prepare("INSERT INTO shifts (id, name, t1, t2, store, need, icon) SELECT lower(hex(randomblob(16))), name, t1, t2, ?1, need, icon FROM shifts WHERE gone = 0 AND store = (SELECT id FROM stores WHERE id <> ?1 ORDER BY pos, name LIMIT 1)").bind(sid).run(); // cửa hàng mới có sẵn các ca của cửa hàng đầu tiên
      // Quán mới có sẵn một tài khoản thu ngân; đổi tên quán thì tên tài khoản đổi theo
      await DB.batch([addTills(DB), DB.prepare('UPDATE users SET name = ?2 WHERE role = ?3 AND store = ?1 AND name = ?4').bind(sid, 'Cashier ' + name, TILL, 'Cashier ' + was), DB.prepare("UPDATE users SET company = CASE WHEN role = ?3 OR company = '' THEN ?2 WHEN instr(',' || company || ',', ',' || ?2 || ',') > 0 THEN company ELSE company || ',' || ?2 END WHERE store = ?1").bind(sid, company, TILL)]);
      return json({ ok: true });
    }
    case 'PUT /storepics': { // ảnh bìa và bộ ảnh (tối đa 8) của quán cho User App. gallery: [{ k }] giữ ảnh cũ, [{ data }] ảnh mới, theo thứ tự hiện
      const d = await body(), sid = id(b), st = await DB.prepare('SELECT pics FROM stores WHERE id = ?').bind(sid).first(); if (!st) throw new Stop(404, 'Không tìm thấy cửa hàng');
      const old = JSON.parse(st.pics || '{}'), now = Date.now(), rows = [], cover = picOf(d.cover), g = Array.isArray(d.gallery) ? d.gallery.slice(0, 8) : old.g || [];
      let c = old.c || 0; if (cover !== null) { rows.push(...picRows(DB, 'sc:' + sid, cover, null).filter(Boolean)); c = cover ? now : 0; }
      const keep = new Set(), out = [];
      for (const x of g) {
        if (x?.k) { const o = (old.g || []).find((y) => y.k === x.k); if (o) { keep.add(o.k); out.push(o); } continue; }
        const data = picOf(x?.data); if (!data) continue; const k = `sg:${sid}:${crypto.randomUUID().slice(0, 8)}`; rows.push(...picRows(DB, k, data, null).filter(Boolean)); out.push({ k, v: now });
      }
      for (const o of old.g || []) if (!keep.has(o.k)) rows.push(DB.prepare('DELETE FROM photos WHERE item = ?').bind(o.k));
      rows.push(DB.prepare('UPDATE stores SET pics = ? WHERE id = ?').bind(JSON.stringify({ c, g: out }), sid)); await DB.batch(rows);
      return json({ ok: true, pics: { c, g: out } });
    }
    case 'POST /channels': { // /channels/recalc {from, to}: áp thiết lập hoa hồng hiện tại (kênh + chương trình) lại cho các bill trong khoảng ngày; chỉ chủ quán
      if (b !== 'recalc') throw bad('Không hiểu');
      if (u.role !== 'owner') throw new Stop(403, 'Chỉ chủ quán được tính lại hoa hồng');
      const d = await body(), from = DAY.test(d.from || '') ? d.from : null, to = DAY.test(d.to || '') ? d.to : null;
      if (!from || !to || from > to) throw bad('Chọn khoảng ngày');
      if ((Date.parse(to) - Date.parse(from)) / 864e5 > 400) throw bad('Tối đa 400 ngày một lần');
      const f = await feeCalc(DB), { results } = await DB.prepare("SELECT id, ch, store, day, total, fee, fee_vat FROM orders WHERE day BETWEEN ?1 AND ?2 AND ch IS NOT NULL AND ch <> '' AND fee_x = 0").bind(from, to).all();
      const ups = results.map((o) => ({ id: o.id, ...f.of(o.ch, o.store, o.day, o.total) })).filter((x, i) => x.fee !== results[i].fee || x.fvat !== results[i].fee_vat);
      for (let i = 0; i < ups.length; i += 100) await DB.batch(ups.slice(i, i + 100).map((x) => DB.prepare('UPDATE orders SET fee = ?2, fee_vat = ?3 WHERE id = ?1').bind(x.id, x.fee, x.fvat)));
      return json({ ok: true, n: results.length, changed: ups.length });
    }
    case 'PUT /channels': { // loại kênh chốt lúc tạo, vì đơn cũ và đơn đang chờ gửi dựa vào nó
      const d = await body(), cid = chId(b), name = str(d.name, 30, 'Tên kênh');
      const { results } = await DB.prepare('SELECT name FROM channels WHERE id <> ? AND gone = 0').bind(cid).all();
      if (results.some((x) => x.name.toLocaleLowerCase('vi') === name.toLocaleLowerCase('vi'))) throw new Stop(409, 'Đã có kênh trùng tên');
      const pct = (v) => { const n = Number(v || 0); if (!(n >= 0 && n <= 100)) throw bad('Phí sàn từ 0 đến 100%'); return Math.round(n * 100) / 100; }, fee = pct(d.fee);
      const fees = d.fees && typeof d.fees === 'object' ? Object.entries(d.fees).slice(0, 200).map(([s, v]) => [id(s), pct(v)]) : []; // phí riêng từng cửa hàng
      await DB.prepare('INSERT INTO channels (id, name, kind, fee, noid, brand, pos, fvat, askfee) VALUES (?1, ?2, ?3, ?4, ?5, ?6, (SELECT COUNT(*) FROM channels), ?7, ?8) ON CONFLICT(id) DO UPDATE SET name = ?2, fee = ?4, noid = ?5, brand = ?6, fvat = ?7, askfee = ?8').bind(cid, name, d.kind === 'app' ? 'app' : 'counter', fee, d.noid ? 1 : 0, await brandOf(DB, d.brand), pct(d.fvat), d.askfee ? 1 : 0).run();
      const logo = picOf(d.photo); if (logo !== null) await DB.batch(picRows(DB, 'ch:' + cid, logo, DB.prepare('UPDATE channels SET pic = ? WHERE id = ?').bind(logo ? Date.now() : 0, cid)));
      if (fees.length) await DB.batch(fees.map(([s, v]) => DB.prepare('UPDATE stores SET fees = json_set(fees, ?, ?) WHERE id = ?').bind(`$."${cid}"`, v, s)));
      return json({ ok: true });
    }
    case 'DELETE /channels': {
      const r = await DB.prepare('UPDATE channels SET gone = 1 WHERE id = ?1 AND NOT EXISTS (SELECT 1 FROM stores, json_each(stores.channels) j WHERE j.value = ?1)').bind(chId(b)).run();
      if (!r.meta.changes) throw new Stop(409, 'Kênh đang dùng ở cửa hàng, bỏ chọn ở cửa hàng trước');
      return json({ ok: true });
    }
    case 'PUT /clients': {
      const d = await body(), cid = id(b), phone = phoneOf(d.phone), name = opt(d.name, 60);
      if (!phone) throw bad('Số điện thoại không hợp lệ');
      if (await DB.prepare('SELECT 1 FROM clients WHERE phone = ? AND id <> ?').bind(phone, cid).first()) throw new Stop(409, 'Số điện thoại này đã có khách khác');
      await DB.prepare('INSERT INTO clients (id, phone, name, note, find, created) VALUES (?1, ?2, ?3, ?4, ?5, ?6) ON CONFLICT(id) DO UPDATE SET phone = ?2, name = ?3, note = ?4, find = ?5').bind(cid, phone, name, opt(d.note, 200), plain(name) + ' ' + phone, Date.now()).run();
      return json({ ok: true });
    }
    case 'DELETE /clients': // xoá hẳn thông tin khách, đơn hàng vẫn giữ
      await DB.batch([DB.prepare('UPDATE orders SET client = NULL WHERE client = ?').bind(id(b)), DB.prepare('DELETE FROM clients WHERE id = ?').bind(b)]);
      return json({ ok: true });
    // Thương hiệu (tuỳ chọn): tên, màu nhãn, logo. Xoá là ẩn; nhóm món và kênh thuộc thương hiệu đó về chung
    case 'PUT /brands': {
      const d = await body(), bid = id(b), name = str(d.name, 40, 'Tên thương hiệu'), color = /^#[0-9a-fA-F]{6}$/.test(d.color || '') ? d.color : '';
      const sold = d.sold && typeof d.sold === 'object' && !Array.isArray(d.sold) ? Object.fromEntries(Object.entries(d.sold).filter(([k, v]) => ID.test(k) && Array.isArray(v) && v.length).map(([k, v]) => [k, v.filter((c) => c === '*' || ID.test(c)).slice(0, 20)])) : {}; // quán nào, kênh nào bán thương hiệu này; {} = mọi nơi
      await DB.prepare('INSERT INTO brands (id, name, color, pos, sold) VALUES (?1, ?2, ?3, (SELECT COUNT(*) FROM brands), ?4) ON CONFLICT(id) DO UPDATE SET name = ?2, color = ?3, gone = 0, sold = ?4').bind(bid, name, color, JSON.stringify(sold)).run();
      const logo = picOf(d.photo); if (logo !== null) await DB.batch(picRows(DB, 'br:' + bid, logo, DB.prepare('UPDATE brands SET pic = ? WHERE id = ?').bind(logo ? Date.now() : 0, bid)));
      return json({ ok: true });
    }
    case 'DELETE /brands': { await DB.batch([DB.prepare('UPDATE brands SET gone = 1 WHERE id = ?1'), DB.prepare("UPDATE cats SET brand = '' WHERE brand = ?1"), DB.prepare("UPDATE channels SET brand = '' WHERE brand = ?1")].map((q) => q.bind(id(b)))); return json({ ok: true }); }
    case 'PUT /companies': {
      const d = await body(), bin = opt(d.bank_bin, 6), acc = opt(d.bank_acc, 30).replace(/\s/g, '');
      if ((bin || acc) && (!/^\d{6}$/.test(bin) || !/^[A-Za-z0-9]{4,19}$/.test(acc))) throw bad('Chọn ngân hàng và nhập đúng số tài khoản');
      const link = opt(d.bank_url, 200); if (link && !/^https:\/\/[^\s"'<>]+$/.test(link)) throw bad('Link ngân hàng phải bắt đầu bằng https://');
      const tax = opt(d.tax, 20).replace(/\s/g, ''); if (tax && !/^\d{10}(-\d{3})?$/.test(tax)) throw bad('Mã số thuế gồm 10 số, chi nhánh thêm -3 số');
      const email = opt(d.email, 80).trim(); if (email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) throw bad('Email không đúng');
      await DB.prepare('INSERT INTO companies (id, name, bank_bin, bank_acc, bank_name, bank_url, legal, tax, address, rep, rep_title, email, phone, pos) VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?9, ?10, ?11, ?12, ?13, (SELECT COUNT(*) FROM companies)) ON CONFLICT(id) DO UPDATE SET name = ?2, bank_bin = ?3, bank_acc = ?4, bank_name = ?5, bank_url = ?6, legal = ?7, tax = ?8, address = ?9, rep = ?10, rep_title = ?11, email = ?12, phone = ?13').bind(id(b), str(d.name, 60, 'Tên công ty'), bin, acc, opt(d.bank_name, 60), link, opt(d.legal, 120), tax, opt(d.address, 200), opt(d.rep, 60), opt(d.rep_title, 40), email, opt(d.phone, 20)).run();
      if (d.einv && typeof d.einv === 'object') { // hoá đơn điện tử: chỉ chủ quán, mật khẩu MISA lưu mã hoá
        if (!boss(u)) throw new Stop(403, 'Chỉ chủ quán cấu hình hoá đơn điện tử');
        const co = await DB.prepare('SELECT * FROM companies WHERE id = ?').bind(id(b)).first(); let v; try { v = await einvSave(env, co, d.einv); } catch (e) { throw bad(e.message); }
        await DB.prepare('UPDATE companies SET einv = ?2 WHERE id = ?1').bind(co.id, v).run();
      }
      if ('pay_terms' in d) { // lịch trả tiền mua hàng của công ty: trả ngay / hàng tuần thứ X / hàng tháng ngày X / sau N ngày kể từ ngày hoá đơn
        const v = d.pay_terms && typeof d.pay_terms === 'object' ? d.pay_terms : null, kind = ['now', 'weekly', 'monthly', 'days'].includes(v?.kind) ? v.kind : '', out = !kind ? null : kind === 'weekly' ? { kind, dow: Math.min(7, Math.max(1, Math.round(Number(v.dow) || 4))) } : kind === 'monthly' ? { kind, dom: Math.min(31, Math.max(1, Math.round(Number(v.dom) || 1))) } : kind === 'days' ? { kind, days: Math.min(365, Math.max(0, Math.round(Number(v.days) || 0))) } : { kind };
        await DB.prepare('UPDATE companies SET pay_terms = ?2 WHERE id = ?1').bind(id(b), out ? JSON.stringify(out) : '').run();
      }
      if ('hq' in d && boss(u)) await DB.batch([DB.prepare('UPDATE companies SET hq = 0 WHERE ?1').bind(d.hq ? 1 : 0), DB.prepare("UPDATE companies SET hq = ?2, mfee = CASE WHEN ?2 THEN '' ELSE mfee END WHERE id = ?1").bind(id(b), d.hq ? 1 : 0)]); // chỉ một công ty mẹ; công ty mẹ không trả phí
      if ('mfee' in d) { // phí quản lý công ty này (franchise) trả cho công ty mẹ mỗi tháng: cố định hoặc % doanh thu (gross / thuần sau VAT) của các quán mình; công ty mẹ không có
        if (!boss(u)) throw new Stop(403, 'Chỉ chủ quán cấu hình phí quản lý');
        const v = d.mfee && typeof d.mfee === 'object' ? d.mfee : null, me = await DB.prepare('SELECT hq FROM companies WHERE id = ?').bind(id(b)).first(); let out = null;
        if (v && !me?.hq) {
          const kind = ['pct', 'tier'].includes(v.kind) ? v.kind : 'fix', value = Number(v.value) || 0, base = v.base === 'gross' ? 'gross' : 'net';
          if (kind === 'tier') { // bậc thang: doanh thu tháng từ X trở lên thì cả tháng tính theo % của bậc đó
            const tiers = (Array.isArray(v.tiers) ? v.tiers : []).map((t) => ({ from: Math.round(Number(t.from) || 0), pct: Number(t.pct) || 0 })).filter((t) => t.pct > 0).sort((a, b) => a.from - b.from);
            if (tiers.some((t) => t.from < 0 || t.pct > 100 || t.from > 1e12)) throw bad('Bậc phí không hợp lệ'); if (tiers.length) out = { kind, base, tiers };
          } else { if (value < 0 || (kind === 'pct' && value > 100) || value > 1e10) throw bad('Mức phí không hợp lệ'); if (value) out = { kind, value, base }; }
        }
        if (out && v.from) { if (!/^\d{4}-(0[1-9]|1[0-2])$/.test(v.from)) throw bad('Tháng không hợp lệ'); out.from = v.from; }
        await DB.prepare('UPDATE companies SET mfee = ?2 WHERE id = ?1').bind(id(b), out ? JSON.stringify(out) : '').run();
      }
      if (d.apps && typeof d.apps === 'object') { // đăng nhập Grab / Shopee của công ty: chỉ chủ quán, mật khẩu lưu mã hoá
        if (!boss(u)) throw new Stop(403, 'Chỉ chủ quán nhập được đăng nhập app');
        const co = await DB.prepare('SELECT * FROM companies WHERE id = ?').bind(id(b)).first(); let v; try { v = await appsSave(env, co, d.apps); } catch (e) { throw bad(e.message); }
        await DB.prepare('UPDATE companies SET apps = ?2 WHERE id = ?1').bind(co.id, v).run();
      }
      return json({ ok: true });
    }
    case 'PUT /depot': { // cấu trúc kho: cửa hàng b thuộc kho tổng nào, cộng bao nhiêu % khi khác công ty
      const d = await body(), st = await DB.prepare('SELECT id, name, depot, markup FROM stores WHERE id = ?').bind(id(b)).first(); if (!st) throw bad('Không có cửa hàng này'); if (st.depot) throw bad('Kho tổng không thuộc kho tổng khác');
      const dp = opt(d.depot_of, 40); if (dp && !(await DB.prepare('SELECT 1 FROM stores WHERE id = ? AND depot = 1').bind(dp).first())) throw bad('Chọn kho tổng');
      const mk = d.markup === '' || d.markup == null ? null : Number(String(d.markup).replace(',', '.')); if (mk != null && !(mk >= 0 && mk <= 100)) throw bad('Phần trăm từ 0 đến 100');
      await DB.batch([DB.prepare('UPDATE stores SET depot_of = ?2, markup = ?3 WHERE id = ?1').bind(st.id, dp, mk), ...((st.markup ?? null) !== mk ? [DB.prepare('INSERT INTO audit (at, by, act, what) VALUES (?, ?, ?, ?)').bind(Date.now(), u.name, 'PUT depots', `${st.name}: % bán cho công ty khác ${st.markup ?? 'mức chung'} → ${mk ?? 'mức chung'}`)] : [])]); return json({ ok: true }); // phiếu đã gửi giữ % của nó, đổi chỉ áp cho phiếu sau
    }
    case 'DELETE /companies': {
      const r = await DB.prepare("DELETE FROM companies WHERE id = ?1 AND NOT EXISTS (SELECT 1 FROM stores WHERE company = ?1) AND NOT EXISTS (SELECT 1 FROM users WHERE instr(',' || company || ',', ',' || ?1 || ',') > 0)").bind(id(b)).run();
      if (!r.meta.changes) throw new Stop(409, 'Công ty còn cửa hàng hoặc nhân viên, chuyển đi trước');
      return json({ ok: true });
    }
    case 'PUT /cats': {
      const d = await body();
      const vat = ['', '0', '5', '8', '10', 'none'].includes(d.vat ?? '') ? d.vat ?? '' : (() => { throw bad('Chọn mức VAT'); })();
      const ptype = ['food', 'space', 'partner'].includes(d.ptype) ? d.ptype : d.service ? 'space' : 'food', partner = ptype === 'partner' ? id(d.partner || '') : '';
      if (ptype === 'partner' && !(await DB.prepare('SELECT 1 FROM partners WHERE id = ?').bind(partner).first())) throw bad('Chọn đối tác cho nhóm hàng ký gửi');
      const share = ptype === 'partner' ? Number(String(d.share ?? 0).replace(',', '.')) : 0; if (!(share >= 0 && share <= 100)) throw bad('Phần chia đối tác từ 0 đến 100%');
      await DB.prepare('INSERT INTO cats (id, name, tem, vat, service, brand, ptype, share, partner, pos) VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?9, (SELECT COUNT(*) FROM cats)) ON CONFLICT(id) DO UPDATE SET name = ?2, tem = ?3, vat = ?4, service = ?5, brand = ?6, ptype = ?7, share = ?8, partner = ?9').bind(id(b), str(d.name, 40, 'Tên nhóm'), d.tem === false ? 0 : 1, vat, ptype === 'space' ? 1 : 0, await brandOf(DB, d.brand), ptype, share, partner).run();
      return json({ ok: true });
    }
    case 'GET /partners': { // sales: hàng ký gửi bán được trong tháng, gộp theo đối tác và theo món; store= lọc một quán
      if (b !== 'sales') throw bad('Không có'); need(u, 'report', 'menu'); const m = /^\d{4}-\d{2}$/.test(url.searchParams.get('month') || '') ? url.searchParams.get('month') : dayOf(Date.now()).slice(0, 7), st = url.searchParams.get('store') || '', mine = only(u);
      const { results } = await DB.prepare("SELECT c.partner, p.name pname, c.share cshare, p.share pshare, l.value ->> 'name' name, l.value ->> 'size' size, SUM(l.value ->> 'qty') qty, SUM(l.value ->> 'sum') total FROM orders o, json_each(o.lines) l JOIN items i ON i.id = l.value ->> 'item' JOIN cats c ON c.id = i.cat JOIN partners p ON p.id = c.partner WHERE o.day BETWEEN ?1 AND ?2 AND o.refund_at IS NULL AND c.ptype = 'partner' AND (?3 = '' OR o.store = ?3) AND (?4 = '[]' OR o.store IN (SELECT value FROM json_each(?4))) GROUP BY c.partner, i.id, l.value ->> 'size' ORDER BY p.name, total DESC").bind(m + '-01', m + '-31', st, JSON.stringify(mine || [])).all();
      const lines = results.map((r) => { let sz = ''; try { sz = r.size ? JSON.parse(r.size)?.name || '' : ''; } catch { sz = String(r.size || ''); } const pct = r.cshare || r.pshare || 0; return { partner: r.partner, name: r.name + (sz ? ` (${sz})` : ''), qty: Number(r.qty) || 0, total: Number(r.total) || 0, share: Math.round((Number(r.total) || 0) * pct / 100) }; });
      const rows = []; for (const r of results) if (!rows.some((y) => y.id === r.partner)) rows.push({ id: r.partner, name: r.pname, qty: 0, total: 0, share: 0 });
      for (const l of lines) { const x = rows.find((y) => y.id === l.partner); x.qty += l.qty; x.total += l.total; x.share += l.share; }
      return json({ month: m, rows, lines });
    }
    case 'PUT /partners': { // đối tác ký gửi: ai cũng có quyền menu thì sửa được; % chia mặc định cho nhóm mới của đối tác
      need(u, 'menu'); const d = await body(), share = Number(String(d.share ?? 0).replace(',', '.')); if (!(share >= 0 && share <= 100)) throw bad('Phần chia đối tác từ 0 đến 100%');
      const tax = opt(d.tax, 20).replace(/\s/g, ''); if (tax && !/^\d{10}(-\d{3})?$/.test(tax)) throw bad('Mã số thuế gồm 10 số, chi nhánh thêm -3 số');
      const bin = opt(d.bank_bin, 6), acc = opt(d.bank_acc, 30).replace(/\s/g, ''); if ((bin || acc) && (!/^\d{6}$/.test(bin) || !/^[A-Za-z0-9]{4,19}$/.test(acc))) throw bad('Chọn ngân hàng và nhập đúng số tài khoản');
      const stores = list(d.stores || [], 50, id); if (!stores.length) throw bad('Chọn ít nhất một cửa hàng đối tác bán'); if ((await DB.prepare('SELECT COUNT(*) n FROM stores WHERE id IN (SELECT value FROM json_each(?)) AND partner = 1').bind(JSON.stringify(stores)).first()).n !== stores.length) throw bad('Cửa hàng chưa bật Hàng ký gửi (Thiết lập › Cửa hàng › Bán thêm)');
      const key = [...crypto.getRandomValues(new Uint8Array(12))].map((x) => 'abcdefghjkmnpqrstuvwxyz23456789'[x % 31]).join(''); // link báo cáo cho đối tác, giữ nguyên khi sửa
      await DB.prepare('INSERT INTO partners (id, name, contact, phone, email, legal, tax, address, bank_bin, bank_acc, bank_name, share, note, active, created, stores, key, cat) VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?9, ?10, ?11, ?12, ?13, ?14, ?15, ?16, ?17, ?18) ON CONFLICT(id) DO UPDATE SET name = ?2, contact = ?3, phone = ?4, email = ?5, legal = ?6, tax = ?7, address = ?8, bank_bin = ?9, bank_acc = ?10, bank_name = ?11, share = ?12, note = ?13, active = ?14, stores = ?16, cat = ?18').bind(id(b), str(d.name, 60, 'Tên đối tác'), opt(d.contact, 60), opt(d.phone, 20), opt(d.email, 80), opt(d.legal, 120), tax, opt(d.address, 200), bin, acc, opt(d.bank_name, 60), share, opt(d.note, 300), d.active === false ? 0 : 1, Date.now(), JSON.stringify(stores), key, opt(d.cat, 40)).run();
      return json({ ok: true });
    }
    case 'DELETE /partners': {
      need(u, 'menu'); const r = await DB.prepare('DELETE FROM partners WHERE id = ?1 AND NOT EXISTS (SELECT 1 FROM cats WHERE partner = ?1 AND gone = 0)').bind(id(b)).run();
      if (!r.meta.changes) throw bad('Đối tác còn nhóm hàng, xoá nhóm trước hoặc tắt đối tác'); return json({ ok: true });
    }
    case 'DELETE /cats': {
      const r = await DB.prepare('UPDATE cats SET gone = 1 WHERE id = ?1 AND NOT EXISTS (SELECT 1 FROM items WHERE cat = ?1 AND gone = 0)').bind(id(b)).run();
      if (!r.meta.changes) throw new Stop(409, 'Nhóm còn món, xoá hoặc chuyển món trước');
      return json({ ok: true });
    }
    case 'POST /itemsort': { // Thứ tự dịch vụ: trang đặt món và Cashier liệt kê theo thứ tự này. Dịch vụ xếp sau món ăn uống nên bắt đầu từ 100000
      need(u, 'menu'); const d = await body(), ids = list(d.ids || [], 500, id);
      await DB.batch(ids.map((x, i) => DB.prepare('UPDATE items SET pos = ? WHERE id = ?').bind(100000 + i, x)));
      return json({ ok: true });
    }
    case 'PUT /items': {
      const d = await body(), priced = (x) => ({ id: id(x.id), name: str(x.name, 40, 'Tên size'), price: vnd(x.price) });
      const sizes = list(d.sizes || [], 10, priced);
      const sold = Object.fromEntries(list(Object.entries(d.sold || {}), 100, ([s, c]) => [id(s), list(c, 50, (x) => (x === '*' ? x : chId(x)))]).filter(([, c]) => c.length)), at = Object.keys(sold);
      if (Object.keys(d.sold || {}).length && !at.length) throw bad('Chọn nơi bán món này');
      if (at.length) {
        const { results } = await DB.prepare('SELECT id FROM stores WHERE id IN (SELECT value FROM json_each(?))').bind(JSON.stringify(at)).all();
        if (results.length !== at.length) throw bad('Quán không tồn tại');
      }
      // photo: bỏ trống là giữ ảnh cũ, '' là xoá ảnh, còn lại là ảnh mới
      const photo = picOf(d.photo);
      // Combo: món con không được là combo khác, không trùng chính nó
      const combo = list(d.combo || [], 12, (x) => ({ item: id(x.item), size: x.size ? id(x.size) : '', qty: Number.isInteger(x.qty) && x.qty > 0 && x.qty < 20 ? x.qty : (() => { throw bad('Số lượng món trong combo không hợp lệ'); })() }));
      if (combo.some((x) => x.item === b)) throw bad('Combo không chứa chính nó');
      if (combo.length) { const { results } = await DB.prepare("SELECT id, combo FROM items WHERE id IN (SELECT value FROM json_each(?)) AND gone = 0").bind(JSON.stringify(combo.map((x) => x.item))).all(); if (results.length !== new Set(combo.map((x) => x.item)).size) throw bad('Có món trong combo không còn'); if (results.some((r) => r.combo !== '[]')) throw bad('Combo không chứa combo khác'); }
      const rd = ['try', 'ok', 'no', ''].includes(d.rd) ? d.rd : null, rdNote = d.rd_note === undefined ? null : opt(d.rd_note, 600) || ''; // R&D: bỏ trống là giữ nguyên
      const item = DB.prepare('INSERT INTO items (id, cat, name, price, sizes, tops, sale, sold, unit, combo, descr, pos, people, stock, area, rd, rd_note, cost) VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?9, ?10, COALESCE(?11, \'\'), (SELECT COUNT(*) FROM items), ?12, ?13, ?14, COALESCE(?15, \'\'), COALESCE(?16, \'\'), ?17) ON CONFLICT(id) DO UPDATE SET cat = ?2, name = ?3, price = ?4, sizes = ?5, tops = ?6, sale = ?7, sold = ?8, unit = ?9, combo = ?10, descr = COALESCE(?11, descr), people = ?12, stock = ?13, area = ?14, rd = COALESCE(?15, rd), rd_note = COALESCE(?16, rd_note), cost = CASE WHEN ?18 THEN ?17 ELSE cost END') // descr, rd, rd_note: bỏ trống là giữ cũ. cost: giá vốn nhập tay cho món mua sẵn (null: tính theo công thức)
        .bind(id(b), id(d.cat), str(d.name, 80, 'Tên món'), sizes[0]?.price ?? vnd(d.price), JSON.stringify(sizes), JSON.stringify((await DB.prepare("SELECT 1 FROM cats WHERE id = ? AND ptype = 'partner'").bind(id(d.cat)).first()) ? [] : list(d.tops || [], 100, id)), /* hàng ký gửi không có topping */ d.sale === false ? 0 : 1, JSON.stringify(sold), d.unit === 'hour' ? 'hour' : d.unit === 'month' ? 'month' : '', JSON.stringify(combo), d.descr === undefined ? null : opt(d.descr, 600) || '', (() => { const n = Number(d.people || 0); return Number.isInteger(n) && n >= 0 && n <= 1000 ? n : 0; })(), (() => { const n = Number(d.stock || 0); return Number.isInteger(n) && n >= 0 && n <= 1000 ? n : 0; })(), (() => { const n = Number(String(d.area || 0).replace(',', '.')); return n >= 0 && n <= 100000 ? Math.round(n * 10) / 10 : 0; })(), rd, rdNote, d.cost === null || d.cost === undefined || d.cost === '' ? null : vnd(d.cost, 'Giá vốn'), d.cost === undefined ? 0 : 1); // không gửi giá vốn (không có quyền xem, hoặc chỉ đổi ảnh) thì giữ cũ
      // Cách gọi khi đọc món: bỏ trống là giữ cũ. Một cách gọi chỉ thuộc một món
      const says = d.says === undefined ? null : [...new Set(list(d.says, 300, (x) => str(String(x).toLowerCase().normalize('NFC').replace(/\s+/g, ' ').trim(), 60, 'Cách gọi')))];
      if (says?.length) { const t = (await DB.prepare("SELECT i.name, v.value FROM items i, json_each(i.says) v WHERE i.gone = 0 AND i.id <> ?1 AND v.value IN (SELECT value FROM json_each(?2)) UNION ALL SELECT a.value ->> 'name', v.value FROM tops t, json_each(t.list) a, json_each(a.value, '$.says') v WHERE t.gone = 0 AND v.value IN (SELECT value FROM json_each(?2)) LIMIT 1").bind(b, JSON.stringify(says)).first()); if (t) throw bad(`"${t.value}" đã là cách gọi của ${t.name}`); }
      await DB.batch([item, ...(says ? [DB.prepare('UPDATE items SET says = ? WHERE id = ?').bind(JSON.stringify(says), b)] : []), ...(photo === null ? [] : [photo ? DB.prepare('INSERT INTO photos (item, data) VALUES (?1, ?2) ON CONFLICT(item) DO UPDATE SET data = ?2').bind(b, photo) : DB.prepare('DELETE FROM photos WHERE item = ?').bind(b), DB.prepare('UPDATE items SET pic = ? WHERE id = ?').bind(photo ? Date.now() : 0, b)])]);
      return json({ ok: true });
    }
    case 'DELETE /items': await DB.prepare('UPDATE items SET gone = 1 WHERE id = ?').bind(id(b)).run(); return json({ ok: true });
    case 'PUT /swaps': { // dạy voice các cách nói đổi sữa, đổi hạt. Lưu cả danh sách của một loại
      const d = await body(); if (!['oat', 'ro', 'milk', 'ara'].includes(b)) throw bad('Không có loại này'); const set = [...new Set(list(d.set, 300, (x) => str(String(x).toLowerCase().normalize('NFC').replace(/\s+/g, ' ').trim(), 60, 'Cách gọi')))];
      const row = await DB.prepare("SELECT v FROM settings WHERE k = 'voice_swaps'").first(), now = JSON.parse(row?.v || '{}'); now[b] = set;
      await DB.batch([put(env, 'voice_swaps', JSON.stringify(now)), ...(d.t ? [DB.prepare('DELETE FROM voice_miss WHERE t = ?').bind(str(d.t, 80, 'Câu'))] : [])]); return json({ ok: true });
    }
    case 'GET /says': return json({ miss: (await DB.prepare('SELECT t, n, at, src, got FROM voice_miss ORDER BY n DESC, at DESC LIMIT 200').all()).results });
    case 'PUT /says': { // dạy voice. set: thay cả danh sách cách gọi của một topping; say: thêm một cách gọi cho món hay topping; chỉ có t: bỏ câu chưa hiểu đó đi
      const d = await body(), one = (x) => str(String(x).toLowerCase().normalize('NFC').replace(/\s+/g, ' ').trim(), 60, 'Cách gọi'), set = Array.isArray(d.set) ? [...new Set(list(d.set, 300, one))] : null, add = set || (d.say ? [one(d.say)] : []), w = d.t ? [DB.prepare('DELETE FROM voice_miss WHERE t = ?').bind(str(d.t, 80, 'Câu'))] : [];
      if (set || add.length) {
        const js = JSON.stringify(add), o = await DB.prepare("SELECT i.id, i.name, v.value FROM items i, json_each(i.says) v WHERE i.gone = 0 AND v.value IN (SELECT value FROM json_each(?1)) AND i.id <> ?2 UNION ALL SELECT a.value ->> 'id', a.value ->> 'name', v.value FROM tops t, json_each(t.list) a, json_each(a.value, '$.says') v WHERE t.gone = 0 AND v.value IN (SELECT value FROM json_each(?1)) AND a.value ->> 'id' <> ?2 LIMIT 1").bind(js, id(b)).first(); if (o) throw bad(`"${o.value}" đã là cách gọi của ${o.name}`);
        if (d.top) { const g = await DB.prepare('SELECT list FROM tops WHERE id = ? AND gone = 0').bind(id(d.top)).first(), l = JSON.parse(g?.list || '[]'), a = l.find((x) => x.id === b); if (!a) throw bad('Topping không còn'); a.says = set || [...new Set([...(a.says || []), ...add])]; w.push(DB.prepare('UPDATE tops SET list = ? WHERE id = ?').bind(JSON.stringify(l), d.top)); }
        else if (set) w.push(DB.prepare('UPDATE items SET says = ? WHERE id = ? AND gone = 0').bind(js, id(b)));
        else w.push(DB.prepare("UPDATE items SET says = json_insert(says, '$[#]', ?1) WHERE id = ?2 AND gone = 0 AND NOT EXISTS (SELECT 1 FROM json_each(items.says) WHERE value = ?1)").bind(add[0], id(b)));
      }
      if (w.length) await DB.batch(w); return json({ ok: true });
    }
    case 'PUT /tops': {
      const d = await body(), had = new Map(JSON.parse((await DB.prepare('SELECT list FROM tops WHERE id = ?').bind(id(b)).first())?.list || '[]').map((x) => [x.id, x.says])), l = list(d.list, 50, (x) => ({ id: id(x.id), name: str(x.name, 60, 'Tên topping'), price: vnd(x.price), ...(had.get(x.id)?.length ? { says: had.get(x.id) } : {}) })); // cách gọi đã dạy thì giữ
      if (!l.length) throw bad('Thêm ít nhất một topping');
      const w = [DB.prepare('INSERT INTO tops (id, name, one, list) VALUES (?1, ?2, ?3, ?4) ON CONFLICT(id) DO UPDATE SET name = ?2, one = ?3, list = ?4').bind(id(b), str(d.name, 40, 'Tên nhóm'), d.one ? 1 : 0, JSON.stringify(l))];
      if (d.all === true) w.push(DB.prepare("UPDATE items SET tops = json_insert(tops, '$[#]', ?1) WHERE gone = 0 AND NOT EXISTS (SELECT 1 FROM json_each(items.tops) WHERE value = ?1)").bind(b));
      if (Array.isArray(d.items)) { // món dùng nhóm topping này: món trong danh sách có cả nhóm, món ngoài danh sách bỏ nhóm và từng topping của nhóm
        const on = JSON.stringify(list(d.items, 2000, id)), mine = JSON.stringify([b, ...l.map((x) => x.id)]);
        w.push(DB.prepare("UPDATE items SET tops = (SELECT json_group_array(value) FROM (SELECT value FROM json_each(items.tops) WHERE value NOT IN (SELECT value FROM json_each(?2)) UNION ALL SELECT ?3 WHERE items.id IN (SELECT value FROM json_each(?1)))) WHERE gone = 0").bind(on, mine, b));
      }
      await DB.batch(w);
      return json({ ok: true });
    }
    case 'DELETE /tops': await DB.prepare('UPDATE tops SET gone = 1 WHERE id = ?').bind(id(b)).run(); return json({ ok: true });
    case 'PUT /promos': {
      const d = await body(), pid = id(b), date = (v) => (v ? (DAY.test(v) ? v : (() => { throw bad('Ngày không hợp lệ'); })()) : ''), time = (v) => (v ? (/^([01]\d|2[0-3]):[0-5]\d$/.test(v) ? v : (() => { throw bad('Giờ không hợp lệ'); })()) : '');
      const p = { id: pid, name: str(d.name, 60, 'Tên chương trình'), pt: ['space', 'partner'].includes(d.pt) ? d.pt : 'food', partner: d.pt === 'partner' && d.partner ? id(d.partner) : '', on: d.on !== false, sources: list(d.sources, 50, chId), kind: ['amount', 'price', 'item', 'itempct', 'bxgy', 'combo'].includes(d.kind) ? d.kind : 'percent', hand: d.hand === true, value: vnd(d.value, 'Mức giảm'), items: list(d.items || [], 500, id), cap: vnd(d.cap || 0, 'Giảm tối đa'), min: vnd(d.min || 0, 'Đơn tối thiểu'), cats: list(d.cats || [], 50, id), stores: list(d.stores || [], 100, id), from: date(d.from), to: date(d.to), t1: time(d.t1), t2: time(d.t2), days: [...new Set((Array.isArray(d.days) ? d.days : []).map(Number))].filter((n) => Number.isInteger(n) && n >= 0 && n <= 6), ...(d.kind === 'bxgy' ? { buy: Number(d.buy), get: Number(d.get) } : {}), fee: (() => { const n = Number(String(d.fee ?? 0).replace(',', '.')); if (!(n >= 0 && n <= 100)) throw bad('Hoa hồng thêm không hợp lệ'); return Math.round(n * 100) / 100; })() };
      if (!p.sources.length) throw bad('Chọn ít nhất một nguồn đơn');
      if (!p.value || (['percent', 'itempct', 'bxgy'].includes(p.kind) && p.value > 100)) throw bad('Mức giảm không hợp lệ');
      if (p.kind === 'bxgy' && ![p.buy, p.get].every((n) => Number.isInteger(n) && n >= 1 && n <= 20)) throw bad('Số phần mua, tặng từ 1 đến 20');
      if (p.kind === 'combo' && (p.cats.length + p.items.length < 2 || p.cats.length + p.items.length > 6)) throw bad('Combo cần từ 2 đến 6 món hoặc nhóm món');
      if (['price', 'item', 'itempct', 'bxgy'].includes(p.kind) && !p.cats.length && !p.items.length) throw bad('Chọn ít nhất một món');
      if (p.from && p.to && p.from > p.to) throw bad('Ngày kết thúc phải sau ngày bắt đầu');
      if (!p.t1 !== !p.t2 || (p.t1 && p.t1 === p.t2)) throw bad('Nhập đủ giờ bắt đầu và giờ kết thúc');
      await DB.prepare('INSERT INTO promos (id, name, data) VALUES (?1, ?2, ?3) ON CONFLICT(id) DO UPDATE SET name = ?2, data = ?3').bind(pid, p.name, JSON.stringify(p)).run();
      return json({ ok: true });
    }
    case 'DELETE /promos': await DB.prepare('UPDATE promos SET gone = 1 WHERE id = ?').bind(id(b)).run(); return json({ ok: true });
    case 'POST /import': { // cả menu trong hai câu lệnh; món trùng tên trong cùng nhóm được bỏ qua
      const rows = list((await body()).rows, 500, (r) => ({ cat: str(r.cat, 40, 'Tên nhóm'), name: str(r.name, 80, 'Tên món'), sizes: list(r.sizes || [], 10, (x) => ({ id: crypto.randomUUID(), name: str(x.name, 40, 'Tên size'), price: vnd(x.price) })), price: vnd(r.price) }));
      const low = (s) => s.toLocaleLowerCase('vi');
      const [c0, i0] = await DB.batch([DB.prepare('SELECT id, name FROM cats WHERE gone = 0'), DB.prepare('SELECT cat, name FROM items WHERE gone = 0')]);
      const cats = new Map(c0.results.map((x) => [low(x.name), x.id])), have = new Set(i0.results.map((x) => x.cat + '|' + low(x.name))), nc = [], ni = [];
      for (const r of rows) {
        if (!cats.has(low(r.cat))) { const n = crypto.randomUUID(); cats.set(low(r.cat), n); nc.push({ id: n, name: r.cat }); }
        const cat = cats.get(low(r.cat)), k = cat + '|' + low(r.name);
        if (have.has(k)) continue;
        have.add(k); ni.push({ id: crypto.randomUUID(), cat, name: r.name, price: r.sizes[0]?.price ?? r.price, sizes: JSON.stringify(r.sizes) });
      }
      await DB.batch([
        DB.prepare("INSERT INTO cats (id, name, pos) SELECT value ->> 'id', value ->> 'name', (SELECT COUNT(*) FROM cats) + key FROM json_each(?)").bind(JSON.stringify(nc)),
        DB.prepare("INSERT INTO items (id, cat, name, price, sizes, pos) SELECT value ->> 'id', value ->> 'cat', value ->> 'name', value ->> 'price', value ->> 'sizes', (SELECT COUNT(*) FROM items) + key FROM json_each(?)").bind(JSON.stringify(ni)),
      ]);
      return json({ added: ni.length });
    }
  }
  throw new Stop(404, 'Không tìm thấy');
}

// Gom hoá đơn cuối ngày: đồng hồ của Cloudflare gọi mỗi 5 phút (main.js scheduled), kể cả khi không máy nào ở quán đang mở
export const einvJob = (env) => einvTick(env, { settings, config, planOf, dayOf }, 80);
export default {
  async fetch(req, env, ctx) {
    const url = new URL(req.url);
    if (!url.pathname.startsWith('/api/')) {
      const to = { '/order.html': 'order', '/admin.html': 'admin', '/report.html': 'admin/report' }[url.pathname]; // link và icon cũ. Không dùng 302 vì service worker cũ trên tablet không nhận trang chuyển hướng
      return to ? new Response(`<!doctype html><title>GAMPOS</title><script>location.replace('/#${to}')</script>`, { headers: { 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'no-store' } }) : new Response('Không tìm thấy', { status: 404 });
    }
    if ((env.GAM_SECRET || '').length < 32) return json({ error: 'Chưa đặt GAM_SECRET' }, 500);
    const log = {};
    // Đọc đơn MePOS khi có người dùng (mepos.js quyết định có tới lượt chưa), mỗi máy chỉ hỏi 15 giây một lần
    if (Date.now() - TICKED > 15000) { TICKED = Date.now(); try { await meposTick(env, ctx, { dayOf, reverseOrder, vatSplit, planOf, config, feeCalc }); } catch (e) { console.error('mepos', e?.message); } }
    try {
      const r = await route(req, env, url, log);
      if (EINV_DUE || Date.now() - ETICK > 120000) { ETICK = Date.now(); const job = einvTick(env, { settings, config, planOf, dayOf }).catch((e) => console.error('einv', e?.message)); if (ctx?.waitUntil) ctx.waitUntil(job); else await job; } // gửi hoá đơn điện tử đang chờ; 2 phút một lần quét lại hoá đơn lỗi
      if (log.by && r.status < 400) try { await env.DB.prepare('INSERT INTO audit (at, by, act, what) VALUES (?, ?, ?, ?)').bind(Date.now(), log.by, log.act, String(log.old && log.what && log.old !== log.what && /items|stores|cats|ings/.test(log.act) ? `${log.old} → ${log.what}` : log.old || log.what || '').slice(0, 200)).run(); } catch (e) { console.error(e); } // nhật ký lỗi không làm hỏng việc chính
      return r;
    } catch (e) {
      if (e instanceof Stop) return json({ error: e.message, ...e.extra }, e.status);
      console.error(e.stack || e);
      return json({ error: 'Máy chủ gặp lỗi, thử lại sau' }, 500);
    }
  },
};
