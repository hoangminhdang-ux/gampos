// Quản lý kinh doanh: chốt két, nguyên liệu, công thức, kho, mua hàng, chi phí, lãi lỗ, thiết bị, phân tích bán hàng
import { staffRoute } from './staff.js';
import { buyRoute } from './buy.js';
import { khoRoute, stockSoft, nextCodes } from './kho.js';
import { vatSplit } from './vat.js';
// Bill đặt phòng / cho thuê (bảng orders o): tiền thuê tháng, hoặc mọi dòng đều là đặt phòng hay món nhóm dịch vụ. Dùng ở P&L và để Đơn hàng chỉ hiện bill ăn uống
// Bill đồ ăn uống (không phải đặt phòng, thuê tháng): kết ca chỉ tính các bill này
const FNB = "o.ch NOT IN ('booking', 'lease') AND NOT (json_array_length(o.lines) > 0 AND NOT EXISTS (SELECT 1 FROM json_each(o.lines) l WHERE l.value ->> 'book' IS NULL AND (l.value ->> 'item' IS NULL OR l.value ->> 'item' NOT IN (SELECT i.id FROM items i JOIN cats c ON c.id = i.cat WHERE c.service = 1))))";
// Bill đặt phòng, thuê tháng bán thật trong ca (o.at trong ca): đặt phòng cũ nhập bù (ghi lùi ngày) không tính vào két
const RENT = "NOT (" + FNB + ") AND o.at > ?2";
export const BK_SQL = "o.ch = 'lease' OR (json_array_length(o.lines) > 0 AND NOT EXISTS (SELECT 1 FROM json_each(o.lines) l WHERE l.value ->> 'book' IS NULL AND (l.value ->> 'item' IS NULL OR l.value ->> 'item' NOT IN (SELECT i.id FROM items i JOIN cats c ON c.id = i.cat WHERE c.service = 1))))";
const MONTH = /^\d{4}-(0[1-9]|1[0-2])$/, HOW = ['till', 'bank', 'cash'], R = Math.round;

// Phí quản lý: franchise trả công ty mẹ theo rule ghi trong companies.mfee của franchise (fix: đ/tháng; pct: % doanh thu; tier: % bậc thang theo doanh thu tháng). base 'net' = sau VAT, 'gross' = tổng khách trả (gồm cả cho thuê, đặt phòng)
export const feeOf = (r, base, m = '') => { if (r?.from && m && m < r.from) return 0; /* from: tháng bắt đầu tính, trước đó không thu */ if (!r || (!(base > 0) && r.kind !== 'fix')) return 0; if (r.kind === 'fix') return +r.value || 0; if (r.kind === 'pct') return (base * (+r.value || 0)) / 100; const t = [...(r.tiers || [])].sort((a, b) => (+a.from || 0) - (+b.from || 0)).filter((x) => (+x.from || 0) <= base).pop(); return t ? (base * (+t.pct || 0)) / 100 : 0; };
export const feeRules = async (DB) => { const out = {}; for (const r of (await DB.prepare("SELECT id, mfee FROM companies WHERE hq = 0 AND mfee <> ''").all()).results) try { out[r.id] = JSON.parse(r.mfee); } catch {} return out; };
export const feeText = (r) => (r.kind === 'tier' ? (r.tiers || []).map((t) => `${t.pct}%${t.from ? ' từ ' + t.from.toLocaleString('vi-VN') : ''}`).join(' · ') : r.kind === 'pct' ? r.value + '%' : r.value.toLocaleString('vi-VN') + 'đ/tháng') + (r.kind === 'fix' ? '' : r.base === 'gross' ? ' doanh thu gộp' : ' doanh thu thuần');
// Doanh thu từng quán của một tháng (net = tổng khách trả, vat = thuế trong đó) → phí của từng franchise, chia cho các quán của nó theo doanh thu
export async function feeMonth(DB, m, stores, rules) {
  const { results } = await DB.prepare("SELECT o.store, SUM(o.total) net, SUM(COALESCE(o.vat, 0)) vat FROM orders o WHERE o.day BETWEEN ?1 AND ?2 AND o.refund_at IS NULL AND NOT (" + BK_SQL + ") GROUP BY 1").bind(m + '-01', m + '-31').all(); // phí quản lý chỉ tính trên đồ ăn, uống: nhượng quyền không gồm cho thuê
  const out = {};
  for (const [pc, r] of Object.entries(rules)) {
    const ps = stores.filter((s) => s.company === pc), bs = (s) => { const v = results.find((y) => y.store === s.id); return v ? v.net - (r.base === 'gross' ? 0 : v.vat) : 0; }, base = R(ps.reduce((n, s) => n + bs(s), 0)), fee = R(feeOf(r, base, m));
    out[pc] = { base, fee, rule: r, split: Object.fromEntries(ps.map((s) => [s.id, base ? R((fee * bs(s)) / base) : R(fee / (ps.length || 1))])) };
  }
  return out;
}
export const FEE_VAT = 10; // % thuế GTGT dịch vụ quản lý (không phải thuế đồ ăn uống)

// Tiền mặt phải có trong két từ lần chốt trước tới lúc now
async function drawer(DB, store, now, dayStart) {
  const last = await DB.prepare('SELECT at, keep, by FROM tills WHERE store = ? ORDER BY at DESC LIMIT 1').bind(store).first();
  let shift = await DB.prepare('SELECT * FROM till_opens WHERE store = ? AND till IS NULL ORDER BY at DESC LIMIT 1').bind(store).first();
  if (shift && last && shift.at <= last.at) shift = null; // ca cũ hơn lần kết ca gần nhất thì bỏ qua
  const from = shift ? shift.at : last ? last.at : dayStart; // có ca đang mở thì tính từ lúc mở ca, vì lúc đó đã đếm két
  const n = (s) => DB.prepare(s).bind(store, from, now);
  const [a, b, c, d] = await DB.batch([n(`SELECT COALESCE(SUM(o.total - o.deposit), 0) n FROM orders o WHERE o.store = ?1 AND o.mode = 'cash' AND o.received > ?2 AND o.received <= ?3 AND COALESCE(o.refund_how, '') <> 'void' AND ((${FNB}) OR (${RENT}))`), /* tiền mặt vào két: bill đồ ăn uống + bill đặt phòng bán thật trong ca (trừ phần đã cọc); đặt phòng cũ nhập bù hôm nay không vào két */ n(`SELECT COALESCE(SUM(o.total), 0) n FROM orders o WHERE o.store = ?1 AND o.refund_how = 'cash' AND o.refund_at > ?2 AND o.refund_at <= ?3 AND ${FNB}`), n("SELECT COALESCE(SUM(amount), 0) n FROM expenses WHERE store = ?1 AND how = 'till' AND at > ?2 AND at <= ?3"), n("SELECT COALESCE(SUM(total), 0) n FROM buys WHERE store = ?1 AND how = 'till' AND paid_at > ?2 AND paid_at <= ?3")].map((x) => x));
  return { last, shift, from, sales: a.results[0].n, backs: b.results[0].n, outs: c.results[0].n + d.results[0].n };
}
// Bảng tổng của một ca: số đơn, doanh thu theo cách trả và theo kênh, giảm giá, hoàn tiền
async function shiftSum(DB, store, from, now) {
  const n = (s) => DB.prepare(s).bind(store, from, now);
  const [m, c, r, it, ou, rf, dl, st] = await DB.batch([n(`SELECT o.mode, COUNT(*) n, COALESCE(SUM(o.total), 0) t, COALESCE(SUM(o.discount), 0) d FROM orders o WHERE o.store = ?1 AND o.received > ?2 AND o.received <= ?3 AND o.refund_at IS NULL AND ${FNB} GROUP BY o.mode`),
    n(`SELECT COALESCE(c.name, MAX(o.ch_name)) name, COUNT(*) n, COALESCE(SUM(o.total), 0) t FROM orders o LEFT JOIN channels c ON c.id = o.ch WHERE o.store = ?1 AND o.received > ?2 AND o.received <= ?3 AND o.refund_at IS NULL AND ${FNB} GROUP BY o.ch ORDER BY t DESC`),
    n(`SELECT COUNT(*) n, COALESCE(SUM(o.total), 0) t FROM orders o WHERE o.store = ?1 AND o.refund_at > ?2 AND o.refund_at <= ?3 AND ${FNB}`),
    n(`SELECT TRIM(json_extract(l.value, '$.name') || CASE WHEN COALESCE(json_extract(l.value, '$.size'), '') <> '' THEN ' (' || json_extract(l.value, '$.size') || ')' ELSE '' END) name, SUM(json_extract(l.value, '$.qty')) n, SUM(json_extract(l.value, '$.sum')) t FROM orders o, json_each(o.lines) l WHERE o.store = ?1 AND o.received > ?2 AND o.received <= ?3 AND o.refund_at IS NULL AND ${FNB} GROUP BY 1 ORDER BY n DESC, name`),
    n("SELECT at, cat what, amount t, note, by FROM expenses WHERE store = ?1 AND how = 'till' AND at > ?2 AND at <= ?3 UNION ALL SELECT b.paid_at, 'Trả ' || COALESCE(NULLIF(p.short, ''), p.name, 'nhà cung cấp'), b.total, b.note, COALESCE(b.paid_by, b.by) FROM buys b LEFT JOIN sups p ON p.id = b.sup WHERE b.store = ?1 AND b.how = 'till' AND b.paid_at > ?2 AND b.paid_at <= ?3 ORDER BY 1"),
    n('SELECT no, refund_at at, total t, refund_how how, refund_why why, refund_by by FROM orders WHERE store = ?1 AND refund_at > ?2 AND refund_at <= ?3 ORDER BY refund_at'),
    n('SELECT no, del_at at, total t, del_why why, del_by by FROM trash WHERE store = ?1 AND del_at > ?2 AND del_at <= ?3 ORDER BY del_at'),
    n("SELECT u.name, MIN(c.t_in) t_in, MAX(COALESCE(c.t_out, 0)) t_out, SUM(MIN(COALESCE(c.t_out, ?3), ?3) - MAX(c.t_in, ?2)) ms FROM clock c JOIN users u ON u.id = c.uid WHERE c.store = ?1 AND c.t_in < ?3 AND (c.t_out > ?2 OR (c.t_out IS NULL AND c.t_in > ?3 - 57600000)) GROUP BY u.id ORDER BY MIN(c.t_in)")]);
  // Đặt phòng, thuê tháng thu trong ca: khối riêng, không trộn với đồ ăn uống
  const rm = (await n(`SELECT o.mode, COUNT(*) n, COALESCE(SUM(o.total), 0) t, COALESCE(SUM(o.deposit), 0) dep FROM orders o WHERE o.store = ?1 AND o.received > ?2 AND o.received <= ?3 AND o.refund_at IS NULL AND ${RENT} GROUP BY o.mode`).all()).results;
  const rent = { orders: rm.reduce((a, x) => a + x.n, 0), total: rm.reduce((a, x) => a + x.t, 0), deposit: rm.reduce((a, x) => a + x.dep, 0), modes: Object.fromEntries(rm.map((x) => [x.mode, { n: x.n, t: x.t }])) };
  const modes = Object.fromEntries(m.results.map((x) => [x.mode, { n: x.n, t: x.t }]));
  return { rent, orders: m.results.reduce((a, x) => a + x.n, 0), total: m.results.reduce((a, x) => a + x.t, 0), discount: m.results.reduce((a, x) => a + x.d, 0), modes, chans: c.results, refunds: r.results[0], items: it.results.map((x) => ({ name: x.name, n: R(x.n * 100) / 100, t: x.t })), outs: ou.results, backs: rf.results, dels: dl.results, staff: st.results.map((x) => ({ name: x.name, t_in: x.t_in, t_out: x.t_out || null, h: R(x.ms / 36e4) / 10 })) };
}

// Ghi chi phí cố định cho mọi tháng từ since tới tháng m (không quá tháng hiện tại): mỗi khoản một dòng expenses, id = <recur>-mYYYYMM, đã có hoặc đã xoá (skip) thì bỏ qua
async function recurUpTo(DB, m) {
  const nowM = new Date(Date.now() + 7 * 36e5).toISOString().slice(0, 7); if (m > nowM) m = nowM;
  const { results } = await DB.prepare("SELECT * FROM recurring WHERE active = 1 AND since <= ?1 AND (until = '' OR until >= since)").bind(m).all(); if (!results.length) return;
  const rows = [];
  for (const r of results) {
    const skip = new Set(JSON.parse(r.skip || '[]')); let y = +r.since.slice(0, 4), mo = +r.since.slice(5, 7);
    for (let k = 0; k < 60; k++) { const x = `${y}-${String(mo).padStart(2, '0')}`; if (x > m || (r.until && x > r.until)) break; if (!skip.has(x)) rows.push([r.id + '-m' + x.replace('-', ''), r.store, `${x}-${String(r.dom).padStart(2, '0')}`, r.cat, r.amount, r.how, r.note, r.by, Date.parse(`${x}-${String(r.dom).padStart(2, '0')}T09:00:00+07:00`), r.id, r.vat || 0]); mo++; if (mo > 12) { mo = 1; y++; } }
  }
  for (let i = 0; i < rows.length; i += 50) await DB.batch(rows.slice(i, i + 50).map((v) => DB.prepare('INSERT OR IGNORE INTO expenses (id, store, day, cat, amount, how, note, by, at, recur, vat) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)').bind(...v)));
}
export async function bizRoute(key, b, c, u, url, h) {
  const { env, body, json, bad, Stop, id, str, opt, vnd, list, can, need, only, DAY, dayOf } = h, DB = env.DB, now = Date.now(), today = dayOf(now), q = (k) => url.searchParams.get(k) || '';
  const num = (v, name = 'Số lượng', zero = true) => { if (typeof v !== 'number' || !Number.isFinite(v) || v < 0 || v > 1e9 || (!zero && !v)) throw bad(`${name} không hợp lệ`); return R(v * 1e4) / 1e4; };
  const date = (v) => { if (!DAY.test(v || '')) throw bad('Ngày không hợp lệ'); return v; }, month = () => { const m = q('month'); if (!MONTH.test(m)) throw bad('Tháng không hợp lệ'); return m; };
  const range = () => { const f = date(q('from')), t = date(q('to')); if (f > t) throw bad('Khoảng ngày không hợp lệ'); return [f, t]; };
  const mine = only(u), all = async () => (await DB.prepare('SELECT id, name, active, company FROM stores ORDER BY pos, name').all()).results.filter((s) => !mine || mine.includes(s.id)), sids = async () => { const l = (await all()).map((s) => s.id), a = q('store').split(',').filter(Boolean); return a.length ? l.filter((x) => a.includes(x)) : l; };
  const shop = async (v, none) => { if (!v && none) { if (mine) throw bad('Chọn cửa hàng'); return ''; } if (!(await all()).some((s) => s.id === id(v))) throw new Stop(403, 'Bạn không quản lý cửa hàng này'); return v; };
  const how = (v) => { if (!HOW.includes(v)) throw bad('Chọn cách trả tiền'); return v; };
  const onlyMine = async (table, rid) => { const r = await DB.prepare(`SELECT * FROM ${table} WHERE id = ?`).bind(id(rid)).first(); if (r && mine && !mine.includes(r.store)) throw new Stop(403, 'Bạn không quản lý cửa hàng này'); return r; };
  const IN = "(SELECT value FROM json_each(?))", done = () => json({ ok: true });
  // Dòng tiền của một công ty, một chỗ giữ tiền (bank / cash), trong khoảng ngày (a, z]. Trả các dòng [mã, số] và tổng; a trống là từ đầu
  const cashFlows = async (c, ids, kind, a, z) => {
    const W = 'day > ?1 AND day <= ?2', S = c.hq ? "(store = '' OR store IN (SELECT value FROM json_each(?3)))" : 'store IN (SELECT value FROM json_each(?3))', rows = [];
    const [sales, exps, pays, moves] = await DB.batch([DB.prepare(`SELECT mode, SUM(total) t, SUM(fee) fee FROM orders WHERE ${W} AND refund_at IS NULL AND store IN (SELECT value FROM json_each(?3)) GROUP BY mode`).bind(a, z, ids), DB.prepare(`SELECT how, SUM(amount) t FROM expenses WHERE ${W} AND ${S} GROUP BY how`).bind(a, z, ids), DB.prepare(`SELECT how, SUM(amount) t FROM payments WHERE ${W} AND ${S} GROUP BY how`).bind(a, z, ids), DB.prepare(`SELECT COALESCE(SUM(amount), 0) t FROM cash_marks WHERE kind = 'move' AND company = ?3 AND ${W}`).bind(a, z, c.id)]);
    const by = (l, k, v) => l.results.find((r) => r[k] === v)?.t || 0, mv = moves.results[0]?.t || 0;
    if (kind === 'cash') { rows.push(['sale_cash', by(sales, 'mode', 'cash')], ['move', -mv], ['exp', -(by(exps, 'how', 'till') + by(exps, 'how', 'cash'))], ['pay', -(by(pays, 'how', 'till') + by(pays, 'how', 'cash'))]); }
    else {
      const app = sales.results.find((r) => r.mode === 'app'); rows.push(['sale_bank', by(sales, 'mode', 'transfer')], ['sale_app', app ? app.t - (app.fee || 0) : 0], ['move', mv], ['exp', -by(exps, 'how', 'bank')], ['pay', -by(pays, 'how', 'bank')]);
      // Lương tháng M coi như trả ngày cuối tháng M; phí quản lý trụ sở nhận ngày cuối tháng chốt. Chỉ các tháng có ngày cuối nằm trong khoảng (tối đa 12)
      const months = []; for (let i = 0; i < 12; i++) { const d = new Date(Date.UTC(+z.slice(0, 4), +z.slice(5, 7) - i, 0)), last = d.toISOString().slice(0, 10); if (last > z) continue; if (a && last <= a) break; months.push(last.slice(0, 7)); }
      let pay = 0; for (const m of months) { const r = await staffRoute('GET /salary', '', '', { role: 'owner' }, new URL('https://x/?month=' + m + '&est=1'), { ...h, json: (y) => y }).catch(() => ({ rows: [] })); const every = JSON.parse(ids); pay += r.rows.filter((x) => (x.store ? every.includes(x.store) : String(x.company || '').split(',').includes(c.id))).reduce((n, x) => n + x.total, 0); }
      rows.push(['salary', -R(pay)]); if (c.hq && months.length) rows.push(['mfee', (await DB.prepare('SELECT COALESCE(SUM(fee + vat), 0) t FROM fees WHERE month IN (SELECT value FROM json_each(?1))').bind(JSON.stringify(months)).first()).t]);
    }
    return { rows, sum: R(rows.reduce((n, [, v]) => n + v, 0)) };
  };
  const kk = await khoRoute(key, b, c, u, url, h, { DB, num, date, range, shop, sids, all, done, now, mine }); if (kk) return kk;
  const costOK = can(u, 'cost') || can(u, 'price');
  const bk = await buyRoute(key, b, u, h, { all, shop, onlyMine, num, date, range, how, costOK, today, q, done }); if (bk) return bk;
  const peek = async () => can(u, 'money') || ((await DB.prepare("SELECT v FROM settings WHERE k = 'till_peek'").first())?.v ?? '1') === '1'; // xem trước số két phải có

  switch (key) {
    // ---- Chốt két: thu ngân đếm tiền trước, đếm xong mới biết lệch bao nhiêu ----
    case 'GET /till': { need(u, 'sell', 'money'); const s = await shop(q('store')), d = await drawer(DB, s, now, Date.parse(today + 'T00:00:00+07:00')), see = await peek(); return json({ last: d.last, outs: d.outs, peek: see, want: see && !d.shift && d.last ? d.last.keep + d.sales - d.backs - d.outs : null, shift: d.shift && { id: d.shift.id, by: d.shift.by, at: d.shift.at, open: d.shift.open } }); }
    // Báo cáo giữa ca: xem ca đang chạy, chưa đếm két
    case 'GET /tillnow': {
      need(u, 'sell', 'money'); const s = await shop(q('store')), t = await drawer(DB, s, now, Date.parse(today + 'T00:00:00+07:00'));
      const cash = await peek() ? { open: t.shift ? t.shift.open : t.last ? t.last.keep : 0, sales: t.sales, backs: t.backs, outs: t.outs } : { open: null }; // đếm mù: thu ngân không thấy phần két
      return json({ store: s, open_by: t.shift?.by || '', open_diff: t.shift?.diff || 0, from_at: t.from, at: now, ...cash, counted: null, sum: await shiftSum(DB, s, t.from, now) });
    }
    case 'POST /till': {
      need(u, 'sell', 'money'); const d = await body(), s = await shop(d.store), t = await drawer(DB, s, now, Date.parse(today + 'T00:00:00+07:00'));
      const open = t.shift ? t.shift.open : t.last ? t.last.keep : vnd(d.open, 'Tiền đầu ca'), counted = vnd(d.counted, 'Tiền đếm được'), keep = vnd(d.keep, 'Tiền để lại'), want = open + t.sales - t.backs - t.outs;
      if (keep > counted) throw bad('Tiền để lại nhiều hơn tiền đếm được');
      const sum = await shiftSum(DB, s, t.from, now), tid = id(d.id), by = opt(d.who, 60) || u.name, sh = t.shift;
      const r = await DB.prepare('INSERT INTO tills (id, store, day, from_at, at, open, sales, backs, outs, counted, keep, diff, note, by, shift, open_by, open_diff, sum) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?) ON CONFLICT(id) DO NOTHING').bind(tid, s, today, t.from, now, open, t.sales, t.backs, t.outs, counted, keep, counted - want, opt(d.note, 200), by, sh?.id || null, sh?.by || '', sh?.diff || 0, JSON.stringify(sum)).run();
      if (!r.meta.changes) throw new Stop(409, 'Đã chốt két rồi');
      if (sh) await DB.prepare('UPDATE till_opens SET till = ? WHERE id = ?').bind(tid, sh.id).run();
      return json({ id: tid, store: s, open, ...t, last: undefined, shift: undefined, from_at: t.from, at: now, want, counted, keep, diff: counted - want, by, open_by: sh?.by || '', open_diff: sh?.diff || 0, sum: JSON.stringify(sum) });
    }
    // Mở ca: thu ngân đếm két trước, máy mới so với số ca trước để lại (cộng tiền bán giữa hai ca nếu có)
    case 'POST /tillopen': {
      need(u, 'sell', 'money'); const d = await body(), s = await shop(d.store), t = await drawer(DB, s, now, Date.parse(today + 'T00:00:00+07:00'));
      if (t.shift) throw new Stop(409, `Ca của ${t.shift.by} đang mở, kết ca đó trước`);
      const counted = vnd(d.counted, 'Tiền đếm được'), want = t.last ? t.last.keep + t.sales - t.backs - t.outs : null, diff = want === null ? 0 : counted - want, by = opt(d.who, 60) || u.name;
      const r = await DB.prepare('INSERT INTO till_opens (id, store, day, at, by, open, want, diff, note) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?) ON CONFLICT(id) DO NOTHING').bind(id(d.id), s, today, now, by, counted, want, diff, opt(d.note, 200)).run();
      if (!r.meta.changes) throw new Stop(409, 'Đã mở ca rồi');
      return json({ id: d.id, by, at: now, open: counted, want, diff });
    }
    case 'DELETE /tills': { // Chủ/Quản lý xoá một lần kết ca ghi nhầm (kết ca thử, gom nhầm dữ liệu cũ). Ca mở của lần đó cũng xoá để không mở lại; bill không đụng
      if (u.role !== 'owner') throw new Stop(403, 'Chỉ Quản lý xoá được kết ca'); const tid = id(b), row = await DB.prepare('SELECT id, store, at FROM tills WHERE id = ?').bind(tid).first(); if (!row) throw new Stop(404, 'Không thấy lần kết ca này');
      await DB.batch([DB.prepare('DELETE FROM till_opens WHERE till = ?').bind(tid), DB.prepare('DELETE FROM tills WHERE id = ?').bind(tid)]); return json({ ok: true });
    }
    case 'GET /tills': { need(u, 'money'); const [f, t] = range(); const ids = JSON.stringify(await sids()); return json({ rows: (await DB.prepare(`SELECT * FROM tills WHERE day BETWEEN ? AND ? AND store IN ${IN} ORDER BY at DESC`).bind(f, t, ids).all()).results, open: (await DB.prepare(`SELECT s.* FROM till_opens s WHERE s.till IS NULL AND s.store IN ${IN} AND s.at > COALESCE((SELECT MAX(at) FROM tills WHERE store = s.store), 0) ORDER BY s.at DESC`).bind(ids).all()).results }); }
    // ---- Nguyên liệu, nhà cung cấp, công thức ----
    case 'GET /biz': {
      need(u, 'stock', 'menu', 'money');
      const [ings, sups] = await DB.batch(['SELECT id, code, name, kind, unit, pack, pack_name, cost, priced, low, sup FROM ings WHERE gone = 0 ORDER BY name', 'SELECT id, name, phone, note, short, tax, address, contact, email, bank_bin, bank_acc, bank_name FROM sups WHERE gone = 0 ORDER BY name'].map((s) => DB.prepare(s)));
      return json({ ings: ings.results.map((i) => (costOK ? i : { ...i, cost: undefined })), sups: sups.results });
    }
    case 'POST /ingimport': {
      need(u, 'catalog'); const rows = list((await body()).rows, 500, (r) => ({ id: crypto.randomUUID(), name: str(r.name, 60, 'Tên nguyên liệu'), kind: r.kind === 'pack' ? 'pack' : 'food', unit: ['g', 'ml', 'cái'].includes(r.unit) ? r.unit : (() => { throw bad('Chọn đơn vị'); })(), pack: num(r.pack, 'Số lượng trong một gói', false), cost: num(r.price, 'Giá') / r.pack }));
      const low = (s) => s.toLocaleLowerCase('vi'), have = new Set((await DB.prepare('SELECT name FROM ings WHERE gone = 0').all()).results.map((x) => low(x.name))), add = rows.filter((r) => !have.has(low(r.name)) && have.add(low(r.name)));
      const codes = { food: await nextCodes(DB, 'food', add.filter((r) => r.kind === 'food').length), pack: await nextCodes(DB, 'pack', add.filter((r) => r.kind === 'pack').length) };
      if (add.length) await DB.batch(add.flatMap((r) => [DB.prepare('INSERT INTO ings (id, name, kind, unit, pack, cost, priced, code) VALUES (?, ?, ?, ?, ?, ?, 1, ?)').bind(r.id, r.name, r.kind, r.unit, r.pack, r.cost, codes[r.kind].shift()), DB.prepare("INSERT INTO ing_prices (ing, price, from_at, in_price, in_unit, by, at) VALUES (?, ?, ?, ?, '', ?, ?)").bind(r.id, r.cost, now, r.cost * r.pack, u.name, now)]));
      return json({ added: add.length });
    }
    case 'PUT /sups': {
      need(u, 'stock'); const d = await body(), bin = opt(d.bank_bin, 6), acc = opt(d.bank_acc, 30).replace(/\s/g, ''), tax = opt(d.tax, 20).replace(/\s/g, ''), email = opt(d.email, 80).trim();
      if ((bin || acc) && (!/^\d{6}$/.test(bin) || !/^[A-Za-z0-9]{4,19}$/.test(acc))) throw bad('Chọn ngân hàng và nhập đúng số tài khoản'); if (tax && !/^\d{10}(-\d{3})?$/.test(tax)) throw bad('Mã số thuế gồm 10 số, chi nhánh thêm -3 số'); if (email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) throw bad('Email không đúng');
      await DB.prepare('INSERT INTO sups (id, name, phone, note, short, tax, address, contact, email, bank_bin, bank_acc, bank_name) VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?9, ?10, ?11, ?12) ON CONFLICT(id) DO UPDATE SET name = ?2, phone = ?3, note = ?4, short = ?5, tax = ?6, address = ?7, contact = ?8, email = ?9, bank_bin = ?10, bank_acc = ?11, bank_name = ?12').bind(id(b), str(d.name, 200, 'Tên nhà cung cấp'), opt(d.phone, 20), opt(d.note, 200), opt(d.short, 20).trim(), tax, opt(d.address, 200), opt(d.contact, 60), email, bin, acc, opt(d.bank_name, 60)).run(); return done();
    }
    case 'DELETE /sups': { need(u, 'stock'); await DB.prepare('UPDATE sups SET gone = 1 WHERE id = ?').bind(id(b)).run(); return done(); }
    // ---- Kho ----
    case 'GET /stock': { need(u, 'stock'); await stockSoft(DB, null); return json({ rows: (await DB.prepare('SELECT store, ing, SUM(qty) qty FROM ledger WHERE store IN (SELECT value FROM json_each(?1)) GROUP BY store, ing').bind(JSON.stringify((await all()).map((s) => s.id))).all()).results }); }
    // Còn đủ bán mấy ngày: tồn chia cho mức dùng trung bình một ngày (bán ra, tối đa 14 ngày gần nhất). known: mã đã có số đầu kỳ hoặc đã kiểm kê, chưa có thì con số tồn không tin được
    case 'GET /stockdays': {
      need(u, 'stock'); await stockSoft(DB, null); const ok = JSON.stringify(await sids()), from = now - 14 * 864e5;
      const [bal, cnt, first] = await DB.batch([DB.prepare("SELECT store, ing, SUM(qty) qty, MAX(kind = 'OPENING') op, -SUM(CASE WHEN at > ?2 AND kind IN ('SALE', 'PRODUCE_OUT') THEN qty ELSE 0 END) used FROM ledger WHERE store IN (SELECT value FROM json_each(?1)) GROUP BY store, ing").bind(ok, from),
        DB.prepare("SELECT DISTINCT c.store, l.ing FROM counts c JOIN count_lines l ON l.cid = c.id WHERE c.st = 'done' AND l.ok = 1 AND c.store IN (SELECT value FROM json_each(?1))").bind(ok),
        DB.prepare("SELECT store, MIN(at) at FROM ledger WHERE kind = 'SALE' AND at > ?2 AND store IN (SELECT value FROM json_each(?1)) GROUP BY store").bind(ok, from)]);
      const seen = new Set(cnt.results.map((r) => r.store + '|' + r.ing)), span = new Map(first.results.map((r) => [r.store, Math.max(1, (now - r.at) / 864e5)]));
      return json({ rows: bal.results.map((r) => { const per = Math.max(0, r.used) / (span.get(r.store) || 14); return { store: r.store, ing: r.ing, qty: R(r.qty * 1e4) / 1e4, known: !!r.op || seen.has(r.store + '|' + r.ing), left: per > 0 ? Math.max(0, r.qty / per) : null }; }) });
    }
    // ---- Mua hàng: xem src/buy.js ----
    // ---- Chi phí ----
    // Chi phí cố định: mỗi tháng (tới tháng hiện tại) ghi một dòng expenses cho từng khoản đang bật, id = <recur>-mYYYYMM. Tháng đã xoá tay nằm trong skip, không ghi lại
    case 'GET /recurring': { need(u, 'money'); return json({ rows: (await DB.prepare("SELECT * FROM recurring WHERE store IN (SELECT value FROM json_each(?1)) OR (store = '' AND ?2 = 1) ORDER BY active DESC, store, cat").bind(JSON.stringify((await all()).map((s) => s.id)), mine ? 0 : 1).all()).results.map((r) => ({ ...r, skip: JSON.parse(r.skip) })) }); }
    case 'PUT /recurring': {
      need(u, 'money'); const d = await body(); await onlyMine('recurring', b); const a = vnd(d.amount, 'Số tiền'); if (!a) throw bad('Nhập số tiền'); const xv = vnd(d.vat || 0, 'VAT'); if (xv < 0 || xv > a) throw bad('VAT phải nhỏ hơn số tiền');
      const since = String(d.since || today.slice(0, 7)); if (!MONTH.test(since)) throw bad('Tháng bắt đầu không hợp lệ'); const until = d.until ? String(d.until) : ''; if (until && (!MONTH.test(until) || until < since)) throw bad('Tháng kết thúc không hợp lệ');
      const dom = Math.min(28, Math.max(1, Number(d.dom) || 1));
      await DB.prepare('INSERT INTO recurring (id, store, cat, amount, how, note, dom, since, until, active, by, at, vat) VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?9, ?10, ?11, ?12, ?13) ON CONFLICT(id) DO UPDATE SET store = ?2, cat = ?3, amount = ?4, how = ?5, note = ?6, dom = ?7, since = ?8, until = ?9, active = ?10, vat = ?13').bind(id(b), await shop(d.store, true), str(d.cat, 40, 'Loại chi phí'), a, how(d.how === 'till' ? 'cash' : d.how), opt(d.note, 200), dom, since, until, d.active === false ? 0 : 1, u.name, now, xv).run();
      await recurUpTo(DB, today.slice(0, 7)); return done();
    }
    case 'DELETE /recurring': { need(u, 'money'); await onlyMine('recurring', b); await DB.prepare('DELETE FROM recurring WHERE id = ?').bind(b).run(); return done(); } // dòng đã ghi vào expenses giữ nguyên
    case 'GET /expenses': { need(u, 'money'); const m = month(); await recurUpTo(DB, m); return json({ rows: (await DB.prepare("SELECT * FROM expenses WHERE day BETWEEN ?1 AND ?2 AND (store IN (SELECT value FROM json_each(?3)) OR (store = '' AND ?4 = 1)) ORDER BY day DESC, at DESC").bind(m + '-01', m + '-31', JSON.stringify((await all()).map((s) => s.id)), mine ? 0 : 1).all()).results }); }
    case 'PUT /expenses': {
      const d = await body(), old = await onlyMine('expenses', b); if (!can(u, 'money')) { need(u, 'sell'); if (d.how !== 'till' || old) throw new Stop(403, 'Vai trò của bạn không có quyền này'); d.day = today; } // thu ngân chỉ ghi được tiền vừa lấy từ két của quán mình
      d.day ||= today; const a = vnd(d.amount, 'Số tiền'); if (!a) throw bad('Nhập số tiền'); const xv = vnd(d.vat || 0, 'VAT'); if (xv < 0 || xv > a) throw bad('VAT phải nhỏ hơn số tiền');
      await DB.prepare('INSERT INTO expenses (id, store, day, cat, amount, how, note, by, at, vat) VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?9, ?10) ON CONFLICT(id) DO UPDATE SET store = ?2, day = ?3, cat = ?4, amount = ?5, how = ?6, note = ?7, vat = ?10').bind(id(b), await shop(d.store, d.how !== 'till' && can(u, 'money')), date(d.day), str(d.cat, 40, 'Loại chi phí'), a, how(d.how), opt(d.note, 200), u.name, now, xv).run(); return done();
    }
    // Đổi tên loại chi phí: cập nhật luôn các khoản đã ghi và khoản cố định. Danh sách loại nằm ở settings exp_whys (Admin sửa qua PUT /config)
    case 'POST /expcat': { need(u, 'settings'); const d = await body(), a = str(d.from, 40, 'Loại cũ'), z = str(d.to, 40, 'Loại mới'); if (a !== z) await DB.batch([DB.prepare('UPDATE expenses SET cat = ?2 WHERE cat = ?1').bind(a, z), DB.prepare('UPDATE recurring SET cat = ?2 WHERE cat = ?1').bind(a, z)]); return done(); }
    case 'DELETE /expenses': { need(u, 'money'); const x = await onlyMine('expenses', b); if (x?.recur) await DB.prepare("UPDATE recurring SET skip = json_insert(skip, '$[#]', ?2) WHERE id = ?1 AND NOT EXISTS (SELECT 1 FROM json_each(skip) WHERE value = ?2)").bind(x.recur, x.day.slice(0, 7)).run(); await DB.prepare('DELETE FROM expenses WHERE id = ?').bind(b).run(); return done(); } // xoá dòng cố định của tháng nào thì tháng đó không ghi lại
    // ---- Lãi lỗ một tháng, theo quán. Giá vốn = món đã bán x công thức x giá nguyên liệu hiện tại ----
    // Giá vốn lấy từ sale_costs (chép lúc bán theo công thức và giá có hiệu lực lúc đó). Dòng thiếu công thức/giá tách riêng, không tính như 0đ
    // Tổng chi tiêu tháng theo cửa hàng: mua hàng (đơn đã nhận), chi phí (theo loại), lương (bảng lương). Cho trang Chi tiêu
    case 'GET /spend': {
      need(u, 'money'); const m = month(), a = m + '-01', z = m + '-31', shops = await all(), ok = JSON.stringify(shops.map((s) => s.id)); await recurUpTo(DB, m);
      const [[buys, exp], pay] = await Promise.all([DB.batch([
        DB.prepare("SELECT i.store, COUNT(*) n, SUM(i.total) t, (SELECT SUM(x.total - x.paid) FROM invoices x WHERE x.paid < x.total AND x.store = i.store AND NOT EXISTS (SELECT 1 FROM expenses e WHERE e.id = x.id)) owe, (SELECT SUM(p.amount) FROM payments p WHERE p.store = i.store AND p.day BETWEEN ?1 AND ?2) paid FROM invoices i WHERE i.day BETWEEN ?1 AND ?2 AND i.store IN (SELECT value FROM json_each(?3)) AND NOT EXISTS (SELECT 1 FROM expenses e WHERE e.id = i.id) GROUP BY i.store").bind(a, z, ok),
        DB.prepare("SELECT store, cat, COUNT(*) n, SUM(amount) t, SUM(recur <> '') fixed FROM expenses WHERE day BETWEEN ?1 AND ?2 AND (store = '' OR store IN (SELECT value FROM json_each(?3))) GROUP BY store, cat").bind(a, z, ok)]),
        staffRoute('GET /salary', '', '', { role: 'owner' }, new URL('https://x/?month=' + m), { ...h, json: (y) => y }).catch(() => ({ rows: [] }))]);
      return json({ buys: buys.results, exp: exp.results, pay: pay.rows.map((r) => ({ store: r.store || '', company: r.company || '', total: r.total })) });
    }
    case 'GET /profit': {
      need(u, 'money'); const m = month(), br = q('brand'), BW = br ? ' AND o.brand = ?4' : '', bp = br ? [br] : [], a = m + '-01', z = m + '-31', shops = await all(), ok = JSON.stringify(shops.map((s) => s.id)), A = Date.parse(a + 'T00:00:00+07:00'), Z = Date.parse(dayOf(Date.parse(z.slice(0, 8) + '28T00:00:00+07:00') + 5 * 864e5).slice(0, 7) + '-01T00:00:00+07:00');
      await stockSoft(DB, null); await recurUpTo(DB, m);
      const [[sales, cogs, allNet, waste, exp], pay] = await Promise.all([DB.batch([
        DB.prepare("SELECT o.store, SUM(o.total) net, SUM(o.discount) off, COUNT(*) n, SUM(o.fee - o.fee_vat) fee FROM orders o WHERE o.day BETWEEN ?1 AND ?2 AND o.refund_at IS NULL AND o.store IN (SELECT value FROM json_each(?3))" + BW + " GROUP BY o.store").bind(a, z, ok, ...bp),
        DB.prepare("SELECT o.store, SUM(CASE WHEN sc.st = 'ok' THEN sc.ing_cost ELSE 0 END) food, SUM(CASE WHEN sc.st = 'ok' THEN sc.pack_cost ELSE 0 END) pack, SUM(CASE WHEN sc.st = 'ok' THEN l.value ->> 'sum' ELSE 0 END) known, SUM(l.value ->> 'sum') lines, SUM(sc.st IS NULL) nostock, SUM(sc.st IS NOT NULL AND sc.st <> 'ok') miss FROM orders o, json_each(o.lines) l LEFT JOIN sale_costs sc ON sc.oid = o.id AND sc.line = CAST(l.key AS INTEGER) WHERE o.day BETWEEN ?1 AND ?2 AND o.refund_at IS NULL AND o.store IN (SELECT value FROM json_each(?3))" + BW + " GROUP BY o.store").bind(a, z, ok, ...bp),
        DB.prepare("SELECT o.store, SUM(o.total) net FROM orders o WHERE o.day BETWEEN ?1 AND ?2 AND o.refund_at IS NULL AND o.store IN (SELECT value FROM json_each(?3)) GROUP BY o.store").bind(a, z, ok),
        DB.prepare("SELECT store, -SUM(qty * cost) n, SUM(cost IS NULL) nocost FROM ledger WHERE kind IN ('WASTE', 'TEST', 'INTERNAL') AND at >= ?1 AND at < ?2 GROUP BY store").bind(A, Z),
        DB.prepare('SELECT store, cat, SUM(amount - vat) n FROM expenses WHERE day BETWEEN ?1 AND ?2 GROUP BY store, cat ORDER BY n DESC').bind(a, z)]), // chi phí chưa VAT, như giá vốn và hoa hồng app
        staffRoute('GET /salary', '', '', { role: 'owner' }, new URL('https://x/?month=' + m + '&est=1'), { ...h, json: (x) => x })]); // lương tạm tính theo ca đã xếp khi chưa chấm công
      const one = (s) => {
        const v = sales.results.find((r) => r.store === s), c = cogs.results.find((r) => r.store === s), tot = allNet.results.find((r) => r.store === s)?.net || 0, share = br ? (tot ? (v?.net || 0) / tot : 0) : 1; // thương hiệu: chi phí của bếp chia theo tỷ lệ doanh thu
        return { store: s, net: v?.net || 0, off: v?.off || 0, n: v?.n || 0, fee: R(v?.fee || 0), food: costOK ? R(c?.food || 0) : null, pack: costOK ? R(c?.pack || 0) : null, waste: R((waste.results.find((r) => r.store === s)?.n || 0) * share), pay: R(pay.rows.filter((r) => (r.store || '') === s).reduce((n, r) => n + r.total, 0) * share), exp: exp.results.filter((r) => r.store === s).map(({ cat, n }) => ({ cat, n: R(n * share) })), share, known: c?.known || 0, lines: c?.lines || 0, miss: c?.miss || 0, nostock: c?.nostock || 0 };
      };
      return json({ rows: [...shops.map((s) => ({ name: s.name, ...one(s.id) })), ...(mine ? [] : [{ name: '', ...one('') }])] });
    }
    // P&L 12 tháng (cột là tháng, tới tháng chọn): doanh thu gộp, giảm giá, giá vốn (nguyên liệu, VAT, bao bì), phí sàn, quảng cáo, lương, chi phí khác. store= lọc một quán; không có thì mọi quán + văn phòng
    // ---- Phí quản lý: danh sách 12 tháng của một franchise (tạm tính + đã chốt). Chốt tháng: ghi phí vào Chi phí của franchise (chia theo quán), bên công ty mẹ là khoản thu ----
    case 'GET /fees': {
      need(u, 'money'); if (mine) throw new Stop(403, 'Chỉ quản lý công ty xem được'); const m = month(), rules = await feeRules(DB), every = await all(), hq = await DB.prepare('SELECT id, name FROM companies WHERE hq = 1').first();
      const months = []; for (let i = 11; i >= 0; i--) { const d = new Date(Date.UTC(+m.slice(0, 4), +m.slice(5, 7) - 1 - i, 1)); months.push(d.toISOString().slice(0, 7)); }
      const done = (await DB.prepare('SELECT * FROM fees WHERE month BETWEEN ?1 AND ?2').bind(months[0], m).all()).results, cos = (await DB.prepare('SELECT id, name FROM companies WHERE hq = 0').all()).results.filter((c) => rules[c.id]);
      const rows = [];
      for (const x of months) { const f = await feeMonth(DB, x, every, rules); for (const c of cos) { const d = done.find((y) => y.month === x && y.payer === c.id), v = f[c.id]; if (!d && rules[c.id].from && x < rules[c.id].from) continue; rows.push({ month: x, payer: c.id, name: c.name, base: d ? d.base : v.base, rule: d ? d.rule : feeText(v.rule), fee: d ? d.fee : v.fee, vat: d ? d.vat : R((v.fee * FEE_VAT) / 100), id: d?.id || '', inv: d?.inv || '', by: d?.by || '', at: d?.at || 0 }); } }
      return json({ hq: hq?.name || '', rows, vat_pct: FEE_VAT });
    }
    case 'POST /fees': { // chốt một tháng của một franchise
      need(u, 'money'); if (mine) throw new Stop(403, 'Chỉ quản lý công ty chốt được'); const d = await body(), m = d.month; if (!MONTH.test(m || '') || m > today.slice(0, 7)) throw bad('Tháng không hợp lệ');
      const rules = await feeRules(DB), pc = id(d.payer), r = rules[pc]; if (!r) throw bad('Công ty này chưa đặt phí quản lý'); if (r.from && m < r.from) throw bad('Tháng này chưa bắt đầu tính phí quản lý'); const hq = await DB.prepare('SELECT id, name FROM companies WHERE hq = 1').first(); if (!hq) throw bad('Chưa có công ty mẹ');
      if (await DB.prepare('SELECT 1 FROM fees WHERE month = ? AND payer = ?').bind(m, pc).first()) throw bad('Tháng này đã chốt');
      const every = await all(), f = (await feeMonth(DB, m, every, rules))[pc], vat = R((f.fee * FEE_VAT) / 100), fid = crypto.randomUUID(), inv = opt(d.inv, 40), day = m + '-' + String(new Date(Date.UTC(+m.slice(0, 4), +m.slice(5, 7), 0)).getUTCDate()).padStart(2, '0');
      const exps = Object.entries(f.split).filter(([, v]) => v > 0).map(([sid, v]) => ({ id: crypto.randomUUID(), store: sid, amount: R(v + (v * FEE_VAT) / 100), vat: R((v * FEE_VAT) / 100) }));
      await DB.batch([DB.prepare('INSERT INTO fees (id, month, payer, payee, base, rule, fee, vat, inv, exp, by, at) VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?9, ?10, ?11, ?12)').bind(fid, m, pc, hq.id, f.base, feeText(r), f.fee, vat, inv, JSON.stringify(exps.map((e) => e.id)), u.name, now),
        ...exps.map((e) => DB.prepare('INSERT INTO expenses (id, store, day, cat, amount, how, note, by, at, vat) VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?9, ?10)').bind(e.id, e.store, day, 'Phí quản lý', e.amount, 'bank', `Phí quản lý T${+m.slice(5)}/${m.slice(0, 4)} trả ${hq.name}${inv ? ' · HĐ ' + inv : ''}`, u.name, now, e.vat))]);
      return json({ ok: true, id: fid, fee: f.fee, vat });
    }
    case 'PUT /fees': { need(u, 'money'); const d = await body(), inv = opt(d.inv, 40), f = await DB.prepare('SELECT * FROM fees WHERE id = ?').bind(id(b)).first(); if (!f) throw bad('Không thấy'); await DB.batch([DB.prepare('UPDATE fees SET inv = ?2 WHERE id = ?1').bind(f.id, inv), DB.prepare("UPDATE expenses SET note = ?2 WHERE id IN (SELECT value FROM json_each(?1))").bind(f.exp, `Phí quản lý T${+f.month.slice(5)}/${f.month.slice(0, 4)}${inv ? ' · HĐ ' + inv : ''}`)]); return done(); } // ghi số hoá đơn VAT
    case 'DELETE /fees': { need(u, 'money'); if (mine) throw new Stop(403, 'Chỉ quản lý công ty làm được'); const f = await DB.prepare('SELECT * FROM fees WHERE id = ?').bind(id(b)).first(); if (!f) throw bad('Không thấy'); await DB.batch([DB.prepare('DELETE FROM expenses WHERE id IN (SELECT value FROM json_each(?1))').bind(f.exp), DB.prepare('DELETE FROM fees WHERE id = ?').bind(f.id)]); return done(); } // huỷ chốt: xoá luôn khoản chi đã ghi
    case 'GET /pnl': {
      need(u, 'money'); const m = month(), st = q('store'), br = q('brand'), co = q('company'), every = await all(), shops = every.filter((s) => !co || s.company === co), ids = st ? shops.filter((s) => s.id === st).map((s) => s.id) : shops.map((s) => s.id), ok = JSON.stringify(ids);
      if (st && !ids.length) throw new Stop(403, 'Bạn không quản lý cửa hàng này');
      // Phí quản lý: công ty nhánh trả cho trụ sở theo mfee của trụ sở (cố định / % / bậc thang trên doanh thu thuần hoặc gộp của các quán nhánh). Quán nhánh ghi chi phí (chia theo doanh thu), xem theo công ty trụ sở thì ghi thu nhập; xem tất cả thì hai bên bù nhau
      const hq = await DB.prepare('SELECT id FROM companies WHERE hq = 1').first(), rules = await feeRules(DB); // mỗi franchise một mức phí, ghi trong công ty đó; tháng đã chốt (bảng fees) lấy số đã chốt
      // brand: doanh thu, giá vốn, VAT, phí sàn lấy đúng đơn của thương hiệu; lương, chi phí, hao hụt của bếp chia theo tỷ lệ doanh thu thương hiệu / cả bếp trong tháng
      const BW = br ? ' AND o.brand = ?4' : '', bp = br ? [br] : [];
      const nm = [1, 3, 6, 12].includes(+q('n')) ? +q('n') : 12, months = []; for (let i = nm - 1; i >= 0; i--) { const d = new Date(Date.UTC(+m.slice(0, 4), +m.slice(5, 7) - 1 - i, 1)); months.push(d.toISOString().slice(0, 7)); }
      const a = months[0] + '-01', z = m + '-31', A = Date.parse(a + 'T00:00:00+07:00'), Z = Date.parse(dayOf(Date.parse(z.slice(0, 8) + '28T00:00:00+07:00') + 5 * 864e5).slice(0, 7) + '-01T00:00:00+07:00'), expW = st ? 'store = ?3' : co && co !== hq?.id ? 'store IN (SELECT value FROM json_each(?3))' : "(store = '' OR store IN (SELECT value FROM json_each(?3)))"; // chi phí văn phòng (không gắn quán) thuộc công ty trụ sở
      const inPay = (r) => (st ? (r.store || '') === st : !co ? true : r.store ? ids.includes(r.store) : String(r.company || '').split(',').includes(co)); // xem theo công ty: lương quán của công ty + lương văn phòng của công ty đó
      await stockSoft(DB, null); await recurUpTo(DB, m);
      const BK = BK_SQL;
      const [[sales, cogs, vat, allNet, waste, exp, perStore], ...pays] = await Promise.all([DB.batch([
        DB.prepare("SELECT substr(o.day, 1, 7) m, SUM(o.total) net, SUM(o.discount) off, COUNT(*) n, SUM(o.fee - o.fee_vat) fee, SUM(CASE WHEN " + BK + " THEN o.total + o.discount ELSE 0 END) bk, SUM(CASE WHEN " + BK + " THEN o.discount ELSE 0 END) bk_off FROM orders o WHERE o.day BETWEEN ?1 AND ?2 AND o.refund_at IS NULL AND o.store IN (SELECT value FROM json_each(?3))" + BW + " GROUP BY 1").bind(a, z, ok, ...bp),
        DB.prepare("SELECT substr(o.day, 1, 7) m, SUM(CASE WHEN sc.st = 'ok' THEN sc.ing_cost ELSE 0 END) food, SUM(CASE WHEN sc.st = 'ok' THEN sc.pack_cost ELSE 0 END) pack, SUM(CASE WHEN sc.st = 'ok' THEN l.value ->> 'sum' ELSE 0 END) known, SUM(l.value ->> 'sum') lines FROM orders o, json_each(o.lines) l LEFT JOIN sale_costs sc ON sc.oid = o.id AND sc.line = CAST(l.key AS INTEGER) WHERE o.day BETWEEN ?1 AND ?2 AND o.refund_at IS NULL AND o.store IN (SELECT value FROM json_each(?3))" + BW + " GROUP BY 1").bind(a, z, ok, ...bp),
        DB.prepare("SELECT substr(o.day, 1, 7) m, SUM(COALESCE(o.vat, 0)) vat, SUM(CASE WHEN " + BK + " THEN COALESCE(o.vat, 0) ELSE 0 END) bk_vat FROM orders o WHERE o.day BETWEEN ?1 AND ?2 AND o.refund_at IS NULL AND o.store IN (SELECT value FROM json_each(?3))" + BW + " GROUP BY 1").bind(a, z, ok, ...bp),
        DB.prepare("SELECT substr(o.day, 1, 7) m, SUM(o.total) net FROM orders o WHERE o.day BETWEEN ?1 AND ?2 AND o.refund_at IS NULL AND o.store IN (SELECT value FROM json_each(?3)) GROUP BY 1").bind(a, z, ok),
        DB.prepare("SELECT strftime('%Y-%m', at / 1000, 'unixepoch', '+7 hours') m, -SUM(qty * cost) n FROM ledger WHERE kind IN ('WASTE', 'TEST', 'INTERNAL') AND at >= ?1 AND at < ?2 AND store IN (SELECT value FROM json_each(?3)) GROUP BY 1").bind(A, Z, ok),
        DB.prepare(`SELECT substr(day, 1, 7) m, cat, SUM(amount - vat) n FROM expenses WHERE day BETWEEN ?1 AND ?2 AND ${expW} GROUP BY 1, 2`).bind(a, z, st || ok), // chi phí chưa VAT; loại 'Lãi vay' tách riêng dưới EBIT
        DB.prepare("SELECT substr(o.day, 1, 7) m, o.store, SUM(o.total) net, SUM(COALESCE(o.vat, 0)) vat FROM orders o WHERE o.day BETWEEN ?1 AND ?2 AND o.refund_at IS NULL AND NOT (" + BK + ") GROUP BY 1, 2").bind(a, z)]), // mọi quán, để tính phí quản lý (chỉ đồ ăn, uống)
        ...months.map((x) => staffRoute('GET /salary', '', '', { role: 'owner' }, new URL('https://x/?month=' + x + '&est=1'), { ...h, json: (y) => y }).catch(() => ({ rows: [] })))]); // lương tạm tính theo ca đã xếp khi chưa chấm công
      const at = (l, x) => l.results.find((r) => r.m === x);
      // Khấu hao đều: tài sản cố định có số tháng khấu hao (Tài sản › Khấu hao), tính từ tháng mua tới hết số tháng; chưa đặt thì 0
      const gear = (await DB.prepare("SELECT store, price, qty, bought, life FROM gear WHERE kind = 'fixed' AND gone = 0 AND life > 0 AND bought <> '' AND store IN (SELECT value FROM json_each(?1))").bind(st ? JSON.stringify([st]) : ok).all()).results;
      const depOf = (x) => { const [y, mo] = x.split('-').map(Number), idx = y * 12 + mo; return R(gear.reduce((n, g) => { const [gy, gm] = g.bought.split('-').map(Number), k = idx - (gy * 12 + gm); return k >= 0 && k < g.life ? n + (g.price * (g.qty || 1)) / g.life : n; }, 0)); };
      const closed = (await DB.prepare('SELECT month, payer, fee, exp FROM fees WHERE month BETWEEN ?1 AND ?2').bind(months[0], m).all()).results;
      const mfeeOf = (x) => { if (br) return 0; let out = 0; for (const [pc, r] of Object.entries(rules)) { const ps = every.filter((s) => s.company === pc), bs = (s) => { const v = perStore.results.find((y) => y.m === x && y.store === s.id); return v ? v.net - (r.base === 'gross' ? 0 : v.vat) : 0; }, base = ps.reduce((n, s) => n + bs(s), 0), c = closed.find((f) => f.month === x && f.payer === pc), fee = c ? c.fee : feeOf(r, base, x); if (!fee) continue; if (!c) for (const s of ps) if (ids.includes(s.id)) out -= base ? (fee * bs(s)) / base : fee / ps.length; if (!st && hq && (co === hq.id || !co)) out += fee; } return R(out); }; // tháng đã chốt: phí bên trả đã nằm trong Chi phí (expenses), chỉ cộng bên thu
      const rows = months.map((x, i) => { const v = at(sales, x), c = at(cogs, x), e = exp.results.filter((r) => r.m === x), ads0 = e.filter((r) => /quảng cáo|marketing|ads/i.test(r.cat)).reduce((n, r) => n + r.n, 0), mf0 = e.filter((r) => r.cat === 'Phí quản lý').reduce((n, r) => n + r.n, 0), int0 = e.filter((r) => /lãi vay|interest/i.test(r.cat)).reduce((n, r) => n + r.n, 0), tot = at(allNet, x)?.net || 0, share = br ? (tot ? (v?.net || 0) / tot : 0) : 1;
        return { m: x, gross: (v?.net || 0) + (v?.off || 0), bk: v?.bk || 0, bk_off: v?.bk_off || 0, bk_vat: R(at(vat, x)?.bk_vat || 0), off: v?.off || 0, net: v?.net || 0, n: v?.n || 0, food: costOK ? R(c?.food || 0) : null, pack: costOK ? R(c?.pack || 0) : null, vat: R(at(vat, x)?.vat || 0), fee: R(v?.fee || 0), ads: R(ads0 * share), ga: R((e.reduce((n, r) => n + r.n, 0) - ads0 - mf0 - int0 + (at(waste, x)?.n || 0)) * share), dep: R(depOf(x) * share), intr: R(int0 * share), pay: R(pays[i].rows.filter(inPay).reduce((n, r) => n + r.total, 0) * share), pay_est: pays[i].rows.some((r) => r.est && r.total), mfee: R(mfeeOf(x) - mf0 * share), share, known: c?.known || 0, lines: c?.lines || 0 }; });
      return json({ months, rows, brand: br, mrules: rules, closed: closed.map((f) => f.month + '|' + f.payer) }); // mrules: mức phí quản lý từng franchise, để P&L ghi rõ % ở dòng Phí quản lý
    }
    // ---- Dòng tiền: tiền thật còn bao nhiêu, theo công ty ----
    // Hai chỗ giữ tiền mỗi công ty: ngân hàng (bank) và tiền mặt (cash: két các quán + tiền mặt văn phòng). Nhập số dư thật một lần (mốc), từ hôm sau hệ thống tự cộng trừ:
    // bank: + bán chuyển khoản, + bán qua app (net sau hoa hồng, app trả sau), + nộp tiền từ két, + phí quản lý nhận (trụ sở, cuối tháng), − chi phí / trả NCC chuyển khoản, − lương (coi như trả cuối tháng)
    // cash: + bán tiền mặt, − chi phí / trả NCC bằng két hoặc tiền mặt, − nộp vào ngân hàng. Chốt lại số thực tế cuối tháng thì tính tiếp từ mốc mới, lệch so với hệ thống lưu ở sys
    case 'GET /cash': {
      need(u, 'money'); if (mine) throw new Stop(403, 'Chỉ quản lý công ty xem được'); const co = q('company'), cos = (await DB.prepare('SELECT id, name, hq FROM companies ORDER BY hq DESC, pos').all()).results.filter((c) => !co || c.id === co), every = await all();
      const marks = (await DB.prepare("SELECT * FROM cash_marks WHERE ?1 = '' OR company = ?1 ORDER BY day DESC, at DESC LIMIT 300").bind(co).all()).results, out = [];
      for (const c of cos) { const ids = JSON.stringify(every.filter((s) => s.company === c.id).map((s) => s.id)), side = async (k) => { const m = marks.find((x) => x.company === c.id && x.kind === k) || null, f = await cashFlows(c, ids, k, m ? m.day : '', today); return { mark: m, rows: f.rows, bal: (m ? m.amount : 0) + f.sum }; }; out.push({ ...c, bank: await side('bank'), cash: await side('cash') }); }
      return json({ today, cos: out, marks });
    }
    case 'POST /cash': { // chốt số dư (bank / cash) hoặc chuyển tiền két → ngân hàng (move; amount âm là rút ngược)
      need(u, 'money'); if (mine) throw new Stop(403, 'Chỉ quản lý công ty làm được'); const d = await body(), c = await DB.prepare('SELECT id, name, hq FROM companies WHERE id = ?').bind(id(d.company)).first(); if (!c) throw bad('Chọn công ty');
      const kind = ['bank', 'cash', 'move'].includes(d.kind) ? d.kind : null; if (!kind) throw bad('Loại không hợp lệ'); const dd = date(d.day); if (dd > today) throw bad('Ngày chưa tới'); const amount = R(+d.amount); if (!Number.isFinite(amount) || Math.abs(amount) > 1e12 || (kind !== 'move' && amount < 0) || (kind === 'move' && !amount)) throw bad('Số tiền không hợp lệ');
      let sys = 0; if (kind !== 'move') { const ids = JSON.stringify((await all()).filter((s) => s.company === c.id).map((s) => s.id)), m = await DB.prepare('SELECT * FROM cash_marks WHERE company = ?1 AND kind = ?2 AND day <= ?3 ORDER BY day DESC, at DESC LIMIT 1').bind(c.id, kind, dd).first(); sys = (m ? m.amount : 0) + (await cashFlows(c, ids, kind, m ? m.day : '', dd)).sum; }
      const mid = crypto.randomUUID(); await DB.prepare('INSERT INTO cash_marks (id, company, kind, day, amount, sys, note, by, at) VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?9)').bind(mid, c.id, kind, dd, amount, sys, opt(d.note, 200), u.name, now).run(); return json({ ok: true, id: mid, sys });
    }
    case 'DELETE /cash': { need(u, 'money'); if (mine) throw new Stop(403, 'Chỉ quản lý công ty làm được'); await DB.prepare('DELETE FROM cash_marks WHERE id = ?').bind(id(b)).run(); return done(); }
    // Thuế VAT trong tháng, theo quán và mức thuế. Giá bán đã gồm VAT. Bill trước khi có VAT ghi sẵn thì tính lại theo nhóm món hiện tại và mức của ngày bán
    case 'GET /vat': {
      // Kỳ: tháng (month=YYYY-MM) hoặc khoảng ngày (from, to) cho quý. Trả bán ra theo quán × mức thuế, và mua vào = hoá đơn NCC có VAT trong kỳ
      need(u, 'money'); const f = q('from'), t = q('to'), m = DAY.test(f || '') && DAY.test(t || '') ? null : month(), a = m ? m + '-01' : f, z = m ? m + '-31' : t, ok = JSON.stringify((await all()).map((s) => s.id)), cfg = (await DB.prepare("SELECT v FROM settings WHERE k = 'vat_plan'").first())?.v;
      let plan = []; try { plan = JSON.parse(cfg || '[]'); } catch {}
      const [os, cs, is, bs, fs, es] = await DB.batch([DB.prepare("SELECT store, day, total, vat_json, lines FROM orders WHERE day BETWEEN ?1 AND ?2 AND refund_at IS NULL AND store IN (SELECT value FROM json_each(?3))").bind(a, z, ok), DB.prepare('SELECT id, vat FROM cats'), DB.prepare('SELECT id, cat FROM items'), DB.prepare("SELECT i.id, i.day, i.no, i.store, i.net, i.vat, i.total, s.name sup FROM invoices i LEFT JOIN sups s ON s.id = i.sup WHERE i.day BETWEEN ?1 AND ?2 AND i.vat > 0 AND (i.store = '' OR i.store IN (SELECT value FROM json_each(?3))) ORDER BY i.day, i.no").bind(a, z, ok),
        DB.prepare("SELECT store, ch, COALESCE((SELECT name FROM channels WHERE id = orders.ch), ch) sup, COUNT(*) n, SUM(fee - fee_vat) net, SUM(fee_vat) vat, SUM(fee) total FROM orders WHERE day BETWEEN ?1 AND ?2 AND refund_at IS NULL AND fee_vat > 0 AND store IN (SELECT value FROM json_each(?3)) GROUP BY store, ch").bind(a, z, ok), // VAT app thu trên hoa hồng = thuế đầu vào, kê theo hoá đơn app xuất cho kỳ
        DB.prepare("SELECT id, day, store, cat, note, amount, vat FROM expenses WHERE day BETWEEN ?1 AND ?2 AND vat > 0 AND (store = '' OR store IN (SELECT value FROM json_each(?3))) ORDER BY day").bind(a, z, ok)]); // chi phí có hoá đơn VAT
      const cv = new Map(cs.results.map((c) => [c.id, c.vat])), ic = new Map(is.results.map((i) => [i.id, i.cat])), out = new Map(); let late = 0;
      for (const o of os.results) {
        let j = o.vat_json ? JSON.parse(o.vat_json) : null;
        if (!j) { late++; j = vatSplit(JSON.parse(o.lines).map((l) => ({ cat: ic.get(l.item), sum: l.sum })), o.total, cv, plan, o.day).json; }
        for (const [r, [g, t]] of Object.entries(j)) { const k = o.store + '|' + r, x = out.get(k) || { store: o.store, rate: r, gross: 0, vat: 0, n: 0 }; x.gross += g; x.vat += t; x.n++; out.set(k, x); }
      }
      return json({ rows: [...out.values()].sort((a, z) => (a.store + a.rate < z.store + z.rate ? -1 : 1)), late, plan, buys: [...bs.results, ...es.results.map((r) => ({ id: 'exp:' + r.id, day: r.day, no: '', store: r.store, net: r.amount - r.vat, vat: r.vat, total: r.amount, sup: `Chi phí: ${r.cat}${r.note ? ' · ' + r.note : ''}` })), ...fs.results.map((r) => ({ id: 'fee:' + r.store + ':' + r.ch, day: z, no: '', store: r.store, net: r.net, vat: r.vat, total: r.total, sup: `VAT trên hoa hồng ${r.sup} (${r.n} bill, ước tính — khai theo hoá đơn app xuất)`, app: 1 }))] });
    }
    // Nguyên liệu đã dùng (xuất bán) trong khoảng ngày, theo sổ kho
    case 'GET /used': { need(u, 'stock', 'money'); const [f, t] = range(), A = Date.parse(f + 'T00:00:00+07:00'), Z = Date.parse(t + 'T00:00:00+07:00') + 864e5; await stockSoft(DB, null); return json({ rows: (await DB.prepare("SELECT ing, ROUND(-SUM(qty), 4) qty FROM ledger WHERE kind = 'SALE' AND at >= ?1 AND at < ?2 AND store IN (SELECT value FROM json_each(?3)) GROUP BY ing").bind(A, Z, JSON.stringify(await sids())).all()).results }); }
    // ---- Phân tích bán hàng ----
    case 'GET /analytics': {
      need(u, 'report'); const [f, t] = range(), at = JSON.stringify(await sids()), p = (s) => DB.prepare(s).bind(f, t, at), W = 'o.day BETWEEN ?1 AND ?2 AND o.refund_at IS NULL AND o.store IN (SELECT value FROM json_each(?3))';
      const [items, hours, pays, offs] = await DB.batch([
        p(`SELECT l.value ->> 'item' item, l.value ->> 'sid' sid, l.value ->> 'size' size, MAX(l.value ->> 'name') name, SUM(l.value ->> 'qty') qty, SUM(l.value ->> 'sum') sum, COUNT(*) nl FROM orders o, json_each(o.lines) l WHERE ${W} GROUP BY 1, 2, 3`),
        p(`SELECT CAST((o.at / 3600000 + 7) % 24 AS INTEGER) h, CAST(strftime('%w', o.day) AS INTEGER) w, COUNT(*) n, SUM(o.total) total FROM orders o WHERE ${W} GROUP BY 1, 2`),
        p(`SELECT o.day, o.mode, COUNT(*) n, SUM(o.total) total FROM orders o WHERE ${W} GROUP BY 1, 2 ORDER BY 1 DESC`),
        p('SELECT o.*, c.name client_name, c.phone client_phone FROM orders o LEFT JOIN clients c ON c.id = o.client WHERE o.day BETWEEN ?1 AND ?2 AND o.refund_at IS NOT NULL AND o.store IN (SELECT value FROM json_each(?3)) ORDER BY o.refund_at DESC LIMIT 500')]);
      // Giỏ hàng (bán kèm): số món mỗi bill, bill có nhóm nào, size/topping, cặp món hay mua chung — không tính đặt phòng
      const WB = W + " AND o.type <> 'booking' AND o.total > 0", [bDist, bCats, bLines, bPairs] = await DB.batch([
        p(`SELECT CASE WHEN q >= 4 THEN 4 ELSE q END k, COUNT(*) n, SUM(total) total FROM (SELECT o.id, o.total, SUM(l.value ->> 'qty') q FROM orders o, json_each(o.lines) l WHERE ${WB} GROUP BY o.id) GROUP BY 1`),
        p(`SELECT c.name, COUNT(DISTINCT o.id) n FROM orders o, json_each(o.lines) l JOIN items i ON i.id = l.value ->> 'item' JOIN cats c ON c.id = i.cat WHERE ${WB} GROUP BY c.id ORDER BY 2 DESC`),
        p(`SELECT COUNT(DISTINCT o.id) bills, COUNT(DISTINCT CASE WHEN COALESCE(l.value ->> 'size', '') <> '' THEN o.id END) sized, COUNT(DISTINCT CASE WHEN json_array_length(COALESCE(l.value -> 'tops', '[]')) > 0 THEN o.id END) topped FROM orders o, json_each(o.lines) l WHERE ${WB}`),
        p(`SELECT a.value ->> 'name' x, b.value ->> 'name' y, COUNT(DISTINCT o.id) n FROM orders o, json_each(o.lines) a, json_each(o.lines) b WHERE ${WB} AND a.value ->> 'name' < b.value ->> 'name' GROUP BY 1, 2 ORDER BY 3 DESC LIMIT 10`)]);
      const basket = { dist: bDist.results, cats: bCats.results, ...(bLines.results[0] || {}), pairs: bPairs.results };
      const sc = costOK ? (await p(`SELECT l.value ->> 'item' item, l.value ->> 'sid' sid, l.value ->> 'size' size, SUM(CASE WHEN sc.st = 'ok' THEN sc.ing_cost + sc.pack_cost END) cost, SUM(sc.st = 'ok') okn, COUNT(sc.st) n FROM orders o, json_each(o.lines) l JOIN sale_costs sc ON sc.oid = o.id AND sc.line = CAST(l.key AS INTEGER) WHERE ${W} GROUP BY 1, 2, 3`).all()).results : [], C = new Map(sc.map((r) => [`${r.item}|${r.sid}|${r.size}`, r]));
      // Giá vốn: tính trên các dòng đã có giá vốn; dòng thiếu công thức/giá thì ước theo giá vốn trung bình của các dòng còn lại (est = chưa đủ dòng)
      return json({ basket, items: items.results.map((r) => { const c = C.get(`${r.item}|${r.sid}|${r.size}`); return { ...r, cost: c && c.okn ? R((c.cost / c.okn) * r.nl) : null, est: !!(c && c.okn && c.okn < r.nl), okn: c ? c.okn : 0 }; }), hours: hours.results, pays: pays.results, backs: offs.results.map(({ uid, received, ...o }) => ({ ...o, lines: JSON.parse(o.lines) })) });
    }
    // Ô "Phân tích tháng" trên Tổng quan: số liệu thô để chấm sức khoẻ F&B của một tháng (nhận xét viết ở biz.js phía trang). company= / store= lọc như P&L.
    // Doanh thu, bill, giỏ hàng chỉ tính F&B; tháng đang chạy thì so theo ngày đã trọn (bỏ hôm nay). Giá vốn dòng thiếu công thức do trang ước theo các dòng đã có
    case 'GET /health': {
      need(u, 'money'); const m = month(), st = q('store'), co = q('company'), every = await all(), hq = await DB.prepare('SELECT id FROM companies WHERE hq = 1').first(), shops = every.filter((s) => (!co || s.company === co) && (!st || s.id === st)), ok = JSON.stringify(shops.map((s) => s.id)), pm = new Date(Date.UTC(+m.slice(0, 4), +m.slice(5, 7) - 2, 1)).toISOString().slice(0, 7);
      const sub = (k, p) => bizRoute(k, '', '', u, new URL('https://x/?' + p), { ...h, json: (y) => y }), W = 'o.day BETWEEN ?1 AND ?2 AND o.refund_at IS NULL AND o.store IN (SELECT value FROM json_each(?3)) AND NOT (' + BK_SQL + ')', a = m + '-01', z = m + '-31', p = (sql, f = a, t = z) => DB.prepare(sql).bind(f, t, ok), full = today <= z && today >= a ? dayOf(now - 864e5) : z;
      const pnl = (await sub('GET /pnl', `month=${m}&n=1&store=${st}&company=${co}`)).rows[0], prof = (await sub('GET /profit', 'month=' + m)).rows;
      const DAYS = `SELECT o.store, COUNT(DISTINCT o.day) days, COUNT(*) n, SUM(o.total) net FROM orders o WHERE ${W} GROUP BY 1`;
      const [cur, prev, mix, known, dist, food, hours] = await DB.batch([p(DAYS, a, full), p(DAYS, pm + '-01', pm + '-31'),
        p(`SELECT o.store, SUM(o.total) net, SUM(o.discount) off, SUM(CASE WHEN o.mode = 'app' THEN o.total ELSE 0 END) app, SUM(CASE WHEN o.mode = 'app' THEN o.discount ELSE 0 END) app_off, SUM(CASE WHEN o.mode = 'app' THEN o.fee ELSE 0 END) app_fee FROM orders o WHERE ${W} GROUP BY 1`),
        p(`SELECT SUM(CASE WHEN sc.st = 'ok' THEN l.value ->> 'sum' ELSE 0 END) known, SUM(l.value ->> 'sum') lines FROM orders o, json_each(o.lines) l LEFT JOIN sale_costs sc ON sc.oid = o.id AND sc.line = CAST(l.key AS INTEGER) WHERE ${W}`),
        p(`SELECT store, SUM(q = 1) one, COUNT(*) n, SUM(total) net FROM (SELECT o.id, o.store, o.total, SUM(l.value ->> 'qty') q FROM orders o, json_each(o.lines) l WHERE ${W} GROUP BY o.id) GROUP BY 1`),
        p(`SELECT COUNT(DISTINCT o.id) n FROM orders o, json_each(o.lines) l JOIN items i ON i.id = l.value ->> 'item' JOIN cats c ON c.id = i.cat WHERE ${W} AND c.name LIKE 'Bánh%'`),
        p(`SELECT CAST((o.at / 3600000 + 7) % 24 AS INTEGER) h, COUNT(*) n, SUM(o.total) net FROM orders o WHERE ${W} GROUP BY 1`)]);
      const mineRow = (r) => (r.store ? shops.some((s) => s.id === r.store) : !st && (!co || co === hq?.id)), exp = {}; for (const r of prof.filter(mineRow)) for (const e of r.exp) exp[e.cat] = (exp[e.cat] || 0) + e.n;
      return json({ month: m, prev: pm, live: full !== z, pnl, exp, store_pay: prof.filter((r) => r.store && mineRow(r)).reduce((n, r) => n + r.pay, 0), stores: shops.map((s) => ({ id: s.id, name: s.name, cur: cur.results.find((r) => r.store === s.id) || null, prev: prev.results.find((r) => r.store === s.id) || null, mix: mix.results.find((r) => r.store === s.id) || null, dist: dist.results.find((r) => r.store === s.id) || null })), ...known.results[0], bread: food.results[0]?.n || 0, hours: hours.results });
    }
    // Trang tổng quan: hôm nay so với hôm qua tới cùng giờ, theo quán
    // Hệ thống còn thiếu gì để chạy đủ: món chưa công thức, nguyên liệu chưa giá, nhân viên chưa PIN / chưa đủ họ tên, quán chưa kiểm kê / chưa máy in, công ty chưa HĐĐT / lịch trả tiền… Mỗi mục: số lượng, vài tên ví dụ, trang để làm
    case 'GET /gaps': {
      need(u, 'settings', 'menu', 'staff', 'stock', 'money'); const q = (sql) => DB.prepare(sql).all().then((r) => r.results), names = (l, k = 'name') => l.slice(0, 4).map((x) => x[k]);
      const [noRecipe, noPrice, noPin, shortName, noCount, noPrinter, noEinv, noTerms, noCash, noMepos, noLow, trialOver] = await Promise.all([
        q("SELECT i.id, i.name FROM items i JOIN cats c ON c.id = i.cat WHERE i.gone = 0 AND i.sale = 1 AND COALESCE(c.service, 0) = 0 AND COALESCE(c.ptype, '') <> 'partner' AND i.cost IS NULL AND NOT EXISTS (SELECT 1 FROM rsets r WHERE r.owner = i.id AND r.part = 'ing' AND r.st = 'active') ORDER BY i.name"),
        q("SELECT id, name FROM ings WHERE gone = 0 AND kind <> 'prep' AND (priced = 0 OR cost <= 0) AND EXISTS (SELECT 1 FROM rlines l JOIN rsets r ON r.id = l.rset WHERE l.ing = ings.id AND r.st = 'active') ORDER BY name"),
        q("SELECT id, name FROM users WHERE active = 1 AND pin = '' ORDER BY name"),
        q("SELECT id, name FROM users WHERE active = 1 AND name NOT LIKE '% %' ORDER BY name"),
        q("SELECT s.id, s.name FROM stores s WHERE s.active = 1 AND COALESCE(s.depot, 0) = 0 AND NOT EXISTS (SELECT 1 FROM counts c WHERE c.store = s.id AND c.st = 'done') ORDER BY s.pos"),
        q("SELECT id, name FROM stores WHERE active = 1 AND COALESCE(depot, 0) = 0 AND COALESCE(printer, '') = '' AND COALESCE(pkey, '') = '' ORDER BY pos"),
        q("SELECT id, name FROM companies WHERE einv NOT LIKE '{%' OR COALESCE(json_extract(einv, '$.on'), 0) = 0 ORDER BY pos"),
        q("SELECT id, name FROM companies WHERE COALESCE(pay_terms, '') = '' ORDER BY pos"),
        q("SELECT id, name FROM companies WHERE NOT EXISTS (SELECT 1 FROM cash_marks m WHERE m.company = companies.id AND m.kind = 'bank') ORDER BY pos"),
        q("SELECT name, COUNT(*) n FROM (SELECT (SELECT l.value ->> 'name' FROM json_each(o.lines) l WHERE l.key = sc.line) name FROM sale_costs sc JOIN orders o ON o.id = sc.oid WHERE sc.st = 'missing_recipe' AND o.day >= date('now', '-30 days')) GROUP BY name ORDER BY n DESC LIMIT 6"),
        q("SELECT id, name FROM ings WHERE gone = 0 AND kind <> 'prep' AND COALESCE(stocked, 1) = 1 AND low <= 0 AND EXISTS (SELECT 1 FROM rlines l JOIN rsets r ON r.id = l.rset WHERE l.ing = ings.id AND r.st = 'active') ORDER BY name LIMIT 200"),
        q("SELECT id, name FROM users WHERE active = 1 AND role NOT IN ('owner', 'cashier') AND COALESCE(since, '') = '' AND COALESCE(trial_till, '') <> '' AND trial_till <= date('now', '+7 hours') ORDER BY trial_till")]); // hết hạn thử việc mà chưa xác nhận chính thức
      // Sâu hơn: cầu in không phản hồi (đã cấu hình nhưng >10 phút không thấy, hoặc lỗi in), hoá đơn điện tử đang lỗi, công ty thiếu tài khoản ngân hàng / MST, quán chưa có ca, món chưa có giá, GAMPOS chưa có email hỗ trợ
      const tenMin = Date.now() - 6e5, [prnOff, prnErr, einvErr, noBank, noBankUrl, noTax, noShift, noPrice2] = await Promise.all([
        q(`SELECT id, name FROM stores WHERE active = 1 AND COALESCE(pkey, '') <> '' AND COALESCE(printer, '') <> '' AND COALESCE(seen, 0) < ${tenMin} ORDER BY pos`),
        q("SELECT id, name FROM stores WHERE active = 1 AND (COALESCE(perr, '') <> '' OR COALESCE(tperr, '') <> '') ORDER BY pos"),
        q("SELECT c.name, COUNT(*) n FROM einvs e JOIN companies c ON c.id = e.company WHERE e.st IN ('err', 'hold') GROUP BY c.name"),
        q("SELECT id, name FROM companies WHERE COALESCE(bank_acc, '') = '' OR COALESCE(bank_bin, '') = '' ORDER BY pos"),
        q("SELECT id, name FROM companies WHERE COALESCE(bank_url, '') = '' ORDER BY pos"), // link e-banking: nút Ngân hàng trên Cashier
        q("SELECT id, name FROM companies WHERE einv LIKE '{%' AND COALESCE(json_extract(einv, '$.on'), 0) = 1 AND (COALESCE(tax, '') = '' OR COALESCE(legal, '') = '') ORDER BY pos"),
        q("SELECT s.id, s.name FROM stores s WHERE s.active = 1 AND COALESCE(s.depot, 0) = 0 AND NOT EXISTS (SELECT 1 FROM shifts h WHERE h.store = s.id AND h.gone = 0) ORDER BY s.pos"),
        q("SELECT i.id, i.name FROM items i JOIN cats c ON c.id = i.cat WHERE i.gone = 0 AND i.sale = 1 AND i.price <= 0 AND COALESCE(c.service, 0) = 0 AND i.sizes = '[]' ORDER BY i.name")]);
      const noSupport = !env.PLAN?.slug && !(env.SUPPORT && env.SUPPORT.email) ? [{ name: 'gampos.com admin › Nhận tiền › Hỗ trợ' }] : [];
      const gaps = [
        { k: 'recipe', n: noRecipe.length, eg: names(noRecipe), go: 'recipes', perm: 'recipe' },
        { k: 'price', n: noPrice.length, eg: names(noPrice), go: 'prices', perm: 'price' },
        { k: 'mepos', n: noMepos.length, eg: names(noMepos), extra: noMepos.reduce((t, x) => t + x.n, 0), go: 'recipes', perm: 'recipe' },
        { k: 'pin', n: noPin.length, eg: names(noPin), go: 'pin', perm: 'staff' },
        { k: 'fullname', n: shortName.length, eg: names(shortName), go: 'staff', perm: 'staff' },
        { k: 'trial', n: trialOver.length, eg: names(trialOver), go: 'staff', perm: 'staff' },
        { k: 'count', n: noCount.length, eg: names(noCount), go: 'counts', perm: 'count' },
        { k: 'printer', n: noPrinter.length, eg: names(noPrinter), go: 'stores', perm: 'settings' },
        { k: 'einv', n: noEinv.length, eg: names(noEinv), go: 'companies', perm: 'settings' },
        { k: 'terms', n: noTerms.length, eg: names(noTerms), go: 'companies', perm: 'settings' },
        { k: 'cash', n: noCash.length, eg: names(noCash), go: 'cash', perm: 'money' },
        { k: 'low', n: noLow.length, eg: names(noLow), go: 'ings', perm: 'stock' },
        { k: 'prnoff', n: prnOff.length, eg: names(prnOff), go: 'stores', perm: 'settings', red: true },
        { k: 'prnerr', n: prnErr.length, eg: names(prnErr), go: 'stores', perm: 'settings', red: true },
        { k: 'einverr', n: einvErr.reduce((t, x) => t + x.n, 0), eg: einvErr.map((x) => x.name), go: 'einv', perm: 'report', red: true },
        { k: 'bank', n: noBank.length, eg: names(noBank), go: 'companies', perm: 'settings' },
        { k: 'bankurl', n: noBankUrl.length, eg: names(noBankUrl), go: 'companies', perm: 'settings' },
        { k: 'tax', n: noTax.length, eg: names(noTax), go: 'companies', perm: 'settings' },
        { k: 'shift', n: noShift.length, eg: names(noShift), go: 'cas', perm: 'staff' },
        { k: 'itemprice', n: noPrice2.length, eg: names(noPrice2), go: 'menu', perm: 'menu' },
        { k: 'support', n: noSupport.length, eg: names(noSupport), go: '', perm: 'owner' }].filter((g) => g.n && (g.perm === 'owner' ? u.role === 'owner' : can(u, g.perm, 'settings')));
      return json({ gaps });
    }
    case 'GET /dash': {
      need(u, 'report', 'money'); const y = dayOf(now - 864e5), ok = JSON.stringify(await sids()), one = (d, until) => DB.prepare('SELECT store, COUNT(*) n, SUM(total) total, COALESCE(SUM(vat), 0) vat, COALESCE(SUM(fee), 0) fee, COALESCE(SUM(fee_x), 0) fx, SUM(discount) off FROM orders o WHERE NOT (' + BK_SQL + ') AND day = ?1 AND at <= ?2 AND refund_at IS NULL AND store IN (SELECT value FROM json_each(?3)) GROUP BY store').bind(d, until, ok);
      const [a, p, tills, gear, owe, wait, web, opens] = await DB.batch([one(today, now), one(y, now - 864e5), 
        DB.prepare('SELECT store, at, diff, by FROM tills WHERE day >= ?1 AND diff <> 0 AND store IN (SELECT value FROM json_each(?2)) ORDER BY at DESC LIMIT 20').bind(y, ok), DB.prepare("SELECT id, store, name, next, st FROM gear WHERE gone = 0 AND (st = 'fix' OR (next <> '' AND next <= ?1)) AND store IN (SELECT value FROM json_each(?2))").bind(dayOf(now + 7 * 864e5), ok), DB.prepare("SELECT COUNT(*) n, COALESCE(SUM(total), 0) total FROM buys WHERE st = 'done' AND paid_at IS NULL AND store IN (SELECT value FROM json_each(?1))").bind(ok),
        // Bếp đang chờ (3 giờ gần nhất, như màn hình Bếp), đơn web chưa nhận, quán đã mở ca
        DB.prepare('SELECT o.store, COUNT(*) n, MIN(o.received) old FROM orders o LEFT JOIN kitchen k ON k.id = o.id WHERE o.day IN (?1, ?2) AND o.received > ?3 AND o.refund_at IS NULL AND k.done IS NULL AND o.store IN (SELECT value FROM json_each(?4)) GROUP BY o.store').bind(today, dayOf(now - 3 * 36e5), now - 3 * 36e5, ok),
        DB.prepare("SELECT store, COUNT(*) n FROM web_orders WHERE st = 'wait' AND at > ?1 AND store IN (SELECT value FROM json_each(?2)) GROUP BY store").bind(now - 36e5, ok),
        DB.prepare('SELECT store, by, MAX(at) at FROM till_opens WHERE till IS NULL AND store IN (SELECT value FROM json_each(?1)) GROUP BY store').bind(ok)]);
      return json({ wait: wait.results, web: web.results, opens: opens.results, today: a.results, before: p.results, tills: can(u, 'money') ? tills.results : [], gear: can(u, 'settings') ? gear.results : [], owe: can(u, 'money') ? owe.results[0] : null });
    }
    // So sánh doanh thu theo quán: từng ngày từ đầu tháng trước tới nay, và phần đã bán tới đúng giờ này của ngày cùng thứ tuần trước, cùng ngày tháng trước
    case 'GET /compare': {
      need(u, 'report', 'money'); const ok = JSON.stringify(await sids()), utc = (d) => Date.parse(d + 'T00:00:00Z'), iso = (t) => new Date(t).toISOString().slice(0, 10), t0 = utc(today);
      const mon = t0 - ((new Date(t0).getUTCDay() + 6) % 7) * 864e5, m1 = today.slice(0, 8) + '01', m0 = iso(utc(m1) - 864e5).slice(0, 8) + '01', last = iso(utc(m1) - 864e5), same = m0.slice(0, 8) + today.slice(8), md = same > last ? last : same;
      const w0 = iso(mon - 7 * 864e5), wd = iso(t0 - 7 * 864e5), from = w0 < m0 ? w0 : m0, sinceOf = (d) => now - (t0 - utc(d));
      const one = (d) => DB.prepare('SELECT store, SUM(total) total FROM orders o WHERE NOT (' + BK_SQL + ') AND day = ?1 AND at <= ?2 AND refund_at IS NULL AND store IN (SELECT value FROM json_each(?3)) GROUP BY store').bind(d, d === md && same > last ? now : sinceOf(d), ok);
      const [d, w, m] = await DB.batch([DB.prepare('SELECT store, day, SUM(total) total FROM orders o WHERE NOT (' + BK_SQL + ') AND day BETWEEN ?1 AND ?2 AND refund_at IS NULL AND store IN (SELECT value FROM json_each(?3)) GROUP BY store, day').bind(from, today, ok), one(wd), one(md)]);
      return json({ today, w1: iso(mon), w0, wd, m1, m0, md, last, days: d.results, week: w.results, month: m.results });
    }
    // ---- Thiết bị ----
    case 'GET /gear': { need(u, 'settings', 'money', 'stock'); const [g, l] = await DB.batch([DB.prepare('SELECT * FROM gear WHERE gone = 0 ORDER BY store, kind, name'), DB.prepare('SELECT * FROM gear_log ORDER BY day DESC, at DESC')]), ok = (await all()).map((s) => s.id); return json({ rows: g.results.filter((x) => ok.includes(x.store)).map((x) => ({ ...x, log: l.results.filter((y) => y.gear === x.id) })) }); }
    case 'PUT /gear': { // tài sản thuộc công ty của cửa hàng đang giữ
      need(u, 'settings'); const d = await body(), o = (v) => (v ? date(v) : ''); await onlyMine('gear', b); const st = await shop(d.store), co = (await DB.prepare('SELECT company FROM stores WHERE id = ?').bind(st).first())?.company || '';
      const qty = Number(String(d.qty ?? 1).replace(',', '.')); if (!(qty > 0 && qty < 1e6)) throw bad('Số lượng không hợp lệ');
      await DB.prepare('INSERT INTO gear (id, store, company, kind, name, unit, qty, sup, serial, bought, price, next, st, note, life) VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?9, ?10, ?11, ?12, ?13, ?14, ?15) ON CONFLICT(id) DO UPDATE SET store = ?2, company = ?3, kind = ?4, name = ?5, unit = ?6, qty = ?7, sup = ?8, serial = ?9, bought = ?10, price = ?11, next = ?12, st = ?13, note = ?14, life = ?15').bind(id(b), st, co, d.kind === 'fixed' ? 'fixed' : 'tool', str(d.name, 80, 'Tên tài sản'), opt(d.unit, 20) || 'cái', qty, opt(d.sup, 60), opt(d.serial, 60), o(d.bought), vnd(d.price || 0, 'Giá mua'), o(d.next), ['ok', 'fix', 'off'].includes(d.st) ? d.st : 'ok', opt(d.note, 200), (() => { const v = Number(d.life || 0); if (!(Number.isInteger(v) && v >= 0 && v <= 600)) throw bad('Số tháng khấu hao từ 0 đến 600'); return d.kind === 'fixed' ? v : 0; })()).run(); return done(); }
    case 'POST /gearmove': { // chuyển tài sản sang cửa hàng khác, giữ lịch sử
      need(u, 'settings'); const d = await body(), g = await onlyMine('gear', b); if (!g) throw new Stop(409, 'Tài sản không tồn tại'); const to = await shop(d.store); if (to === g.store) throw bad('Đang ở cửa hàng này rồi');
      const names = Object.fromEntries((await all()).map((s) => [s.id, s.name])), co = (await DB.prepare('SELECT company FROM stores WHERE id = ?').bind(to).first())?.company || '', day = date(d.day || dayOf(now));
      await DB.batch([DB.prepare("INSERT INTO gear_log (id, gear, day, note, cost, by, at, kind) VALUES (?, ?, ?, ?, 0, ?, ?, 'move')").bind(crypto.randomUUID(), g.id, day, `${names[g.store] || g.store} → ${names[to] || to}${d.note ? ': ' + opt(d.note, 150) : ''}`, u.name, now), DB.prepare('UPDATE gear SET store = ?2, company = ?3 WHERE id = ?1').bind(g.id, to, co)]); return done();
    }
    case 'DELETE /gear': { need(u, 'settings'); await onlyMine('gear', b); await DB.prepare('UPDATE gear SET gone = 1 WHERE id = ?').bind(b).run(); return done(); }
    case 'POST /gearlog': { // ghi một lần bảo trì hoặc sửa; có tiền thì ghi luôn vào Chi phí
      need(u, 'settings'); const d = await body(), g = await onlyMine('gear', b); if (!g) throw new Stop(409, 'Thiết bị không tồn tại'); const cost = vnd(d.cost || 0, 'Chi phí'), day = date(d.day), note = str(d.note, 200, 'Nội dung');
      await DB.batch([DB.prepare('INSERT INTO gear_log (id, gear, day, note, cost, by, at) VALUES (?, ?, ?, ?, ?, ?, ?)').bind(crypto.randomUUID(), g.id, day, note, cost, u.name, now), DB.prepare("UPDATE gear SET next = ?2, st = 'ok' WHERE id = ?1").bind(g.id, d.next ? date(d.next) : ''), ...(cost ? [DB.prepare("INSERT INTO expenses (id, store, day, cat, amount, how, note, by, at) VALUES (?, ?, ?, 'Sửa chữa', ?, 'bank', ?, ?, ?)").bind(crypto.randomUUID(), g.store, day, cost, `${g.name}: ${note}`.slice(0, 200), u.name, now)] : [])]); return done();
    }
    case 'GET /audit': { if (u.role !== 'owner') throw new Stop(403, 'Vai trò của bạn không có quyền này'); return json({ rows: (await DB.prepare('SELECT * FROM audit ORDER BY at DESC LIMIT 500').all()).results }); }
  }
  return null;
}
