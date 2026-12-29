// Admin › Báo cáo
let RP = 'today', RL = [], RF = '', RT = '', RPU = false; // RPU: người dùng đã tự chọn khoảng; Dashboard mặc định Tháng này, các trang khác Hôm nay // RP: khoảng thời gian đang xem, dùng chung mọi trang; custom thì RF–RT
// Bộ chọn thời gian dùng chung cho mọi trang Admin: một ô chọn (Hôm nay … Năm nay, Tuỳ chọn), Tuỳ chọn thì hiện Từ – Tới
const spanNow = () => (RP === 'custom' ? [RF || day(), RT || RF || day()] : SPAN[RP][1]());
// Kỳ trước để so: tuần → tuần trước trọn, tháng → tháng trước trọn, năm → năm trước trọn; còn lại cùng số ngày liền trước
const spanPrev = () => { const [f, t] = spanNow(), m0 = (d) => d.slice(0, 8) + '01', lastOf = (d) => addDay(m0(addDay(m0(d), 32)), -1), mb = (d) => m0(addDay(m0(d), -1)); if (RP === 'week') return [addDay(f, -7), addDay(f, -1)]; if (RP === 'month' || RP === 'last') return [mb(f), lastOf(mb(f))]; if (RP === 'year') return [addDay(f, -365 - (f.slice(5) === '01-01' && new Date(+f.slice(0, 4) - 1, 1, 29).getDate() === 29 ? 1 : 0)).slice(0, 4) + '-01-01', addDay(f, -1)]; const n = Math.round((Date.parse(t) - Date.parse(f)) / 864e5) + 1; return [addDay(f, -n), addDay(f, -1)]; };
const periodBar = () => `${select(L('Thời gian'), 'rp', [...Object.entries(SPAN).map(([k, [t]]) => [k, L(t)]), ['custom', L('Tuỳ chọn')]], RP)}<span class="orgc" id="rpc"${RP === 'custom' ? '' : ' hidden'}><input class="in" type="date" aria-label="${L('Từ ngày')}" id="rpf" max="${day()}" value="${RF || day()}"><span class="mut">–</span><input class="in" type="date" aria-label="${L('Tới ngày')}" id="rpt" max="${day()}" value="${RT || RF || day()}"></span>`;
const periodWire = (f) => {
  const s = $('[name=rp]'); if (!s) return;
  s.onchange = () => { RP = s.value; RPU = true; if (RP === 'custom' && !RF) RF = RT = day(); if (RP !== 'custom') f(); else { $('#rpc').hidden = false; f(); } };
  $('#rpf').onchange = (e) => { RF = e.target.value || day(); if (!RT || RT < RF) RT = RF; f(); };
  $('#rpt').onchange = (e) => { RT = e.target.value || RF; if (RT < RF) RF = RT; f(); };
};
// Tháng: cùng kiểu ô chọn, 12 tháng gần nhất
const monthSel = (name, v) => { const l = []; const d = new Date(day() + 'T00:00:00Z'); for (let i = 0; i < 12; i++) { const m = new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth() - i, 1)).toISOString().slice(0, 7); l.push([m, i === 0 ? L('Tháng này') : i === 1 ? L('Tháng trước') : m.slice(5) + '/' + m.slice(0, 4)]); } if (v && !l.some((x) => x[0] === v)) l.push([v, v.slice(5) + '/' + v.slice(0, 4)]); return select(L('Tháng'), name, l, v); };
const SPAN = { today: ['Hôm nay', () => [day(), day()]], yest: ['Hôm qua', () => [day(-1), day(-1)]], week: ['Tuần này', () => { const d = new Date(day() + 'T00:00:00Z'); return [day(-((d.getUTCDay() + 6) % 7)), day()]; }], month: ['Tháng này', () => [day().slice(0, 8) + '01', day()]], last: ['Tháng trước', () => { const d = new Date(day().slice(0, 8) + '01T00:00:00Z'); d.setUTCDate(0); const e = d.toISOString().slice(0, 10); return [e.slice(0, 8) + '01', e]; }], year: ['Năm nay', () => [day().slice(0, 5) + '01-01', day()]] };
Object.assign(EN, { 'Tháng trước': 'Last month', 'Năm nay': 'This year', 'Theo tháng': 'By month', 'Topping và tuỳ chọn': 'Toppings and options' });
const byMonth = (l) => [...l.reduce((m, d) => { const k = d.day.slice(0, 7), x = m.get(k) || { n: 0, total: 0 }; return m.set(k, { n: x.n + d.n, total: x.total + netX(d) }); }, new Map())];
// Bảng nhỏ trong báo cáo: [tên, tiền, số lượng]
// rows: [tên, số tiền đã định dạng, số lượng, giá trị thô]. Có giá trị thô thì thêm cột Tỷ trọng = phần của dòng trong tổng bảng
const repList = (title, rows, name = L('Tên'), qty = L('Số lượng'), val = L('Số tiền'), max = 0, below = false, time = false, col = '') => { if ($('#drep')) { max = 5; below = true; } /* Dashboard: ô 2 cột, tối đa 5 dòng + Xem thêm, biểu đồ dưới bảng; time: chuỗi thời gian → biểu đồ cột theo thứ tự */ const all = rows.reduce((t, r) => t + (r[3] || 0), 0), pc = rows.some((r) => r[3] != null), inl = pc && rows.length > 8 && !time, mx = Math.max(0, ...rows.map((r) => r[3] || 0)), l = rows.map(([a, b, c, d]) => ({ c: [esc(a), ...(rows.some((r) => r[2]) ? [esc(c || '')] : []), b, ...(pc ? [inl ? pctBar(d || 0, all, mx) : pctOf(d || 0, all)] : [])] })); /* inl: bảng dài thì thanh tỷ trọng nằm trong ô, không vẽ biểu đồ riêng */ const tb = grid([[name, 'k'], ...(rows.some((r) => r[2]) ? [[qty, 'n']] : []), [val, 'n' + (pc ? ' b' : ' v')], ...(pc ? [[L('Tỷ trọng'), 'n v']] : [])], max ? moreRows(l, max) : l, undefined, 'sm') + (max ? moreBtn(l, max) : ''); return `<section${col ? ` data-col="${col.split(' ')[0]}" data-ord="${col.split(' ')[1] || ''}"` : ''}>${title ? `<h3>${title}</h3>` : ''}${time && pc ? tb + colChart(rows.map(([a, , , d]) => [a, d || 0])) : pc && !inl ? withChart(tb, rows.map(([a, , , d]) => [a, d || 0]), below) : tb}</section>`; };
Object.assign(EN, { 'Số lượng': 'Quantity', 'Số tiền': 'Amount', 'Vào lúc': 'Checked in', 'Việc': 'Request', 'Xin nghỉ ': 'Day off', 'Tăng ca ': 'Overtime', 'Ngày ': 'Date', 'Ca ': 'Shift', 'Giờ ca': 'Shift hours', 'Lưu ý': 'Note', '{0} lượt chờ xếp ca': '{0} sign-ups to schedule', '{0} giờ': '{0} h' });
setInterval(() => { if (!document.hidden && D) loadTodo(); }, 30000); // số chờ duyệt trên menu
// ---- Cần xử lý: nhân viên xin nghỉ, tăng ca chờ duyệt. Chỉ người quản lý nhân viên thấy ----
let TODO = null, TODO_AT = 0;
async function loadTodo() {
  if (!can(user, 'staff')) return; TODO_AT = Date.now();
  try { const [a, b] = await Promise.all([api('GET', '/leaves'), api('GET', '/ot?month=' + day().slice(0, 7))]); TODO = { off: a.rows, ot: b.rows.filter(otWait) }; drawTodo(); } catch {}
}
// Duyệt nghỉ: không lương, hoặc phép năm có lương. Duyệt xong ca trống lại cho người khác đăng ký
const offBtns = (r, then) => [['', L('Không duyệt'), ''], ['P', L('Duyệt phép năm'), ''], ['OFF', L('Duyệt không lương'), 'main']].map(([code, label, cls]) => ({ label, cls, act: async () => { await api('PUT', `/leaves/${r.uid}/${r.day}`, { code, at: r.at }); loadTodo(); then?.(); } }));
function drawTodo() {
  const nav = $('[data-grp=dash]'); if (!TODO || !nav) return;
  const off = TODO.off.filter(otMine), ot = TODO.ot.filter(otMine), n = off.length + ot.length;
  nav.innerHTML = `<svg class="mi" viewBox="0 0 24 24" aria-hidden="true">${MICON.dash}</svg><span>${mayOpen('dash') ? 'Dashboard' : L('Realtime')}</span>` + (n ? `<i class="cnt num">${n}</i>` : '');
}

// ---- Doanh thu theo quán trong Báo cáo: số kỳ này so kỳ trước (cùng số ngày, liền trước), biểu đồ hai kỳ. Kỳ đang chạy tới hôm nay thì kỳ trước chỉ tính tới cùng chỗ ----
// Điểm của biểu đồ: một ngày → theo giờ, tới 14 ngày hoặc cả năm → cột theo ngày/tháng, dài hơn → đường cộng dồn theo ngày
function spanPts(r, ids) {
  const { from, to, pf, pt, len } = r.span, mine = (x) => ids.includes(x.store), day0 = day(), h0 = new Date(Date.now() + 7 * 36e5).getUTCHours(), ym = (d) => d.slice(0, 7);
  const addD = (d, n) => addDay(d, n), hs = [...Array(18)].map((_, i) => i + 6), monthKeys = (f, t) => { const l = []; for (let m = ym(f); m <= ym(t); m = ym(addD(m + '-01', 32))) l.push(m); return l; };
  const WD = LANG === 'en' ? ['Su', 'Mo', 'Tu', 'We', 'Th', 'Fr', 'Sa'] : ['CN', 'T2', 'T3', 'T4', 'T5', 'T6', 'T7'], lbl = (d) => (RP === 'week' ? WD[new Date(d + 'T00:00:00Z').getUTCDay()] : RP === 'month' || RP === 'last' ? String(+d.slice(8)) : d.slice(8) + '/' + d.slice(5, 7)), mlbl = (m) => (LANG === 'en' ? ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'][+m.slice(5) - 1] : 'T' + +m.slice(5)), sumBy = (f, t, key) => { const m = new Map(); for (const x of r.pts) if (mine(x) && x.day >= f && x.day <= t) m.set(key(x), (m.get(key(x)) || 0) + netX(x)); return m; };
  let a, b, kind, cut; // cut: số điểm của kỳ trước được tính vào "kỳ trước" (tới cùng chỗ)
  if (len === 1) { const A = sumBy(from, to, (x) => x.h), B = sumBy(pf, pt, (x) => x.h); a = hs.map((h) => [`${String(h).padStart(2, '0')}:00`, A.get(h) || 0]); b = hs.map((h) => [`${String(h).padStart(2, '0')}:00`, B.get(h) || 0]); kind = 'bar'; cut = to === day0 ? hs.filter((h) => h <= h0).length : a.length; }
  else if (RP === 'year' || len > 92) { const A = sumBy(from, to, (x) => ym(x.day)), B = sumBy(pf, pt, (x) => ym(x.day)), ka = monthKeys(from, to), kb = monthKeys(pf, pt); a = ka.map((m) => [mlbl(m), A.get(m) || 0]); b = kb.map((m) => [mlbl(m), B.get(m) || 0]); kind = 'bar'; cut = to >= day0 ? ka.filter((m) => m <= ym(day0)).length : a.length; }
  else { const A = sumBy(from, to, (x) => x.day), B = sumBy(pf, pt, (x) => x.day); a = []; b = []; for (let d = from; d <= to; d = addD(d, 1)) a.push([lbl(d), A.get(d) || 0]); for (let d = pf; d <= pt; d = addD(d, 1)) b.push([lbl(d), B.get(d) || 0]); kind = 'bar'; /* cột theo ngày, kỳ này cạnh kỳ trước */ cut = to >= day0 ? Math.min(b.length, Math.round((Date.parse(day0 + 'T00:00:00Z') - Date.parse(from + 'T00:00:00Z')) / 864e5) + 1) : b.length; }
  const n = r.pts.filter((x) => mine(x) && x.day >= from && x.day <= to).reduce((t, x) => t + x.n, 0);
  return { a, b, kind, now: a.reduce((t, x) => t + x[1], 0), was: b.slice(0, cut).reduce((t, x) => t + x[1], 0), n, partial: cut < b.length };
}
const SW = 260, SHh = 78; let SPX_ROWS = [];
function spanChart(x, max, i) {
  const T = 6, B = 17, h = SHh - T - B, y = (v) => T + h - (v / max) * h, n = Math.max(x.a.length, x.b.length, 1), s = SW / n, mid = (j) => s * (j + 0.5), bw = Math.max(2, Math.min(12, s * 0.44)); // cột chiếm ~88% mỗi khoảng, hai kỳ sát nhau
  const bar = (v, px, c) => { if (!v) return ''; const t = y(v), r = Math.min(3, T + h - t, bw / 2); return `<path class="${c}" d="M${px} ${T + h}V${t + r}q0 ${-r} ${r} ${-r}h${bw - 2 * r}q${r} 0 ${r} ${r}V${T + h}z"/>`; }, cum = (l) => { let t = 0; return l.map(([, v]) => (t += v)); };
  const every = Math.ceil(n / (n > 12 ? 5 : 6)), lab = x.a.length >= x.b.length ? x.a : x.b, ax = lab.map(([t], j) => (j % every === 0 && (j + every * 0.6 < n || j === n - 1) ? `<text x="${mid(j)}" y="${SHh - 3}" text-anchor="${j === 0 ? 'start' : j === n - 1 ? 'end' : 'middle'}">${esc(t)}</text>` : '')).join('');
  let marks;
  if (x.kind === 'bar') marks = x.a.map(([, v], j) => bar(x.b[j]?.[1] || 0, mid(j) - bw - 0.3, 'c0') + bar(v, mid(j) + 0.3, 'c1')).join('');
  else { const pl = (l, c) => `<polyline class="${c}" points="${l.map((v, j) => `${mid(j)},${y(v)}`).join(' ')}"/>`, a = cum(x.a), b = cum(x.b); marks = pl(b, 'l0') + pl(a, 'l1') + `<circle class="c1 dot" r="4" cx="${mid(a.length - 1)}" cy="${y(a.at(-1))}"/>`; }
  return `<div class="cmp" data-sx="${i}"><svg viewBox="0 0 ${SW} ${SHh}" role="img" aria-label="${L('Kỳ này {0}, kỳ trước {1}', money(x.now), money(x.was))}"><g class="ax"><line x1="0" x2="${SW}" y1="${T + h}" y2="${T + h}"/>${ax}</g>${marks}<line class="cur" y1="0" y2="${T + h}" hidden></line></svg><div class="ctip" hidden></div></div>`;
}
function spanHover(el, x) {
  const svg = $('svg', el), tip = $('.ctip', el), cur = $('.cur', el), n = Math.max(x.a.length, x.b.length, 1), at = (l, j) => (x.kind === 'bar' ? l[j]?.[1] : j < l.length ? l.slice(0, j + 1).reduce((t, v) => t + v[1], 0) : undefined);
  const row = (c, l, j) => (l[j] ? `<span><i class="${c}"></i>${esc(l[j][0])}<b class="num">${money(at(l, j))}</b></span>` : '');
  el.onpointermove = el.onpointerdown = (e) => { const r = svg.getBoundingClientRect(), px = ((e.clientX - r.left) / r.width) * SW, j = Math.max(0, Math.min(n - 1, Math.floor(px / (SW / n)))), cx = (SW / n) * (j + 0.5); cur.toggleAttribute('hidden', false); cur.setAttribute('x1', cx); cur.setAttribute('x2', cx); tip.innerHTML = row('c1', x.a, j) + row('c0', x.b, j); tip.hidden = false; tip.style.left = Math.max(0, Math.min(r.width - tip.offsetWidth, (cx / SW) * r.width - tip.offsetWidth / 2)) + 'px'; };
  el.onpointerleave = () => { tip.hidden = true; cur.toggleAttribute('hidden', true); };
}
// Khối Doanh thu theo quán: mỗi quán một dòng, Tổng ở trên khi có nhiều quán. Bấm tên quán để lọc cả trang
// Dashboard: xếp các ô báo cáo vào 2 cột cố định. Ô data-col="r" (Theo nhóm, Món bán chạy, Topping) sang cột phải, còn lại cột trái; mỗi vùng (#rv, #rprod, #rhour) vẽ lại thì thay đúng ô của vùng đó
function layoutRep() {
  const rep = document.querySelector('.drep .rep'); if (!rep) return;
  let Lc = rep.querySelector(':scope > .col.l'), Rc = rep.querySelector(':scope > .col.r');
  if (!Lc) { rep.insertAdjacentHTML('beforeend', '<div class="col l"></div><div class="col r"></div>'); Lc = rep.querySelector(':scope > .col.l'); Rc = rep.querySelector(':scope > .col.r'); }
  for (const c of rep.querySelectorAll(':scope > .cnt')) { if (!c.querySelector('section')) continue; /* vùng chưa vẽ lại: giữ ô cũ */ const src = c.id; rep.querySelectorAll(`.col > [data-src="${src}"]`).forEach((e) => e.remove()); for (const s of [...c.querySelectorAll('section')]) { s.dataset.src = src; (s.dataset.col === 'r' ? Rc : Lc).appendChild(s); } }
  for (const col of [Lc, Rc]) [...col.children].sort((a, b) => (a.dataset.ord === '' || a.dataset.ord == null ? 9 : +a.dataset.ord) - (b.dataset.ord === '' || b.dataset.ord == null ? 9 : +b.dataset.ord)).forEach((e) => col.appendChild(e)); // thứ tự theo data-ord: trái Kênh bán trước; phải nhóm, món, lãi gộp, topping
}
function spanBox(r) {
  if (!r.span) return '';
  const shops = myStores().filter((s) => s.active && inCo(s)), up = (x, y) => (y && x < y * 10 ? `<span class="${x >= y ? 'up' : 'dn'}">${x >= y ? '▲' : '▼'} ${numOf(Math.abs(((x - y) * 100) / y), 0)}%</span>` : '');
  const per = shops.map((s) => ({ id: s.id, name: esc(s.name), ...spanPts(r, [s.id]) })), peak = (x) => Math.max(1, ...(x.kind === 'bar' ? [...x.a, ...x.b].map((v) => v[1]) : [x.a, x.b].map((l) => l.reduce((t, v) => t + v[1], 0)))), topS = Math.max(1, ...per.map(peak));
  const rows = [...(per.length > 1 ? [{ name: L('Tổng'), all: 1, ...spanPts(r, shops.map((s) => s.id)) }] : []), ...per]; SPX_ROWS = rows;
  const tag = { today: L('Hôm nay'), yest: L('Hôm qua'), week: L('Tuần này'), month: L('Tháng này'), last: L('Tháng trước'), year: L('Năm nay'), custom: L('Kỳ này') }[RP], was = { today: L('hôm qua'), yest: L('hôm kia'), week: L('tuần trước'), month: L('tháng trước'), last: L('tháng trước nữa'), year: L('năm trước'), custom: L('kỳ trước') }[RP];
  const line = (x, i) => `<div class="rvr ${x.all ? 'all' : ''}">${x.all ? `<div class="rvn"><span class="mut">${tag}</span><b class="num"><strong>${x.name}</strong> ${money(x.now)}</b></div>` : `<div class="rvn"><span class="mut">${tag}</span><b class="num"><button class="tk" data-sb="${esc(x.id)}" aria-pressed="${SH === x.id}"><strong>${x.name}</strong></button> ${money(x.now)}</b></div>`}<div class="rvn"><span class="mut">${L('So {0}', was)}</span><b class="num rvp">${up(x.now, x.was) || '<span class="mut">–</span>'}</b><small class="num">${money(x.was)}</small></div><div class="rvn"><span class="mut">${L('Đơn')}</span><b class="num">${x.n.toLocaleString('vi-VN')}</b></div><div class="rvn"><span class="mut">${L('Trung bình/đơn')}</span><b class="num">${money(x.n ? x.now / x.n : 0)}</b></div>${spanChart(x, x.all ? peak(x) : topS, i)}</div>`;
  return `<section class="rv wide" id="spanbox"><header><h3>${L('Doanh thu theo quán')}</h3><span class="cmpl"><i class="c1"></i>${tag}<i class="c0"></i>${was}</span></header>${rows.map(line).join('')}${rows.some((x) => x.partial) ? `<p class="mut">${L('Kỳ trước chỉ tính tới cùng ngày, cùng giờ với bây giờ.')}</p>` : ''}</section>`;
}
Object.assign(EN, { 'Kỳ này {0}, kỳ trước {1}': 'This period {0}, previous {1}', 'Kỳ này': 'This period', 'kỳ trước': 'previous period', 'hôm qua': 'yesterday', 'hôm kia': 'the day before', 'tuần trước': 'last week', 'tháng trước': 'last month', 'tháng trước nữa': 'the month before', 'năm trước': 'last year', 'so {0}': 'vs {0}', 'kỳ trước {0}': 'previous {0}', 'Kỳ trước chỉ tính tới cùng ngày, cùng giờ với bây giờ.': 'The previous period is counted up to the same day and hour as now.', 'Doanh thu theo quán': 'Sales by store' });
function vReport() {
  $('#v').innerHTML = `<div class="bar flt fbar">${storeSeg()}${periodBar()}</div><div id="rpick"></div><div id="rv"><p class="mut">${L('Đang tải…')}</p></div>`;
  periodWire(vReport);
  loadReport();
}
async function loadReport() {
  const key = RP + RF + RT + storeQuery(), q = new URLSearchParams({ store: storeQuery(), ...Object.fromEntries(spanNow().map((d, i) => [['from', 'to'][i], d])), ...($('#drep') ? Object.fromEntries(spanPrev().map((d, i) => [['pf', 'pt'][i], d])) : {}) }).toString();
  try {
    const [r, { orders }] = await Promise.all([api('GET', '/report?' + q), $('#drep') ? { orders: [] } : api('GET', `/orders?${q}&limit=30`)]);
    if (key !== RP + RF + RT + storeQuery() || !$('#rv')) return;
    RL = r.stores; const shop = (o) => byId(RL, o.store)?.name || L('Chưa có cửa hàng'), count = (x) => x.n.toLocaleString('vi-VN');
    // Gộp các kênh trùng nhau khi cộng nhiều cửa hàng
    const merge = (l) => [...l.reduce((m, c) => { const x = m.get(c.ch); return m.set(c.ch, x ? { ...x, n: x.n + c.n, total: x.total + c.total, vat: (x.vat || 0) + (c.vat || 0), fee: (x.fee || 0) + (c.fee || 0) } : { ...c }); }, new Map()).values()];
    const box = (id, name, l, off) => { const x = Object.fromEntries(['n', 'total', 'vat', 'fee', 'fx', 'off', 'backs', 'back'].map((k) => [k, l.reduce((t, c) => t + (c[k] || 0), 0)])); return { id, name, off, x, ch: l.filter((c) => c.n), n: L('{0} đơn', x.n), title: 'Net', big: money(netX(x)), lines: moneyLines(x, merge(l.filter((c) => c.n))) }; };
    const mineOnly = r.cards.filter((c) => !coOf() || inCo(byId(D.stores, c.store))), of = (id) => mineOnly.filter((c) => (c.store || '') === id), lost = of('');
    const sums = withTotal(box('', L('Tổng'), mineOnly), [...myStores().filter((s) => s.active || of(s.id).length).map((s) => box(s.id, s.name, of(s.id))), ...(lost.length ? [box('-', L('Chưa có cửa hàng'), lost, true)] : [])]);
    $('#rpick').innerHTML = $('#drep') ? spanBox(r) : moneyTable(sums) + storeBox(sums); /* dashboard: bảng Theo cửa hàng nằm đầu cột trái trong lưới báo cáo */
    document.querySelectorAll('[data-sx]').forEach((el) => { const x = SPX_ROWS[+el.dataset.sx]; if (x) spanHover(el, x); });
    each('sb', (k) => { SH = SH === k ? '' : k; loadDash(); }); boxClick($('#drep') ? loadDash : loadReport);
    acts(['rcsv', L('Xuất báo cáo')]);
    $('#rv').innerHTML = `<div class="${$('#drep') ? 'cnt' : 'rep'}">${$('#drep') ? `<section data-col="l" data-ord="0"><h3>${L('Theo cửa hàng')}</h3>${moneyTable(sums)}</section>` : ''}${BRANDS.length && r.brands ? repList(L('Thương hiệu'), r.brands.map((x) => [brandOf(x)?.name || L('Chung'), money(netX(x)), count(x), netX(x)]), L('Thương hiệu'), L('Đơn'), 'Net') : ''}${repList(L('Kênh bán'), r.sources.map((x) => [sourceOf(x), money(netX(x)), count(x), netX(x)]), L('Kênh bán '), L('Đơn'), 'Net', 0, false, false, 'l 1')}${repList(L('Thu theo'), r.modes.map((m) => [L(METHOD[m.mode]), money(netX(m)), count(m), netX(m)]), L('Thanh toán '), L('Đơn'), L('Số tiền'), 0, false, false, 'r 0.1')}${r.promos.length ? repList(L('Khuyến mãi'), r.promos.map((x) => [x.name, '−' + money(x.off), count(x), x.off]), L('Chương trình'), L('Đơn'), L('Giảm'), 0, false, false, 'r 0.2') : ''}${r.cuts?.length ? repList(L('Giảm món tại quầy'), r.cuts.map((x) => [`${x.seller} · ${L(x.why)}`, '−' + money(x.off), L('{0} phần', x.qty.toLocaleString('vi-VN')), x.off])) : ''}${$('#drep') ? '' /* Dashboard: ô Món bán chạy lấy từ /analytics (tách size, có lãi gộp), không lặp ở đây */ : repList(L('Món bán chạy') + (r.promos.length ? ` <span style="font-weight:400">(${L('trước khuyến mãi')})</span>` : ''), r.items.map((x) => [x.name, money(x.total), x.hour ? amount(x, L('giờ')) : L('{0} phần', x.qty.toLocaleString('vi-VN')), x.total]), L('Món '), L('Số lượng'), 'Gross', 10)}${r.tops?.length ? repList(L('Topping và tuỳ chọn'), r.tops.map((x) => [x.name, L('{0} phần', x.qty.toLocaleString('vi-VN')), '', x.qty]), L('Topping'), '', L('Số lượng'), 10, false, false, 'r 4') : ''}${$('#drep') ? '' /* Dashboard: Doanh thu theo quán đã vẽ theo ngày/tháng, bỏ hai ô này */ : RP === 'year' ? repList(L('Theo tháng'), byMonth(r.days).map(([k, d]) => [k.split('-').reverse().join('/'), money(d.total), count(d), d.total]), L('Tháng'), L('Đơn'), 'Net', 0, false, true) : ''}${!$('#drep') && ['week', 'month', 'last'].includes(RP) ? repList(L('Theo ngày'), r.days.map((d) => [d.day.split('-').reverse().slice(0, 2).join('/'), money(netX(d)), count(d), netX(d)]), L('Ngày '), L('Đơn'), 'Net', 0, false, true) : ''}</div>${$('#drep') ? '' : `<section class="wide"><h3>${L('Đơn gần nhất')}</h3>${orderGrid(orders, 'ro', L('Chưa có đơn nào'), shop)}</section>`}`;
    layoutRep(); if ($('#drep')) boxClick(loadDash); // bảng Theo cửa hàng nằm trong #rv: gắn bấm sau khi vẽ
    document.querySelectorAll('[data-ro]').forEach((b) => (b.onclick = () => { const o = orders[b.dataset.ro]; detail(o, loadReport, { cfg: cfgAt(D.cfg, storeOf(o)), place: shop(o), owner: can(user, 'refund') }); }));
    $('#rcsv').onclick = () => exportMenu(q);
  } catch (e) { if ($('#rv')) { if ($('.rep')) toast(e.message, true); else $('#rv').innerHTML = `<p class="err">${esc(e.message)}</p>`; } }
}
// Xuất báo cáo ra Excel (CSV) theo loại, cùng khoảng thời gian và cửa hàng đang chọn. Tải toàn bộ đơn về rồi gộp trên máy
const EXPORTS = () => [['sum', L('Doanh thu tổng hợp'), L('Mỗi ngày một dòng cho từng cửa hàng: đơn, tổng, giảm, VAT, hoa hồng, net, hoàn')], ['bill', L('Doanh thu theo hoá đơn'), L('Mỗi bill một dòng, kèm món')], ['ch', L('Doanh thu theo nền tảng'), L('Tại quán, mang đi, Grab, Shopee… theo cửa hàng')], ['void', L('Đơn huỷ, hoàn'), L('Bill đã huỷ hoặc hoàn tiền: ai huỷ, lý do')], ['item', L('Sản phẩm'), L('Số phần và tiền từng món, từng size')], ['top', L('Topping'), L('Số lần và tiền từng topping')]];
function exportMenu(q) {
  const pop = popup({ title: L('Xuất báo cáo'), body: `<div class="list">${EXPORTS().map(([k, t, d]) => `<button class="row" data-ex="${k}"><span class="g"><b>${t}</b><br><span class="mut">${d}</span></span></button>`).join('')}</div>` });
  pop.main.querySelectorAll('[data-ex]').forEach((b) => (b.onclick = async () => { pop.lock?.(true); b.disabled = true; try { await reportCsv(b.dataset.ex, q); pop.close(); } catch (x) { toast(x.message, true); b.disabled = false; } }));
}
async function reportCsv(kind, q) {
  const all = []; for (let skip = 0; ; skip += 500) { const { orders } = await api('GET', `/orders?${q}&limit=500&skip=${skip}`); all.push(...orders); if (orders.length < 500) break; }
  const shop = (o) => byId(RL, o.store)?.name || '', no = (o) => '#' + String(o.no).padStart(3, '0'), net = (o) => o.total - (o.vat || 0) - feeOf(o), live = all.filter((o) => !o.refund_at); // đã hoàn, huỷ thì không tính doanh thu
  const tally = (list, keyOf, head, rowOf) => { const m = new Map(); for (const o of list) for (const [k, x] of keyOf(o)) { const r = m.get(k) || { k, n: 0, qty: 0, total: 0, off: 0, vat: 0, fee: 0, net: 0, back: 0, seen: new Set() }; r.n += x.n || 0; r.qty += x.qty || 0; r.total += x.total || 0; r.off += x.off || 0; r.vat += x.vat || 0; r.fee += x.fee || 0; r.net += x.net || 0; r.back += x.back || 0; if (x.oid) r.seen.add(x.oid); m.set(k, r); } return [head, ...[...m.values()].sort((a, b) => b.total - a.total || String(a.k).localeCompare(String(b.k))).map(rowOf)]; };
  const sumOf = (o) => ({ n: 1, total: o.total, off: o.discount || 0, vat: o.vat || 0, fee: feeOf(o), net: net(o) });
  let rows, name = kind;
  if (kind === 'bill') rows = [[L('Ngày'), L('Giờ'), L('Cửa hàng'), L('Số đơn'), L('Số tạm'), L('Người bán'), L('Khách'), L('Kênh bán'), L('Mã đơn app'), L('Thanh toán'), L('Khuyến mãi'), L('Giảm'), L('Tổng'), 'VAT', L('Hoa hồng app'), 'Net', L('Hoàn tiền'), L('Lý do hoàn'), L('Món')], ...all.map((o) => [o.day, timeOf(o.at), shop(o), no(o), o.label ? '#' + o.label : '', o.seller, [o.client_name, o.client_phone].filter(Boolean).join(' '), sourceOf(o), o.app_id || '', L(METHOD[o.mode]), o.promo || '', o.discount, o.total, o.vat || 0, feeOf(o), net(o), o.refund_at ? o.total : 0, o.refund_why || '', o.lines.map((l) => `${amount(l, L('giờ'))} x ${itemName(l)}`).join(', ')])];
  else if (kind === 'sum') rows = tally(all, (o) => [[`${o.day}|${shop(o)}`, o.refund_at ? { back: o.total } : sumOf(o)]], [L('Ngày'), L('Cửa hàng'), L('Đơn'), L('Tổng'), L('Giảm'), 'VAT', L('Hoa hồng app'), 'Net', L('Hoàn, huỷ')], (r) => [...r.k.split('|'), r.n, r.total, r.off, r.vat, r.fee, r.net, r.back]).sort((a, b) => (a[0] === L('Ngày') ? -1 : b[0] === L('Ngày') ? 1 : a[0].localeCompare(b[0]) || a[1].localeCompare(b[1])));
  else if (kind === 'ch') rows = tally(live, (o) => [[`${shop(o)}|${sourceOf(o)}`, sumOf(o)]], [L('Cửa hàng'), L('Nền tảng'), L('Đơn'), L('Tổng'), L('Giảm'), 'VAT', L('Hoa hồng app'), 'Net'], (r) => [...r.k.split('|'), r.n, r.total, r.off, r.vat, r.fee, r.net]);
  else if (kind === 'void') rows = [[L('Ngày'), L('Giờ'), L('Cửa hàng'), L('Số đơn'), L('Kênh bán'), L('Tổng'), L('Cách'), L('Lý do'), L('Người làm'), L('Lúc'), L('Món')], ...all.filter((o) => o.refund_at).map((o) => [o.day, timeOf(o.at), shop(o), no(o), sourceOf(o), o.total, o.refund_how === 'void' ? L('Huỷ bill') : L('Hoàn tiền') + (o.refund_how ? ' · ' + L(METHOD[o.refund_how] || o.refund_how) : ''), o.refund_why || '', o.refund_by || '', new Date(o.refund_at).toLocaleString('vi-VN', { timeZone: 'Asia/Ho_Chi_Minh', dateStyle: 'short', timeStyle: 'short' }), o.lines.map((l) => `${amount(l, L('giờ'))} x ${itemName(l)}`).join(', ')])];
  else if (kind === 'item') rows = tally(live, (o) => o.lines.map((l) => [itemName(l), { n: 1, qty: l.hour ? 1 : l.qty, total: l.sum - (l.cut?.off || 0), oid: o.id }]), [L('Món'), L('Số phần'), L('Số đơn'), L('Tiền')], (r) => [r.k, r.qty, r.seen.size, r.total]);
  else rows = tally(live, (o) => o.lines.flatMap((l) => l.tops.map((t) => [t.name, { n: 1, qty: l.hour ? 1 : l.qty, total: t.price * (l.hour ? 1 : l.qty), oid: o.id }])), [L('Topping'), L('Số lần'), L('Số đơn'), L('Tiền')], (r) => [r.k, r.qty, r.seen.size, r.total]);
  saveCsv(`gam-${name}-` + (q.match(/\d{4}-\d{2}-\d{2}/g) || []).slice(0, 2).join('_'), rows);
}
