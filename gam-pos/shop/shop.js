// Khách tự gọi món ở gamcoffee.com/order. Dùng chung popup, nút, cách tính khuyến mãi với POS. Giá cuối cùng do máy chủ tính lại.
const Q = new URLSearchParams(location.search), app = $('#app');
let D = null, way = '', find = '', cart = [], me = store.get('shop_me') || {}, O = null, timer;
// Tài khoản khách: phiên đăng nhập (tok) và thông tin (acct) giữ trong máy
let tok = store.get('shop_tok') || '', acct = store.get('shop_acct') || null;
const sapi = (m, p, b) => api(m, p, b, tok ? { 'X-Shop-Token': tok } : {});
const useAcct = (a) => { if (!a?.token) return; tok = a.token; acct = a.me; store.set('shop_tok', tok); store.set('shop_acct', acct); me = { ...me, name: acct.name, phone: acct.phone }; store.set('shop_me', me); pinMenu(); };
const dropAcct = () => { tok = ''; acct = null; store.set('shop_tok', null); store.set('shop_acct', null); pinMenu(); };
document.addEventListener('click', (e) => { if (e.target.closest?.('#mnu')) drawer(); }); // nút menu ở mọi màn hình của app khách
// Đủ tên và số điện thoại hợp lệ (9 đến 11 số, bắt đầu bằng 0 hoặc +84) thì mới cho đặt
// Ô tên, số trong khung hỏi đặt tên riêng (wn, wp) và tắt tự điền để iPhone không bật thanh AutoFill Contact
const okWho = (d) => !!d && !!val(d, 'wn') && /^(0\d{8,10}|\+?84\d{9,10})$/.test(val(d, 'wp').replace(/[\s.()-]/g, ''));
// Khách chỉ huỷ được đơn trong 30 giây đầu sau khi đặt; sau đó nhờ quầy
const UNDO = 30000;
const MENU = '<svg viewBox="0 0 22 22" aria-hidden="true"><path d="M3.500 6h15M3.500 11h15M3.500 16h15"/></svg>';
const shop = () => D.stores.find((s) => s.id === D.store), saveCart = () => store.set('shop_cart', { store: D.store, cart });
Object.assign(EN, { '✓ Đã lưu mã QR': '✓ QR code saved', 'Lưu mã QR': 'Save QR code', 'Nhấn giữ vào hình, rồi chọn Lưu hình ảnh': 'Press and hold the image, then choose Save Image', 'Bấm Lưu hình ảnh để lưu vào Ảnh': 'Tap Save Image to keep it in Photos', 'Xong. Mở app ngân hàng, chọn quét mã từ ảnh': 'Done. Open your bank app and scan from photo', 'Chưa lưu mã QR': 'QR code not saved', 'Đã lưu mã QR. Xem trong Ảnh hoặc mục Tải về': 'QR code saved. Look in Photos or Downloads', 'Thời trang': 'Fashion', 'Đã thanh toán': 'Paid', 'Tiền mặt': 'Cash', 'Chuyển khoản': 'Bank transfer', 'Nhận bill qua email': 'Get this bill by email', 'Gửi': 'Send', 'Đã gửi bill tới email của bạn': 'The bill was sent to your email', 'Email chưa đúng': 'Invalid email', 'Quán chưa bật gửi email': 'Email is not enabled for this shop', 'Chưa gửi được email': 'Could not send the email', 'Quán gửi email hơi nhiều, thử lại sau ít phút': 'Too many emails right now, try again in a few minutes', 'Ghi chú cho quán (không bắt buộc)': 'Note for the shop (optional)', 'Ví dụ: ít đá cả đơn, mang ra bàn ngoài': 'e.g. less ice for all, bring to the outside table', 'Ghi chú': 'Note', 'Tiền mặt tại quầy': 'Cash at the counter', 'Chuyển khoản': 'Bank transfer', 'Đặt xong, bạn ra quầy trả tiền. Quán thu tiền rồi sẽ làm món ngay.': 'After ordering, pay at the counter. We start making it once you have paid.', 'Mời bạn ra quầy, đọc mã đơn và trả {0}.': 'Please go to the counter, tell us your order code and pay {0}.', 'Hoá đơn điện tử': 'E-invoice', 'số': 'no.', 'bản thử': 'test', 'Tra cứu': 'Look up', 'Hoá đơn công ty': 'Company invoice', 'Lấy hoá đơn công ty': 'Get a company invoice', 'Mã số thuế': 'Tax code', 'Tên công ty trên hoá đơn': 'Company name on the invoice', 'Địa chỉ': 'Address', 'Email nhận hoá đơn (không bắt buộc)': 'Email for the invoice (optional)', 'Đã nhận, hoá đơn công ty sẽ xuất theo thông tin này': 'Got it, the invoice will be issued with these details' });
const count = () => cart.reduce((n, l) => n + l.qty, 0), gross = () => cart.reduce((n, l) => n + l.unit * l.qty, 0);
const deal = () => bestPromo(D.promos, { store: D.store, ch: way, web: true, app: false, at: Date.now(), pick: '', lines: cart.map((l) => ({ item: l.id, cat: D.items.find((i) => i.id === l.id)?.cat, qty: l.qty, base: l.unit - l.tops.reduce((n, t) => n + t.price, 0), sum: l.unit * l.qty })) });
const total = () => gross() - (deal()?.off || 0), wayName = () => L(D.ways.find((w) => w.id === way)?.name || ''), okHere = (l) => !!l.book || D.items.find((i) => i.id === l.id)?.ways.includes(way); // đặt chỗ không phân biệt tại quán hay mang đi
const head = (right = '') => `<header class="sh"><button class="mnu" id="mnu" aria-label="${L('Menu')}">${MENU}</button><i>${esc(brand()[0].toUpperCase())}</i><b>${esc(brand())}</b>${right}<button class="sl" data-lang>${LANG === 'vi' ? 'EN' : 'VI'}</button></header>`;
const sumRows = (o) => `<div class="bsum">${o.cuts.length ? `<div class="row"><span class="g">${L('Tạm tính')}</span><span class="num">${money(o.total + o.off)}</span></div>${o.cuts.map((c) => `<div class="row less"><span class="g">${esc(c.name)}</span><span class="num">−${money(c.off)}</span></div>`).join('')}` : ''}<div class="row sum"><span class="g">${L('Tổng')}</span><span class="num">${money(o.total)}</span></div></div>`;
const more = (l) => [...l.tops.map((t) => '+ ' + t.name), l.note].filter(Boolean).join(', ');

// ---- Thông tin quán: mọi thứ ngoài menu nằm ở đây, bấm tên quán mới hiện ----
const INFO = {
  NGT: { pic: 's-ngt-bar', n: 'Nguyễn Gia Trí', h: '6:30–21:00', at: '10.8018564,106.7159202' },
  DBP: { pic: 's-c10-wall', n: 'Điện Biên Phủ', c: '20:30', at: '10.799587,106.721552' },
  TQD: { n: 'Trương Quốc Dung', a: '43 Trương Quốc Dung, Phú Nhuận', c: '21:00', p: '906987993', at: '10.7980589,106.6728631' } };
// Ảnh bìa và bộ ảnh quán đặt trong Admin › Cửa hàng; chưa đặt thì dùng ảnh có sẵn
const covOf = (s) => (s?.pics?.c ? `/api/shop/sphoto/sc:${s.id}?v=${s.pics.c}` : `img/${INFO[s?.name]?.pic || 'd-suada'}.avif`);
const galOf = (s) => (s?.pics?.g?.length ? s.pics.g.map((g) => `/api/shop/sphoto/${g.k}?v=${g.v}`) : PHOTOS.map((k) => `img/${k}.avif`));
const PHOTOS = ['s-ngt-bar', 's-c10-wall', 's-ngt-in', 's-c10-table', 's-ngt-door', 's-c10-bar', 'd-soda', 'd-suada'];
// Quán đang đóng: một dòng ngắn, kèm giờ mở cửa nếu biết
const openTime = (s) => { const x = INFO[s?.name] || {}; return s?.hours || x.h || (x.c ? L('đến {0}', x.c) : ''); };
const shutLine = (s) => LE(s.shut) + (openTime(s) && s.shut !== 'Chưa nhận đơn online' ? ' · ' + L('Mở {0}', openTime(s)) : '');
const fullName = (s) => s.full || INFO[s.name]?.n || s.name;
// Dấu cộng nét mảnh trên nút thêm món
const PLUS = '<svg viewBox="0 0 16 16" aria-hidden="true"><path d="M8 2.500v11M2.500 8h11"/></svg>';
// Số đã bán làm tròn xuống cho gọn: 37, 300+, 7k+, 12k+. Dưới 10 ly thì không hiện
const soldTxt = (n) => (n >= 10 ? L('Đã bán {0}', n >= 1000 ? Math.floor(n / 1000) + 'k+' : n >= 100 ? Math.floor(n / 100) * 100 + '+' : n) : '');
// Trang mới trượt vào từ phải (Lịch sử đơn, Cài đặt tài khoản): cùng cách dùng như popup (main, set, close, buttons), nút quay lại ở trên
function page({ title, body }) {
  const d = document.createElement('section'); d.className = 'pg'; d.setAttribute('role', 'dialog');
  d.innerHTML = `<header><button class="bk" aria-label="${L('Quay lại')}"><svg viewBox="0 0 10 18" aria-hidden="true"><path d="M8.500 1.500 1.500 9l7 7.500"/></svg></button><h2>${esc(title)}</h2></header><main>${body}</main><footer hidden></footer>`;
  const main = $('main', d), foot = $('footer', d);
  const pg = { el: d, main, set(h) { main.innerHTML = h; }, close() { d.classList.remove('on'); setTimeout(() => d.remove(), 260); },
    buttons(list) { foot.innerHTML = ''; foot.hidden = !list.length; for (const b of list) { const e = document.createElement('button'); e.className = 'btn ' + (b.cls || ''); e.textContent = b.label;
      e.onclick = async () => { e.disabled = true; $('.err', main)?.remove(); try { await b.act(pg); } catch (x) { const p = document.createElement('p'); p.className = 'err'; p.setAttribute('role', 'alert'); p.textContent = x.message; main.append(p); p.scrollIntoView({ block: 'nearest' }); } e.disabled = false; }; foot.append(e); } } };
  $('.bk', d).onclick = () => pg.close(); document.body.append(d); requestAnimationFrame(() => d.classList.add('on'));
  return pg;
}
// Menu ẩn bên trái: tài khoản, lịch sử đơn, mật khẩu, quán, ngôn ngữ
// Máy tính (rộng từ 1024px): menu trái luôn mở bên cạnh, không che trang
const WIDE = matchMedia('(min-width:1024px)');
function pinMenu() { document.querySelector('.drw.pin')?.remove(); document.body.classList.toggle('pinned', WIDE.matches && !!D?.store); if (WIDE.matches && D?.store) drawer(true); }
WIDE.addEventListener?.('change', pinMenu);
function drawer(pin) {
  document.querySelector('.drw:not(.pin)')?.remove();
  const w = document.createElement('div'); w.className = pin ? 'drw pin on' : 'drw';
  const ic = (d) => `<svg viewBox="0 0 22 22" aria-hidden="true"><path d="${d}"/></svg>`;
  const tab = O ? '' : { '': MK === 'partner' ? 'fashion' : 'menu', svc: 'svc', pics: 'pics', about: 'shop' }[PAGE], item = (k, label, d) => `<button data-k="${k}" class="${k === tab ? 'on' : ''}">${ic(d)}<span>${label}</span></button>`;
  // Trên cùng: nút menu ở đúng chỗ nút mở, bấm để đóng. Chưa đăng nhập: lời chào và hai nút ở giữa như trang mở đầu. Đã đăng nhập: tên, số và các mục tài khoản. Quán và ngôn ngữ luôn ở dưới đáy
  const accNav = item('his', L('Lịch sử đơn'), 'M4 5.500h14M4 11h14M4 16.500h9') + item('set', L('Cài đặt tài khoản'), 'M11 8a3 3 0 100 6 3 3 0 000-6zM11 2.500v2M11 17.500v2M2.500 11h2M17.500 11h2M5 5l1.400 1.400M15.600 15.600 17 17M5 17l1.400-1.400M15.600 6.400 17 5');
  // Đã đăng nhập: hàng tên khách nằm dưới cùng menu, trên đó là Lịch sử đơn, Cài đặt tài khoản và ngôn ngữ
  const top = acct
    ? `<div class="dhd"><i>${esc((acct.name || '?').trim().split(' ').pop()[0] || '?')}</i><span><b>${esc(acct.name)}</b></span></div>`
    : `<div class="dwel"><i>${esc(brand()[0].toUpperCase())}</i><h2>${L('Chào mừng đến {0}', esc(brand()))}</h2><p>${L('Đăng nhập để xem lịch sử đơn và đặt nhanh hơn')}</p><button class="btn main" data-k="in">${L('Đăng nhập')}</button></div>`;
  // Giữa: Thực đơn, Dịch vụ (các nhóm món đánh dấu dịch vụ trong Admin), Hình ảnh, Giới thiệu
  const svc = D?.svc || [];
  const mid = `<nav class="dmain">${item('menu', L('Thực đơn'), 'M5 4h12v14H5zM8 8h6M8 11h6M8 14h4')}${svc.length ? item('svc', L('Đặt phòng'), 'M4 6h14v10H4zM8 19h6M11 16v3') : ''}${D?.cats?.some((c) => c.ptype === 'partner') ? item('fashion', L('Thời trang'), 'M8 3l3 2 3-2 4 3-2 3-1-1v10H7V8L6 9 4 6z') : ''}${item('pics', L('Hình ảnh'), 'M3 5h16v12H3zM3 14l4-4 4 4 3-3 5 5M14 8.500h.010')}${item('shop', L('Giới thiệu'), 'M11 19s6-5.300 6-10a6 6 0 00-12 0c0 4.700 6 10 6 10zM11 11a2 2 0 100-4 2 2 0 000 4z')}</nav>`;
  // Trên cùng: danh sách cửa hàng, bấm để đổi quán. Chưa đăng nhập: khung đăng nhập nằm dưới, trên nút đổi ngôn ngữ
  const sline = (s) => `<i>${esc(brand()[0].toUpperCase())}</i><span><b>${esc(fullName(s).replace(new RegExp('^' + brand().replace(/[.*+?^${}()|[\]\\]/g, '\\$&') + '\\s*[-–]\\s*', 'i'), ''))}</b><small class="${s.shut ? 'no' : ''}">${s.shut ? esc(shutLine(s)) : esc((INFO[s.name] || {}).a || s.address || '')}</small></span>`, cur = shop();
  const shops = cur ? `<nav class="dshops"><button class="dcur" id="dcur" aria-expanded="false">${sline(cur)}<svg class="chv" viewBox="0 0 14 8" aria-hidden="true"><path d="M1.500 1.500 7 6.500l5.500-5"/></svg></button></nav>` : '';
  w.innerHTML = `<div class="dbg"></div><aside role="dialog" aria-label="${L('Menu')}">${shops + mid + (acct ? '' : top)}<nav class="dbot">${acct ? accNav : ''}${item('lang', LANG === 'vi' ? 'English' : 'Tiếng Việt', 'M11 3a8 8 0 100 16 8 8 0 000-16zM3 11h16M11 3c2.500 2.500 2.500 13.500 0 16M11 3c-2.500 2.500-2.500 13.500 0 16')}</nav>${acct ? top : ''}</aside>`;
  // Mở kiểu app: menu trượt vào từ trái, màn hình chính bị đẩy sang phải (lớp push trên body)
  const off = pin ? () => {} : () => { w.classList.remove('on'); document.body.classList.remove('push'); setTimeout(() => w.remove(), 260); };
  if (pin) document.body.prepend(w); else { document.body.append(w); requestAnimationFrame(() => { w.classList.add('on'); document.body.classList.add('push'); }); }
  $('.dbg', w).onclick = off;
  // Bấm tên quán: danh sách quán nổi lên như tooltip (cùng kiểu chọn của cả app), chọn quán khác thì chuyển
  if ($('#dcur', w)) $('#dcur', w).onclick = async (e) => { const b = e.currentTarget; b.ariaExpanded = 'true'; const v = await pickAt(b, D.stores.map((s) => ({ v: s.id, label: fullName(s).replace(new RegExp('^' + brand().replace(/[.*+?^${}()|[\]\\]/g, '\\$&') + '\\s*[-–]\\s*', 'i'), ''), sub: s.shut ? LE(s.shut) : '' })), D.store); b.ariaExpanded = 'false'; if (!v) return; off(); if (v !== D.store) { me.picked = true; store.set('shop_me', me); await start(v); } else if (O) menu(); };
  w.querySelectorAll('[data-k], [data-sv], [data-st]').forEach((b) => (b.onclick = async () => { const k = b.dataset.k; off();
    if (b.dataset.st) { if (b.dataset.st !== D.store) { me.picked = true; store.set('shop_me', me); await start(b.dataset.st); } else if (O) menu(); return; }
    if (k === 'x') return;
    if (b.dataset.sv) return service(b.dataset.sv);
    if (k === 'in') acctLogin(); if (k === 'his') acctOrders(); if (k === 'set') acctSettings(); if (k === 'shop') about(); if (k === 'lang') switchLang(); if (k === 'pics') gallery(); if (k === 'svc') services(); if (k === 'fashion') { MK = 'partner'; menu(); } if (k === 'menu' && (O || PAGE || MK !== 'food')) { MK = 'food'; menu(); } else if (k === 'menu') scrollTo({ top: 0, behavior: 'smooth' });
    if (k === 'out') { dropAcct(); toast(L('Đã đăng xuất')); } }));
}
// Đăng nhập bằng email: nhập email, nhận mã 6 số, lần đầu thì thêm tên và số điện thoại. Đăng nhập và tạo tài khoản là một
function acctLogin(then) {
  let email = '', ticket = ''; const done = (r) => { useAcct(r); pop.close(); toast(L('Chào {0}', acct.name)); then?.(); }, lg = () => ({ lang: LANG });
  const pop = popup({ title: L('Đăng nhập'), body: '' }), on = (k, f) => { const b = $(`[data-${k}]`, pop.main); if (b) b.onclick = f; }, go = (sel) => $(sel, pop.main)?.addEventListener('keydown', (e) => { if (e.key === 'Enter') { e.preventDefault(); $('footer .main', pop.el).click(); } });
  const ask = () => {
    pop.set(`${field('Email', 'email', email || me.email || '', 'type="email" inputmode="email" maxlength="120" autocomplete="email" autocapitalize="off"')}<p class="mut">${L('Quán gửi mã 6 số tới email này. Chưa có tài khoản thì tạo luôn.')}</p><p class="swap"><button class="lnk" data-ph>${L('Dùng số điện thoại và mật khẩu')}</button></p>`);
    on('ph', () => { pop.close(); phoneLogin(then); }); go('[name=email]');
    pop.buttons([{ label: L('Gửi mã'), cls: 'main', act: async () => { const e = val(pop.main, 'email').trim(); await sapi('POST', '/shop/account/code', { email: e, ...lg() }); email = e; me.email = e; store.set('shop_me', me); code(); } }]);
  };
  const code = () => {
    pop.set(`<p>${L('Mã đã gửi tới {0}', `<b>${esc(email)}</b>`)}</p>${field(L('Mã 6 số'), 'code', '', 'class="otp" inputmode="numeric" maxlength="6" autocomplete="one-time-code"')}<p class="mut">${L('Chưa thấy thì xem thư mục Spam.')}</p><p class="swap"><button class="lnk" data-re>${L('Gửi lại mã')}</button> · <button class="lnk" data-em>${L('Đổi email')}</button></p>`);
    on('em', ask); on('re', async () => { try { await sapi('POST', '/shop/account/code', { email, ...lg() }); toast(L('Đã gửi mã mới')); } catch (e) { toast(e.message, true); } });
    const i = $('[name=code]', pop.main); i.oninput = () => { i.value = i.value.replace(/\D/g, ''); if (i.value.length === 6) $('footer .main', pop.el).click(); }; i.focus();
    pop.buttons([{ label: L('Xác nhận'), cls: 'main', act: async () => { const r = await sapi('POST', '/shop/account/check', { email, code: i.value }); if (r.token) return done(r); ticket = r.ticket; info(); } }]);
  };
  const info = () => {
    pop.set(`<p class="mut">${L('Lần đầu đăng nhập, cho quán xin tên và số điện thoại.')}</p>${field(L('Tên của bạn'), 'name', me.name || '', 'maxlength="40" autocomplete="name"')}${field(L('Số điện thoại'), 'phone', me.phone || '', 'type="tel" maxlength="16" autocomplete="tel"')}`); go('[name=phone]');
    pop.buttons([{ label: L('Xong'), cls: 'main', act: async () => done(await sapi('POST', '/shop/account/join', { email, ticket, name: val(pop.main, 'name'), phone: val(pop.main, 'phone') })) }]);
  };
  ask();
}
// Cách cũ: số điện thoại và mật khẩu, giữ cho tài khoản đã có
function phoneLogin(then) {
  const pop = popup({ title: L('Đăng nhập'), body: `${field(L('Số điện thoại'), 'phone', acct?.phone || me.phone || '', 'type="tel" maxlength="16" autocomplete="username"')}${field(L('Mật khẩu'), 'pass', '', 'type="password" maxlength="64" autocomplete="current-password"')}<p class="swap">${L('Chưa có tài khoản?')} <button class="lnk" data-up>${L('Tạo tài khoản')}</button> · <button class="lnk" data-em>${L('Dùng email')}</button></p>` });
  $('[data-up]', pop.main).onclick = () => { pop.close(); acctSignup(then); }; $('[data-em]', pop.main).onclick = () => { pop.close(); acctLogin(then); };
  pop.buttons([{ label: L('Đăng nhập'), cls: 'main', act: async () => { useAcct(await sapi('POST', '/shop/account/login', { phone: val(pop.main, 'phone'), pass: $('[name=pass]', pop.main).value })); pop.close(); toast(L('Chào {0}', acct.name)); then?.(); } }]);
}
function acctSignup(then) {
  const pop = popup({ title: L('Tạo tài khoản'), body: `${field(L('Tên của bạn'), 'name', me.name || '', 'maxlength="40" autocomplete="name"')}${field(L('Số điện thoại'), 'phone', me.phone || '', 'type="tel" maxlength="16" autocomplete="username"')}${field(L('Mật khẩu (ít nhất 6 ký tự)'), 'pass', '', 'type="password" maxlength="64" autocomplete="new-password"')}<p class="swap">${L('Đã có tài khoản?')} <button class="lnk" data-in>${L('Đăng nhập')}</button></p>` });
  $('[data-in]', pop.main).onclick = () => { pop.close(); phoneLogin(then); };
  pop.buttons([{ label: L('Tạo tài khoản'), cls: 'main', act: async () => { useAcct(await sapi('POST', '/shop/account/signup', { name: val(pop.main, 'name'), phone: val(pop.main, 'phone'), pass: $('[name=pass]', pop.main).value })); pop.close(); toast(L('Chào {0}', acct.name)); then?.(); } }]);
}
// Cài đặt tài khoản: sửa tên, số điện thoại, email; đổi mật khẩu; đăng xuất
function acctSettings() {
  const pop = page({ title: L('Cài đặt tài khoản'), body: `${field(L('Tên của bạn'), 'name', acct.name, 'maxlength="40" autocomplete="name"')}${field(L('Số điện thoại'), 'phone', acct.phone, 'type="tel" maxlength="16" autocomplete="tel"')}${field(acct.emailOk ? L('Email đăng nhập') : L('Email (không bắt buộc)'), 'email', acct.email || '', `type="email" maxlength="120" autocomplete="email" ${acct.emailOk ? 'disabled' : ''}`)}<div class="set1">${acct.emailOk && !acct.hasPass ? '' : `<button data-pw>${L('Mật khẩu')}<span>${acct.hasPass ? '••••••' : L('Chưa đặt')}</span><svg viewBox="0 0 8 14" aria-hidden="true"><path d="M1.500 1.500 6.500 7l-5 5.500"/></svg></button>`}<button data-out>${L('Đăng xuất')}</button></div>` });
  if ($('[data-pw]', pop.main)) $('[data-pw]', pop.main).onclick = () => { pop.close(); newPass(acctSettings); };
  $('[data-out]', pop.main).onclick = () => { pop.close(); dropAcct(); toast(L('Đã đăng xuất')); };
  pop.buttons([{ label: L('Lưu'), cls: 'main', act: async () => { useAcct(await sapi('POST', '/shop/account/profile', { name: val(pop.main, 'name'), phone: val(pop.main, 'phone'), email: val(pop.main, 'email') })); pop.close(); toast(L('Đã lưu')); } }]);
}
function newPass(then) {
  const pop = popup({ title: acct.hasPass ? L('Đổi mật khẩu') : L('Tạo mật khẩu'), body: `${acct.hasPass ? field(L('Mật khẩu cũ'), 'old', '', 'type="password" maxlength="64" autocomplete="current-password"') : `<p class="mut">${L('Đặt mật khẩu để đăng nhập số {0} trên máy khác.', esc(acct.phone))}</p>`}${field(L('Mật khẩu mới (ít nhất 6 ký tự)'), 'pass', '', 'type="password" maxlength="64" autocomplete="new-password"')}` });
  pop.buttons([{ label: L('Lưu'), cls: 'main', act: async () => { useAcct(await sapi('POST', '/shop/account/pass', { old: $('[name=old]', pop.main)?.value || '', pass: $('[name=pass]', pop.main).value })); pop.close(); toast(L('Đã lưu mật khẩu')); then?.(); } }]);
}
async function acctOrders() {
  const pop = page({ title: L('Lịch sử đơn'), body: `<p class="mut">${L('Đang tải…')}</p>` });
  let r; try { r = await sapi('GET', '/shop/account/me'); } catch (e) { if (e.status === 401) { dropAcct(); pop.close(); return acctLogin(); } return pop.set(`<p class="err">${esc(e.message)}</p>`); }
  acct = r.me; store.set('shop_acct', acct);
  const tag = (st) => (st === 'no' ? `<em class="hs no">${L('Đã huỷ')}</em>` : st === 'wait' ? `<em class="hs wt">${L('Đang chờ')}</em>` : `<em class="hs ok">${L('Hoàn tất')}</em>`);
  const when = (t) => new Date(t).toLocaleString(LANG === 'en' ? 'en-GB' : 'vi-VN', { day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit', timeZone: 'Asia/Ho_Chi_Minh' });
  // Mỗi đơn một thẻ: quán và trạng thái, giờ và số đơn, các món (tối đa 3 dòng), tổng tiền; đơn đặt trên app bấm vào để xem lại
  const card = (o) => { const more = o.items.length - 3; return `<button class="hc" ${o.web ? `data-o="${esc(o.id)}"` : 'disabled'}><header><b>${esc(o.store || '')}</b>${tag(o.st)}</header><small>${when(o.at)}${o.no ? ' · #' + esc(String(o.no)) : ''}</small><ul>${o.items.slice(0, 3).map((x) => `<li><span class="num">${x.q}×</span>${esc(x.n)}</li>`).join('')}${more > 0 ? `<li class="mut">${L('+{0} món khác', more)}</li>` : ''}</ul><footer><span>${L('Tổng')}</span><strong class="num">${money(o.total)}</strong>${o.web ? '<svg viewBox="0 0 8 14" aria-hidden="true"><path d="M1.500 1.500 6.500 7l-5 5.500"/></svg>' : ''}</footer></button>`; };
  pop.set(r.orders.length ? `<div class="hl">${r.orders.map(card).join('')}</div>` : `<p class="empty">${L('Bạn chưa có đơn nào')}</p>`);
  pop.main.querySelectorAll('[data-o]').forEach((b) => (b.onclick = async () => { try { const o = await api('GET', '/shop/orders/' + b.dataset.o); pop.close(); keepOrder(o.id); track(o); } catch (e) { toast(e.message); } }));
}
// ---- Trang Dịch vụ: mỗi nhóm dịch vụ một phần (Phòng họp, Thuê TV...), mỗi dịch vụ có ảnh và nút + ----
let PAGE = '', MK = 'food'; // MK: trang Thực đơn đang hiện đồ ăn uống (food) hay Thời trang (partner, hàng ký gửi)
function services() {
  O = null; PAGE = 'svc'; clearInterval(timer); document.onvisibilitychange = null; document.body.classList.remove('hascart');
  const groups = D.cats.filter((c) => c.service).map((c) => [c, D.svc.filter((i) => i.cat === c.id)]).filter(([, l]) => l.length);
  // Mỗi dịch vụ một hàng như món trong Thực đơn: ảnh, tên, mô tả ngắn, giá, nút +
  const ok = (i) => i.ok, card = (i) => `<button class="it" data-sv="${esc(i.id)}" ${ok(i) || i.unit === 'month' ? '' : 'disabled'}>${i.pic ? `<img class="th" loading="lazy" alt="" src="${picUrl(i)}">` : `<i class="th svth">${ICON_SVC}</i>`}<span><b>${esc(i.name)}</b>${cap(i)}<small>${esc(i.descr || '')}</small><small class="${i.unit === 'month' ? 'fr' : i.busy?.length ? 'bz' : 'fr'}">${i.unit === 'month' ? L('Đang trống · cho thuê theo tháng') : i.busy?.length ? L('Hôm nay đã đặt: {0}', i.busy.map(([a, b]) => `${a}–${b}`).join(', ')) : L('Hôm nay còn trống cả ngày')}</small><strong class="num">${i.price ? money(i.price) + (i.unit === 'hour' ? ' / ' + L('giờ') : i.unit === 'month' ? ' / ' + L('tháng') : '') : ''}</strong></span>${ok(i) ? `<em>${PLUS}</em>` : ''}</button>`;
  app.innerHTML = `<main class="shp"><header class="sh"><button class="mnu" id="mnu" aria-label="${L('Menu')}">${MENU}</button><h1 class="sht">${L('Đặt phòng')}</h1></header>${shop().shut ? `<p class="shut soft">${esc(LE(shop().shut))} · ${L('Vẫn đặt phòng trước được, trả ở quầy')}</p>` : ''}<div class="svl mlist">${D.svc.length ? `<section>${D.svc.map(card).join('')}</section>` : `<p class="empty">${L('Quán này chưa có phòng nào')}</p>`}</div></main><div class="bar1" id="bar" hidden></div>`;
  $('#mnu').onclick = () => drawer(); wireHead();
  document.querySelectorAll('.svl [data-sv]').forEach((b) => (b.onclick = () => service(b.dataset.sv))); // quán chưa mở thì nút mờ, không bấm được
  bar(); pinMenu(); scrollTo(0, 0);
}
const ICON_PPL = '<svg viewBox="0 0 22 22" aria-hidden="true"><circle cx="8" cy="7" r="3"/><path d="M2 18c0-3.3 2.7-6 6-6s6 2.7 6 6M15 12.3a3 3 0 1 0 0-6M20 18c0-2.6-1.6-4.8-4-5.6"/></svg>';
const ICON_SVC = '<svg viewBox="0 0 22 22" aria-hidden="true"><path d="M4 6h14v10H4zM8 19h6M11 16v3"/></svg>';
// Đặt dịch vụ theo giờ: chọn ngày, giờ bắt đầu, số giờ. Giờ đã có người đặt hiện ngay bên dưới, trùng thì không cho thêm
// Đặt dịch vụ: chọn ngày, rồi bấm vào các ô giờ còn trống (mỗi ô một giờ, phải liền nhau). Giờ đã có người đặt hiện xám, không bấm được
// Dòng sức chứa (phòng) hay số lượng (thiết bị) dưới tên, dùng chung cho thẻ và popup
const cap = (i) => (i.area ? `<small class="cap">${L('{0} m²', String(i.area).replace('.', ','))}${i.people ? ` · ${L('Tối đa {0} người', i.people)}` : ''}</small>` : i.people ? `<small class="cap">${ICON_PPL} ${L('Tối đa {0} người', i.people)}</small>` : i.stock > 1 ? `<small class="cap">${L('Có {0} cái', i.stock)}</small>` : '');
function bookPop(i) {
  const today = new Date(Date.now() + 7 * 36e5).toISOString().slice(0, 10), max = new Date(Date.now() + 7 * 36e5 + 60 * 864e5).toISOString().slice(0, 10), hourly = i.unit === 'hour';
  const s = shop(), [o1, o2] = (s.hours || '06:30–21:00').split('–'), h1 = Math.floor(mins(o1) / 60), h2 = Math.ceil(mins(o2) / 60), hours = []; for (let h = h1; h < h2; h++) hours.push(h); // các ô giờ trong giờ mở cửa
  let busy = [], pick = [];
  const about = D.svc.find((x) => x.id === i.id)?.descr, hm = (h) => `${String(h).padStart(2, '0')}:00`;
  const pop = popup({ title: i.name, body: `${i.pic ? `<img class="svpic" alt="" src="${picUrl(i)}">` : ''}<p class="num"><b>${money(i.price)}</b> / ${hourly ? L('giờ') : L('lần')}</p>${cap(i)}${about ? `<p class="mut svtx">${esc(about)}</p>` : ''}${field(L('Ngày'), 'day', today, `type="date" min="${today}" max="${max}"`)}<p class="lab">${L('Chọn giờ')} <span class="mut">${L('(bấm các ô liền nhau)')}</span></p><div class="slots" id="sl"></div><p class="mut" id="bz"></p><p class="tot1"><span id="bw">${L('Chưa chọn giờ')}</span><b class="num" id="bt"></b></p>`,
    buttons: [{ label: L('Thêm vào giỏ'), cls: 'main', act: () => {
      const m = pop.main, day = val(m, 'day'); if (!day || day < today) throw new Error(L('Chọn ngày'));
      if (!pick.length) throw new Error(L('Bấm vào các ô giờ còn trống'));
      const a = Math.min(...pick), h = pick.length, t = hm(a), end = hm(a + h), note = `${day.slice(8)}/${day.slice(5, 7)} ${t}–${end}`;
      cart.push({ key: JSON.stringify([i.id, day, t, h]), id: i.id, name: i.name, size: null, tops: [], note, qty: hourly ? h : 1, unit: i.price, book: hourly ? { day, t } : { day, t, h } });
      saveCart(); bar(); pop.close(); toast(L('Đã thêm {0}. Mở Thực đơn để đặt', i.name));
    } }] });
  const m = pop.main;
  const taken = (h) => { const day = val(m, 'day'), nowM = day === today ? mins(new Date(Date.now() + 7 * 36e5).toISOString().slice(11, 16)) : -1; // đã qua, đã có người đặt, hoặc đang có trong giỏ
    return h * 60 + 60 <= nowM + 15 ? 'past' : busy.some(([x, y]) => mins(x) < h * 60 + 60 && mins(y) > h * 60) || cart.some((l) => l.id === i.id && l.book?.day === day && mins(l.book.t) < h * 60 + 60 && mins(l.book.t) + (l.book.h || l.qty) * 60 > h * 60) ? 'busy' : ''; };
  const draw = () => {
    $('#sl', m).innerHTML = hours.map((h) => { const k = taken(h); return `<button type="button" data-h="${h}" class="${k || (pick.includes(h) ? 'on' : '')}" ${k ? 'disabled' : ''}>${hm(h)}</button>`; }).join('');
    m.querySelectorAll('[data-h]').forEach((b) => (b.onclick = () => { const h = +b.dataset.h; // bấm ô: thêm nếu liền kề khoảng đang chọn, bỏ nếu ở đầu hoặc cuối, còn không thì chọn lại từ ô này
      if (pick.includes(h)) pick = h === Math.min(...pick) || h === Math.max(...pick) ? pick.filter((x) => x !== h) : [h];
      else if (pick.length && (h === Math.min(...pick) - 1 || h === Math.max(...pick) + 1) && pick.length < 12) pick.push(h); else pick = [h];
      draw(); }));
    const a = Math.min(...pick), n = pick.length; $('#bw', m).textContent = n ? `${hm(a)}–${hm(a + n)} · ${n} ${L('giờ')}` : L('Chưa chọn giờ'); $('#bt', m).textContent = n ? money(hourly ? i.price * n : i.price) : '';
  };
  const load = async () => { pick = []; $('#bz', m).textContent = ''; try { busy = (await api('GET', `/shop/busy?item=${encodeURIComponent(i.id)}&day=${val(m, 'day')}&store=${encodeURIComponent(D.store)}`)).busy; $('#bz', m).textContent = busy.length ? L('Đã có người đặt: {0}', busy.map(([a, b]) => `${a}–${b}`).join(', ')) : L('Ngày này còn trống cả ngày'); } catch {} draw(); };
  $('[name=day]', m).onchange = load; draw(); load();
}
const mins = (t) => { const [h, m] = String(t).split(':').map(Number); return h * 60 + m; };
// Dịch vụ: đặt online được thì chọn như món, chưa thì hiện giá và nút gọi quán
function service(id) {
  const s = D.svc.find((x) => x.id === id), i = D.items.find((x) => x.id === id), x = INFO[shop()?.name] || {};
  if (s?.ok && i) return bookPop({ ...i, people: s.people, stock: s.stock });
  const pop = popup({ title: s.name, body: `${s.price ? `<p class="num"><b>${money(s.price)}</b>${s.unit === 'hour' ? ' / ' + L('giờ') : s.unit === 'month' ? ' / ' + L('tháng') : ''}</p>` : ''}${cap(s)}${s.descr ? `<p class="svtx">${esc(s.descr)}</p>` : ''}<p class="mut">${s.unit === 'month' ? L('Cho thuê dài hạn theo tháng, có hoá đơn. Gọi quán để xem phòng và hỏi thuê.') : L('Gọi quán để đặt và hỏi giờ còn trống.')}</p>`, buttons: [{ label: L('Đóng'), act: () => pop.close() }, { label: L('Gọi quán'), cls: 'main', act: () => { location.href = 'tel:+84' + (x.p || 938384256); } }] });
}
// Hình ảnh của quán đang chọn, xem to từng tấm
// Trang con trong khung chính (Hình ảnh, Giới thiệu): cùng đầu trang với trang Dịch vụ
function subPage(k, title, body) {
  O = null; PAGE = k; awake(); clearInterval(timer); document.onvisibilitychange = null; document.body.classList.remove('hascart');
  app.innerHTML = `<main class="shp"><header class="sh"><button class="mnu" id="mnu" aria-label="${L('Menu')}">${MENU}</button><h1 class="sht">${title}</h1></header>${shutOf(shop())}${body}</main><div class="bar1" id="bar" hidden></div>`;
  $('#mnu').onclick = () => drawer(); wireHead(); bar(); pinMenu(); scrollTo(0, 0);
}
function gallery() { subPage('pics', L('Hình ảnh'), `<div class="gal1 pgal">${galOf(shop()).map((u) => `<img loading="lazy" alt="" src="${u}">`).join('')}</div>`); }
// Giới thiệu: các quán (chỉ đường, gọi), ảnh, câu lạc bộ, mạng xã hội
function about() {
  const s = shop(), x = INFO[s.name] || {};
  subPage('about', L('Giới thiệu'), `<div class="abt"><div class="shops">${D.stores.map((t) => { const y = INFO[t.name] || {}; return `<article class="${t.id === D.store ? 'on' : ''}"><button data-s="${esc(t.id)}"><b>${esc(fullName(t))}</b><span>${esc(y.a || t.address)}</span><small class="${t.shut ? 'no' : ''}">${t.shut ? esc(LE(t.shut)) : L('Đang nhận đơn')}${t.hours || y.h || y.c ? ' · ' + esc(t.hours || y.h || L('mở đến {0}', y.c)) : ''}</small></button><nav><a target="_blank" rel="noopener" href="https://www.google.com/maps/dir/?api=1&destination=${encodeURIComponent('GAM Coffee ' + fullName(t) + ' ' + (y.at || ''))}">${L('Chỉ đường')}</a><a href="tel:+84${y.p || 938384256}">${L('Gọi quán')}</a></nav></article>`; }).join('')}</div><div class="pics1">${galOf(s).map((u) => `<img loading="lazy" alt="" src="${u}">`).join('')}</div><p><b>AI Club, Business Idea Club</b><br><span class="mut">${L('Buổi gặp miễn phí ở quán, lịch đăng trên Instagram.')}</span></p><nav class="soc"><a target="_blank" rel="noopener" href="https://www.facebook.com/gam.coffeecafe">Facebook</a><a target="_blank" rel="noopener" href="https://www.instagram.com/gam.coffee/">Instagram</a><a target="_blank" rel="noopener" href="https://www.tiktok.com/@gamcoffee.arabica">TikTok</a></nav></div>`);
  document.querySelectorAll('.abt [data-s]').forEach((b) => (b.onclick = async () => { me.picked = true; store.set('shop_me', me); if (b.dataset.s !== D.store) await start(b.dataset.s); else menu(); }));
}
function info(then) {
  const pop = popup({ title: then ? L('Bạn đang ở quán nào?') : brand(), body: `<div class="shops">${D.stores.map((s) => { const x = INFO[s.name] || {}; return `<article class="${s.id === D.store && !then ? 'on' : ''}"><button data-s="${esc(s.id)}" ${then && s.shut ? 'disabled' : ''}><b>${esc(fullName(s))}</b><span>${esc(x.a || s.address)}</span><small class="${s.shut ? 'no' : ''}">${s.shut ? esc(LE(s.shut)) : L('Đang nhận đơn')}${s.hours || x.h || x.c ? ' · ' + esc(s.hours || x.h || L('mở đến {0}', x.c)) : ''}</small></button>${then ? '' : `<nav><a target="_blank" rel="noopener" href="https://www.google.com/maps/dir/?api=1&destination=${encodeURIComponent('GAM Coffee ' + fullName(s) + ' ' + (x.at || ''))}">${L('Chỉ đường')}</a><a href="tel:+84${x.p || 938384256}">${L('Gọi quán')}</a></nav>`}</article>`; }).join('')}</div>${then ? '' : `<div class="pics1">${galOf(shop()).map((u) => `<img loading="lazy" alt="" src="${u}">`).join('')}</div><p><b>AI Club, Business Idea Club</b><br><span class="mut">${L('Buổi gặp miễn phí ở quán, lịch đăng trên Instagram.')}</span></p><nav class="soc"><a target="_blank" rel="noopener" href="https://www.facebook.com/gam.coffeecafe">Facebook</a><a target="_blank" rel="noopener" href="https://www.instagram.com/gam.coffee/">Instagram</a><a target="_blank" rel="noopener" href="https://www.tiktok.com/@gamcoffee.arabica">TikTok</a><button data-lang>${LANG === 'vi' ? 'English' : 'Tiếng Việt'}</button></nav>`}` });
  pop.main.querySelectorAll('[data-s]').forEach((b) => (b.onclick = async () => { pop.close(); me.picked = true; store.set('shop_me', me); if (b.dataset.s !== D.store) await start(b.dataset.s); then?.(); }));
}
async function start(id) {
  const had = D?.store && D.store !== id ? cart : null; // đổi quán thì mang giỏ theo, món quán mới không bán sẽ tự bỏ ra
  try { D = await api('GET', '/shop/menu?store=' + encodeURIComponent(id)); } catch (e) { return failScreen(e); }
  if (D.shop) store.set('brand', { shop: D.shop });
  store.set('shop_at', D.store); const c = store.get('shop_cart'); cart = had || (c?.store === D.store ? c.cart : []);
  if (!D.ways.some((w) => w.id === way)) way = (me.way !== 'takeaway' ? D.ways : [...D.ways].reverse())[0].id;
  // Giá hay món đã đổi từ lần trước thì tính lại, món không còn thì bỏ ra
  const tops = D.tops.flatMap((g) => g.list), n = cart.length;
  cart = cart.filter((l) => { const i = D.items.find((x) => x.id === l.id), z = i?.sizes.find((x) => x.id === l.size?.id); if (!i || (i.sizes.length && !z) || l.tops.some((t) => !tops.some((x) => x.id === t.id))) return false; l.tops = l.tops.map((t) => tops.find((x) => x.id === t.id)); l.unit = (z || i).price + l.tops.reduce((n, t) => n + t.price, 0); return true; });
  if (had && cart.length < n) toast(L('Vài món không có ở quán này nên đã bỏ ra'));
  saveCart(); menu();
}

// ---- Menu ----
const PIC = [[/^ca ?(phe|fe) muoi/, 'muoi'], [/sua dua/, 'suadua'], [/sua lac/, 'sualac'], [/^ca phe sua$/, 'suada']]; // ảnh tạm cho vài món chưa tải ảnh lên, món khác dùng hình theo nhóm
const thumb = (i, c) => { if (i.pic) return `<img class="th" loading="lazy" alt="" src="${picUrl(i)}">`; const p = PIC.find(([k]) => k.test(plain(i.name))); return p ? `<img class="th" loading="lazy" alt="" src="img/${p[1]}.avif">` : `<i class="th" style="background:color-mix(in srgb,${catColor(c.name)} 12%,#fff)">${iconOf(c.name)}</i>`; };
// Ảnh quán, ô tên quán (bấm mở Giới thiệu) và dòng chưa mở cửa: mọi trang đều có, giống trang Thực đơn
const storeHead = (s) => `<img class="cov" alt="" src="${covOf(s)}"><button class="at2" id="at"><i>${esc(brand()[0].toUpperCase())}</i><span><b>${esc(fullName(s))}</b>${s.address ? `<small>${esc(s.address)}</small>` : ''}</span><svg class="chv" viewBox="0 0 8 14" aria-hidden="true"><path d="M1.500 1.500 6.500 7l-5 5.500"/></svg></button>${s.shut ? `<p class="shut">${esc(shutLine(s))}</p>` : ''}`;
const shutOf = (s) => (s.shut ? `<p class="shut">${esc(shutLine(s))}</p>` : '');
// Giỏ chỉ có đặt phòng thì đặt được cả khi quán đóng hay chưa nhận đơn online: đặt trước cho ngày khác, trả ở quầy
const bookOnly = () => cart.length > 0 && cart.every((l) => l.book);
const wireHead = () => { if ($('#at')) $('#at').onclick = () => about(); };
function menu() {
  O = null; PAGE = ''; VLIVE?.off(); awake(); clearInterval(timer); document.onvisibilitychange = null; const s = shop();
  app.innerHTML = `<main class="shp"><header class="sh"><button class="mnu" id="mnu" aria-label="${L('Menu')}">${MENU}</button><h1 class="sht">${MK === 'partner' ? L('Thời trang') : L('Thực đơn')}</h1><span class="sr ${find ? 'open' : ''}"><button type="button" class="srb" id="fs" aria-label="${L('Tìm món')}"><svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="11" cy="11" r="6.500"/><path d="M15.800 15.800L20 20"/></svg></button>${findBox('fq', L('Tìm món'), L('Tìm món'), find)}</span>${MK === 'partner' || s.shut ? '' : `<button type="button" class="srb" id="vmic" aria-label="${L('Đọc món')}">${WAVE}</button>`}</header>${MK === 'partner' ? '' : storeHead(s)}<div id="wait"></div><div class="mbody"><div class="mcol"><nav class="cs1" id="cats"></nav><div id="list"></div></div></div></main><div class="bar1" id="bar" hidden></div>`;
  wireHead(); pinMenu(); if (WIDE.matches && (!shop().shut || bookOnly())) { cartPanel(); document.body.classList.add('hascart'); bar(); } else document.body.classList.remove('hascart');
  $('#fq').oninput = (e) => { find = e.target.value; items(); };
  if ($('#vmic')) { $('#vmic').onclick = voiceOrder; if (!CloudEar.store) { CloudEar.store = () => D.store; voiceReady(); } }
  // Tìm món: chỉ có kính lúp, bấm thì ô tìm mở rộng hết hàng; bỏ trống và bấm ra ngoài thì thu lại
  $('#fs').onclick = () => { $('.sr').classList.add('open'); $('#fq').focus(); };
  $('#fq').onblur = () => setTimeout(() => { if (!$('#fq')?.value && document.activeElement !== $('#fq')) $('.sr')?.classList.remove('open'); }, 150);
  items(); bar();
  waiting();
  // Quán vừa mở hay vừa đóng nhận đơn thì trang tự đổi theo
  timer = setInterval(async () => { if (document.hidden || VLIVE || document.querySelector('dialog')) return; try { const n = await api('GET', '/shop/menu?store=' + D.store); if (!O && !document.querySelector('dialog') && n.store && JSON.stringify(n) !== JSON.stringify(D)) { const y = scrollY; D = n; menu(); scrollTo(0, y); } } catch {} }, 60000);
}
function items() {
  if (!$('#list')) return; // đang ở trang Dịch vụ
  const w = plain(find).split(/\s+/).filter(Boolean), open = !shop().shut, hit = (i, c) => w.every((x) => plain(i.name + ' ' + c.name).includes(x)), cs = D.cats.filter((c) => !c.service && (MK === 'partner' ? c.ptype === 'partner' : c.ptype !== 'partner')).map((c) => [c, D.items.filter((i) => i.cat === c.id && hit(i, c))]).filter(([, l]) => l.length);
  $('#cats').innerHTML = cs.map(([c]) => `<button data-c="${esc(c.id)}">${esc(c.name)}</button>`).join(''); $('#cats').hidden = !!w.length;
  $('#list').innerHTML = cs.map(([c, l]) => `<section data-sec="${esc(c.id)}"><h2>${esc(c.name)}</h2>${l.map((i) => { const n = cart.reduce((t, y) => t + (y.id === i.id ? y.qty : 0), 0), z = i.sizes; return `<button class="it" data-i="${esc(i.id)}" ${open ? '' : 'disabled'}>${thumb(i, c)}<span><b>${esc(i.name)}${z.length > 1 ? `<i class="sz">${esc(z.map((x) => x.name).join(', '))}</i>` : ''}</b><small>${soldTxt(i.n)}</small><strong class="num">${money(z[0]?.price ?? i.price)}</strong></span>${open ? `<em class="${n ? 'has' : ''}">${n || PLUS}</em>` : ''}</button>`; }).join('')}</section>`).join('') || `<p class="empty">${L('Không tìm thấy món')}</p>`;
  $('#cats').onwheel = (e) => { const t = e.currentTarget; if (e.deltaY && !e.deltaX && t.scrollWidth > t.clientWidth) { t.scrollLeft += e.deltaY; e.preventDefault(); } }; // chuột lăn trên hàng nhóm món thì chạy ngang
  document.querySelectorAll('[data-c]').forEach((b) => (b.onclick = () => { const e = $(`[data-sec="${b.dataset.c}"]`); scrollTo({ top: e.getBoundingClientRect().top + scrollY - $('.sh').offsetHeight - $('#cats').offsetHeight + 1, behavior: 'smooth' }); }));
  document.querySelectorAll('[data-i]').forEach((b) => (b.onclick = () => { const i = D.items.find((x) => x.id === b.dataset.i); i.sizes.length > 1 || topsOf(i, D.tops).length ? choose(i) : put(i, i.sizes[0], [], '', 1); }));
  spy();
}
// Cuộn tới nhóm nào thì nhóm đó sáng ở thanh trên
function spy() {
  const secs = [...document.querySelectorAll('[data-sec]')], tabs = $('#cats'); if (!secs.length || !tabs || tabs.hidden) return;
  const y = $('.sh').offsetHeight + tabs.offsetHeight + 24, end = scrollY + innerHeight >= document.documentElement.scrollHeight - 4, now = end && scrollY > 0 ? secs.at(-1) : secs.findLast((e) => e.getBoundingClientRect().top <= y) || secs[0], b = $(`[data-c="${now.dataset.sec}"]`, tabs);
  if (b.classList.contains('on')) return; $('.on', tabs)?.classList.remove('on'); b.classList.add('on'); tabs.scrollTo({ left: b.offsetLeft - tabs.clientWidth / 2 + b.offsetWidth / 2, behavior: 'smooth' });
}
addEventListener('scroll', () => requestAnimationFrame(spy), { passive: true });
const BAG = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5 8h14l-1 12.500H6zM8.500 10.500V7a3.500 3.500 0 0 1 7 0v3.500"/></svg>';
// Tăng giảm một dòng trong giỏ, dùng chung cho giỏ nhỏ ở đáy màn hình và giỏ đầy đủ
function step(k, d) { const l = cart[k]; if (!l) return; if (l.book && d > 0) return toast(L('Muốn đổi giờ thì bỏ ra rồi đặt lại')); if (l.book) cart.splice(k, 1); else { l.qty = Math.min(30, l.qty + d); if (l.qty < 1) cart.splice(k, 1); } saveCart(); items(); bar(); CART?.lines(); }
const clearCart = async (at) => { if (!(await pickAt(at, [{ v: 1, label: L('Bỏ hết món trong giỏ') }]))) return false; $('.frm')?.off(); cart = []; SAID = false; saveCart(); VLAST = null; VLIVE?.clear(); items(); bar(); return true; };
// Giỏ ở đáy màn hình (điện thoại): thêm món thì giỏ cao lên, thấy các món vừa chọn mà thực đơn phía trên vẫn lướt được. Bấm hình giỏ để thu lại hay mở ra
let MINI = true;
function bar(fresh) {
  const b = $('#bar'); if (!b) return; if (CP && !document.body.contains(CP.el)) CP = null; CP?.refresh?.(); const was = $('.mini', b)?.offsetHeight || 0, top = $('.mini .ml', b)?.scrollTop || 0;
  b.hidden = !cart.length || (!!shop().shut && !bookOnly()) || !!PAGE || !!CP; /* thanh giỏ hàng chỉ hiện ở trang Thực đơn; máy tính có cột giỏ thì thôi */
  b.innerHTML = `${MINI ? `<section class="mini"><header><b>${L('Giỏ của bạn')}</b><button type="button" class="rst">${L('Làm lại')}</button></header><div class="ml">${cart.map((l, k) => `<div class="row" data-k="${esc(l.key || k)}"><span class="g">${esc(itemName({ name: l.name, size: l.size && D.items.find((i) => i.id === l.id)?.sizes.length > 1 ? l.size.name : '' }))}${more(l) ? ` <small>${esc(more(l))}</small>` : ''}</span><span class="num">${money(l.unit * l.qty)}</span><span class="qn s"><button data-md="${k}" aria-label="${L('Bớt')}">−</button><b class="num">${l.qty}</b><button data-mu="${k}" aria-label="${L('Thêm')}">+</button></span></div>`).join('')}</div></section>` : ''}<div class="b1"><button class="bag" aria-expanded="${MINI}" aria-label="${L('Xem giỏ')}">${BAG}<em>${count()}</em></button><b class="num">${money(total())}</b><button class="buy">${L('Đặt món')}</button></div>`;
  $('.bag', b).onclick = () => { MINI = !MINI; bar(); };
  b.querySelectorAll('[data-md]').forEach((x) => (x.onclick = () => step(+x.dataset.md, -1))); b.querySelectorAll('[data-mu]').forEach((x) => (x.onclick = () => step(+x.dataset.mu, 1))); if ($('.rst', b)) $('.rst', b).onclick = (e) => clearCart(e.currentTarget);
  const m = $('.mini', b), ml = $('.ml', b); if (m && !b.hidden) { ml.scrollTop = top; const h = m.offsetHeight, row = fresh && [...ml.children].find((x) => x.dataset.k === fresh); if (row) { ml.scrollTop = row.offsetTop - ml.clientHeight + row.offsetHeight; row.classList.add('new'); } if (h !== was && !matchMedia('(prefers-reduced-motion:reduce)').matches) m.animate([{ height: was + 'px' }, { height: h + 'px' }], { duration: 260, easing: 'ease-out' }); }
  document.documentElement.style.setProperty('--barh', (b.hidden ? 0 : b.offsetHeight) + 'px'); // chừa chỗ dưới thực đơn bằng đúng chiều cao giỏ
  // Bấm Đặt món: hỏi tại quán hay mang đi ngay trên nút, rồi mới mở giỏ (trong giỏ vẫn đổi lại được)
  $('.buy', b).onclick = async (e) => { if (D.ways.length > 1) { const w = await pickAt(e.currentTarget, D.ways.map((x) => ({ v: x.id, label: L(x.name) }))); if (!w) return; way = me.way = w; store.set('shop_me', me); } openCart(); };
}
// Món bay vào giỏ: từ nút + của món nếu đang thấy trên màn hình, không thì từ khung giọng nói
function fly(id) {
  const to = CP ? $('header h2', CP.el) : $('#bar .bag'); if (!to || matchMedia('(prefers-reduced-motion:reduce)').matches) return; const seen = (e) => { const q = e?.getBoundingClientRect(); return q && q.width && q.top > 50 && q.bottom < innerHeight - ($('#bar')?.offsetHeight || 0) ? q : null; };
  const a = seen($(`[data-i="${CSS.escape(id)}"] em`)) || $('#vmic')?.getBoundingClientRect() || null, z = to.getBoundingClientRect(); if (!a) return; const g = document.createElement('i'); g.className = 'flyp'; g.innerHTML = PLUS; document.body.append(g);
  const x0 = a.left + a.width / 2 - 17, y0 = a.top + a.height / 2 - 17, dx = z.left + z.width / 2 - 17 - x0, dy = z.top + z.height / 2 - 17 - y0; g.style.cssText = `left:${x0}px;top:${y0}px`;
  g.animate([{ transform: 'none' }, { transform: `translate(${dx * 0.45}px,${Math.min(dy * 0.3, dy) - 70}px) scale(1.25)`, offset: 0.4 }, { transform: `translate(${dx}px,${dy}px) scale(.35)`, opacity: 0.6 }], { duration: 620, easing: 'cubic-bezier(.4,.1,.5,1)' }).onfinish = () => { g.remove(); (CP ? to : $('#bar .bag'))?.animate([{ transform: 'none' }, { transform: 'scale(1.28)' }, { transform: 'none' }], { duration: 260 }); };
}
function put(i, z, tops, note, n) {
  const key = JSON.stringify([i.id, z?.id, tops.map((t) => t.id).sort(), note]), old = cart.find((l) => l.key === key), unit = (z || i).price + tops.reduce((s, t) => s + t.price, 0);
  if (old) old.qty = Math.min(30, old.qty + n); else cart.push({ key, id: i.id, name: i.name, size: z && { id: z.id, name: z.name }, tops, note, qty: n, unit });
  saveCart(); items(); bar(key); if (CART && !CP) CART.lines(); else fly(i.id);
}
// Khách đặt bằng giọng nói từ đầu tới lúc gửi đơn: món, số lượng, tại quán hay mang đi, cách trả tiền, tên, số điện thoại, "order đi". Quét mã trả tiền thì khách tự làm.
// Mọi thứ diễn ra ngay trong giỏ: món hiện ra tới đâu thấy tới đó, lệnh nói chỉ bấm giùm đúng các nút có sẵn
/* say-parse */
const SAY_NUM = { 'không': 0, khong: 0, 'hông': 0, zero: 0, oh: 0, 'một': 1, mot: 1, 'mốt': 1, one: 1, hai: 2, two: 2, ba: 3, three: 3, 'bốn': 4, bon: 4, 'tư': 4, four: 4, 'năm': 5, 'lăm': 5, nam: 5, five: 5, 'sáu': 6, sau: 6, six: 6, 'bảy': 7, 'bẩy': 7, bay: 7, seven: 7, 'tám': 8, tam: 8, eight: 8, 'chín': 9, chin: 9, nine: 9 };
const SAY_TAIL = '(?:\\s+(?:đi|luôn|nha|nhé|nhe|nhá|liền|ngay|giúp|dùm|giùm|em|anh|chị|bạn|ạ|thôi|rồi|cho|tôi|mình|món|hàng|đơn|please|now))*\\s*$';
const SAY_GO = new RegExp('(?:^|\\s)(?:đặt món|đặt hàng|đặt đơn|đặt đi|đặt luôn|lên đơn|gửi đơn|chốt đơn|chốt|order|ọt đơ|oder|place (?:the |my )?order|check ?out)' + SAY_TAIL, 'i'), SAY_OK = new RegExp('^(?:dạ |ừ )?(?:đúng|đúng rồi|chính xác|xác nhận|ok|oke|okay|ô kê|yes|correct|confirm)' + SAY_TAIL, 'i'), SAY_STOP = /(?:^|\s)(tắt mic|dừng nghe|stop listening)\s*$/i;
// Câu nói → { way, pay, name, digits, go, ok, stop, rest }. ask: đang hỏi tên và số thì câu trống lệnh được hiểu là tên
function sayParse(text, ask) {
  let t = ' ' + String(text).normalize('NFC').replace(/[.,!?;:]+(?=\s|$)/g, ' ').replace(/\s+/g, ' ').trim() + ' '; const o = { way: '', pay: '', name: '', digits: '', go: false, ok: false, stop: false };
  const cut = (re) => { const m = t.match(re); if (m) t = t.replace(re, ' '); return m; };
  if (cut(SAY_STOP)) o.stop = true;
  if (cut(/\s(?:mang|đem) (?:đi|về)(?=\s)|\stake ?away(?=\s)|\sto go(?=\s)/i)) o.way = 'takeaway'; else if (cut(/\s(?:uống |ăn |dùng |ngồi )?(?:tại|ở) (?:quán|chỗ|đây)(?=\s)|\sngồi lại(?=\s)|\sfor here(?=\s)|\sdine in(?=\s)/i)) o.way = 'dine_in';
  if (cut(/\s(?:trả |thanh toán |bằng |qua |chuyển |pay )*(?:chuyển khoản|quét mã|quét qr|mã qr|qr|ngân hàng|banking|bank transfer|transfer)(?=\s)/i)) o.pay = 'transfer'; else if (cut(/\s(?:trả |thanh toán |bằng |pay )*(?:tiền mặt|cash)(?=\s)/i)) o.pay = 'cash';
  if (SAY_OK.test(t.trim())) { o.ok = true; t = ' '; } else if (cut(SAY_GO)) o.go = true;
  // Số điện thoại: chuỗi số đọc liền nhau, dạng chữ số hay chữ ("không chín không một…")
  const ws = t.trim().split(' ').filter(Boolean), runs = []; let run = null;
  ws.forEach((w, i) => { const l = w.toLowerCase(), d = /^\+?[\d.\-]+$/.test(w) ? w.replace(/\D/g, '') : SAY_NUM[l] != null ? String(SAY_NUM[l]) : null; if (d != null) { if (!run) runs.push((run = { i, n: 0, d: '' })); run.d += d; run.n++; } else run = null; });
  const best = runs.sort((a, b) => b.d.length - a.d.length)[0];
  if (best && (best.d.length >= 9 || (ask && best.d.length >= 2))) { o.digits = best.d.replace(/^84(?=\d{9}$)/, '0'); ws.splice(best.i, best.n); }
  t = ' ' + ws.join(' ').replace(/(?:^|\s)(?:(?:và |với )?(?:số điện thoại|số đt|điện thoại|sđt|phone number|phone|số)(?: (?:của )?(?:tôi|mình|em|anh|chị))?(?: là| is)?)(?=\s|$)/gi, ' ').trim() + ' ';
  const STOPW = '(?:và|với|số|điện|trả|thanh|lấy|uống|đặt|order|cho|nha|nhé|ạ|nghe|nhận|and|my|muốn|gọi)';
  const nm = t.match(new RegExp('\\s(?:(?:(?:tôi|mình|em|anh|chị|bạn) )?tên(?: (?:của )?(?:tôi|mình|em|anh|chị))?(?: là)?|(?:tôi|mình|em|anh|chị) là|my name is|name is|i am|i\'m) ((?:(?!' + STOPW + '\\s)\\S+\\s){1,4})', 'i'));
  let name = nm ? nm[1] : ''; if (nm) t = t.replace(nm[0], ' ');
  if (!name && ask && !o.ok) { const l = t.trim().replace(new RegExp('\\s(?:nha|nhé|ạ|em|nhe)$', 'i'), ''); if (l && l.split(' ').length <= 4 && /^[\p{L}\s]+$/u.test(l) && !/(^|\s)(thêm|bỏ|đổi|ly|gì|sao|chưa|rồi|được|không|hả|vâng|dạ|ừ)(\s|$)/i.test(l)) { name = l; t = ' '; } }
  o.name = name.trim().replace(/^(?:anh|chị|em|cô|chú|bạn|mình|là)\s+(?=\S)/i, '').replace(/(^|\s)\p{L}/gu, (c) => c.toUpperCase()).slice(0, 40); o.rest = t.trim(); return o;
}
// Nối các đoạn số khách đọc ngắt quãng. Đọc lại từ đầu (bắt đầu bằng 0) thì lấy số mới
const sayPhone = (had, d) => { const full = (x) => /^0\d{8,10}$/.test(x); if (/^[35789]\d{8}$/.test(d)) d = '0' + d; return full(d) || !had || full(had) || (had + d).length > 11 ? d : had + d; };
/* say-end */
const drawItems = () => items();
let PAY = '', CART = null, SAID = false; // CART: giỏ đang mở; SAID: khách đã nói "order đi", đang chờ đủ tên và số
function voiceOrder() {
  if (VLIVE) return VLIVE.stop(); SAID = false;
  voiceTrain(D.voice); const ok = new Set(D.cats.filter((c) => !c.service && c.ptype !== 'partner').map((c) => c.id)), items = [...D.items].sort((a, b) => (b.n || 0) - (a.n || 0)).filter((i) => ok.has(i.cat)).map((i, rank) => ({ id: i.id, name: i.name, price: i.price, sizes: i.sizes, says: i.says, rank, tops: topsOf(i, D.tops).flatMap((g) => g.list.map((t) => (g.one ? { ...t, g: g.id } : t))) }));
  const keyOf = (r) => JSON.stringify([r.item.id, r.size?.id, r.tops.map((t) => t.id).sort(), r.note]), lang = LANG === 'en' ? 'en-US' : 'vi-VN';
  // Gọi thêm món lúc khung tên và số đang mở: vẽ lại giỏ rồi mở lại khung, giữ tên và số đã đọc
  let re; const redraw = () => { const f = frm(); if (f) { me = { ...me, name: val(f, 'wn'), phone: val(f, 'wp') }; f.off(); } CART?.lines(); if (f && cart.length) { clearTimeout(re); re = setTimeout(() => { if (!frm()) go()?.click(); setTimeout(() => { document.activeElement?.blur?.(); VLIVE?.draw(); }, 60); }, 120); } };
  const add = (r) => { put(D.items.find((i) => i.id === r.item.id), r.size || undefined, r.tops, r.note, r.qty); redraw(); return keyOf(r); };
  const drop = (key, n) => { const i = cart.findIndex((l) => l.key === key); if (i < 0) return; if (cart[i].qty > n) cart[i].qty -= n; else cart.splice(i, 1); saveCart(); items_(); };
  const items_ = () => { drawItems(); bar(); redraw(); };
  const go = () => CART && $('footer .main', CART.pop.el), frm = () => $('.frm'), ready = () => !!acct || (frm() ? okWho(frm()) : false);
  const fill = (name, v) => { const e = $(`.frm [name=${name}]`); if (e) { e.value = v; e.dispatchEvent(new Event('input', { bubbles: true })); } };
  const hint = () => (!cart.length ? L('Nói để order. Ví dụ: “2 cà phê sữa, 1 bạc xỉu”') : !SAID ? L('Chọn xong thì nói “order đi”') : frm() && !val(frm(), 'wn') ? L('Đọc tên của bạn') : frm() && !okWho(frm()) ? L('Đọc số điện thoại') : frm() ? L('Đúng tên và số chưa? Nói “đặt món” để gửi đơn') : L('Nói “order đi” để đặt'));
  const hear = (t) => {
    const o = sayParse(t, !!frm()); if (o.stop) { setTimeout(() => VLIVE?.stop()); return ''; }
    if (o.way && D.ways.some((w) => w.id === o.way)) { way = me.way = o.way; store.set('shop_me', me); if (frm()) CART?.pop.main.querySelectorAll('[data-way]').forEach((b) => b.classList.toggle('on', b.dataset.way === way)); else { CART?.lines(); bar(); } }
    if (o.pay && !CART) { if (o.pay === 'transfer' && !(shop()?.pays || []).includes('transfer')) toast(L('Quán chưa nhận chuyển khoản'), true); else PAY = o.pay; } else if (o.pay && !CART.pay(o.pay)) toast(L('Quán chưa nhận chuyển khoản'), true);
    if (o.name) { me = { ...me, name: o.name }; fill('wn', o.name); } if (o.digits) { const p = sayPhone(frm() ? val(frm(), 'wp') : '', o.digits); me = { ...me, phone: p }; fill('wp', p); }
    const had = !!frm() || !!acct;
    // Nói "order đi" trên điện thoại: lúc này mới mở giỏ đầy đủ để hỏi tên, số và cách trả tiền, khung nghe chuyển vào trong giỏ
    if (o.go && cart.length && !CART) { openCart(null, true); VLIVE?.move((b) => $('.pop', CART.pop.el).insertBefore(b, CART.pop.main)); }
    if ((o.go || o.ok) && cart.length && CART) { if (o.go && !had) { const left = o.rest; setTimeout(() => { SAID = true; if (CP) go()?.scrollIntoView({ block: 'end' }); go()?.click(); setTimeout(() => { document.activeElement?.blur?.(); VLIVE?.draw(); }, 60); }, 250); return left; } // lần đầu: mở khung tên và số
      if (ready() && (o.go || frm())) { VLIVE?.draw(); setTimeout(() => go()?.click(), 250); return ''; } if (frm()) { toast(val(frm(), 'wn') ? L('Còn thiếu số điện thoại') : L('Còn thiếu tên của bạn'), true); return ''; } }
    return frm() && !/(^|\s)(thêm|bỏ|đổi)\s/i.test(o.rest) ? '' : o.rest;
  };
  voiceLive({ items, add, drop, lines: () => cart.map((l) => ({ key: l.key, item: l.id, size: l.size?.id, tops: l.tops, note: l.note, qty: l.qty })), place: tip, hear, hint, brief: true, lang, btn: $('#vmic'), pop: (note) => voicePop({ items, qcls: 'qn s', label: L('Thêm'), lang, note, put: add }) });
}
// Khung "Nói để order" thả xuống ngay dưới nút giọng nói, không che và không khoá thực đơn
function tip(b) { document.querySelectorAll('.vlive').forEach((x) => x !== b && x.remove()); if (CP) return CP.el.insertBefore(b, CP.main); /* máy tính: cột giỏ luôn mở cạnh thực đơn nên khung nằm trong giỏ */ const q = $('#vmic')?.getBoundingClientRect(); b.classList.add('vtip'); b.style.cssText = q ? `top:${q.bottom + 10}px;right:${Math.max(10, document.documentElement.clientWidth - q.right - 4)}px` : ''; document.body.append(b); }
// Chi tiết món kiểu Shopee: ảnh nhỏ + tên, số đã bán, giá, số lượng ở trên; mỗi nhóm tuỳ chọn có dải tiêu đề xám và từng dòng có ô chọn bên phải; ghi chú; nút Thêm vào giỏ ở dưới
function choose(i) {
  const gs = topsOf(i, D.tops), c = D.cats.find((x) => x.id === i.cat); let z = i.sizes[0], n = 1; const on = new Set();
  const row = (attr, name, sub, one) => `<button class="op" ${attr}><span>${picOf(name)}<b>${esc(name)}</b>${sub ? `<small class="num">${sub}</small>` : ''}</span><i class="ck${one ? ' one' : ''}"></i></button>`;
  const head = (name, note) => `<p class="gh">${esc(name)} <span>(${note})</span></p>`;
  const pop = popup({ title: L('Thêm món'), cls: 'pd', body: `<div class="pd1">${thumb(i, c)}<div><b>${esc(i.name)}</b>${soldTxt(i.n) ? `<small>${soldTxt(i.n)}</small>` : ''}<div class="pr"><strong class="num" id="pp"></strong><div class="qn s"><button data-n="-1" aria-label="${L('Bớt')}"><svg viewBox="0 0 16 16"><path d="M3 8h10"/></svg></button><b class="num"></b><button data-n="1" aria-label="${L('Thêm')}"><svg viewBox="0 0 16 16"><path d="M8 3v10M3 8h10"/></svg></button></div></div></div></div>${
    i.sizes.length > 1 ? head('Size', L('Chọn 1')) + i.sizes.map((s, k) => row(`data-z="${k}"`, s.name, money(s.price), true)).join('') : ''}${
    gs.map((g) => head(g.name, g.one ? L('Chọn 1') : L('Tuỳ chọn')) + g.list.map((t) => row(`data-a="${esc(t.id)}"`, t.name, t.price ? '+' + money(t.price) : '', g.one)).join('')).join('')
  }<label class="nt"><svg viewBox="0 0 20 20" aria-hidden="true"><rect x="4" y="3" width="12" height="15" rx="2"/><path d="M7 2v3M13 2v3M7 9h6M7 12.500h4"/></svg><input name="note" maxlength="80" placeholder="${L('Ghi chú cho quán (ít đá, ít ngọt…)')}"></label>` });
  const qn = $('.qn', pop.main);
  const paint = () => {
    pop.main.querySelectorAll('[data-z]').forEach((b) => b.classList.toggle('on', i.sizes[b.dataset.z] === z)); pop.main.querySelectorAll('[data-a]').forEach((b) => b.classList.toggle('on', on.has(b.dataset.a)));
    qn.querySelector('b').textContent = n; $('#pp', pop.main).textContent = money((z || i).price);
    const tops = gs.flatMap((g) => g.list).filter((t) => on.has(t.id)), unit = (z || i).price + tops.reduce((s, t) => s + t.price, 0);
    pop.buttons([{ label: `${L('Thêm vào giỏ')} · ${money(unit * n)}`, cls: 'main', act: () => { put(i, z, tops, val(pop.main, 'note'), n); pop.close(); } }]);
  };
  pop.main.querySelectorAll('[data-z]').forEach((b) => (b.onclick = () => { z = i.sizes[b.dataset.z]; paint(); }));
  qn.querySelectorAll('[data-n]').forEach((b) => (b.onclick = () => { n = Math.min(30, Math.max(1, n + +b.dataset.n)); paint(); }));
  pop.main.querySelectorAll('[data-a]').forEach((b) => (b.onclick = () => { const a = b.dataset.a, g = gs.find((x) => x.list.some((t) => t.id === a)); if (on.has(a)) on.delete(a); else { if (g.one) g.list.forEach((t) => on.delete(t.id)); on.add(a); } paint(); }));
  paint();
}

// ---- Giỏ và đặt món ----
// Máy tính: giỏ là cột bên phải trang Thực đơn, luôn mở. Điện thoại: giỏ là popup. Cùng một hàm vẽ nội dung
let CP = null; // cột giỏ đang hiện (máy tính)
function cartPanel() {
  const a = document.createElement('aside'); a.className = 'cartp'; a.id = 'cartp'; a.innerHTML = `<header><h2>${L('Giỏ của bạn')}</h2></header><main></main><footer hidden></footer>`;
  const main = $('main', a), foot = $('footer', a);
  const pn = { el: a, main, set(h) { main.innerHTML = h; }, close() { main.innerHTML = `<p class="cempty">${L('Chưa có món nào. Bấm + để thêm vào giỏ.')}</p>`; foot.hidden = true; foot.innerHTML = ''; },
    buttons(list) { foot.innerHTML = ''; foot.hidden = !list.length; for (const b of list) { const e = document.createElement('button'); e.className = 'btn ' + (b.cls || ''); e.textContent = b.label; e.onclick = async () => { e.disabled = true; try { await b.act(pn); } catch (x) { toast(x.message, true); } e.disabled = false; }; foot.append(e); } } };
  $('.mbody').append(a); CP = pn; openCart(pn); // cột giỏ nằm cạnh danh sách món, ngang hàng với thanh nhóm món
}
function openCart(host, say) {
  // Không hỏi lại quán: quán đang chọn đã ghi rõ ở dòng tên quán dưới ảnh, muốn đổi thì bấm vào đó
  const oid = uid(), body = `<div id="cl"></div>${D.ways.length > 1 ? `<nav class="ways">${D.ways.map((w) => `<button data-way="${esc(w.id)}">${esc(L(w.name))}</button>`).join('')}</nav>` : ''}`;
  const pop = host || popup({ title: L('Giỏ của bạn'), body, cls: say ? 'say' : '', onClose: () => { if (CART?.pop === pop) { CART = null; if ($('.vlive', pop.el)) cart.length ? VLIVE?.move(tip) : VLIVE?.off(); } } }); if (host) { host.set(body); host.refresh = () => lines(); }
  // Cách trả tiền: tiền mặt ở quầy, hoặc chuyển khoản nếu quán có tài khoản ngân hàng
  const pays = shop()?.pays || ['cash']; let pay = PAY && pays.includes(PAY) ? PAY : 'cash'; PAY = ''; // mặc định tiền mặt, đổi ở nút bên trái Đặt món
  // Nút Làm lại trên đầu giỏ: hỏi lại một lần rồi bỏ hết món
  const hd = $('header', pop.el); $('.rst', hd)?.remove(); const rst = document.createElement('button'); rst.type = 'button'; rst.className = 'rst'; rst.textContent = L('Làm lại'); hd.insertBefore(rst, $('.x', hd));
  rst.onclick = async () => { if (await clearCart(rst) && !host) lines(); };
  const lines = () => {
    if (rst) rst.hidden = !cart.length; if (!cart.length) return pop.close(); if (host) host.set(body);
    const d = deal(), onlyBk = cart.every((l) => l.book); // giỏ chỉ có đặt chỗ: không hỏi tại quán hay mang đi, nút là Đặt chỗ
    if ($('.ways', pop.main)) $('.ways', pop.main).hidden = onlyBk;
    $('#cl', pop.main).innerHTML = `<div class="list cl1">${cart.map((l, k) => `<div class="row"><span class="g"><b>${esc(itemName({ name: l.name, size: l.size && D.items.find((i) => i.id === l.id)?.sizes.length > 1 ? l.size.name : '' }))}</b>${more(l) ? `<br><span class="mut">${esc(more(l))}</span>` : ''}${okHere(l) ? '' : `<br><span class="err">${L('Món này không bán {0}', esc(wayName().toLowerCase()))}</span>`}<br><span class="num">${money(l.unit * l.qty)}</span></span><span class="qn s"><button data-d="${k}" aria-label="${L('Bớt')}">−</button><b class="num">${l.qty}</b><button data-u="${k}" aria-label="${L('Thêm')}">+</button></span></div>`).join('')}${sumRows({ total: total(), off: d?.off || 0, cuts: d?.cuts || [] })}</div>`;
    pop.main.querySelectorAll('[data-d]').forEach((b) => (b.onclick = () => step(+b.dataset.d, -1))); pop.main.querySelectorAll('[data-u]').forEach((b) => (b.onclick = () => step(+b.dataset.u, 1)));
    pop.main.querySelectorAll('[data-way]').forEach((b) => { b.classList.toggle('on', b.dataset.way === way); b.onclick = () => { way = me.way = b.dataset.way; store.set('shop_me', me); lines(); bar(); }; });
    pop.buttons([{ label: `${onlyBk ? L('Đặt chỗ') : L('Đặt món')} · ${money(total())}`, cls: 'main', act: async () => {
      if (!cart.every(okHere)) throw new Error(L('Có món không bán {0}, bỏ ra khỏi giỏ giúp quán nhé', wayName().toLowerCase()));
      // Đã đăng nhập thì lấy tên, số của tài khoản. Chưa thì bấm Đặt món lần đầu hiện khung nhỏ hỏi tên và số; gõ đủ mới bấm Đặt món được (lần bấm sau mới gửi)
      let who = acct ? { name: acct.name, phone: acct.phone } : null;
      if (!who) {
        const f = $('.frm'), go = $('footer .main', pop.el);
        if (!f) {
          formAt(go, { title: L('Quán gọi bạn bằng tên gì?'),
            body: `${field(L('Tên của bạn'), 'wn', me.name || '', 'maxlength="40" autocomplete="off" autocorrect="off" spellcheck="false" autocapitalize="words"')}${field(L('Số điện thoại'), 'wp', me.phone || '', 'inputmode="tel" maxlength="16" autocomplete="off" autocorrect="off"')}<p class="swap">${L('Có tài khoản?')} <button type="button" class="lnk" data-in>${L('Đăng nhập')}</button></p>`,
            onInput: (d) => { go.dataset.wait = okWho(d) ? '' : '1'; go.disabled = !okWho(d); } });
          $('.frm [data-in]').onclick = () => { $('.frm').off(); pop.close(); acctLogin(openCart); };
          setTimeout(() => (go.disabled = !okWho($('.frm')))); return; // nút popup tự bật lại sau khi act xong, nên đặt lại trạng thái sau đó
        }
        who = { name: val(f, 'wn'), phone: val(f, 'wp') }; f.off();
      }
      const { name, phone } = who;
      me = { ...me, name, phone }; store.set('shop_me', me);
      try {
        const o = await sapi('POST', '/shop/orders', { id: oid, store: D.store, ch: way, pay, name, phone, total: total(), lines: cart.map((l) => ({ item: l.id, size: l.size?.id, tops: l.tops.map((t) => t.id), note: l.note, qty: l.qty, ...(l.book ? { book: l.book } : {}) })) });
        if (o.auth) useAcct(o.auth); const food = cart.some((l) => !l.book); keepOrder(o.id); cart = []; saveCart(); pop.close(); track(o); if (food) keepPop(o); // chỉ đặt phòng cho hôm khác thì không cần chờ trang
      } catch (e) { if (e.status === 409) { const n = await api('GET', '/shop/menu?store=' + D.store).catch(() => null); if (n?.store) { D = n; const t = D.tops.flatMap((g) => g.list); for (const l of cart) { const i = D.items.find((x) => x.id === l.id), z = i?.sizes.find((x) => x.id === l.size?.id); if (i) l.unit = (z || i).price + l.tops.reduce((s, a) => s + (t.find((x) => x.id === a.id)?.price ?? a.price), 0); } saveCart(); items(); bar(); lines(); } } throw e; }
    } }]);
    // Cách trả tiền nằm bên trái nút Đặt món: mặc định Tiền mặt, bấm thì chọn lại
    const pb = document.createElement('button'); pb.className = 'btn pay1'; pb.innerHTML = `<small>${L('Thanh toán')}</small><b>${pay === 'cash' ? L('Tiền mặt') : L('Chuyển khoản')}</b><svg viewBox="0 0 12 12" aria-hidden="true"><path d="M3 4.500l3 3 3-3"/></svg>`;
    pb.onclick = async () => { const v = await pickAt(pb, [{ v: 'cash', label: L('Tiền mặt') }, { v: 'transfer', label: L('Chuyển khoản'), sub: pays.includes('transfer') ? '' : L('Quán chưa nhận'), off: !pays.includes('transfer') }], pay); if (v) { pay = v; lines(); } };
    $('footer', pop.el).prepend(pb);
  };
  CART = { pop, lines, pay: (v) => { if (v === 'transfer' && !pays.includes(v)) return false; if (v !== pay) { pay = v; const f = $('.frm'); f ? ($('.pay1 b', pop.el).textContent = v === 'cash' ? L('Tiền mặt') : L('Chuyển khoản')) : lines(); } return true; } };
  lines();
}

// ---- Theo dõi đơn ----
const codeOf = (o) => (o.ono ? '#' + String(o.ono).padStart(3, '0') : '#W' + String(o.no).padStart(2, '0'));
// Khách có thể đặt nhiều đơn một lúc: nhớ mọi đơn trên máy này, đơn mới nhất ở shop_order. Trang Thực đơn hiện một nút cho mỗi đơn còn đang chờ
const myOrders = () => [...new Set([...(store.get('shop_orders') || []), store.get('shop_order')].filter(Boolean))];
function keepOrder(id) { store.set('shop_orders', [...myOrders().filter((x) => x !== id), id].slice(-8)); store.set('shop_order', id); }
async function waiting() {
  const l = await Promise.all(myOrders().map((id) => api('GET', '/shop/orders/' + id).catch((e) => (e.status === 404 ? { id, st: 'gone' } : { id }))));
  store.set('shop_orders', l.filter((o) => !o.st || ['wait', 'ok'].includes(o.st)).map((o) => o.id)); // đơn đã xong, đã huỷ thì thôi nhớ; mất mạng thì giữ lại hỏi sau
  const box = $('#wait'), on = l.filter((o) => ['wait', 'ok'].includes(o.st)).sort((a, b) => a.at - b.at); if (!box) return;
  box.innerHTML = on.map((o, i) => `<button class="open1" data-w="${i}">${L('Xem đơn đang chờ {0}', codeOf(o))} →</button>`).join('');
  box.querySelectorAll('[data-w]').forEach((b) => (b.onclick = () => { const o = on[+b.dataset.w]; store.set('shop_order', o.id); track(o); }));
}
function track(o) { VLIVE?.off(); VLAST = null; setTimeout(pinMenu); document.body.classList.remove('hascart');
  clearInterval(timer); O = o; drawOrder(); scrollTo(0, 0);
  const again = async () => { if (document.hidden || !O) return; try { const n = await api('GET', '/shop/orders/' + o.id); if (!O) return; if (JSON.stringify(n) !== JSON.stringify(O)) { const was = O.st, wr = O.ready?.length || 0; O = n; drawOrder(); if (n.st === 'ok' && (n.ready?.length || 0) > wr) { ding(); navigator.vibrate?.(200); } if (n.st !== was && n.st === 'done') ready(); } } catch {} };
  timer = setInterval(again, 4000); document.onvisibilitychange = () => { again(); awake(); }; audio(); awake();
}
// ---- Báo khách khi món xong ----
// Có thông báo đẩy thì tắt màn hình vẫn nhận được. iPhone chỉ cho phép khi trang được thêm vào màn hình chính. Không có thì trang đang mở tự kêu và hiện popup.
const IOS = /iPhone|iPad|iPod/.test(navigator.userAgent), canBell = () => 'serviceWorker' in navigator && 'PushManager' in window && 'Notification' in window;
async function ringMe(id) {
  if ((await Notification.requestPermission()) !== 'granted') throw new Error(L('Bạn chưa cho phép thông báo. Giữ trang này mở để nghe báo nhé.'));
  try {
    const sw = await navigator.serviceWorker.register('/sw.js'); await navigator.serviceWorker.ready;
    const { key } = await api('GET', '/shop/key'), raw = Uint8Array.from(atob(key.replace(/-/g, '+').replace(/_/g, '/')), (c) => c.charCodeAt(0));
    const sub = (await sw.pushManager.getSubscription()) || (await sw.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: raw }));
    await (await caches.open('gam-don')).put('/don', new Response(JSON.stringify({ id, en: LANG === 'en' }))); // để thông báo biết hỏi đơn nào
    return await api('POST', `/shop/orders/${id}/push`, { endpoint: sub.endpoint });
  } catch (e) { if (e.status) throw e; throw new Error(L('Điện thoại này chưa bật được thông báo. Giữ trang này mở để nghe báo nhé.')); }
}
// Vừa đặt xong: nhắc khách giữ trang mở. Bật được thông báo thì mời bật, khi đó đóng trang vẫn nhận được
function keepPop(o) {
  const can = canBell() && Notification.permission !== 'denied' && !o.bell;
  const pop = popup({ title: L('Đừng đóng trang này nhé'), body: `<div class="keepi" aria-hidden="true"><svg viewBox="0 0 48 48"><rect x="13" y="5" width="22" height="38" rx="5"/><path d="M21 37h6M19 17a5 5 0 0110 0c0 5 2 6 2 7H17c0-1 2-2 2-7M22.500 27.500a1.500 1.500 0 003 0"/></svg></div><p class="c1">${L('Trang này sẽ kêu và báo cho bạn khi món xong. Đóng trang thì không báo được.')}</p>${o.pay === 'transfer' ? `<p class="c1"><b>${L('Chuyển khoản xong, bạn nhớ quay lại trang này.')}</b></p>` : ''}${can ? `<p class="mut c1">${L('Muốn làm việc khác? Bật thông báo, điện thoại sẽ báo cả khi bạn đóng trang.')}</p>` : ''}`,
    buttons: can ? [{ label: L('Đã hiểu'), act: () => pop.close() }, { label: L('Bật thông báo'), cls: 'main', act: async () => { const n = await ringMe(o.id); pop.close(); if (O?.id === o.id) { O = n; drawOrder(); } toast(L('Đã bật. Điện thoại sẽ báo khi món xong')); } }] : [{ label: L('Đã hiểu'), cls: 'main', act: () => pop.close() }] });
}
// Đang chờ món thì giữ màn hình sáng, vì điện thoại tự khoá là trang ngừng chạy và không kêu được. Tối đa 60 phút từ lúc đặt
let lock = null;
async function awake() {
  const on = O && ['wait', 'ok'].includes(O.st) && !O.bell && Date.now() - O.at < 36e5 && $('.st');
  if (!on) { lock?.release?.().catch(() => {}); lock = null; return; }
  if (document.hidden || (lock && !lock.released) || !navigator.wakeLock) return;
  try { lock = await navigator.wakeLock.request('screen'); } catch { lock = null; }
}
function ready() {
  ding(); setTimeout(ding, 1200); navigator.vibrate?.([300, 150, 300, 150, 300]); document.querySelectorAll('dialog').forEach((d) => d.close());
  const pop = popup({ title: L('Món xong rồi'), body: `<div class="code">${codeOf(O)}</div><p class="c1">${L('Mời bạn xuống quầy lấy món')}</p>`, buttons: [{ label: L('Tôi xuống ngay'), cls: 'main', act: () => pop.close() }] });
}
// Lưu mã QR. iPhone: mở bảng chia sẻ để khách bấm Lưu hình ảnh, ảnh vào đúng app Ảnh cho app ngân hàng chọn (tải thường thì vào Tệp). Android, máy tính: tải về.
// Mở trong Zalo, Facebook thì trình duyệt không cho tải, nên hiện hình to để nhấn giữ. Cách nào cũng báo rõ kết quả
let svd = ''; // đơn đã lưu mã
async function saveQr(i, code, id) {
  const c = document.createElement('canvas'), x = c.getContext('2d'), p = 40; c.width = i.naturalWidth + p * 2; c.height = i.naturalHeight + p * 2; x.fillStyle = '#fff'; x.fillRect(0, 0, c.width, c.height); x.drawImage(i, p, p);
  const url = c.toDataURL('image/png'), name = `gam-${code.replace('#', '')}.png`, ua = navigator.userAgent, ios = /iPhone|iPad|iPod/.test(ua) || (/Macintosh/.test(ua) && navigator.maxTouchPoints > 1), inapp = /Zalo|FBAN|FBAV|FB_IAB|Instagram|TikTok|musical_ly|; wv\)/i.test(ua);
  const ok = () => { svd = id; if ($('#sv')) $('#sv').textContent = L('✓ Đã lưu mã QR'); };
  const hold = () => popup({ title: L('Lưu mã QR'), body: `<div class="payb hold"><img alt="${L('Mã VietQR')}" src="${url}"><p>${L('Nhấn giữ vào hình, rồi chọn Lưu hình ảnh')}</p></div>` });
  if (ios && !inapp) {
    const f = new File([Uint8Array.from(atob(url.split(',')[1]), (k) => k.charCodeAt(0))], name, { type: 'image/png' });
    if (!navigator.canShare?.({ files: [f] })) return hold();
    toast(L('Bấm Lưu hình ảnh để lưu vào Ảnh'));
    try { await navigator.share({ files: [f] }); ok(); toast(L('Xong. Mở app ngân hàng, chọn quét mã từ ảnh')); } catch (e) { if (e.name !== 'AbortError') hold(); else toast(L('Chưa lưu mã QR'), true); }
    return;
  }
  if (inapp) return hold();
  const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([Uint8Array.from(atob(url.split(',')[1]), (k) => k.charCodeAt(0))], { type: 'image/png' })); a.download = name; document.body.append(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(a.href), 60000); ok();
  toast(L('Đã lưu mã QR. Xem trong Ảnh hoặc mục Tải về'));
}
function drawOrder() {
  setTimeout(awake);
  const o = O, step = { wait: 0, ok: 1, done: 2 }[o.st], code = codeOf(o), qr = o.bank ? vietqr(o.bank, o.total, o.memo) : '';
  const top = o.st === 'no' ? `<h1>${L('Quán chưa nhận được đơn này')}</h1><p>${esc(LE(o.why) || '')}</p>` : o.st === 'gone' ? `<h1>${L('Đơn đã hết hạn, đặt lại giúp quán nhé')}</h1>`
    : `<p class="mut">${L('Đơn của bạn {0}', '')}</p><div class="code">${code}</div><ol class="steps">${[L('Đã gửi đơn'), L('Quán đã nhận, đang làm'), L('Món xong, mời bạn xuống quầy lấy')].map((t, i) => `<li class="${i < step || o.st === 'done' ? 'ok' : i === step ? 'now' : ''}">${t}</li>`).join('')}</ol>`;
  const keep = `<p class="keep"><b>${L('Đừng đóng trang này')}</b>${L('Món xong, trang sẽ kêu và báo cho bạn.')}${IOS && !navigator.standalone ? `<small>${L('Muốn iPhone tự báo lần sau: bấm Chia sẻ, Thêm vào MH chính, rồi đặt món từ đó.')}</small>` : ''}</p>`;
  const bell = !['wait', 'ok'].includes(o.st) ? '' : o.bell ? `<p class="bell on">${L('Điện thoại sẽ báo khi món xong')}</p>` : keep + (canBell() && Notification.permission !== 'denied' ? `<button class="bell" id="bell">${L('Bật thông báo để được báo cả khi đóng trang')}</button>` : '');
  const pay = o.st !== 'wait' ? '' : o.pay === 'cash' ? `<section class="payb"><p>${L('Mời bạn ra quầy, đọc mã đơn và trả {0}.', money(o.total))}</p></section>` : o.bank ? `<section class="payb"><p>${L('Quét mã hoặc chuyển đúng nội dung, quán nhận tiền rồi sẽ làm món')}</p><img alt="${L('Mã VietQR')}" src="${qr}"><button class="btn sv" id="sv">${svd === o.id ? L('✓ Đã lưu mã QR') : L('Lưu mã QR vào máy')}</button><dl><dt>${L('Tài khoản')}</dt><dd>${esc(o.bank.bank_name)}<br><button data-cp="${esc(o.bank.bank_acc)}">${esc(o.bank.bank_acc)} <u>${L('Chép')}</u></button></dd><dt>${L('Tổng')}</dt><dd class="num"><button data-cp="${o.total}">${money(o.total)} <u>${L('Chép')}</u></button></dd><dt>${L('Nội dung')}</dt><dd><button data-cp="${esc(o.memo)}">${esc(o.memo)} <u>${L('Chép')}</u></button></dd></dl>${o.said ? `<p class="said1">${L('Quán đang kiểm tra tiền')}</p>` : `<button class="btn main wide" id="said">${L('Tôi đã chuyển khoản')}</button>`}</section>` : '';
  app.innerHTML = `<main class="shp one">${head()}<section class="st st-${o.st}">${top}${bell}</section>${pay}<div class="list">${o.lines.map((l, i) => `<div class="row"><span class="g">${l.qty} x ${esc(itemName({ name: l.name, size: l.size?.name }))}${o.ready?.includes(i) ? ` <b class="rdy">✓ ${L('Xong')}</b>` : ''}${more(l) ? `<br><span class="mut">${esc(more(l))}</span>` : ''}</span><span class="num">${money(l.unit * l.qty)}</span></div>`).join('')}${sumRows({ total: o.total, off: o.discount, cuts: o.cuts })}</div>${o.paid ? `<p class="paid">${L('Đã thanh toán')} · ${L(o.pay === 'transfer' ? 'Chuyển khoản' : 'Tiền mặt')}</p>` : ''}${o.einv ? `<p class="paid einv">${L('Hoá đơn điện tử')} ${esc(o.einv.series)} ${L('số')} ${esc(o.einv.no)}${o.einv.test ? ` <span class="mut">(${L('bản thử')})</span>` : ''} · <a href="${esc(o.einv.link)}" target="_blank" rel="noopener">${L('Tra cứu')}</a> <span class="mut">${esc(o.einv.code)}</span></p>` : ''}${o.paid && o.buyer_ok ? (o.buyer ? `<p class="mut c1">${L('Hoá đơn công ty')}: ${esc(o.buyer.legal)} · MST ${esc(o.buyer.tax)}</p>` : `<details class="mailb"><summary>${L('Lấy hoá đơn công ty')}</summary><form id="buyerf">${field(L('Mã số thuế'), 'tax', '', 'inputmode="numeric" maxlength="14" required')}${field(L('Tên công ty trên hoá đơn'), 'legal', '', 'maxlength="160" required')}${field(L('Địa chỉ'), 'address', '', 'maxlength="240" required')}${field(L('Email nhận hoá đơn (không bắt buộc)'), 'email', '', 'type="email" maxlength="120"')}<button class="btn">${L('Gửi')}</button></form></details>`) : ''}<p class="mut c1">${esc([fullName(o.store), D?.ways?.find((w) => w.id === o.ch) ? L(D.ways.find((w) => w.id === o.ch).name) : '', o.name, timeOf(o.at)].filter(Boolean).join(' · '))}</p>${o.paid ? `<form class="mailb" id="mailb"><label>${L('Nhận bill qua email')}<input type="email" name="email" placeholder="ban@email.com" maxlength="120" autocomplete="email" required></label><button class="btn">${L('Gửi')}</button></form>` : ''}<div class="ends">${o.st === 'wait' && (o.lines.every((l) => l.book) || Date.now() - o.at < UNDO) ? `<button class="btn bad" id="cancel">${o.lines.every((l) => l.book) ? L('Huỷ đặt chỗ') : L('Huỷ đơn')}</button>` : ''}<button class="btn ${o.st === 'wait' ? '' : 'main'}" id="again">${L('Đặt đơn mới')}</button></div></main>`;
  if ($('#buyerf')) $('#buyerf').onsubmit = async (e) => { e.preventDefault(); const f = e.currentTarget, b = $('button', f); b.disabled = true; try { const r = await api('POST', `/shop/orders/${o.id}/buyer`, { tax: val(f, 'tax'), legal: val(f, 'legal'), address: val(f, 'address'), email: val(f, 'email') }); toast(L('Đã nhận, hoá đơn công ty sẽ xuất theo thông tin này')); O = r; drawOrder(); } catch (x) { toast(x.message, true); b.disabled = false; } }; // khách lấy hoá đơn công ty
  if ($('#mailb')) $('#mailb').onsubmit = async (e) => { e.preventDefault(); const f = e.currentTarget, b = $('button', f); b.disabled = true; try { await api('POST', `/shop/orders/${o.id}/mail`, { email: $('input', f).value.trim() }); f.innerHTML = `<p class="ok">${L('Đã gửi bill tới email của bạn')}</p>`; } catch (x) { toast(x.message, true); b.disabled = false; } }; // bill qua email, khách tự nhập
  const post = (id, act) => { const b = $(id); if (b) b.onclick = async () => { b.disabled = true; try { O = await api('POST', `/shop/orders/${o.id}/${act}`, {}); drawOrder(); } catch (e) { toast(e.message, true); b.disabled = false; } }; };
  // App ngân hàng đọc ảnh PNG chắc hơn GIF nên đổi trước khi lưu
  if ($('#sv')) $('#sv').onclick = () => saveQr($('.payb img'), code, o.id);
  if ($('#bell')) $('#bell').onclick = async (e) => { const b = e.currentTarget; b.disabled = true; try { O = await ringMe(o.id); drawOrder(); } catch (x) { toast(x.message, true); drawOrder(); } };
  post('#said', 'said'); post('#cancel', 'cancel');
  if ($('#cancel') && !o.lines.every((l) => l.book)) setTimeout(() => $('#cancel')?.remove(), UNDO - (Date.now() - o.at)); // hết 30 giây thì nút huỷ tự biến mất; đặt chỗ thì huỷ được tới khi quán nhận
  document.querySelectorAll('[data-cp]').forEach((b) => (b.onclick = () => navigator.clipboard?.writeText(b.dataset.cp).then(() => toast(L('Đã chép')), () => {})));
  $('#again').onclick = () => start(o.store.id);
}
(async () => {
  try { D = await api('GET', '/shop/menu'); } catch (e) { return failScreen(e); }
  if (D.shop) store.set('brand', { shop: D.shop });
  const want = ({ c10: 'dbp' })[plain(Q.get('q') || '')] || plain(Q.get('q') || ''), // mã QR cũ in tên C10 vẫn mở đúng quán DBP
    named = D.stores.find((s) => plain(s.name).replace(/\s+/g, '-') === want || s.id === want), open = store.get('shop_order');
  const don = Q.get('don'); // khách tại quầy quét mã QR trên bill
  if (don) try { const o = await api('GET', '/shop/orders/' + encodeURIComponent(don)); keepOrder(o.id); history.replaceState(null, '', location.pathname); D = await api('GET', '/shop/menu?store=' + o.store.id); return track(o); } catch (e) { toast(L('Không tìm thấy đơn, mã QR có thể đã hết hạn'), true); }
  if (open) try { const o = await api('GET', '/shop/orders/' + open); if (['wait', 'ok'].includes(o.st) && (!named || named.id === o.store.id)) { D = await api('GET', '/shop/menu?store=' + o.store.id); return track(o); } } catch {}
  if (!D.stores.length) return failScreen(new Error(L('Có lỗi xảy ra')));
  if (named) { me.picked = true; store.set('shop_me', me); }
  start((named || D.stores.find((x) => x.id === store.get('shop_at')) || D.stores[0]).id); // mặc định quán đầu tiên (Nguyễn Gia Trí), khách đổi ở menu trái
})();
Object.assign(EN, { 'tháng': 'month', 'Đang trống · cho thuê theo tháng': 'Vacant · monthly lease', 'Cho thuê dài hạn theo tháng, có hoá đơn. Gọi quán để xem phòng và hỏi thuê.': 'Long-term monthly lease with invoice. Call the shop to view and ask.' });

Object.assign(EN, { 'Quán gửi mã 6 số tới email này. Chưa có tài khoản thì tạo luôn.': 'We email you a 6-digit code. New here? This also creates your account.', 'Dùng số điện thoại và mật khẩu': 'Use phone number and password', 'Dùng email': 'Use email', 'Gửi mã': 'Send code', 'Mã đã gửi tới {0}': 'Code sent to {0}', 'Mã 6 số': '6-digit code', 'Chưa thấy thì xem thư mục Spam.': 'Not there? Check your Spam folder.', 'Gửi lại mã': 'Resend code', 'Đổi email': 'Change email', 'Đã gửi mã mới': 'New code sent', 'Xác nhận': 'Confirm', 'Lần đầu đăng nhập, cho quán xin tên và số điện thoại.': 'First time here: please add your name and phone number.', 'Xong': 'Done', 'Email đăng nhập': 'Sign-in email',
  'Email chưa đúng': 'That email does not look right', 'Quán chưa bật gửi email': 'Email is not set up at this shop', 'Vừa gửi mã rồi, chờ một phút rồi thử lại': 'A code was just sent, wait a minute and try again', 'Gửi mã nhiều lần quá, thử lại sau một giờ': 'Too many codes, try again in an hour', 'Chưa gửi được email': 'The email could not be sent', 'Mã không đúng hoặc đã hết hạn, gửi mã mới giúp nhé': 'Wrong or expired code, please request a new one', 'Mã chưa đúng': 'Wrong code', 'Hết giờ rồi, bạn đăng nhập lại giúp nhé': 'Timed out, please sign in again', 'Email này đã có tài khoản, bạn đăng nhập lại giúp nhé': 'This email already has an account, please sign in again', 'Số này đã có tài khoản. Đăng nhập bằng số điện thoại, thêm email này trong Cài đặt tài khoản, rồi đăng nhập lại bằng email': 'This number already has an account. Sign in with phone and password, add this email in Account settings, then sign in by email', 'Số này đã gắn với một email khác': 'This number is linked to another email', 'Số này đăng nhập bằng email, bấm Đăng nhập': 'This number signs in by email, tap Sign in', 'Số này đăng nhập bằng email': 'This number signs in by email' });

Object.assign(EN, { 'Nói để order. Ví dụ: “2 cà phê sữa, 1 bạc xỉu”': 'Speak to order. e.g. “2 latte, 1 bạc xỉu”', 'Chọn xong thì nói “order đi”': 'When done, say “place order”', 'Đọc tên của bạn': 'Say your name', 'Đọc số điện thoại': 'Say your phone number', 'Đúng tên và số chưa? Nói “đặt món” để gửi đơn': 'Name and number correct? Say “place order” to send', 'Nói “order đi” để đặt': 'Say “place order” to order', 'Quán chưa nhận chuyển khoản': 'This shop does not take transfers yet', 'Còn thiếu số điện thoại': 'Phone number is missing', 'Còn thiếu tên của bạn': 'Your name is missing', 'Bỏ hết món trong giỏ': 'Remove all items' });
