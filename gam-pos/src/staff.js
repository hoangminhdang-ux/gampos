// Nhân viên: vai trò, ca làm, lịch, chấm công, lương
import { workAll, salaryOf, official, SLACK, DAY_MIN } from './pay.js';
const OT_BACK = 31; // đăng ký tăng ca lùi tối đa 31 ngày

import { KHO_PERMS } from './kho.js';
import { okPush, pushKey, tellStaff } from './push.js';
export const MENUS = ['dash', 'sales', 'mkt', 'crm', 'menu', 'ptn', 'stock', 'buy', 'hr', 'asset', 'spend', 'fin', 'set']; // các mục Admin, trùng mã MENU ở admin.js
export const PERMS = ['sell', 'orders', 'report', 'refund', 'menu', 'promo', 'clients', 'staff', 'pay', 'settings', 'stock', 'money', ...KHO_PERMS];
const ratesOf = (x) => ({ trial: x.pay_trial || 0, official: x.pay_official || 0 }); // lương cơ bản của vai trò
// Thu ngân là tài khoản chung của máy ở từng cửa hàng, không phải người: không chấm công, không xếp ca, không tính lương
export const TILL = 'cashier';
export const addTills = (DB) => DB.prepare(`INSERT INTO users (id, name, role, pin, store, company) SELECT 'thu-ngan-' || s.id, 'Cashier ' || s.name, '${TILL}', 'chua-dat-pin', s.id, s.company FROM stores s WHERE NOT EXISTS (SELECT 1 FROM users u WHERE u.role = '${TILL}' AND u.store = s.id)`);
const MARKS = ['OFF', 'P', 'NL', 'K', 'T2', 'C2'];
const TIME = /^([01]\d|2[0-3]):[0-5]\d$/, MONTH = /^\d{4}-(0[1-9]|1[0-2])$/;
const at = (day, t) => Date.parse(`${day}T${t}:00+07:00`);

// Các ca đã xếp trong ngày của một người. Ca có tên thì lấy giờ theo ca, 'giờ khác' thì lấy giờ ghi riêng.
const PLAN = "SELECT r.uid, r.day, r.n, r.store, r.shift, r.ot, COALESCE(s.name, '') name, COALESCE(s.t1, r.t1) t1, COALESCE(s.t2, r.t2) t2 FROM roster r LEFT JOIN shifts s ON s.id = r.shift";
const planOf = async (env, uid, day) => (await env.DB.prepare(PLAN + ' WHERE r.day = ? AND r.uid = ? ORDER BY t1').bind(day, uid).all()).results.map((s) => ({ ...s, name: s.name || 'Giờ khác' }));
// Thứ hai và chủ nhật của tuần chứa ngày d
const plusDay = (d, n) => new Date(Date.parse(d + 'T00:00:00Z') + n * 864e5).toISOString().slice(0, 10);
const weekOf = (d) => { const a = plusDay(d, -((new Date(d + 'T00:00:00Z').getUTCDay() + 6) % 7)); return [a, plusDay(a, 6)]; };
// Ai đang giữ chỗ ở từng ca: người đã được xếp (ok = 1), và người đăng ký mà ngày đó chưa xếp gì
const TAKEN = "SELECT uid, day, shift, 1 ok, 0 at FROM roster WHERE shift <> '' UNION ALL SELECT w.uid, w.day, w.shift, 0, w.at FROM wishes w WHERE w.shift NOT IN ('OFF', 'WO') AND NOT EXISTS (SELECT 1 FROM roster r WHERE r.uid = w.uid AND r.day = w.day) AND NOT EXISTS (SELECT 1 FROM marks m WHERE m.uid = w.uid AND m.day = w.day)";
// Lịch hôm nay của mọi người, theo uid, cho danh sách Check in
export const planToday = async (env, day) => Object.groupBy((await env.DB.prepare(PLAN.replace('SELECT ', 'SELECT r.uid who, ') + ' WHERE r.day = ? ORDER BY t1').bind(day).all()).results.map((s) => ({ who: s.who, name: s.name || 'Giờ khác', t1: s.t1, t2: s.t2, store: s.store })), (s) => s.who);
// Ca được xếp của một người trong ngày, gộp các ca nối liền nhau, bỏ ca đã qua
async function shiftOf(env, uid, day, when) {
  const results = await planOf(env, uid, day);
  let w = null;
  for (const s of results) {
    const a = at(day, s.t1), b = s.t2 > s.t1 ? at(day, s.t2) : at(day, s.t2) + 864e5;
    if (!w) { if (b > when) w = { ...s, end: b }; } else if (a - w.end <= 30 * 60000) w = { name: w.name + ' + ' + s.name, t1: w.t1, t2: b > w.end ? s.t2 : w.t2, store: w.store, end: Math.max(b, w.end), ot: w.ot && s.ot ? 1 : 0 };
  }
  return w;
}

// Check in trên máy thu ngân: thu ngân đang đăng nhập, nhân viên chọn tên và nhập PIN của mình. Gọi lần đầu không có act để xem đang ở ca nào.
// Ảnh selfie giữ 15 ngày. Mỗi lần có người chấm công hoặc mở trang Chấm công thì xoá ảnh quá hạn.
const KEEP = 15 * 864e5, oldShots = (DB) => DB.prepare('DELETE FROM shots WHERE at < ?').bind(Date.now() - KEEP);
const isShot = (v, max) => typeof v === 'string' && v.length <= max && /^data:image\/jpeg;base64,[A-Za-z0-9+/]+=*$/.test(v);
// Chỉ lưu ảnh khi dòng công đó vừa được ghi thật
// Ảnh đại diện: '' là xoá, còn lại là JPEG vuông đã nén ở máy. Trả về mã mới (users.av)
async function setAvatar(DB, h, old, photo) {
  if (photo && !isShot(photo, 1.6e5)) throw h.bad('Ảnh không hợp lệ, chọn ảnh khác giúp nhé');
  const av = photo ? [...crypto.getRandomValues(new Uint8Array(12))].map((x) => x.toString(16).padStart(2, '0')).join('') : '';
  await DB.batch([DB.prepare('UPDATE users SET av = ?2 WHERE id = ?1').bind(old.id, av), ...(av ? [DB.prepare('INSERT INTO photos (item, data) VALUES (?1, ?2)').bind('av:' + av, photo.slice(photo.indexOf(',') + 1))] : []), ...(old.av ? [DB.prepare('DELETE FROM photos WHERE item = ?').bind('av:' + old.av)] : [])]);
  return av;
}
const saveShot = (DB, cid, kind, d, now) => (d.img ? [DB.prepare(`INSERT OR REPLACE INTO shots (clock, kind, at, img, small) SELECT ?1, ?2, ?3, ?4, ?5 WHERE EXISTS (SELECT 1 FROM clock WHERE id = ?1 AND ${kind === 'in' ? 't_in' : 't_out'} = ?3)`).bind(cid, kind, now, d.img, d.small)] : []);

// Danh sách lý do đặt sẵn ở Admin › Thiết lập
const whysOf = async (DB, k, or) => ((await DB.prepare('SELECT v FROM settings WHERE k = ?').bind(k).first())?.v || or).split(',').map((w) => w.trim()).filter(Boolean);
export async function punch(env, d, h) {
  const u = await env.DB.prepare('SELECT * FROM users WHERE id = ? AND active = 1').bind(String(d.id)).first();
  if (!u) throw h.bad('Tài khoản không tồn tại');
  if (u.role === TILL) throw h.bad('Tài khoản thu ngân không check in');
  await h.checkPin(env, u, d.pin, true);
  if (d.img && !(isShot(d.img, 2e5) && isShot(d.small, 2e4))) throw h.bad('Ảnh không hợp lệ, chụp lại giúp nhé');
  const now = Date.now(), day = h.dayOf(now);
  const open = await env.DB.prepare('SELECT * FROM clock WHERE uid = ? AND t_out IS NULL AND t_in > ? ORDER BY t_in DESC LIMIT 1').bind(u.id, now - 16 * 36e5).first();
  if (d.act === 'in') {
    const s = await shiftOf(env, u.id, day, now), here = await env.DB.prepare('SELECT id FROM stores WHERE id = ?').bind(String(d.store || '')).first(), fest = await env.DB.prepare('SELECT 1 FROM holidays WHERE day = ?').bind(day).first();
    const cid = crypto.randomUUID(), [r] = await env.DB.batch([env.DB.prepare('INSERT INTO clock (id, uid, day, t_in, shift, t1, t2, store, rate, photo_in, plan_ot) SELECT ?1, ?2, ?3, ?4, ?5, ?6, ?7, ?9, ?10, ?11, ?12 WHERE NOT EXISTS (SELECT 1 FROM clock WHERE uid = ?2 AND t_out IS NULL AND t_in > ?8)').bind(cid, u.id, day, now, s?.name || null, s?.t1 || null, s?.t2 || null, now - 16 * 36e5, here?.id || s?.store || u.store, fest ? 300 : 100, d.img ? 1 : 0, s?.ot ? 1 : 0), ...saveShot(env.DB, cid, 'in', d, now), oldShots(env.DB)]);
    if (!r.meta.changes) throw new h.Stop(409, 'Bạn đang trong ca rồi');
    return { in: now, shift: s };
  }
  // Công tính tới lúc này, kể cả các lần vào ca trước trong ngày
  const hourly = u.pay_type === 'hour', work = async () => workAll((await env.DB.prepare('SELECT * FROM clock WHERE uid = ? AND day = ?').bind(u.id, open.day).all()).results.map((c) => (c.id === open.id ? { ...c, t_out: now } : c))).find((c) => c.id === open.id);
  // Đang ở lại làm thêm: khai trước số giờ và lý do, Quản lý thấy ngay. Lúc check out vẫn sửa lại được theo giờ làm thật
  if (d.act === 'ot') {
    if (!open) throw new h.Stop(409, 'Bạn chưa vào ca');
    if (!hourly) throw h.bad('Lương theo tháng không tính OT');
    if (!open.t2 || now < at(open.day, open.t2) + (open.t2 <= open.t1 ? 864e5 : 0)) throw new h.Stop(409, 'Hết ca mới đăng ký tăng ca được');
    if (!Number.isInteger(d.ot) || d.ot < 0 || d.ot > 960 || d.ot % 60) throw h.bad('Giờ OT không hợp lệ');
    if (d.ot && !(await whysOf(env.DB, 'ot_whys', h.OT_WHYS)).includes(d.why)) throw h.bad('Chọn lý do tăng ca');
    const r = await env.DB.prepare('UPDATE clock SET claim = ?, ot = ?, ot_why = ?, ot_by = NULL WHERE id = ? AND t_out IS NULL AND COALESCE(ot, 0) = 0').bind(d.ot, d.ot ? null : 0, d.ot ? d.why : null, open.id).run();
    if (!r.meta.changes) throw new h.Stop(409, 'Quản lý đã duyệt tăng ca này. Làm nhiều hơn thì nhập lại lúc check out');
    return { claim: d.ot };
  }
  if (d.act === 'out') {
    if (!open) throw new h.Stop(409, 'Bạn chưa vào ca');
    const claim = hourly ? d.ot ?? 0 : 0;
    if (!Number.isInteger(claim) || claim < 0 || claim > 960 || claim % 60) throw h.bad('Giờ OT không hợp lệ');
    // OT nhân viên tự nhập luôn chờ Quản lý duyệt. Đã duyệt trước lúc còn trong ca thì giữ, miễn là không quá số đã duyệt và giờ máy ghi
    // Ca tăng ca đã xếp: giờ làm trong ca tự là tăng ca (làm tròn xuống theo giờ), phần dư ngoài ca vẫn theo đăng ký như thường
    // Không đăng ký mà máy ghi làm dư từ 1 tiếng: đưa vào Chờ duyệt để Quản lý chọn tăng ca, lương thường hay không duyệt
    const w0 = await work(), planned = open.plan_ot ? Math.floor((w0.extra + SLACK) / 60) * 60 : 0, auto = !planned && !claim && hourly && w0.extra + SLACK >= 60 ? Math.floor((w0.extra + SLACK) / 60) * 60 : 0;
    if (planned) {
      // Trong giờ ca tăng ca: tự duyệt. Làm quá giờ ca từ 1 tiếng: cả lần này chờ Quản lý xem lại
      const len = open.t1 && open.t2 ? Math.floor(((at(open.day, open.t2) + (open.t2 <= open.t1 ? 864e5 : 0) - at(open.day, open.t1)) / 6e4 + SLACK) / 60) * 60 : planned, more = planned - Math.min(planned, len) >= 60;
      await env.DB.batch([env.DB.prepare("UPDATE clock SET t_out = ?, claim = ?, ot = ?, ot_why = ?, ot_by = ?, photo_out = ? WHERE id = ? AND t_out IS NULL").bind(now, planned, more ? null : planned, more ? 'Ca tăng ca đã xếp, làm quá giờ ca' : 'Ca tăng ca đã xếp', more ? null : 'Lịch tăng ca', d.img ? 1 : 0, open.id), ...saveShot(env.DB, open.id, 'out', d, now), oldShots(env.DB)]);
      return { in: open.t_in, out: now, reg: 0, claim: planned, wait: more };
    }
    if (auto) {
      await env.DB.batch([env.DB.prepare("UPDATE clock SET t_out = ?, claim = ?, ot = NULL, ot_why = 'Làm dư giờ so với lịch', ot_by = NULL, photo_out = ? WHERE id = ? AND t_out IS NULL").bind(now, auto, d.img ? 1 : 0, open.id), ...saveShot(env.DB, open.id, 'out', d, now), oldShots(env.DB)]);
      return { in: open.t_in, out: now, reg: w0.reg, claim: 0, wait: true };
    }
    const w = w0, kept = open.ot > 0 && claim > 0 && claim <= open.ot && claim <= w.extra + SLACK, ot = kept ? claim : claim ? null : 0, by = kept ? open.ot_by : null, why = claim && (await whysOf(env.DB, 'ot_whys', h.OT_WHYS)).includes(d.why) ? d.why : claim ? open.ot_why : null;
    await env.DB.batch([env.DB.prepare('UPDATE clock SET t_out = ?, claim = ?, ot = ?, ot_why = ?, ot_by = ?, photo_out = ? WHERE id = ? AND t_out IS NULL').bind(now, claim, ot, why, by, d.img ? 1 : 0, open.id), ...saveShot(env.DB, open.id, 'out', d, now), oldShots(env.DB)]);
    return { in: open.t_in, out: now, reg: w.reg, claim, wait: ot === null };
  }
  const extra = open && hourly ? (await work()).extra : 0;
  // plan: số giờ chẵn máy ghi làm thêm, điền sẵn cho nhân viên. Thiếu không quá 10 phút thì làm tròn lên
  // Đã khai hoặc đã được duyệt trước thì lấy số đó, nhưng không quá giờ máy ghi
  const told = open ? (open.ot == null ? open.claim : open.ot) || 0 : 0, real = Math.floor((extra + SLACK) / 60) * 60, plan = open?.claim ? Math.min(told, real) : real;
  return { open: open?.t_in || null, claim: open?.claim || 0, ot: open?.ot ?? null, why: open?.ot_why || '', ot_whys: open && hourly ? await whysOf(env.DB, 'ot_whys', h.OT_WHYS) : [], hourly, extra, plan, shift: open ? (open.shift ? { name: open.shift, t1: open.t1, t2: open.t2 } : null) : await shiftOf(env, u.id, day, now) };
}

export async function staffRoute(key, b, c, u, url, h) {
  const { env, body, json, bad, Stop, id, str, opt, vnd, list, can, boss, isSuper, need, pub, USERS, DAY } = h, DB = env.DB;
  const range = () => { const f = url.searchParams.get('from'), t = url.searchParams.get('to'); if (!DAY.test(f) || !DAY.test(t) || f > t) throw bad('Khoảng ngày không hợp lệ'); return [f, t]; };
  const time = (v) => { if (!TIME.test(v)) throw bad('Giờ không hợp lệ'); return v; };
  // Ghi nhận tiền thuê một tháng: POST /leases/collect/<id> {month, mode} → một bill kênh 'lease' (đủ VAT, hoá đơn điện tử, P&L)
  const leaseCollect = async () => {
      const d = await body(), l = await DB.prepare("SELECT l.*, i.name room FROM leases l JOIN items i ON i.id = l.item WHERE l.id = ? AND l.gone = 0").bind(id(c)).first(); if (!l) throw bad('Không thấy hợp đồng');
      const month = String(d.month || ''); if (!/^\d{4}-(0[1-9]|1[0-2])$/.test(month)) throw bad('Tháng không hợp lệ');
      const dup = await DB.prepare("SELECT 1 FROM orders WHERE ch = 'lease' AND tag = ? AND refund_at IS NULL").bind(`lease:${l.id}:${month}`).first(); if (dup) throw new Stop(409, 'Tháng này đã ghi nhận rồi');
      const mode = d.mode === 'cash' ? 'cash' : 'transfer', price = l.price;
      const o = await h.createOrder(env, u, { id: crypto.randomUUID(), store: l.store, ch: 'lease', mode, total: price, given: price, discount: 0, memo: `Thuê ${month.slice(5)}/${month.slice(0, 4)}`, tag: `lease:${l.id}:${month}`, buyer: l.buyer ? JSON.parse(l.buyer) : null, ...(l.phone ? { client: { phone: l.phone, name: l.tenant } } : {}),
        lines: [{ item: l.item, name: l.room, size: null, tops: [], note: `${l.tenant} · tiền thuê tháng ${month.slice(5)}/${month.slice(0, 4)}`, unit: price, qty: 1 }] });
      await DB.prepare('UPDATE leases SET last = MAX(last, ?2) WHERE id = ?1').bind(l.id, month).run();
      return json({ ok: true, id: o.id });
  };
  const roleId = (v) => { if (!/^[A-Za-z0-9-]{2,40}$/.test(v || '')) throw bad('Vai trò không hợp lệ'); return v; };
  // Người thuộc một cửa hàng chỉ quản lý được nhân viên của cửa hàng đó
  // mine: mã cửa hàng hoặc mã công ty mà người này quản lý, '' là tất cả
  // Một nhân viên có thể thuộc nhiều công ty: users.company là danh sách mã công ty cách nhau bằng dấu phẩy
  const cosOf = (x) => (x?.company ? String(x.company).split(',').filter(Boolean) : []), myCos = cosOf(u);
  const mine = boss(u) ? '' : u.store || u.company, inMine = (x) => !mine || (u.store ? x?.store === u.store : cosOf(x).some((c) => myCos.includes(c)));
  // Khách trả đủ 100% lúc đặt (cọc = tổng): ghi bill ngay hôm nay theo hình thức đã nhận, như bấm Thu đủ; đặt phòng vẫn nằm trên lịch
  const fullBill = async (oid, mode) => {
    const w = await DB.prepare('SELECT * FROM web_orders WHERE id = ?').bind(oid).first(); if (!w || (await DB.prepare('SELECT 1 FROM orders WHERE id = ? AND refund_at IS NULL').bind(oid).first())) return;
    const mk = (fix) => h.createOrder(env, u, { id: w.id, store: w.store, ch: w.ch, tag: w.name, ...(w.phone ? { client: { phone: w.phone, name: w.name } } : {}), discount: w.discount || 0, mode, given: w.total, total: w.total, memo: w.memo, fix, lines: JSON.parse(w.lines || '[]').map((l) => ({ item: l.item, name: l.name, size: l.size || null, tops: l.tops || [], note: l.note || '', qty: l.qty, unit: l.unit, ...(l.cut ? { cut: l.cut } : {}) })) });
    let o; try { o = await mk(false); } catch (e) { if (!(e instanceof Stop && e.status === 409 && e.extra?.price)) throw e; o = await mk(true); }
    await DB.prepare('UPDATE web_orders SET deposit = 0, dep_mode = \'\' WHERE id = ?').bind(oid).run(); // đã thành bill, không còn là cọc
    return o;
  };
  const own = async (uid) => { if (mine && !inMine(await DB.prepare('SELECT store, company FROM users WHERE id = ?').bind(uid).first())) throw new Stop(403, 'Bạn chỉ quản lý nhân viên của cửa hàng hoặc công ty mình'); };
  // Điểm tháng: 100 cộng các điểm chưa bị bỏ, kẹp trong 0..200
  const scoreOf = (rows) => Math.max(0, Math.min(200, 100 + rows.filter((r) => r.st !== 'void').reduce((n, r) => n + r.pts, 0)));
  // File đính kèm (ảnh hoặc PDF, tối đa 1,5 MB) gửi dạng base64, dùng cho thông báo và đơn từ
  const fileOf = (f) => { if (!f) return null; if (typeof f.data !== 'string' || !/^[A-Za-z0-9+/=]+$/.test(f.data)) throw bad('File không hợp lệ'); const size = Math.floor(f.data.length * 3 / 4); if (size > 1.5e6) throw bad('File tối đa 1,5 MB'); const type = String(f.type || ''); if (!/^(image\/(png|jpeg|webp|gif)|application\/pdf)$/.test(type)) throw bad('Chỉ gửi được ảnh hoặc file PDF'); return { name: str(f.name, 120, 'Tên file'), type, size, data: f.data }; };
  const store = async (v) => { if (v && !(await DB.prepare('SELECT 1 FROM stores WHERE id = ?').bind(id(v)).first())) throw bad('Quán không tồn tại'); return v || ''; };
  // Lương của một tháng. uid: chỉ một người (nhân viên tự xem), trống là mọi người mà u được quản lý
  // est: tạm tính cho P&L khi chưa chấm công trên GAMPOS — coi như đi làm đủ ca đã xếp (tối đa 8 tiếng/ngày, chưa tính OT), tới hôm nay; lương tháng chia theo số ngày đã qua
  const payroll = async (m, uid = '', est = false) => {
    if (!MONTH.test(m)) throw bad('Tháng không hợp lệ');
      const today = new Date(Date.now() + 7 * 36e5).toISOString().slice(0, 10), upto = m + '-31' < today ? m + '-31' : today, ro = est ? (await DB.prepare("SELECT r.uid, r.day, r.store, COALESCE(NULLIF(r.t1, ''), s.t1) t1, COALESCE(NULLIF(r.t2, ''), s.t2) t2 FROM roster r LEFT JOIN shifts s ON s.id = r.shift WHERE r.day BETWEEN ?1 AND ?2").bind(m + '-01', upto).all()).results : [];
      const [users, rows, adj, ot, marks, hist] = await DB.batch([DB.prepare("SELECT u.id, u.name, u.active, u.store, u.company, u.payco, u.since, u.pay_type, u.role, COALESCE(r.name, 'Quản lý') role_name, r.pay_trial, r.pay_official FROM users u LEFT JOIN roles r ON r.id = u.role WHERE u.role <> 'cashier' AND (r.id IS NOT NULL OR ?2 <> '' OR EXISTS (SELECT 1 FROM pay_hist ph WHERE ph.uid = u.id AND ph.month = ?3 AND ph.month >= '2026-12')) AND (?2 = '' OR u.id = ?2) AND (?1 = '' OR u.store = ?1 OR EXISTS (SELECT 1 FROM companies cc WHERE instr(',' || u.company || ',', ',' || cc.id || ',') > 0 AND instr(',' || ?1 || ',', ',' || cc.id || ',') > 0)) ORDER BY u.name").bind(uid ? '' : mine, uid, m), DB.prepare("SELECT * FROM clock WHERE day BETWEEN ?1 AND ?2 AND (?3 = '' OR uid = ?3)").bind(m + '-01', m + '-31', uid), DB.prepare('SELECT * FROM adj WHERE month = ?').bind(m), DB.prepare("SELECT v FROM settings WHERE k = 'ot_pay'"), DB.prepare('SELECT uid, day, code FROM marks WHERE day BETWEEN ? AND ?').bind(m + '-01', m + '-31'), DB.prepare('SELECT * FROM pay_hist WHERE month = ?').bind(m)]);
      const work = workAll(rows.results), rate = Number(ot.results[0]?.v ?? h.OT_PAY), paidOf = (id) => hist.results.find((p) => p.uid === id); // bảng lương kế toán đã trả: có thì thay cho số tính từ chấm công
      const guess = (x) => ro.filter((r) => r.uid === x.id && r.t1 && r.t2).map((r) => { const a = Date.parse(`${r.day}T${r.t1}:00+07:00`); let z = Date.parse(`${r.day}T${r.t2}:00+07:00`); if (z <= a) z += 864e5; return { uid: x.id, day: r.day, store: r.store, t_in: a, t_out: z, reg: Math.min(DAY_MIN, Math.floor((z - a) / 60000)), extra: 0, late: 0, ot: 0, rate: 100, plus: 0 }; }); // ca đã xếp coi như làm đủ
      return { ot_hour: rate, work, rows: users.results.filter((x) => x.active || work.some((w) => w.uid === x.id) || paidOf(x.id)).map((x) => {
        const a = adj.results.filter((y) => y.uid === x.id), real = work.filter((w) => w.uid === x.id), isEst = est && !real.length, mw = isEst ? guess(x) : real, days = {}, where = {};
        for (const k of marks.results) if (k.uid === x.id) days[k.code] = (days[k.code] || 0) + 1;
        for (const w of mw) where[w.store] = (where[w.store] || 0) + w.reg + ((w.t_out && w.ot) || 0);
        const now = official(x, m + '-31'), rates = ratesOf(x);
        const sal = salaryOf(x, mw, a, rate, marks.results.filter((k) => k.uid === x.id && (k.code === 'P' || k.code === 'NL')).map((k) => k.day), rates, m);
        if (isEst && x.pay_type === 'month' && upto < m + '-31') { const all = new Date(+m.slice(0, 4), +m.slice(5), 0).getDate(), gone = +upto.slice(8); const base = Math.round((sal.base * gone) / all); sal.total += base - sal.base; sal.base = base; } // tháng đang chạy: lương tháng tính tới hôm nay
        const pd = paidOf(x.id); if (pd) Object.assign(sal, { base: pd.gross - pd.ot, leave: 0, special: 0, ot_pay: pd.ot, adj: 0, total: pd.gross + pd.ins, pending: 0, ...(pd.ot_min ? { ot: pd.ot_min } : {}), paid: { gross: pd.gross, ins: pd.ins, net: pd.net } }); // đã có bảng lương kế toán: chi phí công ty = tổng thu nhập + bảo hiểm, công đoàn công ty đóng
        return { ...x, ...(x.payco && !x.store ? { company: x.payco } : {}), official: now, /* văn phòng: chi phí lương tính vào công ty trả lương */ pay: rates[now ? 'official' : 'trial'], ...sal, ...(isEst && !pd ? { est: true } : {}), list: a, days, where, late: mw.filter((w) => w.late).length };
      }) };
  };
  const otWhys = () => whysOf(DB, 'ot_whys', h.OT_WHYS), offWhys = () => whysOf(DB, 'off_whys', h.OFF_WHYS);
  switch (key) {
    // ---- Lịch của tôi: thấy lịch của cả quán, chỉ đăng ký được cho chính mình ----
    case 'GET /my': {
      // /my/month: bảng công và thu nhập của chính mình, cùng cách tính với trang Lương của Admin
      if (b === 'month') {
        const { work, ot_hour, rows } = await payroll(url.searchParams.get('month'), u.id), now = Date.now(), names = Object.fromEntries((await DB.prepare('SELECT id, name FROM stores').all()).results.map((x) => [x.id, x.name]));
        if (!rows.length) throw new Stop(403, 'Vai trò của bạn không có quyền này');
        return json({ ot_hour, ot_whys: await otWhys(), shifts: (await DB.prepare('SELECT name, icon FROM shifts WHERE gone = 0 ORDER BY store = ? DESC').bind(u.store || '').all()).results, pay: { ...rows[0], list: rows[0].list.map(({ why, amount }) => ({ why, amount })), ...(rows[0].paid ? { parts: [], total: rows[0].paid.net, list: [...(rows[0].paid && !rows[0].ot && rows[0].ot_pay ? [{ why: 'Tiền tăng ca', amount: rows[0].ot_pay }] : []), { why: 'Bảo hiểm, thuế và khoản trừ', amount: rows[0].paid.net - rows[0].paid.gross }] } : {}) }, work: work.map((w) => ({ day: w.day, t_in: w.t_in, t_out: w.t_out, shift: w.shift, t1: w.t1, t2: w.t2, place: names[w.store] || '', reg: w.reg, ot: w.ot, claim: w.claim, why: w.ot_why, by: w.ot_by, extra: w.extra, id: w.id, late: w.late, rate: w.rate, open: !w.t_out && now - w.t_in < 16 * 36e5 })).sort((x, y) => y.t_in - x.t_in) });
      }
      const q = range(), shop = await DB.prepare('SELECT id, name, same_max FROM stores WHERE id = ?').bind(u.store || '').first();
      if (!shop || u.role === TILL) throw new Stop(403, 'Tài khoản chưa thuộc cửa hàng nào, nhờ Quản lý kiểm tra');
      const [plan, marks, wishes, shifts, fest, shops, all, load] = await DB.batch([DB.prepare(PLAN + ' WHERE r.uid = ? AND r.day BETWEEN ? AND ? ORDER BY r.day, t1').bind(u.id, ...q), DB.prepare('SELECT day, code FROM marks WHERE uid = ? AND day BETWEEN ? AND ?').bind(u.id, ...q), DB.prepare('SELECT day, shift FROM wishes WHERE uid = ? AND day BETWEEN ? AND ?').bind(u.id, ...q), DB.prepare('SELECT id, name, t1, t2, need, icon FROM shifts WHERE store = ? AND gone = 0 ORDER BY t1').bind(shop.id), DB.prepare('SELECT * FROM holidays WHERE day BETWEEN ? AND ?').bind(...q), DB.prepare('SELECT id, name FROM stores'), DB.prepare(`SELECT t.day, t.shift, t.ok, p.name, t.uid = ?4 me FROM (${TAKEN}) t JOIN users p ON p.id = t.uid JOIN shifts s ON s.id = t.shift WHERE t.day BETWEEN ?1 AND ?2 AND s.store = ?3 AND p.active = 1 ORDER BY t.ok DESC, t.at`).bind(...q, shop.id, u.id), DB.prepare(`SELECT t.day, s.name FROM (${TAKEN}) t JOIN shifts s ON s.id = t.shift WHERE t.uid = ?1 AND t.day BETWEEN ?2 AND ?3`).bind(u.id, weekOf(q[0])[0], weekOf(q[1])[1])]);
      const place = Object.fromEntries(shops.results.map((x) => [x.id, x.name]));
      return json({ store: shop, off_whys: await offWhys(), leaves: (await DB.prepare('SELECT day, why, status FROM leaves WHERE uid = ? AND day BETWEEN ? AND ?').bind(u.id, ...q).all()).results, shifts: shifts.results, marks: marks.results, wishes: wishes.results, holidays: fest.results, all: all.results, load: load.results, roster: plan.results.map((x) => ({ day: x.day, name: x.name || 'Giờ khác', t1: x.t1, t2: x.t2, place: place[x.store] || '', ot: x.ot })) });
    }
    case 'PUT /my': {
      // /my/ot: đăng ký tăng ca cho một lần chấm công của mình, ot = 0 là bỏ đăng ký. Quản lý duyệt rồi thì không đổi được nữa
      if (b === 'avatar') { // tự đổi ảnh đại diện; máy thu ngân dùng chung thì không
        if (u.role === TILL) throw new Stop(403, 'Tài khoản máy thu ngân không có ảnh đại diện');
        const d = await body(); if (typeof d.photo !== 'string') throw bad('Ảnh không hợp lệ, chọn ảnh khác giúp nhé'); return json({ av: await setAvatar(DB, h, u, d.photo) });
      }
      if (b === 'ot') {
        const d = await body(), row = await DB.prepare('SELECT c.*, u.pay_type FROM clock c JOIN users u ON u.id = c.uid WHERE c.id = ? AND c.uid = ?').bind(id(d.id), u.id).first();
        if (!row) throw bad('Không tìm thấy công của ngày này');
        if (row.pay_type !== 'hour') throw bad('Lương theo tháng không tính OT');
        if (!row.t_out) throw bad('Ra ca xong mới đăng ký tăng ca được');
        if (row.day < h.dayOf(Date.now() - OT_BACK * 864e5)) throw bad('Chỉ đăng ký tăng ca trong 31 ngày gần đây');
        if (!Number.isInteger(d.ot) || d.ot < 0 || d.ot > 960 || d.ot % 60) throw bad('Giờ OT không hợp lệ');
        if (d.ot && !(await otWhys()).includes(d.why)) throw bad('Chọn lý do tăng ca');
        const r = d.ot ? await DB.prepare('UPDATE clock SET claim = ?, ot = NULL, ot_why = ?, ot_by = NULL WHERE id = ? AND uid = ? AND COALESCE(ot, 0) = 0').bind(d.ot, d.why, row.id, u.id).run()
          : await DB.prepare('UPDATE clock SET claim = 0, ot = 0, ot_why = NULL WHERE id = ? AND uid = ? AND ot IS NULL').bind(row.id, u.id).run();
        if (!r.meta.changes) throw new Stop(409, 'Quản lý đã xử lý tăng ca này, cần đổi thì báo Quản lý');
        return json({ ok: true });
      }
      // /my/leave: xin nghỉ một ngày đã được xếp ca, why trống là bỏ yêu cầu. Vẫn giữ ca cho tới khi Quản lý duyệt
      if (b === 'leave') {
        const d = await body(); if (!DAY.test(d.day)) throw bad('Ngày không hợp lệ');
        if (!d.why) { await DB.prepare("DELETE FROM leaves WHERE uid = ? AND day = ? AND status = 'wait'").bind(u.id, d.day).run(); return json({ ok: true }); }
        if (!(await offWhys()).includes(d.why)) throw bad('Chọn lý do xin nghỉ');
        const plan = await planOf(env, u.id, d.day);
        if (!plan.length) throw new Stop(409, 'Ngày này bạn không có ca');
        if (at(d.day, plan[0].t1) <= Date.now()) throw new Stop(409, 'Chỉ xin nghỉ được trước giờ vào ca');
        await DB.prepare("INSERT INTO leaves (uid, day, why, at) VALUES (?1, ?2, ?3, ?4) ON CONFLICT(uid, day) DO UPDATE SET why = ?3, at = ?4, status = 'wait', code = NULL, by = NULL, done = NULL").bind(u.id, d.day, d.why, Date.now()).run();
        return json({ ok: true });
      }
      const d = await body(), today = h.dayOf(Date.now()), last = h.dayOf(Date.now() + 35 * 864e5);
      if (!DAY.test(d.day) || d.day <= today || d.day > last) throw bad('Chỉ đăng ký được từ ngày mai tới 5 tuần sau');
      // shift: ca muốn làm, 'OFF' là không làm được, 'WO' là xin off tuần (mỗi tuần một ngày, Quản lý duyệt), trống là bỏ đăng ký. Mỗi ngày một ca.
      const want = d.shift || '', ca = want && !['OFF', 'WO'].includes(want) ? await DB.prepare('SELECT id, name, need FROM shifts WHERE id = ? AND store = ? AND gone = 0').bind(id(want), u.store || '').first() : null;
      if (u.role === TILL || (want && !['OFF', 'WO'].includes(want) && !ca)) throw bad('Ca không tồn tại');
      if (want === 'WO') { const [a, z] = weekOf(d.day); if (await DB.prepare("SELECT 1 FROM wishes WHERE uid = ?1 AND shift = 'WO' AND day BETWEEN ?2 AND ?3 AND day <> ?4 UNION SELECT 1 FROM marks WHERE uid = ?1 AND code = 'OFF' AND day BETWEEN ?2 AND ?3").bind(u.id, a, z, d.day).first()) throw new Stop(409, 'Tuần này bạn đã chọn ngày off rồi, mỗi tuần một ngày'); }
      if (await DB.prepare('SELECT 1 FROM roster WHERE uid = ?1 AND day = ?2 UNION SELECT 1 FROM marks WHERE uid = ?1 AND day = ?2').bind(u.id, d.day).first()) throw new Stop(409, 'Ngày này đã được xếp lịch, cần đổi thì báo Quản lý');
      if (!want) { await DB.prepare('DELETE FROM wishes WHERE uid = ? AND day = ?').bind(u.id, d.day).run(); return json({ ok: true }); }
      // Chia đều ca trong tuần: cùng một ca không quá same_max ngày
      if (ca) {
        const rule = await DB.prepare('SELECT same_max, (SELECT COUNT(*) FROM shifts WHERE store = s.id AND gone = 0) n FROM stores s WHERE id = ?').bind(u.store).first(), [a, z] = weekOf(d.day);
        if (rule.same_max && rule.n > 1 && (await DB.prepare(`SELECT COUNT(DISTINCT t.day) n FROM (${TAKEN}) t JOIN shifts s ON s.id = t.shift WHERE t.uid = ?1 AND t.day BETWEEN ?2 AND ?3 AND t.day <> ?4 AND s.name = ?5`).bind(u.id, a, z, d.day, ca.name).first()).n >= rule.same_max) throw new Stop(409, `Mỗi tuần tối đa ${rule.same_max} ngày ${ca.name}, chọn ca khác để chia đều nhé`);
      }
      // Ghi ca mới chỉ khi còn chỗ, rồi mới bỏ ca cũ: hai người bấm cùng lúc thì người sau không lọt vào, và không mất ca đang giữ
      const [r] = await DB.batch([DB.prepare(`INSERT INTO wishes (uid, day, shift, at) SELECT ?1, ?2, ?3, ?4 WHERE ?3 IN ('OFF', 'WO') OR (SELECT COUNT(DISTINCT t.uid) FROM (${TAKEN}) t JOIN users p ON p.id = t.uid WHERE t.day = ?2 AND t.shift = ?3 AND t.uid <> ?1 AND p.active = 1) < ?5 ON CONFLICT DO UPDATE SET at = at`).bind(u.id, d.day, want, Date.now(), ca?.need || 0), DB.prepare('DELETE FROM wishes WHERE uid = ?1 AND day = ?2 AND shift <> ?3 AND EXISTS (SELECT 1 FROM wishes WHERE uid = ?1 AND day = ?2 AND shift = ?3)').bind(u.id, d.day, want)]);
      if (!r.meta.changes) throw new Stop(409, `${ca.name} ngày này đã đủ ${ca.need} người, chọn ca hoặc ngày khác nhé`);
      return json({ ok: true });
    }
    // Xin nghỉ đang chờ duyệt, kèm các ca của người đó ngày ấy và số người còn lại nếu duyệt
    case 'GET /leaves': {
      need(u, 'staff');
      const { results } = await DB.prepare("SELECT l.uid, l.day, l.why, l.at, p.name, r.store, COALESCE(s.name, 'Giờ khác') shift, COALESCE(s.t1, r.t1) t1, COALESCE(s.t2, r.t2) t2, s.need, (SELECT COUNT(DISTINCT o.uid) FROM roster o WHERE r.shift <> '' AND o.day = r.day AND o.shift = r.shift AND o.uid <> r.uid) others FROM leaves l JOIN users p ON p.id = l.uid JOIN roster r ON r.uid = l.uid AND r.day = l.day LEFT JOIN shifts s ON s.id = r.shift WHERE l.status = 'wait' AND l.day >= ?1 AND p.active = 1 AND (?2 = '' OR p.store = ?2 OR EXISTS (SELECT 1 FROM companies cc WHERE instr(',' || p.company || ',', ',' || cc.id || ',') > 0 AND instr(',' || ?2 || ',', ',' || cc.id || ',') > 0)) ORDER BY l.day, l.at, r.n").bind(h.dayOf(Date.now()), mine).all();
      const rows = []; for (const { shift, t1, t2, need, others, store, ...x } of results) { let g = rows.find((y) => y.uid === x.uid && y.day === x.day); if (!g) rows.push(g = { ...x, store, shifts: [] }); g.shifts.push({ name: shift, t1, t2, store, need, others }); }
      return json({ rows });
    }
    case 'PUT /leaves': { // /leaves/<nhân viên>/<ngày>. code: OFF nghỉ không lương, P phép năm, trống là không duyệt
      need(u, 'staff');
      const d = await body(), uid = id(b), code = d.code || '', now = Date.now();
      if (!DAY.test(c) || (code && !['OFF', 'P'].includes(code))) throw bad('Ngày không hợp lệ');
      await own(uid); if (uid === u.id && !boss(u)) throw new Stop(403, 'Không tự duyệt nghỉ của mình được');
      const done = "EXISTS (SELECT 1 FROM leaves WHERE uid = ?1 AND day = ?2 AND status = 'ok' AND done = ?3 AND by = ?4)", who = [uid, c, now, u.name];
      // at: yêu cầu mà Quản lý đang thấy. Nhân viên vừa bỏ hoặc gửi lại thì phải xem lại
      const [r] = await DB.batch([DB.prepare("UPDATE leaves SET status = ?5, code = ?6, by = ?4, done = ?3 WHERE uid = ?1 AND day = ?2 AND status = 'wait' AND at = ?7").bind(...who, code ? 'ok' : 'no', code || null, Number(d.at) || 0),
        ...(code ? [DB.prepare(`DELETE FROM roster WHERE uid = ?1 AND day = ?2 AND ${done}`).bind(...who), DB.prepare(`INSERT INTO marks (uid, day, code) SELECT ?1, ?2, ?5 WHERE ${done} ON CONFLICT(uid, day) DO UPDATE SET code = ?5`).bind(...who, code)] : [])]);
      if (!r.meta.changes) throw new Stop(409, 'Yêu cầu này vừa thay đổi hoặc đã được xử lý');
      return json({ ok: true });
    }
    // Đăng ký của nhân viên. open: ngày đó chưa xếp ca hay ký hiệu nào
    case 'PUT /wishno': { // Quản lý không duyệt ngày off tuần nhân viên xin: bỏ yêu cầu đó
      need(u, 'staff'); const d = await body(), uid = id(d.uid); if (!DAY.test(d.day)) throw bad('Ngày không hợp lệ'); await own(uid);
      await DB.prepare("DELETE FROM wishes WHERE uid = ? AND day = ? AND shift = 'WO'").bind(uid, d.day).run(); return json({ ok: true });
    }
    case 'GET /wishes': {
      need(u, 'staff');
      const { results } = await DB.prepare("SELECT w.uid, w.day, w.shift, w.at, NOT EXISTS (SELECT 1 FROM roster r WHERE r.uid = w.uid AND r.day = w.day) AND NOT EXISTS (SELECT 1 FROM marks m WHERE m.uid = w.uid AND m.day = w.day) open FROM wishes w JOIN users p ON p.id = w.uid WHERE w.day BETWEEN ?1 AND ?2 AND p.active = 1 AND (?3 = '' OR p.store = ?3 OR EXISTS (SELECT 1 FROM companies cc WHERE instr(',' || p.company || ',', ',' || cc.id || ',') > 0 AND instr(',' || ?3 || ',', ',' || cc.id || ',') > 0)) ORDER BY w.at").bind(...range(), mine).all();
      return json({ wishes: results });
    }
    case 'GET /staff': {
      need(u, 'staff', 'pay');
      const today = h.dayOf(Date.now()), [users, roles, shifts] = await DB.batch([USERS + ' ORDER BY u.active DESC, u.name', 'SELECT * FROM roles ORDER BY rowid', 'SELECT id, name, t1, t2, store, need, icon FROM shifts WHERE gone = 0 ORDER BY t1'].map((q) => DB.prepare(q)));
      return json({ staff: users.results.filter((x) => inMine(x) || x.id === u.id).map((x) => ({ ...pub(x), official: official(x, today), since: x.since, trial_till: x.trial_till || '', payco: x.payco || '', own_pin: x.pin !== h.NO_PIN, ...(can(u, 'pay') ? { pay_type: x.pay_type, pay: ratesOf(x)[official(x, today) ? 'official' : 'trial'] } : {}) })), roles: roles.results.map((r) => ({ id: r.id, name: r.name, icon: r.icon || '', perms: JSON.parse(r.perms), menus: r.menus ? JSON.parse(r.menus) : null, ...(can(u, 'pay') ? { pay_type: r.pay_type, pay_trial: r.pay_trial, pay_official: r.pay_official } : {}) })), shifts: shifts.results });
    }
    case 'PUT /staff': {
      need(u, 'staff');
      const d = await body(), uid = id(b), old = await DB.prepare(USERS + ' WHERE u.id = ?').bind(uid).first();
      const name = str(d.name, 60, 'Tên'), role = old?.role === 'owner' ? 'owner' : d.role, active = old?.role === 'owner' || d.active !== false ? 1 : 0;
      const to = role === 'owner' ? null : await DB.prepare('SELECT * FROM roles WHERE id = ?').bind(String(role)).first();
      if (role === 'owner' ? old?.role !== 'owner' && u.role !== 'owner' : !to) throw bad('Vai trò không hợp lệ'); // chỉ Quản lý tạo được Quản lý khác; Quản lý không bị hạ quyền
      if ((role === 'owner' || old?.role === 'owner') && !isSuper(u) && uid !== u.id) throw new Stop(403, 'Chỉ Chủ mới thêm, sửa hay cho nghỉ Quản lý khác'); // Quản lý không đụng tài khoản Quản lý khác
      if (old?.role === 'owner' && !active && old.id === old.super_id) throw bad('Không cho nghỉ tài khoản Chủ. Chuyển quyền Chủ trước ở Thiết lập › Phân quyền');
      // Người không phải chủ chỉ sửa được tài khoản có quyền thấp hơn mình
      const below = (r) => r && JSON.parse(r.perms).every((p) => p === 'sell' || (can(u, p) && p !== 'staff' && p !== 'pay'));
      if (!boss(u) && (!below(to) || (old && !below(old.role === 'owner' ? null : old)))) throw new Stop(403, 'Chỉ quản lý sửa được tài khoản này');
      if (mine && old) await own(uid);
      const place = role === 'owner' ? '' : !boss(u) && u.store ? u.store : await store(d.store);
      // Công ty: chọn một hoặc nhiều. Cửa hàng chính phải thuộc một trong các công ty đó
      const home = place ? (await DB.prepare('SELECT company FROM stores WHERE id = ?').bind(place).first()).company : '';
      // Bản cũ không gửi danh sách công ty: giữ công ty đang có, chưa có thì lấy công ty của người tạo (Quản lý: mọi công ty, ghi rõ từng công ty)
      const given = Array.isArray(d.companies) ? list(d.companies, 20, id) : d.company ? [id(d.company)] : old?.company ? cosOf(old) : !boss(u) && myCos.length ? myCos : (await DB.prepare('SELECT id FROM companies').all()).results.map((x) => x.id);
      let cos = role === 'owner' ? [] : [...new Set([...given, ...(home ? [home] : [])])];
      if (role !== 'owner' && !cos.length) throw bad('Chọn ít nhất một công ty');
      if (cos.length && (await DB.prepare('SELECT COUNT(*) n FROM companies WHERE id IN (SELECT value FROM json_each(?))').bind(JSON.stringify(cos)).first()).n !== cos.length) throw bad('Công ty không tồn tại');
      if (!boss(u) && !u.store && cos.some((c) => !myCos.includes(c))) throw new Stop(403, 'Bạn chỉ quản lý nhân viên của công ty mình');
      const company = cos.join(',');
      if (!inMine({ store: place, company })) throw new Stop(403, 'Bạn chỉ quản lý nhân viên của cửa hàng hoặc công ty mình');
      if (role === TILL && !place) throw bad('Chọn cửa hàng cho tài khoản thu ngân');
      const pin = old?.pin || h.NO_PIN, out = old && (role !== old.role || place !== old.store || company !== old.company || active !== old.active) ? 1 : 0; // đổi quyền thì đăng xuất mọi nơi
      const type = to?.pay_type || 'month', since = can(u, 'pay') && d.since !== undefined ? d.since || '' : old?.since || '';
      if (since && !DAY.test(since)) throw bad('Ngày chính thức không hợp lệ');
      const trial = since ? '' : can(u, 'pay') && d.trial_till !== undefined ? d.trial_till || '' : old?.trial_till || ''; // ngày hết thử việc; đã chính thức thì bỏ
      if (trial && !DAY.test(trial)) throw bad('Ngày hết thử việc không hợp lệ');
      await DB.prepare('INSERT INTO users (id, name, role, pin, active, pay_type, store, since, company, trial_till) VALUES (?1, ?2, ?3, ?4, ?5, ?7, ?8, ?9, ?10, ?11) ON CONFLICT(id) DO UPDATE SET name = ?2, role = ?3, pin = ?4, active = ?5, ver = ver + ?6, pay_type = ?7, store = ?8, since = ?9, company = ?10, trial_till = ?11').bind(uid, name, role, pin, active, out, type, place, since, company, trial).run();
      if (typeof d.payco === 'string' && can(u, 'pay')) { if (d.payco && !(await DB.prepare('SELECT 1 FROM companies WHERE id = ?').bind(id(d.payco)).first())) throw bad('Công ty không tồn tại'); await DB.prepare('UPDATE users SET payco = ?2 WHERE id = ?1').bind(uid, place ? '' : d.payco).run(); }
      if (typeof d.photo === 'string' && role !== TILL) await setAvatar(DB, h, { id: uid, av: old?.av || '' }, d.photo);
      return json({ ok: true, out: !!out });
    }
    // Chỉ Quản lý tạo hoặc đổi PIN. Bỏ trống: nhân viên về 123456, vai trò đăng nhập được thì thành chưa có PIN.
    case 'PUT /pin': {
      if (!boss(u)) throw new Stop(403, 'Chỉ quản lý làm được việc này');
      const d = await body(), uid = id(b), who = await DB.prepare(USERS + ' WHERE u.id = ?').bind(uid).first();
      if (!who) throw bad('Tài khoản không tồn tại');
      if (boss(who) && who.id !== u.id && !isSuper(u)) throw new Stop(403, 'Chỉ Chủ mới đặt PIN cho Quản lý khác');
      if (d.pin || boss(who) ? !h.okPin(d.pin) : false) throw bad('PIN phải có 4-6 số');
      if (d.pin && (boss(who) || JSON.parse(who.perms || '[]').length) && d.pin.length !== 6) throw bad('PIN đăng nhập phải đủ 6 số');
      await DB.batch([DB.prepare('UPDATE users SET pin = ?2, ver = ver + 1 WHERE id = ?1').bind(uid, d.pin ? await h.hashPin(env, uid, d.pin) : h.NO_PIN), DB.prepare('DELETE FROM tries WHERE k = ?').bind('pin:' + uid)]);
      return json({ ok: true });
    }
    case 'PUT /roles': {
      if (!isSuper(u)) throw new Stop(403, 'Chỉ Chủ sửa được phân quyền');
      const d = await body(), rid = roleId(b), name = str(d.name, 40, 'Tên vai trò'), perms = PERMS.filter((p) => list(d.perms, 60, String).includes(p));
      if (rid === 'owner') throw bad('Vai trò không hợp lệ');
      const type = d.pay_type === 'month' ? 'month' : 'hour', low = vnd(d.pay_trial, 'Mức lương'), high = vnd(d.pay_official, 'Mức lương');
      const menus = Array.isArray(d.menus) ? JSON.stringify(MENUS.filter((m) => d.menus.includes(m))) : null; // null: thấy mọi mục mà quyền cho phép
      const icon = [...String(d.icon || '').trim()].slice(0, 4).join(''); // một emoji
      await DB.batch([DB.prepare('UPDATE users SET ver = ver + 1 WHERE role = ?1 AND EXISTS (SELECT 1 FROM roles WHERE id = ?1 AND (perms <> ?2 OR COALESCE(menus, \'\') <> COALESCE(?3, \'\')))').bind(rid, JSON.stringify(perms), menus), DB.prepare('INSERT INTO roles (id, name, perms, pay_type, pay_trial, pay_official, menus, icon) VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8) ON CONFLICT(id) DO UPDATE SET name = ?2, perms = ?3, pay_type = ?4, pay_trial = ?5, pay_official = ?6, menus = ?7, icon = ?8').bind(rid, name, JSON.stringify(perms), type, low, high, menus, icon), DB.prepare('UPDATE users SET pay_type = ?2 WHERE role = ?1').bind(rid, type)]);
      return json({ ok: true });
    }
    case 'DELETE /roles': {
      if (!isSuper(u)) throw new Stop(403, 'Chỉ Chủ sửa được phân quyền');
      const r = await DB.prepare('DELETE FROM roles WHERE id = ?1 AND NOT EXISTS (SELECT 1 FROM users WHERE role = ?1)').bind(roleId(b)).run();
      if (!r.meta.changes) throw new Stop(409, 'Còn nhân viên giữ vai trò này, đổi vai trò cho họ trước');
      return json({ ok: true });
    }
    case 'PUT /shifts': {
      need(u, 'staff');
      const d = await body(), t1 = time(d.t1), t2 = time(d.t2);
      if (t1 === t2) throw bad('Giờ không hợp lệ');
      const people = Number(d.need ?? 2);
      if (!Number.isInteger(people) || people < 1 || people > 30) throw bad('Số người mỗi ca từ 1 đến 30');
      const icon = ['sun', 'dusk', 'moon'].includes(d.icon) ? d.icon : 'sun';
      // Ca thuộc một quán, sửa thì không đổi quán
      await DB.prepare('INSERT INTO shifts (id, name, t1, t2, store, need, icon) VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7) ON CONFLICT(id) DO UPDATE SET name = ?2, t1 = ?3, t2 = ?4, need = ?6, icon = ?7 WHERE store = ?5').bind(id(b), str(d.name, 40, 'Tên ca'), t1, t2, await store(id(d.store)), people, icon).run();
      return json({ ok: true });
    }
    case 'PUT /shiftrule': {
      need(u, 'staff');
      const d = await body(), n = Number(d.same_max), sid = await store(id(b));
      if (!Number.isInteger(n) || n < 0 || n > 7) throw bad('Nhập số ngày từ 0 đến 7');
      if (!boss(u) && u.store && u.store !== sid) throw new Stop(403, 'Bạn chỉ quản lý nhân viên của cửa hàng hoặc công ty mình');
      await DB.prepare('UPDATE stores SET same_max = ? WHERE id = ?').bind(n, sid).run();
      return json({ ok: true });
    }
    case 'DELETE /shifts': need(u, 'staff'); await store((await DB.prepare('SELECT store FROM shifts WHERE id = ?').bind(id(b)).first())?.store || ''); await DB.prepare('UPDATE shifts SET gone = 1 WHERE id = ?').bind(id(b)).run(); return json({ ok: true });
    case 'GET /roster': {
      need(u, 'staff');
      const q = range(), [plan, marks, fest] = await DB.batch([DB.prepare(PLAN + ' WHERE r.day BETWEEN ? AND ? ORDER BY r.n').bind(...q), DB.prepare('SELECT * FROM marks WHERE day BETWEEN ? AND ?').bind(...q), DB.prepare('SELECT * FROM holidays WHERE day BETWEEN ? AND ?').bind(...q)]);
      return json({ roster: plan.results, marks: marks.results, holidays: fest.results });
    }
    case 'PUT /roster': { // đặt lại trọn một ngày của một người: ca chính, ca hỗ trợ, ký hiệu nghỉ
      need(u, 'staff');
      const d = await body(), uid = id(d.uid), code = d.code || '';
      if (!DAY.test(d.day)) throw bad('Ngày không hợp lệ');
      if (code && !MARKS.includes(code)) throw bad('Ký hiệu không hợp lệ');
      await own(uid);
      const w = [DB.prepare('DELETE FROM roster WHERE uid = ? AND day = ?').bind(uid, d.day), DB.prepare('DELETE FROM marks WHERE uid = ? AND day = ?').bind(uid, d.day)];
      if (!['OFF', 'P', 'NL'].includes(code)) for (const [n, s] of list(d.shifts || [], 2, (x) => x).entries()) {
        const place = await store(id(s.store)), sid = s.shift ? (await DB.prepare('SELECT id FROM shifts WHERE id = ? AND store = ? AND gone = 0').bind(id(s.shift), place).first())?.id : '';
        if (sid === undefined) throw bad('Ca không tồn tại');
        if (!sid && time(s.t1) === time(s.t2)) throw bad('Giờ không hợp lệ');
        w.push(DB.prepare('INSERT INTO roster (uid, day, n, store, shift, t1, t2, ot) VALUES (?, ?, ?, ?, ?, ?, ?, ?)').bind(uid, d.day, n, place, sid, sid ? '' : s.t1, sid ? '' : s.t2, s.ot ? 1 : 0));
      }
      if (code) w.push(DB.prepare('INSERT INTO marks (uid, day, code) VALUES (?, ?, ?)').bind(uid, d.day, code));
      w.push(DB.prepare("DELETE FROM leaves WHERE uid = ?1 AND day = ?2 AND status = 'wait' AND NOT EXISTS (SELECT 1 FROM roster WHERE uid = ?1 AND day = ?2)").bind(uid, d.day)); // Quản lý tự gỡ ca rồi thì yêu cầu nghỉ hết tác dụng
      await DB.batch(w);
      return json({ ok: true });
    }
    case 'PUT /holidays': case 'DELETE /holidays': {
      need(u, 'staff');
      if (mine) throw new Stop(403, 'Chỉ người quản lý mọi cửa hàng đặt được ngày lễ');
      if (!DAY.test(b)) throw bad('Ngày không hợp lệ');
      if (key === 'DELETE /holidays') await DB.prepare('DELETE FROM holidays WHERE day = ?').bind(b).run();
      else await DB.prepare('INSERT INTO holidays (day, name) VALUES (?1, ?2) ON CONFLICT(day) DO UPDATE SET name = ?2').bind(b, str((await body()).name, 60, 'Tên ngày lễ')).run();
      return json({ ok: true });
    }
    case 'GET /clock': {
      need(u, 'staff');
      const [f, t] = range(), now = Date.now(); await oldShots(DB).run();
      const [rows, miss] = await DB.batch([DB.prepare("SELECT c.*, u.name, u.pay_type = 'hour' hourly, (SELECT small FROM shots WHERE clock = c.id AND kind = 'in') pic_in, (SELECT small FROM shots WHERE clock = c.id AND kind = 'out') pic_out FROM clock c JOIN users u ON u.id = c.uid WHERE c.day BETWEEN ?1 AND ?2 AND (?3 = '' OR u.store = ?3 OR EXISTS (SELECT 1 FROM companies cc WHERE instr(',' || u.company || ',', ',' || cc.id || ',') > 0 AND instr(',' || ?3 || ',', ',' || cc.id || ',') > 0) OR c.store = ?3 OR c.store IN (SELECT id FROM stores WHERE instr(',' || ?3 || ',', ',' || company || ',') > 0)) ORDER BY c.day DESC, c.t_in").bind(f, t, mine), DB.prepare("SELECT r.day, r.uid, r.store, u.name, COALESCE(s.name, 'Giờ khác') shift, COALESCE(s.t1, r.t1) t1, COALESCE(s.t2, r.t2) t2 FROM roster r LEFT JOIN shifts s ON s.id = r.shift JOIN users u ON u.id = r.uid WHERE r.day BETWEEN ?1 AND ?2 AND r.n = 0 AND (?3 = '' OR u.store = ?3 OR EXISTS (SELECT 1 FROM companies cc WHERE instr(',' || u.company || ',', ',' || cc.id || ',') > 0 AND instr(',' || ?3 || ',', ',' || cc.id || ',') > 0) OR r.store = ?3 OR r.store IN (SELECT id FROM stores WHERE instr(',' || ?3 || ',', ',' || company || ',') > 0)) AND NOT EXISTS (SELECT 1 FROM clock c WHERE c.uid = r.uid AND c.day = r.day) AND NOT EXISTS (SELECT 1 FROM marks m WHERE m.uid = r.uid AND m.day = r.day) ORDER BY r.day DESC, t1").bind(f, t, mine)]);
      return json({ rows: workAll(rows.results).map((r) => ({ ...r, open: !r.t_out && now - r.t_in < 16 * 36e5 })), absent: miss.results.filter((m) => at(m.day, m.t2) + (m.t2 <= m.t1 ? 864e5 : 0) < now) });
    }
    // Tăng ca: đang chờ duyệt (mọi ngày) và đã xử lý trong tháng
    case 'GET /ot': {
      need(u, 'staff');
      const m = url.searchParams.get('month'); if (!MONTH.test(m)) throw bad('Tháng không hợp lệ');
      const { results } = await DB.prepare("SELECT c.*, p.name FROM clock c JOIN users p ON p.id = c.uid WHERE p.pay_type = 'hour' AND (?3 = '' OR p.store = ?3 OR EXISTS (SELECT 1 FROM companies cc WHERE instr(',' || p.company || ',', ',' || cc.id || ',') > 0 AND instr(',' || ?3 || ',', ',' || cc.id || ',') > 0)) AND EXISTS (SELECT 1 FROM clock o WHERE o.uid = c.uid AND o.day = c.day AND ((o.claim > 0 AND o.ot IS NULL) OR ((o.claim > 0 OR o.ot > 0) AND o.day BETWEEN ?1 AND ?2))) ORDER BY c.day DESC, c.t_in DESC").bind(m + '-01', m + '-31', mine).all();
      return json({ rows: workAll(results).filter((r) => r.claim > 0 || r.ot > 0).map(({ id, uid, name, day, store, shift, t_in, t_out, claim, ot, ot_why, ot_by, extra, plus, plan_ot }) => ({ id, uid, name, day, store, shift, t_in, t_out, claim, ot, why: ot_why, by: ot_by, extra, plus, plan: plan_ot })) });
    }
    case 'PUT /ot': {
      need(u, 'staff');
      const d = await body(), row = await DB.prepare('SELECT * FROM clock WHERE id = ?').bind(id(b)).first();
      if (!row) throw bad('Không tìm thấy công của ngày này');
      await own(row.uid);
      if (row.uid === u.id && !boss(u)) throw new Stop(403, 'Không tự duyệt tăng ca của mình được');
      if (!Number.isInteger(d.ot) || d.ot < 0 || d.ot > 960 || d.ot % 60) throw bad('Giờ OT không hợp lệ');
      // claim: số giờ Quản lý đang thấy. Nhân viên vừa sửa thì phải xem lại
      // as = 'reg': không tính tăng ca mà cộng số giờ đó vào giờ làm thường (clock.plus)
      const reg = d.as === 'reg', r = await DB.prepare('UPDATE clock SET ot = ?, plus = ?, ot_by = ? WHERE id = ? AND COALESCE(claim, 0) = ?').bind(reg ? 0 : d.ot, reg ? d.ot : 0, u.name, row.id, d.claim || 0).run();
      if (!r.meta.changes) throw new Stop(409, 'Nhân viên vừa sửa đăng ký này, xem lại giúp nhé');
      return json({ ok: true });
    }
    case 'GET /shots': {
      need(u, 'staff');
      const { results } = await DB.prepare("SELECT s.kind, s.img FROM shots s JOIN clock c ON c.id = s.clock JOIN users u ON u.id = c.uid WHERE c.id = ?1 AND s.at >= ?3 AND (?2 = '' OR u.store = ?2 OR EXISTS (SELECT 1 FROM companies cc WHERE instr(',' || u.company || ',', ',' || cc.id || ',') > 0 AND instr(',' || ?2 || ',', ',' || cc.id || ',') > 0) OR c.store = ?2 OR c.store IN (SELECT id FROM stores WHERE instr(',' || ?2 || ',', ',' || company || ',') > 0))").bind(id(b), mine, Date.now() - KEEP).all();
      return json(Object.fromEntries(results.map((x) => [x.kind, x.img])));
    }
    case 'PUT /clock': {
      need(u, 'staff');
      const d = await body(), cid = id(b), uid = id(d.uid), old = await DB.prepare('SELECT * FROM clock WHERE id = ?').bind(cid).first();
      if (!DAY.test(d.day)) throw bad('Ngày không hợp lệ');
      await own(uid); if (old && old.uid !== uid) await own(old.uid);
      const a = at(d.day, time(d.in)); let z = d.out ? at(d.day, time(d.out)) : null; if (z && z < a) z += 864e5;
      if (a > Date.now() || (z && z > Date.now() + 60000)) throw bad('Giờ chấm công đang ở tương lai');
      if (uid === u.id && !boss(u)) throw new Stop(403, 'Không tự sửa công của mình được');
      const same = old && old.uid === uid && old.day === d.day, s = same ? { name: old.shift, t1: old.t1, t2: old.t2, store: old.store } : await shiftOf(env, uid, d.day, a);
      const ot = d.ot === null || d.ot === undefined || d.ot === '' ? null : vnd(d.ot, 'Giờ OT'), rate = [100, 200, 300].includes(d.rate) ? d.rate : 100;
      if (ot > 960) throw bad('Giờ OT không hợp lệ');
      const place = s?.store || (await DB.prepare('SELECT store FROM users WHERE id = ?').bind(uid).first())?.store || '';
      await DB.prepare('INSERT INTO clock (id, uid, day, t_in, t_out, shift, t1, t2, ot, rate, note, edited, store, ot_by) VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?9, ?10, ?11, ?12, ?13, ?12) ON CONFLICT(id) DO UPDATE SET uid = ?2, day = ?3, t_in = ?4, t_out = ?5, shift = ?6, t1 = ?7, t2 = ?8, ot = ?9, rate = ?10, note = ?11, edited = ?12, store = ?13, ot_by = CASE WHEN ?9 IS NULL THEN NULL WHEN ot IS ?9 THEN ot_by ELSE ?12 END').bind(cid, uid, d.day, a, z, s?.name || null, s?.t1 || null, s?.t2 || null, ot, rate, opt(d.note, 120) || null, u.name, place).run();
      return json({ ok: true });
    }
    case 'DELETE /clock': {
      need(u, 'staff');
      const gone = await DB.prepare("DELETE FROM clock WHERE id = ?1 AND (uid <> ?2 OR ?3) AND (?4 = '' OR uid IN (SELECT id FROM users WHERE store = ?4 OR EXISTS (SELECT 1 FROM companies cc WHERE instr(',' || company || ',', ',' || cc.id || ',') > 0 AND instr(',' || ?4 || ',', ',' || cc.id || ',') > 0)))").bind(id(b), u.id, boss(u) ? 1 : 0, mine).run();
      if (gone.meta.changes) await DB.prepare('DELETE FROM shots WHERE clock = ?').bind(id(b)).run();
      return json({ ok: true });
    }
    case 'GET /salary': {
      need(u, 'pay');
      const { work, ...all } = await payroll(url.searchParams.get('month'), '', url.searchParams.get('est') === '1'); if (!boss(u)) all.rows = all.rows.filter((x) => x.role !== 'owner'); return json(all); // lương quản lý chỉ quản lý xem
    }
    // Nhân sự › Lương: giờ và tiền tách công thường, tăng ca, lễ tết. ?from=2026-01&to=2026-12 (tối đa 12 tháng), &uid= một người thì kèm từng lần vào ca khi xem một tháng
    case 'GET /paylog': {
      need(u, 'pay');
      const f = url.searchParams.get('from'), t = url.searchParams.get('to'), one = url.searchParams.get('uid') || ''; if (!MONTH.test(f) || !MONTH.test(t) || f > t) throw bad('Tháng không hợp lệ');
      const ms = []; for (let m = f; m <= t; ) { ms.push(m); const d = new Date(m + '-01T00:00:00Z'); d.setUTCMonth(d.getUTCMonth() + 1); m = d.toISOString().slice(0, 7); } if (ms.length > 12) throw bad('Khoảng ngày không hợp lệ');
      if (one) { await own(id(one)); if (!boss(u) && (await DB.prepare('SELECT role FROM users WHERE id = ?').bind(one).first())?.role === 'owner') throw new Stop(403, 'Vai trò của bạn không có quyền này'); }
      const rows = [], days = [], R = Math.round;
      for (const m of ms) {
        const { work, ot_hour, rows: l } = await payroll(m, one);
        for (const x of l) {
          if (!boss(u) && x.role === 'owner') continue;
          const w = work.filter((c) => c.uid === x.id), rt = ratesOf(x), hour = x.pay_type === 'hour', kd = (d) => rt[official(x, d) ? 'official' : 'trial'];
          let hm = 0, hb = 0; for (const c of w) if (c.rate > 100) { hm += c.reg; hb += (c.reg / 60) * kd(c.day); }
          const nl = x.days.NL || 0, off = nl + (x.days.P || 0), nlPay = off ? (x.leave * nl) / off : 0, paid = x.paid;
          if (!w.length && !paid && !x.total && !(one && ms.length === 1)) continue;
          rows.push({ m, id: x.id, name: x.name, role: x.role, role_name: x.role_name, store: x.store, company: x.company, reg: Math.max(0, x.reg - hm), ot: x.ot, hol: hm + nl * DAY_MIN, reg_pay: paid ? x.base : R(x.base - (hour ? hb : 0) + x.leave - nlPay), ot_pay: x.ot_pay, hol_pay: paid ? 0 : R(x.special + (hour ? hb : 0) + nlPay), adj: x.adj, total: paid ? paid.gross : x.total, net: paid ? paid.net : null });
          if (one && ms.length === 1) for (const c of w) { const o = (c.t_out && c.ot) || 0, h1 = c.rate > 100, k = c.rate / 100, rg = c.reg + (c.plus || 0); days.push({ day: c.day, shift: c.shift, store: c.store, t_in: c.t_in, t_out: c.t_out, reg: h1 ? 0 : rg, ot: o, hol: h1 ? rg : 0, pay: hour ? R((rg / 60) * kd(c.day) * k + (o / 60) * ot_hour * k) : 0 }); }
        }
      }
      return json({ rows, days: days.sort((a, b) => a.t_in - b.t_in) });
    }
    case 'PUT /adj': {
      need(u, 'pay');
      const d = await body(); await own(id(d.uid)); if (!MONTH.test(d.month)) throw bad('Tháng không hợp lệ');
      if (!Number.isSafeInteger(d.amount) || !d.amount || Math.abs(d.amount) > 1e9) throw bad('Số tiền không hợp lệ');
      await DB.prepare('INSERT INTO adj (id, uid, month, amount, why, by) VALUES (?, ?, ?, ?, ?, ?)').bind(id(b), id(d.uid), d.month, d.amount, str(d.why, 120, 'Lý do'), u.name).run();
      return json({ ok: true });
    }
    case 'DELETE /adj': need(u, 'pay'); await DB.prepare("DELETE FROM adj WHERE id = ?1 AND (?2 = '' OR uid IN (SELECT id FROM users WHERE store = ?2 OR EXISTS (SELECT 1 FROM companies cc WHERE instr(',' || company || ',', ',' || cc.id || ',') > 0 AND instr(',' || ?2 || ',', ',' || cc.id || ',') > 0)))").bind(id(b), mine).run(); return json({ ok: true });
    // ---- Thông báo: Quản lý gửi cho toàn bộ nhân viên hoặc một quán, kèm một file. Nhân viên đọc trong Staff App ----
    case 'GET /notices': {
      const NOTE = 'SELECT n.id, n.title, n.body, n.store, n.at, n.by, n.file_name, n.file_type, n.file_size FROM notices n WHERE n.gone = 0';
      if (b === 'admin') {
        need(u, 'staff');
        const sc = mine && u.store ? u.store : '';
        const [l, reads, ppl] = await DB.batch([DB.prepare(NOTE + " AND (?1 = '' OR n.store = '' OR n.store = ?1) ORDER BY n.at DESC LIMIT 100").bind(sc), DB.prepare("SELECT r.nid, r.at, p.name FROM notice_reads r JOIN users p ON p.id = r.uid JOIN notices n ON n.id = r.nid WHERE n.gone = 0 ORDER BY r.at"), DB.prepare(`SELECT id, name, store FROM users WHERE active = 1 AND role <> '${TILL}'`)]);
        const who = (n) => ppl.results.filter((p) => !n.store || !p.store || p.store === n.store);
        return json({ key: await pushKey(env), rows: l.results.map((n) => { const r = reads.results.filter((x) => x.nid === n.id); return { ...n, reads: r.map((x) => ({ name: x.name, at: x.at })), total: who(n).length }; }) });
      }
      const [l, reads] = await DB.batch([DB.prepare(NOTE + " AND (n.store = '' OR ?1 = '' OR n.store = ?1) AND n.at > ?2 ORDER BY n.at DESC LIMIT 60").bind(u.store || '', Date.now() - 180 * 864e5), DB.prepare('SELECT nid FROM notice_reads WHERE uid = ?').bind(u.id)]);
      const seen = new Set(reads.results.map((r) => r.nid)), rows = l.results.map((n) => ({ ...n, read: seen.has(n.id) }));
      return json({ key: await pushKey(env), rows, unread: rows.filter((n) => !n.read).length });
    }
    case 'GET /nfile': { // /nfile/<thông báo>: file đính kèm, ai xem được thông báo thì tải được
      const n = await DB.prepare("SELECT n.store, n.file_name, n.file_type, f.data FROM notices n JOIN notice_files f ON f.id = n.id WHERE n.id = ? AND n.gone = 0").bind(id(b)).first();
      if (!n || (n.store && u.store && n.store !== u.store && !can(u, 'staff'))) throw new Stop(404, 'Không tìm thấy file');
      return json({ name: n.file_name, type: n.file_type, data: n.data });
    }
    case 'POST /notices': {
      need(u, 'staff');
      const d = await body(), nid = crypto.randomUUID(), sto = !boss(u) && u.store ? u.store : await store(d.store), f = d.file;
      const title = str(d.title, 120, 'Tiêu đề'), text = opt(d.body, 4000) || '';
      let file = null;
      if (f) {
        if (typeof f.data !== 'string' || !/^[A-Za-z0-9+/=]+$/.test(f.data)) throw bad('File không hợp lệ');
        const size = Math.floor(f.data.length * 3 / 4); if (size > 1.5e6) throw bad('File tối đa 1,5 MB');
        const type = String(f.type || ''); if (!/^(image\/(png|jpeg|webp|gif)|application\/pdf)$/.test(type)) throw bad('Chỉ gửi được ảnh hoặc file PDF');
        file = { name: str(f.name, 120, 'Tên file'), type, size, data: f.data };
      }
      await DB.batch([DB.prepare('INSERT INTO notices (id, title, body, store, at, by, file_name, file_type, file_size) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)').bind(nid, title, text, sto, Date.now(), u.name, file?.name || null, file?.type || null, file?.size || null),
        ...(file ? [DB.prepare('INSERT INTO notice_files (id, data) VALUES (?, ?)').bind(nid, file.data)] : [])]);
      await tellStaff(env, sto);
      return json({ ok: true, id: nid });
    }
    case 'DELETE /notices': {
      need(u, 'staff');
      const r = await DB.prepare("UPDATE notices SET gone = 1 WHERE id = ?1 AND (?2 = '' OR store = ?2)").bind(id(b), mine && u.store ? u.store : '').run();
      if (!r.meta.changes) throw new Stop(404, 'Không tìm thấy thông báo');
      await DB.prepare('DELETE FROM notice_files WHERE id = ?').bind(id(b)).run();
      return json({ ok: true });
    }
    case 'PUT /notices': { // /notices/<thông báo>: nhân viên đã đọc
      await DB.prepare('INSERT INTO notice_reads (nid, uid, at) SELECT id, ?2, ?3 FROM notices WHERE id = ?1 ON CONFLICT DO NOTHING').bind(id(b), u.id, Date.now()).run();
      return json({ ok: true });
    }
    case 'POST /mypush': { // máy của nhân viên nhận thông báo đẩy
      const d = await body(); if (!okPush(d.endpoint)) throw bad('Trình duyệt này chưa nhận được thông báo');
      await DB.prepare('INSERT INTO staff_push (endpoint, uid, at) VALUES (?1, ?2, ?3) ON CONFLICT(endpoint) DO UPDATE SET uid = ?2, at = ?3').bind(d.endpoint, u.id, Date.now()).run();
      return json({ ok: true });
    }
    case 'DELETE /mypush': { const d = await body(); await DB.prepare('DELETE FROM staff_push WHERE endpoint = ? AND uid = ?').bind(String(d.endpoint || ''), u.id).run(); return json({ ok: true }); }
    // ---- Đơn từ: đi trễ, về sớm, quên chấm công. Phép năm: số ngày được nghỉ, đã dùng (ký hiệu P trong năm) ----
    // ---- Đánh giá nhân viên: 100 điểm đầu mỗi tháng, khen +10, nhắc nhở -20, trong khoảng 0..200 ----
    case 'GET /scores': {
      const m = MONTH.test(url.searchParams.get('m') || '') ? url.searchParams.get('m') : h.dayOf(Date.now()).slice(0, 7);
      if (b === 'my') { const { results } = await DB.prepare('SELECT * FROM scores WHERE uid = ? AND month = ? ORDER BY at DESC').bind(u.id, m).all(); return json({ month: m, score: scoreOf(results), rows: results }); }
      need(u, 'staff');
      const [users, rows] = (await DB.batch([DB.prepare(`SELECT u.id, u.name, u.store, u.company FROM users u WHERE u.active = 1 AND u.role <> '${TILL}' ORDER BY u.name`), DB.prepare('SELECT s.*, p.name, p.store FROM scores s JOIN users p ON p.id = s.uid WHERE s.month = ? ORDER BY s.at DESC').bind(m)])).map((r) => r.results);
      return json({ month: m, people: users.filter(inMine).map((p) => ({ ...p, score: scoreOf(rows.filter((r) => r.uid === p.id)) })), rows: rows.filter(inMine) });
    }
    case 'POST /scores': { // Quản lý khen thưởng hoặc nhắc nhở, có ghi lý do
      if (b) { // /scores/<id>: nhân viên chấp nhận hoặc khiếu nại
        const d = await body(), r = await DB.prepare('SELECT * FROM scores WHERE id = ? AND uid = ?').bind(id(b), u.id).first(); if (!r) throw new Stop(404, 'Không thấy đánh giá');
        if (r.st !== 'new') throw new Stop(409, 'Đánh giá này đã phản hồi rồi');
        if (d.appeal) await DB.prepare("UPDATE scores SET st = 'appeal', appeal = ?2, appeal_at = ?3 WHERE id = ?1").bind(r.id, str(d.appeal, 500, 'Nội dung khiếu nại'), Date.now()).run();
        else await DB.prepare("UPDATE scores SET st = 'ok' WHERE id = ?").bind(r.id).run();
        return json({ ok: true });
      }
      need(u, 'staff'); const d = await body(), uid = id(d.uid), kind = d.kind === 'praise' ? 'praise' : d.kind === 'warn' ? 'warn' : null; if (!kind) throw bad('Chọn khen thưởng hay nhắc nhở');
      await own(uid); if (uid === u.id && !boss(u)) throw new Stop(403, 'Không tự đánh giá mình được');
      const sid = crypto.randomUUID(); await DB.prepare('INSERT INTO scores (id, uid, month, kind, pts, note, by, at) VALUES (?, ?, ?, ?, ?, ?, ?, ?)').bind(sid, uid, h.dayOf(Date.now()).slice(0, 7), kind, kind === 'praise' ? 10 : -20, str(d.note, 300, 'Lý do'), u.name, Date.now()).run();
      await tellStaff(env, (await DB.prepare('SELECT store FROM users WHERE id = ?').bind(uid).first())?.store || '').catch(() => {});
      return json({ ok: true, id: sid });
    }
    case 'PUT /scores': { // /scores/<id>: Quản lý duyệt khiếu nại (ok: bỏ điểm) hoặc không (giữ nguyên)
      need(u, 'staff'); const d = await body(), r = await DB.prepare("SELECT * FROM scores WHERE id = ? AND st = 'appeal'").bind(id(b)).first(); if (!r) throw new Stop(409, 'Khiếu nại này đã được xử lý');
      await own(r.uid); await DB.prepare('UPDATE scores SET st = ?2, verdict_by = ?3, verdict_at = ?4, verdict_note = ?5 WHERE id = ?1').bind(r.id, d.ok ? 'void' : 'kept', u.name, Date.now(), opt(d.note, 300) || null).run();
      return json({ ok: true });
    }
    case 'GET /asks': {
      const yr = String(new Date(Date.now() + 7 * 36e5).getUTCFullYear()), bal = async (ids) => {
        const { results } = await DB.prepare(`SELECT u.id, u.name, u.store, u.company, COALESCE(u.leave_days, 12) days, (SELECT COUNT(*) FROM marks m WHERE m.uid = u.id AND m.code = 'P' AND m.day LIKE ?1 || '%') used FROM users u WHERE u.active = 1 AND u.role <> '${TILL}'` + (ids ? ' AND u.id = ?2' : '')).bind(yr, ...(ids ? [ids] : [])).all();
        return results;
      };
      if (b === 'my') {
        const { results } = await DB.prepare('SELECT * FROM asks WHERE uid = ? AND COALESCE(day2, day) >= ? ORDER BY day DESC, at DESC LIMIT 60').bind(u.id, h.dayOf(Date.now() - 90 * 864e5)).all();
        return json({ year: yr, rows: results, leave: (await bal(u.id))[0] || { days: 12, used: 0 } });
      }
      need(u, 'staff');
      const { results } = await DB.prepare(`SELECT a.*, p.name, p.store FROM asks a JOIN users p ON p.id = a.uid WHERE p.active = 1 AND (a.status = 'wait' OR COALESCE(a.day2, a.day) >= ?1) AND (?2 = '' OR p.store = ?2 OR EXISTS (SELECT 1 FROM companies cc WHERE instr(',' || p.company || ',', ',' || cc.id || ',') > 0 AND instr(',' || ?2 || ',', ',' || cc.id || ',') > 0)) ORDER BY a.status = 'wait' DESC, a.day DESC, a.at DESC LIMIT 200`).bind(h.dayOf(Date.now() - 45 * 864e5), mine).all();
      return json({ year: yr, rows: results, leave: (await bal()).filter(inMine) });
    }
    case 'POST /asks': {
      const d = await body(), kind = d.kind;
      if (!['late', 'early', 'miss', 'leave'].includes(kind)) throw bad('Loại đơn không hợp lệ');
      if (!DAY.test(d.day) || d.day < h.dayOf(Date.now() - 31 * 864e5) || d.day > h.dayOf(Date.now() + 90 * 864e5)) throw bad('Ngày không hợp lệ');
      const t = kind !== 'leave' && d.t ? time(d.t) : null, t2 = kind !== 'leave' && d.t2 ? time(d.t2) : null;
      if (kind === 'leave') { if (d.day < h.dayOf(Date.now())) throw bad('Xin nghỉ phép từ hôm nay trở đi'); }
      else if (kind === 'miss' ? !t && !t2 : !t) throw bad(kind === 'miss' ? 'Nhập giờ vào hoặc giờ ra' : 'Nhập giờ');
      const day2 = kind === 'leave' ? (d.day2 || d.day) : null; if (day2 && (!DAY.test(day2) || day2 < d.day || day2 > h.dayOf(Date.now() + 120 * 864e5))) throw bad('Ngày kết thúc không hợp lệ');
      if (kind === 'miss' && d.day > h.dayOf(Date.now())) throw bad('Quên chấm công chỉ gửi cho ngày đã qua');
      const aid = crypto.randomUUID(), file = fileOf(d.file);
      await DB.batch([DB.prepare('INSERT INTO asks (id, uid, kind, day, day2, t, t2, why, at, file_name, file_type, file_size) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)').bind(aid, u.id, kind, d.day, day2, t, t2, str(d.why, 200, 'Lý do'), Date.now(), file?.name || null, file?.type || null, file?.size || null),
        ...(file ? [DB.prepare('INSERT INTO ask_files (id, data) VALUES (?, ?)').bind(aid, file.data)] : [])]);
      return json({ ok: true, id: aid });
    }
    case 'GET /afile': { // /afile/<đơn>: file đính kèm đơn từ, người gửi hoặc Quản lý xem được
      const a = await DB.prepare('SELECT a.uid, a.file_name, a.file_type, f.data, p.store, p.company FROM asks a JOIN ask_files f ON f.id = a.id JOIN users p ON p.id = a.uid WHERE a.id = ?').bind(id(b)).first();
      if (!a || (a.uid !== u.id && !(can(u, 'staff') && inMine(a)))) throw new Stop(404, 'Không tìm thấy file');
      return json({ name: a.file_name, type: a.file_type, data: a.data });
    }
    case 'DELETE /asks': {
      const r = await DB.prepare("DELETE FROM asks WHERE id = ? AND uid = ? AND status = 'wait'").bind(id(b), u.id).run();
      if (!r.meta.changes) throw new Stop(409, 'Đơn này đã được Quản lý xử lý'); await DB.prepare('DELETE FROM ask_files WHERE id = ?').bind(id(b)).run();
      return json({ ok: true });
    }
    case 'PUT /asks': { // /asks/<đơn>: Quản lý duyệt (ok) hoặc không. Duyệt quên chấm công thì sửa luôn giờ công
      need(u, 'staff');
      const d = await body(), a = await DB.prepare("SELECT * FROM asks WHERE id = ? AND status = 'wait'").bind(id(b)).first();
      if (!a) throw new Stop(409, 'Đơn này vừa thay đổi hoặc đã được xử lý');
      await own(a.uid); if (a.uid === u.id && !boss(u)) throw new Stop(403, 'Không tự duyệt đơn của mình được');
      const w = [DB.prepare("UPDATE asks SET status = ?2, by = ?3, done = ?4, note = ?5 WHERE id = ?1 AND status = 'wait'").bind(a.id, d.ok ? 'ok' : 'no', u.name, Date.now(), opt(d.note, 200) || null)];
      if (d.ok && a.kind === 'leave') { // code: P phép năm (trừ ngày phép), OFF nghỉ không lương. Mỗi ngày một ký hiệu trên Lịch ca, bỏ ca đã xếp
        const code = d.code === 'OFF' ? 'OFF' : 'P'; for (let t = Date.parse(a.day + 'T00:00:00Z'); t <= Date.parse((a.day2 || a.day) + 'T00:00:00Z'); t += 864e5) { const day = new Date(t).toISOString().slice(0, 10); w.push(DB.prepare('DELETE FROM roster WHERE uid = ? AND day = ?').bind(a.uid, day), DB.prepare('INSERT INTO marks (uid, day, code) VALUES (?1, ?2, ?3) ON CONFLICT(uid, day) DO UPDATE SET code = ?3').bind(a.uid, day, code)); }
      }
      if (d.ok && a.kind === 'miss') {
        const rows = (await DB.prepare('SELECT * FROM clock WHERE uid = ? AND day = ? ORDER BY t_in').bind(a.uid, a.day).all()).results, open = rows.find((r) => !r.t_out), note = 'Đơn quên chấm công';
        const tin = a.t ? at(a.day, a.t) : null; let tout = a.t2 ? at(a.day, a.t2) : null;
        if (open) {
          const i = tin && (!a.t2 || tin < open.t_in) ? tin : open.t_in; if (tout && tout <= i) tout += 864e5;
          w.push(DB.prepare('UPDATE clock SET t_in = ?2, t_out = COALESCE(?3, t_out), edited = ?4, note = ?5 WHERE id = ?1').bind(open.id, i, tout, u.name, note));
        } else if (tin && tout) {
          if (tout <= tin) tout += 864e5;
          const s = await shiftOf(env, a.uid, a.day, tin), place = s?.store || (await DB.prepare('SELECT store FROM users WHERE id = ?').bind(a.uid).first())?.store || '';
          w.push(DB.prepare('INSERT INTO clock (id, uid, day, t_in, t_out, shift, t1, t2, rate, note, edited, store) VALUES (?, ?, ?, ?, ?, ?, ?, ?, 100, ?, ?, ?)').bind(crypto.randomUUID(), a.uid, a.day, tin, tout, s?.name || null, s?.t1 || null, s?.t2 || null, note, u.name, place));
        } else if (rows.length && (tin || tout)) {
          const r = tin ? rows[0] : rows[rows.length - 1];
          if (tout && tout <= r.t_in) tout += 864e5;
          w.push(DB.prepare('UPDATE clock SET t_in = COALESCE(?2, t_in), t_out = COALESCE(?3, t_out), edited = ?4, note = ?5 WHERE id = ?1').bind(r.id, tin, tout, u.name, note));
        } else throw bad('Ngày này chưa có lần chấm công nào. Cần cả giờ vào và giờ ra, hoặc sửa ở trang Chấm công.');
      }
      const [r] = await DB.batch(w); if (!r.meta.changes) throw new Stop(409, 'Đơn này vừa thay đổi hoặc đã được xử lý');
      return json({ ok: true });
    }
    case 'PUT /leavedays': { // /leavedays/<nhân viên>: số ngày phép năm
      need(u, 'staff');
      const d = await body(), uid = id(b), n = Number(d.days); await own(uid);
      if (!(n >= 0 && n <= 60) || n * 2 !== Math.round(n * 2)) throw bad('Số ngày phép từ 0 đến 60, có thể lẻ nửa ngày');
      await DB.prepare('UPDATE users SET leave_days = ? WHERE id = ?').bind(n, uid).run(); return json({ ok: true });
    }
    // ---- Đơn dịch vụ (phòng họp, TV...) khách đặt trên trang đặt món: 30 ngày qua và sắp tới ----
    case 'GET /svcorders': {
      if (!can(u, 'orders') && !can(u, 'report') && !can(u, 'sell')) throw new Stop(403, 'Không có quyền xem đơn'); // thu ngân: xem giờ nào đã có người đặt
      const { results } = await DB.prepare(`SELECT k.id, k.oid, k.store, k.item, k.name, k.day, k.t1, k.t2, k.at, w.no, w.name client, w.phone, w.st, w.pay, w.total, w.discount, w.deposit, w.dep_mode, w.lines, w.memo, w.by, (SELECT 1 FROM orders o WHERE o.id = k.oid) done FROM bookings k JOIN web_orders w ON w.id = k.oid WHERE k.t2 > ?1 AND (?2 = '' OR k.store = ?2) ORDER BY k.t1`).bind(Date.now() - 30 * 864e5, mine && u.store ? u.store : '').all();
      return json({ rows: results.map(({ lines, ...r }) => { const l = JSON.parse(lines || '[]'); return { ...r, lines: l, note: l.find((x) => x.item === r.item)?.note || '' }; }) });
    }
    case 'POST /svcorders': { // Quản lý đặt giúp khách (gọi điện, nhắn tin): giữ chỗ, khách tới quán trả ở quầy
      if (!can(u, 'orders') && !can(u, 'sell')) throw new Stop(403, 'Không có quyền tạo đơn'); // thu ngân đặt giúp khách tại quầy
      const d = await body(), sto = await store(d.store), hrs = Number(d.hours), now = Date.now();
      if (mine && u.store && sto !== u.store) throw new Stop(403, 'Chỉ đặt được cho cửa hàng của bạn');
      // Một đơn chọn được nhiều dịch vụ cùng giờ: vài phòng, kèm TV
      const want = [...new Set((Array.isArray(d.items) ? d.items : [d.item]).map(String))].filter(Boolean); if (!want.length || want.length > 20) throw bad('Chọn dịch vụ');
      const { results: its } = await DB.prepare(`SELECT i.* FROM items i JOIN cats c ON c.id = i.cat WHERE i.id IN (${want.map(() => '?').join(',')}) AND i.gone = 0 AND c.service = 1`).bind(...want).all();
      if (its.length !== want.length) throw bad('Chọn dịch vụ'); if (!DAY.test(d.day)) throw bad('Chọn ngày');
      for (const it of its) { const at = JSON.parse(it.sold || '{}'); if (Object.keys(at).length && !at[sto]?.length) throw bad(`${it.name}: cửa hàng này không có`); }
      const t = time(d.t); if (!Number.isInteger(hrs) || hrs < 1 || hrs > 12) throw bad('Số giờ từ 1 đến 12');
      const t1 = Date.parse(`${d.day}T${t}:00+07:00`), t2 = t1 + hrs * 36e5, name = str(d.name, 40, 'Tên khách'), phone = opt(d.phone, 16) || '';
      if (t1 < now - 864e5 && !can(u, 'refund')) throw bad('Giờ đặt đã qua'); // quản lý được nhập đặt phòng đã qua (bù dữ liệu cũ), tối đa 3 tháng
      if (t1 < now - 92 * 864e5) throw bad('Chỉ nhập lại đặt phòng trong 3 tháng gần đây');
      const { results: hit } = await DB.prepare(`SELECT DISTINCT k.name FROM bookings k JOIN web_orders w ON w.id = k.oid WHERE k.store = ?1 AND k.t1 < ?3 AND k.t2 > ?2 AND w.st <> 'no' AND k.item IN (${want.map((_, n) => '?' + (n + 4)).join(',')})`).bind(sto, t1, t2, ...want).all();
      if (hit.length) throw new Stop(409, `${hit.map((x) => x.name).join(', ')}: giờ này đã có người đặt`);
      const oid = crypto.randomUUID(), today = h.dayOf(now), end = new Date(t2 + 7 * 36e5).toISOString().slice(11, 16), note = `${d.day.slice(8)}/${d.day.slice(5, 7)} ${t}–${end}${d.note ? ' · ' + opt(d.note, 60) : ''}`;
      const lines = want.map((x) => its.find((i) => i.id === x)).map((it) => ({ item: it.id, name: it.name, size: null, tops: [], note, qty: it.unit === 'hour' ? hrs : 1, book: { day: d.day, t, end }, unit: JSON.parse(it.sizes)[0]?.price ?? it.price }));
      // Giá thực thu: quản lý gõ số thấp hơn niêm yết thì phần chênh ghi thành giảm tay trên từng dòng (kèm lý do), bill sau này vẫn Gross theo niêm yết
      const listTotal = lines.reduce((n, l) => n + l.unit * l.qty, 0), px = Number(d.price) || 0; let off = 0;
      if (px > 0 && px < listTotal) { const why = str(d.why, 90, 'Lý do giảm'); off = listTotal - px; let left = off; lines.forEach((l, i) => { const part = i === lines.length - 1 ? left : Math.round(off * (l.unit * l.qty) / listTotal); left -= part; if (part > 0) l.cut = { kind: 'amt', v: Math.round(part / l.qty), why }; }); }
      else if (px > listTotal) throw bad('Giá thực thu cao hơn niêm yết: sửa giá phòng trước');
      const cuts = off ? [{ name: 'Giảm tay', off }] : [];
      // Đặt cọc trước: một phần tiền thu ngay lúc đặt (tiền mặt hay chuyển khoản), lúc hoàn tất chỉ thu phần còn lại
      const dep = Number(d.deposit) || 0, depMode = ['cash', 'transfer'].includes(d.dep_mode) ? d.dep_mode : 'cash';
      if (!Number.isInteger(dep) || dep < 0 || dep > listTotal - off) throw bad('Tiền cọc không được quá tổng tiền');
      await DB.batch([
        DB.prepare("INSERT INTO web_orders (id, store, day, no, at, ch, name, phone, lines, discount, cuts, total, memo, pay, st, by, deposit, dep_mode, dep_at, dep_by) VALUES (?1, ?2, ?3, (SELECT COALESCE(MAX(no), 0) + 1 FROM web_orders WHERE store = ?2 AND day = ?3), ?4, 'booking', ?5, ?6, ?7, ?11, ?12, ?8, ?9, 'cash', 'ok', ?10, ?13, ?14, ?15, ?16)").bind(oid, sto, today, now, name, phone, JSON.stringify(lines), listTotal - off, 'Quản lý đặt', u.name, off, JSON.stringify(cuts), dep, dep ? depMode : '', dep ? now : null, dep ? u.name : ''),
        ...lines.map((l) => DB.prepare('INSERT INTO bookings (id, oid, store, item, name, day, t1, t2, at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)').bind(crypto.randomUUID(), oid, sto, l.item, l.name, d.day, t1, t2, now)),
      ]);
      if (dep && dep >= listTotal - off) await fullBill(oid, depMode); // cọc đủ 100% = thu đủ: ghi bill hôm nay luôn
      return json({ ok: true, id: oid });
    }
    // Nhận (hoặc sửa) tiền cọc của một đặt phòng chưa thu tiền: khách cọc sau khi đặt, hay đặt trên web rồi tới cọc
    case 'POST /svcdeposit': {
      if (!can(u, 'orders') && !can(u, 'sell')) throw new Stop(403, 'Không có quyền');
      const d = await body(), w = await DB.prepare("SELECT id, store, total, deposit FROM web_orders WHERE id = ?1 AND st <> 'no' AND EXISTS (SELECT 1 FROM bookings k WHERE k.oid = ?1)").bind(id(d.id)).first();
      if (!w) throw new Stop(409, 'Đặt phòng không tồn tại hoặc đã huỷ'); if (mine && u.store && w.store !== u.store) throw new Stop(403, 'Chỉ đặt phòng của cửa hàng bạn');
      if (await DB.prepare('SELECT 1 FROM orders WHERE id = ? AND refund_at IS NULL').bind(w.id).first()) throw new Stop(409, 'Đặt phòng này đã thu tiền rồi');
      const dep = Number(d.deposit) || 0, depMode = ['cash', 'transfer'].includes(d.dep_mode) ? d.dep_mode : 'cash';
      if (!Number.isInteger(dep) || dep < 0 || dep > w.total) throw bad('Tiền cọc không được quá tổng tiền');
      await DB.prepare('UPDATE web_orders SET deposit = ?2, dep_mode = ?3, dep_at = ?4, dep_by = ?5 WHERE id = ?1').bind(w.id, dep, dep ? depMode : '', dep ? Date.now() : null, dep ? u.name : '').run();
      if (dep >= w.total) await fullBill(w.id, depMode); // cọc đủ 100% = thu đủ: ghi bill hôm nay, đặt phòng vẫn giữ chỗ
      return json({ ok: true, billed: dep >= w.total });
    }
    // ---- Cho thuê tháng: phòng/tầng của toà nhà cho thuê dài hạn. Hợp đồng = bên thuê + phòng + giá/tháng; mỗi tháng bấm Thu tiền → một bill kênh 'lease', có thông tin công ty để xuất hoá đơn ----
    case 'GET /leases': {
      if (!can(u, 'orders') && !can(u, 'report')) throw new Stop(403, 'Không có quyền xem');
      if (b === 'bills') { // /leases/bills/<id>: các bill tiền thuê của một hợp đồng + hoá đơn điện tử (nếu có)
        const { results } = await DB.prepare("SELECT o.id, o.day, o.no, o.total, o.vat, o.memo, o.tag, o.refund_at, e.st einv_st, e.series, e.no einv_no, e.link, e.err FROM orders o LEFT JOIN einvs e ON e.id = (SELECT id FROM einvs WHERE oid = o.id AND kind <> 'cancel' ORDER BY at DESC LIMIT 1) WHERE o.ch = 'lease' AND o.tag LIKE ?1 ORDER BY o.day DESC").bind('lease:' + id(c) + ':%').all();
        return json({ rows: results });
      }
      const { results } = await DB.prepare("SELECT l.*, i.name room FROM leases l LEFT JOIN items i ON i.id = l.item WHERE l.gone = 0 ORDER BY l.store, i.name").all();
      const { results: paid } = await DB.prepare("SELECT tag, day, total FROM orders WHERE ch = 'lease' AND refund_at IS NULL AND day >= date('now', '-13 months') ORDER BY day").all(); // tag = lease:<id>:<YYYY-MM>
      const byL = {}; for (const o of paid) { const [, lid, m] = (o.tag || '').split(':'); if (lid) (byL[lid] ||= {})[m] = { day: o.day, total: o.total }; }
      return json({ rows: results.map((r) => ({ ...r, buyer: r.buyer ? JSON.parse(r.buyer) : null, paid: byL[r.id] || {} })) });
    }
    case 'POST /leases': { // tạo hoặc sửa hợp đồng; /leases/collect/<id> là ghi nhận tiền thuê (bên dưới)
      if (!can(u, 'orders')) throw new Stop(403, 'Không có quyền');
      if (b === 'collect') return leaseCollect();
      const d = await body(), sto = await store(d.store), it = await DB.prepare("SELECT i.id, i.name FROM items i JOIN cats c ON c.id = i.cat WHERE i.id = ? AND i.gone = 0 AND c.service = 1").bind(id(d.item)).first();
      if (!it) throw bad('Chọn phòng'); if (mine && u.store && sto !== u.store) throw new Stop(403, 'Chỉ làm được cho cửa hàng của bạn');
      const tenant = str(d.tenant, 80, 'Tên bên thuê'), phone = opt(d.phone, 16) || '', price = vnd(d.price, 'Tiền thuê mỗi tháng'), since = d.since, till = d.till || '', bd = Number(d.bill_day) || 1;
      if (!DAY.test(since)) throw bad('Ngày bắt đầu'); if (till && (!DAY.test(till) || till < since)) throw bad('Ngày kết thúc phải sau ngày bắt đầu'); if (!Number.isInteger(bd) || bd < 1 || bd > 28) throw bad('Ngày thu tiền từ 1 đến 28');
      let buyer = null; if (d.buyer && typeof d.buyer === 'object' && (d.buyer.tax || d.buyer.legal)) { try { buyer = h.parseBuyer(d.buyer); } catch (e) { if (e instanceof h.EvErr) throw bad(e.message); throw e; } }
      const lid = d.id ? id(d.id) : crypto.randomUUID();
      if (d.id) { const r = await DB.prepare('UPDATE leases SET store = ?2, item = ?3, tenant = ?4, phone = ?5, buyer = ?6, price = ?7, since = ?8, till = ?9, bill_day = ?10, note = ?11 WHERE id = ?1 AND gone = 0').bind(lid, sto, it.id, tenant, phone, buyer, price, since, till, bd, opt(d.note, 200) || '').run(); if (!r.meta.changes) throw bad('Không thấy hợp đồng'); }
      else await DB.prepare('INSERT INTO leases (id, store, item, tenant, phone, buyer, price, since, till, bill_day, note, by, at) VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?9, ?10, ?11, ?12, ?13)').bind(lid, sto, it.id, tenant, phone, buyer, price, since, till, bd, opt(d.note, 200) || '', u.name, Date.now()).run();
      return json({ ok: true, id: lid });
    }
    case 'DELETE /leases': { // /leases/<id>: kết thúc hợp đồng, bill đã ghi vẫn còn
      if (!can(u, 'orders')) throw new Stop(403, 'Không có quyền');
      await DB.prepare('UPDATE leases SET gone = 1 WHERE id = ?').bind(id(b)).run(); return json({ ok: true });
    }
    case 'DELETE /svcorders': { // /svcorders/<đơn>: huỷ giữ chỗ, giờ đó trống lại
      if (!can(u, 'orders')) throw new Stop(403, 'Không có quyền huỷ đơn');
      if (url.searchParams.get('purge')) { // đơn đã huỷ: xoá hẳn khỏi lịch và danh sách
        const r = await DB.prepare("DELETE FROM web_orders WHERE id = ?1 AND st = 'no' AND NOT EXISTS (SELECT 1 FROM orders WHERE id = ?1) AND (?2 = '' OR store = ?2)").bind(id(b), mine && u.store ? u.store : '').run();
        if (!r.meta.changes) throw new Stop(409, 'Chỉ xoá được đơn đã huỷ'); await DB.prepare('DELETE FROM bookings WHERE oid = ?').bind(id(b)).run(); return json({ ok: true });
      }
      const r = await DB.prepare("UPDATE web_orders SET st = 'no', why = 'Quản lý huỷ', by = ?2 WHERE id = ?1 AND st <> 'no' AND NOT EXISTS (SELECT 1 FROM orders WHERE id = ?1 AND refund_at IS NULL) AND (?3 = '' OR store = ?3)").bind(id(b), u.name, mine && u.store ? u.store : '').run();
      if (!r.meta.changes) throw new Stop(409, 'Đơn này đã thu tiền hoặc đã huỷ'); // bill đã hoàn tiền hay huỷ rồi thì chỉ trả giờ trống
      return json({ ok: true });
    }
  }
  return null;
}
