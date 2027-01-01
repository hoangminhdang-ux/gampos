// Workspace Cashier: bán hàng trên tablet. Hai tab: Mới (bán hàng) và Lịch sử (đơn hôm nay)
window.OFFLINE_OK = true;
let user, cfg, cats = [], prods = [], groups = {}, best = [], cat = '', find = '', cart = store.get('cart') || [], type = '', app = '', appId = '', appOff = 0, appFee = null, who = null, pick = '', view = 'new', web = store.get('web'), tbl = ''; // tbl: số bàn của đơn tại quán // type: mã kênh, hoặc 'app' khi bán qua app và app là mã kênh đó. web: đơn khách tự gọi đang mở trong giỏ {id, no, memo, tag}. who: khách {phone, name}
const WAITER = addr().startsWith('#waiter'); // Waiter App: Cashier chỉ còn phần gọi tại bàn, cho điện thoại nhân viên phục vụ
let tab = null; // bill đang treo ở bàn (quán gọi tại bàn): { id, tbl, sent: số dòng đã gửi bếp }
try { [type, app, appId, who, pick = '', view = 'new', tbl = '', tab = null, appOff = 0, appFee = null] = JSON.parse(sessionStorage.getItem('ord')) || [type, app, appId, who, pick, view, tbl, tab, appOff, appFee]; sessionStorage.removeItem('ord'); } catch {}
// Về màn hình chính (để đổi ngôn ngữ chẳng hạn) rồi quay lại thì đơn đang làm vẫn còn
const keepOrder = () => { try { sessionStorage.setItem('ord', JSON.stringify([type, app, appId, who, pick, view, tbl, tab, appOff, appFee])); } catch {} };
const gross = () => cart.reduce((s, l) => s + Math.round(l.unit * l.qty), 0);
let promos = [], stores = [], here = store.get('store'); // here: mã quán của tablet này
// Kênh đang bán ở quán này. Các kênh trả qua app gom vào một nút App; chưa chọn app nào thì hiện món của mọi app.
let channels = [];
const chans = () => { const on = stores.find((s) => s.id === here)?.channels || []; return channels.filter((c) => on.includes(c.id)); };
const isApp = (c) => c.kind === 'app', noId = (i) => !!channels.find((c) => c.id === i)?.noid, ids = (l) => l.map((c) => c.id), nameOf = (i) => channels.find((c) => c.id === i)?.name || '';
const now = () => (type !== 'app' ? [type] : app ? [app] : ids(chans().filter(isApp)));
// Dịch vụ (phòng họp, TV, sảnh): mọi nhóm dịch vụ gom vào một nhóm Dịch vụ ở cuối menu. Nút đặt online bên Admin chỉ dành cho khách, thu ngân luôn bán được
let svcs = new Set(); const isSvc = (p) => svcs.has(p.cat), tabOf = (p) => (isSvc(p) ? 'svc' : p.cat);
// Thương hiệu: kênh sàn thuộc thương hiệu nào thì chỉ bán món của thương hiệu đó và món chung; quầy và kênh chung bán hết
let CATB = new Map();
const brandNow = () => (type === 'app' && app ? channels.find((c) => c.id === app)?.brand || '' : '');
const chNow = () => (type === 'app' ? app || '' : type), brandSold = (bid) => { const m = bid ? BRANDS.find((b) => b.id === bid)?.sold : (() => { try { return JSON.parse(cfg.brand_sold || '{}'); } catch { return {}; } })(); return !m || !Object.keys(m).length || soldIn(m, here, chNow()); }; // thương hiệu bán ở quán này, kênh này? (Thiết lập › Thương hiệu)
const brandOk = (p) => { const b = brandNow(), pb = CATB.get(p.cat) || ''; return (!b || !pb || pb === b) && brandSold(pb); };
const sells = (p, cs = ids(chans())) => !p.rd && p.unit !== 'month' && (p.sale || (isSvc(p) && p.price > 0)) && cs.some((c) => soldIn(p.sold, here, c)); // rd: món R&D đang thử, chưa bán. Phòng thuê tháng không bán ở quầy
const lineOk = (l) => { if (l.id === 'fee-line' || l.book || type === 'booking') return true; /* phụ thu, dòng đặt phòng: không theo kênh bán của món */ const p = prods.find((x) => x.id === l.id); return !!p && sells(p, now()); };
// pick: '' là mặc định, các mã chương trình thu ngân chọn (cách nhau dấu phẩy), hoặc 'none' là không giảm
// Giảm riêng một món: {kind: 'pct' | 'amt', v, why}. Áp dụng cho mọi kênh, kể cả app.
const cutOn = (l) => l.cut || null, cutText = (c) => `−${c.kind === 'pct' ? c.v + '%' : money(c.v)} · ${L(c.why)}`;
const mostCut = () => (can(user, 'refund') ? 100 : Number(cfg.cut_max ?? 50)), mayCut = () => mostCut() > 0;
let PTC = {}; // { loại sản phẩm: [mã nhóm] } cho khuyến mãi "cả đơn" theo loại
const deal = (at = Date.now(), list = cart) => ({ store: here, ch: type === 'app' ? app : type, ptcats: PTC, web: !!web, app: type === 'app', appoff: type === 'app' ? appOff : 0, appName: type === 'app' ? nameOf(app) : '', at, pick, voucher: vch, lines: list.filter((l) => l.id !== 'fee-line').map((l) => ({ item: l.id, cat: prods.find((p) => p.id === l.id)?.cat, qty: l.qty, base: l.unit - l.addons.reduce((s, a) => s + a.price, 0), sum: Math.round(l.unit * l.qty), cut: cutOn(l) })) });
let vch = null; // mã giảm giá khách đưa, máy chủ đã kiểm tra: {code, kind, v, cap, min, name}
const promo = (at) => bestPromo(promos, deal(at));
const picks = () => promos.filter((p) => promoRuns(p, deal())); // mọi chương trình đang chạy ở quán này, kênh này
// Tự tách bill: giỏ có cả phòng/thiết bị (đặt phòng) lẫn đồ ăn uống thì thu một lần nhưng ghi hai bill — đồ ăn uống theo kênh đang chọn, đặt phòng vào kênh Đặt phòng — để doanh thu cho thuê không lẫn vào F&B
const svcLine = (l) => !!l.book || isSvc(prods.find((p) => p.id === l.id) || {});
const partsOf = () => { if (type === 'app' || type === 'booking' || !cart.some(svcLine) || cart.every(svcLine)) return null; const fb = cart.filter((l) => !svcLine(l)), bk = cart.filter(svcLine); const mk = (list, ch, useV) => { const d = bestPromo(promos, { ...deal(Date.now(), list), ch, voucher: useV ? vch : null }), g = list.reduce((t, l) => t + Math.round(l.unit * l.qty), 0); return { list, ch, pr: d, total: g - (d?.off || 0) }; }; return [mk(fb, type, true), mk(bk, 'booking', false)]; };
const sum = () => { const p = partsOf(); return p ? p[0].total + p[1].total : gross() - (promo()?.off || 0); };
// Có mạng thì lấy menu mới và cất lại; mất mạng thì dùng bản đã cất.
async function load() {
  let d;
  try { d = await api('GET', '/menu'); (d.stores || []).forEach((s) => { delete s.path; delete s.status; delete s.pcpath; delete s.tpath; delete s.tstatus; }); delete d.companies; store.set('menu', d); }
  catch (e) { d = store.get('menu'); if ((e.status >= 400 && e.status < 500) || !d) throw e; }
  stores = d.stores || []; channels = d.channels || []; BRANDS = d.brands || []; cfg = cfgAt({ ...d.cfg, web: d.web || '' }, stores.find((s) => s.id === here)); promos = d.promos || []; groups = Object.fromEntries(d.tops.map((g) => [g.id, g])); svcs = new Set(d.cats.filter((c) => c.service).map((c) => c.id)); prods = d.items.filter((p) => sells(p));
  cfg.noTem = noTemOf(d); voiceTrain(d.voice);
  CATB = new Map(d.cats.map((c) => [c.id, c.brand || '']));
  PTC = {}; for (const c of d.cats) (PTC[c.ptype || (c.service ? 'space' : 'food')] ||= []).push(c.id);
  cats = d.cats.filter((c) => !c.service && (c.ptype !== 'partner' || stores.find((s) => s.id === here)?.partner) && prods.some((p) => p.cat === c.id)); // hàng ký gửi chỉ ở quán có bật
  if (prods.some(isSvc) && stores.find((s) => s.id === here)?.booking) cats.push({ id: 'svc', name: L('Đặt phòng') }); // quán bật Bookings mới có nhóm này
  best = (d.best || []).map((i) => prods.find((p) => p.id === i)).filter(Boolean);
  cats.unshift({ id: 'all', name: L('Tất cả') }, ...(best.length ? [{ id: 'best', name: L('Bán chạy') }] : []));
  if (!cats.some((c) => c.id === cat)) cat = 'all';
  reprice();
}
// Giỏ đang mở, hoặc đơn giữ vừa mở lại, tính theo giá mới nhất
function reprice() {
  const all = Object.values(groups).flatMap((g) => g.list);
  for (const l of cart) {
    const p = prods.find((x) => x.id === l.id), base = p && (l.size ? p.sizes.find((z) => z.id === l.size.id)?.price : p.price);
    if (base == null) continue;
    for (const t of l.addons) t.price = all.find((x) => x.id === t.id)?.price ?? t.price;
    l.unit = base + l.addons.reduce((s, t) => s + t.price, 0);
  }
}
// Thu ngân luôn bán ở cửa hàng của tài khoản mình. Chỉ Quản lý đổi được cửa hàng, bấm tên cửa hàng ở góc trái trên.
const setStore = async (id) => { here = id; store.set('store', id); await load(); cart = cart.filter((l) => prods.some((p) => p.id === l.id)); store.set('cart', cart); };
function changeStore() {
  const pop = popup({ title: L('Đổi cửa hàng'), body: `<div class="list">${stores.filter((s) => s.active).map((s) => `<button class="row" data-st="${esc(s.id)}"><span class="g">${s.id === here ? `<b>${esc(s.name)}</b>` : esc(s.name)}</span>${s.id === here ? '<span>✓</span>' : ''}</button>`).join('')}</div>` });
  pop.main.querySelectorAll('[data-st]').forEach((b) => (b.onclick = async () => { try { if (b.dataset.st !== here) { await setStore(b.dataset.st); shell(); } pop.close(); } catch (e) { toast(e.message, true); } }));
}
function pickStore() {
  const open = stores.filter((s) => s.active), set = setStore;
  if (open.length === 1) return set(open[0].id);
  return new Promise((done) => {
    $('#app').innerHTML = `<div class="login"><div><h1>${L('Chọn cửa hàng')}</h1><div class="users">${open.map((s) => `<button class="btn" data-st="${esc(s.id)}">${esc(s.name)}</button>`).join('')}</div></div></div>`;
    document.querySelectorAll('[data-st]').forEach((b) => (b.onclick = () => set(b.dataset.st).then(done, (e) => toast(e.message, true))));
  });
}
const shopName = () => stores.find((s) => s.id === here)?.name || '';
// Điện thoại: các nút chỉ còn hình (.pi), chữ (.pt) để cho màn hình rộng và trình đọc màn hình
const PI = { web: '<path d="M5.500 8h13l1 12.500h-15zM8.500 10.500V7a3.500 3.500 0 0 1 7 0v3.500"/>', inc: '<path d="M2.500 6.500h11v10h-11zM13.500 10h4.200l3.800 3.500v3h-8"/><circle cx="7" cy="17.500" r="1.900"/><circle cx="17.500" cy="17.500" r="1.900"/>', punch: '<circle cx="12" cy="12" r="8.500"/><path d="M12 7.200V12l3.200 2"/>', done: '<path d="M6 3.500h12v17l-3-2-3 2-3-2-3 2z"/><path d="M9 8.500h6M9 12.500h6"/>', add: '<path d="M12 5v14M5 12h14"/>' };
const pic1 = (k, t) => `<svg class="pi" viewBox="0 0 24 24" aria-hidden="true">${PI[k]}</svg><span class="pt">${t}</span>`;
function shell() {
  $('#app').classList.toggle('waiter', WAITER); document.body.classList.toggle('waiter', WAITER);
  $('#app').innerHTML = `<header class="top"><div class="tl"><button class="btn ph" id="mn" aria-label="${L('Mở menu')}"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 7h16M4 12h16M4 17h16"/></svg></button><h1><span class="dt">${esc(WAITER ? 'Waiter App' : cfg.shop)} </span>${user.role === 'owner' && stores.filter((s) => s.active).length > 1 ? `<button class="btn" id="st" aria-label="${L('Đổi cửa hàng')}">${esc(shopName())} ${ARROW}</button>` : `<span class="mut">${esc(shopName())}</span>`}</h1><button type="button" class="btn srb vb" id="vmic" aria-label="${L('Nghe khách')}" title="${L('Nghe khách')}">${WAVE}</button></div><div class="tr"><nav class="seg tabs" id="tabs"><button data-v="new" aria-label="${L('Mới')}">${pic1('add', L('Mới'))}</button><button data-v="history" aria-label="${L('Xong')}">${pic1('done', L('Xong'))}</button></nav><span class="warn" id="pw" role="status"></span><span class="find sr"><button type="button" class="btn srb" id="fs" aria-label="${L('Tìm món')}"><svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="11" cy="11" r="6.500"/><path d="M15.800 15.800L20 20"/></svg></button>${findBox('fq', L('Tìm món'), L('Tìm món'), '', '')}</span><button class="btn" id="webb" hidden></button><button class="btn" id="incb" hidden></button><a class="btn srb" id="bank" target="_blank" rel="noopener" aria-label="${L('Ngân hàng')}" title="${L('Ngân hàng')}" hidden><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M3 9.500L12 4l9 5.500M5 10v8M9.500 10v8M14.500 10v8M19 10v8M3 20.500h18"/></svg></a><button class="btn" id="punch" aria-label="Check in">${pic1('punch', 'Check in')}</button>${inboxBtn()}${meBtn(user, 'dt')}</div></header>
  <div class="work"><aside class="cart"><div class="kind"><button class="ph back" id="more" aria-label="${L('Chọn thêm món')}">‹ <span>${L('Chọn thêm món')}</span></button><div class="seg type" id="type"></div><button class="appr" id="apps"></button></div><div class="lines" id="lines"></div><div class="pay"><div id="promo"></div><div class="tot"><span>${L('Tổng')} <small id="qn"></small></span><span class="num" id="sum"></span></div></div></aside>
  <section class="menu"><nav class="seg cats" id="cats" aria-label="${L('Nhóm món')}"></nav><div class="grid" id="grid"></div></section>
  <div class="do"><button class="btn" id="who"></button><button class="btn" id="disc"></button><button class="btn" id="fee">${L('Phụ thu')}</button><i></i><button class="btn" id="hold"></button><button class="btn" id="reset">${L('Làm lại')}</button><button class="btn main" id="go">${L('Thanh toán')}</button></div><button class="btn main ph" id="see"></button></div>
  <div class="hist"><nav class="hc" id="hc" aria-label="${L('Kênh bán')}"></nav><section class="hl" id="hl"></section><section class="hd" id="hd"></section></div>`;
  $('#who').onclick = pickClient; $('#disc').onclick = pickDeal; $('#fee').onclick = () => feePop(); wireDo();
  $('#fq').oninput = (e) => { find = e.target.value; drawMenu(); };
  // Tìm món: một nút kính lúp, bấm thì ô tìm mở rộng ra; bỏ trống và bấm ra ngoài thì thu lại
  // Trang ngân hàng của công ty, thu ngân đăng nhập tài khoản chỉ xem. Ngân hàng không cho nhúng trang của họ vào app khác,
  // nên mở thành cửa sổ nhỏ nổi trên máy tính; trên iPad thì mở như một trang phủ lên app
  const popLink = (a, u, name) => { a.hidden = !u; if (u) { a.href = u; a.onclick = (e) => { const w = Math.min(1100, screen.availWidth - 80), h = Math.min(820, screen.availHeight - 80); if (window.open(u, name, `popup,width=${w},height=${h},left=${(screen.availWidth - w) / 2},top=${(screen.availHeight - h) / 2}`)) e.preventDefault(); }; } };
  { const st = stores.find((x) => x.id === here); popLink($('#bank'), st?.bank_url, 'gam-bank'); } // nút Ngân hàng chỉ hiện khi công ty của quán có link ngân hàng (Thiết lập › Công ty)
  $('#fs').onclick = () => { $('.sr').classList.add('open'); $('#fq').focus(); };
  $('#fq').onblur = () => setTimeout(() => { if (!$('#fq')?.value && document.activeElement !== $('#fq')) $('.sr')?.classList.remove('open'); }, 150);
  $('#incb').onclick = openInc; loadInc();
  $('#vmic').onclick = voiceOrder; CloudEar.store = () => here; voiceReady();
  $('#webb').onclick = openWeb; drawWeb(); $('#punch').onclick = punch; api('GET', '/print-status?store=' + here).then((r) => duty(r.on)).catch(() => {}); if ($('#st')) $('#st').onclick = changeStore;
  document.querySelectorAll('[data-v]').forEach((b) => (b.onclick = () => go(b.dataset.v)));
  $('#go').onclick = checkout;
  $('#me').onclick = $('#mn').onclick = menu; INB.as = WAITER ? '' : here; INB.data = null; inboxWire(); // Cashier: tin nhắn của tài khoản quầy quán này
  homeTitle($('h1 .dt'), keepOrder);
  $('#see').onclick = () => (cart.length ? cartView(true) : openHeld()); $('#more').onclick = () => cartView(false);
  H = { ch: '', id: '', orders: null, note: '' }; draw(); go(view);
}
function drawMenu() {
  if (atTables()) return drawTables(); // gọi tại bàn mà chưa chọn bàn: bên phải là sơ đồ bàn thay cho menu
  $('#app').classList.remove('attables');
  const avail = prods.filter((p) => sells(p, now()) && brandOk(p) && !(type === 'app' && isSvc(p))), top = best.filter((p) => avail.includes(p)), tabs = cats.filter((c) => c.id === 'all' || (c.id === 'best' ? top.length : avail.some((p) => tabOf(p) === c.id)));
  if (!tabs.some((c) => c.id === cat)) cat = 'all';
  const words = plain(find).split(' ').filter(Boolean), list = words.length ? avail.filter((p) => words.every((w) => plain(p.name).includes(w))) : cat === 'all' ? avail : cat === 'best' ? top : avail.filter((p) => tabOf(p) === cat);
  const rail = tabs.map((c) => `<button class="${c.id === 'all' ? 'all ' : ''}${!words.length && c.id === cat ? 'on' : ''}" style="--c:${c.id === 'all' ? '#14305f' : catColor(c.name)}" data-c="${esc(c.id)}">${iconOf(c.name)}<span>${esc(c.name)}</span></button>`), kept = $('.cl')?.scrollTop || 0;
  $('#cats').innerHTML = `<div class="allrow">${rail[0]}<button class="rl" id="rl" aria-label="${L('Tải lại menu')}" title="${L('Tải lại menu')}"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M20 11a8 8 0 1 0-2.300 5.700M20 4v7h-7"/></svg></button></div><div class="cl">${rail.slice(1).join('')}</div>`; $('.cl').scrollTop = kept; // nút Tất cả món nằm ngoài phần cuộn, vẽ lại vẫn giữ chỗ đang cuộn
  const card = (p) => `<button class="item" data-p="${esc(p.id)}"><b>${esc(p.name)}</b><span class="inc num" data-n="${esc(p.id)}"></span><span class="num mut">${money(p.price)}${p.unit === 'hour' ? '/' + L('giờ') : ''}</span></button>`;
  $('#grid').innerHTML = (!words.length && cat === 'all'
    ? tabs.slice(1).map((c) => [c, avail.filter((p) => tabOf(p) === c.id)]).filter(([, l]) => l.length).map(([c, l]) => `<h2 class="sec">${esc(c.name)}</h2>${l.map(card).join('')}`).join('')
    : list.map(card).join('')) || `<p class="mut none">${words.length ? L('Không tìm thấy món') : L('Chưa có món. Thêm ở trang Admin.')}</p>`;
  $('#rl').onclick = reloadMenu;
  document.querySelectorAll('[data-c]').forEach((b) => (b.onclick = () => { cat = b.dataset.c; clearFind(); drawMenu(); $('#grid').scrollTop = 0; $('.cats .on').scrollIntoView({ block: 'nearest', inline: 'center' }); }));
  document.querySelectorAll('[data-p]').forEach((b) => (b.onclick = () => tap(prods.find((p) => p.id === b.dataset.p))));
  inCart();
}
// Số lượng đang có trên bill, hiện thành nhãn xanh trên thẻ món. Cộng mọi size và topping của món đó
const inCart = () => document.querySelectorAll('[data-n]').forEach((e) => { const n = cart.reduce((t, l) => t + (l.id === e.dataset.n ? l.qty : 0), 0); e.textContent = n ? String(n).replace('.', ',') : ''; });
// Điện thoại chỉ hiện một trong hai: chọn món hoặc giỏ hàng. Tablet luôn hiện cả hai.
const cartView = (on) => $('.work').classList.toggle('incart', on);
// Chốt két: đếm tiền trước, đếm xong máy mới cho biết khớp hay lệch. Lấy tiền từ két thì ghi lại để lúc chốt không bị lệch.
Object.assign(EN, { 'Số lượng': 'Quantity', 'Bớt': 'Less', 'Chốt két': 'Cash closing', 'Lấy tiền từ két': 'Take cash from drawer', 'Lấy để làm gì': 'What for', 'Ai lấy': 'Taken by', 'Đã ghi {0}': 'Recorded {0}', 'Còn đơn chưa gửi lên. Chờ có mạng rồi mới chốt két.': 'Some orders are not sent yet. Wait for the connection before closing the drawer.', 'Đếm hết tiền mặt trong két rồi nhập vào đây.': 'Count all the cash in the drawer and enter it here.', 'Lần chốt trước để lại {0}, {1}': 'Left in the drawer last time: {0}, {1}', 'Tiền đầu ca (đ)': 'Opening cash (đ)', 'Tiền đếm được (đ)': 'Cash counted (đ)', 'Để lại cho ca sau (đ)': 'Leave for the next shift (đ)', 'Người chốt': 'Closed by', 'Khớp': 'Matches', 'Thiếu {0}': 'Short by {0}', 'Dư {0}': 'Over by {0}', 'Tiền đầu ca': 'Opening cash', 'Bán tiền mặt': 'Cash sales', 'Hoàn tiền mặt': 'Cash refunds', 'Chi từ két': 'Paid from drawer', 'Phải có': 'Expected', 'Đếm được': 'Counted', 'Để lại': 'Left in drawer', 'Mang về': 'Taken out', 'Số tiền': 'Amount', 'Chưa chốt được, kiểm tra mạng.': 'Could not close. Check the connection.', 'Xong': 'Done', 'Nhập tiền đếm được': 'Enter the cash counted', 'Tiền để lại nhiều hơn tiền đếm được': 'You cannot leave more than you counted', 'Nhập số tiền': 'Enter an amount', 'Đã chốt két rồi': 'This drawer is already closed', 'Mở ca': 'Open shift', 'Kết ca': 'Close shift', 'Người mở ca': 'Opened by', 'Để sau': 'Later', 'Đã mở ca': 'Shift opened', 'Két thiếu {0}': 'Drawer short by {0}', 'Két dư {0}': 'Drawer over by {0}', 'Ca trước để lại': 'Left by last shift', 'Đã ghi lại chênh lệch này cho ca trước, không tính vào ca của bạn.': 'This difference is recorded against the last shift, not yours.', 'Ca của {0} bắt đầu lúc {1}.': 'Shift of {0} started at {1}.', 'Ca của {0}, mở lúc {1}, đầu ca {2}': 'Shift of {0}, opened at {1}, opening cash {2}', 'In báo cáo ca': 'Print shift report', 'Mở ca mới': 'Open new shift', 'Đã gửi lệnh in': 'Sent to printer', 'Kiểm tra ca': 'Check shift', 'Đếm két': 'Count drawer', 'Xem lại đơn và các khoản chi. Thiếu khoản lấy tiền từ két nào thì ghi bổ sung trước khi đếm.': 'Check the orders and payouts. Record any missing cash taken from the drawer before counting.', 'Ca trước: {0} kết lúc {1}': 'Last shift: closed by {0} at {1}', 'Két phải có {0}': 'Drawer should have {0}', 'Chọn người': 'Choose a person', 'Đang trong ca từ {0}': 'On shift since {0}' });
// Chọn tên người làm (mở ca, kết ca, lấy tiền từ két) từ danh sách nhân viên của quán: người đang trong ca lên đầu, quản lý ở cuối
async function whoBox(label, cur = '') {
  if (user.role !== 'cashier') return '';
  let ppl = [];
  try { const l = (await api('GET', '/users')).users.filter((u) => u.active !== 0 && u.role !== 'cashier' && (u.role === 'owner' || u.store === here || u.at?.includes(here))), on = (u) => !!(u.last && !u.last.out && u.last.store === here), rank = (u) => (on(u) ? 0 : u.role === 'owner' ? 2 : 1); ppl = l.sort((a, b) => rank(a) - rank(b) || a.name.localeCompare(b.name, 'vi')).map((u) => ({ n: u.name, on: on(u), pic: on(u) ? u.last.pic || '' : '', tag: on(u) ? L('Đang trong ca từ {0}', timeOf(u.last.in)) : u.role === 'owner' ? L('Quản lý') : '' })); } catch {}
  if (cur && !ppl.some((p) => p.n === cur)) ppl.unshift({ n: cur });
  return ppl.length ? pickPerson(label, 'who', ppl, cur) : field(label, 'who', cur, 'maxlength="40"');
}
async function takeCash(after) {
  const box = await whoBox(L('Ai lấy')), id = uid(), cats = cfg.exp_whys.split(',').map((w) => w.trim()).filter(Boolean), pop = popup({ title: L('Lấy tiền từ két'), body: `${field(L('Số tiền (đ)'), 'a', '', CASH + ' maxlength="11"')}${select(L('Lấy để làm gì'), 'cat', cats.map((c) => [c, L(c)]))}${field(L('Ghi chú'), 'note', '', 'maxlength="140"')}${box}`, buttons: [{ label: L('Lưu'), cls: 'main', act: async () => {
    const v = (k) => val(pop.main, k), amount = parseMoney(v('a')), who = user.role === 'cashier' ? v('who').trim() : ''; if (!amount) throw new Error(L('Nhập số tiền')); if (user.role === 'cashier' && !who) throw new Error(L('Ai lấy') + '?');
    await api('PUT', '/expenses/' + id, { store: here, cat: v('cat'), amount, how: 'till', note: [who, v('note').trim()].filter(Boolean).join(': ') }); pop.close(); toast(L('Đã ghi {0}', money(amount))); after?.(); } }] });
}
// Ca của thu ngân: mở ca thì đếm két, máy so với số ca trước để lại. Kết ca thì đếm lại, ra báo cáo ca và in được
let shiftNow = null;
async function checkShift(ask) { try { const r = await api('GET', '/till?store=' + here); shiftNow = r.shift; if (!shiftNow && ask && !document.querySelector('dialog')) openShift(r); } catch {} }
const tillRow = (t, v, c = '') => `<div class="row ${c}"><span class="g">${t}</span><b class="num">${v}</b></div>`;
async function openShift(t) {
  t = t?.last !== undefined ? t : await api('GET', '/till?store=' + here);
  const box = await whoBox(L('Người mở ca')), id = uid(), pop = popup({ title: L('Mở ca') + ' · ' + shopName(), body: `${t.last ? `<p class="mut">${L('Ca trước: {0} kết lúc {1}', esc(t.last.by), timeOf(t.last.at))}${t.want != null ? '<br>' + L('Két phải có {0}', money(t.want)) : ''}</p>` : ''}<p>${L('Đếm hết tiền mặt trong két rồi nhập vào đây.')}</p>${field(L('Tiền đếm được (đ)'), 'n', '', CASH + ' maxlength="11"')}${box}${field(L('Ghi chú'), 'note', '', 'maxlength="200"')}`, buttons: [{ label: L('Để sau'), act: () => pop.close() }, { label: L('Mở ca'), cls: 'main', act: async () => {
    const v = (k) => val(pop.main, k), who = user.role === 'cashier' ? v('who').trim() : ''; if (!v('n').trim()) throw new Error(L('Nhập tiền đếm được')); if (user.role === 'cashier' && !who) throw new Error(L('Người mở ca') + '?');
    const r = await api('POST', '/tillopen', { id, store: here, counted: parseMoney(v('n')), who, note: v('note') }); pop.close(); shiftNow = r;
    const done = popup({ title: r.want === null ? L('Đã mở ca') : r.diff ? L(r.diff < 0 ? 'Két thiếu {0}' : 'Két dư {0}', money(Math.abs(r.diff))) : L('Khớp'), body: `<div class="list">${r.want === null ? '' : tillRow(L('Ca trước để lại'), money(r.want))}${tillRow(L('Đếm được'), money(r.open))}</div><p class="mut">${r.diff ? L('Đã ghi lại chênh lệch này cho ca trước, không tính vào ca của bạn.') : L('Ca của {0} bắt đầu lúc {1}.', esc(r.by), timeOf(r.at))}</p>`, buttons: [{ label: L('Xong'), cls: 'main', act: () => done.close() }] }); } }] });
}
async function midShift() {
  const r = await api('GET', '/tillnow?store=' + here), pop = popup({ title: L('Báo cáo giữa ca') + ' · ' + shopName(), cls: 'wide', body: shiftTabs(r), buttons: [...(cfg.printer === '1' ? [{ label: L('In'), act: async () => { await printShift(cfg, r, shopName()); toast(L('Đã gửi lệnh in')); } }] : []), { label: L('Đóng'), cls: 'main', act: () => pop.close() }] });
}
// Kết ca bước 1: xem lại ca (đơn, kênh, chi từ két, hoàn, xoá). Thiếu khoản chi thì ghi bổ sung rồi mới đếm. Đếm mù thì bước này không có phần két
async function closeTill() {
  await sync(); if (queue().some((a) => !a.error)) throw new Error(L('Còn đơn chưa gửi lên. Chờ có mạng rồi mới chốt két.'));
  const r = await api('GET', '/tillnow?store=' + here), pop = popup({ title: L('Kiểm tra ca') + ' · ' + shopName(), cls: 'wide', body: `<p>${L('Xem lại đơn và các khoản chi. Thiếu khoản lấy tiền từ két nào thì ghi bổ sung trước khi đếm.')}</p>${shiftTabs(r)}`, buttons: [{ label: L('Lấy tiền từ két'), act: () => { pop.close(); takeCash(closeTill); } }, { label: L('Đếm két'), cls: 'main', act: () => { pop.close(); return countTill(); } }] });
}
async function countTill() {
  const { last, shift } = await api('GET', '/till?store=' + here), id = uid(); shiftNow = shift;
  const head = shift ? `<p class="mut">${L('Ca của {0}, mở lúc {1}, đầu ca {2}', esc(shift.by), timeOf(shift.at), money(shift.open))}</p>` : last ? `<p class="mut">${L('Lần chốt trước để lại {0}, {1}', money(last.keep), new Date(last.at + 7 * 36e5).toISOString().slice(8, 10) + '/' + new Date(last.at + 7 * 36e5).toISOString().slice(5, 7) + ' ' + timeOf(last.at))}</p>` : field(L('Tiền đầu ca (đ)'), 'open', '', CASH + ' maxlength="11"');
  const pop = popup({ title: L('Kết ca') + ' · ' + shopName(), body: `<p>${L('Đếm hết tiền mặt trong két rồi nhập vào đây.')}</p>${head}${field(L('Tiền đếm được (đ)'), 'n', '', CASH + ' maxlength="11"')}${field(L('Để lại cho ca sau (đ)'), 'keep', shift?.open ?? last?.keep ?? '', CASH + ' maxlength="11"')}${await whoBox(L('Người chốt'), shift?.by || '')}${field(L('Ghi chú'), 'note', '', 'maxlength="200"')}`, buttons: [{ label: L('Kết ca'), cls: 'main', act: async () => {
    const v = (k) => val(pop.main, k), who = user.role === 'cashier' ? v('who').trim() : ''; if (!v('n').trim()) throw new Error(L('Nhập tiền đếm được')); if (user.role === 'cashier' && !who) throw new Error(L('Người chốt') + '?');
    const r = await api('POST', '/till', { id, store: here, open: shift || last ? 0 : parseMoney(v('open')), counted: parseMoney(v('n')), keep: parseMoney(v('keep')), who, note: v('note') }); pop.close(); shiftNow = null;
    const done = popup({ title: r.diff ? L(r.diff < 0 ? 'Thiếu {0}' : 'Dư {0}', money(Math.abs(r.diff))) : L('Khớp'), cls: 'wide', body: shiftTabs(r), buttons: [...(cfg.printer === '1' ? [{ label: L('In báo cáo ca'), act: async () => { await printShift(cfg, r, shopName()); toast(L('Đã gửi lệnh in')); } }] : []), { label: L('Mở ca mới'), act: () => { done.close(); openShift(); } }, { label: L('Xong'), cls: 'main', act: () => done.close() }] });
    if (cfg.printer === '1') printShift(cfg, r, shopName()).catch((e) => toast(e.message, true)); } }] });
}
// Tải lại menu: nút biểu tượng cạnh Tất cả
const reloadMenu = async () => { const b = $('#rl'); b?.classList.add('spin'); try { await load(); if (!online) throw new Error(L('Đang mất mạng, vẫn dùng menu cũ')); draw(); toast(L('Đã cập nhật menu')); } catch (e) { toast(e.message, true); } finally { $('#rl')?.classList.remove('spin'); } };
// Menu của người bán. Máy tính bảng bấm vào tên, điện thoại bấm ☰.
const small = () => matchMedia('(max-width: 640px)').matches, countOf = (id) => { const c = $(id + ' .cnt') || $(id + '.cnt'); return c && !c.hidden && c.textContent ? ` <i class="cnt num">${esc(c.textContent)}</i>` : ''; };
const menu = (e) => dropMenu(e.currentTarget, user, [
  ...(!WAITER && small() ? [['Check in' + countOf('#punch'), punch], [L('Tin nhắn') + countOf('#inb'), () => inboxOpen()]] : []), // điện thoại: hai nút này nằm trong menu cho thanh trên gọn
  ...(WAITER ? [] : screenLink(user, keepOrder)),
  ...(!WAITER && stores.find((x) => x.id === here)?.bank_url && matchMedia('(max-width: 640px)').matches ? [[L('Ngân hàng'), () => open(stores.find((x) => x.id === here).bank_url, 'gam-bank')]] : []),
  
  ...(tablesHere() && !WAITER ? [[MODE === 'table' ? L('Chuyển sang gọi tại quầy') : L('Chuyển sang gọi tại bàn'), switchMode]] : []),
  ...(WAITER ? [] : [[L('Lấy tiền từ két'), () => takeCash()],
  ...(shiftNow ? [] : [[L('Mở ca'), () => openShift()]]),
  ...(can(user, 'count') ? [[L('Kiểm kê'), () => cntPop(here)]] : []), ...(can(user, 'waste') ? [[L('Ghi hủy / test / nội bộ'), () => wastePop(here, prods.filter((p) => !isSvc(p)))]] : []),
  [L('Báo cáo giữa ca'), midShift],
  [shiftNow ? L('Kết ca') + ' · ' + shiftNow.by : L('Kết ca'), closeTill]]),
  ...(WAITER ? [] : spaceLinks(user, 'cashier', keepOrder)), // Waiter App: menu chỉ còn Đăng xuất
  [L('Đăng xuất'), async () => { await sync(); if (queue().some((a) => !a.error)) throw new Error(L('Còn đơn chưa gửi lên. Chờ có mạng rồi mới đăng xuất.')); await api('GET', '/device'); logout(); }]]);
const clearFind = () => { find = ''; $('#fq').value = ''; $('.sr')?.classList.remove('open'); };
const wireDo = () => { $('#hold').onclick = () => (cart.length ? hold() : openHeld()); $('#reset').onclick = reset; $('#reset').textContent = L('Làm lại'); };
function draw() {
  wireDo(); const cs = chans(), bk = !!web && type === 'booking', kinds = bk ? ['booking'] : [...ids(cs.filter((c) => !isApp(c))), ...(cs.some(isApp) ? ['app'] : [])]; // đơn đặt phòng: kênh Đặt phòng riêng, không chọn bàn, không đổi kênh
  if (!kinds.includes(type)) type = kinds[0]; if (app && !cs.some((c) => c.id === app)) app = ''; if (type === 'app' && !(app && (appId || noId(app)))) type = kinds[0]; // chọn app xong mới tính là đơn app
  drawMenu();
  $('#type').style.setProperty('--n', kinds.length > 3 ? 2 : kinds.length); // nhiều kênh tại quầy thì chia hai cột, không bị khuất nút App
  $('#type').innerHTML = kinds.map((k) => [k, k === 'app' ? L('App') : k === 'booking' ? esc(L('Đặt phòng')) : logoImg(channels.find((c) => c.id === k), 'lgs') + esc(L(nameOf(k)))]).map(([k, t]) => `<button class="${k === type ? 'on' : ''}" ${chStyle(k === 'app' ? 'app' : nameOf(k))} data-t="${k}">${t}</button>`).join('');
  document.querySelectorAll('[data-t]').forEach((b) => (b.onclick = () => { if (b.dataset.t === 'app') return pickApp(); type = b.dataset.t; draw(); }));
  $('#type').hidden = false; $('#apps').hidden = type !== 'app'; $('#apps').onclick = pickApp;
  const tb = needTable(); if (tb) { $('#apps').hidden = false; $('#apps').onclick = pickTable; $('#apps').style.cssText = ''; $('#apps').classList.toggle('pick', !tbl); $('#apps').innerHTML = `<span>${L('Bàn')}</span><b>${tbl ? esc(tbl) : L('Chọn bàn')}</b>`; }
  if (type === 'app') { const n = nameOf(app); $('#apps').style.cssText = app ? chStyle(n).slice(7, -1) : ''; $('#apps').innerHTML = `${logoImg(channels.find((c) => c.id === app))}<span>${esc(n)}</span><b>${appId ? '#' + esc(appId.replace(/^#/, '')) : ''}${appOff ? ` −${money(appOff)}` : ''}${appFee !== null && appFee !== undefined ? ` <small>${L('app trừ {0}', money(appFee))}</small>` : ''}</b>`; } // nền theo màu của app
  drawCart();
}
// Đơn tại quán: chọn bàn, số bàn đặt trong Admin › Cửa hàng
Object.assign(EN, { 'Khách trả tiền mặt tại quầy': 'Customer pays cash at the counter', 'Thu tiền và nhận': 'Take cash and accept', 'Ngân hàng': 'Bank', 'Giảm bao nhiêu (đ)': 'Discount (đ)', 'Gõ số tiền giảm, hoặc chọn %': 'Type the discount amount, or pick a %', 'Còn {0}': 'Now {0}', 'Bàn': 'Table', 'Bàn {0}': 'Table {0}', 'Chọn bàn': 'Pick a table' });
const tablesHere = () => +(stores.find((s) => s.id === here)?.tables || 0), needTable = () => type === 'dine_in' && tablesHere() > 0;
function pickTable(then) {
  const pop = popup({ title: L('Chọn bàn'), body: `<div class="opts tiles tbls">${Array.from({ length: tablesHere() }, (_, i) => String(i + 1)).map((n) => `<button type="button" data-tb="${n}" class="num ${n === tbl ? 'on' : ''}">${n}</button>`).join('')}</div>` });
  pop.main.querySelectorAll('[data-tb]').forEach((b) => (b.onclick = () => { tbl = b.dataset.tb; pop.close(); draw(); if (typeof then === 'function') then(); }));
}
// Đơn qua app: chọn app và nhập mã đơn trong popup. Lưu rồi mới chuyển sang đơn app, huỷ thì giữ nguyên kiểu đơn cũ.
function pickApp() {
  const l = chans().filter(isApp); let on = app || (l.length === 1 ? l[0].id : '');
  const pop = popup({ title: L('App'), body: `<div class="opts tiles">${l.map((c) => `<button type="button" data-app="${esc(c.id)}" ${chStyle(c.name)}>${logoImg(c) || '<span class="dot"></span>'}${esc(c.name)}</button>`).join('')}</div>${field(L('Mã đơn, nhập mã hiện trong app'), 'aid', appId, 'maxlength="30" autocomplete="off" autocapitalize="characters" spellcheck="false" enterkeyhint="done"')}${cfg.app_off !== '0' ? field(L('Giảm theo app, gõ đúng số giảm app báo'), 'aoff', appOff || '', VND + ' maxlength="11" enterkeyhint="done"') : ''}<div id="afeeb">${field(L('App trừ: hoa hồng + phí chương trình + VAT, gõ đúng số app báo'), 'afee', appFee ?? '', VND + ' maxlength="11" enterkeyhint="done"')}</div>`, buttons: [
    { label: L('Huỷ'), act: () => pop.close() },
    { label: L('Lưu'), cls: 'main', act: () => {
      const v = val(pop.main, 'aid').toUpperCase();
      if (!on) throw new Error(L('Chọn app giao hàng'));
      if (!v && !noId(on)) { $('[name=aid]', pop.main).focus(); throw new Error(L('Nhập mã đơn app')); }
      const off = $('[name=aoff]', pop.main) ? parseMoney(val(pop.main, 'aoff')) : 0; if (off < 0 || off > gross()) throw new Error(L('Giảm theo app không được quá tạm tính'));
      const ask = !!channels.find((c) => c.id === on)?.askfee, fv = val(pop.main, 'afee').trim(), af = ask && fv !== '' ? parseMoney(fv) : null; if (af !== null && (af < 0 || (gross() && af > gross() - off))) throw new Error(L('Số app trừ không được quá tổng bill'));
      type = 'app'; app = on; appId = v; appOff = off; appFee = af; pop.close(); draw();
    } }] });
  const paint = () => { pop.main.querySelectorAll('[data-app]').forEach((b) => { b.classList.toggle('on', b.dataset.app === on); b.setAttribute('aria-pressed', b.dataset.app === on); }); $('#afeeb', pop.main).hidden = !channels.find((c) => c.id === on)?.askfee; }, box = $('[name=aid]', pop.main);
  pop.main.querySelectorAll('[data-app]').forEach((b) => (b.onclick = () => { on = b.dataset.app; paint(); if (!box.value) box.focus(); }));
  box.onkeydown = (e) => { if (e.key === 'Enter') { e.preventDefault(); $('footer .main', pop.el).click(); } };
  paint();
}
// Dòng vừa bấm hay vừa nghe xong sáng vàng nhẹ rồi tắt dần. Vẽ lại giữa chừng thì sáng tiếp từ chỗ đang dở
const HOT = new Map(), HOT_MS = 1800, hot = (key) => HOT.set(key, Date.now()), hotAt = (l, i) => { const t = Date.now() - (HOT.get(l.key) || 0); if (t >= HOT_MS) { HOT.delete(l.key); return ''; } return tab && i < tab.sent ? '' : `style="animation:hot ${HOT_MS}ms ease-out -${t}ms"`; };
function drawCart() {
  store.set('cart', cart); if (!cart.length) web = null; store.set('web', web);
  $('#lines').innerHTML = cart.map((l, i) => `<div class="line" data-l="${i}" ${hotAt(l, i)}><b class="cnt num">${amount(l, L('giờ'))}</b><div class="lb"><div><button class="ln" data-e="${i}" title="${L('Sửa món trong giỏ')}">${esc(l.name)}${l.size ? ` (${esc(l.size.name)})` : ''}</button><span class="num">${money(Math.round(l.unit * l.qty))}</span></div>${lineOk(l) ? '' : `<div class="warn">${L('Không bán ở kênh này')}</div>`}${cutOn(l) ? `<div class="cutl"><span>${esc(cutText(l.cut))}</span><span class="num">−${money(cutOff({ ...l, sum: Math.round(l.unit * l.qty) }))}</span></div>` : ''}<div><span class="mut g">${esc([...l.addons.map((a) => a.name), l.note].filter(Boolean).join(', '))}</span><div class="qty"><button data-d="${i}" aria-label="${L('Bớt')}">−</button><button data-u="${i}" aria-label="${L('Thêm')}">+</button></div></div></div></div>`).join('') || `<div class="empty">${L('Chọn món để bắt đầu')}</div>`;
  document.querySelectorAll('[data-d]').forEach((b) => (b.onclick = () => { if (tab && +b.dataset.d < tab.sent) return toast(L('Món đã gửi bếp, không bớt được'), true); const l = cart[b.dataset.d]; hot(l.key); (l.qty -= l.hour ? 0.5 : 1) > 0 || cart.splice(b.dataset.d, 1); drawCart(); }));
  // Bấm đâu trên dòng cũng mở sửa, trừ cụm − +
  document.querySelectorAll('[data-l]').forEach((b) => { if (tab && +b.dataset.l < tab.sent) b.classList.add('sent'); b.onclick = (e) => { if (e.target.closest('.qty')) return; if (tab && +b.dataset.l < tab.sent) return toast(L('Món đã gửi bếp, không sửa được. Thêm món mới nếu khách gọi thêm.'), true); if (cart[b.dataset.l].id === 'fee-line') return feePop(+b.dataset.l); const p = prods.find((x) => x.id === cart[b.dataset.l].id); if (p) tap(p, +b.dataset.l); }; });
  document.querySelectorAll('[data-u]').forEach((b) => (b.onclick = () => { const l = cart[b.dataset.u]; l.qty += l.hour ? 0.5 : 1; hot(l.key); drawCart(); }));
  $('#who').textContent = who ? (who.name || who.phone) + (who.buyer ? ' · HĐ' : '') : L('+Khách');
  const deals = picks(), chose = deals.filter((p) => pick.split(',').includes(p.id)), mine = chose.find((p) => !onItem(p)); if (!chose.length && pick !== 'none') pick = '';
  $('#disc').disabled = !cart.length; $('#disc').textContent = vch ? L('Mã {0}', vch.code) : mine ? mine.name : pick === 'none' ? L('Không giảm') : L('+Giảm giá');
  const kept = held().length, tail = kept ? ` (${kept})` : ''; $('#hold').disabled = !cart.length && !kept; $('#hold').textContent = L('Giữ') + tail;
  $('#reset').disabled = !cart.length && !who && !appId;
  $('.do').classList.toggle('ico', !tab && !WAITER); $('#who').classList.toggle('set', !!who); $('#disc').classList.toggle('set', !!(vch || mine || pick === 'none')); $('#hold').dataset.k = kept || ''; // điện thoại: nút chỉ có hình, chấm đỏ là đã chọn
  document.querySelectorAll('.do .btn').forEach((b) => (b.title = b.textContent));
  tabBar(); if (atTables()) { $('#lines').innerHTML = `<p class="mut none">${L('Chọn bàn bên phải để bắt đầu')}</p>`; $('#type').hidden = true; $('#apps').hidden = true; }
  const pr = promo();
  $('#promo').innerHTML = (pr ? `<div class="cut mut"><span>${L('Tạm tính')}</span><span class="num">${money(gross())}</span></div>${pr.cuts.map((c) => `<div class="cut"><span>${esc(c.name === 'Giảm món' ? L(c.name) : c.name)}</span><b class="num">−${money(c.off)}</b></div>`).join('')}` : '');
  const n = count(cart); $('#qn').textContent = !n ? '' : n === 1 ? L('(1 món)') : L('({0} món)', n);
  $('#sum').textContent = money(sum()); $('#go').disabled = !cart.length;
  inCart(); tellCart();
  $('#see').hidden = !cart.length && !kept; if (!cart.length) cartView(false);
  $('#see').innerHTML = !cart.length ? `<span>${L('Đơn giữ')}${tail}</span>` : `<span>${L('Xem giỏ · {0} món', count(cart))}</span>${WAITER ? '' : `<span class="num">${money(sum())}</span>`}`; // Order App không hiện tiền, thu tiền ở quầy
}
const clearOrder = () => { VLIVE?.off(); VLAST = null; web = null; tab = null; cart = []; type = app = appId = pick = tbl = ''; appOff = 0; appFee = null; who = null; vch = null; draw(); };
function reset() {
  if (!cart.length) return clearOrder();
  const pop = popup({ title: L('Làm lại đơn đang làm?'), body: `<p>${L('{0} món, {1}. Đơn chưa thanh toán sẽ bị xoá.', count(cart), money(sum()))}</p>`, buttons: [{ label: L('Làm lại'), cls: 'bad', act: () => { pop.close(); clearOrder(); } }, { label: L('Giữ lại'), cls: 'main', act: () => pop.close() }] });
}
// Đơn giữ: chưa thanh toán, chỉ nằm trên tablet này, theo từng quán. Không tính vào doanh thu.
const count = (l) => l.reduce((n, x) => n + (x.hour ? 1 : x.qty), 0);
const held = () => (store.get('held') || []).filter((h) => h.store === here);
const setHeld = (l) => { store.set('held', l); return JSON.stringify(store.get('held')) === JSON.stringify(l); }; // đọc lại để chắc đã ghi được
function hold() {
  const h = { id: uid(), store: here, at: Date.now(), sum: sum(), cart, type, app, appId, appOff, appFee, who, pick, web, tbl };
  if (!setHeld([...(store.get('held') || []), h])) return toast(L('Bộ nhớ tablet đầy, chưa giữ được đơn.'), true);
  clearOrder(); toast(L('Đã giữ đơn'));
}
function openHeld() {
  const l = held().reverse(), today = (t) => new Date(t).toDateString() === new Date().toDateString();
  const pop = popup({ title: L('Đơn giữ'), body: `<div class="list">${l.map((h, i) => `<button class="row" data-hd="${i}"><span class="g"><b>${esc(h.who?.name || h.who?.phone || [nameOf(h.app), h.appId].filter(Boolean).join(' ') || L('{0} món', count(h.cart)))}</b> <span class="mut">${today(h.at) ? '' : new Date(h.at).toLocaleDateString('vi-VN', { day: '2-digit', month: '2-digit' }) + ' '}${timeOf(h.at)}${h.type && h.type !== 'app' ? ' · ' + esc(L(nameOf(h.type))) + (h.tbl ? ' ' + L('Bàn {0}', h.tbl) : '') : ''}</span><br><span class="mut">${esc(h.cart.map((x) => `${amount(x, L('giờ'))} ${x.name}`).join(', '))}</span></span><span class="num">${money(h.sum)}</span></button>`).join('')}</div>` });
  pop.main.querySelectorAll('[data-hd]').forEach((b) => (b.onclick = () => {
    const h = l[b.dataset.hd]; if (cart.length) return;
    ({ cart, type, app, appId, who, pick } = h); appOff = h.appOff || 0; appFee = h.appFee ?? null; web = h.web || null; tbl = h.tbl || ''; store.set('cart', cart);
    setHeld((store.get('held') || []).filter((x) => x.id !== h.id)); reprice(); pop.close(); draw();
  }));
}
// at: sửa dòng thứ mấy trong giỏ; bỏ trống là thêm mới
function add(p, size, addons = [], note = '', at = -1, n = 0) {
  const cut = at < 0 ? null : cart[at].cut, key = JSON.stringify([p.id, size?.id, addons.map((a) => a.id).sort(), note, ...(cut ? [cut] : [])]), qty = n || (at < 0 ? 1 : cart[at].qty);
  const line = { key, id: p.id, name: p.name, ...(p.unit === 'hour' ? { hour: true } : {}), size: size && { id: size.id, name: size.name }, addons: addons.map(({ id, name, price }) => ({ id, name, price })), note, qty, unit: (size ? size.price : p.price) + addons.reduce((s, a) => s + a.price, 0), ...(cut ? { cut } : {}) };
  const old = cart.findIndex((l, i) => i !== at && l.key === key);
  if (old >= 0) { cart[old].qty += qty; if (at >= 0) cart.splice(at, 1); } else if (at >= 0) cart[at] = line; else cart.push(line); hot(key);
  if (find) { clearFind(); drawMenu(); }
  drawCart(); if (at < 0) $('#lines').scrollTop = 1e6;
  return cart.findIndex((l) => l.key === key);
}
// Bấm nút sóng rồi để khách nói, món vào bill ngay. Máy không nghe được thì mở ô gõ món
function voiceOrder() {
  if (atTables()) return toast(L('Chọn bàn trước'), true);
  const gs = Object.values(groups), items = prods.filter((p) => sells(p, now()) && brandOk(p) && (PTC.food || []).includes(p.cat)).map((p) => ({ id: p.id, name: p.name, price: p.price, sizes: p.sizes, says: p.says, rank: best.indexOf(p) < 0 ? 999 : best.indexOf(p), tops: topsOf(p, gs).flatMap((g) => g.list.map((t) => (g.one ? { ...t, g: g.id } : t))) })); // chỉ đồ ăn uống: hàng thời trang, phòng cho thuê không gọi bằng giọng
  const put = (r) => { const i = add(prods.find((p) => p.id === r.item.id), r.size || undefined, r.tops, r.note, -1, r.qty); inCart(); return cart[i]?.key; };
  const drop = (key, n) => { const i = cart.findIndex((l, k) => l.key === key && !(tab && k < tab.sent)); if (i < 0) return; if (cart[i].qty > n) cart[i].qty -= n; else cart.splice(i, 1); drawCart(); inCart(); };
  const place = (b) => (VPOP ? $('.pop', VPOP.el).insertBefore(b, VPOP.main) : $('.cart').insertBefore(b, $('.pay'))); // nằm ngay trên tổng tiền, không che món hay nút nào
  // Khách nói mang đi hay uống tại quán thì đổi luôn kênh bán
  const hear = (t) => { if (VPOP && /^\s*(dạ |ok |vâng )*(xong|ok|oke|được rồi|đủ rồi|đóng|vậy thôi|hết rồi)( rồi| nha| nhé| ạ| em)*\s*$/i.test(t.normalize('NFC'))) { VPOP.close(); return ''; } const v = voiceAsk(t).t, w = /mang (đi|về)|đem (đi|về)|take ?away/i.test(v) ? 'takeaway' : /tại (quán|chỗ|đây)|uống ở đây|ngồi (lại|đây|quán)/i.test(v) ? 'dine_in' : ''; if (w && w !== type && ['takeaway', 'dine_in'].includes(type) && ids(chans()).includes(w)) { type = w; draw(); } return t; };
  voiceLive({ items, add: put, drop, lines: () => cart.filter((l, i) => !(tab && i < tab.sent) && !l.cut && !l.hour).map((l) => ({ key: l.key, item: l.id, size: l.size?.id, tops: l.addons, note: l.note, qty: l.qty })), show: (key) => showLive(key, place), place, hear, talk: true, quiz: (key) => { if (!key) return void VPOP?.close(); if (VPOP?.key === key) VPOP.nap(12000); else showLive(key, place); }, btn: $('#vmic'), pop: (note) => voicePop({ items, label: L('Thêm'), note, put }) });
}
Object.assign(EN, { 'Chọn bàn trước': 'Pick a table first' });
// Nghe ra món nào thì mở luôn bảng lựa chọn của món đó, giống như vừa bấm vào món. Khách nói tiếp "ít ngọt" thì ô đó sáng lên; bấm tay cũng được. Mọi thay đổi vào bill ngay, 6 giây không đổi gì thì tự đóng
let VPOP = null;
function showLive(key, place) {
  const at = cart.findIndex((l, i) => l.key === key && !(tab && i < tab.sent)), p = at < 0 ? null : prods.find((x) => x.id === cart[at].id);
  if (p && VPOP?.pid === p.id) return VPOP.load(key); const old = VPOP, opts = p && !isSvc(p) && (p.sizes.length > 1 || (!(PTC.partner || []).includes(p.cat) && topsOf(p, Object.values(groups)).some((g) => g.list.length)));
  if (opts) { VPOP = null; tap(p, at, true); if (VLIVE) VLIVE.move(place); } old?.close();
}
// Món có size hoặc topping thì mở popup để chọn rồi mới vào giỏ; món không có gì để chọn thì vào giỏ ngay. Bấm vào dòng món trong giỏ để sửa.
// Phòng, thiết bị theo giờ: mở form đặt phòng như Admin (ngày, giờ, số giờ, khách), giữ chỗ trên lịch, rồi vào thu tiền ngay để in bill cho khách; chưa trả thì đơn nằm ở Đơn web, thu sau
function bookHere(p) {
  if (cart.length) { hold(); if (cart.length) return; }
  svcPop(p.id, { store: here, done: async (id) => { await loadWeb(); const o = webs.find((x) => x.id === id); if (o) takeWeb(o); else toast(L('Đã giữ chỗ, thu tiền ở Đơn web'), true); } });
}
function tap(p, at = -1, live = false) {
  const sz = p.sizes, svc = isSvc(p), gs = svc || (PTC.partner || []).includes(p.cat) ? [] : topsOf(p, Object.values(groups)), cur = cart[at]; // hàng ký gửi (thời trang, quà): không có topping
  if (svc && p.unit === 'hour' && at < 0 && stores.find((s) => s.id === here)?.booking) return bookHere(p);
  if (!cur && !(svc && p.unit === 'hour') && sz.length < 2 && !gs.some((g) => g.list.length)) return add(p, sz[0]);
  let s = sz.find((v) => v.id === cur?.size?.id) || sz[0], q = cur ? cur.qty : 1; const step = p.unit === 'hour' ? 0.5 : 1, picked = new Set(cur?.addons.map((a) => a.id));
  const all = gs.flatMap((g) => g.list);
  const pop = popup({ cls: live ? 'wide vpop' : 'wide', onClose: live ? () => { clearTimeout(pop.t); if (VPOP === pop) { VPOP = null; if (VLIVE) VLIVE.move((b) => $('.cart').insertBefore(b, $('.pay'))); } } : undefined, title: p.name, body: `${sz.length ? `<p class="lab">Size</p><div class="opts">${sz.map((v, i) => `<button data-s="${i}">${esc(v.name)} · ${money(v.price)}</button>`).join('')}</div>` : ''}${gs.map((g) => `<p class="lab">${esc(g.name)}</p><div class="opts${g.list.some((a) => picOf(a.name)) ? ' pics' : ''}">${g.list.map((a) => `<button data-a="${esc(a.id)}">${picOf(a.name)}${esc(a.name)}${a.price ? ' · +' + money(a.price) : ''}</button>`).join('')}</div>`).join('')}${field(L('Ghi chú'), 'note', cur?.note || '', `placeholder="${svc ? L('Giờ bắt đầu, tên phòng…') : L('Ít đá, ít ngọt…')}" maxlength="80"`)}` });
  const qb = document.createElement('div'); qb.className = 'qty pq'; qb.setAttribute('role', 'group'); qb.setAttribute('aria-label', L('Số lượng')); qb.innerHTML = `<button type="button" id="pqm" aria-label="${L('Bớt')}">−</button><span class="num" id="pqn"></span><button type="button" id="pqp" aria-label="${L('Thêm')}">+</button>`; // nút số lượng nằm bên trái nút Thêm
  const paint = () => {
    pop.main.querySelectorAll('[data-s]').forEach((b) => b.classList.toggle('on', sz[b.dataset.s] === s));
    pop.main.querySelectorAll('[data-a]').forEach((b) => b.classList.toggle('on', picked.has(b.dataset.a)));
    const ad = all.filter((a) => picked.has(a.id)); $('#pqn', qb).textContent = String(q).replace('.', ',') + (p.unit === 'hour' ? ' ' + L('giờ') : ''); $('#pqm', qb).disabled = q <= step;
    if (live) { pop.buttons([{ label: L('Xong') + ' · ' + money(Math.round(((s ? s.price : p.price) + ad.reduce((t, a) => t + a.price, 0)) * q)), cls: 'main', act: () => { apply(); pop.close(); } }]); return void $('footer', pop.el).prepend(qb); }
    pop.buttons([...(cur && mayCut() ? [{ label: cur.cut ? L('Sửa giảm giá') : L('Giảm giá món này'), act: () => { const i = add(p, s, ad, val(pop.main, 'note'), at, q); pop.close(); cutItem(i); } }] : []), { label: L(cur ? 'Lưu' : 'Thêm') + ' · ' + money(Math.round(((s ? s.price : p.price) + ad.reduce((t, a) => t + a.price, 0)) * q)), cls: 'main', act: () => {
      add(p, s, ad, val(pop.main, 'note'), at, q); pop.close();
    } }]);
    $('footer', pop.el).prepend(qb);
  };
  // Bảng mở bằng giọng nói: bấm gì cũng ghi vào bill liền, load() vẽ lại theo bill và nháy ô vừa nghe được
  const nap = (ms) => { clearTimeout(pop.t); pop.t = setTimeout(() => pop.close(), ms); }, tapped = () => { paint(); if (live) { apply(); nap(12000); } };
  function apply() { const i = cart.findIndex((l, k) => l.key === pop.key && !(tab && k < tab.sent)); if (i < 0) return; const j = add(p, s, all.filter((a) => picked.has(a.id)), val(pop.main, 'note'), i, q); pop.key = cart[j].key; }
  if (live) {
    pop.key = cur.key; pop.pid = p.id; VPOP = pop; pop.nap = nap; nap(6000); const n = $('[name=note]', pop.main); if (n) { n.onfocus = () => clearTimeout(pop.t); n.onchange = () => { apply(); nap(12000); }; }
    pop.load = (key) => {
      const l = cart.find((x) => x.key === key); if (!l) return; const had = new Set(picked), s0 = s; pop.key = key; s = sz.find((v) => v.id === l.size?.id) || sz[0]; q = l.qty; picked.clear(); l.addons.forEach((a) => picked.add(a.id)); if (n) n.value = l.note || ''; paint(); nap(6000);
      pop.main.querySelectorAll('[data-a], [data-s]').forEach((b) => { if (b.dataset.a ? picked.has(b.dataset.a) && !had.has(b.dataset.a) : sz[b.dataset.s] === s && s !== s0) { b.classList.remove('vhit'); void b.offsetWidth; b.classList.add('vhit'); b.scrollIntoView({ block: 'nearest', behavior: 'smooth' }); } });
    };
  }
  $('#pqm', qb).onclick = () => { q = Math.max(step, q - step); tapped(); }; $('#pqp', qb).onclick = () => { q = Math.min(99, q + step); tapped(); };
  pop.main.querySelectorAll('[data-s]').forEach((b) => (b.onclick = () => { s = sz[b.dataset.s]; tapped(); }));
  pop.main.querySelectorAll('[data-a]').forEach((b) => (b.onclick = () => {
    const id = b.dataset.a, g = gs.find((x) => x.list.some((a) => a.id === id));
    if (picked.has(id)) picked.delete(id);
    else {
      if (g.one) g.list.forEach((a) => picked.delete(a.id));
      picked.add(id);
    }
    tapped();
  }));
  paint(); if (live) pop.main.querySelectorAll('[data-a].on').forEach((b) => b.classList.add('vhit'));
}

// ---- Hàng đợi đơn. Mỗi đơn một khoá riêng trong localStorage, chỉ xoá khi máy chủ xác nhận đã nhận. ----
// Mã đơn do tablet sinh ra và giữ nguyên, nên gửi lại bao nhiêu lần cũng chỉ thành một đơn.
const QK = 'gam_q_';
const queue = () => Object.keys(localStorage).filter((k) => k.startsWith(QK)).map((k) => JSON.parse(localStorage.getItem(k))).sort((x, y) => x.o.at - y.o.at);
const keep = (a) => localStorage.setItem(QK + a.o.id, JSON.stringify(a)); // đầy bộ nhớ thì ném lỗi, không im lặng
const drop = (a) => localStorage.removeItem(QK + a.o.id);
const viewOf = (a) => ({ ...a.o, ch_name: nameOf(a.o.ch), app: a.o.mode === 'app' ? nameOf(a.o.ch) : null, client_name: a.o.client?.name, client_phone: a.o.client?.phone, lines: a.o.lines.map((l) => ({ ...l, size: l.size?.name || '', sum: Math.round(l.unit * l.qty) })) });
const refused = (e) => e.status >= 400 && e.status < 500 && ![401, 408, 429].includes(e.status);
async function push(a) { const { order } = await api('POST', '/orders', { ...a.o, fix: a.fix }); drop(a); return order; }
function nextLabel() {
  const day = new Date().toLocaleDateString('en-CA'), t = store.get('tno'), n = t?.day === day ? t.n + 1 : 1;
  store.set('tno', { day, n }); return 'T' + String(n).padStart(2, '0');
}
let syncing = null;
function sync() {
  return (syncing ||= (async () => {
    const run = async () => {
      let sent = 0;
      for (const a of queue()) {
        if (a.live || (a.error && !a.retry) || (a.uid !== user.id && !a.error)) continue;
        a.retry = false;
        try { await push(a); sent++; } catch (e) {
          if (!refused(e)) break;
          a.error = e.raw || e.message; a.price = !!e.price; keep(a);
        }
      }
      if (sent) toast(L('Đã gửi {0} đơn lên', sent));
    };
    await (navigator.locks ? navigator.locks.request('gam-sync', run) : run());
  })().catch(() => {}).finally(() => { syncing = null; badge(); }));
}
function badge(printer) {
  if (printer !== undefined) badge.p = printer;
  if (!$('#pw')) return;
  const q = queue(), err = q.filter((a) => a.error).length;
  $('#pw').textContent = [online ? '' : 'Offline', err ? L('{0} đơn cần xử lý', err) : q.length ? L('{0} đơn chờ gửi', q.length) : '', online ? badge.p : ''].filter(Boolean).join(' · ');
}

// Giảm ngay một món trên bill, không cần chương trình có sẵn. Bắt buộc lý do, và có mức tối đa cho thu ngân (Admin › Thiết lập › Chung).
const whys = () => String(cfg.whys || '').split(',').map((w) => w.trim()).filter(Boolean); // lý do đặt sẵn ở Admin, thu ngân chỉ chọn
const CASH = VND.replace('numeric', 'none'); // ô tiền ở Cashier dùng bàn phím số của mình
// ---- Phụ thu: khách làm vỡ ly, hư đồ đạc… Một dòng trên bill, tên 'Phụ thu: lý do', tiền tự gõ; không trừ kho, không VAT, không giảm giá ----
const FEE_WHYS = ['Làm vỡ ly, tách', 'Làm hư đồ đạc', 'Khác'];
function feePop(at = -1) {
  const l = at >= 0 ? cart[at] : null, was = l ? l.name.replace(/^Phụ thu: /, '') : '', std = FEE_WHYS.includes(was) ? was : was ? 'Khác' : FEE_WHYS[0];
  const pop = popup({ title: L('Phụ thu'), body: `<label class="f"><span>${L('Số tiền (đ)')}</span><input name="fv" ${CASH} maxlength="11" placeholder="0" value="${l ? vnd(l.unit) : ''}"></label>${chips(L('Lý do'), 'fw', FEE_WHYS.map((w) => [w, L(w)]), [std], 1)}${field(L('Ghi rõ (hiện trên bill)'), 'fn', std === 'Khác' ? was : '', 'maxlength="60"')}`, buttons: [...(l ? [{ label: L('Bỏ phụ thu'), act: () => { cart.splice(at, 1); drawCart(); pop.close(); } }] : []), { label: l ? L('Lưu') : L('Thêm vào bill'), cls: 'main', act: () => {
    const m = pop.main, v = parseMoney(val(m, 'fv')), why = picked(m, 'fw')[0] || '', more = val(m, 'fn').trim(), name = 'Phụ thu: ' + (why === 'Khác' || !why ? more : more ? `${why} (${more})` : why);
    if (!(v > 0)) throw new Error(L('Gõ số tiền phụ thu')); if ((why === 'Khác' || !why) && !more) throw new Error(L('Ghi rõ lý do phụ thu'));
    const line = { key: JSON.stringify(['fee-line', name, v]), id: 'fee-line', name, size: null, addons: [], note: '', qty: 1, unit: v };
    if (l) cart[at] = line; else cart.push(line);
    drawCart(); pop.close(); if (!l) $('#lines').scrollTop = 1e6;
  } }] });
  chipTaps(pop.main);
}
function cutItem(i) {
  const l = cart[i]; if (!l) return;
  const c = l.cut, most = mostCut(), many = !l.hour && l.qty > 1, steps = [10, 20, 30, 50, 100].filter((n) => n <= most), priceAt = (cut) => l.unit - cutOff({ sum: l.unit, qty: 1, cut });
  // Bấm % thì ô giá tự điền; gõ giá mới thì bỏ chọn %
  const read = () => { const m = pop.main, pct = Number(picked(m, 'lv')[0] || 0), v = val(m, 'cv'); return { kind: pct ? 'pct' : 'amt', v: pct || (v === '' ? 0 : Math.min(l.unit, parseMoney(v))), why: picked(m, 'why')[0] || '' }; };
  const put = (cut) => {
    const n = many && picked(pop.main, 'cn')[0] === '1' ? 1 : l.qty, key = JSON.stringify([...JSON.parse(l.key).slice(0, 4), ...(cut ? [cut] : [])]), { cut: was, ...rest } = l, line = { ...rest, key, qty: n, ...(cut ? { cut } : {}) };
    if (key !== l.key) {
      const same = cart.findIndex((x) => x.key === key);
      if (same >= 0) cart[same].qty += n;
      if (n < l.qty) { l.qty -= n; if (same < 0) cart.splice(i + 1, 0, line); } else if (same >= 0) cart.splice(i, 1); else cart[i] = line;
    }
    drawCart(); pop.close();
  };
  const pop = popup({ title: l.name + (l.size ? ` (${l.size.name})` : ''), body: `<p class="was num" id="cp"></p>${many ? chips(L('Giảm cho'), 'cn', [['all', L('Cả {0} món', l.qty)], ['1', L('Chỉ 1 món')]], ['all'], 1) : ''}<label class="f"><span>${L('Giảm bao nhiêu (đ)')}</span><span class="newp"><input name="cv" ${CASH} maxlength="11" placeholder="0" value="${c ? vnd(l.unit - priceAt(c)) : ''}"><span class="num" id="cs"></span></span></label>
    ${chips(L('Hoặc giảm theo %'), 'lv', steps.map((n) => [String(n), n + '%']), [c?.kind === 'pct' ? String(c.v) : ''], 1)}
    ${chips(L('Lý do'), 'why', whys().map((w) => [w, L(w)]), [c?.why], 1)}`, buttons: [...(c ? [{ label: L('Bỏ giảm'), act: () => put(null) }] : []),
    { label: L('Áp dụng'), cls: 'main', act: () => {
      const n = read(); if (!n.v) throw new Error(L('Gõ số tiền giảm, hoặc chọn %'));
      if ((n.kind === 'pct' ? n.v : (n.v * 100) / l.unit) > most) throw new Error(L('Chỉ được giảm tối đa {0}% một món', most));
      if (!n.why) throw new Error(L('Chọn lý do giảm')); put(n);
    } }] });
  const box = $('[name=cv]', pop.main), show = () => { const n = read(); $('.err', pop.main)?.remove(); $('#cp', pop.main).innerHTML = n.v ? `<s>${money(l.unit)}</s> ${money(priceAt(n))}` : money(l.unit); $('#cs', pop.main).textContent = n.v ? L('Còn {0}', money(priceAt(n))) : ''; };
  chipTaps(pop.main, (k) => { if (k === 'lv') box.value = vnd(l.unit - priceAt(read())); show(); });
  box.oninput = () => { pop.main.querySelectorAll('[data-chips=lv] button').forEach((b) => b.setAttribute('aria-pressed', false)); show(); };
  box.onfocus = () => box.select(); show();
}
// ---- Bàn phím số của Cashier, cùng kiểu với ô PIN. Chạm vào ô tiền hoặc số điện thoại thì hiện ngay dưới ô đó ----
// inputmode none: iPad không bật bàn phím hệ thống, bàn phím rời vẫn gõ được
function keypad(e) {
  if (e.nextPad?.isConnected) return;
  document.querySelectorAll('.np').forEach((x) => x.remove());
  const tel = 'tel' in e.dataset, pad = document.createElement('div'); pad.className = 'pad np'; e.nextPad = pad;
  pad.innerHTML = [1, 2, 3, 4, 5, 6, 7, 8, 9, tel ? 'C' : '000', 0, '⌫'].map((k) => `<button type="button" tabindex="-1" ${k === '⌫' ? `aria-label="${L('Xoá')}"` : k === 'C' ? `aria-label="${L('Xoá hết')}"` : ''}>${k}</button>`).join('');
  pad.onmousedown = (x) => x.preventDefault(); // giữ con trỏ trong ô, không để nút lấy mất
  pad.onclick = (x) => {
    const k = x.target.closest('button')?.textContent; if (!k || e.readOnly) return;
    const v = e.value; let [a, b] = [e.selectionStart ?? v.length, e.selectionEnd ?? v.length];
    if (document.activeElement !== e) { e.focus(); e.setSelectionRange(a, b); }
    if (k === 'C') e.value = '';
    else if (k === '⌫') { if (a === b) a = Math.max(0, a - (v[a - 1] === ',' ? 2 : 1)); e.setRangeText('', a, b, 'end'); }
    else { if ((tel ? v.length - (b - a) + 1 : vnd(v.slice(0, a) + k + v.slice(b)).length) > (e.maxLength > 0 ? e.maxLength : 15)) return; e.setRangeText(k, a, b, 'end'); }
    e.dispatchEvent(new Event('input', { bubbles: true }));
  };
  e.closest('.f').after(pad); pad.scrollIntoView({ block: 'nearest' });
}
// Ô số được chọn thì mở, chạm ra ngoài thì đóng. Mở và đóng đều đợi cú chạm xong, vì popup đổi chiều cao thì chỗ đang bấm bị dời.
// iPad không tự bỏ chọn ô khi chạm ra ngoài nên dựa vào cú chạm, phím Tab thì dựa vào focusout.
let tapping = false, had = null; // had: ô số đang mở lúc bắt đầu chạm
const numOn = () => { const a = document.activeElement; return a?.matches('[data-vnd], [data-tel]') ? a : null; };
const padOff = () => document.querySelectorAll('.np').forEach((n) => n.remove()), padOwn = (t) => !!t?.closest?.('.np') || !!t?.closest?.('.f')?.querySelector('[data-vnd], [data-tel]');
addEventListener('focusin', (x) => { if (!tapping && x.target.matches?.('[data-vnd], [data-tel]')) keypad(x.target); });
addEventListener('pointerdown', () => { tapping = true; had = numOn(); }, true);
for (const k of ['pointerup', 'pointercancel']) addEventListener(k, () => setTimeout(() => { tapping = false; if (numOn()) keypad(numOn()); }, 350), true);
addEventListener('focusout', (x) => { if (!tapping && !padOwn(x.relatedTarget)) padOff(); });
addEventListener('click', (x) => { const now = numOn(); if (now && (padOwn(x.target) || now !== had)) return keypad(now); if (padOwn(x.target)) return; now?.blur(); padOff(); }); // nút vừa bấm tự chọn ô số (như +Khách) thì mở luôn
// Từ nút +Giảm giá: chọn món nào trên bill để giảm
function cutWhich() {
  const cut1 = cart.map((l, i) => [l, i]).filter(([l]) => l.id !== 'fee-line'); // không giảm trên dòng phụ thu
  if (cut1.length === 1) return cutItem(cut1[0][1]);
  const pop = popup({ title: L('Giảm món nào'), body: `<div class="list">${cut1.map(([l, i]) => `<button class="row" data-ci="${i}"><span class="g">${amount(l, L('giờ'))} x ${esc(l.name)}${l.size ? ` (${esc(l.size.name)})` : ''}${cutOn(l) ? `<br><span class="mut">${esc(cutText(l.cut))}</span>` : ''}</span><span class="num">${money(Math.round(l.unit * l.qty))}</span></button>`).join('')}</div>`, buttons: [{ ...voucherBtn(), act: () => { pop.close(); voucherPop(); } }] });
  pop.main.querySelectorAll('[data-ci]').forEach((b) => (b.onclick = () => { pop.close(); cutItem(+b.dataset.ci); }));
}

// Gắn khách vào đơn bằng số điện thoại. Có mạng thì tra tên khách cũ; mất mạng vẫn ghi được, máy chủ tự ghép sau.
// Giảm giá thu ngân chọn: các chương trình đặt sẵn ở Admin › Khuyến mãi, hoặc giảm riêng một món.
// Mã giảm giá: thu ngân gõ mã khách đưa, máy chủ kiểm tra còn hạn, chưa dùng. Cần mạng
function voucherPop() {
  const pop = popup({ title: L('Mã giảm giá'), body: `${vch ? `<p>${L('Đang áp dụng mã <b>{0}</b> · {1}', esc(vch.code), esc(vch.name))}</p>` : ''}${field(L('Nhập mã'), 'code', '', 'maxlength="16" autocomplete="off" autocapitalize="characters" spellcheck="false" placeholder="CS-ABC123"')}`, buttons: [...(vch ? [{ label: L('Bỏ mã'), act: () => { vch = null; drawCart(); pop.close(); } }] : []), { label: L('Áp dụng'), cls: 'main', act: async () => {
    const code = val(pop.main, 'code').trim().toUpperCase(); if (!code) throw new Error(L('Gõ mã'));
    const { voucher } = await api('GET', `/vouchers/check/${encodeURIComponent(code)}?store=${here}`); vch = voucher; drawCart();
    const d = promo(), c = d?.cuts.find((x) => x.name === 'Mã ' + code); pop.close(); toast(c ? L('Mã {0}: giảm {1}', code, money(c.off)) : L('Mã {0} chưa giảm được trên đơn này (đơn tối thiểu {1})', code, money(voucher.min || 0)), !c);
  } }] });
  $('[name=code]', pop.main).focus();
}
const voucherBtn = () => ({ label: vch ? L('Mã {0}', vch.code) : L('Mã giảm giá'), act: () => voucherPop() });
function pickDeal() {
  if (!picks().length) return mayCut() ? cutWhich() : voucherPop();
  // Giảm trên món: bật tắt từng cái. Giảm trên đơn: chọn một. Mặc định đã đánh dấu sẵn theo trang Khuyến mãi của Admin.
  const all = picks(), top = all.filter(onItem), low = all.filter((p) => !onItem(p)), same = (a, b) => [...a].sort().join() === [...b].sort().join();
  const calc = (ids) => { const was = pick; pick = ids === null ? '' : ids.length ? ids.join() : 'none'; const d = promo(); pick = was; return d; }, off = (ids) => calc(ids)?.off || 0;
  const usual = [...top.filter((p) => !p.hand).map((p) => p.id), ...[calc(null)?.order].filter(Boolean)];
  let on = pick === 'none' ? [] : pick ? pick.split(',') : usual;
  const put = (ids) => { on = ids; pick = same(on, usual) ? '' : on.length ? on.join() : 'none'; drawCart(); };
  const body = () => {
    const tops = on.filter((i) => top.some((p) => p.id === i)), base = off(tops);
    const row = (p, d) => { const sel = on.includes(p.id) && d > 0; return `<button class="row dealr ${onItem(p) ? 'sq' : ''}" data-pk="${esc(p.id)}" aria-pressed="${sel}" ${d ? '' : 'disabled'}><i></i><span class="g">${esc(p.name)}${d ? '' : `<br><span class="mut">${L('Đơn này chưa đủ điều kiện')}</span>`}</span><span class="num">${d ? '−' + money(d) : ''}</span></button>`; };
    const list = (t, l) => (l.length ? `${top.length && low.length ? `<p class="lab">${t}</p>` : ''}<div class="list">${l.join('')}</div>` : '');
    return list(L('Giảm trên món'), top.map((p) => row(p, off([p.id])))) + list(L('Giảm trên đơn, chọn một'), low.map((p) => row(p, off([...tops, p.id]) - base))) + `<div class="list nodeal"><button class="row dealr" data-pk="none" aria-pressed="${!on.length}"><i></i><span class="g">${L('Không giảm')}</span></button></div>`;
  };
  const pop = popup({ title: L('Giảm giá'), body: '', buttons: [{ ...voucherBtn(), act: () => { pop.close(); voucherPop(); } }, ...(mayCut() ? [{ label: L('Giảm riêng một món'), act: () => { pop.close(); cutWhich(); } }] : []), { label: L('Xong'), cls: 'main', act: () => pop.close() }] });
  const show = () => { pop.set(body()); pop.main.querySelectorAll('[data-pk]').forEach((b) => (b.onclick = () => {
    const id = b.dataset.pk; if (id === 'none') { put([]); return show(); }
    const has = on.includes(id), item = top.some((p) => p.id === id);
    put(has ? on.filter((i) => i !== id) : [...(item ? on : on.filter((i) => !low.some((p) => p.id === i))), id]); show();
  })); };
  show();
}
function pickClient() {
  const digits = (v) => v.replace(/[\s.()-]/g, '').replace(/^\+?84(?=\d{9,10}$)/, '0'), ok = (v) => /^(0\d{8,10}|\+\d{8,15})$/.test(v);
  const by = who?.buyer, pop = popup({ title: L('Khách hàng'), body: `${field(L('Số điện thoại'), 'phone', who?.phone, 'data-tel inputmode="none" maxlength="20" autocomplete="off"')}${field(L('Tên khách'), 'name', who?.name, 'maxlength="60" autocomplete="off"')}<p class="mut" id="old"></p>${check(L('Khách lấy hoá đơn công ty'), 'inv', !!by)}<div id="byr" ${by ? '' : 'hidden'}>${field(L('Mã số thuế'), 'tax', by?.tax, 'inputmode="numeric" maxlength="14" autocomplete="off"')}${field(L('Tên công ty trên hoá đơn'), 'legal', by?.legal, 'maxlength="160" autocomplete="off"')}${field(L('Địa chỉ công ty'), 'address', by?.address, 'maxlength="240" autocomplete="off"')}${field(L('Email nhận hoá đơn'), 'email', by?.email, 'type="email" maxlength="120" autocomplete="off"')}</div>`, buttons: [
    ...(who ? [{ label: L('Bỏ khách'), act: () => { who = null; drawCart(); pop.close(); } }] : []),
    { label: L('Lưu'), cls: 'main', act: async () => {
      const inv = val(pop.main, 'inv'), phone = digits(val(pop.main, 'phone')); if (!ok(phone) && !(inv && !phone)) throw new Error(L('Số điện thoại không hợp lệ'));
      const buyer = inv ? { tax: val(pop.main, 'tax').replace(/[\s.]/g, ''), legal: val(pop.main, 'legal').trim(), address: val(pop.main, 'address').trim(), email: val(pop.main, 'email').trim() } : null;
      if (buyer && !/^\d{10}(-\d{3})?$/.test(buyer.tax)) throw new Error(L('Mã số thuế gồm 10 số, chi nhánh thêm -3 số'));
      if (buyer && (buyer.legal.length < 4 || buyer.address.length < 6)) throw new Error(L('Nhập tên và địa chỉ công ty trên hoá đơn'));
      await look(); who = { phone, name: val(pop.main, 'name') || (buyer ? buyer.legal : ''), ...(buyer ? { buyer } : {}) }; drawCart(); pop.close();
    } }] });
  $('[name=inv]', pop.main).onchange = (e) => { $('#byr', pop.main).hidden = !e.target.checked; }; // hoá đơn công ty: không cần số điện thoại
  const ph = $('[name=phone]', pop.main), nm = $('[name=name]', pop.main), old = $('#old', pop.main); let last = '';
  const look = async () => {
    const k = digits(ph.value); if (k === last) return; last = k;
    if (nm.readOnly) { nm.value = ''; nm.readOnly = false; } old.textContent = '';
    if (!ok(k)) return;
    const c = (await api('GET', '/clients/find?phone=' + encodeURIComponent(k)).catch(() => ({}))).client;
    if (k !== last || !c) return;
    if (c.name) { nm.value = c.name; nm.readOnly = true; }
    old.textContent = [L('Khách cũ'), L('{0} đơn', c.n), c.note, c.buyer ? L('HĐ công ty: {0}', c.buyer.legal) : ''].filter(Boolean).join(' · ');
    if (c.buyer && !val(pop.main, 'inv')) { $('[name=inv]', pop.main).checked = true; $('#byr', pop.main).hidden = false; fillBuyer(c.buyer); } // khách này hay lấy hoá đơn công ty → điền sẵn
  };
  // Gõ mã số thuế đã từng xuất hoá đơn → tự điền tên, địa chỉ, email công ty (sửa được)
  const tx = $('[name=tax]', pop.main), fillBuyer = (b) => { for (const k of ['tax', 'legal', 'address', 'email']) $(`[name=${k}]`, pop.main).value = b[k] || ''; };
  let lastTax = ''; tx.oninput = async () => { const t = tx.value.replace(/[\s.]/g, ''); if (!/^\d{10}(-\d{3})?$/.test(t) || t === lastTax) return; lastTax = t; const b = (await api('GET', '/clients/buyer?tax=' + t).catch(() => ({}))).buyer; if (b && tx.value.replace(/[\s.]/g, '') === t) fillBuyer(b); };
  ph.oninput = look; if (who) look(); ph.focus();
}
// ---- Màn hình khách: gửi bill đang làm sang màn hình quay về phía khách ----
const wire = 'BroadcastChannel' in window ? new BroadcastChannel('gam-screen') : null; // cửa sổ thứ hai trên cùng máy
let told = '', tellT, waitT, paying = false, doneTill = 0; // paying: đang mở Thanh toán. doneTill: giữ lời cảm ơn tới lúc này
const billNow = () => ({ lines: cart.map((l) => ({ q: amount(l, L('giờ')), n: l.name + (l.size ? ` (${l.size.name})` : ''), t: [...l.addons.map((a) => a.name), l.note].filter(Boolean).join(', '), u: Math.round(l.unit), s: Math.round(l.unit * l.qty) })), by: shiftNow?.by || user.name, way: [L(nameOf(type)), tbl && L('Bàn {0}', tbl)].filter(Boolean).join(' · '), items: count(cart), sub: gross(), cuts: (promo()?.cuts || []).map((c) => ({ n: c.name, off: c.off })), total: sum() });
function tell(s) {
  const t = here + JSON.stringify(s); if (t === told) return; told = t; wire?.postMessage({ store: here, s });
  clearTimeout(tellT); tellT = setTimeout(() => api('PUT', '/screen', { store: here, data: s }).catch(() => { told = ''; }), 120);
}
function tellCart() {
  clearTimeout(waitT); if (paying) return;
  if (cart.length) doneTill = 0;
  if (cart.length && type !== 'app') return tell({ st: 'cart', ...billNow() });
  const ms = doneTill - Date.now(); if (ms > 0 && !cart.length) waitT = setTimeout(tellCart, ms); else tell({ st: 'idle' });
}
// ---- Đơn web: khách tự gọi ở gamcoffee.com. Nhận đơn là mở nó vào giỏ rồi thanh toán như đơn thường ----
let webs = [], webOn = false, webSeen = null, webPop = null, webSkew = 0;
const webTag = (o) => o.name, // tên khách đi theo đơn: bếp, tem, lịch sử đều thấy
  webNo = (o) => '#W' + String(o.no).padStart(2, '0');
async function loadWeb() {
  try {
    const r = await api('GET', '/web?store=' + here); webs = r.orders; webOn = r.on; webSkew = r.now - Date.now();
    const fresh = webSeen ? webs.filter((o) => !webSeen.has(o.id)) : []; webSeen = new Set(webs.map((o) => o.id));
    if (fresh.length) { ding(); if (!webPop) toast(L('Đơn web mới: {0}', fresh.map((o) => `${webNo(o)} ${webTag(o)}`).join(', '))); }
  } catch { return; }
  drawWeb(); webPop?.draw();
}
// Có đơn web chờ nhận: nút đổi màu cam và nhấp nháy để thu ngân thấy ngay
// Hàng kho tổng đang giao tới quán: nút trên đầu trang, bấm để nhận
let INC = [];
async function loadInc() { if (WAITER || !can(user, 'receive')) return; try { INC = (await recvList()).filter((x) => x.dst === here); } catch { return; } const b = $('#incb'); if (b) { b.hidden = !INC.length; b.setAttribute('aria-label', L('Hàng đến')); b.innerHTML = `${pic1('inc', L('Hàng đến'))} <b class="wn">${INC.length}</b>`; } }
function openInc() {
  if (INC.length === 1) return recvPop(INC[0], loadInc);
  const pop = popup({ title: L('Hàng đến'), body: `<div class="list">${INC.map((x, i) => `<button class="row" data-ic="${i}"><span class="g">${esc(x.src_name)} · ${dmS(x.day)} ${timeOf(x.at)}<br><span class="mut">${esc(x.lines.map((l) => l.name).slice(0, 4).join(', '))}${x.lines.length > 4 ? '…' : ''}</span></span><span class="num">${L('{0} mã', x.lines.length)}</span></button>`).join('')}</div>`, buttons: [] });
  pop.main.querySelectorAll('[data-ic]').forEach((b) => (b.onclick = () => { pop.close(); recvPop(INC[+b.dataset.ic], loadInc); }));
}
function drawWeb() { const b = $('#webb'); if (!b) return; b.hidden = !webOn && !webs.length; b.classList.toggle('alert', !!webs.length); b.setAttribute('aria-label', L('Đơn web')); b.classList.toggle('zero', !webs.length); b.innerHTML = `${pic1('web', L('Đơn web'))}${webs.length ? ` <span class="wn">${webs.length}</span>` : ''}`; }
function openWeb() {
  const pop = popup({ title: L('Đơn web'), onClose: () => { webPop = null; } });
  let shown = ''; const list = () => {
    const now = JSON.stringify([webOn, webs]); if (now === shown) return; shown = now; // chưa có gì mới thì không vẽ lại, kẻo nút nhảy lúc đang bấm
    pop.set(webs.map((o) => `<section class="wo" data-w="${esc(o.id)}"><div class="wt1"><b>${webNo(o)}</b><span class="wc" ${chStyle(nameOf(o.ch))}>${esc(L(nameOf(o.ch)))}</span><span class="g">${esc(webTag(o))}</span><span class="mut num">${timeOf(o.at)}</span></div><ul>${o.lines.map((l) => `<li><b class="num">${l.qty}</b><span>${esc(l.name)}${l.size ? ` (${esc(l.size.name)})` : ''}${l.tops.length || l.note ? `<small>${esc([...l.tops.map((t) => t.name), l.note].filter(Boolean).join(', '))}</small>` : ''}</span></li>`).join('')}</ul><div class="wt2"><b class="num">${money(o.total)}</b><span class="g ${o.said || o.pay === 'cash' ? 'said' : 'mut'}">${o.deposit ? L('Đã cọc {0} · còn thu {1}', money(o.deposit), money(o.total - o.deposit)) + ' · ' : ''}${o.pay === 'cash' ? L('Khách trả tiền mặt tại quầy') : o.said ? L('Khách báo đã chuyển khoản') : L('Chờ khách chuyển khoản')}</span></div><div class="wb"><button class="btn bad" data-no>${L('Không nhận')}</button>${o.ch === 'booking' ? `<button class="btn" data-dep>${o.deposit ? L('Sửa cọc') : L('Đặt cọc')}</button>` : ''}<button class="btn main" data-ok>${o.pay === 'cash' ? L('Thu tiền và nhận') : L('Kiểm tra tiền và nhận')}</button></div></section>`).join('') || `<div class="empty">${webOn ? L('Chưa có đơn web nào đang chờ') : L('Quán này chưa bật nhận đơn từ website')}</div>`);
    pop.main.querySelectorAll('[data-w]').forEach((e) => { const o = webs.find((x) => x.id === e.dataset.w); $('[data-ok]', e).onclick = () => { pop.close(); takeWeb(o); }; $('[data-no]', e).onclick = () => refuseWeb(o); const dp = $('[data-dep]', e); if (dp) dp.onclick = () => depositPop(o, () => { shown = ''; loadWeb(); }); });
  };
  pop.draw = list; webPop = pop; list(); loadWeb();
}
function takeWeb(o) {
  if (web?.id === o.id) return checkout();
  if (cart.length) hold(); if (cart.length) return; // đang dở đơn khác thì cất vào Đơn giữ
  const all = Object.values(groups).flatMap((g) => g.list);
  cart = o.lines.map((l) => { const tops = l.tops.map((t) => ({ ...t, price: all.find((x) => x.id === t.id)?.price ?? t.price })); return { key: JSON.stringify([l.item, l.size?.id, tops.map((t) => t.id).sort(), l.note, ...(l.cut ? [l.cut] : [])]), id: l.item, name: l.name, size: l.size || undefined, addons: tops, note: l.note, qty: l.qty, unit: l.unit, ...(l.cut ? { cut: l.cut } : {}), ...(l.book ? { book: l.book, hour: l.qty > 1 || undefined } : {}) }; }); // giảm tay quản lý đặt sẵn (giá thực thu phòng) đi theo vào bill
  web = { id: o.id, no: o.no, memo: o.memo, tag: webTag(o), was: o.total, pay: o.pay, ...(o.deposit ? { deposit: o.deposit, dep_mode: o.dep_mode, dep_at: o.dep_at } : {}) }; /* deposit: khách đã cọc, lúc thu chỉ lấy phần còn lại */ type = o.ch; app = appId = pick = ''; appOff = 0; appFee = null; who = o.phone ? { phone: o.phone, name: o.name } : null;
  reprice(); go('new'); draw(); if (sum() !== o.total) toast(L('Giá đã đổi từ lúc khách đặt: {0} thành {1}', money(o.total), money(sum())), true); checkout();
}
function refuseWeb(o) {
  const pop = popup({ title: L('Không nhận {0}?', webNo(o)), body: `${o.said ? `<p class="err">${L('Khách báo đã chuyển {0}. Nhớ hoàn lại nếu tiền đã vào.', money(o.total))}</p>` : ''}${chips(L('Lý do, khách sẽ thấy'), 'why', ['Món vừa hết', 'Quán đang quá đông', 'Không nhận được tiền', 'Quán sắp đóng cửa'].map((w) => [w, L(w)]), [], true)}`, buttons: [{ label: L('Quay lại'), act: () => pop.close() }, { label: L('Không nhận'), cls: 'bad', act: async () => { const why = picked(pop.main, 'why')[0]; if (!why) throw new Error(L('Chọn lý do')); await api('PUT', '/web/' + o.id, { store: here, why }); pop.close(); await loadWeb(); } }] });
  chipTaps(pop.main);
}
function checkout() {
  VLIVE?.off();
  if (tab && cart.some((l, i) => i >= tab.sent)) return sendKitchen(checkout); // món chưa gửi bếp thì gửi trước rồi mới thu tiền
  if (type === 'app' && !app) return toast(L('Chọn app giao hàng'), true);
  if (type === 'app' && !appId.trim() && !noId(app)) return pickApp();
  if (needTable() && !tbl) return pickTable(checkout);
  const no = cart.find((l) => !lineOk(l));
  if (no) return toast(L('{0} không bán ở kênh này, bỏ ra khỏi giỏ trước', no.name), true);
  drawCart();
  const parts = partsOf(), pr = parts ? null : promo(), total = parts ? parts[0].total + parts[1].total : gross() - (pr?.off || 0), w = web, memo = w?.memo || (plain(brand()).replace(/[^a-z]/g, '').slice(0, 3).toUpperCase() || 'POS') + String(Date.now()).slice(-6);
  const dep = Math.min(w?.deposit || 0, total), due = total - dep; // đã cọc trước thì chỉ thu phần còn lại
  let mode = type === 'app' ? 'app' : w && w.pay !== 'cash' ? 'transfer' : 'cash', given = due;
  const bill = billNow(), pop = popup({ title: L('Thanh toán'), onClose: () => { paying = false; tellCart(); } }); paying = true;
  const submit = async () => {
    if (mode === 'cash' && given < due) throw new Error(L('Tiền khách đưa chưa đủ'));
    const lineOut = (l) => ({ item: l.id, name: l.name, size: l.size || null, tops: l.addons, note: l.note, qty: l.qty, hour: l.hour, unit: l.unit, ...(cutOn(l) ? { cut: { ...l.cut, off: cutOff({ ...l, sum: Math.round(l.unit * l.qty) }) } } : {}) });
    // Một hoặc hai bill (tự tách đặt phòng khỏi đồ ăn uống). Tiền mặt: tiền khách đưa ghi hết vào bill đầu, bill sau vừa đủ
    const one = (list, ch, pr1, total1, first, id1) => ({ uid: user.id, live: true, o: { id: id1, store: here, at: Date.now(), ...(w ? { tag: w.tag } : {}), ch, ...(first && needTable() && tbl ? { tbl } : {}), ...(type === 'app' ? { app_id: appId.trim().toUpperCase(), ...(appOff ? { appoff: appOff } : {}), ...(appFee !== null && appFee !== undefined ? { appfee: appFee } : {}) } : {}), ...(who?.phone ? { client: { phone: who.phone, name: who.name } } : {}), ...(who?.buyer ? { buyer: who.buyer } : {}), discount: pr1?.off || 0, promo: pr1?.name, ...(pick ? { pick } : {}), ...(vch && (first || !parts) ? { voucher: vch.code } : {}), mode, given: mode === 'cash' ? (first ? given - (total - total1) + dep : total1) : total1, total: total1, memo: first ? memo : memo + 'B', ...(first && dep ? { deposit: dep, dep_mode: w.dep_mode || 'cash', ...(w.dep_at ? { dep_at: w.dep_at } : {}) } : {}), lines: list.map(lineOut) } });
    const all = parts ? [one(parts[0].list, parts[0].ch, parts[0].pr, parts[0].total, true, w?.id || tab?.id || uid()), one(parts[1].list, 'booking', parts[1].pr, parts[1].total, false, uid())] : [one(cart, type === 'app' ? app : type, pr, total, true, w?.id || tab?.id || uid())], a = all[0];
    try { for (const x of all) keep(x); } catch { throw new Error(L('Bộ nhớ tablet đầy, chưa ghi được đơn. Có mạng thì chờ gửi bớt rồi thử lại.')); }
    pop.lock(true); pop.main.querySelectorAll('button,input').forEach((e) => (e.disabled = true));
    let order = null, order2 = null;
    if (online) {
      try { order = await push(a); if (all[1]) order2 = await push(all[1]); } catch (e) {
        if (refused(e)) { if (!order) { for (const x of all) drop(x); } else drop(all[1]); pop.lock(false); await load().catch(() => {}); draw(); throw new Error(e.message + L('. Đóng lại và kiểm tra giỏ hàng.')); } // máy chủ từ chối, chưa ghi gì
      }
    }
    const sent = !!order, wasTab = !!tab; // bill ở bàn: bếp đã có món từ lúc gửi, không in phiếu bếp lần nữa
    if (!sent) { a.o.label = nextLabel(); a.live = false; keep(a); order = viewOf(a); }
    if (all[1] && !order2) { all[1].o.label = nextLabel(); all[1].live = false; keep(all[1]); order2 = viewOf(all[1]); }
    doneTill = Date.now() + 60000; if (mode !== 'app') tell({ ...bill, st: 'done', no: shortNo(order), when: order.at, mode, change: Math.max(0, (mode === 'cash' ? given : due) - due), ...(cfg.bill !== 'print' && sent ? { link: billLink(cfg, order) } : {}) }); // bill QR: màn hình khách hiện mã để khách quét
    clearOrder(); badge();
    pop.lock(false); $('h2', pop.el).textContent = sent ? L('Xong') : L('Đã lưu trên tablet');
    pop.set(`<p class="big">${shortNo(order)}${order2 ? ' + ' + shortNo(order2) : ''}</p>${order2 ? `<p class="c mut">${L('Tách hai bill: F&B {0}, đặt phòng {1}', money(order.total), money(order2.total))}</p>` : ''}<p class="c">${order.app ? esc(wayOf(order)) + ' ·' : L(METHOD[order.mode])} ${money(total)}</p>${dep ? `<p class="c mut">${L('Đã cọc {0}, thu thêm {1}', money(dep), money(due))}</p>` : ''}${mode === 'cash' && given > due ? `<p class="big">${L('Thối {0}', money(given - due))}</p>` : ''}${sent ? '' : `<p class="c mut">${L('Chưa in được. Pha theo danh sách này, có mạng đơn sẽ tự gửi lên.')}</p>${itemsOf(order)}`}`);
    pop.buttons([...(sent && cfg.bill !== 'print' && billLink(cfg, order) ? [{ label: L('QR bill'), act: () => { pop.set(`<p class="big">${shortNo(order)}</p>${billQr(cfg, order)}`); } }] : []), ...(sent && (cfg.printer === '1' || (cfg.tprinter === '1' && cfg.tlate === '0')) ? [{ label: L('In lại'), act: () => { printOrder(cfg, order); if (order2) printOrder(cfg, order2, { ticket: false }); } }] : []), { label: L('Đơn mới'), cls: 'main', act: () => pop.close() }]);
    if (w) loadWeb();
    if (sent) printOrder(cfg, order, { drawer: order.mode === 'cash', ...(wasTab ? { ticket: false } : {}) }).catch((e) => toast(e.message, true));
    if (sent && order2) printOrder(cfg, order2, { ticket: false }).catch((e) => toast(e.message, true)); // bill đặt phòng in riêng, không phiếu bếp
  };
  // Mã VietQR đưa sang màn hình khách ngay khi mở Thanh toán, khỏi chờ thu ngân bấm Chuyển khoản. Đơn web khách đã có mã trên điện thoại
  const ok = cfg.bank_bin && cfg.bank_acc, qr = ok && type !== 'app' ? vietqr(cfg, due, memo) : '', bankTo = qr ? { due, qr, bank: cfg.bank_name, acc: cfg.bank_acc, memo } : {}; // chuyển khoản đúng phần còn thu
  const paint = () => {
    if (mode === 'app') {
      pop.set(`<p class="big num">${money(total)}</p><p class="c"><b>${esc(nameOf(app))} ${esc(appId.trim().toUpperCase())}</b><br><span class="mut">${L('Khách trả qua app, quán không thu tiền.')}</span></p>`);
      return pop.buttons([{ label: L('Xác nhận đơn'), cls: 'main', act: submit }]);
    }
    const quick = [...new Set([due, ...[1000, 50000, 100000, 200000, 500000].map((n) => Math.ceil(due / n) * n)])].sort((a, b) => a - b).slice(0, 5);
    pop.set(`<p class="big num">${money(due)}</p>${dep ? `<p class="c mut">${L('Tổng {0}, đã cọc {1}', money(total), money(dep))}</p>` : ''}<div class="seg type" style="margin-bottom:16px">${[['cash', L('Tiền mặt')], ['transfer', L('Chuyển khoản')]].map(([k, t]) => `<button data-m="${k}" class="${k === mode ? 'on' : ''}">${t}</button>`).join('')}</div>${mode === 'cash' ? `<p class="lab">${L('Khách đưa')}</p><div class="opts">${quick.map((n) => `<button data-q="${n}" class="num">${n === due ? L('Vừa đủ') : money(n)}</button>`).join('')}</div>${field(L('Số khác'), 'given', '', CASH + ' maxlength="11" placeholder="0"')}<p class="c" id="chg"></p>` : '<div id="qr" class="c mut"></div>'}`);
    pop.main.querySelectorAll('[data-m]').forEach((b) => (b.onclick = () => { mode = b.dataset.m; paint(); }));
    if (mode === 'cash') {
      const show = () => { pop.main.querySelectorAll('[data-q]').forEach((b) => b.classList.toggle('on', +b.dataset.q === given)); $('#chg').innerHTML = given >= due ? `${L('Tiền thối')} <b class="num">${money(given - due)}</b>` : L('Còn thiếu {0}', money(due - given)); tell({ st: 'cash', ...bill, given, ...(w ? {} : bankTo) }); };
      pop.main.querySelectorAll('[data-q]').forEach((b) => (b.onclick = () => { given = +b.dataset.q; $('[name=given]', pop.main).value = ''; show(); }));
      $('[name=given]', pop.main).oninput = (e) => { given = parseMoney(e.target.value); show(); };
      show(); pop.buttons([{ label: L('Đã thu tiền'), cls: 'main', act: submit }]);
    } else {
      if (!w) tell({ st: 'transfer', ...bill, ...bankTo });
      $('#qr').innerHTML = ok ? `<img class="qr" alt="${L('Mã VietQR')}" src="${qr}"><div>${esc(cfg.bank_name)} · ${esc(cfg.bank_acc)}</div><div>${L('Nội dung: {0}', memo)}</div>` : `<p>${L('Chưa cài tài khoản ngân hàng.')}<br>${L('Vẫn có thể ghi nhận nếu khách đã chuyển.')}</p>`;
      pop.buttons([{ label: L('Tiền đã vào'), cls: 'main', act: submit }]);
    }
  };
  paint();
}
// Check in: nhân viên chọn tên, nhập PIN, rồi check in hoặc check out. Giờ lấy theo máy chủ nên cần có mạng.
// Số nhân viên đang trong ca ở quán này, trên nút Check in
function duty(n) { const b = $('#punch'); if (!b || n == null) return; b.innerHTML = `${pic1('punch', 'Check in')}${n ? ` <i class="cnt num">${n}</i>` : ''}`; b.setAttribute('aria-label', n ? `Check in, ${L('{0} người đang trong ca', n)}` : 'Check in'); }
async function punch() {
  const title = 'Check in · ' + (user.role === 'cashier' ? user.name : shopName()), pop = popup({ title, body: `<p class="mut">${L('Đang tải…')}</p>`, onClose: () => cam?.off() });
  let users, cam, cas = [];
  // Nhãn ca có biểu tượng như ở Admin và trang Nhân viên
  const badge = (s) => `${shiftPill(s.name, cas)} <span class="nw">${s.t1}–${s.t2}</span>`;
  try { const d = await api('GET', '/users'); users = d.users; cas = (d.shifts || []).sort((a, b) => (b.store === here) - (a.store === here)); // Chỉ nhân viên của quán này, và người quán khác được xếp ca ở đây hôm nay
    users = users.filter((u) => u.role !== 'owner' && u.role !== 'cashier' && (u.store === here || u.at?.includes(here))); } catch (e) { return pop.set(`<p>${esc(e.message)}</p>`); }
  // Đăng ký tăng ca khi đã hết giờ ca mà vẫn làm: chọn số giờ, hoặc trọn ca sau của quán
  const next1 = (u) => cas.find((s) => s.store === here && u.last.t2 > u.last.t1 && s.t1 > u.last.t1 && s.t2 > u.last.t2), minsTo = (a, b) => +b.slice(0, 2) * 60 + +b.slice(3) - +a.slice(0, 2) * 60 - +a.slice(3);
  const askOt = (u, pin, s) => {
    const n = next1(u), all = n ? Math.max(60, Math.round(minsTo(u.last.t2, n.t2) / 60) * 60) : 0, wait = s.claim > 0 && s.ot == null, head = `<p class="who1"><b>${esc(u.name)}</b> <span class="mut">${badge(s.shift)}</span></p>`;
    if (s.ot > 0) { pop.set(head + `<p class="c">${L('Quản lý đã duyệt {0} tăng ca. Làm nhiều hơn thì nhập lại lúc check out.', oh(s.ot))}</p>`); return pop.buttons([{ label: L('Xong'), cls: 'main', act: pick }]); }
    pop.set(`${head}${s.claim > 0 && !wait ? `<p class="err">${L('Quản lý không duyệt {0}. Bạn có thể gửi lại.', oh(s.claim))}</p>` : ''}${chips(L('Kế hoạch tăng ca hôm nay'), 'hours', [...[1, 2, 3, 4, 5, 6].map((h) => h * 60).filter((m) => m !== all).map((m) => [String(m), oh(m)]), ...(all ? [[String(all), `${L('Cả {0}', n.name)} · ${oh(all)}`, n.icon]] : [])], [String(s.claim || '')], 1)}${chips(L('Lý do'), 'why', s.ot_whys.map((w) => [w, L(w)]), [s.why], 1)}`);
    chipTaps(pop.main);
    const send = async (ot, why) => { await api('POST', '/punch', { id: u.id, pin, act: 'ot', ot, why }); u.last.claim = ot; u.last.ot = ot ? null : 0; toast(ot ? L('Đã gửi, chờ Quản lý duyệt') : L('Đã bỏ đăng ký tăng ca')); pick(); };
    pop.buttons([...(wait ? [{ label: L('Bỏ đăng ký'), cls: 'bad', act: () => send(0) }] : []), { label: wait ? L('Lưu') : L('Gửi Quản lý'), cls: 'main', act: () => { const m = +picked(pop.main, 'hours')[0], why = picked(pop.main, 'why')[0]; if (!m) throw new Error(L('Chọn số giờ tăng ca')); if (!why) throw new Error(L('Chọn lý do tăng ca')); return send(m, why); } }]);
  };
  const name1 = (t) => ($('header h2', pop.el).textContent = t);
  const ask = (u, forOt) => (name1(forOt ? L('Kế hoạch tăng ca') : title), pinPad(pop.main, u.name, async (pin) => {
    const s = await api('POST', '/punch', { id: u.id, pin }); if (forOt && s.open) return askOt(u, pin, s);
    cam = clockStep(pop, u.name, s, cas, async (d) => { const r = await api('POST', '/punch', { id: u.id, pin, store: here, ...d }); duty(users.filter((x) => (x.id === u.id ? !r.out : x.last && !x.last.out && x.last.store === here)).length); return r; });
  }, pick));
  // Đã làm bao lâu từ lúc vào ca, tự chạy khi danh sách đang mở
  const since = (t) => hm(Math.max(0, Math.floor((Date.now() - t) / 6e4)));
  // Hết giờ ca thì hiện nút Tăng ca dưới nút Check out
  const past = (u) => !!u.last.hourly && endOf(u.last.in, u.last.t1, u.last.t2) <= Date.now();
  const clock1 = setInterval(() => { if (!pop.el.isConnected) return clearInterval(clock1); pop.main.querySelectorAll('[data-since]').forEach((e) => (e.textContent = since(+e.dataset.since))); pop.main.querySelectorAll('[data-oti]').forEach((e) => (e.hidden = !past(users[e.dataset.oti]))); }, 15000);
  const pick = () => {
    name1(title);
    const on = users.filter((u) => u.last && !u.last.out && u.last.store === here), off = users.filter((u) => !on.includes(u));
    const note = (u) => (!u.last ? '' : u.last.out ? L('Đã ra ca {0}', timeOf(u.last.out)) : u.last.store === here ? '' : L('Đang trong ca ở {0}', stores.find((s) => s.id === u.last.store)?.name || ''));
    // Ca của lần vào ca này, chưa vào thì là ca được xếp hôm nay
    const ca = (u) => { const l = on.includes(u) ? (u.last.shift ? [{ name: u.last.shift, ...u.last }] : []) : u.plan || []; return l.length ? l.map(badge).join('<br>') : esc(shiftText()); };
    const list = (t, l) => (l.length ? `<p class="lab">${t}</p><div class="list">${l.map((u) => { const i = users.indexOf(u), here1 = on.includes(u), tag = here1 ? 'div' : 'button'; return `<${tag} class="row ckr" ${here1 ? '' : `data-i="${i}"`}>${face(u.name, avUrl(u.av) || (on.includes(u) && u.last.pic))}<span class="g"><b>${esc(u.name)}</b><br><span class="mut">${ca(u)}</span>${on.includes(u) ? `<br><span class="onn num">${L('Vào {0}', timeOf(u.last.in))} · <span data-since="${u.last.in}">${since(u.last.in)}</span></span>` : note(u) ? `<br><span class="mut">${esc(note(u))}</span>` : ''}</span>${here1 ? `<span class="gos"><button class="btn go1 out" data-i="${i}">Check out</button><button class="btn go1 ot1" data-oti="${i}" ${past(u) ? '' : 'hidden'}>${L('Tăng ca')}${u.last.claim > 0 ? ' ' + oh(u.last.ot || u.last.claim) : ''}</button></span>` : '<span class="btn go1">Check in</span>'}</${tag}>`; }).join('')}</div>` : '');
    pop.buttons([]); pop.set(users.length ? list(L('Đang trong ca · {0}', on.length), on) + list(L('Chưa vào ca'), off) : `<div class="empty">${L('Chưa có nhân viên ở cửa hàng này. Thêm ở trang Admin.')}</div>`); duty(on.length);
    pop.main.querySelectorAll('[data-i]').forEach((b) => (b.onclick = () => ask(users[b.dataset.i])));
    pop.main.querySelectorAll('[data-oti]').forEach((b) => (b.onclick = () => ask(users[b.dataset.oti], true)));
  };
  pick();
}
// ---- Tab Lịch sử: đơn hôm nay của quán này. Ba cột: kênh bán, danh sách đơn, chi tiết đơn. ----
let H = {};
function go(v) {
  view = v; $('#app').classList.toggle('past', v === 'history');
  document.querySelectorAll('[data-v]').forEach((b) => { b.classList.toggle('on', b.dataset.v === v); b.setAttribute('aria-pressed', b.dataset.v === v); });
  if (v === 'history') { H.id = H.ch = ''; drawHist(); loadHist(); }
}
async function loadHist() {
  const h = H;
  try { h.orders = (await api('GET', '/orders?limit=500&store=' + here)).orders; h.note = ''; }
  catch (e) { h.note = e.status ? e.message : h.orders ? L('Đang mất mạng, đơn mới nhất có thể chưa hiện.') : L('Đang mất mạng, chỉ thấy đơn lưu trên tablet.'); h.orders ||= []; }
  if (h === H && view === 'history') drawHist();
}
// Một đơn trong Lịch sử, các cột thẳng hàng: số, giờ, kênh bán, cách trả (chỉ biểu tượng), tổng. Đơn app thì khách trả qua app nên không có biểu tượng
const PAYI = { cash: '<rect x="2.500" y="6" width="19" height="12" rx="2"/><circle cx="12" cy="12" r="2.800"/><path d="M6 9.500v5M18 9.500v5"/>', transfer: '<path d="M3.500 9.500 12 4.500l8.500 5zM5.500 9.500V17M10 9.500V17M14 9.500V17M18.500 9.500V17M3.500 19.500h17"/>' };
const payIcon = (m) => (PAYI[m] ? `<svg class="payi ${m}" viewBox="0 0 24 24" role="img" aria-label="${L(METHOD[m])}"><title>${L(METHOD[m])}</title>${PAYI[m]}</svg>` : '');
const histRow = (o, on) => `<button class="row hrow" data-h="${esc(o.id)}" aria-pressed="${on}"><b>${shortNo(o)}</b><span class="mut num">${timeOf(o.at)}</span><span class="hs">${o.app ? `${esc(o.app)} <span class="nw">${esc(o.app_id || '')}</span>` : esc(sourceOf(o))}${o.refund_at ? ` <span class="bad1">${L('đã hoàn')}</span>` : ''}${o.no && o.label ? `<br><span class="mut">Offline #${esc(o.label)}</span>` : ''}${o.a ? `<br><span class="warn">${o.a.error ? L('Cần xử lý') : L('Chờ gửi')}</span>` : ''}</span>${o.app ? '<i></i>' : payIcon(o.mode)}<span class="num ht">${money(o.total)}</span></button>`;
const wideHist = matchMedia('(min-width: 641px)');
function drawHist() {
  const got = new Set((H.orders || []).map((o) => o.id)), wait = queue().reverse().filter((a) => !got.has(a.o.id));
  const all = [...wait.map((a) => ({ ...viewOf(a), label: a.o.label || L('Đang gửi'), a })), ...(H.orders || [])], per = (c) => all.filter((o) => o.ch === c).length;
  const cs = channels.filter((c) => per(c.id) || chans().includes(c)); if (H.ch && !cs.some((c) => c.id === H.ch)) H.ch = '';
  const rows = all.filter((o) => !H.ch || o.ch === H.ch), one = rows.find((o) => o.id === H.id) || (wideHist.matches ? rows[0] : null); // máy tính bảng mở sẵn đơn mới nhất, điện thoại thì hiện danh sách
  $('#hc').innerHTML = [['', L('Tất cả'), all.length, ''], ...cs.map((c) => [c.id, L(c.name), per(c.id), chStyle(c.name)])].map(([k, t, n, st]) => `<button data-hc="${esc(k)}" aria-pressed="${k === H.ch}" ${st}><span class="${st ? 'dot' : ''}">${esc(t)}</span><span class="num">${n}</span></button>`).join('');
  $('#hl').innerHTML = (H.note ? `<p class="mut hn">${esc(H.note)}</p>` : '') + (rows.map((o) => histRow(o, o === one)).join('') || `<div class="empty">${H.orders ? L('Chưa có đơn nào') : L('Đang tải…')}</div>`);
  $('#app').classList.toggle('one', !!one); drawOne(one);
  document.querySelectorAll('[data-hc]').forEach((b) => (b.onclick = () => { H.ch = b.dataset.hc; H.id = ''; drawHist(); $('#hl').scrollTop = 0; }));
  document.querySelectorAll('[data-h]').forEach((b) => (b.onclick = () => { H.id = b.dataset.h; drawHist(); $('#hd').scrollTop = 0; }));
}
// Ô khách, chỉ hiện khi đơn có gắn khách
const clientBox = (o) => (o.client_phone ? `<div class="list cbox"><div class="row"><span class="g"><span class="mut">${L('Khách')}</span><br><b>${esc(o.client_name || L('Chưa có tên'))}</b></span><span class="num">${esc(o.client_phone)}</span></div></div>` : '');
const noteLines = (o) => { const l = [...(o.mode === 'transfer' && o.memo ? [[L('Mã chuyển khoản'), esc(o.memo)]] : []), ...orderMore(o)]; return l.length ? `<dl class="oinf">${infoRows(l)}</dl>` : ''; };
function drawOne(o) {
  if (!o) return void ($('#hd').innerHTML = `<div class="empty">${L('Chọn một đơn để xem chi tiết')}</div>`);
  const a = o.a, other = a && a.uid !== user.id && !a.error;
  const btn = a ? (other ? null : [a.price ? L('Ghi theo giá lúc bán') : L('Gửi ngay'), () => resend(a)]) : cfg.printer === '1' ? [L('In lại bill'), async () => { await printOrder(cfg, o, { ticket: false, cups: false }); toast(L('Đã gửi máy in')); }] : null;
  const more = a ? [] : [['kit', L('In lại phiếu bếp'), { bill: false, cups: false }, cfg.printer === '1' && cfg.ticket === '1' && o.lines.some((l) => !l.hour)], ['tem', L('In lại tem'), { bill: false, ticket: false, cups: true }, cfg.tprinter === '1' && cupsOf(cfg, o).length]].filter((x) => x[3]);
  $('#hd').innerHTML = `<button class="ph back" id="hb">‹ ${L('Lịch sử')}</button><div class="hh"><h2>${L('Đơn {0}', esc(shortNo(o)))} <span class="mut">${timeOf(o.at)}</span></h2><span class="hk" ${chStyle(o.app || o.ch_name)}><b>${o.app ? `${esc(o.app)} ${o.app_id ? '#' + esc(o.app_id) : ''}` : esc(sourceOf(o))}</b>${o.app ? '' : `${payIcon(o.mode)}${L(METHOD[o.mode])}`}</span></div>${itemsOf(o)}${clientBox(o)}${noteLines(o)}${a ? `<p class="${a.error ? 'err' : 'mut'}">${esc(LE(a.error) || (other ? L('Người bán đơn này cần đăng nhập để gửi') : L('Tự gửi khi có mạng')))}</p>` : ''}${!a && cfg.bill !== 'print' && billLink(cfg, o) ? billQr(cfg, o) : ''}${btn ? `<button class="btn main wide" id="hgo">${btn[0]}</button>` : ''}${more.length ? `<div class="hprn">${more.map(([k, t]) => `<button class="btn" data-prn="${k}">${t}</button>`).join('')}</div>` : ''}${billActs(o).length ? `<div class="hprn">${billActs(o, loadHist).map(([t], k) => `<button class="btn" data-ba="${k}">${t}</button>`).join('')}</div>` : ''}`;
  document.querySelectorAll('[data-ba]').forEach((b) => (b.onclick = async () => { try { await billActs(o, loadHist)[b.dataset.ba][1](); } catch (x) { toast(x.message, true); } }));
  document.querySelectorAll('[data-prn]').forEach((b) => (b.onclick = async () => { b.disabled = true; try { await printOrder(cfg, o, more.find((x) => x[0] === b.dataset.prn)[2]); toast(L('Đã gửi máy in')); } catch (x) { toast(x.message, true); } b.disabled = false; }));
  $('#hb').onclick = () => { H.id = ''; drawHist(); };
  if (btn) $('#hgo').onclick = async (e) => { const b = e.currentTarget; b.disabled = true; try { await btn[1](); } catch (x) { toast(x.message, true); } b.disabled = false; };
}
// Gửi lại đơn đang chờ. Đơn lệch giá thì cần người có quyền duyệt.
async function resend(a) {
  if (a.price && !can(user, 'refund')) throw new Error(L('Người có quyền duyệt cần đăng nhập trên tablet này'));
  const left = () => queue().some((x) => x.o.id === a.o.id);
  await sync(); Object.assign(a, { retry: true, fix: !!a.price, uid: user.id }); if (left()) keep(a);
  await sync(); await loadHist();
  if (left()) throw new Error(online ? L('Chưa gửi được, mở lại đơn để xem lý do') : L('Vẫn đang mất mạng'));
}
(async () => {
  user = await login(['sell']);
  if (user.role !== 'owner' && user.store && user.store !== here) { here = user.store; store.set('store', here); cart = []; store.set('cart', cart); } // tài khoản của quán nào thì bán ở quán đó
  try { await load(); } catch (e) { return failScreen(e); }
  if (!stores.some((s) => s.id === here && s.active)) await pickStore();
  navigator.storage?.persist?.().catch(() => {});
  for (const a of queue()) if (a.live) { a.live = false; a.o.label ||= nextLabel(); keep(a); } // app bị đóng giữa lúc thanh toán
  shell(); checkShift(!WAITER);
  const tick = async () => {
    try { const r = await api('GET', '/print-status?store=' + here); badge(printErrs(cfg, r)); duty(r.on); if (queue().length) await sync(); } catch { badge(); }
    if (view === 'history') loadHist();
  };
  setInterval(loadInc, 60000); loadWeb(); setInterval(loadWeb, 5000); audio(); document.addEventListener('click', audio);
  tick(); setInterval(tick, 15000); addEventListener('online', tick); addEventListener('offline', () => { online = false; badge(); });
  document.addEventListener('focusout', () => setTimeout(() => { if (!typing()) scrollTo(0, 0); }, 60)); // iPad đẩy cả trang lên khi mở bàn phím, đóng thì trả về chỗ cũ
  setInterval(() => { if (!document.querySelector('dialog')) load().then(draw).catch(() => {}); }, 120000);
  // Màn hình Cashier không tự tắt: tắt là không báo được đơn web, trang đặt món cũng tưởng quán nghỉ
  const lit = () => { if (!document.hidden) { navigator.wakeLock?.request('screen').catch(() => {}); loadWeb(); } }; lit(); document.addEventListener('visibilitychange', lit); document.addEventListener('click', () => { if (!lit.t || Date.now() - lit.t > 60000) { lit.t = Date.now(); navigator.wakeLock?.request('screen').catch(() => {}); } });
})();
if ('serviceWorker' in navigator) navigator.serviceWorker.register('/sw.js', { updateViaCache: 'none' }).catch(() => {});

// ---- Gọi tại bàn ----
// Thu ngân chuyển chế độ trong menu ☰: gọi tại quầy (như cũ) hoặc gọi tại bàn. Gọi tại bàn: bên phải là sơ đồ bàn, bấm bàn mới ra menu; bấm món, Gửi bếp (bill treo ở bàn, khách gọi thêm được), cuối cùng Thanh toán như đơn thường.
// Bill treo nằm trên máy chủ (bảng tabs) nên máy nào cũng mở được; thanh toán xong thành đơn với cùng mã nên bếp không bị rối. Chế độ nhớ theo máy.
Object.assign(EN, { 'Chuyển sang gọi tại bàn': 'Switch to table service', 'Chuyển sang gọi tại quầy': 'Switch to counter service', 'Đang gọi tại bàn': 'Table service on', 'Đang gọi tại quầy': 'Counter service on', 'Chọn bàn': 'Pick a table', 'Bàn {0}': 'Table {0}', 'Trống': 'Free', 'Gửi bếp': 'Send to kitchen', 'Đã gửi bếp': 'Sent to kitchen', 'Đã gửi bếp {0} món': 'Sent {0} items to kitchen', 'Món đã gửi bếp, không bớt được': 'Already sent to the kitchen, cannot reduce', 'Món đã gửi bếp, không sửa được. Thêm món mới nếu khách gọi thêm.': 'Already sent to the kitchen, cannot edit. Add a new line if the guest orders more.', 'Đóng bàn': 'Close table', 'Đóng bàn {0}? Bill chưa thu tiền sẽ bị bỏ, bếp cũng bỏ các món này.': 'Close table {0}? The unpaid bill is dropped and the kitchen drops these items.', 'Cần có mạng để gửi bếp': 'You need to be online to send to the kitchen', 'Chưa có bàn nào. Đặt số bàn ở Admin › Cửa hàng.': 'No tables yet. Set the table count in Admin › Stores.', '{0} phút': '{0} min', 'Bill đang mở': 'Open bills', 'Đang làm dở đơn khác, giữ hoặc làm lại trước': 'Another order is in progress; hold or clear it first', 'Bàn {0} còn món chưa gửi bếp': 'Table {0} still has items not sent to the kitchen', 'Bếp xong': 'Kitchen done', 'Đang pha': 'In progress', 'Chọn bàn bên phải để bắt đầu': 'Pick a table on the right to start' });
let MODE = WAITER || store.get('mode') === 'table' ? 'table' : 'counter', TABS = [], tabsT = null;
const tableMode = () => MODE === 'table' && tablesHere() > 0, atTables = () => tableMode() && !tab;
function switchMode() {
  if (cart.length && !tab) return toast(L('Đang làm dở đơn khác, giữ hoặc làm lại trước'), true);
  if (tab && cart.some((l, i) => i >= tab.sent)) return toast(L('Bàn {0} còn món chưa gửi bếp', tab.tbl), true);
  MODE = MODE === 'table' ? 'counter' : 'table'; store.set('mode', MODE); tab = null; cart = []; tbl = ''; type = '';
  draw(); toast(MODE === 'table' ? L('Đang gọi tại bàn') : L('Đang gọi tại quầy'));
}
const tabSum = (t) => t.lines.reduce((n, l) => n + Math.round(l.unit * l.qty), 0), tabMins = (t) => Math.max(0, Math.floor((Date.now() - t.opened) / 60000));
async function loadTabs() { try { const r = await api('GET', '/tabs?store=' + here); TABS = r.tabs; } catch (e) { if (atTables()) toast(e.message, true); } }
// Sơ đồ bàn vẽ vào chỗ menu: ô nhóm món trống, lưới món thành lưới bàn
async function drawTables() {
  $('#app').classList.add('attables');
  const paint = () => {
    if (!atTables()) return;
    const n = tablesHere();
    $('#cats').innerHTML = ''; // sơ đồ bàn không cần thanh nhóm món hay nút tải lại, sơ đồ tự cập nhật mỗi 15 giây
    $('#grid').innerHTML = `<h2 class="sec">${L('Chọn bàn')} <small class="mut">${TABS.length ? L('Bill đang mở') + ': ' + TABS.length : ''}</small></h2><div class="tmap">${Array.from({ length: n }, (_, i) => String(i + 1)).map((k) => { const t = TABS.find((x) => x.tbl === k), st = t ? (t.done ? 'done' : t.ticks?.length ? 'busy' : 'open') : ''; return `<button class="tcell ${st}" data-tb="${k}"><b class="num">${k}</b>${t ? `${WAITER ? '' : `<span class="num">${money(tabSum(t))}</span>`}<small class="mut">${L('{0} món', count(t.lines || []))} · ${L('{0} phút', tabMins(t))}${t.done ? ' · ' + L('Bếp xong') : t.ticks?.length ? ' · ' + L('Đang pha') : ''}</small>` : `<small class="mut">${L('Trống')}</small>`}</button>`; }).join('')}</div>`;
    $('#grid').querySelectorAll('[data-tb]').forEach((b) => (b.onclick = () => openTable(b.dataset.tb)));
  };
  paint(); await loadTabs(); paint();
  clearTimeout(tabsT); tabsT = setTimeout(() => { if (atTables()) drawTables(); }, 15000);
}
function openTable(k) {
  const t = TABS.find((x) => x.tbl === k);
  web = null; who = null; app = appId = pick = ''; appOff = 0; type = 'dine_in'; tbl = k;
  if (t) {
    const all = Object.values(groups).flatMap((g) => g.list);
    cart = t.lines.map((l) => ({ key: JSON.stringify([l.item, l.sid, (l.tops || []).map((x) => x.id).sort(), l.note]), id: l.item, name: l.name, ...(l.hour ? { hour: true } : {}), size: l.sid ? { id: l.sid, name: l.size } : undefined, addons: (l.tops || []).map((x) => ({ id: x.id, name: x.name, price: all.find((y) => y.id === x.id)?.price ?? x.price })), note: l.note || '', qty: l.qty, unit: l.unit }));
    tab = { id: t.id, tbl: k, sent: t.lines.filter((l) => l.sent).length };
  } else { cart = []; tab = { id: uid(), tbl: k, sent: 0 }; }
  reprice(); draw(); cartView(false);
}
// Đang ở một bàn: giỏ giữ nguyên kiểu tại quầy, chỉ còn kênh Tại quán và dòng Bàn (bấm là về sơ đồ). Nút Giữ thành Gửi bếp, Làm lại thành Đóng bàn
function tabBar() {
  $('#tabbar')?.remove(); $('#hdtab')?.remove(); if (!tab) return;
  const fresh = cart.filter((l, i) => i >= tab.sent).length;
  if (WAITER) { // Waiter App: Tại quán · Bàn N nằm trên header cho gọn, bấm vào để về sơ đồ bàn
    const h = document.createElement('button'); h.className = 'btn'; h.id = 'hdtab'; h.innerHTML = `${esc(L(nameOf('dine_in')))} · <b>${L('Bàn')} ${esc(tab.tbl)}</b>${tab.sent ? ` <small class="mut">· ${L('Đã gửi bếp {0} món', count(cart.slice(0, tab.sent)))}</small>` : ''}`; h.onclick = leaveTable; $('.tr').prepend(h);
    $('#type').hidden = true; $('#apps').hidden = true;
    $('#hold').disabled = !fresh; $('#hold').textContent = L('Gửi bếp') + (fresh ? ` (${fresh})` : ''); $('#hold').onclick = () => sendKitchen();
    $('#reset').disabled = false; $('#reset').textContent = L('Đóng bàn'); $('#reset').onclick = closeTable; return;
  }
  $('#type').hidden = false; $('#type').style.setProperty('--n', 1); $('#type').innerHTML = `<button class="on" ${chStyle(nameOf('dine_in'))} data-t="dine_in">${logoImg(channels.find((c) => c.id === 'dine_in'), 'lgs') + esc(L(nameOf('dine_in')))}</button>`;
  $('#apps').hidden = false; $('#apps').style.cssText = ''; $('#apps').innerHTML = `<span>${L('Bàn')}</span><b>${esc(tab.tbl)}${tab.sent ? ` <small class="mut">· ${L('Đã gửi bếp {0} món', count(cart.slice(0, tab.sent)))}</small>` : ''}</b>`; $('#apps').onclick = leaveTable;
  $('#hold').disabled = !fresh; $('#hold').textContent = L('Gửi bếp') + (fresh ? ` (${fresh})` : ''); $('#hold').onclick = () => sendKitchen();
  $('#reset').disabled = false; $('#reset').textContent = L('Đóng bàn'); $('#reset').onclick = closeTable;
}
const tabLines = () => cart.map((l) => ({ item: l.id, size: l.size?.name || '', ...(l.size ? { sid: l.size.id } : {}), tops: l.addons.map((a) => ({ id: a.id, name: a.name, price: a.price })), note: l.note, qty: l.qty, unit: l.unit, ...(l.hour ? { hour: true } : {}) }));
async function sendKitchen(then) {
  if (!tab) return; if (!online) return toast(L('Cần có mạng để gửi bếp'), true);
  const no = cart.find((l) => !lineOk(l)); if (no) return toast(L('{0} không bán ở kênh này, bỏ ra khỏi giỏ trước', no.name), true);
  try { await api('PUT', '/tabs/' + tab.id, { store: here, tbl: tab.tbl, send: true, lines: tabLines() }); tab.sent = cart.length; toast(L('Đã gửi bếp')); if (typeof then === 'function') { drawCart(); then(); } else { tab = null; cart = []; tbl = ''; type = ''; draw(); } } catch (e) { toast(e.message, true); } // gửi bếp xong thì về sơ đồ bàn luôn; gửi trước khi thanh toán thì ở lại
}
// Về sơ đồ bàn: món chưa gửi bếp thì lưu lên máy chủ (chưa gửi) để máy khác hoặc lát nữa mở lại
async function leaveTable() {
  if (!tab) return;
  try { if (cart.length) await api('PUT', '/tabs/' + tab.id, { store: here, tbl: tab.tbl, lines: tabLines() }); } catch (e) { return toast(e.message, true); }
  tab = null; cart = []; tbl = ''; type = ''; draw();
}
function closeTable() {
  if (!tab) return;
  const t = tab, pop = popup({ title: L('Đóng bàn {0}', t.tbl), body: `<p>${L('Đóng bàn {0}? Bill chưa thu tiền sẽ bị bỏ, bếp cũng bỏ các món này.', t.tbl)}</p>`, buttons: [{ label: L('Giữ lại'), act: () => pop.close() }, { label: L('Đóng bàn'), cls: 'bad', act: async () => { try { await api('DELETE', '/tabs/' + t.id + '?store=' + here); } catch (e) { if (e.status !== 409) throw e; } pop.close(); tab = null; cart = []; tbl = ''; type = ''; draw(); } }] });
}
