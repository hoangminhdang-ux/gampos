// Màn hình khách: hiện bill đang làm ở Cashier và mã QR khi khách chuyển khoản. Mở trên máy khác thì hỏi máy chủ mỗi giây,
// mở ở cửa sổ thứ hai trên cùng máy thì nhận thẳng qua BroadcastChannel nên thấy ngay.
let user, shopId, shop = {}, S = { st: 'idle' }, at = 0, fails = 0, near = 0;
const QR_OK = /^data:image\/gif;base64,[A-Za-z0-9+/=]+$/;
// Bên trái: phiếu thanh toán giống bill giấy của quán. Tên quán, địa chỉ, số bill, giờ, thu ngân, bảng món, tổng và cách khách trả
function slip(s, lines, row) {
  const done = s.st === 'done', cash = s.st === 'cash' || (done && s.mode === 'cash'), got = s.st === 'cash' ? s.given : s.total + (s.change || 0), off = s.cuts || [];
  const pay = cash && got && !(s.st === 'cash' && s.qr && got <= (s.due ?? s.total)) ? [[L('Nhận tiền mặt'), got], [L('Tiền trả'), Math.max(0, got - s.total)]] : done ? [[L('Khách thanh toán') + ' · ' + L(METHOD[s.mode]), s.total]] : [];
  return `<div class="sh"><b>${esc(shop.full || shop.name || brand())}</b>${shop.address ? `<span>${esc(shop.address)}</span>` : ''}<h2>${done ? L('Phiếu thanh toán') : L('Phiếu tạm tính')}${done ? ` <br>${esc(s.no)}` : ''}</h2><p><span>${new Date(s.when || Date.now()).toLocaleString('vi-VN', { timeZone: 'Asia/Ho_Chi_Minh', dateStyle: 'short', timeStyle: 'short' })}</span><b>${esc(s.way || '')}</b></p>${s.by ? `<p><span>${L('Thu ngân')}: ${esc(s.by)}</span></p>` : ''}</div>
    <div class="cln"><table><thead><tr><th>${L('Tên món')}</th><th>${L('SL')}</th><th>${L('Đ.giá')}</th><th>${L('T.tiền')}</th></tr></thead><tbody>${lines}</tbody></table></div>
    <div class="ssum">${row(`${L('Tổng cộng')} <small>${s.items === 1 ? L('(1 món)') : L('({0} món)', s.items)}</small>`, money(s.sub))}${off.map((c) => row(`${L('Giảm giá')} <small>${esc(c.n === 'Giảm món' ? L(c.n) : c.n)}</small>`, '−' + money(c.off))).join('')}${row(L('Thành tiền'), money(s.total), 'sum')}${pay.length ? `<div class="pay">${pay.map(([a, b]) => row(a, money(b))).join('')}</div>` : ''}</div>`;
}
function draw() {
  const s = S, big = (t, v, c = '') => `<p>${t}</p><div class="amt num ${c}">${v}</div>`, dl = (l) => `<dl>${l.map(([a, b, c = '']) => `<dt>${a}</dt><dd class="num ${c}">${b}</dd>`).join('')}</dl>`;
  const head = `<header><i id="lg">${esc(brand()[0].toUpperCase())}</i>${esc(brand())}${fails > 4 ? `<small>${L('Đang kết nối lại…')}</small>` : ''}</header>`;
  const hi = (a, b, p) => `<div class="chi"><h1>${a}${b ? `<br><em>${b}</em>` : ''}</h1>${p}</div>`;
  if (s.st === 'done' && !s.lines?.length) $('#app').innerHTML = `<main class="cs">${head}${hi(L('Cảm ơn bạn!'), s.no ? L('Đơn {0}', esc(s.no)) : '', `<p>${s.change ? L('Tiền thối {0}', `<b class="num">${money(s.change)}</b>`) : L('Chúc bạn ngon miệng')}</p>`)}</main>`;
  else if (!s.lines?.length) $('#app').innerHTML = `<main class="cs">${head}${hi(L('Chào mừng bạn đến với'), esc(brand()), `<p>${L('Mời bạn gọi món')}</p>`)}</main>`;
  else {
    const lines = s.lines.map((l) => `<tr><td>${esc(l.n)}${l.t ? `<small>${esc(l.t)}</small>` : ''}</td><td>${esc(l.q)}</td><td>${l.u == null ? '' : money(l.u)}</td><td>${money(l.s)}</td></tr>`).join('');
    const row = (a, b, c = '') => `<div class="row ${c}"><span class="g">${a}</span><span class="num">${b}</span></div>`;
    const side = s.st === 'done' ? `<h2 class="thx">${L('Cảm ơn bạn!')}</h2><p>${L('Đã trả')} · ${L(METHOD[s.mode])}</p><div class="amt num">${money(s.total)}</div>${s.change ? dl([[L('Tiền thối'), money(s.change), 'chg']]) : ''}${s.link && typeof qrcode === 'function' ? `<div class="qrc"><img alt="" src="${qrPic(s.link, 5)}"><span>${L('Quét mã để nhận bill trên điện thoại')}</span></div>` : `<p class="shot">${L('Cần giữ bill thì chụp lại màn hình này nhé')}</p>`}`
      : s.st === 'transfer' || (s.st === 'cash' && QR_OK.test(s.qr) && !(s.given > (s.due ?? s.total))) ? `<h2>${s.qr ? L('Quét mã để chuyển khoản') : L('Chuyển khoản')}</h2>${QR_OK.test(s.qr) ? `<img alt="${L('Mã VietQR')}" src="${s.qr}">` : `<p>${L('Hỏi thu ngân số tài khoản giúp nhé')}</p>`}<div class="amt num">${money(s.due ?? s.total)}</div>${s.acc ? `<p class="acc">${esc(s.bank)}<br><span class="num">${esc(s.acc)}</span></p>` : ''}${s.memo ? `<p>${L('Nội dung: {0}', esc(s.memo))}</p>` : ''}`
      : s.st === 'cash' ? `${big(L('Tổng'), money(s.total))}${s.given > s.total ? dl([[L('Khách đưa'), money(s.given)], [L('Tiền thối'), money(s.given - s.total), 'chg']]) : ''}`
        : big(L('Tổng'), money(s.total));
    $('#app').innerHTML = `<main class="cs">${head}<div class="cw"><section class="sbl">${slip(s, lines, row)}</section><section class="cp">${side}</section></div></main>`;
    const c = $('.cln'); c.scrollTop = c.scrollHeight; // món vừa thêm luôn nằm trong tầm mắt
  }
  // Giữ chữ cái ở góc 1,5 giây để thoát, khách chạm nhầm thì không sao
  if (window.opener) $('.cs').onclick = () => document.fullscreenElement || document.documentElement.requestFullscreen?.().catch(() => {}); // cửa sổ thứ hai: chạm một lần là phủ kín màn hình
  let t; const g = $('#lg'); g.onpointerdown = () => { t = setTimeout(() => (window.opener ? window.close() : goTo('')), 1500); }; g.onpointerup = g.onpointerleave = () => clearTimeout(t); g.oncontextmenu = (e) => e.preventDefault();
}
const take = (s) => { const t = JSON.stringify(s); if (t !== take.t) { take.t = t; S = s; draw(); } };
async function poll() {
  try {
    const r = await api('GET', `/screen?store=${shopId}&at=${at}`), was = fails; fails = 0;
    // Đơn bỏ dở quá 30 phút thì coi như không có gì
    if (r.at && Date.now() - near > 3000) { at = r.at; take(r.old ? { st: 'idle' } : r.data); }
    if (was > 4) draw();
  } catch { if (++fails === 5) draw(); }
  setTimeout(poll, document.hidden ? 5000 : 1000);
}
(async () => {
  user = await login(['sell']);
  const { stores } = await api('GET', '/menu').catch(() => store.get('menu') || { stores: [] }), open = stores.filter((s) => s.active);
  shopId = (user.role !== 'owner' && user.store) || (open.some((s) => s.id === store.get('store')) ? store.get('store') : open[0]?.id);
  shop = open.find((s) => s.id === shopId) || {};
  if (!shopId) return failScreen(new Error(L('Chưa có cửa hàng')));
  if ('BroadcastChannel' in window) new BroadcastChannel('gam-screen').onmessage = ({ data: d }) => { if (d.store === shopId) { near = Date.now(); take(d.s); } };
  draw(); poll(); toast(L('Giữ chữ {0} ở góc để thoát', brand()[0].toUpperCase()));
  // Không cho màn hình tự tắt
  const awake = () => { if (!document.hidden) navigator.wakeLock?.request('screen').catch(() => {}); }; awake(); document.addEventListener('visibilitychange', awake); document.addEventListener('click', awake);
})();
