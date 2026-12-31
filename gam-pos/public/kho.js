// Admin: kho tự động. Nguyên liệu và giá, công thức theo size × nóng/đá × loại đơn, tác dụng option, tồn kho, sổ kho, kiểm kê, xuất kho theo mã
Object.assign(EN, {
  'Nguyên liệu & giá': 'Ingredients & prices', 'Sổ kho': 'Stock log', 'Kiểm kê': 'Stock count', 'Xuất kho': 'Stock out', 'Nhập xuất': 'Stock movements', 'ĐV': 'Unit', 'Đầu kỳ': 'Opening', 'Nhập': 'In', 'Hủy, test, nội bộ': 'Waste, test, internal', 'Chuyển, sản xuất': 'Transfers, production', 'Trả NCC': 'Returns', 'Điều chỉnh': 'Adjustments', 'Cuối kỳ': 'Closing', 'Tiền xuất': 'Out value', 'Mọi vận động kho trong khoảng đã chọn, theo mã. Bấm một dòng để truy vết. Điều chỉnh là chênh lệch ghi khi kiểm kê.': 'Every stock movement in the selected period, by item. Click a row to trace it. Adjustments are differences recorded at stock counts.', 'Không có vận động kho trong khoảng này': 'No stock movements in this period', 'Option & kho': 'Options & stock', 'Mã': 'Code', 'Đơn vị kho': 'Stock unit', 'Quy đổi': 'Conversions', 'Giá / đơn vị kho': 'Price / stock unit', 'Thiếu giá': 'No price', 'Ngưng dùng': 'Inactive',
  'Nguyên liệu mua vào': 'Bought ingredient', 'GAM tự làm (P)': 'Made in-house (P)', 'Hàng bán sẵn': 'Ready-made goods', 'Đồ pha sẵn': 'Prep mix', 'Sửa giá': 'Change price', 'Lịch sử giá': 'Price history', 'Hiệu lực từ': 'Effective from', 'Sửa giá hàng loạt': 'Bulk prices', 'Chưa nhập': 'Not entered', 'Không dùng gì': 'Uses nothing',
  'Tại chỗ': 'Dine-in', 'Mang đi': 'Takeaway', 'Giao hàng': 'Delivery', 'Đá': 'Iced', 'Nóng': 'Hot', 'Mọi size': 'All sizes', 'Nháp': 'Draft', 'Áp dụng': 'Apply', 'Lưu nháp': 'Save draft', 'Sao chép từ…': 'Copy from…', 'Đủ': 'Complete', 'Thiếu nguyên liệu': 'Missing ingredients', 'Thiếu bao bì': 'Missing packaging', 'Thiếu size L': 'Missing size L', 'Thiếu nóng': 'Missing hot', 'Có mã thiếu giá': 'Has unpriced codes',
});
const RR = Math.round;
const KIND_NAME = { food: 'Nguyên liệu mua vào', own: 'GAM tự làm (P)', resale: 'Hàng bán sẵn', pack: 'Bao bì', prep: 'Đồ pha sẵn' }, KIND_CODE = { food: 'N', own: 'P', resale: 'H', pack: 'D', prep: 'B' };
const TEMP_NAME = { '': 'Mọi loại', iced: 'Đá', hot: 'Nóng' }, OT_NAME = { '': 'Mọi loại đơn', dine_in: 'Tại chỗ', takeaway: 'Mang đi', delivery: 'Giao hàng' };
const LEDGER_NAME = { SALE: 'Bán', PURCHASE: 'Nhập mua', TRANSFER_IN: 'Nhận chuyển', TRANSFER_OUT: 'Chuyển đi', PRODUCE_IN: 'Sản xuất ra', PRODUCE_OUT: 'Xuất sản xuất', RETURN: 'Trả NCC', WASTE: 'Hủy', TEST: 'Test', INTERNAL: 'Nội bộ', COUNT_ADJUST: 'Điều chỉnh kiểm kê', OPENING: 'Tồn đầu' };
let K = null, KF = ''; // K: dữ liệu kho tải từ /kho. KF: bộ lọc trang công thức
const kload = async () => (K = await api('GET', '/kho'));
const kIng = (i) => K.ings.find((x) => x.id === i), seeCost = () => can(user, 'cost', 'price');
const kUnits = (i) => { const x = kIng(i); return x ? [[x.unit, x.unit], ...K.units.filter((u) => u.ing === i).map((u) => [u.unit, `${u.unit} (${numOf(u.factor, 4)} ${x.unit})`])] : []; };
const kFactor = (i, unit) => (unit === kIng(i)?.unit ? 1 : K.units.find((u) => u.ing === i && u.unit === unit)?.factor || 1);
// Dòng công thức hiện ra để sửa: qty (đơn vị kho) là số thật dùng để trừ kho và tính giá. Đơn vị lúc gõ có thể đã đổi tên hoặc đổi quy đổi (Hộp / hộp, lon / kg):
// khớp thì giữ đơn vị đó, không khớp thì hiện theo đơn vị kho, không bao giờ hiểu nhầm 0,005 kg thành 0,005 g
const lineIn = (l) => {
  if (l.qty == null || !kIng(l.ing)) return l; const low = String(l.in_unit || '').toLowerCase(), u = kUnits(l.ing).map(([k]) => k).find((k) => k === l.in_unit) || kUnits(l.ing).map(([k]) => k).find((k) => k.toLowerCase() === low);
  return u && Math.abs(l.in_qty * kFactor(l.ing, u) - l.qty) <= 0.01 * l.qty ? { ...l, in_unit: u } : { ...l, in_qty: l.qty, in_unit: kIng(l.ing).unit };
};
const qtyText = (q, i) => `${numOf(q, 4)} ${esc(kIng(i)?.unit || '')}`;
// Giá một đơn vị kho đang hiệu lực; null = thiếu giá
const priceAtS = (i, s) => K.avgs?.find((a) => a.i === i && a.s === s)?.p ?? kIng(i)?.price ?? null; // giá bình quân của một nơi; nơi chưa nhập lần nào thì theo giá chung
const priceNow = (i, s) => { const x = kIng(i); if (s && !(x?.kind === 'prep' && !x.stocked)) return priceAtS(i, s); return x?.kind === 'prep' && !x.stocked ? prepCost(i) : x?.price ?? null; };

// ---- Chọn công thức giống máy chủ: khớp cụ thể nhất, lùi về '' (mọi loại). Không lùi ngang ----
const liveSet = (s, at = K.now) => s.st === 'active' && s.from_at != null && s.from_at <= at && (s.to_at == null || s.to_at > at);
function kPick(owner, part, size, temp, otype) {
  const l = K.sets.filter((s) => s.owner === owner && s.part === part && liveSet(s)), ss = [...new Set([size, ''])], ts = [...new Set([temp, ''])];
  const os = part === 'pack' ? [...new Set(otype === 'delivery' ? ['delivery', 'takeaway', ''] : [otype, ''])] : [''];
  for (const o of os) for (const s of ss) for (const t of ts) { const x = l.find((y) => y.otype === o && y.size === s && y.temp === t); if (x) return x; }
  return null;
}
const draftOf = (owner, part, size, temp, otype) => K.sets.find((s) => s.st === 'draft' && s.owner === owner && s.part === part && s.size === size && s.temp === temp && s.otype === otype);
// Món có cho chọn nóng không (có option tác dụng "nóng")
const hotOpts = () => new Set(K.fx.filter((f) => f.fx === 'temp' && f.val === 'hot').map((f) => f.opt));
const optGroup = (o) => D.tops.find((g) => g.list.some((x) => x.id === o));
const itemHot = (p) => { const h = hotOpts(); return p.tops.some((t) => h.has(t) || [...h].some((x) => optGroup(x)?.id === t)); };
const sizesOf = (p) => (p.sizes.length ? p.sizes.map((s) => [s.id, s.name]) : [['', L('Mọi size')]]);
const tempsOf = (p) => (itemHot(p) ? [['iced', L('Đá')], ['hot', L('Nóng')]] : [['', '']]);
// Giá vốn một bộ dòng (bung đồ pha sẵn). null nếu có mã thiếu giá
function linesCost(lines, d = 0) {
  let n = 0;
  for (const l of lines) { const x = kIng(l.ing); if (!x) continue; const p = x.kind === 'prep' && !x.stocked ? prepCost(l.ing, d + 1) : x.price; if (p == null) return null; n += l.qty * p; }
  return n;
}
function prepCost(i, d = 0) { const x = kIng(i); if (d > 6) return null; const s = kPick(i, 'ing', '', '', ''); if (!s || !s.lines.length) return null; const c = linesCost(s.lines, d); return c == null ? null : c / (x.pack || 1); }
const missPrice = (lines, d = 0) => lines.some((l) => { const x = kIng(l.ing); return x && (x.kind === 'prep' && !x.stocked ? d < 6 && (() => { const s = kPick(l.ing, 'ing', '', '', ''); return !s || missPrice(s.lines, d + 1); })() : x.price == null); });

// Tình trạng công thức của một món: những ô thiếu
function coverage(p) {
  if (p.cost != null) return { ing: [], pack: [], L: false, hot: false, price: false, ok: true, bought: true }; // món mua sẵn: giá vốn nhập tay, không cần công thức
  if (p.combo?.length) { const l = p.combo.map((c) => byId(D.items, c.item)).filter(Boolean).map(coverage), out = { ing: l.flatMap((x) => x.ing), pack: l.flatMap((x) => x.pack), L: l.some((x) => x.L), hot: l.some((x) => x.hot), price: l.some((x) => x.price), combo: true }; out.ok = !out.ing.length && !out.pack.length; return out; }
  const out = { ing: [], pack: [], L: false, hot: false, price: false, ok: true }, sz = sizesOf(p), tp = tempsOf(p);
  for (const [s, sn] of sz) for (const [t] of tp) {
    const a = kPick(p.id, 'ing', s, t, ''); if (!a) { out.ing.push([s, t]); if (sn === 'L') out.L = true; if (t === 'hot') out.hot = true; } else if (missPrice(a.lines)) out.price = true;
    for (const o of ['dine_in', 'takeaway']) { const b = kPick(p.id, 'pack', s, t, o); if (!b) { out.pack.push([s, t, o]); if (sn === 'L') out.L = true; if (t === 'hot') out.hot = true; } else if (missPrice(b.lines)) out.price = true; }
  }
  out.ok = !out.ing.length && !out.pack.length; return out;
}
// Giá vốn tham khảo: size đầu, đá, mang đi
function refCost(p) {
  if (p.cost != null) return p.cost;
  if (p.combo?.length) { let n = 0; for (const c of p.combo) { const q = byId(D.items, c.item); if (!q) return null; const sz = c.size || sizesOf(q)[0][0], [t] = tempsOf(q)[0], a = kPick(q.id, 'ing', sz, t, ''), b = kPick(q.id, 'pack', sz, t, 'takeaway'), x = a && linesCost(a.lines), y = b && linesCost(b.lines); if (x == null || y == null) return null; n += (x + y) * c.qty; } return n; }
  const [s] = sizesOf(p)[0], [t] = tempsOf(p)[0], a = kPick(p.id, 'ing', s, t, ''), b = kPick(p.id, 'pack', s, t, 'takeaway');
  if (!a || !b) return null; const x = linesCost(a.lines), y = linesCost(b.lines); return x == null || y == null ? null : x + y;
}

// ---- Trang Công thức ----
function vRcp() {
  acts();
  show(['/kho'], (k) => {
    K = k; const F = [['', 'Tất cả'], ['ok', 'Đủ'], ['ing', 'Thiếu nguyên liệu'], ['pack', 'Thiếu bao bì'], ['L', 'Thiếu size L'], ['hot', 'Thiếu nóng'], ['price', 'Có mã thiếu giá'], ['prep', 'Đồ pha sẵn']];
    const items = D.items.filter((p) => !p.gone), cv = new Map(items.map((p) => [p.id, coverage(p)])), hit = (p) => { const c = cv.get(p.id); return !KF || (KF === 'ok' ? c.ok : KF === 'ing' ? c.ing.length : KF === 'pack' ? c.pack.length : c[KF]); };
    const cnt = (f) => (f === 'prep' ? K.ings.filter((i) => i.kind === 'prep' && !i.gone).length : items.filter((p) => { const c = cv.get(p.id); return !f || (f === 'ok' ? c.ok : f === 'ing' ? c.ing.length : f === 'pack' ? c.pack.length : c[f]); }).length);
    const bar = `<div class="bar flt"><nav class="pick">${F.map(([k2, t]) => `<button class="btn sm" data-kf="${k2}" aria-pressed="${k2 === KF}">${L(t)} (${cnt(k2)})</button>`).join('')}</nav></div>`;
    const st = (c) => (c.bought ? pill(L('Mua sẵn'), 'ok') : c.ok ? pill(L('Đủ'), 'ok') : [c.ing.length ? pill(L('Thiếu nguyên liệu ({0})', c.ing.length), 'warn') : '', c.pack.length ? pill(L('Thiếu bao bì ({0})', c.pack.length), 'warn') : ''].join(' ')) + (c.price ? ' ' + pill(L('Thiếu giá'), 'warn') : '');
    let body;
    if (KF === 'prep') body = grid([[L('Đồ pha sẵn'), 'k'], [L('Một mẻ'), 'n'], [L('Trạng thái'), ''], ...(seeCost() ? [[L('Giá vốn / đơn vị'), 'n']] : [])], K.ings.filter((i) => i.kind === 'prep' && !i.gone).map((i) => { const s = kPick(i.id, 'ing', '', '', ''), c = prepCost(i.id); return { attr: `data-kp="${esc(i.id)}"`, c: [esc(i.name), `${numOf(i.pack)} ${esc(i.unit)}`, s ? (draftOf(i.id, 'ing', '', '', '') ? pill(L('Nháp'), 'warn') + ' ' : '') + pill(L('{0} dòng', s.lines.length), 'ok') : pill(L('Chưa nhập'), 'warn'), ...(seeCost() ? [c == null ? pill(L('Thiếu giá'), 'warn') : money(RR(c * 100) / 100)] : [])] }; }), L('Chưa có đồ pha sẵn. Thêm ở Kho › Nguyên liệu & giá, loại "Đồ pha sẵn".'));
    else body = grid([[L('Món'), 'k'], [L('Giá'), 'n'], [L('Trạng thái'), 'w'], ...(seeCost() ? [[L('Giá vốn'), 'n'], [L('Tỷ lệ vốn'), 'n']] : [])], D.cats.flatMap((g) => { const l = items.filter((p) => p.cat === g.id && hit(p)); return l.length ? [{ head: esc(g.name) }, ...l.map((p) => { const c = refCost(p); return { attr: `data-ki="${esc(p.id)}"`, c: [esc(p.name), money(p.price), st(cv.get(p.id)), ...(seeCost() ? [c == null ? none : money(RR(c)), c == null ? '' : pctOf(c, p.sizes[0]?.price || p.price)] : [])] }; })] : []; }), L('Không có món nào'));
    $('#sv').innerHTML = `${bar}<p class="mut">${L('Giá vốn tham khảo: size đầu, đá, mang đi. Bấm một món để nhập công thức theo size, nóng/đá và tại chỗ/mang đi.')}</p>${body}`;
    each('kf', (f) => { KF = f; vRcp(); }); each('ki', (i) => { const p = byId(D.items, i); if (p.cost != null) return toast(L('Món mua sẵn, giá vốn nhập ở Sản phẩm › F&B › sửa món.')); if (p.combo?.length) return toast(L('Combo trừ kho theo từng món con. Sửa công thức ở món con, sửa thành phần combo ở Menu › Món.')); recipeItem(p); }); each('kp', (i) => recipeCell({ owner: i, part: 'ing', size: '', temp: '', otype: '', title: kIng(i).name, prep: kIng(i) }, vRcp));
  });
}

// ---- R&D: món bếp đang thử. Là một món (items.rd = try/ok/no) chưa bán ở Cashier, web; dùng chung công thức và giá nguyên liệu để ra giá vốn, biên lãi dự kiến. Duyệt xong bấm Đưa lên menu → món thật ----
const RD_ST = { try: ['Đang thử', 'warn'], ok: ['Đã duyệt', 'ok'], no: ['Bỏ', 'bad'] };
Object.assign(EN, { 'R&D': 'R&D', 'Thêm món thử': 'Add trial item', 'Món thử': 'Trial item', 'Đang thử': 'Testing', 'Đã duyệt': 'Approved', 'Bỏ': 'Dropped', 'Giá dự kiến': 'Target price', 'Giá bán dự kiến (đ)': 'Target price (đ)', 'Ghi chú thử món': 'Trial notes', 'Đưa lên menu': 'Add to menu', 'Đã đưa lên menu': 'Added to the menu', 'Xoá món thử này?': 'Delete this trial item?', 'Chưa có': 'None yet', 'Chưa có món nào đang thử. Bấm Thêm món thử.': 'No trial items yet. Click Add trial item.', 'Món đang thử không hiện ở Cashier và User App. Nhập công thức như món thật để thấy giá vốn, biên lãi dự kiến; duyệt xong bấm Đưa lên menu là thành món bán.': 'Trial items are hidden from Cashier and the User App. Enter the recipe like a real item to see cost and expected margin; once approved, click Add to menu to make it a real item.', 'Chưa có công thức nên chưa tính được giá vốn.': 'No recipe yet, so no cost can be worked out.', 'Giá vốn {0} · tỷ lệ vốn {1} · lãi gộp {2} mỗi món': 'Cost {0} · cost ratio {1} · gross margin {2} per item', 'Đưa "{0}" lên menu bán? Món sẽ hiện ở F&B, bán mọi cửa hàng; sửa nơi bán sau ở đó.': 'Add "{0}" to the menu? It will appear under F&B, sold at every store; change where it sells there.', 'Chưa có nhóm món. Tạo ở Sản phẩm › F&B trước.': 'No categories yet. Create one under Products › F&B first.' });
function vRd() {
  acts(['nrd', L('Thêm món thử')]);
  show(['/kho'], (k) => {
    K = k; const items = D.items.filter((p) => p.rd && !p.gone), cv = new Map(items.map((p) => [p.id, coverage(p)]));
    const rcp = (c) => (c.ok ? pill(L('Đủ'), 'ok') : [c.ing.length ? pill(L('Thiếu nguyên liệu ({0})', c.ing.length), 'warn') : '', c.pack.length ? pill(L('Thiếu bao bì ({0})', c.pack.length), 'warn') : ''].join(' ') || pill(L('Chưa có'), 'warn'));
    const body = grid([[L('Món'), 'k'], [L('Nhóm'), ''], [L('Giá dự kiến'), 'n'], [L('Công thức'), ''], ...(seeCost() ? [[L('Giá vốn'), 'n'], [L('Tỷ lệ vốn'), 'n'], [L('Lãi gộp'), 'n']] : []), [L('Trạng thái'), ''], [L('Ghi chú'), 'w']], items.map((p) => { const c = refCost(p), pr = p.sizes[0]?.price || p.price, st = RD_ST[p.rd] || RD_ST.try; return { attr: `data-rd="${esc(p.id)}"`, off: p.rd === 'no', c: [esc(p.name), esc(byId(D.cats, p.cat)?.name || ''), money(pr), rcp(cv.get(p.id)), ...(seeCost() ? [c == null ? none : money(RR(c)), c == null ? '' : pctOf(c, pr), c == null || !pr ? '' : money(RR(pr - c))] : []), pill(L(st[0]), st[1]), esc(p.rd_note || '')] }; }), L('Chưa có món nào đang thử. Bấm Thêm món thử.'));
    $('#sv').innerHTML = `<p class="mut">${L('Món đang thử không hiện ở Cashier và User App. Nhập công thức như món thật để thấy giá vốn, biên lãi dự kiến; duyệt xong bấm Đưa lên menu là thành món bán.')}</p>${body}`;
    $('#nrd').onclick = () => rdPop();
    each('rd', (i) => rdPop(byId(D.items, i)));
  });
}
function rdPop(p) {
  const cats = D.cats.filter((c) => ptypeOf(c) === 'food');
  if (!cats.length) return toast(L('Chưa có nhóm món. Tạo ở Sản phẩm › F&B trước.'), true);
  const c = p ? refCost(p) : null, pr = p ? p.sizes[0]?.price || p.price : 0;
  const pop = popup({ title: p ? L('Món thử') : L('Thêm món thử'), body: fg(`${field(L('Tên món'), 'name', p?.name, 'maxlength="80"')}${select(L('Nhóm món'), 'cat', cats.map((x) => [x.id, x.name]), p?.cat || cats[0].id)}${field(L('Giá bán dự kiến (đ)'), 'price', p?.price ? vnd(p.price) : '', VND)}${p ? select(L('Trạng thái'), 'rd', Object.entries(RD_ST).map(([k, [t]]) => [k, L(t)]), p.rd) : ''}${field(L('Ghi chú thử món'), 'rd_note', p?.rd_note, 'maxlength="600"')}${p && seeCost() ? `<p class="mut">${c == null ? L('Chưa có công thức nên chưa tính được giá vốn.') : L('Giá vốn {0} · tỷ lệ vốn {1} · lãi gộp {2} mỗi món', money(RR(c)), pctOf(c, pr), money(RR(pr - c)))}</p>` : ''}`),
    buttons: [...(p ? [{ label: L('Công thức'), act: () => { pop.close(); recipeItem(p); } }, { label: L('Xoá'), cls: 'bad', act: async () => { if (!confirm(L('Xoá món thử này?'))) return; await api('DELETE', '/items/' + p.id); pop.close(); reload(); } }] : []),
      ...(p?.rd === 'ok' ? [{ label: L('Đưa lên menu'), cls: 'main', act: async () => { if (!confirm(L('Đưa "{0}" lên menu bán? Món sẽ hiện ở F&B, bán mọi cửa hàng; sửa nơi bán sau ở đó.', p.name))) return; await save(''); } }] : []),
      { label: L('Lưu'), cls: p?.rd === 'ok' ? '' : 'main', act: () => save() }] });
  async function save(rd) { const m = pop.main, body = { name: val(m, 'name'), cat: val(m, 'cat'), price: parseMoney(val(m, 'price')), sizes: p?.sizes || [], tops: p?.tops || [], sold: p?.sold || {}, sale: true, unit: '', combo: p?.combo || [], rd: rd !== undefined ? rd : p ? val(m, 'rd') : 'try', rd_note: val(m, 'rd_note') }; await api('PUT', '/items/' + (p?.id || uid()), body); pop.close(); toast(rd === '' ? L('Đã đưa lên menu') : L('Đã lưu')); reload(); }
}
// Một món: hai phần tách riêng. Nguyên liệu theo size × nóng/đá; bao bì theo (size, nóng/đá) × loại đơn
function recipeItem(p) {
  let part = 'ing';
  const pop = popup({ big: true, cls: 'wide', title: L('Công thức: {0}', p.name), body: '<div id="ri"></div>', buttons: [{ label: L('Đóng'), cls: 'main', act: () => pop.close() }] });
  const draw = () => {
    const sz = sizesOf(p), tp = tempsOf(p), cell = (s, t, o) => {
      const pt = part, set = kPick(p.id, pt, s, t, o), dr = draftOf(p.id, pt, s, t, o), shared = set && (set.size !== s || set.temp !== t || set.otype !== o), c = set && seeCost() ? linesCost(set.lines) : null;
      const txt = !set ? `<span class="warnt">${L('Chưa nhập')}</span>` : set.empty ? L('Không dùng gì') : `${L('{0} dòng', set.lines.length)}${seeCost() ? ' · ' + (c == null ? `<span class="warnt">${L('Thiếu giá')}</span>` : money(RR(c))) : ''}`;
      return `<button class="btn rcell" data-rc="${esc(JSON.stringify([s, t, o]))}">${txt}${shared ? `<small class="mut">${L('dùng ô chung')}</small>` : ''}${dr ? ` ${pill(L('Nháp'), 'warn')}` : ''}</button>`;
    };
    const head = `<div class="seg type stab"><button type="button" data-rp2="ing" class="${part === 'ing' ? 'on' : ''}">${L('Nguyên liệu')}</button><button type="button" data-rp2="pack" class="${part === 'pack' ? 'on' : ''}">${L('Bao bì')}</button></div>`;
    const rows = part === 'ing' ? sz.map(([s, sn]) => `<tr><th>${esc(sn)}</th>${tp.map(([t]) => `<td>${cell(s, t, '')}</td>`).join('')}</tr>`) : sz.flatMap(([s, sn]) => tp.map(([t, tn]) => `<tr><th>${esc(sn)}${tn ? ' ' + esc(tn) : ''}</th>${['dine_in', 'takeaway', 'delivery'].map((o) => `<td>${cell(s, t, o)}</td>`).join('')}</tr>`));
    const cols = part === 'ing' ? tp.map(([, tn]) => `<th>${esc(tn || L('Mọi loại'))}</th>`) : ['Tại chỗ', 'Mang đi', 'Giao hàng'].map((x) => `<th>${L(x)}</th>`);
    $('#ri', pop.main).innerHTML = `${head}<p class="mut">${part === 'ing' ? L('Mỗi ô là lượng nguyên liệu cho một ly. Thiếu ô nào thì món bán ra ở ô đó báo "chưa có công thức", không tự lấy của ô khác.') : L('Tại chỗ thường không dùng bao bì mang đi: bấm ô rồi chọn "Không dùng gì". Giao hàng để trống thì dùng của mang đi.')}</p><table class="rgrid"><thead><tr><th></th>${cols.join('')}</tr></thead><tbody>${rows.join('')}</tbody></table>${seeCost() ? `<div id="rsum2"></div>` : ''}`;
    $('#ri', pop.main).querySelectorAll('[data-rp2]').forEach((b) => (b.onclick = () => { part = b.dataset.rp2; draw(); }));
    $('#ri', pop.main).querySelectorAll('[data-rc]').forEach((b) => (b.onclick = () => { const [s, t, o] = JSON.parse(b.dataset.rc); recipeCell({ owner: p.id, part, size: s, temp: t, otype: o, title: `${p.name} · ${[sz.find((x) => x[0] === s)?.[1], tp.find((x) => x[0] === t)?.[1], o && L(OT_NAME[o])].filter(Boolean).join(' · ')}`, item: p }, async () => { await kload(); draw(); }); }));
    if ($('#rsum2', pop.main)) { const [s] = sz[0], [t] = tp[0], a = kPick(p.id, 'ing', s, t, ''), price = p.sizes[0]?.price || p.price, line = (o) => { const b = kPick(p.id, 'pack', s, t, o), x = a && linesCost(a.lines), y = b && linesCost(b.lines); return x == null || y == null ? `<td>${none}</td><td></td><td></td>` : `<td class="num">${money(RR(x + y))}</td><td class="num">${money(RR(price - x - y))}</td><td class="num">${pctOf(x + y, price)}</td>`; };
      $('#rsum2', pop.main).innerHTML = `<h4>${L('Giá vốn {0}', [sz[0][1], tp[0][1]].filter(Boolean).join(' '))}</h4><table class="rgrid sm"><thead><tr><th></th><th>${L('Giá vốn')}</th><th>${L('Lãi gộp')}</th><th>${L('Tỷ lệ vốn')}</th></tr></thead><tbody>${['dine_in', 'takeaway'].map((o) => `<tr><th>${L(OT_NAME[o])} · ${money(price)}</th>${line(o)}</tr>`).join('')}</tbody></table>`; }
  };
  draw();
}

// Một ô công thức: sửa thành bản nháp, áp dụng từ giờ chỉ định. Bản đang chạy giữ nguyên tới lúc đó
function recipeCell(sc, after) {
  const cur = kPick(sc.owner, sc.part, sc.size, sc.temp, sc.otype), exact = cur && cur.size === sc.size && cur.temp === sc.temp && cur.otype === sc.otype, dr0 = draftOf(sc.owner, sc.part, sc.size, sc.temp, sc.otype);
  const base = dr0 || cur, mayEdit = can(user, 'recipe');
  const ingList = K.ings.filter((i) => !i.gone && i.id !== sc.owner && (sc.part === 'pack' ? i.kind === 'pack' : i.kind !== 'pack')), hist = K.sets.filter((s) => s.owner === sc.owner && s.part === sc.part && s.size === sc.size && s.temp === sc.temp && s.otype === sc.otype && s.st === 'active').sort((a, z) => z.from_at - a.from_at);
  const pop = popup({ big: true, cls: 'wide', title: sc.title, body: `<p class="mut">${sc.prep ? L(sc.prep.kind === 'own' || sc.prep.stocked ? 'Ghi nguyên liệu cho một mẻ chuẩn ra {0}. Phiếu sản xuất lấy sẵn công thức này, sửa được theo thực tế.' : 'Ghi nguyên liệu cho một mẻ ra {0}. Bán ra trừ kho theo nguyên liệu gốc.', `${numOf(sc.prep.pack)} ${sc.prep.unit}`) : sc.part === 'pack' ? L('Bao bì cho một ly.') : L('Nguyên liệu cho một ly. Gõ theo đơn vị quen dùng, máy tự đổi ra đơn vị kho.')}</p>
    ${cur && !exact ? `<p class="mut">${L('Ô này đang dùng công thức chung ({0}). Lưu ở đây sẽ tạo công thức riêng cho ô này.', [cur.size ? '' : L('Mọi size'), cur.temp ? '' : L('Mọi loại'), sc.part === 'pack' && !cur.otype ? L('Mọi loại đơn') : ''].filter(Boolean).join(', '))}</p>` : ''}
    ${dr0 ? `<p>${pill(L('Nháp'), 'warn')} ${L('Đang sửa bản nháp, chưa áp dụng.')}</p>` : ''}
    <div class="rl" id="rl"></div>${mayEdit ? `<div class="bar"><button class="btn sm" id="ra">${L('Thêm dòng')}</button><button class="btn sm" id="rcp">${L('Sao chép từ…')}</button>${check(L('Không dùng gì'), 'empty', base?.empty)}</div>` : ''}
    <div id="rt"></div>${hist.length ? `<details class="sfold"><summary><h4>${L('Các bản đã áp dụng')}</h4></summary><div class="list">${hist.map((s) => `<div class="row"><span class="g">${L('Từ {0}', s.from_at ? when(s.from_at) : L('đầu'))}${s.to_at ? ' → ' + when(s.to_at) : ''} · ${esc(s.ok_by || s.by)}</span><span class="num">${L('{0} dòng', s.lines.length)}</span></div>`).join('')}</div></details>` : ''}
    ${mayEdit ? `<div>${field(L('Áp dụng từ'), 'from', '', 'type="datetime-local"')}</div>` : ''}`,
  buttons: mayEdit ? [...(dr0 ? [{ label: L('Xóa nháp'), act: async () => { await api('DELETE', '/kho/set/' + dr0.id); pop.close(); await kload(); after(); } }] : []), ...(exact && cur && !dr0 ? [{ label: L('Ngừng ô này'), act: async () => { await api('POST', '/kho/stopset/' + cur.id, {}); pop.close(); await kload(); after(); } }] : []), { label: L('Lưu nháp'), act: () => save(false) }, { label: L('Áp dụng'), cls: 'main', act: () => save(true) }] : [{ label: L('Đóng'), cls: 'main', act: () => pop.close() }] });
  const m = pop.main, box = $('#rl', m);
  const row = (l0 = {}) => {
    const l = lineIn(l0), d = document.createElement('div'); d.className = 'rr';
    d.innerHTML = `<select data-g aria-label="${L('Mã')}" ${mayEdit ? '' : 'disabled'}>${opts([['', L('Chọn mã')], ...ingList.map((i) => [i.id, `${i.code ? i.code + ' · ' : ''}${i.name}${i.kind === 'prep' ? ' · ' + L('pha sẵn') : ''}`])], l.ing || '')}</select><input data-q inputmode="decimal" aria-label="${L('Số lượng')}" value="${l.in_qty != null ? numOf(l.in_qty, 6) : ''}" ${mayEdit ? '' : 'disabled'}><select data-u aria-label="${L('Đơn vị')}" ${mayEdit ? '' : 'disabled'}></select><span class="mut num" data-o></span>${mayEdit ? `<button class="btn sm" data-x aria-label="${L('Xóa dòng')}">×</button>` : ''}`;
    const g = $('[data-g]', d), u = $('[data-u]', d), fill = (v) => { u.innerHTML = opts(kUnits(g.value), v || kIng(g.value)?.unit); };
    fill(l.in_unit); g.onchange = () => { fill(); calc(); }; $('[data-q]', d).oninput = calc; u.onchange = calc; if ($('[data-x]', d)) $('[data-x]', d).onclick = () => { d.remove(); calc(); };
    box.append(d);
  };
  const read = (soft) => [...box.children].map((d) => ({ ing: $('[data-g]', d).value, in_qty: dec($('[data-q]', d).value), in_unit: $('[data-u]', d).value, d })).filter((r) => r.ing || r.in_qty).map((r) => { if (!soft && (!r.ing || !(r.in_qty > 0))) throw new Error(L('Dòng thiếu mã hoặc số lượng')); return { ...r, qty: r.in_qty * kFactor(r.ing, r.in_unit) }; });
  function calc() {
    let tot = 0, miss = false;
    for (const r of read(true)) { const o = $('[data-o]', r.d), x = kIng(r.ing); if (!x || !(r.in_qty > 0)) { o.textContent = ''; continue; } const p = priceNow(r.ing), money2 = p == null ? null : r.qty * p; if (money2 == null) miss = true; else tot += money2; o.innerHTML = `${r.in_unit !== x.unit ? qtyText(r.qty, r.ing) + ' · ' : ''}${seeCost() ? (money2 == null ? `<span class="warnt">${L('Thiếu giá')}</span>` : money(RR(money2 * 100) / 100)) : ''}`; }
    $('#rt', m).innerHTML = seeCost() ? `<p><b>${sc.prep ? L('Giá vốn một mẻ') : L('Giá vốn ô này')}: ${miss ? `<span class="warnt">${L('chưa đủ, có mã thiếu giá')}</span>` : money(RR(tot))}</b>${sc.prep && !miss ? ` · ${money(RR((tot / (sc.prep.pack || 1)) * 100) / 100)}/${esc(sc.prep.unit)}` : ''}</p>` : '';
  }
  (base?.lines.length ? base.lines : [{}]).forEach((l) => row(l)); calc();
  if (mayEdit) {
    $('#ra', m).onclick = () => row(); $('#rcp', m).onclick = () => copyFrom(sc, (lines) => { box.innerHTML = ''; (lines.length ? lines : [{}]).forEach((l) => row(l)); calc(); });
  }
  async function save(apply) {
    const lines = read(false), empty = val(m, 'empty');
    if (!lines.length && !empty) throw new Error(L('Thêm dòng, hoặc chọn "Không dùng gì"'));
    const sid = dr0?.id || uid();
    await api('PUT', '/kho/set/' + sid, { owner: sc.owner, part: sc.part, size: sc.size, temp: sc.temp, otype: sc.otype, empty: !lines.length && empty, lines: lines.map(({ ing, in_qty, in_unit }) => ({ ing, in_qty, in_unit })) });
    if (apply) { const f = val(m, 'from'); await api('POST', '/kho/apply/' + sid, { from_at: f ? new Date(f).getTime() : 0 }); toast(L('Đã áp dụng')); } else toast(L('Đã lưu nháp'));
    pop.close(); await kload(); after();
  }
}
// Sao chép: từ ô khác của món này, hoặc từ món khác. Bản chép thành nháp chờ sửa
function copyFrom(sc, done) {
  const src = K.sets.filter((s) => s.part === sc.part && (liveSet(s) || s.st === 'draft') && s.lines.length && !(s.owner === sc.owner && s.size === sc.size && s.temp === sc.temp && s.otype === sc.otype));
  const nameOf = (s) => { const p = byId(D.items, s.owner), g = kIng(s.owner), o = D.tops.flatMap((t) => t.list).find((x) => x.id === s.owner); return [(p || g || o)?.name || '?', p?.sizes.find((z) => z.id === s.size)?.name, s.temp && L(TEMP_NAME[s.temp]), s.otype && L(OT_NAME[s.otype]), s.st === 'draft' ? L('nháp') : ''].filter(Boolean).join(' · '); };
  const l = src.map((s) => [s.id, nameOf(s)]).sort((a, z) => (a[1].startsWith(nameOf({ ...sc, st: '' }).split(' · ')[0]) ? -1 : 0) - (z[1].startsWith(nameOf({ ...sc, st: '' }).split(' · ')[0]) ? -1 : 0) || a[1].localeCompare(z[1], 'vi'));
  const pop = popup({ title: L('Sao chép từ…'), body: `${field(L('Tìm'), 'q', '', 'autocomplete="off"')}<div class="list" id="cpl"></div>`, buttons: [] });
  const draw = () => { const q2 = plain(val(pop.main, 'q')); $('#cpl', pop.main).innerHTML = l.filter(([, t]) => plain(t).includes(q2)).slice(0, 60).map(([id2, t]) => `<button class="row" data-cs="${esc(id2)}"><span class="g">${esc(t)}</span></button>`).join('') || `<p class="mut">${L('Không có')}</p>`; pop.main.querySelectorAll('[data-cs]').forEach((b) => (b.onclick = () => { done(K.sets.find((s) => s.id === b.dataset.cs).lines.map(({ ing, qty, in_qty, in_unit }) => ({ ing, qty, in_qty, in_unit }))); pop.close(); })); };
  $('[name=q]', pop.main).oninput = draw; draw();
}

// ---- Option & kho: mỗi option chọn một tác dụng. Option chưa chọn nằm đầu danh sách, có cảnh báo ----
function vOptFx() {
  acts();
  show(['/kho'], (k) => {
    K = k; const fx = new Map(K.fx.map((f) => [f.opt, f])), all = D.tops.flatMap((g) => g.list.map((o) => ({ ...o, g: g.name }))), unset = all.filter((o) => !fx.has(o.id)).length;
    const FXN = [['', L('Chưa chọn')], ['none', L('Không ảnh hưởng kho')], ['add', L('Cộng thêm công thức')], ['temp:hot', L('Chọn nóng')], ['temp:iced', L('Chọn đá')], ['item', L('Là một món khác (bán kèm)')]];
    $('#sv').innerHTML = `${unset ? `<p class="warnt">${L('{0} option chưa chọn tác dụng. Bán vẫn được nhưng giá vốn báo thiếu.', unset)}</p>` : ''}${grid([[L('Option'), 'k'], [L('Nhóm'), ''], [L('Tác dụng'), 'w'], [L('Chi tiết'), 'w']], all.map((o) => { const f = fx.get(o.id), v = f ? (f.fx === 'temp' ? 'temp:' + f.val : f.fx) : ''; return { c: [esc(o.name), esc(o.g), can(user, 'recipe') ? `<select data-fx="${esc(o.id)}" aria-label="${L('Tác dụng')}">${opts(FXN, v)}</select>` : esc(FXN.find((x) => x[0] === v)?.[1] || ''), f?.fx === 'item' ? (can(user, 'recipe') ? `<select data-fi="${esc(o.id)}">${opts([['', L('Chọn món')], ...D.items.filter((p) => !p.gone).map((p) => [p.id, p.name])], f.val)}</select>` : esc(byId(D.items, f.val)?.name || '')) : f?.fx === 'add' ? `<button class="btn sm" data-fr="${esc(o.id)}">${kPick(o.id, 'ing', '', '', '') ? L('Sửa công thức') : L('Nhập công thức')}</button>` : ''] }; }))}`;
    document.querySelectorAll('[data-fx]').forEach((s) => (s.onchange = async () => { const [f, v] = s.value.split(':'); if (!f) return; if (f === 'item') { const it = D.items.find((p) => plain(p.name) === plain(D.tops.flatMap((g) => g.list).find((o) => o.id === s.dataset.fx)?.name)); if (!it) { toast(L('Chọn món bán kèm ở cột Chi tiết'), true); await api('PUT', '/kho/fx/' + s.dataset.fx, { fx: 'none' }); } else await api('PUT', '/kho/fx/' + s.dataset.fx, { fx: 'item', val: it.id }); } else await api('PUT', '/kho/fx/' + s.dataset.fx, { fx: f, val: v || '' }); vOptFx(); }));
    document.querySelectorAll('[data-fi]').forEach((s) => (s.onchange = async () => { if (s.value) { await api('PUT', '/kho/fx/' + s.dataset.fi, { fx: 'item', val: s.value }); vOptFx(); } }));
    each('fr', (o) => recipeCell({ owner: o, part: 'ing', size: '', temp: '', otype: '', title: L('Công thức option: {0}', all.find((x) => x.id === o).name) }, vOptFx));
  });
}

// ---- Nguyên liệu & giá ----
let KK = '', KP = false, KQ = ''; // KQ: chữ đang tìm ở Nguyên liệu
// Nhóm nguyên liệu: lọc, xếp theo thứ tự nhóm, chèn dòng tiêu đề nhóm vào bảng
let KG = '';
const grpOf = (i) => (i.grp && byId(K.groups, i.grp)) || null;
const groupSort = (l) => { const pos = (i) => { const g = grpOf(i); return g ? K.groups.indexOf(g) : 999; }; return [...l].sort((a, z) => pos(a) - pos(z) || a.name.localeCompare(z.name, 'vi')); };
// Ô lọc nhóm dùng chung (Nguyên liệu & giá, Tồn kho), lọc theo nhóm đang chọn
const grpPick = () => select(L('Nhóm'), 'kg', [['', L('Tất cả nhóm')], ...K.groups.map((g) => [g.id, g.name]), ['-', L('Chưa xếp nhóm')]], KG);
const inGrp = (i) => !KG || (KG === '-' ? !grpOf(i) : i.grp === KG);
const grpWire = (redraw) => { if (KG && KG !== '-' && !byId(K.groups, KG)) KG = ''; const s = $('[name=kg]'); if (s) s.onchange = (e) => { KG = e.target.value; redraw(); }; };
const withHeads = (l, row) => { let cur; return l.flatMap((i) => { const g = grpOf(i)?.name || L('Chưa xếp nhóm'), out = g !== cur ? [{ fold: 'k:' + (grpOf(i)?.id || '-'), head: `${esc(g)} <span class="mut">${numOf(l.filter((x) => (grpOf(x)?.name || L('Chưa xếp nhóm')) === g).length)}</span>` }] : []; cur = g; return [...out, row(i)]; }); };
// Sửa danh sách nhóm: đổi tên, xếp thứ tự, thêm, bỏ. Bỏ nhóm thì mã trong nhóm về Chưa xếp nhóm
function editGroups() {
  const pop = popup({ title: L('Nhóm nguyên liệu'), body: `<p class="mut">${L('Nhóm để sắp xếp, lọc và kiểm kê theo kệ. Thứ tự ở đây là thứ tự trong danh sách và phiếu kiểm kê.')}</p><div id="grs"></div><button class="btn sm" id="gra">${L('Thêm nhóm')}</button>`, buttons: [{ label: L('Lưu'), cls: 'main', act: async () => {
    const list = [...$('#grs', pop.main).children].map((d) => ({ id: d.dataset.id, name: $('input', d).value.trim() })).filter((r) => r.name);
    const gone = K.groups.filter((g) => !list.some((r) => r.id === g.id)), used = gone.reduce((n, g) => n + K.ings.filter((i) => i.grp === g.id).length, 0);
    if (used && !confirm(L('Bỏ {0} nhóm, {1} mã sẽ về Chưa xếp nhóm. Tiếp tục?', gone.length, used))) return;
    await api('PUT', '/kho/groups', { list }); pop.close(); toast(L('Đã lưu')); vIngs();
  } }] });
  const box = $('#grs', pop.main), add = (g = {}) => {
    const d = document.createElement('div'); d.className = 'grow'; d.dataset.id = g.id || uid();
    d.innerHTML = `<input aria-label="${L('Tên nhóm')}" maxlength="40" placeholder="${L('Tên nhóm')}" value="${esc(g.name || '')}"><span class="mut num">${g.id ? numOf(K.ings.filter((i) => i.grp === g.id && !i.gone).length) : ''}</span><button class="x" aria-label="${L('Lên trên')}">↑</button><button class="x" aria-label="${L('Xoá dòng')}">×</button>`;
    const [up, x] = d.querySelectorAll('button'); up.onclick = () => d.previousElementSibling && box.insertBefore(d, d.previousElementSibling); x.onclick = () => d.remove(); box.append(d); return d;
  };
  K.groups.forEach(add); $('#gra', pop.main).onclick = () => $('input', add()).focus();
}
function vIngs() {
  acts(...(can(user, 'catalog') ? [['gm', L('Nhóm')], ['ni', L('Thêm mã')], ['ii', L('Nhập danh sách')]] : []));
  show(['/kho'], (k) => {
    K = k; if (KG && KG !== '-' && !byId(K.groups, KG)) KG = '';
    const F = [['', L('Tất cả')], ['food', L('Nguyên liệu')], ['pack', L('Bao bì')], ['prep', L('Đồ pha sẵn')], ['own', L('GAM tự làm (P)')], ['resale', L('Hàng bán sẵn')], ['gone', L('Ngưng dùng')]];
    // Ô tìm: gõ thì chỉ vẽ lại bảng, giữ con trỏ trong ô
    const list = () => groupSort(K.ings.filter((i) => (!KK || (KK === 'gone' ? i.gone : KK === 'noprice' ? !i.gone && i.kind !== 'prep' && !i.has_price : !i.gone && i.kind === KK)) && inGrp(i) && hit(i.name + ' ' + (i.code || ''), KQ)));
    const tbl = () => grid([[L('Mã'), ''], [L('Tên'), 'k'], [L('Loại'), 'lo'], [L('Đơn vị kho'), ''], [L('Quy đổi'), 'lo w'], ...(can(user, 'catalog') ? [[L('Đang dùng'), 'a']] : [])], withHeads(list(), (i) => ({ attr: `data-ii="${esc(i.id)}"`, off: !!i.gone, c: [esc(i.code || ''), esc(i.name), L(KIND_NAME[i.kind] || i.kind), esc(i.unit), esc(i.kind === 'prep' ? L('mẻ {0}', numOf(i.pack) + i.unit) : K.units.filter((u) => u.ing === i.id).map((u) => `1 ${u.unit} = ${numOf(u.factor, 4)} ${i.unit}`).join(', ')), ...(can(user, 'catalog') ? [`<button type="button" class="btn sm" data-ioff="${esc(i.id)}">${i.gone ? L('Bật lại') : L('Tạm ngưng')}</button>`] : [])] })), KQ ? L('Không tìm thấy mã nào') : L('Chưa có mã nào'));
    $('#sv').innerHTML = `<div class="bar flt wrapb"><nav class="pick">${F.map(([k2, t]) => `<button class="btn sm" data-kk="${k2}" aria-pressed="${k2 === KK}">${t}</button>`).join('')}</nav>${grpPick()}${findBox('kq', L('Tìm mã'), L('Tên hoặc mã'), KQ, 'g')}</div><div id="kil">${tbl()}</div><p class="mut">${L('Giá nhập nằm ở Mua hàng › Giá nguyên liệu, tự cập nhật theo phiếu nhập.')}</p>`;
    const wire = () => { each('ii', (i) => editIng2(kIng(i))); document.querySelectorAll('[data-ioff]').forEach((b) => (b.onclick = async (e) => { e.stopPropagation(); const i = kIng(b.dataset.ioff); try { await api('POST', '/kho/ingoff/' + i.id, { gone: !i.gone }); toast(i.gone ? L('Đã bật lại {0}', i.name) : L('Đã tạm ngưng {0}', i.name)); vIngs(); } catch (x) { toast(x.message, true); } })); };
    each('kk', (f) => { KK = f; vIngs(); }); wire(); grpWire(vIngs);
    $('#kq').oninput = (e) => { KQ = e.target.value; $('#kil').innerHTML = tbl(); wire(); };
  });
  if ($('#gm')) $('#gm').onclick = () => K && editGroups();
  if ($('#ni')) $('#ni').onclick = () => K && editIng2(null); if ($('#ii')) $('#ii').onclick = importIngs;
}
function editIng2(i, o = {}) { // o.kind: loại chọn sẵn; o.after(id): làm tiếp sau khi lưu
  const units = i ? K.units.filter((u) => u.ing === i.id) : [], may = can(user, 'catalog');
  const pop = popup({ big: true, title: i ? i.name : L('Thêm mã'), body: fg(`${field(L('Mã (để trống thì tự đặt)'), 'code', i?.code, 'maxlength="20"')}${select(L('Loại '), 'kind', Object.entries(KIND_NAME).map(([k2, t]) => [k2, L(t)]), i?.kind || o.kind || 'food')}${field(L('Tên'), 'name', i?.name, 'maxlength="80"')}${select(L('Nhóm'), 'grp', [['', L('Chưa xếp nhóm')], ...K.groups.map((g) => [g.id, g.name])], i?.grp || (KG !== '-' ? KG : ''))}
    ${select(L('Đơn vị kho'), 'unit', [['g', 'g'], ['ml', 'ml'], ['cái', L('cái')]], i?.unit || 'g')}<div class="fc" id="pk">${field(L('Sản lượng một mẻ'), 'pack', i?.kind === 'prep' ? numOf(i.pack) : i?.batch ? numOf(i.batch) : '', 'inputmode="decimal"')}</div>
    
    ${field(L('Tồn tối thiểu (đơn vị kho)'), 'low', i?.low ? numOf(i.low) : '', 'inputmode="decimal"')}${select(L('Nhà cung cấp'), 'sup', [['', L('Chưa chọn')], ...K.sups.map((s) => [s.id, s.short || s.name])], i?.sup)}
    <div id="cvb"><p class="lab">${L('Quy đổi (1 đơn vị mua = bao nhiêu đơn vị kho)')}</p><div id="cv"></div><button class="btn sm" id="cva">${L('Thêm quy đổi')}</button></div><div id="stk">${check(L('Sản xuất ở kho tổng, nhập kho thành phẩm (bán thì trừ thành phẩm, không bung công thức)'), 'stocked', i?.stocked)}</div>
    ${i ? check(L('Ngưng dùng (ẩn khỏi danh sách chọn, giữ lịch sử)'), 'gone', i.gone) : ''}
    `),
  buttons: may ? [...(i ? [{ label: L('Xóa'), cls: 'bad', act: async () => { await api('DELETE', '/kho/ing/' + i.id); pop.close(); vIngs(); } }] : []), { label: L('Lưu'), cls: 'main', act: async () => {
    const v = (k2) => val(pop.main, k2), cv = [...$('#cv', pop.main).children].map((d) => ({ unit: $('[data-cu]', d).value.trim(), factor: dec($('[data-cf]', d).value) })).filter((r) => r.unit || r.factor);
    if (cv.some((r) => !r.unit || !(r.factor > 0))) throw new Error(L('Quy đổi thiếu tên đơn vị hoặc số'));
    const kind = v('kind'), pk = dec(v('pack')), nid = i?.id || uid(); if (kind === 'prep' && !(pk > 0)) throw new Error(L('Nhập sản lượng một mẻ'));
    await api('PUT', '/kho/ing/' + nid, { batch: kind === 'own' && pk > 0 ? pk : 0, code: v('code'), kind, name: v('name'), unit: v('unit'), pack: kind === 'prep' ? pk : 1, units: kind === 'prep' ? [] : cv, low: dec(v('low') || '0') || 0, sup: v('sup'), grp: v('grp'), gone: !!v('gone'), stocked: !!v('stocked') }); pop.close(); if (o.after) o.after(nid); else vIngs(); } }] : [{ label: L('Đóng'), cls: 'main', act: () => pop.close() }] });
  const m = pop.main, addCv = (r = {}) => { const d = document.createElement('div'); d.className = 'rr'; d.innerHTML = `<input data-cu placeholder="${L('hộp, thùng, kg…')}" value="${esc(r.unit || '')}" maxlength="20"><input data-cf inputmode="decimal" placeholder="${L('bằng bao nhiêu')}" value="${r.factor ? numOf(r.factor, 6) : ''}"><span class="mut" data-cx></span><button type="button" class="x" aria-label="${L('Xóa dòng')}">×</button>`; $('button', d).onclick = () => d.remove(); $('#cv', m).append(d); };
  units.forEach(addCv); $('#cva', m).onclick = () => addCv();
  const sync = () => { const prep = val(m, 'kind') === 'prep'; $('#pk', m).hidden = !prep && val(m, 'kind') !== 'own'; $('#cvb', m).hidden = prep; $('#stk', m).hidden = !prep; if (!val(m, 'code') && !i) $('[name=code]', m).placeholder = L('Tự đặt: {0}', KIND_CODE[val(m, 'kind')] + '…'); };
  $('[name=kind]', m).onchange = sync; sync();
  if ($('#pc', m)) $('#pc', m).onclick = () => editPrice(i, () => { pop.close(); vIngs(); });
  if ($('#ph', m)) $('#ph', m).onclick = async () => { const { rows } = await api('GET', '/kho/prices/' + i.id); popup({ title: L('Lịch sử giá: {0}', i.name), body: grid([[L('Hiệu lực từ'), ''], [L('Giá nhập'), 'n'], [L('Giá / đơn vị kho'), 'n'], [L('Người nhập'), '']], rows.map((r) => ({ c: [r.from_at ? when(r.from_at) : L('đầu'), r.in_price != null ? `${money(RR(r.in_price))}/${esc(r.in_unit || i.unit)}` : '', money(RR(r.price * 100) / 100), esc(r.by)] })), L('Chưa có giá')), buttons: [] }); };
}
// Gõ giá theo đơn vị mua, máy chia ra và hiện để người nhập kiểm. Lệch hơn 30% thì hỏi lại
// Mua hàng › Bảng giá: giá nhập hiện tại của từng mã (theo đơn vị kho), tự cập nhật theo phiếu nhập; sửa tay khi cần
function vPrices() {
  acts(...(can(user, 'price') ? [['bp', L('Sửa giá hàng loạt')]] : []));
  show(['/kho'], (k) => {
    K = k; if (KG && KG !== '-' && !byId(K.groups, KG)) KG = '';
    const l = groupSort(K.ings.filter((i) => !i.gone && i.kind !== 'prep' && inGrp(i) && (!KP || !i.has_price)));
    $('#sv').innerHTML = `<div class="bar flt"><nav class="pick">${[['', L('Tất cả')], ['no', L('Thiếu giá ({0})', K.ings.filter((i) => !i.gone && i.kind !== 'prep' && !i.has_price).length)]].map(([k2, t]) => `<button class="btn sm" data-kp="${k2}" aria-pressed="${(k2 === 'no') === KP}">${t}</button>`).join('')}</nav>${grpPick()}</div>${grid([[L('Mã'), ''], [L('Tên'), 'k'], [L('Đơn vị kho'), 'lo'], [L('Giá / đơn vị kho'), 'n'], [L('Lần trước'), 'n lo'], [L('Thay đổi'), 'n'], [L('Giá mua gần nhất'), 'n'], [L('Từ ngày'), 'lo']], withHeads(l, (i) => { const p = i.price, h = i.last, q = i.prev, d = p != null && q ? ((p - q) / q) * 100 : null; return { attr: `data-pi="${esc(i.id)}"`, c: [esc(i.code || ''), esc(i.name), esc(i.unit), p == null ? pill(L('Thiếu giá'), 'warn') : money(RR(p * 100) / 100), q != null ? money(RR(q * 100) / 100) : none, d == null ? none : Math.abs(d) < 0.5 ? `<span class="mut">=</span>` : `<span class="${d > 0 ? 'warnt' : 'okt'}">${d > 0 ? '▲' : '▼'} ${Math.abs(d).toFixed(d >= 10 || d <= -10 ? 0 : 1)}%</span>`, h?.in_price != null ? `${money(RR(h.in_price))}/${esc(h.in_unit || i.unit)}` : none, h?.from_at ? dm2(new Date(h.from_at + 7 * 36e5).toISOString().slice(0, 10)) : none] }; }), L('Chưa có mã nào'))}<p class="mut">${L('Giá là giá bình quân: mỗi lần nhập, máy tính lại từ hàng còn tồn và lô mới, riêng từng cửa hàng và kho. Lãi lỗ tính theo giá bình quân của quán lúc bán.')}</p>`;
    each('kp', (f) => { KP = f === 'no'; vPrices(); }); grpWire(vPrices);
    each('pi', (id) => { const i = kIng(id); api('GET', '/kho/prices/' + id).then(({ rows, at }) => popup({ title: i.name, body: `<p class="mut">${L('Giá bình quân')}: <b>${i.price == null ? L('Thiếu giá') : money(RR(i.price * 100) / 100) + '/' + esc(i.unit)}</b></p>${at.length ? `<div class="list">${at.map((a) => `<div class="row"><span class="g">${esc(shopOf(a.store))}</span><span class="num">${money(RR(a.price * 100) / 100)}/${esc(i.unit)}</span></div>`).join('')}</div>` : ''}${grid([[L('Hiệu lực từ'), ''], [L('Giá nhập'), 'n'], [L('Giá / đơn vị kho'), 'n'], [L('Nguồn'), '']], rows.map((r) => ({ c: [r.from_at ? when(r.from_at) : L('đầu'), r.in_price != null ? `${money(RR(r.in_price))}/${esc(r.in_unit || i.unit)}` : '', money(RR(r.price * 100) / 100), esc(r.note || r.by)] })), L('Chưa có giá'), 'sm')}`, buttons: can(user, 'price') ? [{ label: L('Sửa giá'), cls: 'main', act: (pop) => { pop.close(); editPrice(i, vPrices); } }] : [] })); });
  });
  if ($('#bp')) $('#bp').onclick = () => K && bulkPrice();
}
function editPrice(i, after) {
  const pop = popup({ title: L('Sửa giá: {0}', i.name), body: fg(`${wide(`<p class="mut">${L('Đơn vị kho')}: <b>${esc(i.unit)}</b>${K.units.filter((u) => u.ing === i.id).map((u) => ` · 1 ${esc(u.unit)} = ${numOf(u.factor, 4)} ${esc(i.unit)}`).join('')}</p>`)}${field(L('Giá'), 'p', '', 'inputmode="numeric"')}${select(L('Theo đơn vị'), 'u', kUnits(i.id), K.units.find((u) => u.ing === i.id)?.unit || i.unit)}<p class="mut" id="pv"></p>${field(L('Hiệu lực từ'), 'from', '', 'type="datetime-local"')}${wide(field(L('Ghi chú'), 'note', '', 'maxlength="120"'))}`), buttons: [{ label: L('Lưu giá'), cls: 'main', act: async () => {
    const p = parseMoney(val(pop.main, 'p')), u = val(pop.main, 'u'), f = val(pop.main, 'from'), b = { price: p, unit: u, from_at: f ? new Date(f).getTime() : 0, note: val(pop.main, 'note') };
    const r = await api('POST', '/kho/price/' + i.id, b);
    if (r.confirm) { const ok = popup({ title: L('Giá lệch {0}%', r.pct), body: `<p>${L('Giá trước {0}/{1}, giá mới {2}/{1}. Chắc chắn đúng?', money(RR(r.prev * 100) / 100), esc(i.unit), money(RR(r.per * 100) / 100))}</p>`, buttons: [{ label: L('Đúng, lưu'), cls: 'main', act: async () => { await api('POST', '/kho/price/' + i.id, { ...b, sure: true }); ok.close(); pop.close(); toast(L('Đã lưu giá')); after(); } }] }); return; }
    pop.close(); toast(L('Đã lưu giá')); after(); } }] });
  const m = pop.main, show2 = () => { const p = parseMoney(val(m, 'p')), u = val(m, 'u'), f = kFactor(i.id, u); $('#pv', m).textContent = p ? (f === 1 ? L('{0}/{1}', money(p), i.unit) : L('1 {0} {1} ÷ {2} = {3}/{4}', u, money(p), numOf(f, 4), money(RR((p / f) * 100) / 100), i.unit)) : ''; };
  $('[name=p]', m).oninput = show2; $('[name=u]', m).onchange = show2;
}
// Sửa giá hàng loạt: chọn sẵn đơn vị lúc mua vào (hộp, kg, chai…), máy chia ra đơn vị kho
function bulkPrice() {
  const l = K.ings.filter((i) => !i.gone && i.kind !== 'prep'), buyU = (i) => K.units.find((u) => u.ing === i.id)?.unit || i.unit, now = (i, u) => (i.price == null ? pill(L('Thiếu giá'), 'warn') : money(RR(i.price * kFactor(i.id, u) * 100) / 100));
  const pop = popup({ big: true, cls: 'wide', title: L('Sửa giá hàng loạt'), body: `<p class="mut">${L('Giá theo đơn vị mua vào, máy tự chia ra đơn vị kho. Hiệu lực từ lúc lưu. Ô để trống thì không đổi.')}</p>${grid([[L('Mã'), ''], [L('Tên'), 'k'], [L('Đơn vị kho'), 'lo'], [L('Đơn vị giá'), 'a ma'], [L('Giá hiện tại'), 'n b'], [L('Giá mới'), 'a ma']], l.map((i) => ({ c: [esc(i.code || ''), esc(i.name), esc(i.unit), kUnits(i.id).length > 1 ? `<select class="in" data-bu="${esc(i.id)}" aria-label="${L('Đơn vị giá')}: ${esc(i.name)}">${opts(kUnits(i.id), buyU(i))}</select>` : esc(i.unit), `<span data-bn="${esc(i.id)}">${now(i, buyU(i))}</span>`, `<input class="in num" data-bp="${esc(i.id)}" inputmode="decimal" aria-label="${esc(i.name)}">`] })), undefined, 'nopg')}`, buttons: [{ label: L('Lưu'), cls: 'main', act: async () => {
    const rows = [...pop.main.querySelectorAll('[data-bp]')].filter((e) => e.value.trim()).map((e) => { const i = e.dataset.bp, p = parseMoney(e.value), unit = $(`[data-bu="${CSS.escape(i)}"]`, pop.main)?.value || kIng(i).unit; if (!(p > 0)) throw new Error(`${kIng(i).name}: ${e.value}?`); return { ing: i, price: p, unit }; });
    if (!rows.length) throw new Error(L('Chưa nhập giá mới nào'));
    const odd = rows.map((r) => ({ ...r, i: kIng(r.ing), per: r.price / kFactor(r.ing, r.unit) })).filter((r) => r.i.price > 0 && Math.abs(r.per - r.i.price) / r.i.price > 0.3), save = async () => { await api('PUT', '/kho/prices', { rows }); pop.close(); toast(L('Đã lưu {0} giá', rows.length)); (tab === 'prices' ? vPrices : vIngs)(); };
    if (!odd.length) return save();
    const ok = popup({ title: L('{0} giá lệch hơn 30%', odd.length), body: `<p>${L('Xem lại số và đơn vị trước khi lưu.')}</p><div class="list">${odd.map((r) => `<div class="row"><span class="g">${esc(r.i.name)}</span><span class="num">${money(RR(r.i.price * kFactor(r.ing, r.unit)))} → <b>${money(r.price)}</b>/${esc(r.unit)}</span></div>`).join('')}</div>`, buttons: [{ label: L('Đúng, lưu'), cls: 'main', act: async () => { await save(); ok.close(); } }] }); } }] });
  pop.main.querySelectorAll('[data-bu]').forEach((e) => (e.onchange = () => { $(`[data-bn="${CSS.escape(e.dataset.bu)}"]`, pop.main).innerHTML = now(kIng(e.dataset.bu), e.value); }));
}

// ---- Tồn kho theo sổ ----
let KS = '';
function vStock2() {
  acts(...(can(user, 'count') ? [['kc', L('Kiểm kê')]] : []), ...(can(user, 'waste') ? [['kw', L('Ghi hủy / test / nội bộ')]] : []), ...(can(user, 'purchase') ? [['kt', L('Chuyển kho')]] : []), ...(can(user, 'period') ? [['klk', L('Khoá kỳ')]] : []), ...(can(user, 'stock') ? [['kp', depotFor(SH || myStores()[0]?.id) ? L('Yêu cầu cấp hàng') : L('Yêu cầu mua')]] : [])); pickedStore();
  show(['/kho', '/kho/stock'], (k, { rows, way, pending }) => {
    K = k; if (KG && KG !== '-' && !byId(K.groups, KG)) KG = ''; const shops = myStores().filter((s) => s.active && (!SH || s.id === SH)), at = (i, s) => rows.find((x) => x.ing === i && x.store === s)?.qty, go = way.filter((w) => shops.some((s) => s.id === w.store)), wayOf = (i) => go.filter((w) => w.ing === i).reduce((n, w) => n + w.qty, 0);
    const l0 = K.ings.filter((i) => !i.gone && (i.kind !== 'prep' || i.stocked)), low = (i) => i.low && shops.some((s) => (at(i.id, s.id) ?? 0) < i.low), neg = (i) => shops.some((s) => (at(i.id, s.id) ?? 0) < -1e-9);
    const l = groupSort(l0.filter((i) => inGrp(i) && (!KS || (KS === 'low' ? low(i) : KS === 'neg' ? neg(i) : rows.some((x) => x.ing === i.id)))));
    const F = [['', L('Tất cả')], ['has', L('Có số')], ['low', L('Sắp hết ({0})', l0.filter(low).length)], ['neg', L('Tồn âm ({0})', l0.filter(neg).length)]];
    $('#sv').innerHTML = `${topBar()}${pending ? `<p class="mut">${L('{0} bill đang chờ ghi kho', pending)}</p>` : ''}<div class="bar flt"><nav class="pick">${F.map(([k2, t]) => `<button class="btn sm" data-ks="${k2}" aria-pressed="${k2 === KS}">${t}</button>`).join('')}</nav>${grpPick()}</div>${grid([[L('Mã'), ''], [L('Tên'), 'k'], ...shops.map((s) => [esc(s.name), 'n']), ...(go.length ? [[L('Đang giao'), 'n']] : []), ...(seeCost() ? [[L('Giá trị'), 'n']] : [])], withHeads(l, (i) => ({ attr: `data-ti="${esc(i.id)}"`, c: [esc(i.code || ''), esc(i.name), ...shops.map((s) => { const q = at(i.id, s.id); return q == null ? none : `<span class="${q < 0 ? 'warnt' : i.low && q < i.low ? 'warnt' : ''}">${qtyText(q, i.id)}</span>`; }), ...(go.length ? [wayOf(i.id) ? qtyText(wayOf(i.id), i.id) : none] : []), ...(seeCost() ? [money(RR(shops.reduce((n, s) => n + Math.max(0, at(i.id, s.id) || 0) * (priceAtS(i.id, s.id) || 0), 0)))] : [])] })), L('Chưa có số tồn. Ghi tồn đầu bằng một lần kiểm kê.'))}`;
    wire(vStock2); each('ks', (f) => { KS = f; vStock2(); }); each('ti', (i) => trace(i)); grpWire(vStock2);
    if ($('#kc')) $('#kc').onclick = () => startCount(); if ($('#kw')) $('#kw').onclick = () => moveForm('waste'); if ($('#kt')) $('#kt').onclick = () => moveForm('transfer'); if ($('#klk')) $('#klk').onclick = () => lockPop(vStock2);
    // Yêu cầu mua từ tồn kho: mở sẵn các mã sắp hết của quán đang chọn (thiếu bao nhiêu so với mức tối thiểu), kho hàng gửi, Mua hàng duyệt và lên đơn
    if ($('#kp')) $('#kp').onclick = async () => { if (!B) await loadB(); const st = SH || shops[0]?.id, supply = !!depotFor(st), lines = l0.filter((i) => ['food', 'pack', 'resale'].includes(i.kind) && i.low && (at(i.id, st) ?? 0) < i.low).map((i) => ({ ing: i.id, qty: Math.max(i.low - (at(i.id, st) ?? 0), 0) })); editPr(null, () => { toast(supply ? L('Đã gửi kho tổng') : L('Đã gửi Mua hàng')); }, { store: st, lines, kind: supply ? 'supply' : 'buy' }); };
  });
}
// Sản xuất: danh sách thành phẩm (hàng tự làm mã P, hoặc đồ pha sẵn có nhập kho) kèm công thức chuẩn; phiếu sản xuất ghi số thực dùng và số thực ra
const madeIngs = () => K.ings.filter((i) => !i.gone && (i.kind === 'own' || (i.kind === 'prep' && i.stocked))), batchOf = (i) => (i.kind === 'own' ? i.batch : i.pack) || 0;
const batchForm = (i, after) => (batchOf(i) ? recipeCell({ owner: i.id, part: 'ing', size: '', temp: '', otype: '', title: L('Công thức chuẩn: {0}', i.name), prep: { ...i, pack: batchOf(i) } }, after) : editIng2(i, { after: async (id2) => { await kload(); const x = kIng(id2); if (batchOf(x)) batchForm(x, after); else { toast(L('Nhập sản lượng một mẻ để làm công thức chuẩn'), true); after(); } } }));
const loss = (r) => (r.std > 0 ? ((r.std - r.qty) / r.std) * 100 : null), lossText = (r) => { const x = loss(r); return x == null ? none : Math.abs(x) < 0.05 ? '0%' : `<span class="${x > 5 ? 'warnt' : ''}">${x > 0 ? '' : '+'}${numOf(Math.abs(x), 1)}%</span>`; };
function vProds() {
  acts(...(can(user, 'stock') ? [['mk', L('Phiếu sản xuất')]] : []), ...(can(user, 'catalog') ? [['npd', L('Thêm thành phẩm')]] : [])); pickedStore();
  show(['/kho', `/kho/prods?${spanQ()}`], (k, { rows }) => {
    K = k; const l = rows.filter((r) => !SH || r.store === SH), made = madeIngs(), again = () => vProds();
    $('#sv').innerHTML = `${topBar(spanBar())}<h3>${L('Thành phẩm')}</h3>${grid([[L('Mã'), ''], [L('Thành phẩm'), 'k'], [L('Công thức chuẩn'), 'w2'], [L('Một mẻ'), 'n'], ...(seeCost() ? [[L('Giá vốn'), 'n v']] : [])], made.map((i) => { const s = kPick(i.id, 'ing', '', '', ''), un = K.units.find((u) => u.ing === i.id); return { attr: `data-pd="${esc(i.id)}"`, c: [esc(i.code || ''), esc(i.name), s?.lines.length ? esc(s.lines.map((z) => `${kIng(z.ing)?.name || '?'} ${qtyText(z.qty, z.ing)}`).join(', ')) : pill(L('Chưa nhập'), 'warn'), batchOf(i) ? qtyText(batchOf(i), i.id) : none, ...(seeCost() ? [i.price == null ? pill(L('Thiếu giá'), 'warn') : un ? `${money(RR(i.price * un.factor))}/${esc(un.unit)}` : `${money(RR(i.price * 100) / 100)}/${esc(i.unit)}`] : [])] }; }), L('Chưa có thành phẩm nào. Bấm Thêm thành phẩm, loại "GAM tự làm".'), 'sm')}
      <h3>${L('Phiếu sản xuất')}</h3>${grid([[L('Ngày '), ''], [L('Kho '), ''], [L('Thành phẩm'), 'k'], [L('Thực tế ra'), 'n'], [L('Hao hụt'), 'n'], [L('Nguyên liệu'), 'w2'], ...(seeCost() ? [[L('Giá vốn'), 'n v']] : []), [L('Người ghi'), '']], l.map((r) => ({ attr: `data-mk="${esc(r.id)}"`, off: !!r.rev_at, c: [dm2(r.day), esc(shopOf(r.store)), esc(kIng(r.ing)?.name || '?') + (r.rev_at ? ' ' + pill(L('Đã đảo')) : ''), qtyText(r.qty, r.ing), lossText(r), esc(r.lines.map((x) => `${kIng(x.ing)?.name || '?'} ${qtyText(x.qty, x.ing)}`).join(', ')), ...(seeCost() ? [money(r.cost)] : []), esc(r.by)] })), L('Chưa có phiếu sản xuất nào'))}`;
    wire(vProds); if ($('#mk')) $('#mk').onclick = () => makeForm(); if ($('#npd')) $('#npd').onclick = () => editIng2(null, { kind: 'own', after: async (id2) => { await kload(); const x = kIng(id2); if (x.kind === 'own' && batchOf(x)) batchForm(x, again); again(); } });
    each('pd', (i) => batchForm(kIng(i), again));
    each('mk', (i) => { const r = byId(l, i); popup({ big: true, title: `${L('Phiếu sản xuất')} · ${kIng(r.ing)?.name || '?'}`, body: `<p class="mut">${dm2(r.day)} · ${esc(shopOf(r.store))} · ${L('Thực tế ra')} <b>${qtyText(r.qty, r.ing)}</b>${r.std ? ` · ${L('chuẩn {0}', qtyText(r.std, r.ing))} · ${L('Hao hụt')} ${lossText(r)}` : ''}${r.note ? ' · ' + esc(r.note) : ''} · ${esc(r.by)}</p>${grid([[L('Nguyên liệu'), 'k'], [L('Số lượng'), 'n'], ...(seeCost() ? [[L('Giá vốn'), 'n'], [L('Thành tiền'), 'n v']] : [])], r.lines.map((x) => ({ c: [esc(kIng(x.ing)?.name || '?'), qtyText(x.qty, x.ing), ...(seeCost() ? [money(RR(x.cost * 100) / 100), money(RR(x.qty * x.cost))] : [])] })), '', 'sm')}${seeCost() ? `<p><b>${L('Giá vốn thành phẩm')}: ${unitCost(r.ing, r.qty ? r.cost / r.qty : 0)}</b></p>` : ''}`, buttons: can(user, 'stock') && !r.rev_at ? [{ label: L('Đảo phiếu'), cls: 'bad', act: (pop) => { pop.close(); ask(L('Đảo phiếu sản xuất này?'), L('Nguyên liệu cộng lại kho, thành phẩm trừ ra. Phiếu gốc vẫn còn để tra.'), L('Đảo phiếu'), async () => { await api('DELETE', '/kho/prods/' + r.id); toast(L('Đã đảo phiếu')); vProds(); }); } }] : [] }); });
  });
}
const unitCost = (i, per) => { const x = kIng(i), un = K.units.find((u) => u.ing === i); return un && x.kind === 'own' ? `${money(RR(per * un.factor))}/${esc(un.unit)}` : `${money(RR(per * 100) / 100)}/${esc(x?.unit || '')}`; };
// Một dòng nguyên liệu trong phiếu: mã, số lượng, đơn vị, tiền
function makeForm() {
  const made = madeIngs(), l = K.ings.filter((i) => !i.gone && i.kind !== 'pack');
  const pop = popup({ big: true, title: L('Phiếu sản xuất'), body: fg(`${select(L('Kho '), 'store', storeOpts(), SH || depotsAll()[0]?.id)}${select(L('Thành phẩm'), 'ing', [['', L('Chọn thành phẩm')], ...made.map((i) => [i.id, `${i.code ? i.code + ' · ' : ''}${i.name}`])])}${field(L('Số mẻ theo công thức chuẩn'), 'batches', '1', 'inputmode="decimal" maxlength="6"')}<div class="fc"></div>${wide(`<p class="lab">${L('Nguyên liệu đã dùng (sửa theo thực tế)')}</p><div class="rl" id="mkl" style="--n:3"></div><button type="button" class="btn sm" id="mka" style="margin-bottom:14px">${L('Thêm dòng')}</button>`)}${field(L('Thành phẩm thực tế'), 'out', '', 'inputmode="decimal" maxlength="12"')}${select(L('Đơn vị'), 'ou', [])}${wide('<div id="mkp"></div>')}${wide(field(L('Ghi chú'), 'note', '', 'maxlength="200"'))}`), buttons: [{ label: L('Ghi sản xuất'), cls: 'main', act: async () => {
    const v = (k) => val(m, k), lines = read(); if (!v('ing')) throw new Error(L('Chọn thành phẩm')); if (!lines.length || lines.some((r) => !r.ing || !(r.qty > 0))) throw new Error(L('Dòng thiếu mã hoặc số lượng')); if (!(dec(v('out')) > 0)) throw new Error(L('Nhập số thành phẩm thực tế'));
    const b = { store: v('store'), ing: v('ing'), batches: dec(v('batches')) || 1, lines, out: dec(v('out')), out_unit: v('ou'), note: v('note') }, done = () => { pop.close(); toast(L('Đã ghi')); vProds(); }, r = await api('POST', '/kho/make', b);
    if (r.confirm) { const ok = popup({ title: L('Thiếu giá nguyên liệu'), body: `<p>${L('Chưa có giá: {0}. Giá vốn thành phẩm sẽ thiếu phần này. Vẫn ghi?', r.miss.join(', '))}</p>`, buttons: [{ label: L('Vẫn ghi'), cls: 'main', act: async () => { await api('POST', '/kho/make', { ...b, sure: true }); ok.close(); done(); } }] }); return; }
    done(); } }] });
  const m = pop.main, box = $('#mkl', m), read = () => [...box.children].map((d) => ({ ing: $('[data-g]', d).value, qty: dec($('[data-q]', d).value), unit: $('[data-u]', d).value })).filter((r) => r.ing || r.qty);
  const row = (l0 = {}) => { const x = lineIn(l0), d = document.createElement('div'); d.className = 'rr'; d.innerHTML = `<select data-g aria-label="${L('Mã')}">${opts([['', L('Chọn mã')], ...l.filter((i) => i.id !== val(m, 'ing')).map((i) => [i.id, `${i.code ? i.code + ' · ' : ''}${i.name}`])], x.ing || '')}</select><input data-q inputmode="decimal" aria-label="${L('Số lượng')}" value="${x.in_qty ? numOf(x.in_qty, 6) : ''}"><select data-u aria-label="${L('Đơn vị')}">${opts(kUnits(x.ing), x.in_unit)}</select><span class="mut num" data-o></span><button type="button" class="x" data-x aria-label="${L('Xóa dòng')}">×</button>`;
    $('[data-g]', d).onchange = (e) => { $('[data-u]', d).innerHTML = opts(kUnits(e.target.value)); calc(); }; $('[data-q]', d).oninput = calc; $('[data-u]', d).onchange = calc; $('[data-x]', d).onclick = () => { d.remove(); calc(); }; box.append(d); };
  const calc = () => { // tiền từng dòng, tổng mẻ, giá một đơn vị thành phẩm và hao hụt so với chuẩn
    const i = kIng(val(m, 'ing')); let tot = 0, miss = false;
    for (const d of box.children) { const g = $('[data-g]', d).value, q = dec($('[data-q]', d).value) * kFactor(g, $('[data-u]', d).value), p = g && priceNow(g, val(m, 'store')), o = $('[data-o]', d); if (!g || !(q > 0)) { o.textContent = ''; continue; } if (p == null) miss = true; else tot += q * p; o.innerHTML = !seeCost() ? '' : p == null ? `<span class="warnt">${L('Thiếu giá')}</span>` : money(RR(q * p)); }
    const out = i ? dec(val(m, 'out')) * kFactor(i.id, val(m, 'ou')) : 0, std = i && kPick(i.id, 'ing', '', '', '')?.lines.length ? batchOf(i) * (dec(val(m, 'batches')) || 1) : 0;
    $('#mkp', m).innerHTML = !i ? '' : `<p>${[seeCost() ? `${L('Tiền nguyên liệu')}: <b>${money(RR(tot))}</b>` : '', out > 0 && seeCost() ? `${L('Giá vốn thành phẩm')}: <b>${unitCost(i.id, tot / out)}</b>` : '', std ? `${L('Chuẩn')}: ${qtyText(std, i.id)}` : '', std && out > 0 ? `${L('Hao hụt')}: ${lossText({ std, qty: out })}` : '', miss && seeCost() ? `<span class="warnt">${L('chưa đủ, có mã thiếu giá')}</span>` : ''].filter(Boolean).join(' · ')}</p>`;
  };
  const fill = () => { const i = kIng(val(m, 'ing')), n = dec(val(m, 'batches')) || 1, s = i && kPick(i.id, 'ing', '', '', ''); box.innerHTML = ''; (s?.lines.length ? s.lines.map((z) => ({ ing: z.ing, qty: z.qty * n, in_qty: z.in_qty * n, in_unit: z.in_unit })) : [{}]).forEach(row); calc(); };
  $('[name=ing]', m).onchange = () => { const i = val(m, 'ing'); $('[name=ou]', m).innerHTML = opts(kUnits(i), K.units.find((u) => u.ing === i && kIng(i).kind === 'own')?.unit); fill(); }; $('[name=batches]', m).oninput = fill; $('[name=store]', m).onchange = calc; $('[name=out]', m).oninput = calc; $('[name=ou]', m).onchange = calc; $('#mka', m).onclick = () => row(); fill();
}
// Chuyển kho: nội bộ (cùng công ty) hoặc bán cho công ty khác (nhượng quyền) — sinh hoá đơn mua bên nhận
const coName = (c) => byId(D.cos || [], c)?.name || '';
const XST = { sent: ['Đang giao', 'warn'], diff: ['Nhận lệch', 'bad'], done: ['Đã nhận', 'ok'] }, docNo = (p, r) => `${p}${(r.day || new Date(r.at + 7 * 36e5).toISOString().slice(0, 10)).slice(2).replace(/-/g, '')}-${r.id.replace(/^[a-z]-/, '').slice(0, 4).toUpperCase()}`;
const gotOf = (l, st) => (l.got != null ? l.got : st === 'done' ? l.qty : null), offOf = (l, st) => { const g = gotOf(l, st); return g == null ? 0 : g - l.qty; };
let XF = ''; // lọc phiếu chuyển: '' tất cả, sent, diff, sale (giữa hai công ty), log (nhật ký điều chỉnh kho)
function vXfers() {
  acts(...(can(user, 'purchase') ? [['kt', L('Chuyển kho')]] : [])); pickedStore(); const pr = can(user, 'stock');
  show(['/kho', `/kho/xfers?${spanQ()}`, ...(pr ? [`/prs?kind=supply&${spanQ()}`] : []), ...(XF === 'log' ? [`/kho/fixes?${spanQ()}`] : [])], (k, { rows }, a3, a4) => {
    const prs = pr ? a3.rows : [], fixes = XF === 'log' ? (pr ? a4 : a3).rows : [];
    K = k; const l0 = rows.filter((r) => !SH || r.src === SH || r.dst === SH), n = (f) => l0.filter(f).length, l = l0.filter((r) => !XF || (XF === 'sale' ? r.kind === 'sale' : r.st === XF)), sum = (x) => x.reduce((t, r) => t + (r.total || 0), 0), sale = l0.filter((r) => r.kind === 'sale'), money$ = seeCost();
    const asks = prs.filter((r) => r.st === 'open' && (!SH || r.store === SH || depotFor(r.store)?.id === SH)), askL = (x) => x.map((y) => `${kIng(y.ing)?.name || '?'} ${qtyText(y.qty, y.ing)}`).join(', ');
    const askBox = asks.length ? `<h3>${L('Cửa hàng xin hàng')} · ${asks.length}</h3>${grid([[L('Ngày '), 'k'], [L('Cửa hàng '), ''], [L('Hàng'), 'w2'], [L('Cần trước'), 'nw'], [L('Người gửi'), '']], asks.map((r) => ({ attr: `data-ask="${esc(r.id)}"`, c: [dm2(r.day), esc(shopOf(r.store)), esc(askL(r.lines)), r.need ? dm2(r.need) : '', esc(r.by)] })), '', 'sm')}` : '';
    const F = [['', L('Tất cả')], ['sent', L('Đang giao ({0})', n((r) => r.st === 'sent'))], ['diff', L('Nhận lệch ({0})', n((r) => r.st === 'diff'))], ['sale', L('Giữa hai công ty ({0})', sale.length)], ['log', L('Nhật ký điều chỉnh')]];
    const list = XF === 'log' ? grid([[L('Giờ'), 'nw'], [L('Phiếu'), ''], [L('Đến'), ''], [L('Hàng'), 'k'], [L('Số gửi'), 'n'], [L('Số nhận'), 'n'], [L('Kho điều chỉnh'), 'n'], [L('Lý do'), ''], [L('Người bấm'), '']], fixes.filter((r) => !SH || r.src === SH || r.dst === SH).map((r) => ({ c: [when(r.at), docNo('CK', { id: r.xfer, day: rows.find((x) => x.id === r.xfer)?.day, at: r.at }), esc(shopOf(r.dst)), esc(kIng(r.ing)?.name || '?'), qtyText(r.sent, r.ing), qtyText(r.got, r.ing), `<b>${r.diff > 0 ? '+' : ''}${qtyText(r.diff, r.ing)}</b>`, esc(L(r.why)) + (r.note ? `<br><span class="mut">${esc(r.note)}</span>` : ''), esc(r.by)] })), L('Chưa có lần điều chỉnh nào'))
      : grid([[L('Phiếu'), 'k'], [L('Ngày '), 'nw'], [L('Từ'), ''], [L('Đến'), ''], [L('Hàng'), 'w2'], [L('Trạng thái'), ''], ...(money$ ? [[L('Thành tiền'), 'n v']] : []), [L('Người gửi'), ''], [L('Người nhận'), '']], l.map((r) => ({ attr: `data-xf="${esc(r.id)}"`, c: [docNo('CK', r), dm2(r.day), esc(shopOf(r.src)), esc(shopOf(r.dst)), esc(r.lines.map((x) => `${kIng(x.ing)?.name || '?'} ${qtyText(gotOf(x, r.st) ?? x.qty, x.ing)}`).join(', ')), pill(L(XST[r.st]?.[0] || r.st), XST[r.st]?.[1] || ''), ...(money$ ? [money(r.total)] : []), esc(r.by), esc(r.got_by || '')] })), L('Chưa có phiếu chuyển kho nào'));
    $('#sv').innerHTML = `${topBar(spanBar())}${askBox}${money$ ? `<div class="kpis svk"><div class="kpi on"><span>${L('Chuyển nội bộ')}</span><b>${money(sum(l0.filter((r) => r.kind === 'move')))}</b><small>${L('{0} phiếu', l0.length - sale.length)}</small></div><div class="kpi"><span>${L('Bán cho công ty khác')}</span><b>${money(sum(sale))}</b><small>${L('{0} phiếu', sale.length)}${sale.some((r) => r.inv && (r.paid || 0) < r.total) ? ' · ' + L('còn nợ {0}', money(sale.filter((r) => r.inv).reduce((t, r) => t + r.total - (r.paid || 0), 0))) : ''}</small></div></div>` : ''}<div class="bar flt"><nav class="pick">${F.map(([k2, t]) => `<button class="btn sm" data-xk="${k2}" aria-pressed="${k2 === XF}">${t}</button>`).join('')}</nav></div>${list}`;
    wire(vXfers); each('xk', (f) => { XF = f; vXfers(); }); if ($('#kt')) $('#kt').onclick = () => moveForm('transfer');
    each('ask', (i) => { const r = byId(asks, i); const pop = popup({ title: `${L('Xin hàng')} · ${shopOf(r.store)} · ${dm2(r.day)}`, body: `<p class="mut">${[r.need ? L('cần trước {0}', dm2(r.need)) : '', L('bởi {0}', r.by), r.note].filter(Boolean).map(esc).join(' · ')}</p><div class="list">${r.lines.map((x) => `<div class="row"><span class="g">${esc(kIng(x.ing)?.name || '?')}</span><span class="num">${qtyText(x.qty, x.ing)}</span></div>`).join('')}</div>`,
      buttons: can(user, 'purchase') ? [{ label: L('Từ chối'), cls: 'bad', act: async () => { await api('POST', '/prs/' + r.id, { act: 'no' }); pop.close(); vXfers(); } }, { label: L('Xuất kho'), cls: 'main', act: () => { pop.close(); moveForm('transfer', { pr: r.id, from: depotFor(r.store)?.id, to: r.store, lines: r.lines }); } }] : [] }); });
    each('xf', (i) => xferPop(byId(l, i), vXfers));
  });
}
// Một phiếu chuyển: luôn đủ Số gửi · Số nhận · Lệch. Quán chưa nhận thì nhận hoặc huỷ được; nhận lệch thì kho xác nhận theo số quán nhận
function xferPop(r, after) {
  const m$ = seeCost(), T = (g, x) => (r.kind === 'sale' ? x.price : x.cost) * g, again = (pop) => { pop.close(); after(); };
  const pop = popup({ big: true, title: `${docNo('CK', r)} · ${shopOf(r.src)} → ${shopOf(r.dst)}`, body: `<p>${pill(L(XST[r.st]?.[0] || r.st), XST[r.st]?.[1] || '')} <span class="mut">${m$ ? (r.kind === 'sale' ? L('Bán cho công ty khác, giá vốn + {0}%', r.markup) : L('Chuyển nội bộ theo giá vốn')) : ''}${r.note ? ' · ' + esc(r.note) : ''}</span></p><p class="mut">${L('Gửi')}: ${when(r.at)} · ${esc(r.by)}${r.got_at ? `<br>${L('Nhận ').trim()}: ${when(r.got_at)} · ${esc(r.got_by)}` : ''}${r.fix_at ? `<br>${L('Kho xác nhận số thực nhận')}: ${when(r.fix_at)} · ${esc(r.fix_by)}` : ''}</p>${grid([[L('Nguyên liệu'), 'k'], [L('Số gửi'), 'n'], [L('Số nhận'), 'n'], [L('Lệch'), 'n'], ...(m$ ? [[r.kind === 'sale' ? L('Giá bán') : L('Giá vốn'), 'n'], [L('Thành tiền'), 'n v']] : [])], r.lines.map((x) => { const g = gotOf(x, r.st), d = offOf(x, r.st); return { c: [esc(kIng(x.ing)?.name || '?'), qtyText(x.qty, x.ing), g == null ? none : qtyText(g, x.ing), Math.abs(d) < 1e-9 ? none : `<span class="warnt">${d > 0 ? '+' : ''}${numOf(d, 4)}${x.why ? ' · ' + esc(L(x.why)) : ''}</span>`, ...(m$ ? [money(RR((r.kind === 'sale' ? x.price : x.cost) * 100) / 100), money(RR(T(g ?? x.qty, x)))] : [])] }; }), '', 'sm')}${r.st === 'diff' ? `<p class="warnt">${L('Kho chưa xác nhận: sổ của kho đang lệch với số quán thực nhận.')}</p>` : ''}`,
    buttons: [{ label: L('In biên bản'), act: () => xferPrint(r) }, ...(r.st === 'sent' && can(user, 'purchase') ? [{ label: L('Huỷ phiếu'), cls: 'bad', act: () => { pop.close(); ask(L('Huỷ phiếu chuyển này?'), L('Quán chưa nhận nên hàng cộng lại kho gửi.'), L('Huỷ phiếu'), async () => { await api('DELETE', '/kho/xfers/' + r.id); toast(L('Đã huỷ phiếu')); after(); }); } }] : []),
      ...(r.st === 'sent' && can(user, 'receive') ? [{ label: L('Quán nhận hàng'), cls: 'main', act: async () => { const x = (await recvList()).find((y) => y.id === r.id); if (!x) throw new Error(L('Phiếu này đã nhận rồi')); pop.close(); recvPop(x, after); } }] : []),
      ...(r.st === 'diff' && can(user, 'transfer_fix') ? [{ label: L('Xác nhận số thực nhận'), cls: 'main', act: () => { pop.close(); const p = popup({ title: L('Xác nhận số thực nhận'), body: `<p>${L('Số quán nhận là số đúng. Kho {0} điều chỉnh theo:', esc(shopOf(r.src)))}</p><div class="list">${r.lines.filter((x) => Math.abs(offOf(x, r.st)) > 1e-9).map((x) => `<div class="row"><span class="g">${esc(kIng(x.ing)?.name || '?')}</span><b class="num">${x.qty > x.got ? '+' : ''}${qtyText(x.qty - x.got, x.ing)}</b></div>`).join('')}</div>${field(L('Ghi chú'), 'note', '', 'maxlength="200"')}`, buttons: [{ label: L('Xác nhận'), cls: 'main', act: async () => { await api('POST', '/kho/xfix/' + r.id, { note: val(p.main, 'note') }); toast(L('Đã điều chỉnh kho')); again(p); } }] }); } }] : [])] });
}
// Biên bản giao nhận: tên hàng và số lượng, không có giá. Khác công ty thì ghi tên hai công ty
function xferPrint(r) {
  const co = (s) => { const st = byId(D.stores, s), c = byId(D.companies || [], st?.company) || byId(D.cos || [], st?.company); return `<b>${esc(c?.legal || c?.name || '')}</b><br>${esc(st?.full || st?.name || '')}${st?.address ? `<br>${esc(st.address)}` : ''}${c?.tax ? `<br>MST: ${esc(c.tax)}` : ''}`; };
  paperPrint(`<h1>BIÊN BẢN GIAO NHẬN HÀNG</h1><p style="text-align:center">Số ${docNo('CK', r)}</p><div class="two"><div>Bên giao:<br>${co(r.src)}<br>Giờ gửi: ${when(r.at)}</div><div>Bên nhận:<br>${co(r.dst)}<br>Giờ nhận: ${r.got_at ? when(r.got_at) : '……………………'}</div></div><table><tr><th>STT</th><th>Mã</th><th>Tên hàng</th><th>ĐVT</th><th class="n">Số gửi</th><th class="n">Số nhận</th><th class="n">Lệch</th></tr>${r.lines.map((x, k) => { const i = kIng(x.ing), g = gotOf(x, r.st), d = offOf(x, r.st); return `<tr><td>${k + 1}</td><td>${esc(i?.code || '')}</td><td>${esc(i?.name || '?')}</td><td>${esc(i?.unit || '')}</td><td class="n">${numOf(x.qty, 4)}</td><td class="n">${g == null ? '' : numOf(g, 4)}</td><td class="n">${Math.abs(d) > 1e-9 ? numOf(d, 4) + (x.why ? ' (' + esc(x.why) + ')' : '') : ''}</td></tr>`; }).join('')}</table>${r.note ? `<p>Ghi chú: ${esc(r.note)}</p>` : ''}<div class="two sg"><div>Người giao<br>(ký, ghi rõ họ tên)<br><br><br><br>${esc(r.by)}</div><div>Người nhận<br>(ký, ghi rõ họ tên)<br><br><br><br>${esc(r.got_by || '')}</div></div>`);
}
// Khoá kỳ: khoá tới hết một tháng đã qua. Phát sinh của tháng đã khoá ghi vào hiện tại
function lockPop(after) {
  const now = day().slice(0, 7), prev = new Date(Date.UTC(+now.slice(0, 4), +now.slice(5) - 2, 1)).toISOString().slice(0, 7);
  const pop = popup({ title: L('Khoá kỳ'), body: `<p>${K.lock ? L('Đang khoá tới hết tháng {0}.', K.lock.slice(5) + '/' + K.lock.slice(0, 4)) : L('Chưa khoá tháng nào.')}</p>${field(L('Khoá tới hết tháng'), 'm', K.lock || prev, `type="month" max="${prev}"`)}<p class="mut">${L('Tháng đã khoá không nhận dòng kho mới, không duyệt thêm phiếu đếm. Hủy bill cũ thì ghi trả kho vào hôm nay.')}</p>`, buttons: [...(K.lock ? [{ label: L('Mở khoá'), cls: 'bad', act: async () => { await api('POST', '/kho/lock', { month: '' }); pop.close(); toast(L('Đã mở khoá')); after(); } }] : []), { label: L('Khoá'), cls: 'main', act: async () => { await api('POST', '/kho/lock', { month: val(pop.main, 'm') }); pop.close(); toast(L('Đã khoá kỳ')); after(); } }] });
}
// Truy vết một mã: các dòng sổ 14 ngày gần nhất
async function trace(i) {
  const t = day(), f = new Date(Date.now() - 13 * 864e5 + 7 * 36e5).toISOString().slice(0, 10), { rows } = await api('GET', `/kho/ledger?from=${f}&to=${t}&ing=${i}${SH ? '&store=' + SH : ''}`);
  popup({ big: true, cls: 'wide', title: L('Truy vết: {0}', kIng(i).name), body: `<p class="mut">${L('14 ngày gần nhất. Bấm số bill để xem ở Đơn hàng.')}</p>${grid([[L('Giờ'), ''], [L('Cửa hàng'), 'lo'], [L('Loại'), ''], [L('Số lượng'), 'n'], [L('Nguồn'), 'w']], rows.map((r) => ({ c: [when(r.at), esc(shopOf(r.store)), L(LEDGER_NAME[r.kind] || r.kind) + (r.rev ? ' · ' + L('đảo') : r.src === 'xfix' ? ' · ' + L('điều chỉnh lệch') : ''), qtyText(r.qty, i), esc(r.no ? '#' + String(r.no).padStart(3, '0') : r.label ? '#' + r.label : r.note || r.by || '')] })), L('Không có dòng nào'))}`, buttons: [] });
}
// Hủy / test / nội bộ theo mã, hoặc chuyển giữa các quán
const depotOf = () => D.stores.find((s) => s.depot && s.active);
function moveForm(kind, pre) {
  const tr = kind === 'transfer', l = K.ings.filter((i) => !i.gone && (i.kind !== 'prep' || i.stocked));
  const pop = popup({ big: true, title: tr ? L('Chuyển kho') : L('Ghi hủy / test / nội bộ'), body: fg(`${tr ? `${select(L('Kho gửi'), 'store', depotsAll().length ? depotsAll().map((s) => [s.id, s.name]) : storeOpts(), pre?.from || depotOf()?.id || SH)}${select(L('Cửa hàng nhận'), 'to', D.stores.filter((s) => s.active && !s.depot).map((s) => [s.id, s.name]), pre?.to || (byId(D.stores, SH)?.depot ? '' : SH) || D.stores.find((s) => s.active && !s.depot)?.id)}` : `${select(L('Cửa hàng'), 'store', storeOpts(), SH)}${select(L('Loại'), 'kind', [['waste', L('Hủy')], ['test', L('Test')], ['internal', L('Nội bộ')]])}`}<div class="rl" id="ml" style="--n:2"></div><button class="btn sm" id="ma">${L('Thêm dòng')}</button>${wide(field(tr ? L('Ghi chú') : L('Lý do'), 'note', '', 'maxlength="200"'))}`), buttons: [{ label: tr ? L('Gửi hàng') : L('Lưu'), cls: 'main', act: async () => {
    const rows = [...$('#ml', pop.main).children].map((d) => ({ ing: $('[data-g]', d).value, qty: dec($('[data-q]', d).value), unit: $('[data-u]', d).value })).filter((r) => r.ing || r.qty);
    if (!rows.length || rows.some((r) => !r.ing || !(r.qty > 0))) throw new Error(L('Dòng thiếu mã hoặc số lượng'));
    const r = await api('POST', '/kho/move', { kind: tr ? 'transfer' : val(pop.main, 'kind'), store: val(pop.main, 'store'), to: val(pop.main, 'to'), note: val(pop.main, 'note'), rows, pr: pre?.pr || '' }); pop.close(); toast(tr ? L('Đã gửi, chờ quán nhận') : L('Đã ghi')); (tab === 'xfers' ? vXfers : vStock2)(); } }] });
  if (tr) { const hint = () => { const a = byId(D.stores, val(pop.main, 'store')), z = byId(D.stores, val(pop.main, 'to')), el = $('#xh', pop.main); if (!el) return; el.textContent = a && z && a.company && z.company && a.company !== z.company ? L('Khác công ty: {0} bán cho {1} theo giá vốn + {2}%, hoá đơn mua lập khi quán nhận hàng.', coName(a.company), coName(z.company), z.markup ?? D.cfg?.xfer_markup ?? 0) : L('Cùng công ty: chuyển nội bộ theo giá vốn.'); }; $('#ml', pop.main).insertAdjacentHTML('beforebegin', '<p class="mut" id="xh"></p>'); ['store', 'to'].forEach((k) => ($(`[name=${k}]`, pop.main).onchange = hint)); hint(); }
  const add = (r) => { const d = document.createElement('div'); d.className = 'rr'; d.innerHTML = `<select data-g aria-label="${L('Mã')}">${opts([['', L('Chọn mã')], ...l.map((i) => [i.id, `${i.code ? i.code + ' · ' : ''}${i.name}`])], r?.ing)}</select><input data-q inputmode="decimal" aria-label="${L('Số lượng')}" placeholder="${L('Số lượng')}" value="${r?.qty ? numOf(r.qty) : ''}"><select data-u aria-label="${L('Đơn vị')}"></select><button type="button" class="x" aria-label="${L('Xóa dòng')}">×</button>`; const g = $('[data-g]', d); g.onchange = () => ($('[data-u]', d).innerHTML = opts(kUnits(g.value))); if (r?.ing) { $('[data-u]', d).innerHTML = opts(kUnits(r.ing)); $('[data-u]', d).value = kIng(r.ing)?.unit || ''; } $('button', d).onclick = () => d.remove(); $('#ml', pop.main).append(d); };
  (pre?.lines?.length ? pre.lines : [null]).forEach(add); $('#ma', pop.main).onclick = () => add();
}

// ---- Kiểm kê: phiếu đếm theo quán. Ô trống = chưa đếm, khác số 0. Duyệt mới ghi điều chỉnh ----
const SCOPE = { daily: 'Hằng ngày', full: 'Cuối tháng', open: 'Tồn đầu kỳ' };
let KCV = ''; // '' phiếu đếm, adj: báo cáo điều chỉnh
function vCounts() {
  acts(...(can(user, 'count') ? [['kc', L('Phiếu đếm mới')]] : []), ...(can(user, 'adjust') ? [['ktpl', L('Mã cần đếm')], ['kwhy', L('Nguyên nhân lệch')]] : []), ...(can(user, 'period') ? [['klk', L('Khoá kỳ')]] : [])); pickedStore();
  const seg = `<nav class="seg">${[['', L('Phiếu đếm')], ['adj', L('Báo cáo điều chỉnh')]].map(([k2, t]) => `<button data-kcv="${k2}" class="${k2 === KCV ? 'on' : ''}">${t}</button>`).join('')}</nav>`;
  show(['/kho', KCV ? `/kho/adjusts?${spanQ()}` : '/kho/counts'], (k, { rows }) => {
    K = k; const l = rows.filter((c) => !SH || c.store === SH), $$ = seeCost();
    if (KCV) {
      const amt = (r) => (r.qty - r.book) * (r.cost || 0), up = l.filter((r) => r.qty > r.book), dn = l.filter((r) => r.qty < r.book), S = (x) => Math.abs(RR(x.reduce((n, r) => n + amt(r), 0)));
      $('#sv').innerHTML = `${topBar(seg + spanBar(`<button class="btn sm" id="xo">${L('Tải CSV')}</button>`))}${$$ ? `<div class="kpis svk"><div class="kpi"><span>${L('Nhập kiểm kê (thừa)')}</span><b>${money(S(up))}</b><small>${L('{0} dòng', up.length)}</small></div><div class="kpi"><span>${L('Xuất kiểm kê (thiếu)')}</span><b>${money(S(dn))}</b><small>${L('{0} dòng', dn.length)}</small></div></div>` : ''}${grid([[L('Giờ đếm'), 'nw'], [L('Cửa hàng'), ''], [L('Mã'), 'k'], [L('Sổ'), 'n'], [L('Đếm'), 'n'], [L('Lệch'), 'n'], ...($$ ? [[L('Đơn giá'), 'n'], [L('Tiền'), 'n v']] : []), [L('Nguyên nhân'), ''], [L('Người duyệt'), '']], l.map((r) => ({ c: [when(r.at), esc(shopOf(r.store)), esc(kIng(r.ing)?.name || '?'), numOf(r.book, 4), numOf(r.qty, 4), `<span class="${r.qty < r.book ? 'warnt' : ''}">${r.qty > r.book ? '+' : ''}${qtyText(r.qty - r.book, r.ing)}</span>`, ...($$ ? [r.cost == null ? pill(L('Thiếu giá'), 'warn') : money(RR(r.cost * 100) / 100), money(RR(amt(r)))] : []), esc(L(r.why || '')), `${esc(r.ok_by || '')}${r.ok_at ? `<br><span class="mut">${when(r.ok_at)}</span>` : ''}`] })), L('Không có dòng điều chỉnh nào'))}`;
      $('#xo').onclick = () => downloadCsv('dieu-chinh-kiem-ke.csv', [['Giờ đếm', 'Cửa hàng', 'Mã', 'Tên', 'Đơn vị', 'Loại', 'Số sổ', 'Số đếm', 'Lệch', ...($$ ? ['Đơn giá', 'Tiền'] : []), 'Nguyên nhân', 'Người duyệt', 'Giờ duyệt'], ...l.map((r) => [when(r.at), shopOf(r.store), kIng(r.ing)?.code || '', kIng(r.ing)?.name || '', kIng(r.ing)?.unit || '', r.qty > r.book ? 'Nhập kiểm kê' : 'Xuất kiểm kê', r.book, r.qty, RR((r.qty - r.book) * 1e4) / 1e4, ...($$ ? [r.cost ?? '', RR(amt(r))] : []), r.why || '', r.ok_by || '', r.ok_at ? when(r.ok_at) : ''])]);
    } else $('#sv').innerHTML = `${topBar(seg)}${grid([[L('Giờ đếm'), ''], [L('Cửa hàng'), ''], [L('Loại'), 'lo'], [L('Đã đếm'), 'n'], [L('Chờ duyệt'), 'n'], [L('Người đếm'), 'lo'], [L('Trạng thái'), '']], l.map((c) => ({ attr: `data-ci="${esc(c.id)}"`, c: [when(c.at), esc(shopOf(c.store)), L(SCOPE[c.scope] || c.scope), `${c.lines.filter((x) => x.qty != null).length}/${c.lines.length}`, c.st === 'done' ? none : c.lines.filter((x) => x.qty != null && !x.ok).length, esc(c.by), c.st === 'done' ? pill(L('Đã duyệt'), 'ok') : c.lines.some((x) => x.ok) ? pill(L('Duyệt một phần'), 'warn') : pill(L('Chờ duyệt'), 'warn')] })), L('Chưa có phiếu đếm'))}`;
    wire(vCounts); each('kcv', (v) => { KCV = v; vCounts(); }); each('ci', (i) => countForm(l.find((c) => c.id === i)));
    if ($('#kc')) $('#kc').onclick = () => startCount(); if ($('#ktpl')) $('#ktpl').onclick = () => tplPop(); if ($('#kwhy')) $('#kwhy').onclick = () => whyPop(); if ($('#klk')) $('#klk').onclick = () => lockPop(vCounts);
  });
}
const countable = () => groupSort(K.ings.filter((i) => !i.gone && (i.kind !== 'prep' || i.stocked)));
// Danh sách mã cần đếm của từng nơi, hằng ngày và cuối tháng. Chọn hết hoặc bỏ hết là đếm mọi mã
function tplPop() {
  const l = countable(), pop = popup({ big: true, title: L('Mã cần đếm'), body: fg(`${select(L('Cửa hàng'), 'store', storeOpts(), SH || myStores()[0]?.id)}${select(L('Loại'), 'scope', [['daily', L('Hằng ngày')], ['full', L('Cuối tháng')]])}${wide(findBox('tq', L('Tìm mã'), L('Tên hoặc mã')))}${wide('<p class="mut" id="tn"></p><div class="list" id="tl"></div>')}`), buttons: [{ label: L('Đếm mọi mã'), act: async () => { await api('PUT', '/kho/tpl/' + val(m, 'store'), { scope: val(m, 'scope'), ings: [] }); K = await api('GET', '/kho'); draw2(); toast(L('Đã lưu')); } }, { label: L('Lưu'), cls: 'main', act: async () => { const on = [...m.querySelectorAll('[data-tp]:checked')].map((e) => e.dataset.tp); if (!on.length) throw new Error(L('Chọn ít nhất một mã')); await api('PUT', '/kho/tpl/' + val(m, 'store'), { scope: val(m, 'scope'), ings: on.length === l.length ? [] : on }); pop.close(); toast(L('Đã lưu')); vCounts(); } }] }), m = pop.main;
  const num2 = () => { $('#tn', m).textContent = L('Đã chọn {0}/{1} mã', m.querySelectorAll('[data-tp]:checked').length, l.length); };
  const draw2 = () => { const t = K.tpls.find((x) => x.store === val(m, 'store') && x.scope === val(m, 'scope'))?.ings; let cur; $('#tl', m).innerHTML = l.map((i) => { const g = grpOf(i)?.name || L('Chưa xếp nhóm'), h = g !== cur ? `<p class="lab cgh">${esc(g)}</p>` : ''; cur = g; return `${h}<label class="chk" data-n="${esc(plain(i.code + ' ' + i.name))}"><input type="checkbox" data-tp="${esc(i.id)}" ${!t || t.includes(i.id) ? 'checked' : ''}>${esc(i.code ? i.code + ' · ' : '')}${esc(i.name)}</label>`; }).join(''); m.querySelectorAll('[data-tp]').forEach((e) => (e.onchange = num2)); num2(); };
  $('[name=store]', m).onchange = $('[name=scope]', m).onchange = draw2; $('#tq', m).oninput = (e) => { m.querySelectorAll('#tl .chk').forEach((x) => (x.hidden = !hit(x.dataset.n, e.target.value))); m.querySelectorAll('#tl .cgh').forEach((x) => (x.hidden = !!e.target.value)); }; draw2();
}
const WHY_FIX = ['Đếm sai', 'Ghi sai phiếu', 'Quên ghi phiếu'];
function whyPop() {
  const pop = popup({ title: L('Nguyên nhân lệch'), body: `<label class="f"><span>${L('Mỗi dòng một nguyên nhân')}</span><textarea name="w" rows="6" maxlength="600">${esc(K.whys.filter((w) => !WHY_FIX.includes(w)).join('\n'))}</textarea></label><p class="mut">${L('"Đếm sai", "Ghi sai phiếu", "Quên ghi phiếu" luôn có sẵn, vì máy xử lý riêng ba loại này.')}</p>`, buttons: [{ label: L('Lưu'), cls: 'main', act: async () => { const l = $('[name=w]', pop.main).value.split('\n').map((x) => x.trim()).filter(Boolean); if (!l.length) throw new Error(L('Nhập ít nhất một nguyên nhân')); await api('PUT', '/kho/whys', { list: l }); pop.close(); toast(L('Đã lưu')); vCounts(); } }] });
}
function startCount() {
  const pop = popup({ title: L('Phiếu đếm mới'), body: `${select(L('Cửa hàng'), 'store', storeOpts(), SH || myStores()[0]?.id)}${select(L('Loại'), 'scope', [['daily', L('Hằng ngày')], ['full', L('Cuối tháng')], ...(can(user, 'adjust') ? [['open', L('Tồn đầu kỳ (kèm đơn giá)')]] : [])])}${field(L('Giờ đếm'), 'at', '', 'type="datetime-local"')}<p class="mut">${L('Để trống giờ đếm là lấy giờ bây giờ.')}</p>`, buttons: [{ label: L('Bắt đầu đếm'), cls: 'main', act: async () => {
    const id2 = uid(), f = val(pop.main, 'at'), st = val(pop.main, 'store'), sc = val(pop.main, 'scope'), t = K.tpls.find((x) => x.store === st && x.scope === sc)?.ings, l = countable().filter((i) => !t || t.includes(i.id));
    await api('PUT', '/kho/count/' + id2, { store: st, scope: sc, at: f ? new Date(f).getTime() : 0, lines: l.map((i) => ({ ing: i.id, qty: null })) });
    pop.close(); const { rows } = await api('GET', '/kho/counts'); countForm(rows.find((c) => c.id === id2)); } }] });
}
// Màn hình đếm và duyệt: ô "nguyên" theo đơn vị mua + ô "lẻ" theo đơn vị kho. Mã lệch thì chọn nguyên nhân, tick dòng nào duyệt dòng đó. Phiếu tồn đầu kỳ có thêm ô đơn giá
function countForm(c) {
  const open = c.st === 'open', okAll = open && can(user, 'adjust'), see = c.lines.some((x) => x.book !== undefined), first = c.scope === 'open', whys = first ? [] : K.whys, unitOf = (i) => K.units.find((x) => x.ing === i.id);
  const pop = popup({ big: true, cls: 'wide', title: `${first ? L('Tồn đầu kỳ') : L('Kiểm kê')} · ${shopOf(c.store)} · ${when(c.at)}`, body: `${field(L('Tìm mã'), 'q', '', 'autocomplete="off"')}<p class="mut" id="cn"></p>${okAll ? `<div class="bar"><button type="button" class="btn sm" id="cka">${L('Chọn mọi dòng đã đếm')}</button> <button type="button" class="btn sm" id="cko">${L('Chỉ xem dòng lệch')}</button></div>` : ''}<div id="cg"></div>`, buttons: [...(open && !c.lines.some((x) => x.ok) && can(user, 'count') ? [{ label: L('Xoá phiếu'), cls: 'bad', act: () => { pop.close(); ask(L('Xoá phiếu đếm này?'), L('Số đã đếm sẽ mất. Tồn kho không đổi.'), L('Xoá'), async () => { await api('DELETE', '/kho/count/' + c.id); vCounts(); }); } }] : []), ...(open && can(user, 'count') ? [{ label: L('Lưu số đếm'), act: () => saveC(false) }] : []), ...(okAll ? [{ label: L('Duyệt dòng đã chọn'), cls: 'main', act: () => saveC(true) }] : []), ...(!open ? [{ label: L('Đóng'), cls: 'main', act: () => pop.close() }] : [])] });
  const m = pop.main, line = (l) => {
    const i = kIng(l.ing); if (!i) return ''; const u = unitOf(i), whole = u && l.qty != null ? Math.floor(l.qty / u.factor + 1e-9) : '', loose = l.qty != null ? (u ? l.qty - whole * u.factor : l.qty) : '', dis = open && !l.ok ? '' : 'disabled';
    return `<div class="rv1" data-cl="${esc(i.id)}" data-n="${esc(plain(i.code + ' ' + i.name))}">${okAll ? `<input type="checkbox" data-ck aria-label="${L('Duyệt')}: ${esc(i.name)}" ${l.ok ? 'checked disabled' : ''}>` : ''}<span><b>${esc(i.name)}</b><small class="mut">${esc(i.code || '')}${l.ok ? ' ' + pill(L('Đã duyệt'), 'ok') : ''} <i data-cv></i></small></span>${u ? `<label><input data-w inputmode="decimal" aria-label="${esc(u.unit)}" value="${whole === '' ? '' : numOf(whole, 4)}" ${dis}><em>${esc(u.unit)}</em></label>` : ''}<label><input data-l inputmode="decimal" aria-label="${esc(i.unit)}" value="${loose === '' ? '' : numOf(loose, 4)}" ${dis}><em>${esc(i.unit)}</em></label>${first ? `<label><input class="pr" data-p inputmode="numeric" aria-label="${L('Đơn giá')}/${esc(u?.unit || i.unit)}" placeholder="${L('Đơn giá')}" value="${l.price ? vnd(RR(l.price * (u?.factor || 1))) : ''}" ${dis}><em>đ/${esc(u?.unit || i.unit)}</em></label>` : ''}${see ? `<p class="num" data-df></p>${first ? '' : l.ok ? `<span>${esc(L(l.why || ''))}</span>` : `<select data-y aria-label="${L('Nguyên nhân')}" hidden>${opts([['', L('Nguyên nhân…')], ...[...new Set([...whys, ...(l.why ? [l.why] : [])])].map((w) => [w, L(w)]), ['+', L('Khác (gõ thêm)')]], l.why || '')}</select>`}` : ''}</div>`;
  };
  { const lines = groupSort(c.lines.map((l) => ({ ...kIng(l.ing), l })).filter((x) => x.id)); let cur; $('#cg', m).innerHTML = `<div class="rcv">${lines.map((x) => { const g = grpOf(x)?.name || L('Chưa xếp nhóm'), h = g !== cur ? `<p class="lab cgh">${esc(g)}</p>` : ''; cur = g; return h + line(x.l); }).join('')}</div>`; }
  const by = new Map(c.lines.map((l) => [l.ing, l])), rows = [...m.querySelectorAll('[data-cl]')];
  const val2 = (d) => { const i = kIng(d.dataset.cl), u = unitOf(i), w = $('[data-w]', d)?.value.trim(), lo = $('[data-l]', d).value.trim(); if (!w && !lo) return null; const q = (w ? dec(w) * (u?.factor || 1) : 0) + (lo ? dec(lo) : 0); if (!(q >= 0)) throw new Error(`${i.name}?`); return { q, raw: [w && `${w} ${u.unit}`, lo && `${lo} ${i.unit}`].filter(Boolean).join(' + ') }; };
  const paint = (d) => { const i = kIng(d.dataset.cl), l = by.get(i.id); let v; try { v = val2(d); } catch { $('[data-cv]', d).textContent = '?'; return; } $('[data-cv]', d).textContent = v == null ? L('chưa đếm') : `= ${numOf(v.q, 4)} ${i.unit}`;
    if (!see) return; const df = v == null || l.book == null ? 0 : v.q - l.book, p = l.cost ?? priceAtS(i.id, c.store), off = Math.abs(df) > 1e-9; d.dataset.off = off ? 1 : ''; const e = $('[data-df]', d); e.className = 'num' + (df < -1e-9 ? ' warnt' : ''); e.textContent = l.book == null ? '' : L('sổ {0}', numOf(l.book, 4)) + (off ? ` · ${df > 0 ? '+' : ''}${numOf(df, 4)}${seeCost() && p != null && !first ? ' · ' + money(RR(df * p)) : ''}` : ''); const y = $('[data-y]', d); if (y) (y.closest('.fsel') || y).hidden = y.hidden = !off; };
  const count = () => { const n = rows.filter((d) => { try { return val2(d) != null; } catch { return true; } }).length; $('#cn', m).textContent = L('Đã đếm {0}/{1} mã, còn {2}', n, c.lines.length, c.lines.length - n); };
  rows.forEach((d) => { paint(d); d.querySelectorAll('[data-w],[data-l]').forEach((e) => (e.oninput = () => { paint(d); count(); })); const y = $('[data-y]', d); if (y) y.onchange = () => { if (y.value !== '+') return; y.value = ''; const p = popup({ title: L('Nguyên nhân'), body: field(L('Nguyên nhân'), 'w', '', 'maxlength="60"'), buttons: [{ label: L('Chọn'), cls: 'main', act: () => { const w = val(p.main, 'w').trim(); if (!w) throw new Error(L('Nhập nguyên nhân')); y.insertAdjacentHTML('beforeend', `<option value="${esc(w)}">${esc(w)}</option>`); y.value = w; y.dispatchEvent(new Event('change')); p.close(); } }] }); }; });
  let only = false; const filt = () => { const q2 = val(m, 'q'); rows.forEach((d) => (d.hidden = !hit(d.dataset.n, q2) || (only && !d.dataset.off))); m.querySelectorAll('.cgh').forEach((h) => (h.hidden = !!q2 || only)); };
  $('[name=q]', m).oninput = filt; if ($('#cko', m)) { $('#cko', m).onclick = (e) => { only = !only; e.target.setAttribute('aria-pressed', only); filt(); }; $('#cka', m).onclick = () => { const l = rows.filter((d) => !d.hidden && !$('[data-ck]', d).disabled && val2(d) != null), all = l.every((d) => $('[data-ck]', d).checked); l.forEach((d) => ($('[data-ck]', d).checked = !all)); }; }
  count();
  async function saveC(approve) {
    const lines = rows.filter((d) => !$('[data-l]', d).disabled).map((d) => { const v = val2(d), i = kIng(d.dataset.cl), l = by.get(i.id), pr = first ? parseMoney($('[data-p]', d).value || '0') / (unitOf(i)?.factor || 1) : 0, why = d.dataset.off ? $('[data-y]', d)?.value || '' : ''; return { ing: i.id, qty: v ? v.q : null, raw: v?.raw || '', why, price: pr || null, dirty: (v ? v.q : null) !== l.qty || why !== (l.why || '') || (first && (pr || null) !== (l.price || null)) }; });
    const picked = approve ? rows.filter((d) => { const k = $('[data-ck]', d); return k.checked && !k.disabled; }).map((d) => d.dataset.cl) : []; if (approve && !picked.length) throw new Error(L('Tick dòng cần duyệt trước'));
    const send = lines.filter((l) => l.dirty).map(({ dirty, ...l }) => l); if (send.length && can(user, 'count')) await api('PUT', '/kho/count/' + c.id, { lines: send }); send.forEach((l) => Object.assign(by.get(l.ing), l));
    if (!approve) { toast(L('Đã lưu')); pop.close(); return vCounts(); }
    const left = rows.filter((d) => !by.get(d.dataset.cl).ok && !picked.includes(d.dataset.cl)).length, b = { ings: picked, close: !left }, done = (r) => { toast(r.back ? L('Đã duyệt {0} mã, trả {1} mã đếm lại', r.n, r.back) : L('Đã duyệt {0} mã', r.n)); pop.close(); vCounts(); }, r = await api('POST', '/kho/countok/' + c.id, b);
    if (!r.confirm) return done(r);
    const ok = popup({ title: L('Còn {0} phiếu chưa xong', r.pend.length), body: `<p>${L('Số sổ có thể chưa đúng. Nên xử lý trước rồi hãy duyệt.')}</p><div class="list">${r.pend.map((x) => `<button class="row" data-pg="${esc(x.go)}"><span class="g">${esc(x.t)}</span><span class="mut">${x.day ? dm2(x.day) : ''}</span></button>`).join('')}</div>`, buttons: [{ label: L('Vẫn duyệt'), cls: 'main', act: async () => { const r2 = await api('POST', '/kho/countok/' + c.id, { ...b, sure: true }); ok.close(); done(r2); } }] });
    ok.main.querySelectorAll('[data-pg]').forEach((e) => (e.onclick = () => { ok.close(); pop.close(); if (e.dataset.pg === 'xfers') XF = ''; goTab(e.dataset.pg); }));
  }
}

// ---- Phiếu kho: một danh sách cho mọi loại phiếu làm đổi tồn ----
const DOC = { buy: ['Nhập mua', 'NK'], grn: ['Nhập mua', 'NK'], move: ['Chuyển kho', 'CK'], make: ['Sản xuất', 'SX'], waste: ['Hủy, test, nội bộ', 'XH'], count: ['Kiểm kê', 'KK'], ret: ['Trả NCC', 'TN'] }, DST = { sent: ['Đang giao', 'warn'], diff: ['Nhận lệch', 'bad'], rev: ['Đã đảo', ''], done: ['Đã ghi', 'ok'] };
let DK = '', DS = '';
function vDocs() {
  acts(); pickedStore();
  show(['/kho', `/kho/docs?${spanQ()}`], (k, { rows }) => {
    K = k; const nm = (r) => (DOC[r.type] || [r.type, 'PK']), kinds = [...new Set(rows.map((r) => nm(r)[0]))], l = rows.filter((r) => (!SH || r.from === SH || r.to === SH) && (!DK || nm(r)[0] === DK) && (!DS || r.st === DS));
    const typ = (r) => (['WASTE', 'TEST', 'INTERNAL', 'OPENING'].includes(r.kind) ? L(LEDGER_NAME[r.kind]) : L(nm(r)[0]));
    $('#sv').innerHTML = `${topBar(spanBar())}<div class="bar flt">${select(L('Loại'), 'dk', [['', L('Mọi loại')], ...kinds.map((x) => [x, L(x)])], DK)}${select(L('Trạng thái'), 'ds', [['', L('Mọi trạng thái')], ...Object.entries(DST).map(([x, [t]]) => [x, L(t)])], DS)}</div>${grid([[L('Phiếu'), 'k'], [L('Giờ'), 'nw'], [L('Loại'), ''], [L('Từ'), ''], [L('Đến'), ''], [L('Số mã'), 'n'], ...(seeCost() ? [[L('Giá trị'), 'n v']] : []), [L('Trạng thái'), ''], [L('Ghi chú'), 'w2 lo'], [L('Người ghi'), 'lo']], l.map((r) => ({ attr: `data-dc="${esc(r.type + '|' + r.id)}"`, off: r.st === 'rev', c: [docNo(nm(r)[1], r), when(r.at), typ(r), r.from ? esc(shopOf(r.from)) : r.kind === 'PURCHASE' ? L('Nhà cung cấp') : none, r.to ? esc(shopOf(r.to)) : none, r.n, ...(seeCost() ? [money(RR(r.amt || 0))] : []), pill(L(r.type === 'move' && r.st === 'done' ? 'Đã nhận' : DST[r.st]?.[0] || r.st), DST[r.st]?.[1] || ''), esc(r.note || ''), esc(r.by || '')] })), L('Chưa có phiếu kho nào'))}`;
    wire(vDocs); $('[name=dk]').onchange = (e) => { DK = e.target.value; vDocs(); }; $('[name=ds]').onchange = (e) => { DS = e.target.value; vDocs(); };
    each('dc', async (v) => { const [type, id2] = v.split('|'), r = l.find((x) => x.id === id2 && x.type === type); if (type === 'move') { const { rows: xs } = await api('GET', `/kho/xfers?${spanQ()}`), x = byId(xs, id2); if (x) return xferPop(x, vDocs); }
      const d = await api('GET', '/kho/doc/' + id2); popup({ big: true, title: `${docNo(nm(r)[1], r)} · ${typ(r)}`, body: `<p class="mut">${[when(r.at), shopOf(r.from || r.to), r.by, r.note].filter(Boolean).map(esc).join(' · ')}</p>${grid([[L('Giờ'), 'nw'], [L('Mã'), 'k'], [L('Loại'), ''], [L('Số lượng'), 'n'], ...(seeCost() ? [[L('Đơn giá'), 'n'], [L('Tiền'), 'n v']] : []), [L('Người ghi'), '']], d.rows.map((g) => ({ c: [when(g.at), esc(kIng(g.ing)?.name || '?'), L(LEDGER_NAME[g.kind] || g.kind) + (g.rev ? ' · ' + L('đảo') : ''), qtyText(g.qty, g.ing), ...(seeCost() ? [g.cost == null ? pill(L('Thiếu giá'), 'warn') : money(RR(g.cost * 100) / 100), money(RR(g.qty * (g.cost || 0)))] : []), esc(g.by)] })), '', 'sm')}`, buttons: [] }); });
  });
}
// ---- Sổ kho: mọi dòng trong khoảng ngày, lọc theo loại ----
let KL = '';
function vLedger() {
  acts(); pickedStore();
  show(['/kho', `/kho/ledger?${spanQ()}&kind=${KL}${SH ? '&store=' + SH : ''}`], (k, { rows }) => {
    K = k; const F = [['', L('Tất cả')], ...Object.entries(LEDGER_NAME).map(([k2, t]) => [k2, L(t)])];
    $('#sv').innerHTML = `${topBar(spanBar(`<select id="kl" class="in" aria-label="${L('Loại')}">${opts(F, KL)}</select>`))}${grid([[L('Giờ'), ''], [L('Cửa hàng'), 'lo'], [L('Mã'), 'k'], [L('Loại'), ''], [L('Số lượng'), 'n'], ...(seeCost() ? [[L('Tiền'), 'n']] : []), [L('Nguồn'), 'w lo'], [L('Người ghi'), 'lo']], rows.slice(0, 1000).map((r) => ({ c: [when(r.at), esc(shopOf(r.store)), esc(kIng(r.ing)?.name || r.ing), L(LEDGER_NAME[r.kind] || r.kind) + (r.rev ? ' · ' + L('đảo') : ''), qtyText(r.qty, r.ing), ...(seeCost() ? [r.cost == null ? pill(L('Thiếu giá'), 'warn') : money(RR(r.qty * r.cost))] : []), esc(r.no ? '#' + String(r.no).padStart(3, '0') : r.label ? '#' + r.label : r.note || ''), esc(r.by || '')] })), L('Không có dòng nào'))}`;
    wire(vLedger); $('#kl').onchange = (e) => { KL = e.target.value; vLedger(); };
  });
}
// ---- Xuất kho theo mã: thay sheet TQD/DGTQD của Excel ----
let OV = ''; // '' nhập xuất, sold: xuất bán 3 tầng
const ovSeg = () => `<nav class="seg">${[['', L('Nhập xuất')], ['sold', L('Xuất bán')]].map(([k, t]) => `<button data-ov="${k}" class="${k === OV ? 'on' : ''}">${t}</button>`).join('')}</nav>`, ovWire = () => each('ov', (v) => { OV = v; vOut(); });
function vOut() {
  acts(); pickedStore(); if (OV) return vSold();
  show(['/kho', `/kho/out?${spanQ()}${SH ? '&store=' + SH : ''}`], (k, { rows, open }) => {
    K = k; const by = Map.groupBy(rows, (r) => r.ing), op = new Map(open.map((r) => [r.ing, r.qty]));
    const IN = ['PURCHASE', 'TRANSFER_IN', 'PRODUCE_IN', 'OPENING'], OUT = ['WASTE', 'TEST', 'INTERNAL'], MOVE = ['TRANSFER_OUT', 'PRODUCE_OUT'];
    const q = (l, ks) => l.filter((r) => ks.includes(r.kind)).reduce((n, r) => n + r.qty, 0), end = (i, l) => (op.get(i) || 0) + l.reduce((n, r) => n + r.qty, 0), miss = (l) => l.some((r) => r.nocost);
    const outAmt = (l) => -l.filter((r) => r.qty < 0).reduce((n, r) => n + (r.amt || 0), 0), ids = new Set([...by.keys(), ...op.keys()]), list = [...ids].map((i) => [i, by.get(i) || []]).filter(([i, l]) => l.length || op.get(i));
    const cols = [[L('Mã'), ''], [L('Tên'), 'k'], [L('ĐV'), 'lo'], [L('Đầu kỳ'), 'n'], [L('Nhập'), 'n'], [L('Bán'), 'n'], [L('Hủy, test, nội bộ'), 'n'], [L('Chuyển, sản xuất'), 'n'], [L('Trả NCC'), 'n'], [L('Nhập kiểm kê'), 'n'], [L('Xuất kiểm kê'), 'n'], [L('Cuối kỳ'), 'n'], ...(seeCost() ? [[L('Tiền xuất'), 'n']] : [])];
    const row = (i, l) => [kIng(i)?.code || '', kIng(i)?.name || i, kIng(i)?.unit || '', op.get(i) || 0, q(l, IN), -q(l, ['SALE']), -q(l, OUT), -q(l, MOVE), -q(l, ['RETURN']), q(l, ['COUNT_IN']), -q(l, ['COUNT_OUT']), end(i, l)];
    const csv = list.map(([i, l]) => [...row(i, l).map((v, k) => (k < 3 ? v : RR(v * 1e4) / 1e4)), ...(seeCost() ? [RR(outAmt(l))] : [])]);
    $('#sv').innerHTML = `${topBar(ovSeg() + spanBar(`<button class="btn sm" id="xo">${L('Tải CSV')}</button>`))}<p class="mut">${L('Mọi vận động kho trong khoảng đã chọn, theo mã. Bấm một dòng để truy vết. Nhập / xuất kiểm kê là phần thừa / thiếu đã duyệt khi đếm.')}</p>${grid(cols, list.sort((a, z) => outAmt(z[1]) - outAmt(a[1])).map(([i, l]) => { const r = row(i, l); return { attr: `data-ti="${esc(i)}"`, c: [esc(r[0]), esc(r[1]), esc(r[2]), ...r.slice(3).map((v) => (v ? numOf(v, 4) : `<span class="mut">–</span>`)), ...(seeCost() ? [miss(l) ? pill(L('Thiếu giá'), 'warn') : money(RR(outAmt(l)))] : [])] }; }), L('Không có vận động kho trong khoảng này'))}`;
    wire(vOut); ovWire(); each('ti', (i) => trace(i));
    $('#xo').onclick = () => downloadCsv('nhap-xuat.csv', [['Mã', 'Tên', 'Đơn vị', 'Đầu kỳ', 'Nhập', 'Bán', 'Hủy/test/nội bộ', 'Chuyển/sản xuất', 'Trả NCC', 'Nhập kiểm kê', 'Xuất kiểm kê', 'Cuối kỳ', ...(seeCost() ? ['Tiền xuất'] : [])], ...csv]);
  });
}
// Xuất bán theo 3 tầng: món bán → lượng đồ pha sẵn → nguyên liệu gốc
function vSold() {
  show(['/kho', `/kho/sold?${spanQ()}${SH ? '&store=' + SH : ''}`], (k, { items, prep, raw }) => {
    K = k; const $$ = seeCost(), of = (r) => Math.max(0, r.qty - r.prep);
    $('#sv').innerHTML = `${topBar(ovSeg() + spanBar(`<button class="btn sm" id="xo">${L('Tải CSV')}</button>`))}<h3>${L('1. Món bán')}</h3>${grid([[L('Món'), 'k'], [L('Size'), ''], [L('Số lượng'), 'n']], items.map((r) => ({ c: [esc(r.name), esc(r.size || ''), numOf(r.qty)] })), L('Chưa có món nào đã ghi kho'), 'sm')}<h3>${L('2. Đồ pha sẵn đã dùng')}</h3>${grid([[L('Mã'), ''], [L('Tên'), 'k'], [L('Lượng dùng'), 'n']], prep.map((r) => ({ c: [esc(kIng(r.ing)?.code || ''), esc(kIng(r.ing)?.name || '?'), qtyText(r.qty, r.ing)] })), L('Không dùng đồ pha sẵn nào'), 'sm')}<h3>${L('3. Nguyên liệu gốc đã trừ')}</h3>${grid([[L('Mã'), ''], [L('Tên'), 'k'], [L('Dùng thẳng'), 'n'], [L('Qua đồ pha sẵn'), 'n'], [L('Tổng'), 'n'], ...($$ ? [[L('Tiền'), 'n v']] : [])], raw.map((r) => ({ attr: `data-ti="${esc(r.ing)}"`, c: [esc(kIng(r.ing)?.code || ''), esc(kIng(r.ing)?.name || '?'), of(r) > 1e-9 ? numOf(of(r), 4) : none, r.prep > 1e-9 ? numOf(r.prep, 4) : none, qtyText(r.qty, r.ing), ...($$ ? [money(RR(r.amt || 0))] : [])] })), L('Không có dòng nào'))}`;
    wire(vOut); ovWire(); each('ti', (i) => trace(i));
    $('#xo').onclick = () => downloadCsv('xuat-ban-3-tang.csv', [['Tầng', 'Mã', 'Tên', 'Size / đơn vị', 'Số lượng', 'Qua đồ pha sẵn', ...($$ ? ['Tiền'] : [])], ...items.map((r) => ['Món bán', '', r.name, r.size || '', r.qty, '']), ...prep.map((r) => ['Đồ pha sẵn', kIng(r.ing)?.code || '', kIng(r.ing)?.name || '', kIng(r.ing)?.unit || '', RR(r.qty * 1e4) / 1e4, '']), ...raw.map((r) => ['Nguyên liệu gốc', kIng(r.ing)?.code || '', kIng(r.ing)?.name || '', kIng(r.ing)?.unit || '', RR(r.qty * 1e4) / 1e4, RR(r.prep * 1e4) / 1e4, ...($$ ? [RR(r.amt || 0)] : [])])]);
  });
}
const downloadCsv = (name, rows) => { if (rows[0]) rows = [rows[0].map((h) => (typeof h === 'string' ? L(h) : h)), ...rows.slice(1)]; /* dòng tiêu đề theo ngôn ngữ đang chọn */ const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob(['\ufeff' + rows.map((r) => r.map((x) => `"${String(x).replace(/"/g, '""')}"`).join(',')).join('\n')], { type: 'text/csv' })); a.download = name; a.click(); };
// Tài chính › Thuế VAT: giá bán đã gồm VAT, tiền thuế phải nộp = phần VAT tách ra từ doanh thu, theo tháng, quán và mức thuế
// Tài chính › Thuế: VAT bán ra (từ bill, theo quán × mức thuế) trừ VAT mua vào (hoá đơn NCC có VAT) = VAT phải nộp; xem theo tháng hoặc quý
let TXQ = false; // false: theo tháng (MO), true: theo quý chứa MO
// Thuế thu nhập doanh nghiệp: chưa có, để trống chờ kế toán cho cách tính (tạm tính theo quý trên lợi nhuận P&L?)
// Thuế TNDN tạm tính theo quý, từng công ty: lợi nhuận = EBITDA trong P&L của công ty (quán của công ty + văn phòng, phí quản lý), x thuế suất (Thiết lập, mặc định 20%). Số cuối cùng do kế toán quyết toán
function vCit() {
  MO ||= day().slice(0, 7); const y = MO.slice(0, 4), rate = Number(D.cfg?.cit_rate ?? 20), cos = coOf() ? D.cos.filter((c) => c.id === coOf()) : D.cos;
  acts(...(can(user, 'settings') ? [['cs', L('Thuế suất')]] : [])); if ($('#cs')) $('#cs').onclick = () => cfgPop(L('Thuế TNDN'), [['cit_rate', L('Thuế suất, %'), 'inputmode="decimal" maxlength="5"']], vCit, L('Thuế suất phổ thông 20%. Doanh nghiệp doanh thu năm dưới 3 tỷ: 15%, từ 3 tới 50 tỷ: 17% (Luật thuế TNDN 2025, áp dụng từ 1/10/2025) — kế toán xác nhận mức áp dụng.'));
  show(cos.map((c) => `/pnl?month=${y}-12&n=12&company=${c.id}`), (...all) => {
    const Q = [1, 2, 3, 4], qn = (m) => Math.ceil(+m.slice(5) / 3), ebit = (x) => (x.food == null ? null : x.net - x.food - x.vat - x.pack - x.ads - x.fee - x.pay - x.ga + (x.mfee || 0) - (x.dep || 0) - (x.intr || 0)); // lợi nhuận trước thuế = EBITDA − khấu hao − lãi vay, khớp P&L
    const blocks = cos.map((c, i) => { const rows = all[i].rows.filter((x) => x.m.startsWith(y)), per = Q.map((q) => { const l = rows.filter((x) => qn(x.m) === q), rev = l.reduce((n, x) => n + x.net - x.vat, 0), p = l.some((x) => ebit(x) == null) ? null : l.reduce((n, x) => n + ebit(x), 0); return { q, rev, p, tax: p == null ? null : Math.round(Math.max(0, p) * rate / 100), n: l.length }; }).filter((r) => r.n);
      const tot = per.reduce((t, r) => ({ rev: t.rev + r.rev, p: t.p == null || r.p == null ? null : t.p + r.p, tax: t.tax == null || r.tax == null ? null : t.tax + r.tax }), { rev: 0, p: 0, tax: 0 });
      const mo = (v) => (v == null ? none : v < 0 ? '-' + money(-v) : money(v));
      return `<h3>${esc(c.name)} · ${y}</h3>${grid([[L('Quý'), 'k'], [L('Doanh thu thuần'), 'n'], [L('Lợi nhuận trước thuế'), 'n'], [L('Thuế TNDN tạm tính'), 'n v b']], [...per.map((r) => ({ c: [L('Quý {0}/{1}', r.q, y), money(r.rev), mo(r.p), mo(r.tax)] })), { on: true, c: [L('Cả năm'), money(tot.rev), mo(tot.p), mo(tot.tax)] }])}`; });
    $('#sv').innerHTML = `${topBar(monthBar())}${blocks.join('')}<p class="mut">${L('Tạm tính {0}% trên lợi nhuận trước thuế của P&L (EBITDA trừ khấu hao, lãi vay), tính theo quý, quý lỗ thì tạm tính 0. Chưa có chi phí không được trừ và lỗ chuyển năm trước — kế toán chốt số nộp.', rate)}</p>`;
    $('[name=mo]').onchange = (e) => { if (e.target.value) { MO = e.target.value; vCit(); } };
  });
}
// Tài chính › Phí quản lý: 12 tháng của từng franchise — doanh thu căn cứ, mức phí, phí + VAT; Chốt tháng ghi vào Chi phí của franchise (loại "Phí quản lý"), bên công ty mẹ là khoản thu. Ghi số hoá đơn VAT giữa hai công ty vào ô HĐ
function vFees() {
  MO ||= day().slice(0, 7); acts();
  into('/fees?month=' + MO, ({ hq, rows, vat_pct }) => {
    const mine = rows.filter((r) => !coOf() || r.payer === coOf() || D.cos.find((c) => c.id === coOf())?.hq), mm = (m) => L('T{0}', +m.slice(5)) + '/' + m.slice(2, 4);
    $('#sv').innerHTML = `${topBar(monthBar())}<p class="mut">${L('Công ty nhượng quyền trả {0} theo mức ghi trong Thiết lập › Công ty. Chốt tháng thì phí (+{1}% VAT dịch vụ) được ghi vào Chi tiêu của công ty đó, P&L hai bên lấy số đã chốt. Doanh thu căn cứ gồm cả cho thuê, đặt phòng.', esc(hq), vat_pct)}</p>${grid([[L('Tháng'), 'k'], [L('Nhượng quyền'), ''], [L('Doanh thu căn cứ'), 'n'], [L('Mức phí'), ''], [L('Phí'), 'n'], ['VAT', 'n'], [L('Tổng'), 'n b'], [L('HĐ VAT'), ''], ['', 'v']], [...mine].reverse().map((r) => ({ c: [mm(r.month), esc(r.name), money(r.base), esc(r.rule), money(r.fee), money(r.vat), money(r.fee + r.vat), r.id ? `<button class="tk" data-inv="${esc(r.id)}">${r.inv ? esc(r.inv) : L('Ghi số HĐ')}</button>` : '', r.id ? `${pill(L('Đã chốt'), 'ok')} <button class="btn sm" data-undo="${esc(r.id)}">${L('Huỷ chốt')}</button>` : r.month <= day().slice(0, 7) && r.fee ? `<button class="btn sm main" data-close="${esc(r.month + '|' + r.payer)}">${L('Chốt tháng')}</button>` : ''] })), L('Chưa công ty nào đặt phí quản lý'))}`;
    $('[name=mo]').onchange = (e) => { if (e.target.value) { MO = e.target.value; vFees(); } };
    document.querySelectorAll('[data-close]').forEach((b) => (b.onclick = async () => { const [month, payer] = b.dataset.close.split('|'), r = rows.find((x) => x.month === month && x.payer === payer); if (!confirm(L('Chốt phí {0} của {1}: {2} + VAT {3}? Sẽ ghi vào Chi tiêu của {1}.', mm(month), r.name, money(r.fee), money(r.vat)))) return; await api('POST', '/fees', { month, payer }); toast(L('Đã chốt')); vFees(); }));
    document.querySelectorAll('[data-undo]').forEach((b) => (b.onclick = async () => { if (!confirm(L('Huỷ chốt tháng này? Khoản chi đã ghi sẽ bị xoá.'))) return; await api('DELETE', '/fees/' + b.dataset.undo); vFees(); }));
    document.querySelectorAll('[data-inv]').forEach((b) => (b.onclick = async () => { const r = rows.find((x) => x.id === b.dataset.inv), v = prompt(L('Số hoá đơn VAT giữa hai công ty'), r.inv || ''); if (v == null) return; await api('PUT', '/fees/' + r.id, { inv: v.trim() }); vFees(); }));
  });
}
function vTax() {
  MO ||= day().slice(0, 7); acts(...(can(user, 'settings') ? [['vs', L('Thiết lập VAT')]] : []));
  if ($('#vs')) $('#vs').onclick = () => cfgPop(L('Thiết lập VAT'), [['vat_plan', L('Mức VAT chung theo ngày, ví dụ 2025-07-01=8, 2027-01-01=10'), 'maxlength="300"']], vTax, L('Giá bán đã gồm VAT. Mỗi bill tự tách tiền thuế theo mức của ngày bán. Nhóm món có mức riêng thì đặt ở Menu, bấm tên nhóm.'));
  const y = MO.slice(0, 4), qn = Math.floor((+MO.slice(5) - 1) / 3), qf = `${y}-${String(qn * 3 + 1).padStart(2, '0')}-01`, qt = `${y}-${String(qn * 3 + 3).padStart(2, '0')}-31`, label = TXQ ? L('Quý {0}/{1}', qn + 1, y) : L('Tháng {0}/{1}', +MO.slice(5), y);
  show([TXQ ? `/vat?from=${qf}&to=${qt}` : '/vat?month=' + MO], ({ rows, late, buys }) => {
    const l = rows.filter((x) => !SH || x.store === SH), b = buys.filter((x) => !SH || !x.store || x.store === SH), tag = (r) => (r === 'none' ? L('Không chịu thuế') : r + '%'), sum = (k) => l.reduce((n, x) => n + x[k], 0), bsum = (k) => b.reduce((n, x) => n + x[k], 0), due = sum('vat') - bsum('vat');
    $('#sv').innerHTML = `${topBar(select(L('Kỳ'), 'txq', [['m', L('Theo tháng')], ['q', L('Theo quý')]], TXQ ? 'q' : 'm') + monthBar())}
      <div class="kpis"><div class="kpi"><span>${L('VAT bán ra')} · ${label}</span><b>${money(sum('vat'))}</b></div><div class="kpi"><span>${L('VAT mua vào được khấu trừ')}</span><b>${money(bsum('vat'))}</b></div><div class="kpi"><span>${due >= 0 ? L('VAT phải nộp') : L('VAT còn được khấu trừ')}</span><b>${money(Math.abs(due))}</b></div></div>
      <h3>${L('Bán ra')}</h3><p class="mut">${L('Giá bán đã gồm VAT. Tiền thuế = doanh thu × mức / (100 + mức). Bill hủy không tính.')}${late ? ' ' + L('{0} bill bán trước khi có VAT được tính lại theo nhóm món hiện tại.', numOf(late)) : ''}</p>
      ${grid([[L('Cửa hàng '), 'k'], [L('Mức thuế'), ''], [L('Số bill'), 'n'], [L('Doanh thu gồm VAT'), 'n'], [L('Chưa VAT'), 'n'], [L('VAT'), 'n b']], l.map((x) => ({ c: [esc(shopOf(x.store)), tag(x.rate), numOf(x.n), money(x.gross), money(x.gross - x.vat), money(x.vat)] })), L('Kỳ này chưa có bill'))}
      <h3>${L('Mua vào')}</h3><p class="mut">${L('Hoá đơn nhà cung cấp có ghi VAT ở Mua hàng › Hoá đơn, và VAT app thu trên hoa hồng (Grab, Shopee… gộp theo kỳ, cần hoá đơn app xuất để khấu trừ). Chi phí bên Chi tiêu chưa có VAT nên không nằm ở đây.')}</p>
      ${grid([[L('Ngày'), ''], [L('Số HĐ'), ''], [L('Nhà cung cấp'), 'k'], [L('Cửa hàng'), ''], [L('Chưa VAT'), 'n'], [L('VAT'), 'n b'], [L('Tổng'), 'n']], b.map((x) => ({ c: [x.app ? L('Kỳ này') : x.day.split('-').reverse().join('/'), esc(x.no || '–'), esc(x.sup || '–'), x.store ? esc(shopOf(x.store)) : L('Chung'), money(x.net), money(x.vat), money(x.total)] })), L('Kỳ này chưa có hoá đơn mua vào có VAT'))}
      <p><button class="btn sm" id="xv">${L('Tải bảng kê bán ra')}</button> <button class="btn sm" id="xb">${L('Tải bảng kê mua vào')}</button></p>`;
    const tagF = TXQ ? `Q${qn + 1}-${y}` : MO;
    $('#xv').onclick = () => downloadCsv(`vat-ban-ra-${tagF}.csv`, [['Cửa hàng', 'Mức thuế', 'Số bill', 'Doanh thu gồm VAT', 'Chưa VAT', 'VAT'], ...l.map((x) => [shopOf(x.store), tag(x.rate), x.n, x.gross, x.gross - x.vat, x.vat])]);
    $('#xb').onclick = () => downloadCsv(`vat-mua-vao-${tagF}.csv`, [['Ngày', 'Số HĐ', 'Nhà cung cấp', 'Cửa hàng', 'Chưa VAT', 'VAT', 'Tổng'], ...b.map((x) => [x.day, x.no, x.sup || '', x.store ? shopOf(x.store) : '', x.net, x.vat, x.total])]);
    if ($('[name=txq]')) $('[name=txq]').onchange = (e) => { TXQ = e.target.value === 'q'; vTax(); };
    wire(vTax);
  });
}
Object.assign(EN, { 'Quý {0}/{1}': 'Q{0}/{1}', 'Tháng {0}/{1}': '{0}/{1}', 'Kỳ': 'Period', 'Theo tháng': 'Monthly', 'Theo quý': 'Quarterly', 'VAT bán ra': 'Output VAT', 'VAT mua vào được khấu trừ': 'Deductible input VAT', 'VAT phải nộp': 'VAT payable', 'VAT còn được khấu trừ': 'VAT credit carried', 'Bán ra': 'Sales', 'Mua vào': 'Purchases', 'Kỳ này chưa có bill': 'No bills this period', 'Hoá đơn nhà cung cấp có ghi VAT ở Mua hàng › Hoá đơn. Chi phí bên Chi tiêu chưa có VAT nên không nằm ở đây.': 'Supplier invoices with VAT entered in Purchasing › Invoices. Spending expenses have no VAT field yet, so they are not included.', 'Kỳ này chưa có hoá đơn mua vào có VAT': 'No input invoices with VAT this period', 'Tải bảng kê bán ra': 'Download sales listing', 'Tải bảng kê mua vào': 'Download purchase listing', 'Số HĐ': 'Invoice no.', 'Chung': 'Shared', 'Thuế': 'Tax' });
Object.assign(EN, { 'Phí quản lý': 'Management fee', 'Thuế suất': 'Tax rate', 'Thuế suất, %': 'Tax rate, %', 'Quý': 'Quarter', 'Quý {0}/{1}': 'Q{0}/{1}', 'Cả năm': 'Full year', 'Doanh thu thuần': 'Net revenue', 'Lợi nhuận trước thuế': 'Profit before tax', 'Thuế TNDN tạm tính': 'Estimated CIT', 'Tạm tính {0}% trên lợi nhuận P&L (EBITDA) của công ty, tính theo quý, quý lỗ thì tạm tính 0. Chưa có khấu hao, lãi vay, chi phí không được trừ và lỗ chuyển năm trước — kế toán chốt số nộp.': 'Estimate: {0}% of company P&L profit (EBITDA) by quarter; a loss-making quarter estimates 0. Depreciation, interest, non-deductible costs and carried-forward losses are not included — the accountant finalises the amount.', 'Thuế suất phổ thông 20%. Doanh nghiệp doanh thu năm dưới 3 tỷ: 15%, từ 3 tới 50 tỷ: 17% (Luật thuế TNDN 2025, áp dụng từ 1/10/2025) — kế toán xác nhận mức áp dụng.': 'Standard rate 20%. Annual revenue under 3 bn VND: 15%, 3–50 bn: 17% (CIT Law 2025, from 1 Oct 2025) — confirm with the accountant.', 'Công ty nhượng quyền trả {0} theo mức ghi trong Thiết lập › Công ty. Chốt tháng thì phí (+{1}% VAT dịch vụ) được ghi vào Chi tiêu của công ty đó, P&L hai bên lấy số đã chốt. Doanh thu căn cứ gồm cả cho thuê, đặt phòng.': 'Franchises pay {0} at the rate set in Settings › Companies. Closing a month books the fee (+{1}% service VAT) as an expense of the franchise; both P&Ls then use the closed figure. The revenue base includes rentals and bookings.', 'Franchise': 'Franchise', 'Doanh thu căn cứ': 'Revenue base', 'Mức phí': 'Rate', 'Phí': 'Fee', 'HĐ VAT': 'VAT invoice', 'Ghi số HĐ': 'Enter invoice no.', 'Đã chốt': 'Closed', 'Huỷ chốt': 'Reopen', 'Chốt tháng': 'Close month', 'Chưa công ty nào đặt phí quản lý': 'No company has a management fee set', 'Chốt phí {0} của {1}: {2} + VAT {3}? Sẽ ghi vào Chi tiêu của {1}.': 'Close {0} fee for {1}: {2} + VAT {3}? It will be booked in {1}\'s expenses.', 'Đã chốt': 'Closed', 'Huỷ chốt tháng này? Khoản chi đã ghi sẽ bị xoá.': 'Reopen this month? The booked expense will be deleted.', 'Số hoá đơn VAT giữa hai công ty': 'VAT invoice number between the two companies', 'Thuế TNDN': 'Corporate income tax', 'Chưa có. Thuế thu nhập doanh nghiệp sẽ làm sau khi thống nhất cách tính với kế toán.': 'Not yet. Corporate income tax will be added once the method is agreed with the accountant.' });
Object.assign(EN, { 'Kỳ này': 'This period', 'Hoá đơn nhà cung cấp có ghi VAT ở Mua hàng › Hoá đơn, và VAT app thu trên hoa hồng (Grab, Shopee… gộp theo kỳ, cần hoá đơn app xuất để khấu trừ). Chi phí bên Chi tiêu chưa có VAT nên không nằm ở đây.': 'Supplier invoices with VAT from Purchasing › Invoices, plus VAT the apps charge on commission (Grab, Shopee… grouped per period; the app invoice is needed to deduct). Spending has no VAT field yet, so it is not here.' });
