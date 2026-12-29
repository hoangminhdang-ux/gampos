// Mã giảm giá (voucher): mỗi mã dùng một lần, tạo theo lô ở Admin › Marketing › Mã giảm giá. Thu ngân nhập mã lúc tính tiền; máy chủ kiểm tra lại lúc ghi bill
const SRC = { partner: 'Đối tác', staff: 'Nhân viên', care: 'Chăm sóc khách' };
const ALPH = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'; // bỏ I, O, 0, 1 cho dễ đọc
const newCode = (prefix) => { const a = new Uint8Array(6); crypto.getRandomValues(a); return `${prefix}-${[...a].map((x) => ALPH[x % 32]).join('')}`; };
const pubV = (v) => ({ code: v.code, batch: v.batch, src: v.src, who: v.who, kind: v.kind, v: v.v, cap: v.cap, min: v.min, stores: JSON.parse(v.stores || '[]'), from: v.from_day, till: v.till, note: v.note, used_at: v.used_at, used_oid: v.used_oid, used_store: v.used_store, gone: !!v.gone, at: v.at });
// Mã còn dùng được ở quán này hôm nay không. Trả về lỗi dễ hiểu cho thu ngân
export async function voucherLoad(env, code, store, today) {
  const v = await env.DB.prepare('SELECT * FROM vouchers WHERE code = ?').bind(code).first();
  if (!v || v.gone) throw new (class extends Error { constructor() { super(`Mã ${code} không có`); this.status = 404; } })();
  const no = (m) => { const e = new Error(m); e.status = 409; throw e; };
  if (v.used_at) no(`Mã ${code} đã dùng rồi`);
  if (v.from_day && today < v.from_day) no(`Mã ${code} dùng từ ${v.from_day.split('-').reverse().join('/')}`);
  if (v.till && today > v.till) no(`Mã ${code} hết hạn ${v.till.split('-').reverse().join('/')}`);
  const st = JSON.parse(v.stores || '[]'); if (st.length && store && !st.includes(store)) no(`Mã ${code} không dùng ở quán này`);
  return { code: v.code, kind: v.kind, v: v.v, cap: v.cap, min: v.min, name: v.batch };
}
export async function voucherRoute(key, b, c, u, url, h) {
  const { env, body, json, bad, Stop, need, can, list, opt, str, vnd, id, DAY, dayOf } = h, DB = env.DB;
  if (!key.endsWith(' /vouchers')) return null;
  const today = dayOf(Date.now());
  // Thu ngân kiểm tra mã trước khi tính tiền
  if (key === 'GET /vouchers' && b === 'check') {
    need(u, 'sell', 'orders'); const code = String(c || '').trim().toUpperCase();
    try { return json({ voucher: await voucherLoad(env, code, url.searchParams.get('store') || '', today) }); } catch (e) { if (e.status) throw new Stop(e.status, e.message); throw e; }
  }
  if (key === 'GET /vouchers' && b === 'mine') { // mã của tôi (nhân viên được phát), trang Lịch của tôi
    const { results } = await DB.prepare('SELECT * FROM vouchers WHERE who = ? AND gone = 0 ORDER BY used_at IS NOT NULL, at DESC LIMIT 100').bind(u.id).all();
    return json({ rows: results.map(pubV) });
  }
  if (key === 'GET /vouchers') { // lô mã và thống kê; ?batch=tên thì trả cả danh sách mã của lô đó
    need(u, 'promo', 'report');
    const batch = url.searchParams.get('batch') || '';
    const [sum, rows, staff] = await DB.batch([
      DB.prepare("SELECT batch, src, who, kind, v, cap, min, stores, from_day, till, note, by, MIN(at) at, COUNT(*) n, COUNT(DISTINCT who) whos, SUM(used_at IS NOT NULL) used, SUM(used_at IS NULL AND till <> '' AND till < ?1) expired, SUM(gone) gone FROM vouchers GROUP BY batch ORDER BY MIN(at) DESC").bind(today),
      batch ? DB.prepare('SELECT * FROM vouchers WHERE batch = ? ORDER BY who, at, code').bind(batch) : DB.prepare('SELECT * FROM vouchers WHERE 0'),
      DB.prepare('SELECT id, name FROM users')]);
    const name = new Map(staff.results.map((x) => [x.id, x.name]));
    return json({ batches: sum.results.map((r) => ({ ...r, stores: JSON.parse(r.stores || '[]'), who_name: name.get(r.who) || r.who })), rows: rows.results.map((v) => ({ ...pubV(v), who_name: name.get(v.who) || v.who, used_no: null })), srcs: SRC });
  }
  if (key === 'POST /vouchers') { // tạo lô mã. per_staff: mỗi nhân viên đang làm n mã (quyền lợi tháng)
    need(u, 'promo');
    const d = await body(), name = str(d.name, 60, 'Tên lô'), src = SRC[d.src] ? d.src : 'care', kind = d.kind === 'pct' ? 'pct' : 'amt', v = vnd(d.v, 'Mức giảm'), cap = vnd(d.cap || 0, 'Giảm tối đa'), min = vnd(d.min || 0, 'Đơn tối thiểu');
    const n = Number(d.n); if (!Number.isInteger(n) || n < 1 || n > 500) throw bad('Số mã từ 1 đến 500');
    if (!v || (kind === 'pct' && v > 100)) throw bad('Mức giảm không hợp lệ');
    const date = (x) => (x ? (DAY.test(x) ? x : (() => { throw bad('Ngày không hợp lệ'); })()) : ''), from = date(d.from), till = date(d.till); if (from && till && from > till) throw bad('Ngày hết hạn phải sau ngày bắt đầu');
    const stores = JSON.stringify(list(d.stores || [], 50, id)), note = opt(d.note, 200), now = Date.now(), prefix = { partner: 'DT', staff: 'NV', care: 'CS' }[src];
    if (await DB.prepare('SELECT 1 FROM vouchers WHERE batch = ?').bind(name).first()) throw new Stop(409, 'Đã có lô mã tên này, đặt tên khác');
    const whos = src === 'staff' && d.per_staff ? (await DB.prepare("SELECT id FROM users WHERE active = 1 AND role NOT IN ('owner', 'cashier') ORDER BY name").all()).results.map((x) => x.id) : [src === 'staff' ? id(d.who) : opt(d.who, 60)];
    if (src === 'staff' && d.per_staff && !whos.length) throw bad('Chưa có nhân viên đang làm');
    const w = []; for (const who of whos) for (let i = 0; i < n; i++) w.push(DB.prepare('INSERT INTO vouchers (code, batch, src, who, kind, v, cap, min, stores, from_day, till, note, by, at) VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?9, ?10, ?11, ?12, ?13, ?14)').bind(newCode(prefix), name, src, who, kind, v, cap, min, stores, from, till, note, u.name, now));
    if (w.length > 2000) throw bad('Lô quá lớn, tối đa 2000 mã');
    for (let k = 0; k < w.length; k += 80) await DB.batch(w.slice(k, k + 80));
    return json({ ok: true, n: w.length });
  }
  if (key === 'DELETE /vouchers') { // thu hồi các mã chưa dùng của lô
    need(u, 'promo'); const r = await DB.prepare('UPDATE vouchers SET gone = 1 WHERE batch = ? AND used_at IS NULL').bind(url.searchParams.get('batch') || '').run();
    return json({ ok: true, n: r.meta.changes });
  }
  return null;
}
