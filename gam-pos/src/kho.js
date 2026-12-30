// Kho tự động (bộ tài liệu GAM 20/12/2026). Sổ kho (bảng ledger) chỉ ghi thêm: tồn = tổng các dòng, sai thì ghi dòng đảo.
// Bill thanh toán xong thì ghi dòng SALE cho từng nguyên liệu và bao bì, cùng giá vốn từng dòng món (sale_costs) lúc bán.
const R = Math.round, KINDS = ['food', 'own', 'resale', 'pack', 'prep'], UNITS = ['g', 'ml', 'cái'], TEMPS = ['', 'hot', 'iced'], OTYPES = ['', 'dine_in', 'takeaway', 'delivery'], FX = ['none', 'add', 'temp', 'item'];
export const KHO_PERMS = ['cost', 'price', 'recipe', 'catalog', 'count', 'count_book', 'loss', 'adjust', 'purchase', 'receive', 'transfer_fix', 'waste', 'togo', 'void_mark', 'pay_fix', 'void', 'period'];
const OUT = ['WASTE', 'TEST', 'INTERNAL'], MOVE_KIND = { waste: 'WASTE', test: 'TEST', internal: 'INTERNAL' };

// Loại đơn từ kênh bán: tại quán / mang đi / app giao hàng
export const otypeOf = (ch, chans) => (ch === 'dine_in' ? 'dine_in' : ch === 'takeaway' ? 'takeaway' : chans.get(ch)?.kind === 'app' ? 'delivery' : 'takeaway');

// ---- Sổ công thức: mọi bản (draft + active) để chọn theo giờ bán ----
export async function loadBook(DB) {
  const [sets, lines, ings, prices, fx, items, tops, chans] = await DB.batch(['SELECT * FROM rsets', 'SELECT * FROM rlines ORDER BY pos', 'SELECT id, code, name, kind, unit, pack, pack_name, priced, gone, stocked, batch FROM ings', 'SELECT ing, price, from_at FROM ing_prices ORDER BY from_at, id', 'SELECT * FROM opt_fx', 'SELECT id, name, price, sizes, tops, combo, cost FROM items', 'SELECT id, name, list FROM tops', 'SELECT id, kind FROM channels'].map((s) => DB.prepare(s)));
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
  const priceAt = (ing, at) => { let p = null; for (const r of P.get(ing) || []) if (r.from_at <= at) p = r.price; else break; return p; };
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
  const add = (s, k, part) => { for (const y of s?.lines || []) for (const z of B.raw(y.ing, y.qty * k, at)) out.push({ ...z, part, rset: s.id }); };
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
function costOf(B, use, at) {
  const m = new Map(), miss = [];
  for (const x of use) { const k = x.ing, o = m.get(k) || { ing: k, qty: 0, part: x.part, rset: x.rset }; o.qty += x.qty; m.set(k, o); }
  let ing = 0, pack = 0;
  for (const o of m.values()) { o.cost = B.priceAt(o.ing, at); if (o.cost == null) miss.push('price:' + o.ing); else if (o.part === 'pack') pack += o.qty * o.cost; else ing += o.qty * o.cost; }
  return { rows: [...m.values()], ing, pack, miss };
}

const status = (miss) => (miss.some((x) => !x.startsWith('price:')) ? 'missing_recipe' : miss.length ? 'missing_price' : 'ok');
const ins = (DB, r) => DB.prepare('INSERT OR IGNORE INTO ledger (k, at, made, store, ing, qty, cost, kind, src, src_id, line, rset, rev, by, note) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)').bind(r.k, r.at, Date.now(), r.store, r.ing, r.qty, r.cost ?? null, r.kind, r.src || '', r.src_id || '', r.line ?? null, r.rset || '', r.rev || '', r.by || '', r.note || '');

// Ghi kho cho các bill chưa ghi (từ lúc bắt đầu sổ). Chạy lại bao nhiêu lần cũng chỉ trừ một lần nhờ khóa k
export async function stockOrders(DB, ids, max = 40) {
  const from = Number((await DB.prepare("SELECT v FROM settings WHERE k = 'ledger_from'").first())?.v || 0);
  if (!from) return 0;
  const sel = ids?.length ? DB.prepare(`SELECT id, store, at, received, ch, lines, refund_how FROM orders WHERE id IN (SELECT value FROM json_each(?1)) AND stocked IS NULL AND received >= ?2`).bind(JSON.stringify(ids), from) : DB.prepare('SELECT id, store, at, received, ch, lines, refund_how FROM orders WHERE stocked IS NULL AND received >= ?1 ORDER BY received LIMIT ?2').bind(from, max);
  const { results } = await sel.all(); if (!results.length) return 0;
  const B = await loadBook(DB), now = Date.now(), w = [];
  for (const o of results) {
    if (o.refund_how === 'void') { w.push(DB.prepare('UPDATE orders SET stocked = ? WHERE id = ?').bind(now, o.id)); continue; } // hủy trước khi kịp ghi: không có gì để trừ
    const at = o.at || o.received, ot = otypeOf(o.ch, B.chans);
    JSON.parse(o.lines).forEach((l, i) => {
      const bought = l.item === 'fee-line' ? 0 : B.items.get(l.item)?.cost; // phụ thu: không có giá vốn // món mua sẵn: giá vốn nhập tay, không trừ kho, không công thức
      if (bought != null) { w.push(DB.prepare('INSERT OR IGNORE INTO sale_costs (oid, line, ing_cost, pack_cost, st, miss) VALUES (?, ?, ?, ?, ?, ?)').bind(o.id, i, bought * (l.qty || 0), 0, 'ok', '')); return; }
      const u = lineUse(B, l, ot, at), c = costOf(B, u.use, at), miss = [...u.miss, ...c.miss];
      for (const r of c.rows) if (r.qty) w.push(ins(DB, { k: `sale:${o.id}:${i}:${r.ing}`, at, store: o.store, ing: r.ing, qty: -r.qty, cost: r.cost, kind: 'SALE', src: 'order', src_id: o.id, line: i, rset: r.rset }));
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
  const w = [];
  for (const r of results) {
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
      const last = priceOK ? new Map((await DB.prepare('SELECT ing, in_price, in_unit, from_at FROM ing_prices WHERE id IN (SELECT MAX(id) FROM ing_prices WHERE from_at <= ?1 GROUP BY ing)').bind(now).all()).results.map((r) => [r.ing, r])) : new Map();
      const prevOf = (ing) => { const l = (B.prices.get(ing) || []).filter((r) => r.from_at <= now); return l.length > 1 ? l[l.length - 2].price : null; }; // giá lần nhập trước, để so tăng giảm
      const ings = [...B.ings.values()].map((i) => ({ ...i, price: priceOK ? B.priceAt(i.id, now) : undefined, has_price: B.priceAt(i.id, now) != null, last: last.get(i.id), prev: priceOK ? prevOf(i.id) : undefined }));
      const low = (await DB.prepare('SELECT id, low, sup, grp FROM ings').all()).results, lo = new Map(low.map((r) => [r.id, r])), groups = (await DB.prepare('SELECT id, name FROM ing_groups WHERE gone = 0 ORDER BY pos, name').all()).results;
      return json({ ings: ings.map((i) => ({ ...i, low: lo.get(i.id)?.low || 0, sup: lo.get(i.id)?.sup || '', grp: lo.get(i.id)?.grp || '' })).sort((a, z) => a.name.localeCompare(z.name, 'vi')), units: units.results, sups: sups.results, groups,
        sets: B.sets.filter((s) => s.st === 'draft' || s.to_at == null || s.to_at > now - 90 * 864e5).map((s) => ({ ...s })), fx: [...B.fx.values()], ledger_from: Number((await DB.prepare("SELECT v FROM settings WHERE k = 'ledger_from'").first())?.v || 0), now });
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
      const prev = (await DB.prepare('SELECT price FROM ing_prices WHERE ing = ? AND from_at <= ? ORDER BY from_at DESC, id DESC LIMIT 1').bind(iid, from).first())?.price;
      if (prev && !d.sure && Math.abs(per - prev) / prev > 0.3) return json({ confirm: true, prev, per, pct: R(((per - prev) / prev) * 100) });
      await DB.batch([DB.prepare('INSERT INTO ing_prices (ing, price, from_at, in_price, in_unit, by, at, note) VALUES (?, ?, ?, ?, ?, ?, ?, ?)').bind(iid, per, from, d.price, d.unit || i.unit, u.name, now, opt(d.note, 120)),
        ...(from <= now ? [DB.prepare('UPDATE ings SET cost = ?, priced = 1 WHERE id = ?').bind(per, iid)] : [])]);
      return json({ ok: true, per });
    }
    case 'GET /kho/prices': { need(u, 'price', 'cost'); return json({ rows: (await DB.prepare('SELECT * FROM ing_prices WHERE ing = ? ORDER BY from_at DESC, id DESC LIMIT 100').bind(id(b)).all()).results }); }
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
      return json({ rows: bal.results.map((r) => ({ ...r, qty: R(r.qty * 1e4) / 1e4, counted: lc.get(r.store + '|' + r.ing) || null })), pending: wait.results[0].n });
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
      const rows = (await DB.prepare(`SELECT ing, kind, SUM(qty) qty, SUM(qty * cost) amt, SUM(cost IS NULL) nocost FROM ledger WHERE at >= ?1 AND at < ?2 AND store IN (SELECT value FROM json_each(?3)) GROUP BY ing, kind`).bind(a, z, ids).all()).results;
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
        // Khác công ty: bên gửi bán theo giá vốn + % (Thiết lập › Chung), bên nhận nhập kho theo giá bán và có hoá đơn mua, nhà cung cấp là công ty gửi
        const sale = !!(from.company && to.company && from.company !== to.company), markup = sale ? Math.max(0, Number(to.markup ?? (await DB.prepare("SELECT v FROM settings WHERE k = 'xfer_markup'").first())?.v) || 0) : 0, lines = [];
        let costSum = 0, total = 0;
        for (const r of m.values()) { const cost = B.priceAt(r.ing, now) || 0, price = R(cost * (1 + markup / 100) * 1e4) / 1e4; costSum += cost * r.qty; total += price * r.qty; lines.push({ ing: r.ing, qty: r.qty, cost, price }); w.push(ins(DB, { k: `out:${mid}:${r.ing}`, at: now, store: s, ing: r.ing, qty: -r.qty, cost, kind: 'TRANSFER_OUT', src: 'move', src_id: mid, by: u.name, note }), ins(DB, { k: `in:${mid}:${r.ing}`, at: now, store: to.id, ing: r.ing, qty: r.qty, cost: sale ? price : cost, kind: 'TRANSFER_IN', src: 'move', src_id: mid, by: u.name, note })); }
        let inv = '';
        if (sale) {
          const sid = 'co-' + from.company, sname = from.legal || from.cname || from.company;
          w.push(DB.prepare('INSERT INTO sups (id, name, short) VALUES (?1, ?2, ?3) ON CONFLICT(id) DO UPDATE SET gone = 0').bind(sid, sname, from.cname || sname));
          inv = 'x-' + mid; w.push(DB.prepare("INSERT INTO invoices (id, sup, store, no, day, due, net, vat, total, paid, note, by, at) VALUES (?1, ?2, ?3, '', ?4, '', ?5, 0, ?5, 0, ?6, ?7, ?8)").bind(inv, sid, to.id, h.dayOf(now), R(total), `Xuất kho từ ${from.name}${note ? ' · ' + note : ''}`, u.name, now));
        }
        w.push(DB.prepare('INSERT INTO xfers (id, day, src, dst, kind, lines, cost, total, markup, inv, note, by, at) VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?9, ?10, ?11, ?12, ?13)').bind(mid, h.dayOf(now), s, to.id, sale ? 'sale' : 'move', JSON.stringify(lines), R(costSum), R(total), markup, inv, note, u.name, now));
        if (d.pr) w.push(DB.prepare("UPDATE prs SET st = 'approved', po = ?2, ok_by = ?3, ok_at = ?4 WHERE id = ?1 AND kind = 'supply' AND po = ''").bind(id(d.pr), mid, u.name, now)); // yêu cầu cấp hàng: xuất xong là xong
        await DB.batch(w); return json({ ok: true, id: mid, kind: sale ? 'sale' : 'move', total: R(total) });
      }
      else for (const r of m.values()) w.push(ins(DB, { k: `${kind.toLowerCase()}:${mid}:${r.ing}`, at: now, store: s, ing: r.ing, qty: -r.qty, cost: B.priceAt(r.ing, now), kind, src: 'waste', src_id: mid, rset: r.rset, by: u.name, note }));
      await DB.batch(w); return done();
    }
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
      for (const [k, qty] of m) { const cost = B.priceAt(k, now); if (cost == null) miss.push(B.ings.get(k)?.name || k); total += qty * (cost || 0); lines.push({ ing: k, qty, cost: cost || 0 }); w.push(ins(DB, { k: `mk:${mid}:${k}`, at: now, store: s, ing: k, qty: -qty, cost, kind: 'PRODUCE_OUT', src: 'make', src_id: mid, rset: set?.id || '', by: u.name, note })); }
      if (miss.length && !d.sure) return json({ confirm: true, miss });
      const per = total / out, pk = i.pack || 1, pn = i.kind === 'own' ? i.pack_name || i.unit : 'mẻ';
      w.push(ins(DB, { k: `mk:${mid}:out`, at: now, store: s, ing, qty: out, cost: per, kind: 'PRODUCE_IN', src: 'make', src_id: mid, rset: set?.id || '', by: u.name, note }));
      w.push(DB.prepare('INSERT INTO ing_prices (ing, price, from_at, in_price, in_unit, by, at, note) VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?3, ?7)').bind(ing, per, now, per * pk, pn, u.name, 'Phiếu sản xuất ' + mid.slice(0, 8)), DB.prepare('UPDATE ings SET cost = ?2, priced = 1 WHERE id = ?1').bind(ing, per));
      w.push(DB.prepare('INSERT INTO prods (id, day, store, ing, batches, qty, cost, lines, note, by, at, std) VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?9, ?10, ?11, ?12)').bind(mid, h.dayOf(now), s, ing, n, out, R(total), JSON.stringify(lines), note, u.name, now, std));
      await DB.batch(w); return json({ ok: true, id: mid, qty: out, cost: R(total) });
    }
    case 'GET /kho/prods': { need(u, 'stock'); const [f, t] = range(); const { results } = await DB.prepare('SELECT * FROM prods WHERE day BETWEEN ?1 AND ?2 AND store IN (SELECT value FROM json_each(?3)) ORDER BY day DESC, at DESC').bind(f, t, JSON.stringify(await sids())).all(); return json({ rows: results.map((r) => ({ ...r, lines: JSON.parse(r.lines) })) }); }
    case 'DELETE /kho/prods': {
      need(u, 'stock'); const x = await DB.prepare('SELECT * FROM prods WHERE id = ?').bind(id(b)).first(); if (!x) return done();
      const { results } = await DB.prepare("SELECT * FROM ledger WHERE src_id = ? AND kind IN ('PRODUCE_OUT', 'PRODUCE_IN') AND rev = ''").bind(x.id).all();
      await DB.batch([...results.map((r) => ins(DB, { ...r, k: 'rev:' + r.k + ':' + now, qty: -r.qty, rev: r.k, by: u.name, at: now, note: 'Xoá phiếu sản xuất' })), DB.prepare('DELETE FROM prods WHERE id = ?').bind(x.id)]);
      return done();
    }
    case 'GET /kho/xfers': {
      need(u, 'stock', 'purchase'); const [f, t] = range(), ids = JSON.stringify(await sids());
      const { results } = await DB.prepare('SELECT x.*, i.paid FROM xfers x LEFT JOIN invoices i ON i.id = x.inv WHERE x.day BETWEEN ?1 AND ?2 AND (x.src IN (SELECT value FROM json_each(?3)) OR x.dst IN (SELECT value FROM json_each(?3))) ORDER BY x.day DESC, x.at DESC').bind(f, t, ids).all();
      return json({ rows: results.map((r) => ({ ...r, lines: JSON.parse(r.lines) })) });
    }
    case 'DELETE /kho/xfers': {
      need(u, 'purchase'); const x = await DB.prepare('SELECT x.*, i.paid FROM xfers x LEFT JOIN invoices i ON i.id = x.inv WHERE x.id = ?').bind(id(b)).first(); if (!x) return done();
      if (x.paid) throw bad('Hoá đơn của phiếu này đã có thanh toán, xoá thanh toán trước');
      const { results } = await DB.prepare("SELECT * FROM ledger WHERE src_id = ? AND kind IN ('TRANSFER_OUT', 'TRANSFER_IN') AND rev = ''").bind(x.id).all();
      await DB.batch([...results.map((r) => ins(DB, { ...r, k: 'rev:' + r.k + ':' + now, qty: -r.qty, rev: r.k, by: u.name, at: now, note: 'Xoá phiếu chuyển kho' })), DB.prepare('DELETE FROM invoices WHERE id = ?').bind(x.inv || '-'), DB.prepare("UPDATE prs SET st = 'open', po = '', ok_by = NULL, ok_at = NULL WHERE po = ?").bind(x.id), DB.prepare('DELETE FROM xfers WHERE id = ?').bind(x.id)]);
      return done();
    }
    // ---- Kiểm kê: lưu theo từng dòng để hai người đếm hai khu không đè số của nhau. Ô trống = chưa đếm, khác số 0 ----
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
      for (const l of list(d.lines || [], 300, (r) => r)) { const ing = id(l.ing); if (l.qty === null || l.qty === '') { lines.push({ ing, raw: '', qty: null }); continue; } lines.push({ ing, raw: opt(l.raw, 60), qty: num(l.qty, 'Số đếm') }); }
      await DB.batch([...(old ? [] : [DB.prepare('INSERT INTO counts (id, store, at, scope, by, made, note) VALUES (?, ?, ?, ?, ?, ?, ?)').bind(cid, s, R(at / 6e4) * 6e4, d.scope === 'full' ? 'full' : 'daily', u.name, now, opt(d.note, 200))]),
        ...lines.map((l) => DB.prepare('INSERT INTO count_lines (cid, ing, raw, qty) VALUES (?1, ?2, ?3, ?4) ON CONFLICT(cid, ing) DO UPDATE SET raw = ?3, qty = ?4 WHERE ok = 0').bind(cid, l.ing, l.raw, l.qty))]);
      return done();
    }
    // Duyệt: chỉ lúc này mới ghi COUNT_ADJUST = đếm − sổ tại giờ đếm. Không duyệt thì tồn không đổi
    case 'POST /kho/countok': {
      need(u, 'adjust'); const d = await body(), c = await DB.prepare("SELECT * FROM counts WHERE id = ? AND st = 'open'").bind(id(b)).first();
      if (!c) throw new Stop(409, 'Phiếu đếm không còn chờ duyệt'); if (mine && !mine.includes(c.store)) throw new Stop(403, 'Bạn không quản lý cửa hàng này');
      const pick = d.ings ? new Set(list(d.ings, 300, id)) : null, ls = (await DB.prepare('SELECT * FROM count_lines WHERE cid = ? AND ok = 0 AND qty IS NOT NULL').bind(c.id).all()).results.filter((l) => !pick || pick.has(l.ing));
      const bk = await bookAt(DB, c.store, ls.map((l) => l.ing), c.at), B = await loadBook(DB), w = [];
      for (const l of ls) { const book = bk.get(l.ing) ?? 0, diff = l.qty - book; w.push(DB.prepare('UPDATE count_lines SET ok = 1, ok_by = ?, book = ? WHERE cid = ? AND ing = ?').bind(u.name, book, c.id, l.ing)); if (Math.abs(diff) > 1e-9) w.push(ins(DB, { k: `count:${c.id}:${l.ing}`, at: c.at, store: c.store, ing: l.ing, qty: diff, cost: B.priceAt(l.ing, c.at), kind: 'COUNT_ADJUST', src: 'count', src_id: c.id, by: u.name })); }
      if (d.close) w.push(DB.prepare("UPDATE counts SET st = 'done' WHERE id = ?").bind(c.id));
      if (w.length) await DB.batch(w); return json({ ok: true, n: ls.length });
    }
    case 'DELETE /kho/count': { need(u, 'count'); await DB.batch([DB.prepare("DELETE FROM count_lines WHERE cid = ?1 AND EXISTS (SELECT 1 FROM counts WHERE id = ?1 AND st = 'open') AND NOT EXISTS (SELECT 1 FROM count_lines WHERE cid = ?1 AND ok = 1)").bind(id(b)), DB.prepare("DELETE FROM counts WHERE id = ? AND st = 'open' AND NOT EXISTS (SELECT 1 FROM count_lines WHERE cid = counts.id)").bind(id(b))]); return done(); }
  }
  return null;
}

// Mua hàng đã nhận: cộng kho theo giá trên phiếu. Không tự đổi giá admin, chỉ báo lệch
export async function buyIn(DB, buy, lines, by, now) {
  const w = lines.map((l, i) => ins(DB, { k: `buy:${buy.id}:${i}`, at: now, store: buy.store, ing: l.ing, qty: l.qty, cost: l.qty ? l.price / l.qty : null, kind: 'PURCHASE', src: 'buy', src_id: buy.id, by }));
  const B0 = await loadBook(DB), warn = lines.map((l) => ({ ing: l.ing, admin: B0.priceAt(l.ing, now), paid: l.qty ? l.price / l.qty : 0 })).filter((x) => x.admin && x.paid && Math.abs(x.paid - x.admin) / x.admin > 0.05).map((x) => ({ ...x, pct: R(((x.paid - x.admin) / x.admin) * 100) }));
  // Giá nhập là giá vốn mới của mã từ lúc nhận: mỗi phiếu nhập tự ghi một dòng bảng giá (theo đơn vị kho); giá 0 thì bỏ qua
  for (const l of lines) if (l.qty > 0 && l.price > 0) { const i = B0.ings.get(l.ing), per = l.price / l.qty, pk = i?.pack || 1; w.push(DB.prepare('INSERT INTO ing_prices (ing, price, from_at, in_price, in_unit, by, at, note) VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?3, ?7)').bind(l.ing, per, now, per * pk, i?.pack_name || i?.unit || '', by, 'Phiếu nhập ' + buy.id.slice(0, 8))); }
  if (w.length) await DB.batch(w);
  return warn;
}
// Xóa phiếu mua đã nhận: không xóa dòng sổ, ghi dòng đảo
export async function buyOut(DB, bid, by) {
  const { results } = await DB.prepare("SELECT * FROM ledger WHERE src_id = ? AND kind = 'PURCHASE' AND rev = ''").bind(bid).all();
  if (results.length) await DB.batch(results.map((r) => ins(DB, { ...r, k: 'rev:' + r.k + ':' + Date.now(), qty: -r.qty, rev: r.k, by, at: Date.now(), note: 'Xóa phiếu mua' })));
}
export { OUT };
