// Kho tự động (bộ tài liệu GAM 20/12/2026). Sổ kho (bảng ledger) chỉ ghi thêm: tồn = tổng các dòng, sai thì ghi dòng đảo.
// Bill thanh toán xong thì ghi dòng SALE cho từng nguyên liệu và bao bì, cùng giá vốn từng dòng món (sale_costs) lúc bán.
const R = Math.round, KINDS = ['food', 'own', 'resale', 'pack', 'prep'], UNITS = ['g', 'ml', 'cái'], TEMPS = ['', 'hot', 'iced'], OTYPES = ['', 'dine_in', 'takeaway', 'delivery'], FX = ['none', 'add', 'temp', 'item'];
export const KHO_PERMS = ['cost', 'price', 'recipe', 'catalog', 'count', 'count_book', 'loss', 'adjust', 'purchase', 'receive', 'transfer_fix', 'waste', 'togo', 'void_mark', 'pay_fix', 'void', 'period', 'einv'];
const OUT = ['WASTE', 'TEST', 'INTERNAL'], MOVE_KIND = { waste: 'WASTE', test: 'TEST', internal: 'INTERNAL' };

// Loại đơn từ kênh bán: tại quán / mang đi / app giao hàng
export const otypeOf = (ch, chans) => (ch === 'dine_in' ? 'dine_in' : ch === 'takeaway' ? 'takeaway' : chans.get(ch)?.kind === 'app' ? 'delivery' : 'takeaway');

// ---- Sổ công thức: mọi bản (draft + active) để chọn theo giờ bán ----
export async function loadBook(DB) {
  const [sets, lines, ings, prices, fx, items, tops, chans] = await DB.batch(['SELECT * FROM rsets', 'SELECT * FROM rlines ORDER BY pos', 'SELECT id, code, name, kind, unit, pack, pack_name, priced, gone, stocked, batch FROM ings', 'SELECT ing, price, from_at, store, auto FROM ing_prices ORDER BY from_at, id', 'SELECT * FROM opt_fx', 'SELECT id, name, price, sizes, tops, combo, cost FROM items', 'SELECT id, name, list FROM tops', 'SELECT id, kind FROM channels'].map((s) => DB.prepare(s)));
  const L = Map.groupBy(lines.results, (l) => l.rset), S = sets.results.map((s) => ({ ...s, lines: L.get(s.id) || [] })), byOwner = Map.groupBy(S.filter((s) => s.st === 'active'), (s) => s.owner);
  const I = new Map(ings.results.map((i) => [i.id, i])), P = Map.groupBy(prices.results, (p) => p.ing), F = new Map(fx.results.map((f) => [f.opt, f]));
  const IT = new Map(items.results.map((i) => [i.id, { ...i, sizes: JSON.parse(i.sizes || '[]'), tops: JSON.parse(i.tops || '[]'), combo: JSON.parse(i.combo || '[]') }])), OPT = new Map();
  for (const t of tops.results) for (const o of JSON.parse(t.list)) OPT.set(o.id, { ...o, group: t.id, gname: t.name });
  const OPTN = new Map([...OPT.values()].map((o) => [o.name.toLocaleLowerCase('vi'), o.id])), optId = (t) => t.id || OPTN.get(String(t.name || '').toLocaleLowerCase('vi')); // đơn cũ chỉ ghi tên option
  const hotOpt = new Set([...F.values()].filter((f) => f.fx === 'temp' && f.val === 'hot').map((f) => f.opt));
  // Một món có cho chọn nóng không: có option nóng trực tiếp, hoặc có cả nhóm chứa option nóng
  const hasHot = (it) => it?.tops.some((t) => hotOpt.has(t) || [...hotOpt].some((h) => OPT.get(h)?.group === t));
  const live = (s, at) => s.from_at != null && s.from_at <= at && (s.to_at == null || s.to_at > at);
  // Khớp cụ thể nhất trước, lùi dần về '' (mọi loại). Không lùi ngang: L không lấy của M, nóng không lấy của đá. Giao hàng chưa khai thì dùng mang đi
  const pick = (owner, part, size, temp, otype, at) => {
    const l = (byOwner.get(owner) || []).filter((s) => s.part === part && live(s, at)), ss = [...new Set([size, ''])], ts = [...new Set([temp, ''])];
    const os = part === 'pack' ? [...new Set(otype === 'delivery' ? ['delivery', 'takeaway', ''] : [otype, ''])] : [''];
    for (const o of os) for (const s of ss) for (const t of ts) { const x = l.find((y) => y.otype === o && y.size === s && y.temp === t); if (x) return x; }
    return null;
  };
  // Giá vốn một đơn vị kho tại một thời điểm. Mỗi cửa hàng / kho có giá bình quân riêng, tính lại sau mỗi lần nhập (avgIn).
  // Nơi chưa nhập lần nào thì dùng giá chung. Người nhập giá tay thì giá đó áp cho mọi nơi cho tới lần nhập hàng kế tiếp
  const priceAt = (ing, at, store = '') => { let gen = null, own = null; for (const r of P.get(ing) || []) { if (r.from_at > at) break; if (!r.store) { gen = r.price; if (!r.auto && own != null) own = r.price; } else if (r.store === store) own = r.price; } return own ?? gen; };
  // Đồ pha sẵn bung về nguyên liệu gốc: lượng gốc = lượng dùng ÷ sản lượng mẻ × lượng trong mẻ. Tối đa 6 lớp
  const raw = (ing, qty, at, d = 0) => {
    const i = I.get(ing); if (i?.kind !== 'prep' || i.stocked || d > 5) return [{ ing, qty }]; // thành phẩm nhập kho: trừ chính nó, không bung
    const s = pick(ing, 'ing', '', '', '', at); if (!s || s.empty || !s.lines.length) return [{ ing, qty, nobatch: true }];
    return s.lines.flatMap((z) => raw(z.ing, (qty * z.qty) / (i.pack || 1), at, d + 1));
  };
  return { optId, sets: S, byOwner, ings: I, prices: P, fx: F, items: IT, opts: OPT, chans: new Map(chans.results.map((c) => [c.id, c])), pick, priceAt, raw, hasHot, live };
}

// Một dòng bill -> danh sách { ing, qty, part, rset } (đã nhân số lượng, đã bung đồ pha sẵn) + những gì còn thiếu
export function lineUse(B, l, otype, at, forcePart) {
  const it = B.items.get(l.item), size = l.sid || it?.sizes.find((s) => s.name === l.size)?.id || '', n = l.qty || 0, out = [], miss = [];
  const tops = (l.tops || []).map((t) => ({ ...t, id: B.optId(t) }));
  let temp = ''; for (const t of tops) { const f = B.fx.get(t.id); if (f?.fx === 'temp') temp = f.val; }
  if (!temp && B.hasHot(it)) temp = 'iced';
  // via: đồ pha sẵn mà dòng nguyên liệu gốc này đi qua, để báo cáo xuất bán đủ 3 tầng món → đồ pha sẵn → nguyên liệu gốc
  const add = (s, k, part) => { for (const y of s?.lines || []) { const i = B.ings.get(y.ing), pre = i?.kind === 'prep' && !i.stocked, m = new Map(); for (const z of B.raw(y.ing, y.qty * k, at)) { const o = m.get(z.ing); if (o) o.qty += z.qty; else m.set(z.ing, { ...z, part, rset: s.id, via: pre ? y.ing : '', viaq: pre ? y.qty * k : 0 }); } out.push(...m.values()); } };
  const one = (owner, sz, tp, k) => {
    if (forcePart !== 'pack') { const s = B.pick(owner, 'ing', sz, tp, '', at); if (s) add(s, k, 'ing'); else miss.push('ing:' + owner); }
    if (forcePart !== 'ing') { const s = B.pick(owner, 'pack', sz, tp, otype, at); if (s) add(s, k, 'pack'); else miss.push('pack:' + owner); }
  };
  // Combo: trừ kho theo từng món con (size cố định trong combo, nóng/đá theo dòng nếu món con có chọn nóng)
  if (it?.combo?.length) for (const c of it.combo) one(c.item, c.size || '', B.hasHot(B.items.get(c.item)) ? temp || 'iced' : '', n * c.qty);
  else one(l.item, size, temp, n);
  for (const t of tops) {
    const f = B.fx.get(t.id);
    if (!f) { miss.push('opt:' + (t.id || t.name)); continue; }
    if (f.fx === 'add' && forcePart !== 'pack') { const s = B.pick(t.id, 'ing', '', '', '', at); if (s) add(s, n, 'ing'); else miss.push('ing:' + t.id); }
    if (f.fx === 'item') one(f.val, '', '', n); // bánh bán kèm: trừ như bán lẻ món đó
  }
  for (const x of out) if (x.nobatch) miss.push('batch:' + x.ing);
  return { use: out, miss, size, temp };
}

// Gộp theo mã, tính tiền theo giá có hiệu lực lúc bán. Thiếu giá thì không tính 0đ mà ghi thiếu
function costOf(B, use, at, store) {
  const m = new Map(), miss = [];
  for (const x of use) { const k = x.ing + '|' + (x.via || ''), o = m.get(k) || { ing: x.ing, qty: 0, part: x.part, rset: x.rset, via: x.via || '', viaq: 0 }; o.qty += x.qty; o.viaq += x.viaq || 0; m.set(k, o); }
  let ing = 0, pack = 0;
  for (const o of m.values()) { o.cost = B.priceAt(o.ing, at, store); if (o.cost == null) miss.push('price:' + o.ing); else if (o.part === 'pack') pack += o.qty * o.cost; else ing += o.qty * o.cost; }
  return { rows: [...m.values()], ing, pack, miss };
}

const status = (miss) => (miss.some((x) => !x.startsWith('price:')) ? 'missing_recipe' : miss.length ? 'missing_price' : 'ok');
const ins = (DB, r) => DB.prepare('INSERT OR IGNORE INTO ledger (k, at, made, store, ing, qty, cost, kind, src, src_id, line, rset, rev, by, note, via, via_qty) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)').bind(r.k, r.at, Date.now(), r.store, r.ing, r.qty, r.cost ?? null, r.kind, r.src || '', r.src_id || '', r.line ?? null, r.rset || '', r.rev || '', r.by || '', r.note || '', r.via || '', r.via_qty ?? null);

// ---- Giá bình quân ----
// Sau mỗi lần nhập: giá mới = (tồn × giá cũ + tiền nhập) ÷ (tồn + lượng nhập), riêng từng nơi. Tồn ≤ 0 thì lấy luôn giá lần nhập này, nên không bao giờ ra giá âm.
// Gọi TRƯỚC khi ghi dòng nhập vào sổ. lines: { ing, qty, cost } theo đơn vị kho; qty âm = đảo một lần nhập. wide: hàng từ ngoài vào (mua, sản xuất) thì tính lại cả giá chung
async function avgIn(DB, B, store, lines, { now, by, note, wide }) {
  const m = new Map(); for (const l of lines) if (l.cost > 0 && l.qty) { const o = m.get(l.ing) || { qty: 0, amt: 0 }; o.qty += l.qty; o.amt += l.qty * l.cost; m.set(l.ing, o); }
  if (!m.size) return []; const { results } = await DB.prepare('SELECT store, ing, SUM(qty) q FROM ledger WHERE ing IN (SELECT value FROM json_each(?1)) GROUP BY store, ing').bind(JSON.stringify([...m.keys()])).all(), w = [];
  const row = (ing, x, st, q0) => {
    const p0 = B.priceAt(ing, now, st), q = q0 + x.qty, amt = q0 * p0 + x.amt, per = x.qty > 0 ? (q0 > 1e-9 && p0 > 0 ? amt / q : x.amt / x.qty) : q > 1e-9 && amt > 0 ? amt / q : p0; if (!(per > 0)) return;
    const i = B.ings.get(ing), un = i?.kind === 'prep' ? 'mẻ' : i?.pack_name || i?.unit || '';
    w.push(DB.prepare('INSERT INTO ing_prices (ing, price, from_at, in_price, in_unit, by, at, note, store, auto) VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?3, ?7, ?8, 1)').bind(ing, per, now, (x.amt / x.qty) * (i?.pack || 1), un, by, note, st));
    if (!st) w.push(DB.prepare('UPDATE ings SET cost = ?2, priced = 1 WHERE id = ?1').bind(ing, per));
  };
  for (const [ing, x] of m) { const l = results.filter((r) => r.ing === ing); row(ing, x, store, l.find((r) => r.store === store)?.q || 0); if (wide) row(ing, x, '', l.reduce((n, r) => n + Math.max(0, r.q), 0)); }
  return w;
}
// ---- Khoá kỳ: tháng đã khoá không nhận dòng mới; việc phát sinh của tháng đó ghi vào hiện tại ----
const lockOf = async (DB) => { const m = (await DB.prepare("SELECT v FROM settings WHERE k = 'kho_lock'").first())?.v || ''; if (!/^\d{4}-\d{2}$/.test(m)) return { month: '', end: 0 }; const [y, mm] = m.split('-').map(Number); return { month: m, end: Date.UTC(y, mm, 1) - 7 * 36e5 }; };
const openAt = (lock, at, now) => (at < lock.end ? now : at);

// Ghi kho cho các bill chưa ghi (từ lúc bắt đầu sổ). Chạy lại bao nhiêu lần cũng chỉ trừ một lần nhờ khóa k
export async function stockOrders(DB, ids, max = 40) {
  const from = Number((await DB.prepare("SELECT v FROM settings WHERE k = 'ledger_from'").first())?.v || 0);
  if (!from) return 0;
  const sel = ids?.length ? DB.prepare(`SELECT id, store, at, received, ch, lines, refund_how FROM orders WHERE id IN (SELECT value FROM json_each(?1)) AND stocked IS NULL AND received >= ?2`).bind(JSON.stringify(ids), from) : DB.prepare('SELECT id, store, at, received, ch, lines, refund_how FROM orders WHERE stocked IS NULL AND received >= ?1 ORDER BY received LIMIT ?2').bind(from, max);
  const { results } = await sel.all(); if (!results.length) return 0;
  const B = await loadBook(DB), lock = await lockOf(DB), now = Date.now(), w = [];
  for (const o of results) {
    if (o.refund_how === 'void') { w.push(DB.prepare('UPDATE orders SET stocked = ? WHERE id = ?').bind(now, o.id)); continue; } // hủy trước khi kịp ghi: không có gì để trừ
    const at = o.at || o.received, put = openAt(lock, at, now), ot = otypeOf(o.ch, B.chans);
    JSON.parse(o.lines).forEach((l, i) => {
      const bought = l.item === 'fee-line' ? 0 : B.items.get(l.item)?.cost; // phụ thu: không có giá vốn // món mua sẵn: giá vốn nhập tay, không trừ kho, không công thức
      if (bought != null) { w.push(DB.prepare('INSERT OR IGNORE INTO sale_costs (oid, line, ing_cost, pack_cost, st, miss) VALUES (?, ?, ?, ?, ?, ?)').bind(o.id, i, bought * (l.qty || 0), 0, 'ok', '')); return; }
      const u = lineUse(B, l, ot, at), c = costOf(B, u.use, at, o.store), miss = [...u.miss, ...c.miss];
      for (const r of c.rows) if (r.qty) w.push(ins(DB, { k: `sale:${o.id}:${i}:${r.ing}${r.via ? ':' + r.via : ''}`, at: put, via: r.via, via_qty: r.via ? r.viaq : null, store: o.store, ing: r.ing, qty: -r.qty, cost: r.cost, kind: 'SALE', src: 'order', src_id: o.id, line: i, rset: r.rset }));
      w.push(DB.prepare('INSERT OR IGNORE INTO sale_costs (oid, line, ing_cost, pack_cost, st, miss) VALUES (?, ?, ?, ?, ?, ?)').bind(o.id, i, c.ing, c.pack, status(miss), [...new Set(miss)].join(',')));
    });
    w.push(DB.prepare('UPDATE orders SET stocked = ? WHERE id = ?').bind(now, o.id));
  }
  for (let k = 0; k < w.length; k += 80) await DB.batch(w.slice(k, k + 80));
  return results.length;
}
// Gọi sau khi bán: lỗi ghi kho không được chặn việc bán, lần quét sau sẽ bù
export async function stockSoft(DB, ids) { try { return await stockOrders(DB, ids); } catch (e) { console.error('kho', e?.message); return 0; } }

// Đảo toàn bộ dòng kho của một bill, lấy đúng giờ bán gốc để số của ngày đó đúng. made: hàng đã pha thì ghi thêm WASTE cùng lượng
export async function reverseOrder(DB, oid, made, by) {
  const { results } = await DB.prepare("SELECT * FROM ledger WHERE src_id = ? AND kind = 'SALE' AND rev = ''").bind(oid).all();
  const w = [], lock = await lockOf(DB), now = Date.now();
  for (const x of results) {
    const r = { ...x, at: openAt(lock, x.at, now) };
    w.push(ins(DB, { ...r, k: 'rev:' + r.k, qty: -r.qty, src: 'void', rev: r.k, by }));
    if (made) w.push(ins(DB, { ...r, k: 'waste:' + r.k, qty: r.qty, kind: 'WASTE', src: 'void', rev: '', by, note: 'Hủy bill đã pha' }));
  }
  for (let k = 0; k < w.length; k += 80) await DB.batch(w.slice(k, k + 80));
}

// Sổ kho tại một thời điểm, theo quán
const bookAt = async (DB, store, ings, at) => new Map((await DB.prepare('SELECT ing, SUM(qty) q FROM ledger WHERE store = ?1 AND at <= ?2 AND ing IN (SELECT value FROM json_each(?3)) GROUP BY ing').bind(store, at, JSON.stringify(ings)).all()).results.map((r) => [r.ing, r.q]));

// Có vòng lặp đồ pha sẵn không, nếu owner dùng các mã trong lines
async function loops(DB, owner, lines) {
  const B = await loadBook(DB), seen = new Set([owner]), walk = (ing, d) => {
    if (seen.has(ing)) return true; if (d > 8 || B.ings.get(ing)?.kind !== 'prep') return false;
    seen.add(ing); const s = (B.byOwner.get(ing) || []).concat(B.sets.filter((x) => x.owner === ing && x.st === 'draft'));
    const r = s.some((x) => x.lines.some((y) => walk(y.ing, d + 1))); seen.delete(ing); return r;
  };
  return lines.some((l) => walk(l.ing, 0));
}

// Mã tự sinh khi để trống: chữ theo loại + 4 số, nối tiếp số lớn nhất đang có (N0074, D0032, B0020…)
export const CODE_PFX = { food: 'N', own: 'P', resale: 'H', pack: 'D', prep: 'B' };
export async function nextCodes(DB, kind, n = 1) {
  const p = CODE_PFX[kind] || 'N', re = new RegExp('^' + p + '(\\d+)$'), { results } = await DB.prepare('SELECT code FROM ings WHERE code LIKE ?').bind(p + '%').all();
  let top = results.reduce((m, r) => Math.max(m, Number(re.exec(r.code)?.[1] || 0)), 0);
  return Array.from({ length: n }, () => p + String(++top).padStart(4, '0'));
}
export const WHYS = ['Hao hụt', 'Hư hỏng', 'Khác'], WHYS_FIX = ['Đếm sai', 'Ghi sai phiếu', 'Quên ghi phiếu']; // nhóm sau có cách xử lý riêng, không ghi điều chỉnh
const whysOf = async (DB) => { let l = WHYS; try { l = JSON.parse((await DB.prepare("SELECT v FROM settings WHERE k = 'count_whys'").first())?.v || 'null') || WHYS; } catch {} return [...new Set([...l, ...WHYS_FIX])]; };
// Phiếu còn dở của một nơi: cảnh báo trước khi duyệt kiểm kê, vì số sổ có thể chưa đúng
async function pendDocs(DB, store) {
  const [mv, df, po, wt, uns] = await DB.batch([DB.prepare("SELECT id, day, src, dst FROM xfers WHERE st = 'sent' AND (src = ?1 OR dst = ?1)").bind(store), DB.prepare("SELECT id, day, src, dst FROM xfers WHERE st = 'diff' AND src = ?1").bind(store), DB.prepare("SELECT b.id, b.day, COALESCE(NULLIF(s.short, ''), s.name) name FROM buys b LEFT JOIN sups s ON s.id = b.sup WHERE b.store = ?1 AND b.st IN ('ordered', 'part')").bind(store), DB.prepare('SELECT id, no, day FROM orders WHERE store = ?1 AND wait_at IS NOT NULL AND refund_at IS NULL').bind(store), DB.prepare("SELECT COUNT(*) n FROM orders WHERE store = ?1 AND stocked IS NULL AND received >= COALESCE((SELECT CAST(v AS INTEGER) FROM settings WHERE k = 'ledger_from'), 0)").bind(store)]);
  return [...mv.results.map((r) => ({ t: 'Phiếu đang giao', day: r.day, go: 'xfers' })), ...df.results.map((r) => ({ t: 'Lệch khi giao chưa xác nhận', day: r.day, go: 'xfers' })), ...po.results.map((r) => ({ t: `Đơn đặt chưa nhận: ${r.name || ''}`, day: r.day, go: 'buys' })), ...wt.results.map((r) => ({ t: `Bill chờ hủy #${String(r.no || '').padStart(3, '0')}`, day: r.day, go: 'refunds' })), ...(uns.results[0].n ? [{ t: `${uns.results[0].n} bill chưa ghi kho`, day: '', go: 'stock' }] : [])];
}
export async function khoRoute(key, b, c, u, url, h, x) {
  const { body, json, bad, Stop, id, str, opt, list, can, need } = h, { DB, num, date, range, shop, sids, all, done, now, mine } = x, q = (k) => url.searchParams.get(k) || '';
  if (!/^[A-Z]+ \/kho$/.test(key)) return null;
  key = b ? `${key}/${b}` : key; b = c; // /api/kho/<việc>/<mã>
  const priceOK = can(u, 'cost') || can(u, 'price');
  const factor = async (ing, unit) => { const i = await DB.prepare('SELECT unit FROM ings WHERE id = ?').bind(ing).first(); if (!i) throw bad('Mã hàng không tồn tại'); if (!unit || unit === i.unit) return 1; const f = await DB.prepare('SELECT factor FROM ing_units WHERE ing = ? AND unit = ?').bind(ing, unit).first(); if (!f) throw bad(`Đơn vị ${unit} chưa có quy đổi cho mã này`); return f.factor; };
  // Mã còn trong công thức đang chạy thì chưa ngưng được, ghi rõ món nào để người dùng biết chỗ sửa
  const freeToStop = async (iid) => {
    const { results: l } = await DB.prepare("SELECT DISTINCT COALESCE(i.name, g.name, 'Topping') name FROM rlines l JOIN rsets s ON s.id = l.rset LEFT JOIN items i ON i.id = s.owner LEFT JOIN ings g ON g.id = s.owner WHERE l.ing = ? AND s.st = 'active' AND (s.to_at IS NULL OR s.to_at > ?)").bind(iid, now).all();
    if (l.length) throw new Stop(409, `Mã đang dùng trong công thức: ${l.slice(0, 5).map((r) => r.name).join(', ')}${l.length > 5 ? ` và ${l.length - 5} món khác` : ''}. Bỏ khỏi công thức trước rồi mới tắt`);
  };
  switch (key) {
    // ---- Danh mục, giá, công thức, option: một lần tải cho màn hình admin ----
    case 'GET /kho': {
      need(u, 'stock', 'recipe', 'catalog', 'price', 'cost', 'menu', 'count', 'purchase', 'waste');
      const B = await loadBook(DB), [units, sups] = await DB.batch([DB.prepare('SELECT * FROM ing_units'), DB.prepare('SELECT id, name, short FROM sups WHERE gone = 0 ORDER BY name')]);
      const last = priceOK ? new Map((await DB.prepare('SELECT ing, in_price, in_unit, from_at FROM ing_prices WHERE id IN (SELECT MAX(id) FROM ing_prices WHERE from_at <= ?1 AND store = \'\' GROUP BY ing)').bind(now).all()).results.map((r) => [r.ing, r])) : new Map();
      const prevOf = (ing) => { const l = (B.prices.get(ing) || []).filter((r) => r.from_at <= now && !r.store); return l.length > 1 ? l[l.length - 2].price : null; }; // giá lần nhập trước, để so tăng giảm
      const ings = [...B.ings.values()].map((i) => ({ ...i, price: priceOK ? B.priceAt(i.id, now) : undefined, has_price: B.priceAt(i.id, now) != null, last: last.get(i.id), prev: priceOK ? prevOf(i.id) : undefined }));
      const low = (await DB.prepare('SELECT id, low, sup, grp FROM ings').all()).results, lo = new Map(low.map((r) => [r.id, r])), groups = (await DB.prepare('SELECT id, name FROM ing_groups WHERE gone = 0 ORDER BY pos, name').all()).results;
      return json({ ings: ings.map((i) => ({ ...i, low: lo.get(i.id)?.low || 0, sup: lo.get(i.id)?.sup || '', grp: lo.get(i.id)?.grp || '' })).sort((a, z) => a.name.localeCompare(z.name, 'vi')), units: units.results, sups: sups.results, groups,
        sets: B.sets.filter((s) => s.st === 'draft' || s.to_at == null || s.to_at > now - 90 * 864e5).map((s) => ({ ...s })), fx: [...B.fx.values()], ledger_from: Number((await DB.prepare("SELECT v FROM settings WHERE k = 'ledger_from'").first())?.v || 0), now, avgs: priceOK ? [...B.prices].flatMap(([ing, l]) => [...new Set(l.map((r) => r.store).filter(Boolean))].map((s) => ({ s, i: ing, p: B.priceAt(ing, now, s) }))) : [], lock: (await lockOf(DB)).month, whys: await whysOf(DB), tpls: (await DB.prepare('SELECT store, scope, ings FROM count_tpls').all()).results.map((t) => ({ ...t, ings: JSON.parse(t.ings) })) });
    }
    // Danh sách nhóm nguyên liệu: gửi cả danh sách theo thứ tự. Nhóm bị bỏ thì ẩn đi, mã trong nhóm đó về Chưa xếp nhóm
    case 'PUT /kho/groups': {
      need(u, 'catalog'); const d = await body(), l = list(d.list || [], 40, (r) => ({ id: id(r.id), name: str(r.name, 40, 'Tên nhóm').trim() }));
      if (new Set(l.map((r) => r.name.toLocaleLowerCase('vi'))).size !== l.length) throw bad('Hai nhóm trùng tên');
      const keep = JSON.stringify(l.map((r) => r.id));
      await DB.batch([...l.map((r, i) => DB.prepare('INSERT INTO ing_groups (id, name, pos, gone) VALUES (?1, ?2, ?3, 0) ON CONFLICT(id) DO UPDATE SET name = ?2, pos = ?3, gone = 0').bind(r.id, r.name, i)),
        DB.prepare('UPDATE ings SET grp = \'\' WHERE grp <> \'\' AND grp NOT IN (SELECT value FROM json_each(?))').bind(keep), DB.prepare('UPDATE ing_groups SET gone = 1 WHERE id NOT IN (SELECT value FROM json_each(?))').bind(keep)]);
      return json({ ok: true });
    }
    case 'PUT /kho/ing': {
      need(u, 'catalog'); const d = await body(), iid = id(b), name = str(d.name, 80, 'Tên'), kind = d.kind, unit = d.unit;
      if (!KINDS.includes(kind)) throw bad('Chọn loại');
      const code = opt(d.code, 20).trim() || (await DB.prepare("SELECT code FROM ings WHERE id = ? AND code <> ''").bind(iid).first())?.code || (await nextCodes(DB, kind))[0]; if (!UNITS.includes(unit)) throw bad('Chọn đơn vị kho');
      if (code && (await DB.prepare('SELECT 1 FROM ings WHERE code = ? AND id <> ?').bind(code, iid).first())) throw new Stop(409, `Mã ${code} đã có, chọn mã khác`);
      const low = (s) => s.toLocaleLowerCase('vi');
      if ((await DB.prepare('SELECT name FROM ings WHERE gone = 0 AND id <> ?').bind(iid).all()).results.some((r) => low(r.name) === low(name))) throw new Stop(409, 'Đã có mã khác trùng tên');
      const old = await DB.prepare('SELECT unit FROM ings WHERE id = ?').bind(iid).first();
      if (old && old.unit !== unit && (await DB.prepare('SELECT 1 FROM ledger WHERE ing = ? LIMIT 1').bind(iid).first())) throw new Stop(409, 'Mã này đã có số trong sổ kho nên không đổi được đơn vị kho');
      const units = list(d.units || [], 10, (r) => ({ unit: str(r.unit, 20, 'Tên đơn vị').trim(), factor: num(r.factor, 'Quy đổi', false) })).filter((r) => r.unit !== unit);
      if (new Set(units.map((r) => r.unit)).size !== units.length) throw bad('Mỗi đơn vị quy đổi chỉ ghi một dòng');
      // Đơn vị đo chuẩn thì số quy đổi là cố định: 1 kg = 1.000 g, 1 lít = 1.000 ml. Gõ nhầm làm giá và công thức lệch 1.000 lần
      for (const r of units) if ((unit === 'g' && /^kg$/i.test(r.unit)) || (unit === 'ml' && /^(l|lít|lit)$/i.test(r.unit))) if (r.factor !== 1000) throw bad(`1 ${r.unit} phải bằng 1.000 ${unit}, đang ghi ${r.factor}`);
      const batch = kind === 'own' && d.batch ? num(d.batch, 'Sản lượng một mẻ', false) : 0;
      const pk = kind === 'prep' ? num(d.pack, 'Sản lượng một mẻ', false) : units[0]?.factor || 1, gone = d.gone ? 1 : 0, grp = d.grp ? id(d.grp) : '';
      if (grp && !(await DB.prepare('SELECT 1 FROM ing_groups WHERE id = ? AND gone = 0').bind(grp).first())) throw bad('Nhóm không còn, chọn nhóm khác');
      if (gone) await freeToStop(iid);
      await DB.batch([DB.prepare('INSERT INTO ings (id, name, kind, unit, pack, pack_name, low, sup, code, gone, grp, stocked, batch) VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?9, ?10, ?11, ?12, ?13) ON CONFLICT(id) DO UPDATE SET name = ?2, kind = ?3, unit = ?4, pack = ?5, pack_name = ?6, low = ?7, sup = ?8, code = ?9, gone = ?10, grp = ?11, stocked = ?12, batch = ?13')
        .bind(iid, name, kind, unit, pk, kind === 'prep' ? 'mẻ' : units[0]?.unit || '', num(d.low || 0), opt(d.sup, 40), code, gone, grp, kind === 'prep' && d.stocked ? 1 : 0, batch),
        DB.prepare('DELETE FROM ing_units WHERE ing = ?').bind(iid), ...units.map((r) => DB.prepare('INSERT INTO ing_units (ing, unit, factor) VALUES (?, ?, ?)').bind(iid, r.unit, r.factor))]);
      return done();
    }
    // Bật / tắt nhanh ngay trên danh sách Nguyên liệu
    case 'POST /kho/ingoff': { need(u, 'catalog'); const iid = id(b), gone = (await body()).gone ? 1 : 0; if (gone) await freeToStop(iid); await DB.prepare('UPDATE ings SET gone = ?2 WHERE id = ?1').bind(iid, gone).run(); return done(); }
    // Không xóa mã đã có trong sổ kho hoặc công thức, chỉ ngưng dùng
    case 'DELETE /kho/ing': {
      need(u, 'catalog'); const iid = id(b);
      if (await DB.prepare('SELECT 1 FROM ledger WHERE ing = ?1 UNION SELECT 1 FROM rlines WHERE ing = ?1 LIMIT 1').bind(iid).first()) throw new Stop(409, 'Mã đã có trong sổ kho hoặc công thức nên không xóa được. Chọn "Ngưng dùng" thay vì xóa');
      await DB.batch([DB.prepare('DELETE FROM ings WHERE id = ?').bind(iid), DB.prepare('DELETE FROM ing_units WHERE ing = ?').bind(iid), DB.prepare('DELETE FROM ing_prices WHERE ing = ?').bind(iid)]); return done();
    }
    // Giá: gõ theo đơn vị mua, hệ thống chia ra đơn vị kho. Chặn giá âm; lệch hơn 30% so với giá trước thì phải xác nhận
    case 'POST /kho/price': {
      need(u, 'price'); const d = await body(), iid = id(b), i = await DB.prepare('SELECT unit, kind FROM ings WHERE id = ?').bind(iid).first();
      if (!i) throw bad('Mã hàng không tồn tại'); if (i.kind === 'prep') throw bad('Đồ pha sẵn tự tính giá từ công thức của mẻ');
      if (typeof d.price !== 'number' || !(d.price >= 0) || d.price > 1e10) throw bad('Giá không hợp lệ (không được âm)');
      const f = await factor(iid, d.unit), per = d.price / f, from = d.from_at ? Number(d.from_at) : now;
      if (!Number.isFinite(from) || from < now - 6e4) throw bad('Giờ hiệu lực phải từ bây giờ trở đi. Bill đã bán giữ giá cũ');
      const prev = (await DB.prepare("SELECT price FROM ing_prices WHERE ing = ? AND from_at <= ? AND store = '' ORDER BY from_at DESC, id DESC LIMIT 1").bind(iid, from).first())?.price;
      if (prev && !d.sure && Math.abs(per - prev) / prev > 0.3) return json({ confirm: true, prev, per, pct: R(((per - prev) / prev) * 100) });
      await DB.batch([DB.prepare('INSERT INTO ing_prices (ing, price, from_at, in_price, in_unit, by, at, note) VALUES (?, ?, ?, ?, ?, ?, ?, ?)').bind(iid, per, from, d.price, d.unit || i.unit, u.name, now, opt(d.note, 120)),
        ...(from <= now ? [DB.prepare('UPDATE ings SET cost = ?, priced = 1 WHERE id = ?').bind(per, iid)] : [])]);
      return json({ ok: true, per });
    }
    case 'GET /kho/prices': { need(u, 'price', 'cost'); const B = await loadBook(DB), i = id(b), st = (await all()).filter((s) => (B.prices.get(i) || []).some((r) => r.store === s.id)); return json({ rows: (await DB.prepare("SELECT * FROM ing_prices WHERE ing = ? AND store = '' ORDER BY from_at DESC, id DESC LIMIT 100").bind(i).all()).results, at: st.map((s) => ({ store: s.id, price: B.priceAt(i, now, s.id) })) }); }
    // Sửa giá hàng loạt: giá theo đơn vị kho hoặc đơn vị mua (hộp, kg…), máy chia ra đơn vị kho; hiệu lực từ bây giờ
    case 'PUT /kho/prices': {
      need(u, 'price'); const rows = list((await body()).rows, 500, (r) => ({ ing: id(r.ing), price: num(r.price, 'Giá'), unit: opt(r.unit, 20) })); for (const r of rows) r.per = r.price / (await factor(r.ing, r.unit));
      await DB.batch(rows.flatMap((r) => [DB.prepare('INSERT INTO ing_prices (ing, price, from_at, in_price, in_unit, by, at) SELECT id, ?2, ?3, ?5, CASE WHEN ?6 = \'\' THEN unit ELSE ?6 END, ?4, ?3 FROM ings WHERE id = ?1 AND kind <> \'prep\'').bind(r.ing, r.per, now, u.name, r.price, r.unit), DB.prepare("UPDATE ings SET cost = ?2, priced = 1 WHERE id = ?1 AND kind <> 'prep'").bind(r.ing, r.per)]));
      return done();
    }
    // ---- Công thức: lưu nháp (một ô: owner x phần x size x nóng/đá x loại đơn) ----
    case 'PUT /kho/set': {
      need(u, 'recipe'); const d = await body(), sid = id(b), part = d.part === 'pack' ? 'pack' : 'ing', owner = id(d.owner);
      if (!TEMPS.includes(d.temp || '') || !OTYPES.includes(d.otype || '')) throw bad('Phạm vi công thức không hợp lệ');
      const lines = list(d.lines || [], 60, (l) => ({ ing: id(l.ing), in_qty: num(l.in_qty, 'Số lượng', false), in_unit: str(l.in_unit, 20, 'Đơn vị') }));
      if (new Set(lines.map((l) => l.ing)).size !== lines.length) throw bad('Mỗi mã chỉ ghi một dòng, cộng dồn số lượng vào một dòng');
      if (lines.some((l) => l.ing === owner)) throw bad('Đồ pha sẵn không dùng chính nó');
      if (await loops(DB, owner, lines)) throw bad('Đồ pha sẵn này dùng lại chính nó qua đồ pha sẵn khác (vòng lặp). Bỏ dòng gây vòng lặp');
      for (const l of lines) { const i = await DB.prepare('SELECT gone FROM ings WHERE id = ?').bind(l.ing).first(); if (!i || i.gone) throw bad('Có mã đã ngưng dùng hoặc không tồn tại'); l.qty = l.in_qty * (await factor(l.ing, l.in_unit)); }
      const old = await DB.prepare('SELECT st FROM rsets WHERE id = ?').bind(sid).first(); if (old && old.st !== 'draft') throw new Stop(409, 'Bản này đang chạy. Sửa sẽ tạo bản nháp mới');
      await DB.batch([DB.prepare("INSERT INTO rsets (id, owner, part, size, temp, otype, st, empty, by, at) VALUES (?1, ?2, ?3, ?4, ?5, ?6, 'draft', ?7, ?8, ?9) ON CONFLICT(id) DO UPDATE SET empty = ?7, by = ?8, at = ?9")
        .bind(sid, owner, part, d.size ? id(d.size) : '', d.temp || '', part === 'pack' ? d.otype || '' : '', d.empty && !lines.length ? 1 : 0, u.name, now),
        DB.prepare('DELETE FROM rlines WHERE rset = ?').bind(sid), ...lines.map((l, k) => DB.prepare('INSERT INTO rlines (rset, ing, qty, in_qty, in_unit, pos) VALUES (?, ?, ?, ?, ?, ?)').bind(sid, l.ing, l.qty, l.in_qty, l.in_unit, k))]);
      return done();
    }
    // Áp dụng bản nháp từ giờ chỉ định. Bản đang chạy cùng phạm vi dừng đúng lúc đó; bill cũ giữ bản cũ
    case 'POST /kho/apply': {
      need(u, 'recipe'); const d = await body(), s = await DB.prepare("SELECT * FROM rsets WHERE id = ? AND st = 'draft'").bind(id(b)).first();
      if (!s) throw new Stop(409, 'Bản nháp không còn'); const from = d.from_at ? Number(d.from_at) : now;
      if (!Number.isFinite(from) || from < now - 6e4) throw bad('Giờ áp dụng phải từ bây giờ trở đi');
      if (!s.empty && !(await DB.prepare('SELECT 1 FROM rlines WHERE rset = ?').bind(s.id).first())) throw bad('Công thức trống. Thêm dòng, hoặc đánh dấu "Không dùng gì"');
      const same = "owner = ?1 AND part = ?2 AND size = ?3 AND temp = ?4 AND otype = ?5 AND st = 'active'";
      if (await DB.prepare(`SELECT 1 FROM rsets WHERE ${same} AND from_at >= ?6`).bind(s.owner, s.part, s.size, s.temp, s.otype, from).first()) throw new Stop(409, 'Đã có bản áp dụng từ giờ này hoặc muộn hơn cho cùng phạm vi');
      await DB.batch([DB.prepare(`UPDATE rsets SET to_at = ?6 WHERE ${same} AND (to_at IS NULL OR to_at > ?6)`).bind(s.owner, s.part, s.size, s.temp, s.otype, from), DB.prepare("UPDATE rsets SET st = 'active', from_at = ?2, ok_by = ?3 WHERE id = ?1").bind(s.id, from, u.name)]);
      return done();
    }
    case 'DELETE /kho/set': { need(u, 'recipe'); await DB.batch([DB.prepare("DELETE FROM rlines WHERE rset = ?1 AND EXISTS (SELECT 1 FROM rsets WHERE id = ?1 AND st = 'draft')").bind(id(b)), DB.prepare("DELETE FROM rsets WHERE id = ? AND st = 'draft'").bind(id(b))]); return done(); }
    // Ngừng hẳn một ô công thức đang chạy (ví dụ món không còn size L): từ giờ ô đó coi như chưa nhập
    case 'POST /kho/stopset': { need(u, 'recipe'); await DB.prepare("UPDATE rsets SET to_at = ?2 WHERE id = ?1 AND st = 'active' AND (to_at IS NULL OR to_at > ?2)").bind(id(b), now).run(); return done(); }
    // Tác dụng của option
    case 'PUT /kho/fx': {
      need(u, 'recipe'); const d = await body(); if (!FX.includes(d.fx)) throw bad('Chọn tác dụng');
      if (d.fx === 'temp' && !['hot', 'iced'].includes(d.val)) throw bad('Chọn nóng hay đá');
      if (d.fx === 'item' && !(await DB.prepare('SELECT 1 FROM items WHERE id = ?').bind(id(d.val)).first())) throw bad('Chọn món bán kèm');
      await DB.prepare('INSERT INTO opt_fx (opt, fx, val, by, at) VALUES (?1, ?2, ?3, ?4, ?5) ON CONFLICT(opt) DO UPDATE SET fx = ?2, val = ?3, by = ?4, at = ?5').bind(id(b), d.fx, ['temp', 'item'].includes(d.fx) ? d.val : '', u.name, now).run();
      return done();
    }
    // Giá vốn thử của một món theo phạm vi, dùng cho màn hình công thức (chỉ người xem được giá vốn)
    case 'POST /kho/try': {
      need(u, 'cost', 'price'); const d = await body(), B = await loadBook(DB), at = d.at ? Number(d.at) : now;
      const l = { item: id(d.item), sid: d.size || '', qty: 1, tops: list(d.tops || [], 20, (t) => ({ id: id(t) })) }, ul = lineUse(B, l, OTYPES.includes(d.otype) && d.otype ? d.otype : 'takeaway', at), c = costOf(B, ul.use, at);
      return json({ rows: c.rows.map((r) => ({ ...r, cost: r.cost })), ing: c.ing, pack: c.pack, miss: [...ul.miss, ...c.miss] });
    }
    // ---- Sổ kho ----
    // Bill thu ngân đánh dấu sai, chờ người có quyền hủy duyệt
    case 'GET /kho/waits': {
      need(u, 'void', 'void_mark', 'report'); const ids = JSON.stringify(await sids());
      const rows = (await DB.prepare("SELECT o.*, (SELECT SUM(ing_cost + pack_cost) FROM sale_costs WHERE oid = o.id) cost, r.no for_no FROM orders o LEFT JOIN orders r ON r.id = o.wait_for WHERE o.wait_at IS NOT NULL AND o.refund_at IS NULL AND o.store IN (SELECT value FROM json_each(?1)) ORDER BY o.wait_at").bind(ids).all()).results;
      return json({ rows: rows.map(({ uid, received, ...o }) => ({ ...o, lines: JSON.parse(o.lines), cost: priceOK ? o.cost : undefined })) });
    }
    case 'POST /kho/sweep': { need(u, 'stock', 'sell'); return json({ done: await stockSoft(DB, null) }); }
    case 'GET /kho/stock': {
      need(u, 'stock', 'count', 'loss'); await stockSoft(DB, null); const ids = JSON.stringify(await sids());
      const [bal, last, wait] = await DB.batch([DB.prepare(`SELECT store, ing, SUM(qty) qty FROM ledger WHERE store IN (SELECT value FROM json_each(?1)) GROUP BY store, ing`).bind(ids),
        DB.prepare(`SELECT c.store, l.ing, MAX(c.at) at FROM counts c JOIN count_lines l ON l.cid = c.id WHERE c.st = 'done' AND l.ok = 1 AND c.store IN (SELECT value FROM json_each(?1)) GROUP BY c.store, l.ing`).bind(ids),
        DB.prepare("SELECT COUNT(*) n FROM orders WHERE stocked IS NULL AND received >= COALESCE((SELECT CAST(v AS INTEGER) FROM settings WHERE k = 'ledger_from'), 0)")]);
      const lc = new Map(last.results.map((r) => [r.store + '|' + r.ing, r.at]));
      const B = priceOK ? await loadBook(DB) : null, way = (await DB.prepare("SELECT dst, lines FROM xfers WHERE st = 'sent' AND dst IN (SELECT value FROM json_each(?1))").bind(ids).all()).results.flatMap((x) => JSON.parse(x.lines).map((l) => ({ store: x.dst, ing: l.ing, qty: l.qty })));
      return json({ rows: bal.results.map((r) => ({ ...r, qty: R(r.qty * 1e4) / 1e4, avg: B ? B.priceAt(r.ing, now, r.store) : undefined, counted: lc.get(r.store + '|' + r.ing) || null })), way, pending: wait.results[0].n });
    }
    // Truy vết: các dòng sổ tạo ra một con số tồn
    case 'GET /kho/ledger': {
      need(u, 'stock', 'loss'); const [f, t] = range(), ids = JSON.stringify(await sids()), a = Date.parse(f + 'T00:00:00+07:00'), z = Date.parse(t + 'T00:00:00+07:00') + 864e5;
      const rows = (await DB.prepare(`SELECT g.*, o.no, o.label FROM ledger g LEFT JOIN orders o ON o.id = g.src_id WHERE g.at >= ?1 AND g.at < ?2 AND g.store IN (SELECT value FROM json_each(?3)) AND (?4 = '' OR g.ing = ?4) AND (?5 = '' OR g.kind = ?5) ORDER BY g.at DESC, g.id DESC LIMIT 2000`).bind(a, z, ids, q('ing'), q('kind')).all()).results;
      return json({ rows: priceOK ? rows : rows.map(({ cost, ...r }) => r) });
    }
    // Xuất kho theo mã trong khoảng ngày: bán / hủy / test / nội bộ, có tiền nếu được xem giá vốn
    case 'GET /kho/out': {
      need(u, 'stock', 'cost'); const [f, t] = range(), ids = JSON.stringify(await sids()), a = Date.parse(f + 'T00:00:00+07:00'), z = Date.parse(t + 'T00:00:00+07:00') + 864e5;
      // Nhập xuất: mọi loại vận động trong kỳ theo mã (nhập mua, nhận chuyển, sản xuất ra, bán, hủy, test, nội bộ, chuyển đi, xuất sản xuất, trả NCC, điều chỉnh kiểm kê), kèm tồn đầu và cuối kỳ
      const rows = (await DB.prepare(`SELECT ing, CASE WHEN kind = 'COUNT_ADJUST' THEN CASE WHEN qty > 0 THEN 'COUNT_IN' ELSE 'COUNT_OUT' END ELSE kind END kind, SUM(qty) qty, SUM(qty * cost) amt, SUM(cost IS NULL) nocost FROM ledger WHERE at >= ?1 AND at < ?2 AND store IN (SELECT value FROM json_each(?3)) GROUP BY 1, 2`).bind(a, z, ids).all()).results;
      const open = (await DB.prepare('SELECT ing, SUM(qty) qty FROM ledger WHERE at < ?1 AND store IN (SELECT value FROM json_each(?2)) GROUP BY ing').bind(a, ids).all()).results;
      return json({ rows: priceOK ? rows : rows.map(({ amt, ...r }) => r), open });
    }
    // Ghi hủy / test / nội bộ (theo mã, hoặc theo món: tự bung công thức) và chuyển giữa các quán
    case 'POST /kho/move': {
      need(u, 'waste', 'purchase'); const d = await body(), s = await shop(d.store), note = opt(d.note, 200), kind = MOVE_KIND[d.kind] || (d.kind === 'transfer' ? 'TRANSFER' : null), mid = crypto.randomUUID();
      if (!kind) throw bad('Chọn loại'); if (kind === 'TRANSFER') need(u, 'purchase'); else if (note.length < 2) throw bad('Ghi lý do');
      const rows = [];
      for (const r of list(d.rows || [], 200, (r) => r)) { const ing = id(r.ing), qty = num(r.qty, 'Số lượng', false) * (await factor(ing, r.unit)); rows.push({ ing, qty, rset: '' }); }
      if (d.items?.length) {
        const B = await loadBook(DB);
        for (const it of list(d.items, 50, (r) => r)) { const ul = lineUse(B, { item: id(it.item), sid: it.size || '', qty: num(it.qty, 'Số lượng', false), tops: (it.tops || []).map((t) => ({ id: id(t) })) }, it.pack ? 'takeaway' : 'dine_in', now); if (ul.miss.some((m) => m.startsWith('ing:'))) throw bad('Món chưa có công thức nguyên liệu, ghi theo mã thay vì theo món'); rows.push(...ul.use.filter((x) => it.pack || x.part === 'ing')); }
      }
      if (!rows.length) throw bad('Nhập ít nhất một dòng');
      const m = new Map(); for (const r of rows) { const o = m.get(r.ing) || { ing: r.ing, qty: 0, rset: r.rset }; o.qty += r.qty; m.set(r.ing, o); }
      const B = await loadBook(DB), w = [];
      if (kind === 'TRANSFER') {
        const [from, to] = await Promise.all([s, id(d.to)].map((x) => DB.prepare('SELECT s.id, s.name, s.company, s.markup, c.name cname, c.legal FROM stores s LEFT JOIN companies c ON c.id = s.company WHERE s.id = ?').bind(x).first()));
        if (!to || to.id === s) throw bad('Chọn cửa hàng nhận khác cửa hàng gửi');
        { const dps = (await DB.prepare('SELECT id FROM stores WHERE depot = 1 AND active = 1').all()).results.map((r) => r.id); if (dps.length && (!dps.includes(s) || dps.includes(to.id))) throw bad('Hàng chỉ đi từ kho tổng xuống cửa hàng'); } // có kho tổng thì quán không chuyển cho quán, không trả về kho
        // Khác công ty: bên gửi bán theo giá vốn + % (Thiết lập › Chung), bên nhận nhập kho theo giá bán và có hoá đơn mua, nhà cung cấp là công ty gửi
        const sale = !!(from.company && to.company && from.company !== to.company), markup = sale ? Math.max(0, Number(to.markup ?? (await DB.prepare("SELECT v FROM settings WHERE k = 'xfer_markup'").first())?.v) || 0) : 0, lines = [];
        let costSum = 0, total = 0;
        for (const r of m.values()) { const cost = B.priceAt(r.ing, now, s) || 0, price = R(cost * (1 + markup / 100) * 1e4) / 1e4; costSum += cost * r.qty; total += price * r.qty; lines.push({ ing: r.ing, qty: r.qty, cost, price }); w.push(ins(DB, { k: `out:${mid}:${r.ing}`, at: now, store: s, ing: r.ing, qty: -r.qty, cost, kind: 'TRANSFER_OUT', src: 'move', src_id: mid, by: u.name, note })); }
        // Gửi: kho giảm ngay, quán chưa tăng cho tới khi bấm nhận (POST /kho/xget). Hoá đơn giữa hai công ty lập lúc nhận, theo số thực nhận
        w.push(DB.prepare("INSERT INTO xfers (id, day, src, dst, kind, lines, cost, total, markup, inv, note, by, at, st) VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?9, '', ?10, ?11, ?12, 'sent')").bind(mid, h.dayOf(now), s, to.id, sale ? 'sale' : 'move', JSON.stringify(lines), R(costSum), R(total), markup, note, u.name, now));
        if (d.pr) w.push(DB.prepare("UPDATE prs SET st = 'approved', po = ?2, ok_by = ?3, ok_at = ?4 WHERE id = ?1 AND kind = 'supply' AND po = ''").bind(id(d.pr), mid, u.name, now)); // yêu cầu cấp hàng: xuất xong là xong
        await DB.batch(w); return json({ ok: true, id: mid, kind: sale ? 'sale' : 'move', total: R(total) });
      }
      else for (const r of m.values()) w.push(ins(DB, { k: `${kind.toLowerCase()}:${mid}:${r.ing}`, at: now, store: s, ing: r.ing, qty: -r.qty, cost: B.priceAt(r.ing, now, s), kind, src: 'waste', src_id: mid, rset: r.rset, by: u.name, note }));
      await DB.batch(w); return done();
    }
    // Hàng đang giao tới quán: cho Cashier và điện thoại, chỉ tên hàng và số lượng, không có giá
    case 'GET /kho/incoming': {
      need(u, 'receive', 'purchase'); const { results } = await DB.prepare("SELECT x.id, x.day, x.at, x.by, x.note, x.lines, x.dst, s.name src_name, d.name dst_name FROM xfers x JOIN stores s ON s.id = x.src JOIN stores d ON d.id = x.dst WHERE x.st = 'sent' AND x.dst IN (SELECT value FROM json_each(?1)) ORDER BY x.at").bind(JSON.stringify(await sids())).all();
      const I = new Map((await DB.prepare('SELECT id, code, name, unit, pack, pack_name FROM ings').all()).results.map((i) => [i.id, i]));
      return json({ rows: results.map((r) => ({ ...r, lines: JSON.parse(r.lines).map((l) => { const i = I.get(l.ing) || {}; return { ing: l.ing, qty: l.qty, code: i.code || '', name: i.name || '?', unit: i.unit || '', pack: i.pack || 1, pack_name: i.pack_name || '' }; }) })) });
    }
    // Quán nhận hàng: tồn quán tăng theo số thực nhận, giờ nhận. Bấm hai lần chỉ cộng một lần. Lệch thì phiếu chờ kho xác nhận
    case 'POST /kho/xget': {
      need(u, 'receive', 'purchase'); const d = await body(), xid = id(b), x = await DB.prepare('SELECT * FROM xfers WHERE id = ?').bind(xid).first(); if (!x) throw new Stop(409, 'Phiếu không còn'); await shop(x.dst);
      if (x.st !== 'sent') throw new Stop(409, 'Phiếu này đã nhận rồi');
      const got = new Map(list(d.lines || [], 200, (l) => ({ ing: id(l.ing), got: num(l.got, 'Số nhận'), why: opt(l.why, 60).trim() })).map((l) => [l.ing, l])), lines = JSON.parse(x.lines).map((l) => { const g = got.get(l.ing), n = g ? g.got : l.qty; return { ...l, got: n, why: Math.abs(n - l.qty) > 1e-9 ? g.why : '' }; });
      const off = lines.filter((l) => Math.abs(l.got - l.qty) > 1e-9); if (off.some((l) => !l.why)) throw bad('Dòng nào nhận khác số gửi thì chọn lý do');
      const claim = await DB.prepare("UPDATE xfers SET st = ?2, got_at = ?3, got_by = ?4, lines = ?5, cost = ?6, total = ?7 WHERE id = ?1 AND st = 'sent'").bind(xid, off.length ? 'diff' : 'done', now, u.name, JSON.stringify(lines), R(lines.reduce((n, l) => n + l.got * l.cost, 0)), R(lines.reduce((n, l) => n + l.got * l.price, 0))).run(); if (!claim.meta.changes) throw new Stop(409, 'Phiếu này đã nhận rồi');
      const B = await loadBook(DB), inn = lines.filter((l) => l.got > 0).map((l) => ({ ing: l.ing, qty: l.got, cost: x.kind === 'sale' ? l.price : l.cost })), total = R(lines.reduce((n, l) => n + l.got * l.price, 0)), src = await DB.prepare('SELECT s.name, s.company, c.name cname, c.legal FROM stores s LEFT JOIN companies c ON c.id = s.company WHERE s.id = ?').bind(x.src).first();
      const w = await avgIn(DB, B, x.dst, inn, { now, by: u.name, note: 'Nhận từ ' + (src?.name || 'kho') });
      for (const l of inn) w.push(ins(DB, { k: `in:${xid}:${l.ing}`, at: now, store: x.dst, ing: l.ing, qty: l.qty, cost: l.cost || null, kind: 'TRANSFER_IN', src: 'move', src_id: xid, by: u.name, note: x.note }));
      if (x.kind === 'sale' && total > 0) { const sid = 'co-' + src.company, sname = src.legal || src.cname || src.company, inv = 'x-' + xid;
        w.push(DB.prepare('INSERT INTO sups (id, name, short) VALUES (?1, ?2, ?3) ON CONFLICT(id) DO UPDATE SET gone = 0').bind(sid, sname, src.cname || sname), DB.prepare("INSERT OR IGNORE INTO invoices (id, sup, store, no, day, due, net, vat, total, paid, note, by, at) VALUES (?1, ?2, ?3, '', ?4, '', ?5, 0, ?5, 0, ?6, ?7, ?8)").bind(inv, sid, x.dst, h.dayOf(now), total, `Xuất kho từ ${src.name}${x.note ? ' · ' + x.note : ''}`, u.name, now), DB.prepare('UPDATE xfers SET inv = ?2 WHERE id = ?1').bind(xid, inv)); }
      if (w.length) await DB.batch(w); return json({ ok: true, diff: off.length });
    }
    // Kho xác nhận số thực nhận: số quán nhận là số đúng, kho cộng lại phần thiếu hoặc trừ thêm phần thừa để số xuất = số nhận. Nhật ký chỉ ghi thêm
    case 'POST /kho/xfix': {
      need(u, 'transfer_fix'); const d = await body(), xid = id(b), x = await DB.prepare('SELECT * FROM xfers WHERE id = ?').bind(xid).first(); if (!x || x.st !== 'diff') throw new Stop(409, 'Phiếu không có số lệch chờ xác nhận');
      const c = await DB.prepare("UPDATE xfers SET st = 'done', fix_at = ?2, fix_by = ?3 WHERE id = ?1 AND st = 'diff'").bind(xid, now, u.name).run(); if (!c.meta.changes) throw new Stop(409, 'Phiếu này đã xác nhận rồi');
      const w = []; for (const l of JSON.parse(x.lines)) { const diff = l.qty - l.got; if (Math.abs(diff) < 1e-9) continue;
        w.push(ins(DB, { k: `fix:${xid}:${l.ing}`, at: now, store: x.src, ing: l.ing, qty: diff, cost: l.cost || null, kind: 'TRANSFER_OUT', src: 'xfix', src_id: xid, by: u.name, note: 'Điều chỉnh theo số quán thực nhận' }), DB.prepare('INSERT INTO xfer_fixes (xfer, src, dst, ing, sent, got, diff, why, note, by, at) VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?9, ?10, ?11)').bind(xid, x.src, x.dst, l.ing, l.qty, l.got, diff, l.why || '', opt(d.note, 200), u.name, now)); }
      if (w.length) await DB.batch(w); return done();
    }
    case 'GET /kho/fixes': { need(u, 'stock', 'transfer_fix'); const [f, t] = range(); return json({ rows: (await DB.prepare('SELECT * FROM xfer_fixes WHERE at >= ?1 AND at < ?2 AND (src IN (SELECT value FROM json_each(?3)) OR dst IN (SELECT value FROM json_each(?3))) ORDER BY id DESC LIMIT 1000').bind(Date.parse(f + 'T00:00:00+07:00'), Date.parse(t + 'T00:00:00+07:00') + 864e5, JSON.stringify(await sids())).all()).results }); }
    // ---- Sản xuất: thành phẩm là hàng tự làm (own) hoặc đồ pha sẵn có nhập kho. Trừ đúng nguyên liệu thực dùng (sửa được so với công thức chuẩn),
    // cộng thành phẩm theo số thực tế. Giá một đơn vị = tổng tiền nguyên liệu ÷ số thực tế, ghi thành giá mới của thành phẩm ----
    case 'POST /kho/make': {
      need(u, 'stock'); const d = await body(), s = await shop(d.store), ing = id(d.ing), n = num(d.batches || 1, 'Số mẻ', false), note = opt(d.note, 200), B = await loadBook(DB), i = B.ings.get(ing);
      if (!i || i.gone || !(i.kind === 'own' || (i.kind === 'prep' && i.stocked))) throw bad('Chọn thành phẩm'); const set = B.pick(ing, 'ing', '', '', '', now), std = set?.lines.length ? (i.kind === 'own' ? i.batch : i.pack || 1) * n : 0;
      const used = d.lines ? list(d.lines, 60, (l) => ({ ing: id(l.ing), qty: num(l.qty, 'Số lượng', false), unit: opt(l.unit, 20) })) : (set?.lines || []).map((z) => ({ ing: z.ing, qty: z.qty * n }));
      if (!used.length) throw bad('Nhập nguyên liệu đã dùng'); if (new Set(used.map((l) => l.ing)).size !== used.length) throw bad('Mỗi mã chỉ ghi một dòng, cộng dồn số lượng vào một dòng');
      const out = d.out ? num(d.out, 'Thành phẩm thực tế', false) * (await factor(ing, d.out_unit)) : std; if (!(out > 0)) throw bad('Nhập số thành phẩm thực tế');
      const mid = crypto.randomUUID(), lines = [], w = []; let total = 0, miss = [];
      const m = new Map(); // đồ pha sẵn không có tồn riêng thì bung về nguyên liệu gốc
      for (const z of used) { if (!B.ings.has(z.ing) || z.ing === ing) throw bad('Nguyên liệu không hợp lệ'); for (const r of B.raw(z.ing, z.qty * (await factor(z.ing, z.unit)), now)) m.set(r.ing, (m.get(r.ing) || 0) + r.qty); }
      for (const [k, qty] of m) { const cost = B.priceAt(k, now, s); if (cost == null) miss.push(B.ings.get(k)?.name || k); total += qty * (cost || 0); lines.push({ ing: k, qty, cost: cost || 0 }); w.push(ins(DB, { k: `mk:${mid}:${k}`, at: now, store: s, ing: k, qty: -qty, cost, kind: 'PRODUCE_OUT', src: 'make', src_id: mid, rset: set?.id || '', by: u.name, note })); }
      if (miss.length && !d.sure) return json({ confirm: true, miss });
      const per = total / out, avg = await avgIn(DB, B, s, [{ ing, qty: out, cost: per }], { now, by: u.name, note: 'Phiếu sản xuất ' + mid.slice(0, 8), wide: true });
      w.push(...avg, ins(DB, { k: `mk:${mid}:out`, at: now, store: s, ing, qty: out, cost: per, kind: 'PRODUCE_IN', src: 'make', src_id: mid, rset: set?.id || '', by: u.name, note }));
      w.push(DB.prepare('INSERT INTO prods (id, day, store, ing, batches, qty, cost, lines, note, by, at, std) VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?9, ?10, ?11, ?12)').bind(mid, h.dayOf(now), s, ing, n, out, R(total), JSON.stringify(lines), note, u.name, now, std));
      await DB.batch(w); return json({ ok: true, id: mid, qty: out, cost: R(total) });
    }
    case 'GET /kho/prods': { need(u, 'stock'); const [f, t] = range(); const { results } = await DB.prepare('SELECT * FROM prods WHERE day BETWEEN ?1 AND ?2 AND store IN (SELECT value FROM json_each(?3)) ORDER BY day DESC, at DESC').bind(f, t, JSON.stringify(await sids())).all(); return json({ rows: results.map((r) => ({ ...r, lines: JSON.parse(r.lines) })) }); }
    // Đảo phiếu: phiếu gốc vẫn còn để tra, sổ ghi dòng ngược lại
    case 'DELETE /kho/prods': {
      need(u, 'stock'); const x = await DB.prepare('SELECT * FROM prods WHERE id = ?').bind(id(b)).first(); if (!x || x.rev_at) return done();
      const { results } = await DB.prepare("SELECT * FROM ledger WHERE src_id = ? AND kind IN ('PRODUCE_OUT', 'PRODUCE_IN') AND rev = ''").bind(x.id).all(), B = await loadBook(DB);
      const avg = await avgIn(DB, B, x.store, results.filter((r) => r.kind === 'PRODUCE_IN').map((r) => ({ ing: r.ing, qty: -r.qty, cost: r.cost })), { now, by: u.name, note: 'Đảo phiếu sản xuất', wide: true });
      await DB.batch([...avg, ...results.map((r) => ins(DB, { ...r, k: 'rev:' + r.k, qty: -r.qty, rev: r.k, by: u.name, at: now, note: 'Đảo phiếu sản xuất' })), DB.prepare('UPDATE prods SET rev_at = ?2, rev_by = ?3 WHERE id = ?1').bind(x.id, now, u.name)]);
      return done();
    }
    case 'GET /kho/xfers': {
      need(u, 'stock', 'purchase', 'receive'); const [f, t] = range(), ids = JSON.stringify(await sids());
      const { results } = await DB.prepare("SELECT x.*, i.paid FROM xfers x LEFT JOIN invoices i ON i.id = x.inv WHERE (x.day BETWEEN ?1 AND ?2 OR x.st IN ('sent', 'diff')) AND (x.src IN (SELECT value FROM json_each(?3)) OR x.dst IN (SELECT value FROM json_each(?3))) ORDER BY x.day DESC, x.at DESC").bind(f, t, ids).all();
      return json({ rows: results.map((r) => ({ ...r, lines: JSON.parse(r.lines) })).map((r) => (priceOK ? r : { ...r, cost: undefined, total: undefined, markup: undefined, lines: r.lines.map(({ cost, price, ...l }) => l) })) });
    }
    case 'DELETE /kho/xfers': {
      need(u, 'purchase'); const x = await DB.prepare('SELECT x.*, i.paid FROM xfers x LEFT JOIN invoices i ON i.id = x.inv WHERE x.id = ?').bind(id(b)).first(); if (!x) return done();
      if (x.st !== 'sent') throw new Stop(409, 'Quán đã nhận hàng nên không huỷ được phiếu. Sai số thì ghi hủy hoặc chuyển lại');
      const { results } = await DB.prepare("SELECT * FROM ledger WHERE src_id = ? AND kind IN ('TRANSFER_OUT', 'TRANSFER_IN') AND rev = ''").bind(x.id).all();
      await DB.batch([...results.map((r) => ins(DB, { ...r, k: 'rev:' + r.k + ':' + now, qty: -r.qty, rev: r.k, by: u.name, at: now, note: 'Huỷ phiếu chuyển kho' })), DB.prepare('INSERT INTO audit (at, by, act, what) VALUES (?, ?, ?, ?)').bind(now, u.name, 'DELETE xfers', 'Huỷ phiếu chuyển ' + x.id.slice(0, 8)), DB.prepare("UPDATE prs SET st = 'open', po = '', ok_by = NULL, ok_at = NULL WHERE po = ?").bind(x.id), DB.prepare('DELETE FROM xfers WHERE id = ?').bind(x.id)]);
      return done();
    }
    // ---- Kiểm kê: lưu theo từng dòng để hai người đếm hai khu không đè số của nhau. Ô trống = chưa đếm, khác số 0 ----
    // Phiếu đếm ở quán (Cashier, điện thoại): phiếu đang mở của quán nếu có, và danh sách mã cần đếm theo GAM đã chọn. Không gửi số sổ, không có giá
    case 'GET /kho/tocount': {
      need(u, 'count', 'waste'); const s = await shop(q('store')), scope = q('scope') === 'full' ? 'full' : 'daily', c = await DB.prepare("SELECT * FROM counts WHERE store = ? AND st = 'open' AND scope = ? ORDER BY at DESC LIMIT 1").bind(s, scope).first(), tpl = JSON.parse((await DB.prepare('SELECT ings FROM count_tpls WHERE store = ? AND scope = ?').bind(s, scope).first())?.ings || '[]');
      const [ings, un, gr] = await DB.batch(["SELECT id, code, name, unit, grp, kind FROM ings WHERE gone = 0 AND (kind <> 'prep' OR stocked = 1) ORDER BY name", 'SELECT * FROM ing_units', 'SELECT id, name FROM ing_groups WHERE gone = 0 ORDER BY pos, name'].map((x) => DB.prepare(x))), U = new Map(un.results.map((x) => [x.ing, x])), G = gr.results.map((g) => g.id), done1 = new Map(c ? (await DB.prepare('SELECT ing, qty, ok FROM count_lines WHERE cid = ?').bind(c.id).all()).results.map((l) => [l.ing, l]) : []);
      const pos = (i) => (tpl.length ? tpl.indexOf(i.id) : (G.indexOf(i.grp) + 1 || 999)), l = ings.results.filter((i) => done1.has(i.id) || !tpl.length || tpl.includes(i.id) || q('all')).sort((x, y) => pos(x) - pos(y));
      return json({ id: c?.id || '', at: c?.at || 0, groups: gr.results, lines: l.map((i) => ({ ing: i.id, code: i.code, name: i.name, unit: i.unit, grp: i.grp, kind: i.kind, u2: U.get(i.id)?.unit || '', f2: U.get(i.id)?.factor || 1, qty: done1.get(i.id)?.qty ?? null, ok: done1.get(i.id)?.ok || 0 })) });
    }
    // Việc cần xem của kho, cho Dashboard
    case 'GET /kho/todo': {
      need(u, 'stock', 'purchase', 'adjust'); const ids = JSON.stringify(await sids()), IN = "IN (SELECT value FROM json_each(?1))";
      const [late, diff, po, loss, cnt] = await DB.batch([DB.prepare(`SELECT id, src, dst, at FROM xfers WHERE st = 'sent' AND at < ?2 AND (src ${IN} OR dst ${IN})`).bind(ids, now - 864e5), DB.prepare(`SELECT id, src, dst, at FROM xfers WHERE st = 'diff' AND src ${IN}`).bind(ids), DB.prepare(`SELECT id, store, day FROM buys WHERE st = 'ordered' AND at < ?2 AND store ${IN}`).bind(ids, now - 7 * 864e5), DB.prepare(`SELECT id, store, ing, qty, std FROM prods WHERE rev_at IS NULL AND std > 0 AND qty < std * 0.9 AND at > ?2 AND store ${IN}`).bind(ids, now - 7 * 864e5), DB.prepare(`SELECT id, store, at FROM counts WHERE st = 'open' AND store ${IN} AND EXISTS (SELECT 1 FROM count_lines l WHERE l.cid = counts.id AND l.qty IS NOT NULL)`).bind(ids)]);
      return json({ late: late.results, diff: diff.results, po: po.results, loss: loss.results, count: cnt.results });
    }
    case 'GET /kho/counts': {
      need(u, 'count', 'adjust', 'loss'); const ids = JSON.stringify(await sids()), seeBook = can(u, 'count_book') || can(u, 'adjust');
      const cs = (await DB.prepare(`SELECT * FROM counts WHERE store IN (SELECT value FROM json_each(?1)) AND (st = 'open' OR at > ?2) ORDER BY at DESC LIMIT 60`).bind(ids, now - 40 * 864e5).all()).results;
      const ls = cs.length ? (await DB.prepare('SELECT * FROM count_lines WHERE cid IN (SELECT value FROM json_each(?))').bind(JSON.stringify(cs.map((c) => c.id))).all()).results : [];
      const L = Map.groupBy(ls, (l) => l.cid);
      for (const c of cs) { const lines = L.get(c.id) || [], bk = seeBook && c.st === 'open' ? await bookAt(DB, c.store, lines.map((l) => l.ing), c.at) : null; c.lines = lines.map((l) => ({ ...l, book: seeBook ? (c.st === 'open' ? bk.get(l.ing) ?? 0 : l.book) : undefined })); }
      return json({ rows: cs, see_book: seeBook });
    }
    case 'PUT /kho/count': {
      need(u, 'count'); const d = await body(), cid = id(b), old = await DB.prepare('SELECT * FROM counts WHERE id = ?').bind(cid).first();
      if (old && old.st !== 'open') throw new Stop(409, 'Phiếu đếm đã duyệt xong');
      const s = old ? old.store : await shop(d.store), at = old ? old.at : d.at ? Number(d.at) : now;
      if (!Number.isFinite(at) || at > now + 6e4) throw bad('Giờ đếm không hợp lệ');
      const lines = [];
      for (const l of list(d.lines || [], 400, (r) => r)) { const ing = id(l.ing), more = { why: opt(l.why, 60).trim(), price: l.price > 0 && Number.isFinite(l.price) ? l.price : null }; if (l.qty === null || l.qty === '') { lines.push({ ing, raw: '', qty: null, ...more }); continue; } lines.push({ ing, raw: opt(l.raw, 60), qty: num(l.qty, 'Số đếm'), ...more }); }
      if (!old && at < (await lockOf(DB)).end) throw bad('Tháng này đã khoá sổ kho');
      await DB.batch([...(old ? [] : [DB.prepare('INSERT INTO counts (id, store, at, scope, by, made, note) VALUES (?, ?, ?, ?, ?, ?, ?)').bind(cid, s, R(at / 6e4) * 6e4, ['full', 'open'].includes(d.scope) ? d.scope : 'daily', u.name, now, opt(d.note, 200))]),
        ...lines.map((l) => DB.prepare('INSERT INTO count_lines (cid, ing, raw, qty, why, price) VALUES (?1, ?2, ?3, ?4, ?5, ?6) ON CONFLICT(cid, ing) DO UPDATE SET raw = ?3, qty = ?4, why = ?5, price = COALESCE(?6, price) WHERE ok = 0').bind(cid, l.ing, l.raw, l.qty, l.why, l.price))]);
      return done();
    }
    // Duyệt từng dòng (ings) hoặc cả phiếu: chỉ lúc này mới ghi COUNT_ADJUST = đếm − sổ tại giờ đếm. Mã lệch phải có nguyên nhân.
    // Nguyên nhân "Đếm sai" thì trả về cho quán đếm lại; "Ghi sai phiếu", "Quên ghi phiếu" thì phải sửa phiếu, không dùng điều chỉnh để che.
    // Phiếu tồn đầu kỳ (scope open): ghi OPENING kèm đơn giá, đặt luôn giá bình quân của nơi đó
    case 'POST /kho/countok': {
      need(u, 'adjust'); const d = await body(), c = await DB.prepare("SELECT * FROM counts WHERE id = ? AND st = 'open'").bind(id(b)).first();
      if (!c) throw new Stop(409, 'Phiếu đếm không còn chờ duyệt'); if (mine && !mine.includes(c.store)) throw new Stop(403, 'Bạn không quản lý cửa hàng này'); if (c.at < (await lockOf(DB)).end) throw new Stop(409, 'Tháng này đã khoá sổ kho');
      const pick = d.ings ? new Set(list(d.ings, 400, id)) : null, ls = (await DB.prepare('SELECT * FROM count_lines WHERE cid = ? AND ok = 0 AND qty IS NOT NULL').bind(c.id).all()).results.filter((l) => !pick || pick.has(l.ing)), open = c.scope === 'open';
      if (!ls.length && !d.close) throw bad('Chưa chọn dòng nào đã đếm');
      if (!d.sure) { const pend = await pendDocs(DB, c.store); if (pend.length) return json({ confirm: true, pend }); }
      const bk = await bookAt(DB, c.store, ls.map((l) => l.ing), c.at), B = await loadBook(DB), nm = (l) => l.slice(0, 5).map((x) => B.ings.get(x.ing)?.name || x.ing).join(', ') + (l.length > 5 ? '…' : ''), off = (l) => Math.abs(l.qty - (bk.get(l.ing) ?? 0)) > 1e-9, w = []; let n = 0, back = 0;
      if (!open) { const no = ls.filter((l) => off(l) && !l.why); if (no.length) throw bad('Chọn nguyên nhân cho mã lệch: ' + nm(no)); const doc = ls.filter((l) => off(l) && ['Ghi sai phiếu', 'Quên ghi phiếu'].includes(l.why)); if (doc.length) throw bad('Sửa hoặc ghi bổ sung phiếu trước, số lệch tự tính lại: ' + nm(doc)); }
      else { const no = ls.filter((l) => l.qty > 0 && l.price == null && B.priceAt(l.ing, c.at, c.store) == null); if (no.length) throw bad('Nhập đơn giá tồn đầu cho: ' + nm(no)); }
      for (const l of ls) {
        if (!open && off(l) && l.why === 'Đếm sai') { w.push(DB.prepare("UPDATE count_lines SET qty = NULL, raw = '', why = '' WHERE cid = ? AND ing = ?").bind(c.id, l.ing)); back++; continue; }
        const book = bk.get(l.ing) ?? 0, diff = l.qty - book, cost = open && l.price ? l.price : B.priceAt(l.ing, c.at, c.store) ?? B.priceAt(l.ing, now, c.store); n++;
        w.push(DB.prepare('UPDATE count_lines SET ok = 1, ok_by = ?, book = ?, cost = ?, ok_at = ? WHERE cid = ? AND ing = ?').bind(u.name, book, cost, now, c.id, l.ing));
        if (Math.abs(diff) > 1e-9) w.push(ins(DB, { k: `count:${c.id}:${l.ing}`, at: c.at, store: c.store, ing: l.ing, qty: diff, cost, kind: open ? 'OPENING' : 'COUNT_ADJUST', src: 'count', src_id: c.id, by: u.name, note: open ? 'Tồn đầu kỳ' : l.why }));
        if (open && l.price) { const i = B.ings.get(l.ing); w.push(DB.prepare("INSERT INTO ing_prices (ing, price, from_at, in_price, in_unit, by, at, note, store, auto) VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, 'Tồn đầu kỳ', ?8, 1)").bind(l.ing, l.price, Math.min(c.at, now), l.price * (i?.pack || 1), i?.pack_name || i?.unit || '', u.name, now, c.store)); if (B.priceAt(l.ing, now) == null) w.push(DB.prepare("INSERT INTO ing_prices (ing, price, from_at, in_price, in_unit, by, at, note, store, auto) VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, 'Tồn đầu kỳ', '', 1)").bind(l.ing, l.price, Math.min(c.at, now), l.price * (i?.pack || 1), i?.pack_name || i?.unit || '', u.name, now), DB.prepare('UPDATE ings SET cost = ?2, priced = 1 WHERE id = ?1').bind(l.ing, l.price)); }
      }
      if (d.close && !back) w.push(DB.prepare("UPDATE counts SET st = 'done' WHERE id = ?").bind(c.id));
      for (let k = 0; k < w.length; k += 80) await DB.batch(w.slice(k, k + 80)); return json({ ok: true, n, back });
    }
    // Báo cáo điều chỉnh kiểm kê: mỗi dòng một lần điều chỉnh, để kế toán định khoản
    case 'GET /kho/adjusts': { need(u, 'loss', 'adjust', 'stock'); const [f, t] = range(); const { results } = await DB.prepare("SELECT l.*, c.store, c.at, c.scope FROM count_lines l JOIN counts c ON c.id = l.cid WHERE l.ok = 1 AND c.scope <> 'open' AND ABS(l.qty - l.book) > 1e-9 AND c.at >= ?1 AND c.at < ?2 AND c.store IN (SELECT value FROM json_each(?3)) ORDER BY c.at DESC, l.ing LIMIT 3000").bind(Date.parse(f + 'T00:00:00+07:00'), Date.parse(t + 'T00:00:00+07:00') + 864e5, JSON.stringify(await sids())).all(); return json({ rows: priceOK ? results : results.map(({ cost, price, ...r }) => r) }); }
    // Danh sách mã cần đếm của từng quán (hằng ngày / cuối tháng); trống = đếm hết. Danh sách nguyên nhân lệch
    case 'PUT /kho/tpl': { need(u, 'adjust', 'catalog'); const d = await body(), s = await shop(b), scope = d.scope === 'full' ? 'full' : 'daily', l = list(d.ings || [], 400, id); await DB.prepare(l.length ? 'INSERT INTO count_tpls (store, scope, ings, by, at) VALUES (?1, ?2, ?3, ?4, ?5) ON CONFLICT(store, scope) DO UPDATE SET ings = ?3, by = ?4, at = ?5' : 'DELETE FROM count_tpls WHERE store = ?1 AND scope = ?2').bind(...(l.length ? [s, scope, JSON.stringify(l), u.name, now] : [s, scope])).run(); return done(); }
    case 'PUT /kho/whys': { need(u, 'adjust'); const l = list((await body()).list || [], 20, (x) => str(x, 40, 'Nguyên nhân').trim()); await DB.prepare("INSERT INTO settings (k, v) VALUES ('count_whys', ?) ON CONFLICT(k) DO UPDATE SET v = excluded.v").bind(JSON.stringify(l)).run(); return done(); }
    // Khoá kỳ: khoá tới hết một tháng đã qua, hoặc mở lại (month trống)
    case 'POST /kho/lock': {
      need(u, 'period'); const m = (await body()).month || ''; if (m && (!/^\d{4}-\d{2}$/.test(m) || m >= h.dayOf(now).slice(0, 7))) throw bad('Chỉ khoá được tháng đã qua');
      const old = (await lockOf(DB)).month; await DB.batch([DB.prepare("INSERT INTO settings (k, v) VALUES ('kho_lock', ?) ON CONFLICT(k) DO UPDATE SET v = excluded.v").bind(m), DB.prepare('INSERT INTO audit (at, by, act, what) VALUES (?, ?, ?, ?)').bind(now, u.name, 'POST kho', `Khoá sổ kho: ${old || 'chưa khoá'} → ${m || 'mở khoá'}`)]); return done();
    }
    // Xuất bán 3 tầng: món bán → lượng đồ pha sẵn → nguyên liệu gốc
    case 'GET /kho/sold': {
      need(u, 'stock', 'loss'); await stockSoft(DB, null); const [f, t] = range(), ids = JSON.stringify(await sids()), a = Date.parse(f + 'T00:00:00+07:00'), z = Date.parse(t + 'T00:00:00+07:00') + 864e5, W = "g.kind = 'SALE' AND g.at >= ?1 AND g.at < ?2 AND g.store IN (SELECT value FROM json_each(?3))";
      const [items, prep, raw] = await DB.batch([
        DB.prepare(`SELECT l.value ->> 'item' item, l.value ->> 'name' name, COALESCE(l.value ->> 'size', '') size, SUM(l.value ->> 'qty') qty FROM orders o, json_each(o.lines) l WHERE o.day BETWEEN ?1 AND ?2 AND o.refund_at IS NULL AND o.stocked IS NOT NULL AND o.store IN (SELECT value FROM json_each(?3)) AND l.value ->> 'book' IS NULL AND EXISTS (SELECT 1 FROM sale_costs s WHERE s.oid = o.id AND s.line = l.key) GROUP BY 1, 2, 3 ORDER BY qty DESC`).bind(f, t, ids),
        DB.prepare(`SELECT via ing, SUM(q) qty FROM (SELECT g.via, g.src_id, g.line, g.src, MAX(g.via_qty) * CASE WHEN g.src = 'void' THEN -1 ELSE 1 END q FROM ledger g WHERE ${W} AND g.via <> '' GROUP BY 1, 2, 3, 4) GROUP BY 1 ORDER BY qty DESC`).bind(a, z, ids),
        DB.prepare(`SELECT g.ing, SUM(-g.qty) qty, SUM(CASE WHEN g.via <> '' THEN -g.qty ELSE 0 END) prep, SUM(-g.qty * g.cost) amt FROM ledger g WHERE ${W} GROUP BY 1 HAVING ABS(SUM(g.qty)) > 1e-9 ORDER BY amt DESC`).bind(a, z, ids)]);
      return json({ items: items.results, prep: prep.results, raw: priceOK ? raw.results : raw.results.map(({ amt, ...r }) => r) });
    }
    // Phiếu kho: một danh sách chung cho mọi loại phiếu làm đổi tồn
    case 'GET /kho/docs': {
      need(u, 'stock', 'purchase', 'loss'); const [f, t] = range(), ids = JSON.stringify(await sids()), a = Date.parse(f + 'T00:00:00+07:00'), z = Date.parse(t + 'T00:00:00+07:00') + 864e5;
      const { results } = await DB.prepare("SELECT g.src_id id, MIN(g.kind) kind, g.src, MIN(g.store) store, MIN(g.at) at, MAX(g.by) by, MAX(g.note) note, COUNT(DISTINCT g.ing) n, SUM(ABS(g.qty) * COALESCE(g.cost, 0)) amt, SUM(g.rev <> '') revs FROM ledger g WHERE g.at >= ?1 AND g.at < ?2 AND g.src NOT IN ('order', 'void', 'switch', 'move', 'xfix', 'make') AND g.store IN (SELECT value FROM json_each(?3)) GROUP BY g.src_id, g.src ORDER BY at DESC LIMIT 1000").bind(a, z, ids).all();
      const xf = (await DB.prepare('SELECT id, src, dst, at, got_at, got_by, by, note, st, kind, lines, total, cost FROM xfers WHERE at >= ?1 AND at < ?2 AND (src IN (SELECT value FROM json_each(?3)) OR dst IN (SELECT value FROM json_each(?3))) ORDER BY at DESC LIMIT 500').bind(a, z, ids).all()).results, pr = (await DB.prepare('SELECT id, store, ing, at, by, note, cost, lines, rev_at FROM prods WHERE at >= ?1 AND at < ?2 AND store IN (SELECT value FROM json_each(?3)) ORDER BY at DESC LIMIT 500').bind(a, z, ids).all()).results;
      const rows = [...results.map((r) => ({ ...r, type: r.src, from: ['PURCHASE', 'OPENING', 'COUNT_ADJUST'].includes(r.kind) ? '' : r.store, to: ['PURCHASE', 'OPENING', 'COUNT_ADJUST'].includes(r.kind) ? r.store : '', st: r.revs ? 'rev' : 'done' })), ...xf.map((r) => ({ id: r.id, type: 'move', from: r.src, to: r.dst, at: r.at, by: r.by, note: r.note, n: JSON.parse(r.lines).length, amt: r.total, st: r.st })), ...pr.map((r) => ({ id: r.id, type: 'make', from: r.store, to: r.store, at: r.at, by: r.by, note: r.note, n: JSON.parse(r.lines).length, amt: r.cost, st: r.rev_at ? 'rev' : 'done' }))].sort((x, y) => y.at - x.at);
      return json({ rows: priceOK ? rows : rows.map(({ amt, ...r }) => r) });
    }
    case 'GET /kho/doc': { need(u, 'stock', 'purchase', 'loss'); const { results } = await DB.prepare('SELECT * FROM ledger WHERE src_id = ?1 AND store IN (SELECT value FROM json_each(?2)) ORDER BY id').bind(id(b), JSON.stringify(await sids())).all(); return json({ rows: priceOK ? results : results.map(({ cost, ...r }) => r) }); }
    case 'DELETE /kho/count': { need(u, 'count'); await DB.batch([DB.prepare("DELETE FROM count_lines WHERE cid = ?1 AND EXISTS (SELECT 1 FROM counts WHERE id = ?1 AND st = 'open') AND NOT EXISTS (SELECT 1 FROM count_lines WHERE cid = ?1 AND ok = 1)").bind(id(b)), DB.prepare("DELETE FROM counts WHERE id = ? AND st = 'open' AND NOT EXISTS (SELECT 1 FROM count_lines WHERE cid = counts.id)").bind(id(b))]); return done(); }
  }
  return null;
}

// Mua hàng đã nhận: cộng kho theo giá trên phiếu. Không tự đổi giá admin, chỉ báo lệch
export async function buyIn(DB, buy, lines, by, now) {
  const B0 = await loadBook(DB), warn = lines.map((l) => ({ ing: l.ing, admin: B0.priceAt(l.ing, now, buy.store), paid: l.qty ? l.price / l.qty : 0 })).filter((x) => x.admin && x.paid && Math.abs(x.paid - x.admin) / x.admin > 0.3).map((x) => ({ ...x, pct: R(((x.paid - x.admin) / x.admin) * 100) }));
  // Giá thật của nhà cung cấp trộn vào giá bình quân của nơi nhận; dòng giá 0 (hàng tặng) chỉ cộng số lượng
  const w = await avgIn(DB, B0, buy.store, lines.filter((l) => l.qty > 0 && l.price > 0).map((l) => ({ ing: l.ing, qty: l.qty, cost: l.price / l.qty })), { now, by, note: 'Phiếu nhập ' + buy.id.slice(0, 8), wide: true });
  w.push(...lines.map((l, i) => ins(DB, { k: `buy:${buy.id}:${i}`, at: now, store: buy.store, ing: l.ing, qty: l.qty, cost: l.qty ? l.price / l.qty : null, kind: 'PURCHASE', src: 'buy', src_id: buy.id, by })));
  if (w.length) await DB.batch(w);
  return warn;
}
export { OUT };
