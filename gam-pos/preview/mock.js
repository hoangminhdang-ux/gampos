// CHỈ DÙNG CHO BẢN XEM THỬ. Chạy đúng mã máy chủ thật (src/) ngay trong trình duyệt, với database tạm và dữ liệu mẫu.
// Không bao giờ đưa file này lên web thật.
class MockResponse {
  constructor(body, init = {}) { this.text0 = body; this.status = init.status || 200; this.headers = init.headers || {}; }
}
{
  const box = (() => { try { return parent.GAM || (window.GAM = { net: true }); } catch { return (window.GAM = { net: true }); } })();
  try { localStorage.length; } catch {
    const mem = (box.mem ||= Object.defineProperties({}, { getItem: { value(k) { return Object.hasOwn(this, k) ? this[k] : null; } }, setItem: { value(k, v) { this[k] = String(v); } }, removeItem: { value(k) { delete this[k]; } } }));
    Object.defineProperty(window, 'localStorage', { value: mem });
  }
  // Tab Screen và Kitchen của bản xem thử: coi như đã đăng nhập sẵn, không đụng tới tài khoản đang đăng nhập ở các tab khác
  const FREE = /[?&]free\b/.test(location.search);
  if (FREE) {
    const me = JSON.stringify({ token: 'free', user: { id: 'free', name: 'NGT', role: 'cashier', store: 'store-ngt', perms: ['sell'] } }), ls = localStorage, own = { gam_session: me, gam_store: '"store-ngt"' };
    Object.defineProperty(window, 'localStorage', { value: { getItem: (k) => own[k] ?? ls.getItem(k), setItem: (k, v) => { if (!(k in own)) ls.setItem(k, v); }, removeItem: (k) => { if (!(k in own)) ls.removeItem(k); }, get length() { return ls.length; } } });
  }
  const KHO_SPLIT = ["INSERT INTO rsets (id, owner, part, size, temp, otype, st, from_at, by, at)\n  SELECT lower(hex(randomblob(10))), r.owner, CASE WHEN i.kind = 'pack' THEN 'pack' ELSE 'ing' END p, r.size, '', CASE WHEN i.kind = 'pack' THEN 'takeaway' ELSE '' END, 'active', 0, 'nhập ban đầu', 0\n  FROM recipes r JOIN ings i ON i.id = r.ing GROUP BY r.owner, p, r.size;", "INSERT INTO rlines (rset, ing, qty, in_qty, in_unit, pos)\n  SELECT s.id, r.ing, r.qty, r.qty, i.unit, 0 FROM recipes r JOIN ings i ON i.id = r.ing JOIN rsets s ON s.owner = r.owner AND s.size = r.size AND s.part = CASE WHEN i.kind = 'pack' THEN 'pack' ELSE 'ing' END;", "INSERT INTO rsets (id, owner, part, size, temp, otype, st, from_at, empty, by, at)\n  SELECT lower(hex(randomblob(10))), owner, 'pack', size, '', 'dine_in', 'active', 0, 1, 'nhập ban đầu', 0 FROM rsets WHERE part = 'pack' AND otype = 'takeaway';", "INSERT OR IGNORE INTO opt_fx (opt, fx) SELECT DISTINCT owner, 'add' FROM recipes WHERE owner IN (SELECT json_extract(l.value, '$.id') FROM tops t, json_each(t.list) l);", "INSERT OR IGNORE INTO opt_fx (opt, fx, val) SELECT json_extract(l.value, '$.id'), 'temp', 'hot' FROM tops t, json_each(t.list) l WHERE lower(json_extract(l.value, '$.name')) = 'nóng';", "INSERT OR IGNORE INTO opt_fx (opt, fx, val) SELECT json_extract(l.value, '$.id'), 'item', i.id FROM tops t, json_each(t.list) l JOIN items i ON lower(i.name) = lower(json_extract(l.value, '$.name'));", "INSERT OR IGNORE INTO opt_fx (opt, fx) SELECT json_extract(l.value, '$.id'), 'none' FROM tops t, json_each(t.list) l WHERE t.name IN ('Nóng/Đá', 'Độ ngọt', 'Khác');"];
  const KEY = 'mock_sql_121', PIN = '123456', DAY = 864e5, dayOf = (t) => new Date(t + 7 * 36e5).toISOString().slice(0, 10);
  const env = { GAM_SECRET: 'chi-dung-cho-ban-xem-thu-0123456789abcdef', WEB: 'shop.html', SUPPORT: { email: 'support@gampos.com', zalo: 'https://zalo.me/gampos' }, EMAIL: { send: async (m) => { console.log('[mail xem thử]', m.subject, m.to, m.attachments?.length || 0); } } }; // bản xem thử: email hỗ trợ chỉ ghi ra console // WEB: trang khách tự gọi món của bản xem thử
  let DB, mine, NEW, cookie = '';
  const save = () => { const b = DB.export(); let s = ''; for (let i = 0; i < b.length; i += 8192) s += String.fromCharCode(...b.subarray(i, i + 8192)); box.sql = mine = b; try { localStorage.setItem(KEY, btoa(s)); } catch {} };
  // Giả lập D1 bằng sql.js
  class Q {
    constructor(sql, args = []) { this.sql = sql; this.args = args; }
    bind(...a) { return new Q(this.sql, a); }
    run() { const st = DB.prepare(this.sql), results = []; try { if (this.args.length) st.bind(this.args); while (st.step()) results.push(st.getAsObject()); } finally { st.free(); } return { results, meta: { changes: DB.getRowsModified() } }; }
    async all() { return this.run(); }
    async first() { return this.run().results[0] ?? null; }
  }
  env.DB = { prepare: (s) => new Q(s), async batch(l) { DB.run('BEGIN'); try { const r = l.map((q) => q.run()); DB.run('COMMIT'); return r; } catch (e) { DB.run('ROLLBACK'); throw e; } } };
  const call = async (method, path, body, auth, more = {}) => {
    const h = { cookie, authorization: auth || '', 'x-shop-token': more['X-Shop-Token'] || '' };
    const r = await SRV.default.fetch({ method, url: 'https://xem-thu/api' + path, headers: { get: (k) => h[k.toLowerCase()] || null }, json: async () => JSON.parse(JSON.stringify(body)), text: async () => '' }, env);
    return { status: r.status, data: JSON.parse(r.text0 || '{}'), headers: r.headers };
  };
  const must = async (...a) => { const r = await call(...a); if (r.status >= 400) throw new Error(a[1] + ': ' + r.data.error); return r.data; };
  async function seed() {
    MIGRATIONS.forEach((m) => DB.exec(m));
    let n = 7; const rnd = (k) => (n = (n * 1103515245 + 12345) % 2147483648) % k, now = Date.now(), today = dayOf(now), q = (s, ...a) => DB.run(s, a);
    const s = await must('POST', '/setup', { shop: 'GAM Coffee', name: 'Minh Dang', pin: PIN }), tk = (localStorage.setItem('mock_token', s.token), 'Bearer ' + s.token), put = (p, b) => must('PUT', p, b, tk);
    for (const [id, name, legal, tax] of [['company-platformy', 'PlatformY', 'CÔNG TY CỔ PHẦN PLATFORM Y', '0318888888'], ['company-gam', 'GAM Coffee', 'CÔNG TY CỔ PHẦN GAM COFFEE', '0317777777']]) await put('/companies/' + id, { name, legal, tax, address: '36/12 Nguyễn Gia Trí, P. Thạnh Mỹ Tây, TP.HCM', rep: 'Nguyễn Văn Mẫu', rep_title: 'Giám đốc', email: 'ketoan@example.com', phone: '0900000000', bank_bin: '970436', bank_acc: 'MAU' + name.replace(' ', '').toUpperCase(), bank_name: 'Tài khoản mẫu, đừng quét' });
    // Nhân viên, ca và lương MẪU
    const NGT = 'store-ngt', C10 = 'store-c10', P = [['nv-mau-linh1', 'Linh Mai', 'hr', 'month', 9000000, '', 'HR'], ['nv-mau-phuong', 'Nhan Thảo Phương', 'store', 'hour', 28000, C10, 'Barista'], ['nv-mau-thoai1', 'Nguyễn Ngọc Thoại', 'store', 'hour', 26000, C10, 'Training'], ['nv-mau-khue-1', 'Phạm Nguyễn Minh Khuê', 'store', 'hour', 26000, C10, 'Training'], ['nv-mau-nhan-1', 'Dương Thị Hồng Nhạn', 'store', 'hour', 26000, C10, 'Training'],
      ['nv-mau-khoa1', 'Trần Minh Khoa', 'store', 'hour', 28000, NGT, 'Barista'], ['nv-mau-nhi-1', 'Lê Yến Nhi', 'store', 'hour', 26000, NGT, 'Barista'], ['nv-mau-thu-1', 'Nguyễn Anh Thư', 'store', 'hour', 26000, NGT, 'Training'], ['nv-mau-dat-1', 'Phạm Tiến Đạt', 'store', 'hour', 26000, NGT, 'Training'], ['nv-mau-ketoan', 'Võ Ngọc Mai', 'accounting', 'month', 0, '', 'Kế toán']];
    // Lương cơ bản MẪU theo vai trò: [thử việc, chính thức]
    const ROLES = new Q('SELECT * FROM roles').run().results, BASE = { store: [24000, 28000], cashier: [0, 0], hr: [7500000, 9000000], purchasing: [7500000, 9000000], accounting: [8000000, 10000000] };
    for (const x of ROLES) await put('/roles/' + x.id, { name: x.name, perms: JSON.parse(x.perms), pay_type: x.pay_type, pay_trial: BASE[x.id][0], pay_official: BASE[x.id][1] });
    for (const [id, name, role, pay_type, pay, store, title] of P) { await put('/staff/' + id, { name, role, store, company: role === 'accounting' ? 'company-platformy' : '', since: title === 'Training' ? '' : title === 'Barista' && store === NGT ? today.slice(0, 8) + '10' : '2026-11-01' }); if (role !== 'store') await put('/pin/' + id, { pin: PIN }); }
    for (const x of new Q("SELECT id FROM users WHERE role = 'cashier'").run().results) await put('/pin/' + x.id, { pin: PIN });
    const S = [['ca-sang-01', 'Ca Sáng', '06:30', '14:00'], ['ca-chieu-01', 'Ca Chiều', '13:30', '21:00']], mo = today.slice(0, 7), last = new Date(+mo.slice(0, 4), +mo.slice(5), 0).getDate();
    for (let d = 1; d <= last; d++) {
      const day = mo + '-' + String(d).padStart(2, '0'), tt = (t) => Date.parse(`${day}T${t}:00+07:00`);
      for (const [i, [uid, , , , , home]] of P.slice(1, 9).entries()) {
        // Sau chủ nhật tuần này thì chưa xếp lịch, chỉ có đăng ký MẪU của nhân viên
        if (day > dayOf(Date.parse(today + 'T00:00:00Z') + ((7 - new Date(today + 'T00:00:00Z').getUTCDay()) % 7) * DAY)) {
          if (i === 3 || i === 5) continue; // hai người chưa đăng ký, để thử
          const first = (i + d) % 2, cnt = (w, ...a) => new Q('SELECT COUNT(*) n FROM wishes WHERE ' + w).bind(...a).run().results[0].n, mon = dayOf(Date.parse(day + 'T00:00:00Z') - ((new Date(day + 'T00:00:00Z').getUTCDay() + 6) % 7) * DAY - 7 * 36e5);
          const ca = (d + i) % 5 ? [first, 1 - first].map((k) => S[k][0] + '-' + home).find((x) => cnt('day = ? AND shift = ?', day, x) < 2 && cnt('uid = ? AND shift = ? AND day >= ?', uid, x, mon) < 3) : '';
          q('INSERT INTO wishes (uid, day, shift, at) VALUES (?, ?, ?, ?)', uid, day, ca || 'OFF', now + i); continue;
        }
        if ((d + i * 2) % 7 === 0) { q('INSERT INTO marks (uid, day, code) VALUES (?, ?, ?)', uid, day, i === 1 && d > 10 && d < 18 ? 'P' : 'OFF'); continue; }
        const k = (i + d + (d >> 2)) % 2, st = i === 1 && d % 5 === 0 ? NGT : home, sup = (d + i) % 9 === 0;
        q('INSERT INTO roster (uid, day, n, store, shift) VALUES (?, ?, 0, ?, ?)', uid, day, st, S[k][0] + '-' + st);
        if (sup) q('INSERT INTO roster (uid, day, n, store, shift, t1, t2) VALUES (?, ?, 1, ?, ?, ?, ?)', uid, day, st, '', k ? '06:30' : '14:00', k ? '13:30' : '21:00');
        const t1 = sup ? '06:30' : S[k][2], t2 = sup ? '21:00' : S[k][3], a = tt(t1) + (rnd(6) ? -rnd(9) : 5 + rnd(20)) * 6e4, z = tt(t2) + (rnd(5) ? rnd(9) : 30 + rnd(60)) * 6e4;
        if (a > now || rnd(30) === 0) continue;
        const done = z < now, lost = done && rnd(60) === 0, over = Math.floor(Math.max(0, z - tt(t2)) / 36e5) * 60 + (sup ? 360 : 0), odd = over && rnd(11) === 0;
        q('INSERT INTO clock (id, uid, day, t_in, t_out, shift, t1, t2, claim, ot, store) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)', `cong-mau-${uid}-${d}`, uid, day, a, done && !lost ? z : null, S[k][1] + (sup ? ' + Giờ khác' : ''), t1, t2, done && !lost ? over + (odd ? 60 : 0) : null, done && !lost && !odd ? over : null, st);
      }
    }
    // Đang trong ca MẪU: mỗi quán 2 tới 3 người, TQD có thêm nhân viên mẫu
    {
      const TQD = 'store-tqd'; for (const x of [['nv-mau-bao-1', 'Trần Quốc Bảo', 'store', 'hour', 28000, TQD, 'Barista'], ['nv-mau-ngan1', 'Lê Thị Kim Ngân', 'store', 'hour', 26000, TQD, 'Barista'], ['nv-mau-huy-1', 'Đỗ Gia Huy', 'store', 'hour', 26000, TQD, 'Training']]) { P.push(x); await put('/staff/' + x[0], { name: x[1], role: 'store', store: TQD, company: '', since: '2026-11-01' }); }
      const am = new Date(now + 7 * 36e5).getUTCHours() < 14, [, nm, t1, t2] = S[am ? 0 : 1], st0 = Date.parse(`${today}T${t1}:00+07:00`), base = st0 < now ? st0 : now - 36e5;
      for (const [st, want] of [[NGT, 3], [C10, 3], [TQD, 2]]) {
        const inn = new Set(new Q('SELECT uid FROM clock WHERE t_out IS NULL AND t_in > ? AND store = ?').bind(now - 16 * 36e5, st).run().results.map((r) => r.uid)), all = new Set(new Q('SELECT uid FROM clock WHERE t_out IS NULL AND t_in > ?').bind(now - 16 * 36e5).run().results.map((r) => r.uid));
        for (const [i, x] of P.filter((y) => y[5] === st && !all.has(y[0])).slice(0, Math.max(0, want - inn.size)).entries()) q('INSERT INTO clock (id, uid, day, t_in, shift, t1, t2, store) VALUES (?, ?, ?, ?, ?, ?, ?, ?)', 'cong-dang-' + x[0], x[0], today, Math.min(now - 6e4, base + [-4, 7, -2][i % 3] * 6e4), nm, t1, t2, st);
      }
    }
    // Ảnh chấm công MẪU: hình vẽ, không phải người thật. Một lần không có ảnh để xem cảnh báo.
    const face = (n) => 'data:image/svg+xml;base64,' + btoa(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 40 40"><rect width="40" height="40" fill="hsl(${n * 47 % 360} 45% 82%)"/><circle cx="20" cy="16" r="7" fill="hsl(${n * 47 % 360} 35% 45%)"/><path d="M6 40c0-9 6-14 14-14s14 5 14 14z" fill="hsl(${n * 47 % 360} 35% 45%)"/></svg>`);
    for (const [i, c] of new Q('SELECT id, uid, t_in, t_out FROM clock WHERE t_in > ? ORDER BY t_in DESC').bind(now - 15 * DAY).run().results.entries()) for (const k of ['in', 'out']) if (c['t_' + k]) {
      const ok = i !== 2 || k === 'out', n = P.findIndex((p) => p[0] === c.uid); q(`UPDATE clock SET photo_${k} = ? WHERE id = ?`, ok ? 1 : 0, c.id);
      if (ok) q('INSERT INTO shots (clock, kind, at, img, small) VALUES (?, ?, ?, ?, ?)', c.id, k, c['t_' + k], face(n), face(n));
    }
    // Hai máy in MẪU, coi như đang kết nối
    q("UPDATE stores SET open = '07:00', close = '22:00', printer = 0, web = 1, wseen = 9e15, tprinter = 1, seen = 9e15, tseen = 9e15, bill = 'both', booking = CASE WHEN name = 'TQD' THEN 0 ELSE 1 END"); // bản xem thử: bill giấy + mã QR; NGT, DBP nhận đặt phòng
    // Lịch đã xếp và xin nghỉ MẪU cho ba ngày tới
    for (const [uid, n, k, why] of [['nv-mau-nhi-1', 1, 0], ['nv-mau-nhi-1', 3, 1], ['nv-mau-khoa1', 1, 0], ['nv-mau-thu-1', 2, 1, 'Lịch học'], ['nv-mau-phuong', 3, 0, 'Việc gia đình']]) {
      const day = dayOf(now + n * DAY), st = P.find((x) => x[0] === uid)[5]; q('DELETE FROM roster WHERE uid = ? AND day = ?', uid, day); q('DELETE FROM marks WHERE uid = ? AND day = ?', uid, day);
      q('INSERT INTO roster (uid, day, n, store, shift) VALUES (?, ?, 0, ?, ?)', uid, day, st, S[k][0] + '-' + st);
      if (why) q('INSERT INTO leaves (uid, day, why, at) VALUES (?, ?, ?, ?)', uid, day, why, now);
    }
    // Đăng ký tăng ca MẪU: có lý do, vài cái gần đây đang chờ, một cái không duyệt
    const W = ['Đông khách', 'Thay người nghỉ', 'Đóng cửa trễ', 'Chuẩn bị hàng'], OTS = new Q('SELECT id, uid FROM clock WHERE claim > 0 ORDER BY t_in DESC').run().results, seen = {};
    for (const [i, c] of OTS.entries()) { const k = seen[c.uid] = (seen[c.uid] || 0) + 1; q('UPDATE clock SET ot_why = ?, ot = CASE WHEN ? THEN NULL WHEN ? THEN 0 ELSE ot END, ot_by = CASE WHEN ? THEN NULL ELSE ? END WHERE id = ?', W[i % 4], k === 1 ? 1 : 0, k === 2 ? 1 : 0, k === 1 ? 1 : 0, 'Minh Dang', c.id); }
    // Tăng ca MẪU theo yêu cầu quản lý: một ca tăng ca xếp trước, một lần duyệt lương thường, hai người xin off tuần sau
    q('UPDATE roster SET ot = 1 WHERE uid = ? AND day = ?', 'nv-mau-khoa1', dayOf(now + DAY));
    { const r = new Q('SELECT id, claim FROM clock WHERE claim > 0 AND ot > 0 ORDER BY t_in DESC').run().results[1]; if (r) q("UPDATE clock SET ot = 0, plus = ?, ot_by = 'Minh' WHERE id = ?", r.claim, r.id); }
    for (const uid of ['nv-mau-nhi-1', 'nv-mau-thu-1']) { const w = new Q("SELECT day FROM wishes WHERE uid = ? AND day > ? ORDER BY day LIMIT 1").bind(uid, dayOf(now + 6 * DAY)).run().results[0]; if (w) q("UPDATE wishes SET shift = 'WO' WHERE uid = ? AND day = ?", uid, w.day); }
    q('INSERT INTO adj (id, uid, month, amount, why, by) VALUES (?, ?, ?, ?, ?, ?)', 'thuong-mau-1', 'nv-mau-phuong', today.slice(0, 7), 200000, 'Thưởng chuyên cần', 'Minh');
    // Giá cho thuê MẪU, bản thật đang tắt chờ giá
    q("UPDATE items SET sale = 1, price = CASE id WHEN 'thue-tv-01' THEN 50000 ELSE 100000 END WHERE id IN ('thue-tv-01', 'thue-meeting-room')");
    q("UPDATE items SET sale = 1 WHERE id = '09ff65df-646a-51b9-afd4-6dfb5f0f49c6'"); // thuê sảnh MẪU cũng đặt online được
    q("UPDATE cats SET service = 1, name = 'Dịch vụ' WHERE name = 'Cho thuê'"); // như bản thật: nhóm Dịch vụ
    // Trang Dịch vụ MẪU: hai phòng họp (nhóm Phòng họp) và Thuê TV (nhóm Thuê TV)
    q("INSERT INTO cats (id, name, pos, service) VALUES ('nhom-phong-hop', 'Phòng họp', 90, 1), ('nhom-thue-tv', 'Thuê TV', 91, 1)");
    q("UPDATE items SET name = 'Meeting Room 1', cat = 'nhom-phong-hop', sold = '{\"store-ngt\":[\"dine_in\"]}' WHERE id = 'thue-meeting-room'");
    q("INSERT INTO items (id, cat, name, price, sizes, tops, sale, sold, unit, gone, pos) SELECT 'thue-meeting-room-2', cat, 'Meeting Room 2', 150000, sizes, tops, sale, sold, unit, 0, pos + 1 FROM items WHERE id = 'thue-meeting-room'");
    q("INSERT INTO recurring (id, store, cat, amount, how, note, dom, since, until, active, skip, by, at) VALUES ('rc-ngt-rent', 'store-ngt', 'Tiền thuê', 25000000, 'bank', 'Mặt bằng NGT', 5, '2026-10', '', 1, '[]', 'Minh Dang', 0), ('rc-dbp-rent', 'store-c10', 'Tiền thuê', 32000000, 'bank', 'Mặt bằng DBP', 5, '2026-10', '', 1, '[]', 'Minh Dang', 0), ('rc-ngt-net', 'store-ngt', 'Internet', 330000, 'bank', 'Viettel', 8, '2026-10', '', 1, '[]', 'Minh Dang', 0)"); // chi phí cố định mẫu
    // Tầng cho thuê tháng của toà nhà NGT (MẪU): tầng 4 đã có hợp đồng, tầng 5 đang trống hiện trên trang Đặt phòng
    q("INSERT INTO cats (id, name, pos, service) VALUES ('nhom-tang-cho-thue', 'Tầng cho thuê', 92, 1)");
    q("INSERT INTO items (id, cat, name, price, sizes, tops, sale, sold, unit, gone, pos, descr) VALUES ('tang-4-ngt', 'nhom-tang-cho-thue', 'Tầng 4', 25000000, '[]', '[]', 1, '{\"store-ngt\":[\"dine_in\"]}', 'month', 0, 95, 'Tầng 4, 120m², máy lạnh, thang máy, phù hợp văn phòng 15 người'), ('tang-5-ngt', 'nhom-tang-cho-thue', 'Tầng 5', 22000000, '[]', '[]', 1, '{\"store-ngt\":[\"dine_in\"]}', 'month', 0, 96, 'Tầng 5, 120m², có sân thượng')");
    q("UPDATE items SET area = 120 WHERE id IN ('tang-4-ngt', 'tang-5-ngt')");
    q("INSERT INTO leases (id, store, item, tenant, phone, buyer, price, since, till, bill_day, note, last, gone, by, at) VALUES ('lease-xanh-life', 'store-ngt', 'tang-4-ngt', 'Công ty Xanh Life', '0901234567', '{\"tax\":\"0312345678\",\"legal\":\"Công ty TNHH Xanh Life\",\"address\":\"36/12 Nguyễn Gia Trí, Bình Thạnh, TP.HCM\",\"email\":\"\"}', 25000000, '2026-10-01', '', 5, '', '', 0, 'Minh Dang', 0)");
    q("UPDATE items SET descr = '8 chỗ ngồi, có TV 55 inch, bảng trắng, máy lạnh. Wifi riêng.' WHERE id = 'thue-meeting-room'"); q("UPDATE items SET descr = '14 chỗ ngồi, máy chiếu, hợp họp nhóm và workshop nhỏ.' WHERE id = 'thue-meeting-room-2'"); q("UPDATE items SET descr = 'TV 55 inch có chân đẩy, kèm dây HDMI.' WHERE id = 'thue-tv-01'");
    q("UPDATE items SET people = CASE id WHEN 'thue-meeting-room' THEN 8 WHEN 'thue-meeting-room-2' THEN 15 ELSE 20 END WHERE id IN ('thue-meeting-room', 'thue-meeting-room-2', '09ff65df-646a-51b9-afd4-6dfb5f0f49c6')"); q("UPDATE items SET stock = 2 WHERE id = 'thue-tv-01'"); // sức chứa phòng, số TV có sẵn
    q("UPDATE items SET cat = 'nhom-thue-tv', sold = '{\"store-ngt\":[\"dine_in\"]}' WHERE id = 'thue-tv-01'");
    q("UPDATE items SET sale = 0 WHERE id = 'thue-tv-01'"); // Thuê TV MẪU chưa cho đặt online: trang Dịch vụ vẫn hiện, khách gọi quán
    // Khuyến mãi MẪU
    const cat = (w) => new Q('SELECT id FROM cats WHERE gone = 0 AND name IN (' + w.map(() => '?').join(',') + ')', w).run().results.map((r) => r.id), K = { kind: 'percent', cap: 0, min: 0, cats: [], on: true };
    // Giờ trưa đông khách MẪU: tám bill đang chờ, nhiều món trùng nhau, để xem Bếp tự xếp việc
    const rush = () => {
      const I = (n) => items.find((x) => x.name === n), R = [[['Cà phê sữa Dừa', 1], ['Cà phê Muối', 1]], [['Cà phê sữa Dừa', 2, 'Ít Đá']], [['Bánh Wasan Cheese', 1], ['Cà phê Muối', 2]], [['Cà phê Sữa', 1, 'Ít Ngọt'], ['Cà phê sữa Dừa', 1]], [['Cà phê Muối', 1, 'Không Đá'], ['Bạc Xỉu', 1]], [['Cà phê sữa Dừa', 1, '', 'Để riêng đá'], ['Cà phê Sữa', 2]], [['Cà phê Muối', 1]], [['Bạc Xỉu', 2], ['Cà phê Sữa', 1]]], W8 = [12, 9, 8, 6, 5, 3, 2, 0];
      for (const st of ['store-ngt', 'store-c10', 'store-tqd']) new Q('SELECT id FROM orders WHERE store = ? ORDER BY received DESC, no DESC LIMIT 8', [st]).run().results.reverse().forEach((o, i) => { const l = R[i].map(([n, qty, t, note]) => { const p = I(n) || items[0]; return { item: p.id, name: p.name, size: '', tops: t ? [{ name: t, price: 0 }] : [], note: note || '', qty, sum: p.price * qty }; }), sum = l.reduce((x, y) => x + y.sum, 0); q('UPDATE orders SET lines = ?, total = ?, given = ?, discount = 0, promo = NULL, received = ?, refund_at = NULL WHERE id = ?', JSON.stringify(l), sum, sum, now - W8[i] * 6e4 - 2e4, o.id); });
    };
    const promos = [
      // Bốn chương trình thật đang chạy ở Mepos ngày 19/12/2026 (đồng giá, khai trương) và mức giảm thu ngân bấm tay ở NGT
      { ...K, id: 'km-kem-muoi', name: 'Kem Muối 29k', kind: 'price', value: 29000, items: ['fa06203e-2e54-55fd-8e20-53da19b47938'], sources: ['dine_in', 'takeaway'], stores: ['store-c10', 'store-tqd'], from: '2026-02-18', to: '2027-02-18' },
      { ...K, id: 'km-oi-hong', name: 'Ổi Hồng 39k', kind: 'price', value: 39000, items: ['7d0dff32-d9ce-5216-a0db-88fd7501855e'], sources: ['dine_in', 'takeaway'], stores: ['store-c10', 'store-tqd'], from: '2026-02-18', to: '2027-02-18' },
      { ...K, id: 'km-khai-truong', name: 'Khai Trương 15%', value: 15, cats: new Q("SELECT id FROM cats WHERE gone = 0 AND name NOT IN ('Special Robusta', 'Khác', 'Cho thuê')").run().results.map((r) => r.id), sources: ['dine_in', 'takeaway'], stores: ['store-ngt'], from: '2026-06-24', to: '2027-02-28' },
      { ...K, id: 'km-tay-20', name: 'Giảm 20% tại quầy', value: 20, hand: true, sources: ['dine_in', 'takeaway'], stores: ['store-ngt'] },
      { ...K, id: 'km-matcha', name: 'Matcha Edition Group (Grab)', kind: 'itempct', value: 15, items: new Q("SELECT id FROM items WHERE gone = 0 AND name LIKE '%matcha%' LIMIT 5").run().results.map((r) => r.id), sources: ['grab'], stores: [] },
      { ...K, id: 'km-mua2tang1', name: 'Mua 2 tặng 1 trà', kind: 'bxgy', buy: 2, get: 1, value: 100, cats: new Q("SELECT id FROM cats WHERE gone = 0 AND name LIKE '%trà%' LIMIT 1").run().results.map((r) => r.id), sources: ['dine_in', 'takeaway'], stores: [] },
      { ...K, id: 'km-combo-sang', name: 'Combo sáng', kind: 'combo', value: 59000, cats: new Q("SELECT DISTINCT c.id FROM cats c JOIN items i ON i.cat = c.id AND i.gone = 0 WHERE c.gone = 0 AND c.name <> 'Cho thuê' LIMIT 2").run().results.map((r) => r.id), sources: ['dine_in', 'takeaway'], stores: [], days: [1, 2, 3, 4, 5], t1: '07:00', t2: '10:00' }];
    for (const p of promos) await put('/promos/' + p.id, p);
    // Ba khách anh Minh đưa, gắn vào vài đơn mẫu để xem
    const CL = [['khach-luan-01', 'Luan', '0368582413', ''], ['khach-vule-01', 'Vu Le', '0397879420', ''], ['khach-vietanh1', 'Viet Anh', '0905788758', '']];
    for (const [id, name, phone, note] of CL) await put('/clients/' + id, { name, phone, note });
    // Đơn MẪU 8 ngày
    const items = new Q('SELECT id, cat, name, price, sold FROM items WHERE gone = 0 AND LENGTH(unit) = 0 AND price < 100000 ORDER BY pos').run().results;
    DB.run('BEGIN');
    for (let d = 7; d >= 0; d--) {
      const day = dayOf(now - d * DAY), open = Date.parse(day + 'T07:00:00+07:00'), a0 = d || now > open + 36e5 ? open : now - 36e5, span = d ? 14 * 36e5 : now - a0, c = 24 + rnd(16);
      for (let i = 1; i <= c; i++) {
        const st = ['store-ngt', 'store-c10', 'store-tqd'][i % 3], src = rnd(10), app = src > 7 ? ['Shopee', 'Grab', 'Be'][rnd(3)] : null, type = app ? 'app' : src < 5 ? 'dine_in' : 'takeaway', mode = app ? 'app' : rnd(5) < 3 ? 'transfer' : 'cash', at = a0 + Math.floor((span * i) / (c + 1)), back = rnd(30) === 0, ch = app ? app.toLowerCase() : type, who = !app && i % 4 === 0 ? CL[(i + d) % CL.length][0] : null, sold = items.filter((p) => soldIn(JSON.parse(p.sold), st, ch));
        const l = Array.from({ length: 1 + rnd(3) }, () => { const p = sold[rnd(sold.length)], qty = rnd(5) ? 1 : 2; return { item: p.id, name: p.name, size: '', tops: rnd(6) ? [] : [{ name: 'Ít đá', price: 0 }], note: '', qty, sum: p.price * qty, cat: p.cat }; });
        const gross = l.reduce((x, y) => x + y.sum, 0), km = bestPromo(promos, { store: st, ch, app: !!app, at, pick: st === 'store-ngt' && i % 2 ? 'km-tay-20' : '', lines: l.map((x) => ({ ...x, base: x.sum / x.qty })) }), total = gross - (km?.off || 0);
        q('INSERT INTO orders (id, day, no, at, received, uid, seller, type, mode, given, total, memo, lines, app, app_id, discount, promo, refund_at, refund_how, refund_why, refund_by, store, ch, ch_name, client) VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)', `don-mau-${d}-${i}`, dayOf(at), Math.ceil(i / 3), at, at, 'x', 'Cashier ' + st.slice(6).toUpperCase(), type, mode, mode === 'cash' ? Math.ceil(total / 50000) * 50000 : total, total, 'GAM' + (100000 + rnd(899999)), JSON.stringify(l.map(({ cat: _, ...x }) => x)), app, app && app[0] + 'F-' + (1000 + rnd(8999)), km?.off || 0, km?.name || null, back ? at + 6e5 : null, back ? mode : null, back ? 'Khách đổi ý' : null, back ? 'Minh' : null, st, ch, app || (type === 'dine_in' ? 'Tại quán' : 'Mang đi'), who);
      }
    }
    DB.run('COMMIT');
    { // Chín tuần trước đó MẪU, chép từ tuần vừa rồi và bớt vài đơn, để xem so sánh tuần và tháng
      const cols = new Q("SELECT name FROM pragma_table_info('orders')").run().results.map((r) => r.name), pick = (k) => cols.map((c) => (c === 'id' ? `id || '-w${k}'` : c === 'day' ? `date(day, '-${7 * k} days')` : ['at', 'received'].includes(c) ? `${c} - ${k * 7 * 864e5}` : c)).join(', ');
      for (let k = 1; k <= 9; k++) DB.run(`INSERT INTO orders (${cols.join(', ')}) SELECT ${pick(k)} FROM orders WHERE day < '${today}' AND day >= '${dayOf(now - 7 * DAY)}' AND refund_at IS NULL AND (rowid * 7 + ${k}) % 9 >= ${k % 4}`);
    }
    q("UPDATE orders SET vat = ROUND(total * 8.0 / 108) WHERE vat IS NULL");
    q("UPDATE channels SET fee = 20 WHERE kind = 'app'"); q("UPDATE channels SET fvat = 8 WHERE kind = 'app'"); q("UPDATE channels SET askfee = 1 WHERE id = 'shopee'"); q("UPDATE orders SET fee = ROUND(total * 20 / 100.0) WHERE ch IN (SELECT id FROM channels WHERE kind = 'app')"); q("UPDATE orders SET fee_vat = ROUND(fee * 8 / 100.0), fee = fee + ROUND(fee * 8 / 100.0) WHERE fee > 0"); // mẫu: app nào cũng ăn 20% hoa hồng, để xem Net // đơn mẫu: VAT 8% đã gồm trong giá, như đơn cũ trên thật
    q("INSERT INTO kitchen (id, store, ticks, done, at) SELECT id, store, '[]', received, received FROM (SELECT id, store, received, ROW_NUMBER() OVER (PARTITION BY store ORDER BY received DESC) r FROM orders WHERE day >= ?) WHERE r > 8", dayOf(now - DAY)); // tám đơn mới nhất mỗi quán còn chờ ở bếp
    rush();
    await put('/channels/grab_offline', { name: 'Grab Offline', kind: 'app', noid: true }); q("UPDATE channels SET pos = CASE id WHEN 'grab_offline' THEN 4 WHEN 'be' THEN 5 ELSE pos END"); q("UPDATE stores SET channels = json_insert(channels, '$[#]', 'grab_offline')"); q('UPDATE stores SET tables = 20'); q("UPDATE companies SET bank_url = 'https://business.techcombank.com.vn'"); q("UPDATE companies SET bank_bin = '' WHERE id = 'company-platformy'");
    // Thương hiệu mẫu: GAM Coffee bán thêm Bánh Mì Capsule tại NGT, gian Grab riêng. Món bánh mì thuộc nhóm của thương hiệu này
    q("INSERT INTO brands (id, name, color, pos) VALUES ('br-banhmi', 'Bánh Mì Capsule', '#c0392b', 0)");
    q("INSERT INTO cats (id, name, pos, brand) VALUES ('nhom-banh-mi', 'Bánh mì', 95, 'br-banhmi')");
    q("INSERT INTO items (id, cat, name, price, sizes, tops, sale, sold, unit, gone, pos) VALUES ('banhmi-thit-nguoi', 'nhom-banh-mi', 'Bánh mì thịt nguội', 35000, '[]', '[]', 1, '{}', '', 0, 1), ('banhmi-ga-xe', 'nhom-banh-mi', 'Bánh mì gà xé', 38000, '[]', '[]', 1, '{}', '', 0, 2)");
    await put('/channels/grab_banhmi', { name: 'Grab Bánh Mì', kind: 'app', fee: 25 }); q("UPDATE channels SET brand = 'br-banhmi' WHERE id = 'grab_banhmi'"); q("UPDATE stores SET channels = json_insert(channels, '$[#]', 'grab_banhmi') WHERE id = 'store-ngt'");
    q("UPDATE stores SET city = 'Sài Gòn'");
    q("INSERT INTO stores (id, name, full, company, address, active, channels, pos, city, depot) VALUES ('store-kho', 'KHO', 'Kho tổng GAM', 'company-gam', '36/12 Nguyễn Gia Trí', 1, '[]', 9, 'Sài Gòn', 1)"); q("INSERT INTO settings (k, v) VALUES ('xfer_markup', '3') ON CONFLICT(k) DO UPDATE SET v = '3'"); q("UPDATE stores SET partner = 1 WHERE id = 'store-ngt'"); q("INSERT INTO cats (id, name, tem, vat, service, brand, ptype, share, pos) VALUES ('nhom-ky-gui', 'Thời trang Mẫu', 0, '', 0, '', 'partner', 60, 99)"); q("INSERT INTO items (id, cat, name, price, sizes, tops, sale, sold, unit, pic, combo, descr, pos) VALUES ('ao-thun-mau', 'nhom-ky-gui', 'Áo thun GAM × Mẫu', 250000, '[{\"name\":\"\",\"price\":250000}]', '[]', 1, '{}', '', '', '[]', 'Cotton 100%, size S–XL', 999)"); q("UPDATE stores SET depot_of = 'store-kho' WHERE id IN ('store-c10', 'store-tqd')"); q("UPDATE stores SET depot_of = 'store-kho', markup = 3 WHERE id = 'store-ngt'");
    // Kho, công thức, mua hàng, chi phí, chốt két, thiết bị MẪU
    // Kho MẪU: nguyên liệu, giá, công thức thật từ recipes.xlsx (kho-data.js). Sổ kho bắt đầu 8 ngày trước để các đơn mẫu được trừ kho
    await put('/sups/ncc-mau-roastery', { name: 'Công ty TNHH Rang Xay Cà Phê Mẫu', short: 'Nhà rang mẫu', phone: '0900000001' }); await put('/sups/ncc-mau-baobi', { name: 'Bao bì mẫu', phone: '0900000002' });
    for (const [id, code, name, kind, unit, pack, pack_name, cost] of KHO_INGS) {
      q('INSERT INTO ings (id, code, name, kind, unit, pack, pack_name, cost, priced, low, sup) VALUES (?,?,?,?,?,?,?,?,?,?,?)', id, code, name, kind, unit, pack, pack_name, cost, kind === 'prep' ? 0 : 1, kind === 'prep' ? 0 : pack * 2, kind === 'pack' ? 'ncc-mau-baobi' : kind === 'prep' ? '' : 'ncc-mau-roastery');
      if (kind !== 'prep' && pack_name && pack_name !== unit && pack > 0) q('INSERT OR IGNORE INTO ing_units (ing, unit, factor) VALUES (?,?,?)', id, pack_name, pack);
      if (kind !== 'prep') q("INSERT INTO ing_prices (ing, price, from_at, in_price, in_unit, by, at) VALUES (?,?,0,?,?,'nhập ban đầu',0)", id, cost, cost * pack, pack_name);
    }
    for (const [owner, size, ing, qty] of KHO_REC) q('INSERT OR IGNORE INTO recipes (owner, size, ing, qty) VALUES (?,?,?,?)', owner, size, ing, qty);
    for (const sql of KHO_SPLIT) DB.exec(sql); // chuyển sang công thức có phiên bản, giống migration 0046
    DB.exec(GAM_SEED);
    DB.exec(GAM_STORES); // tên đầy đủ các quán và C10 đổi thành DBP, giống file nạp lên live
    for (const [id, v] of Object.entries(LIVE_PICS)) q('UPDATE items SET pic = ? WHERE id = ?', v, id); // món có ảnh như live
    q("INSERT INTO settings (k, v) VALUES ('shop_sold', ?) ON CONFLICT(k) DO UPDATE SET v = excluded.v", JSON.stringify({ at: 4e12, n: LIVE_SOLD })); // số đã bán như live
    q("UPDATE settings SET v = ? WHERE k = 'ledger_from'", String(now - 8 * DAY));
    { const its = DB.exec("SELECT id, cat, sizes FROM items WHERE gone = 0 AND combo = '[]' ORDER BY pos LIMIT 2")[0]?.values || []; if (its.length === 2) q("INSERT OR IGNORE INTO items (id, cat, name, price, sizes, tops, sale, sold, unit, combo, pos) VALUES ('combo-mau-sang', ?, 'Combo sáng (mẫu)', 55000, '[]', '[]', 1, '{}', '', ?, 999)", its[0][1], JSON.stringify(its.map(([id, , sz]) => ({ item: id, size: JSON.parse(sz)[0]?.id || '', qty: 1 })))); }
    const ING = (name) => KHO_INGS.find((x) => x[2] === name)[0], post = (p, b) => must('POST', p, b, tk), ST = ['store-ngt', 'store-c10', 'store-tqd'];
    for (const st of [...ST, 'store-kho']) for (const [i, x] of KHO_INGS.entries()) if (x[3] !== 'prep') q("INSERT INTO ledger (k, at, made, store, ing, qty, cost, kind, by, note) VALUES (?,?,?,?,?,?,?,'OPENING','Mẫu','Tồn đầu kỳ mẫu')", `open:${st}:${x[0]}`, now - 8 * DAY, now, st, x[0], x[5] * (3 + (i % 5)), x[7]);
    const buy = (n, st, sup, d, ls, done) => put('/buys/don-mua-mau' + n, { store: st, sup, day: dayOf(now - d * DAY), bill: done ? 'HD00' + n : '', lines: ls.map(([nm, qty, price]) => ({ ing: ING(nm), qty, price })), quick: done ? { got: true, inv: true, paid: n === 1, how: 'bank' } : null }); // mẫu: đơn 1 nhận + hoá đơn + đã trả, đơn 2 nhận + hoá đơn chưa trả
    await buy(1, 'store-kho', 'ncc-mau-roastery', 4, [['Cà phê hạt rang GAM', 5000, 2555000], ['Sữa đặc La Rose 1kg', 6000, 239000]], true); await buy(2, 'store-kho', 'ncc-mau-baobi', 2, [['Ly pet 532ml', 1000, 552000], ['Nắp cầu ly 532-700ml Ø 98', 1000, 195000]], true); await buy(3, 'store-kho', 'ncc-mau-roastery', 0, [['Cà phê hạt rang GAM', 3000, 1533000]], false);
    await put('/prs/yeu-cau-mau1', { store: 'store-tqd', day: dayOf(now), need: dayOf(now + 2 * DAY), note: 'Sắp hết sữa', lines: [{ ing: ING('Sữa tươi không đường Dalatmilk 950ml'), qty: 9500 }] }); // yêu cầu mua mẫu chờ duyệt
    await post('/kho/move', { kind: 'waste', store: 'store-ngt', note: 'Hết hạn', rows: [{ ing: ING('Sữa tươi không đường Dalatmilk 950ml'), qty: 1900 }] });
    // Chuyển kho MẪU: một phiếu nhận đủ, một phiếu NGT nhận thiếu chờ kho xác nhận, hai phiếu đang giao tới NGT và TQD
    const xf = async (to, ls, note = '') => (await post('/kho/move', { kind: 'transfer', store: 'store-kho', to, note, rows: ls.map(([n, qty]) => ({ ing: ING(n), qty })) })).id;
    await post('/kho/xget/' + (await xf('store-c10', [['Ly pet 532ml', 100], ['Sữa đặc La Rose 1kg', 2000]])), { lines: [] });
    await post('/kho/xget/' + (await xf('store-ngt', [['Sữa đặc La Rose 1kg', 3000], ['Ly pet 532ml', 200]])), { lines: [{ ing: ING('Sữa đặc La Rose 1kg'), got: 2000, why: 'Thiếu' }] });
    await xf('store-ngt', [['Sữa tươi không đường Dalatmilk 950ml', 9500], ['Ly pet 532ml', 150]], 'Giao chiều'); await xf('store-tqd', [['Cà phê hạt rang GAM', 1000]]);
    while ((await post('/kho/sweep', {})).done); // trừ kho các đơn mẫu
    // Mã nào âm thì nhập thêm MẪU, để còn đủ hết, vài giờ, vài ngày khác nhau
    for (const st of ST) for (const [i, r] of new Q("SELECT ing, SUM(qty) qty, -SUM(CASE WHEN kind = 'SALE' THEN qty ELSE 0 END) used FROM ledger WHERE store = ? GROUP BY ing HAVING used > 0 ORDER BY qty / used").bind(st).run().results.entries()) {
      const per = r.used / 8, want = [0, 0.6, 1.4, 2.3, 5, 8, 12][(i + ST.indexOf(st)) % 7] * per; if (r.qty < want || r.qty <= 0) q("INSERT INTO ledger (k, at, made, store, ing, qty, cost, kind, by, note) VALUES (?,?,?,?,?,?,0,'PURCHASE','Mẫu','Nhập thêm mẫu')", `them:${st}:${r.ing}`, now - 2 * DAY, now, st, r.ing, want - r.qty);
    }
    await put('/kho/count/dem-mau-ngt', { store: 'store-ngt', scope: 'daily', lines: ['Sữa đặc La Rose 1kg', 'Sữa tươi không đường Dalatmilk 950ml', 'Cà phê hạt rang GAM', 'Ly pet 532ml', 'Nắp cầu ly 532-700ml Ø 98'].map((n, i) => ({ ing: ING(n), raw: i === 4 ? '' : String(1000 + i * 250), qty: i === 4 ? null : 1000 + i * 250 })) });
    for (const [n, st, cat, amount, how, note] of [[1, 'store-ngt', 'Tiền thuê', 25000000, 'bank', ''], [2, 'store-c10', 'Tiền thuê', 30000000, 'bank', ''], [3, 'store-ngt', 'Tiền điện', 4200000, 'bank', 'Kỳ trước'], [4, '', 'Quảng cáo', 3000000, 'bank', 'Facebook'], [5, 'store-ngt', 'Vật dụng', 85000, 'till', 'Linh: mua đá']]) await put('/expenses/chi-mau-' + n, { store: st, day: today, cat, amount, how, note });
    for (const [n, st, d, diff] of [[1, 'store-ngt', 2, 0], [2, 'store-c10', 1, -20000], [3, 'store-ngt', 1, 0]]) q('INSERT INTO tills (id, store, day, from_at, at, open, sales, backs, outs, counted, keep, diff, note, by) VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?)', 'ket-mau-00' + n, st, dayOf(now - d * DAY), now - (d + 1) * DAY, now - d * DAY, 500000, 620000, 0, 50000, 1070000 + diff, 500000, diff, diff ? 'Đếm lại hai lần' : '', 'Linh Mai');
    for (const [n, st, name, next, gs, price] of [[1, 'store-ngt', 'Máy pha cà phê', dayOf(now + 4 * DAY), 'ok', 85000000], [2, 'store-c10', 'Máy xay', '', 'fix', 18000000], [3, 'store-tqd', 'Tủ lạnh', dayOf(now + 60 * DAY), 'ok', 12000000]]) await put('/gear/may-mau-' + n, { store: st, name, next, st: gs, price, bought: '2025-03-01', serial: 'MAU-' + n });
    await post('/gearlog/may-mau-3', { day: today, note: 'Thay ron cửa', cost: 350000, next: dayOf(now + 60 * DAY) });
    q("UPDATE ings SET stocked = 1 WHERE kind = 'prep' AND name IN ('Nước cốt hồng trà', 'Sữa hỗn hợp')"); // bản xem thử: hai thành phẩm sản xuất ở kho tổng
    if (window === parent) localStorage.setItem('gam_session', JSON.stringify(s)); else localStorage.removeItem('gam_session'); /* trong khung xem thử thì bắt đầu từ màn hình đăng nhập */ localStorage.setItem('gam_store', '"store-ngt"'); save();
  }
  const ready = (async () => {
    const SQL = await initSqlJs(); NEW = (b) => new SQL.Database(b);
    let old = box.sql; if (!old) try { const s = localStorage.getItem(KEY); if (s) old = Uint8Array.from(atob(s), (c) => c.charCodeAt(0)); } catch {}
    DB = new SQL.Database(old); box.DB = DB; // cho kịch bản test chạy SQL thẳng
    if (!old) { MIGRATIONS.length && DB.exec('SELECT 1'); DB.run('CREATE TABLE IF NOT EXISTS tries (k TEXT PRIMARY KEY, n INTEGER NOT NULL, until INTEGER NOT NULL)'); MIGRATIONS[0] = MIGRATIONS[0].replace('CREATE TABLE tries', 'CREATE TABLE IF NOT EXISTS tries'); await seed(); }
  })();
  // MePOS giả cho bản xem thử: đăng nhập, danh sách quán, vài bill mẫu của hôm nay
  const MP = (() => {
    const t0 = Date.now() - 3 * 36e5, iso = (t) => new Date(t + 7 * 36e5).toISOString().slice(0, 19);
    const bills = [[601, 1, 4, 'Thu ngân 2', [['Cà phê Muối (Ly)', 1, 50000], ['Trà Sữa Sen (Ly)', 2, 49000]], 148000, 0, 148000], [602, 0, 4, 'Thu ngân 1', [['Bạc Xỉu (Ly)', 1, 45000]], 45000, 45000, 0], [603, 2, 4, 'Thu ngân 2', [['Cà phê Muối (Ly)', 2, 50000]], 80000, 0, 80000], [604, 1, 4, 'Thu ngân 1', [['Món lạ không có ở GAM', 1, 30000]], 30000, 30000, 0], [605, 1, 2, 'Thu ngân 1', [['Bạc Xỉu (Ly)', 1, 45000]], 45000, 45000, 0]];
    const rows = (rid) => bills.map(([Id, OrderType, OrderStatus, CashierName, ls, TotalAmount, ReceivedCash, ReceivedCard], i) => ({ Id: rid * 1000 + Id, OrderType, OrderStatus, CashierName, EmployeeName: CashierName, InDate: iso(t0 + i * 17 * 60000), OutDate: OrderStatus === 1 ? null : iso(t0 + i * 17 * 60000 + 90000), OrderNumber: `DEC-${Id}`, TableName: OrderType === 2 ? 'Grab' : OrderType === 0 ? 'Bàn 3' : '', DeliveryPartner: OrderType === 2 ? 'Grab' : '', TotalAmount, SubAmount: ls.reduce((n, l) => n + l[1] * l[2], 0), ReceivedCash, ReceivedCard, ReceivedMember: 0, lines: ls }));
    return async (url, opt) => {
      const u = new URL(url), p = u.pathname, q = u.searchParams, json = (d) => ({ ok: true, status: 200, headers: { getSetCookie: () => [] }, text: async () => JSON.stringify(d) });
      await new Promise((f) => setTimeout(f, 80));
      if (p === '/Home/About') { const b = new URLSearchParams(opt.body); return b.get('Email') === 'gam@mepos' && b.get('Password') === 'xemthu' ? { ok: false, status: 302, headers: { getSetCookie: () => ['PosLogin=mau; path=/'] }, text: async () => '' } : { ok: true, status: 200, headers: { getSetCookie: () => [] }, text: async () => 'account_invalid_email_password' }; }
      if (!opt.headers?.Cookie) return { ok: false, status: 302, headers: { getSetCookie: () => [] }, text: async () => '' };
      if (p.startsWith('/api/common/GetMyRestaurantsToManage')) return json([{ Id: 600440, Name: '(HEAD) Chuỗi GAM Coffee (HEAD)' }, { Id: 600830, Name: 'GAM Coffee - NGT' }, { Id: 600831, Name: 'GAM Coffee - C10' }, { Id: 600832, Name: 'GAM Coffee - Trương Quốc Dung' }]);
      if (p.startsWith('/api/sale/GetListOrderByRestaurant')) { const rid = Number(q.get('restaurantId')), l = q.get('fromdate') === q.get('todate') && /^\d+ \w+ \d+$/.test(q.get('fromdate')) && rid !== 600440 ? rows(rid).map(({ lines, ...o }) => o) : []; return json({ Items: { Items: Number(q.get('pageIndex')) ? [] : l, TotalResult: l.length }, summary: {} }); }
      if (p.startsWith('/api/sale/Pos_GetSaleOrderDetail')) { const id = Number(q.get('orderId')), o = rows(Math.floor(id / 1000)).find((x) => x.Id === id); return json((o?.lines || []).map(([DishName, Qty, UnitPrice]) => ({ DishName, Qty, UnitPrice, TotalAmount: Qty * UnitPrice, KitchenNote: '', GroupName: 'Mẫu', Status: false }))); }
      return { ok: false, status: 404, headers: { getSetCookie: () => [] }, text: async () => 'not found' };
    };
  })();
  const rawFetch = window.fetch.bind(window);
  window.fetch = async (url, opt = {}) => {
    if (/\.mp3$|say-pack\d\.json$/.test(String(url))) return rawFetch(url);
    if (String(url).startsWith('https://merchant.mepos.vn')) return MP(String(url), opt);
    await ready; if (box.sql && box.sql !== mine) { mine = box.sql; DB = NEW(mine); } // khung bên cạnh vừa ghi thì đọc lại
    await new Promise((f) => setTimeout(f, 60));
    if (!box.net) throw new TypeError('offline');
    const m = opt.method || 'GET', b = opt.body ? JSON.parse(opt.body) : {}, path = url.slice(4);
    const r = await call(m, path, b, FREE ? 'Bearer ' + localStorage.getItem('mock_token') : opt.headers?.Authorization, opt.headers || {});
    if (m !== 'GET' && path !== '/screen') save();
    if (path === '/print' && r.status < 400) showSlips(b);
    return { ok: r.status < 400, status: r.status, json: async () => r.data };
  };
  // Màn hình khách đứng một mình thì không có Cashier gửi bill sang, nên chạy lần lượt các cảnh mẫu: chào, đang gọi món, mã QR, cảm ơn
  if (FREE && location.hash === '#screen') (async () => {
    await ready; await new Promise((ok) => { const e = Object.assign(document.createElement('script'), { src: 'qrcode.js', onload: ok }); document.head.append(e); });
    const ch = new BroadcastChannel('gam-screen'), say = (s) => ch.postMessage({ store: 'store-ngt', s }), wait = (t) => new Promise((ok) => setTimeout(ok, t));
    const l = [{ q: '1', n: 'Cà phê Muối', t: '', s: 50000 }, { q: '2', n: 'Cà phê sữa Dừa (M)', t: '+ Ít Đá', s: 84000 }], bill = (k) => { const x = l.slice(0, k), sub = x.reduce((n, i) => n + i.s, 0), off = Math.round(sub * 0.15); return { lines: x, items: k === 1 ? 1 : 3, sub, cuts: [{ n: 'Khai Trương 15%', off }], total: sub - off }; }, b = bill(2), memo = 'GAM123456', acc = { bank_bin: '970436', bank_acc: 'MAUPLATFORMY' };
    for (;;) { say({ st: 'idle' }); await wait(4000); say({ st: 'cart', ...bill(1) }); await wait(2000); say({ st: 'cart', ...b }); await wait(4000); say({ st: 'transfer', ...b, qr: vietqr(acc, b.total, memo), bank: 'Tài khoản mẫu, đừng quét', acc: acc.bank_acc, memo }); await wait(7000); say({ st: 'done', ...b, no: '#009', when: Date.now(), mode: 'transfer', change: 0 }); await wait(7000); }
  })();
  // Thẻ <img> không đi qua fetch giả ở trên, nên ảnh món được lấy thẳng từ database mẫu
  const pics = () => document.querySelectorAll('img[src^="/api/shop/photo/"], img[src^="/api/shop/logo/"], img[src^="/api/shop/sphoto/"], img[src^="/api/avatar/"]').forEach(async (i) => { const s = i.getAttribute('src'), id = (s.includes('/logo/') ? 'ch:' : s.includes('/avatar/') ? 'av:' : '') + s.split('/').pop().split('?')[0]; i.removeAttribute('src'); await ready; const p = new Q('SELECT data FROM photos WHERE item = ?', [id]).run().results[0]; if (p) i.src = 'data:image/jpeg;base64,' + p.data; else if (LIVE_PICS[id]) i.src = 'img/p/' + id + '.jpg'; });
  new MutationObserver(pics).observe(document, { childList: true, subtree: true });
  // Bản xem thử không có file cài đặt
  addEventListener('click', (e) => { if (e.target.closest?.('a[href="/gam-print.exe"]')) { e.preventDefault(); toast('GAM Print can be downloaded after deploy'); } }, true);
  // Chỉ để xem thử: vẽ lại hai tờ giấy mà hai máy in sẽ in ra
  const showSlips = (b) => {
    document.querySelector('#slips')?.remove();
    const box1 = document.createElement('div'); box1.id = 'slips'; box1.popover = 'manual';
    box1.style.cssText = 'position:fixed;inset:auto 12px 84px auto;margin:0;display:flex;gap:12px;align-items:flex-end;max-height:92vh;max-width:94vw;flex-wrap:wrap;overflow:auto;padding:12px;border:0;border-radius:16px;background:#2b2a28e6;color:#fff;font-size:13px;cursor:pointer';
    for (const [t, pages] of [['Bill + kitchen printer', b.pages || []], ['Sticker printer', b.tem || []]]) for (const p of pages) {
      const c = document.createElement('canvas'), H = p.bands.reduce((n, [h]) => n + h, 0); c.width = p.width; c.height = H; const cw = p.width === 576 ? 210 : p.width === 384 ? 152 : 105; const x = c.getContext('2d'); let y0 = 0;
      for (const [h, d] of p.bands) { const bin = atob(d), img = x.createImageData(p.width, h), bpr = p.width / 8; for (let i = 0; i < p.width * h; i++) { const on = bin.charCodeAt(((i / p.width) | 0) * bpr + ((i % p.width) >> 3)) & (128 >> (i % p.width & 7)); img.data.fill(on ? 20 : 255, i * 4, i * 4 + 3); img.data[i * 4 + 3] = 255; } x.putImageData(img, 0, y0); y0 += h; }
      const f = document.createElement('figure'); f.style.cssText = 'margin:0;flex:none;width:' + cw + 'px'; c.style.cssText = 'width:' + cw + 'px;display:block;border-radius:4px'; f.append(Object.assign(document.createElement('figcaption'), { textContent: t, style: 'margin:0 0 6px;font-weight:600' }), c); box1.append(f);
    }
    box1.onclick = () => box1.remove(); document.body.append(box1); box1.showPopover(); setTimeout(() => box1.remove(), 12000);
  };
  // Khung xem thử thường không được mở camera: khi đó dùng một hình vẽ thay cho camera
  const real = navigator.mediaDevices?.getUserMedia?.bind(navigator.mediaDevices), fake = async () => {
    const c = Object.assign(document.createElement('canvas'), { width: 480, height: 480 }), x = c.getContext('2d'); let t = 0;
    const draw = () => { x.fillStyle = '#cfe3d6'; x.fillRect(0, 0, 480, 480); x.fillStyle = '#4d7a60'; const y = Math.sin(t++ / 6) * 6; x.beginPath(); x.arc(240, 190 + y, 80, 0, 7); x.fill(); x.beginPath(); x.ellipse(240, 480 + y, 165, 165, 0, 0, 7); x.fill(); };
    draw(); setInterval(draw, 100); return c.captureStream(10);
  };
  try { Object.defineProperty(navigator, 'mediaDevices', { value: { getUserMedia: async (o) => { if (box.nocam) throw new Error('nocam'); try { return await real(o); } catch (e) { if (!o?.video) throw e; return fake(); } } }, configurable: true }); } catch {}
  try { Object.defineProperty(navigator, 'serviceWorker', { value: { register: async () => {} }, configurable: true }); } catch {}
  try { Object.defineProperty(navigator, 'locks', { value: undefined, configurable: true }); } catch {}
  // Link giữa các trang thì đổi màn hình ngay trong khung, không mở tab mới
  document.addEventListener('click', (e) => { const a = e.target.closest?.('a[href]'), n = a?.getAttribute('href').match(/^\/?(order|admin|report)\.html$/)?.[1]; if (n && box.go) { e.preventDefault(); box.go(n); } }, true);
  const click = HTMLAnchorElement.prototype.click;
  HTMLAnchorElement.prototype.click = function () { if (this.download) toast(LANG === 'en' ? 'Downloads only work on the live site' : 'Bản xem thử không tải file được, bản thật thì tải được'); else click.call(this); };
}

// Bản xem thử: khung không cho dùng định vị và camera thật, nên coi như đang đứng ở NGT và chụp ảnh vẽ sẵn
{ const g = { getCurrentPosition: (ok) => setTimeout(() => ok({ coords: window.GEO_TEST || { latitude: 10.8012, longitude: 106.7161, accuracy: 20 } }), 300) }; try { Object.defineProperty(navigator, 'geolocation', { value: g, configurable: true }); } catch {}
  const mic = navigator.mediaDevices?.getUserMedia?.bind(navigator.mediaDevices), cam = async (o) => { if (!o?.video && mic) return mic(o); const c = document.createElement('canvas'); c.width = c.height = 400; const x = c.getContext('2d'), dr = () => { x.fillStyle = '#d9cfc2'; x.fillRect(0, 0, 400, 400); x.fillStyle = '#8a6a4f'; x.beginPath(); x.arc(200, 165, 75, 0, 7); x.fill(); x.beginPath(); x.ellipse(200, 370, 140, 110, 0, 0, 7); x.fill(); }; dr(); setInterval(dr, 200); return c.captureStream(5); };
  try { const md = navigator.mediaDevices || {}; md.getUserMedia = cam; if (!navigator.mediaDevices) Object.defineProperty(navigator, 'mediaDevices', { value: md, configurable: true }); } catch {} }
