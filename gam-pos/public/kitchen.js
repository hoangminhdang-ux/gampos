// Màn hình bếp: đơn hiện ngay khi Cashier bấm xong, chạm món hoặc bấm Xong khi pha xong. Hỏi máy chủ mỗi 2 giây, cũ nhất nằm đầu
let user, shop, SHOPS = [], cfg, O = null, V = '', tab = 'wait', KV = store.get('kview') || 'grid', fails = 0, skew = 0, busy = 0, known = null;
// hold: món ở bàn chưa gửi bếp, bếp chưa thấy
const foodOf = (o) => o.lines.map((l, i) => ({ ...l, i })).filter((l) => !l.hour && !l.hold), waiting = () => O.filter((o) => !o.done && foodOf(o).length), finished = () => O.filter((o) => o.done).sort((a, b) => b.done - a.done).slice(0, 30);
const mins = (o) => Math.max(0, Math.floor((Date.now() + skew - o.in) / 60000)), late = (o) => (o.done ? '' : mins(o) >= 10 ? 'w2' : mins(o) >= 5 ? 'w1' : '');
const ago = (o) => (o.done ? L('Xong {0}', timeOf(o.done)) : mins(o) ? L('{0} phút', mins(o)) : L('Mới'));

// ---- Xếp việc ----
// Bill: cũ nhất trước, cộng thêm vài phút cho bill nên đẩy lên. Quá 10 phút luôn đứng đầu. Bill đủ món nằm trên cùng để giao.
const isDone = (o, l) => o.ticks.includes(l.i), left = (o) => foodOf(o).filter((l) => !isDone(o, l)), cups = (l) => l.reduce((n, x) => n + x.qty, 0);
const BATCH = 6; // một mẻ tối đa chừng này ly, để khách tới sau không chen quá nhiều
const last = (o) => left(o).length === 1 && foodOf(o).length > 1; // các món khác xong rồi, chỉ còn một món
// Tab: Tất cả = mọi đơn chưa giao (cả đơn đang làm); Đang làm = đơn đã có món bấm ▶ hoặc ✓ (kể cả đủ món chờ giao); Xong = đã giao
const touched = (o) => left(o).length < foodOf(o).length || foodOf(o).some((l) => begun(o, l.i));
const score = (o) => { const m = (Date.now() + skew - o.in) / 60000; return (left(o).length ? 0 : 1e4) + (m >= 10 ? 100 : 0) + m + (last(o) ? 3 : 0) + (o.app ? 2 : 0); };
const queueOf = () => waiting().sort((a, b) => score(b) - score(a) || a.in - b.in);
const why = (o) => (!left(o).length ? L('Đủ món') : mins(o) >= 10 ? L('Trễ') : last(o) ? L('Còn 1 món') : o.app ? L('Tài xế chờ') : '');
// Mẻ: lấy món đầu tiên của bill gấp nhất, rồi gom món cùng tên cùng size ở các bill sau. Mẻ đã bấm "Bắt đầu" thì giữ nguyên, đơn mới không chen vào
// Món đã bắt đầu nằm trên máy chủ (o.made), nên mọi iPad trong bếp thấy cùng các mẻ đang làm
const begun = (o, i) => o.made[i];
function plan() {
  const all = queueOf().flatMap((o) => left(o).map((l) => ({ o, l, id: o.id + ':' + l.i, key: itemName(l), qty: l.qty }))), used = new Set(), out = [];
  for (const a of all.filter((x) => begun(x.o, x.l.i)).sort((x, y) => begun(x.o, x.l.i) - begun(y.o, y.l.i))) { if (used.has(a.id)) continue; const u = all.filter((x) => x.key === a.key && begun(x.o, x.l.i) === begun(a.o, a.l.i)); u.forEach((x) => used.add(x.id)); out.push({ key: a.key, on: true, list: u }); }
  for (const a of all) { if (used.has(a.id)) continue; const u = []; for (const x of all) if (!used.has(x.id) && x.key === a.key && (!u.length || cups(u) + x.qty <= BATCH)) { u.push(x); used.add(x.id); } out.push({ key: a.key, on: false, list: u }); }
  return out;
}
const extra = (l) => [...(l.combo || []).map((c) => `${c.qty * (l.qty || 1)} ${c.name}${c.size ? ' ' + c.size : ''}`), ...l.tops.map((t) => t.name), l.note].filter(Boolean).join(', ');
// Trong một mẻ, ly giống hệt nhau gộp một dòng: 2 ly Ít đá, 1 ly Không đường, kèm số bill
function kinds(b) { const m = new Map(); for (const u of b.list) { const k = extra(u.l), x = m.get(k) || { t: k, n: 0, us: [] }; x.n += u.qty; x.us.push(u); m.set(k, x); } return [...m.values()].sort((x, y) => !!x.t - !!y.t); }
const lateTem = () => cfg.tprinter === '1' && cfg.tlate !== '0', temOf1 = (l) => l.reduce((n, u) => n + (cfg.noTem?.has(u.o.lines[u.l.i].item || u.o.lines[u.l.i].id) ? 0 : u.o.lines[u.l.i].qty), 0); // số tem của các món này
// Nhãn giải thích (tạm thời, để quen cách xếp): mẻ đang làm / làm ngay / làm sau
const batch = (b, k, big) => `<article class="kb ${b.on ? 'go' : ''} ${big ? 'big' : ''}" data-b="${k}"><p class="ktag">${b.on ? L('Đang làm') : big ? L('Làm ngay') : L('Mẻ tiếp theo')}</p><header><b class="num">${cups(b.list)}</b><strong>${esc(b.key)}</strong></header><ul>${kinds(b).map((x) => `<li><b>${x.n}</b><span class="${x.t ? 'nt' : 'mut'}">${esc(x.t || L('Thường'))}</span><em>${x.us.map((u) => `<button data-u="${esc(u.id)}">${esc(shortNo(u.o))}</button>`).join('')}</em></li>`).join('')}</ul>${big || b.on ? `<div class="kf">${!b.on ? `<button class="btn ${lateTem() && temOf1(b.list) ? 'main' : ''}" data-go1>${lateTem() && temOf1(b.list) ? L('Làm, in {0} tem', temOf1(b.list)) : L('Bắt đầu')}</button>` : cfg.tprinter === '1' && temOf1(b.list) ? `<button class="btn" data-re>${L('In lại tem')}</button>` : ''}<button class="btn ${!b.on && lateTem() && temOf1(b.list) ? '' : 'main'}" data-all>${cups(b.list) === 1 ? L('Xong') : L('Xong cả {0}', cups(b.list))}</button></div>` : ''}</article>`;
const rest = (o) => left(o).filter((l) => !begun(o, l.i)).map((l) => ({ o, l })); // món chưa làm, chưa bắt đầu
const card = (o, isNew, hot, rank) => { const w = o.done ? '' : why(o), full = !o.done && !left(o).length; return `<article class="kc ${late(o)} ${isNew ? 'new' : ''} ${full ? 'full' : ''} ${o.app ? '' : 'cnt'} ${NAG.id === o.id && Date.now() - NAG.t < 8500 ? 'nag' : ''}" data-o="${esc(o.id)}" ${chStyle(o.app || o.ch_name)}><div class="kh"><b>${esc(shortNo(o))}</b><i>${brandOf(o) ? esc(brandOf(o).name) + ' · ' : ''}${esc(o.app || sourceOf(o))}</i><time>${ago(o)}</time></div>${foodOf(o).map((l) => { const dn = !o.done && isDone(o, l), go = !o.done && !dn && begun(o, l.i); return `<div class="kl ${go ? 'go' : ''} ${dn ? 'dn' : ''}" data-l="${l.i}"><span><strong>${esc(itemName(l))}</strong>${l.tops.length ? `<small>${esc(l.tops.map((t) => t.name).join(', '))}</small>` : ''}${l.note ? `<small class="nt">${esc(l.note)}</small>` : ''}</span><b class="kq">x${l.qty}</b>${o.done ? '' : dn ? `<span class="ka"><button class="kib" data-ud aria-label="${L('Hoàn tác')}" title="${L('Hoàn tác')}">${KI.undo}</button></span>` : `<span class="ka"><button class="kib ${go ? 'on' : ''}" data-st aria-pressed="${!!go}" aria-label="${go ? L('Đang làm, bấm để bỏ') : L('Bắt đầu')}" title="${go ? L('Đang làm, bấm để bỏ') : L('Bắt đầu')}">${KI.play}</button><button class="kib ok" data-dn aria-label="${L('Xong')}" title="${L('Xong')}">${KI.check}</button></span>`}</div>`; }).join('')}<div class="kf ki">${cfg.tprinter === '1' && cupsOf(cfg, o).length ? `<button class="kib pr kit" data-tem>${KI.print}<span>${L('In tem · {0}', cupsOf(cfg, o).length)}</span></button>` : ''}${o.done ? `<button class="kib kit" data-back>${KI.undo}<span>${L('Mở lại đơn')}</span></button><button class="kib kit" data-ring>${KI.bell}<span>${L('Báo lại khách')}</span></button>` : `<button class="kib cp kit ${full ? 'on' : ''}" data-done>${KI.all}<span>${o.web ? L('Xong, báo khách') : L('Xong cả đơn')}</span></button>`}</div></article>`; };
// Cột Theo món: chỉ gom món chưa xong của mọi đơn đang chờ (gồm cả món đang làm), món gấp hơn đứng trước. Không có nút, chỉ để xem cần pha bao nhiêu
const sums = (w) => { const g = new Map(); for (const o of w) for (const l of left(o)) { const k = itemName(l), x = g.get(k) || { key: k, list: [] }; x.list.push({ o, l, id: o.id + ':' + l.i, qty: l.qty }); g.set(k, x); } return [...g.values()].map((b) => `<article class="kb sum"><header><strong>${esc(b.key)}</strong>${((n) => (n ? `<em class="kon" title="${L('{0} đang làm', n)}">${KI.play}${n}</em>` : ''))(cups(b.list.filter((u) => begun(u.o, u.l.i))))}<b class="num">${cups(b.list)}</b></header>${kinds(b).some((x) => x.t) ? `<ul>${kinds(b).map((x) => `<li><span class="${x.t ? 'nt' : 'mut'}">${esc(x.t || L('Thường'))}</span><b>${x.n}</b></li>`).join('')}</ul>` : ''}</article>`); };
// Biểu tượng nút trên màn hình bếp
const svgI = (d) => `<svg viewBox="0 0 24 24" aria-hidden="true">${d}</svg>`;
const KI = { bell: svgI('<path d="M6 16V11a6 6 0 0 1 12 0v5l1.500 2h-15zM9.500 20.500a2.500 2.500 0 0 0 5 0"/>'), play: svgI('<path d="M8 5.5v13l10.500-6.500z"/>'), check: svgI('<path d="M5 12.500l4.500 4.500L19 7.500"/>'), undo: svgI('<path d="M9 7H5V3"/><path d="M5.500 7A8 8 0 1 1 4 12"/>'), print: svgI('<path d="M7 9V4h10v5"/><rect x="3.500" y="9" width="17" height="8" rx="2"/><path d="M7 14h10v6H7z"/>'), all: svgI('<path d="M5 8h14l-1.200 11.500a1.500 1.500 0 0 1-1.500 1.300H7.700a1.500 1.500 0 0 1-1.500-1.300z"/><path d="M9 8V6.500a3 3 0 0 1 6 0V8"/><path d="M9.300 14.300l2 2 3.700-4"/>'), list: svgI('<path d="M4 6h16M4 12h16M4 18h16"/>'), grid: svgI('<rect x="4" y="4" width="7" height="16" rx="1.500"/><rect x="13" y="4" width="7" height="16" rx="1.500"/>') };
// Kiểu lưới: xếp thẻ kiểu Pinterest, thẻ tiếp theo vào cột đang thấp hơn, không chừa khoảng trống. Thứ tự vẫn trái → phải theo độ gấp
// Chỗ hẹp (iPad dọc, điện thoại) thì 1 cột cho đủ chỗ
function masonry() {
  const g = $('.kg.kv-grid'); if (!g) return; if (g.clientWidth < 740) return g.classList.add('one'); const cards = [...g.querySelectorAll(':scope > .kc')]; if (!cards.length) return;
  const cols = [0, 1].map(() => Object.assign(document.createElement('div'), { className: 'kcol' })); g.append(...cols);
  for (const c of cards) { const t = cols[0].offsetHeight <= cols[1].offsetHeight ? cols[0] : cols[1]; t.append(c); }
}
let down = false, owe = null, undo = null; // down: ngón tay đang chạm thì khoan vẽ lại, kẻo nút nhảy chỗ
function draw(fresh = []) {
  if (down) { owe = [...(owe || []), ...fresh]; return; }
  const w = queueOf(), l = tab === 'wait' ? w : tab === 'work' ? w.filter(touched) : finished(), P = [], first = P.findIndex((b) => !b.on), hot = new Set(P.filter((b, k) => b.on || k === first).flatMap((b) => b.list.map((u) => u.id))), at = ['.kg', '.kp'].map((q) => $(q)?.scrollTop || 0), n = cups(w.flatMap(left));
  $('#app').innerHTML = `<main class="kt"><header><div class="khl"><b>${L('Bếp')}</b><button class="btn me kst" id="me" aria-haspopup="menu" aria-expanded="false"><span>${esc(shop.name)}</span>${ARROW}</button></div><div class="khr"><nav class="seg">${[['wait', L('Tất cả'), w.length], ['work', L('Đang làm'), w.filter(touched).length, 'kwk'], ['done', L('Xong')]].map(([k, t, x, c]) => `<button data-tab="${k}" class="${k === tab ? 'on' : ''}">${t}${x ? `<em class="${c || ''}">${x}</em>` : ''}</button>`).join('')}</nav>${fails > 3 ? `<small>${L('Mất kết nối, đơn mới chưa hiện')}</small>` : ''}<nav class="kvw" aria-label="${L('Kiểu xem')}">${[['list', KI.list, L('Danh sách')], ['grid', KI.grid, L('Lưới 2 cột')]].map(([k, ic, t]) => `<button data-kv="${k}" aria-pressed="${KV === k}" aria-label="${t}" title="${t}">${ic}</button>`).join('')}</nav></div></header><div class="kw">${tab !== 'done' && n ? `<aside class="kp"><h2 class="kpt">${L('Tất cả món')}</h2>${sums(w).join('')}</aside>` : ''}<section class="kg ${KV === 'list' ? 'kv-list' : 'kv-grid'}">${l.map((o, i) => card(o, fresh.includes(o.id), hot, tab === 'wait' ? i + 1 : 0)).join('') || `<p class="kn">${tab === 'wait' ? L('Chưa có đơn nào đang chờ') : tab === 'work' ? L('Chưa có đơn đang làm') : L('Chưa có đơn nào xong trong 3 giờ qua')}</p>`}</section></div>${undo ? `<div class="ku"><span>${esc(undo.t)}</span><button>${L('Hoàn tác')}</button></div>` : ''}</main>`;
  masonry();
  ['.kg', '.kp'].forEach((q, k) => { if ($(q)) $(q).scrollTop = at[k]; });
  // Nút cửa hàng bên trái: đổi cửa hàng (nếu được xem nhiều quán), chuyển sang app khác, đăng xuất (gộp nút tài khoản bên phải cũ)
  $('#me').onclick = (e) => dropMenu(e.currentTarget, user, [...(user.role === 'owner' || !user.store ? SHOPS.filter((s) => s.id !== shop.id).map((s) => [L('Chuyển sang {0}', s.name), () => { store.set('store', s.id); location.reload(); }]) : []), [NAG.on() ? L('Tắt nhắc đơn bằng giọng') : L('Bật nhắc đơn bằng giọng'), () => { store.set('knag', NAG.on() ? 'off' : null); toast(NAG.on() ? L('Đã bật nhắc đơn bằng giọng') : L('Đã tắt nhắc đơn bằng giọng')); }], ...spaceLinks(user, 'kitchen'), [L('Đăng xuất'), logout]]);
  document.querySelectorAll('[data-kv]').forEach((b) => (b.onclick = () => { KV = b.dataset.kv; store.set('kview', KV); draw(); }));
  document.querySelectorAll('[data-tab]').forEach((b) => (b.onclick = () => { tab = b.dataset.tab; draw(); $('.kg').scrollTop = 0; }));
  if (undo) $('.ku button').onclick = () => { const u = undo; undo = null; if (u.back) begin(u.back, true); u.list.forEach(([o, t, d]) => { const x = O.find((y) => y.id === o); if (x) put(x, t, d); }); draw(); };
  document.querySelectorAll('[data-b]').forEach((e) => {
    const b = P[e.dataset.b];
    if ($('[data-go1]', e)) $('[data-go1]', e).onclick = () => { const l = kinds(b).flatMap((x) => x.us); keepUndo([], L('Đang làm {0} {1}', cups(l), b.key)); undo.back = l; begin(l); };
    if ($('[data-re]', e)) $('[data-re]', e).onclick = (v) => reprint(v.currentTarget, kinds(b).flatMap((x) => x.us));
    if ($('[data-all]', e)) $('[data-all]', e).onclick = () => finish(b.list, L('Xong {0} {1}', cups(b.list), b.key));
    e.querySelectorAll('[data-u]').forEach((x) => (x.onclick = () => { const u = b.list.find((y) => y.id === x.dataset.u); finish([u], L('Xong {0} {1}', u.qty, b.key) + ' ' + shortNo(u.o)); }));
  });
  document.querySelectorAll('[data-o]').forEach((c) => {
    const o = O.find((o) => o.id === c.dataset.o), on = (s, f) => c.querySelectorAll(s).forEach((b) => (b.onclick = () => f(b)));
    const li = (b) => +b.closest('[data-l]').dataset.l;
    on('[data-st]', (b) => begin([{ o, l: o.lines[li(b)] ? { ...o.lines[li(b)], i: li(b) } : { i: li(b) } }], b.ariaPressed === 'true', cfg.tlate !== '1')); // đang làm thì bấm lại là bỏ. In tem món đó nếu quán chọn in khi bấm ▶
    on('[data-dn]', (b) => finish([{ o, l: { i: li(b) } }], '', true));
    on('[data-ud]', (b) => { const i = li(b); put(o, o.ticks.filter((x) => x !== i), false); });
    on('[data-ring]', async (b) => { b.disabled = true; try { await api('PUT', '/kitchen/' + o.id, { store: shop.id, ring: true }); toast(L('Đã báo lại khách')); } catch (x) { toast(x.message, true); } b.disabled = false; });
    on('[data-done]', async () => { keepUndo([o], L('Xong đơn {0}', shortNo(o)), o.web); await put(o, o.ticks, true); if (o.web && o.done) toast(L('Đã báo khách xuống lấy {0}', shortNo(o))); }); on('[data-back]', async () => { await begin(foodOf(o).map((l) => ({ o, l })), true); put(o, [], false); });
    on('[data-tem]', (b) => reprint(b, foodOf(o).map((x) => ({ o, l: x })))); // in tem cả đơn, mỗi ly một tem
  });
}
// Đánh dấu xong nhiều ly một lần, ở nhiều bill. Bill đủ món thì tự xong, riêng đơn web phải bấm nút vì khách sẽ nhận thông báo
// quiet: tích từng món (ô check tự bỏ tích được) nên không hiện thanh Hoàn tác, trừ khi tích xong cả đơn và đơn tự chuyển sang Vừa xong
function finish(list, t, quiet) {
  const os = [...new Set(list.map((u) => u.o.id))].map((x) => O.find((o) => o.id === x)).filter(Boolean), all = os.filter((o) => !o.web && foodOf(o).every((l) => o.ticks.includes(l.i) || list.some((u) => u.o.id === o.id && u.l.i === l.i)));
  if (!quiet) keepUndo(os, t); else if (all.length) keepUndo(os, L('Xong đơn {0}', shortNo(all[0])));
  for (const o of os) { const ticks = [...new Set([...o.ticks, ...list.filter((u) => u.o.id === o.id).map((u) => u.l.i)])]; put(o, ticks, !o.web && foodOf(o).every((l) => ticks.includes(l.i))); }
}
// ---- Nhắc bếp bằng giọng ----
// Đơn quá 5 phút chưa ai bấm làm; từ 5 đơn chưa làm dồn lại; đơn đã làm mà quá 12 phút chưa xong. Mỗi đơn nhắc lại sau 3 phút, tối đa 4 lần, hai lời nhắc cách nhau ít nhất 40 giây. Đơn quá 45 phút coi như bỏ quên, không nhắc nữa
const NAG = { on: () => store.get('knag') !== 'off', by: new Map(), last: 0, many: 0, id: '', t: 0 }, noKeys = (o) => [...(shortNo(o).replace(/\D/g, '').replace(/^0+(?=\d)/, '').slice(-4))].map((d) => 'd' + d);
function nag() {
  if (!NAG.on() || !O || fails > 3) return; const now = Date.now(); if (now - NAG.last < 40000) return;
  for (const id of NAG.by.keys()) if (!O.some((o) => o.id === id && !o.done)) NAG.by.delete(id);
  const w = queueOf().filter((o) => left(o).length && mins(o) < 45), idle = w.filter((o) => !touched(o)).sort((a, b) => a.in - b.in), due = (o, gap) => { const x = NAG.by.get(o.id); return !x || (x.n < 4 && now - x.at >= gap); };
  const late1 = idle.find((o) => mins(o) >= 5 && due(o, 180000)), many = idle.length >= 5 && now - NAG.many >= 300000, slow = w.find((o) => touched(o) && mins(o) >= 12 && due(o, 300000)), o = many ? late1 || idle[0] : late1 || slow; if (!o) return;
  const x = NAG.by.get(o.id) || { n: 0 }; NAG.by.set(o.id, { n: x.n + 1, at: now }); NAG.last = now; if (many) NAG.many = now; NAG.id = o.id; NAG.t = now; draw();
  toast(many ? L('Đang dồn {0} đơn chưa làm, làm trước {1}', idle.length, shortNo(o)) : o === late1 ? L('{0} chờ {1} phút, chưa ai bấm làm', shortNo(o), mins(o)) : L('{0} đã {1} phút chưa xong', shortNo(o), mins(o)), true);
  clipSeq([many ? 'k-many' : o === late1 ? 'k-late' : 'k-slow', ...noKeys(o)]).catch(() => {}); setTimeout(() => draw(), 9000);
}
let undoT; function keepUndo(os, t, no) { clearTimeout(undoT); undo = no ? null : { t, list: os.map((o) => [o.id, o.ticks, !!o.done]) }; undoT = setTimeout(() => { undo = null; draw(); }, 8000); }
addEventListener('pointerdown', () => { down = true; }); for (const e of ['pointerup', 'pointercancel']) addEventListener(e, () => setTimeout(() => { down = false; if (owe) { const f = owe; owe = null; draw(f); } }, 60));
// Bắt đầu làm: ghi lên máy chủ trước, máy chủ cho biết món nào do iPad này nhận thì mới in tem món đó. back: bỏ, chưa làm nữa
// quiet: chỉ ghi đang làm, không in tem. Quán chọn In tem khi = Bếp bấm ▶ thì ▶ in tem món đó, còn lại chỉ in bằng nút In tem
async function begin(list, back, quiet) {
  const l = list.filter((u) => !!begun(u.o, u.l.i) === !!back); if (!l.length) return; const t = Date.now() + skew, was = l.map((u) => u.o.made[u.l.i]);
  l.forEach((u) => { back ? delete u.o.made[u.l.i] : (u.o.made[u.l.i] = t); }); draw(); busy++; let r;
  try { r = await api('POST', '/kitchen', { store: shop.id, list: l.map((u) => [u.o.id, u.l.i]), back: !!back }); } catch (e) { l.forEach((u, k) => { was[k] ? (u.o.made[u.l.i] = was[k]) : delete u.o.made[u.l.i]; }); draw(); toast(e.message, true); }
  busy--; V = ''; if (!r || back || quiet || !lateTem()) return;
  await temFor(l.filter((u) => r.mine.some(([o, i]) => o === u.o.id && i === u.l.i)), true).catch((e) => toast(e.message, true));
}
const temFor = (l, tell) => { const t = temOf(cfg, l.map((u) => ({ o: u.o, i: u.l.i }))); if (tell && t.length) toast(L('Đang in tem')); return sendSlips(cfg, [], t); }; // tell: bấm ▶ thì hiện dòng báo ở dưới, món không có tem thì thôi. Máy in lỗi thì dòng báo lỗi thay vào
async function reprint(b, l) { b.disabled = true; try { await temFor(l); toast(L('Đã gửi máy in')); } catch (e) { toast(e.message, true); } b.disabled = false; }
// Hiện ngay rồi mới gửi lên. Gửi không được thì trả đơn về như cũ
// Đơn vừa xong: bản sao của thẻ bay vào tab Xong rồi tab Xong nháy lên, để biết đơn đã chuyển qua đó
function flyDone(id) {
  const c = document.querySelector(`.kc[data-o="${CSS.escape(id)}"]`); if (!c || tab === 'done') return () => {};
  const r = c.getBoundingClientRect(), f = c.cloneNode(true); f.classList.add('kfly'); Object.assign(f.style, { left: r.left + 'px', top: r.top + 'px', width: r.width + 'px', height: r.height + 'px' }); document.body.append(f);
  return () => {
    const t = $('[data-tab=done]'); if (!t || matchMedia('(prefers-reduced-motion: reduce)').matches) return f.remove();
    const q = t.getBoundingClientRect(), dx = q.left + q.width / 2 - (r.left + r.width / 2), dy = q.top + q.height / 2 - (r.top + r.height / 2);
    f.animate([{ transform: 'none', opacity: 1 }, { transform: `translate(${dx}px, ${dy}px) scale(.08)`, opacity: .3 }], { duration: 650, easing: 'cubic-bezier(.5,0,.2,1)' }).onfinish = () => { f.remove(); const b = $('[data-tab=done]'); b?.animate([{ transform: 'scale(1)' }, { transform: 'scale(1.25)', background: '#1d7f46', color: '#fff' }, { transform: 'scale(1)' }], { duration: 500, easing: 'ease-out' }); };
  };
}
async function put(o, ticks, done) {
  const fly = done && !o.done ? flyDone(o.id) : null;
  const was = [o.ticks, o.done]; o.ticks = ticks; o.done = done ? Date.now() + skew : null; draw(); fly?.(); busy++;
  try { await api('PUT', '/kitchen/' + o.id, { store: shop.id, ticks, done }); } catch (e) { [o.ticks, o.done] = was; draw(); toast(e.message, true); }
  busy--; V = '';
}
async function poll() {
  const b0 = busy;
  try {
    const r = await api('GET', `/kitchen?store=${shop.id}&v=${V}`), was = fails; fails = 0;
    if (r.v && !busy && !b0) { // đang gửi thì bỏ lần đọc này, để món vừa chạm không nhảy về cũ
      V = r.v; skew = r.now - Date.now(); O = r.orders; const ids = waiting().map((o) => o.id), fresh = known ? ids.filter((x) => !known.has(x)) : []; known = new Set(O.map((o) => o.id)); if (fresh.length) ding(); draw(fresh);
    } else if (was > 3) draw();
  } catch (e) { if (++fails === 4) draw(); }
  setTimeout(poll, 2000);
}
(async () => {
  user = await login(['sell']);
  try {
    const d = await api('GET', '/menu').catch((e) => { const m = store.get('menu'); if (!m || (e.status >= 400 && e.status < 500)) throw e; return m; }), open = d.stores.filter((s) => s.active), k = (user.role !== 'owner' && user.store) || store.get('store');
    SHOPS = open; BRANDS = d.brands || []; shop = open.find((s) => s.id === k) || open[0]; if (!shop) throw new Error(L('Chưa có cửa hàng'));
    cfg = cfgAt(d.cfg, shop); cfg.noTem = noTemOf(d);
  } catch (e) { return failScreen(e); }
  O = []; draw(); audio(); document.addEventListener('click', audio);
  if (snd?.state !== 'running') toast(L('Chạm vào màn hình một lần để bật tiếng báo'));
  poll(); setInterval(nag, 5000); setInterval(() => draw(), 15000); let rz; addEventListener('resize', () => { clearTimeout(rz); rz = setTimeout(() => draw(), 200); }); // xoay iPad: xếp lại lưới
  const awake = () => { if (!document.hidden) navigator.wakeLock?.request('screen').catch(() => {}); }; awake(); document.addEventListener('visibilitychange', awake); document.addEventListener('click', awake); // màn hình không tự tắt
})();
