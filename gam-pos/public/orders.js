// Dùng chung cho Admin và Report: xem chi tiết đơn, in lại, hoàn tiền
function detail(o, done, { cfg, owner = true, place = '', head = '', refundText = '', extra = [] } = {}) { // head: phần đầu bill đặt phòng (khách, ngày giờ)
  const pop = popup({ title: L('Đơn {0}', shortNo(o)), body: `${head}${itemsOf(o)}${orderNote(o, place)}${o.del_at ? `<p class="err">${delNote(o)}</p>` : ''}<p class="mut" id="pst"></p>`, buttons: [
    ...(o.refund_at || o.del_at || !owner ? [] : [{ label: refundText || L('Hoàn tiền'), cls: 'bad', more: 1, act: () => { pop.close(); refund(o, done); } }]),
    ...extra,
    ...billActs(o, done).map(([label, f, cls]) => ({ label, cls, ...(label === L('Sửa hình thức thanh toán') ? { short: L('Thanh toán') } : { more: 1 }), act: () => { pop.close(); f(); } })),
    ...(!o.refund_at && !o.del_at && can(user, 'sell', 'orders') ? [{ label: L('Hoá đơn công ty'), icon: 'inv', act: () => { pop.close(); buyerPop(o, done); } }] : []),
    ...(user.role === 'owner' && !o.del_at ? [{ label: L('Xoá đơn'), cls: 'bad', more: 1, act: () => { pop.close(); remove(o, done); } }] : []),
    ...(cfg?.tprinter === '1' && !o.del_at && o.ch !== 'lease' && o.ch !== 'booking' && o.lines.some((l) => !l.hour && !l.book) ? [{ label: L('In lại tem'), icon: 'tag', act: async () => { await printOrder(cfg, o, { bill: false, ticket: false, cups: true }); toast(L('Đã gửi máy in')); pst(); } }] : []),
    ...(cfg?.printer === '1' && cfg.ticket === '1' && !o.del_at && o.lines.some((l) => !l.hour) ? [{ label: L('In lại phiếu bếp'), more: 1, act: async () => { await printOrder(cfg, o, { bill: false, cups: false }); toast(L('Đã gửi máy in')); pst(); } }] : []),
    ...(cfg?.printer === '1' && !o.del_at ? [{ label: L('In lại bill'), icon: 'print', text: 1, cls: 'main', act: async () => { await printOrder(cfg, o, { ticket: false, cups: false }); toast(L('Đã gửi máy in')); pst(); } }] : !o.del_at && cfg ? [{ label: L('In bill'), icon: 'print', text: 1, cls: 'main', act: () => webPrint(cfg, o) }] : [])] });
  // Trạng thái in của đơn: bill, phiếu bếp, tem — chờ / đã in / lỗi (sẽ tự in lại trong 30 phút, hoặc bấm In lại)
  const PW = { bill: 'Bill', kit: 'Phiếu bếp', tem: 'Tem' }, PS = { wait: ['Đang chờ', 'wait'], ok: ['Đã in', 'ok'], fail: ['Lỗi', 'bad'] };
  const pst = async () => { try { const { prints, einv, einvs } = await api('GET', '/orders?id=' + o.id); const el = $('#pst', pop.main); if (!el) return; const pend = (einvs || []).filter((e) => e.st === 'wait' || e.st === 'err'); el.innerHTML = [prints?.length ? `${L('In')}: ${prints.map((p) => `${L(PW[p.what] || p.what)} ${pill(L(PS[p.st]?.[0] || p.st), PS[p.st]?.[1] || '')}${p.st === 'fail' && p.err ? ` <span class="mut">${esc(p.err)}</span>` : ''} <span class="mut">${timeOf(p.at)}</span>`).join(' · ')}` : '', einv ? `${L('Hoá đơn điện tử: {0} số {1}', esc(einv.series || ''), esc(einv.no || ''))}${einv.mode === 'sandbox' ? ` (${L('thử')})` : ''} · <a href="${esc(einv.link || '#')}" target="_blank" rel="noopener">${L('Tra cứu')}</a> ${esc(einv.code || '')}${einv.buyer ? `<br>${esc(einv.buyer.legal)} · MST ${esc(einv.buyer.tax)}` : ''}${einv.mode !== 'sandbox' ? ` · ${einv.mailed ? pill(L('Đã gửi email'), 'ok') : ''} <button class="tk" id="evmail">${einv.mailed ? L('Gửi lại email') : L('Gửi email hoá đơn')}</button>` : ''}` : '', ...pend.map((e) => `${L(EV_KIND[e.kind] || e.kind)}: ${pill(L(EV_ST[e.st]?.[0] || e.st), EV_ST[e.st]?.[1] || '')}${e.err ? ` <span class="mut">${esc(e.err)}</span>` : ''}`), o.buyer && !einv ? `${L('Hoá đơn công ty')}: ${esc(o.buyer.legal)} · MST ${esc(o.buyer.tax)}` : ''].filter(Boolean).join('<br>'); } catch {} };
  pop.main.addEventListener('click', async (ev) => { if (ev.target.id !== 'evmail') return; ev.target.disabled = true; try { const r = await api('POST', '/orders/' + o.id + '/mail'); toast(L('Đã gửi tới {0}', r.to)); pst(); } catch (e) { toast(e.message); ev.target.disabled = false; } });
  pst();
}
// Khách lấy hoá đơn công ty cho bill đã bán: đã xuất rồi thì máy chủ lập hoá đơn thay thế
// Ô thông tin công ty lấy hoá đơn: dùng chung cho bill, hợp đồng thuê
// Bên mua trên hoá đơn: công ty (mã số thuế 10 số), hộ kinh doanh hay cá nhân (căn cước 12 số). Chọn loại thì ô mã đổi theo
const BUYER_KIND = { co: 'Công ty', hkd: 'Hộ kinh doanh', person: 'Cá nhân' }, buyerKind = (by) => by?.kind || (by?.idno && !by?.tax ? 'person' : 'co');
const buyerFields = (by) => `${select(L('Bên mua là'), 'bkind', Object.entries(BUYER_KIND).map(([k, t]) => [k, L(t)]), buyerKind(by))}<div class="fc" data-bco>${field(L('Mã số thuế'), 'tax', by?.tax, 'inputmode="numeric" maxlength="14" autocomplete="off"')}</div><div class="fc" data-bid>${field(L('Số căn cước (CCCD)'), 'idno', by?.idno, 'inputmode="numeric" maxlength="12" autocomplete="off"')}</div>${field(L('Tên trên hoá đơn'), 'legal', by?.legal, 'maxlength="160" autocomplete="off"')}${field(L('Email nhận hoá đơn'), 'email', by?.email, 'type="email" maxlength="120" autocomplete="off"')}${wide(field(L('Địa chỉ'), 'address', by?.address, 'maxlength="240" autocomplete="off"'))}`;
const buyerWire = (m) => { const k = $('[name=bkind]', m), f = () => { const co = k.value === 'co'; $('[data-bco]', m).hidden = !co && k.value === 'person'; $('[data-bid]', m).hidden = co; $('[name=tax]', m).closest('.f').querySelector('span').textContent = co ? L('Mã số thuế') : L('Mã số thuế (nếu có)'); }; k.onchange = f; f(); };
const buyerVals = (m) => ({ kind: val(m, 'bkind'), tax: val(m, 'tax'), idno: val(m, 'idno'), legal: val(m, 'legal'), address: val(m, 'address'), email: val(m, 'email') });
function buyerPop(o, done) {
  const by = typeof o.buyer === 'string' ? JSON.parse(o.buyer || 'null') : o.buyer;
  const pop = popup({ title: L('Hoá đơn cho khách') + ' · ' + shortNo(o), body: fg(buyerFields(by)), buttons: [
    { label: L('Xuất hoá đơn'), act: async () => { await api('POST', `/orders/${o.id}/einv`, {}); toast(L('Đã xếp hoá đơn vào hàng gửi')); pop.close(); done(); } },
    { label: L('Lưu'), cls: 'main', act: async () => { const r = await api('POST', `/orders/${o.id}/buyer`, buyerVals(pop.main)); toast(r.replace ? L('Đã lưu, hoá đơn thay thế đang gửi') : L('Đã lưu thông tin bên mua')); pop.close(); done(); } }] });
  buyerWire(pop.main);
}
function refund(o, done) {
  const pop = popup({ title: L('Hoàn tiền {0}', shortNo(o)), body: `<p>${L('Hoàn toàn bộ {0} cho khách. Không hoàn tác được.', money(o.total))}</p>${field(L('Lý do'), 'why', '', 'maxlength="120"')}${select(L('Hoàn bằng'), 'how', Object.entries(METHOD).filter(([k]) => (k === 'app') === (o.mode === 'app')).map(([k, t]) => [k, L(t)]), o.mode)}${field(L('PIN của bạn'), 'pin', '', 'type="password" inputmode="numeric" maxlength="6" autocomplete="off"')}`, buttons: [{ label: L('Xác nhận hoàn tiền'), cls: 'main', act: async () => {
    await api('POST', `/orders/${o.id}/refund`, { why: val(pop.main, 'why'), how: val(pop.main, 'how'), pin: val(pop.main, 'pin') });
    pop.close(); toast(L('Đã hoàn tiền')); done();
  } }] });
}

// Xoá đơn: chỉ Quản lý, bắt buộc có lý do và PIN. Đơn chuyển sang nhật ký, không tính vào báo cáo nữa.
function remove(o, done) {
  const pop = popup({ title: L('Xoá đơn {0}', shortNo(o)), body: `<p>${L('Đơn {0} sẽ ra khỏi mọi báo cáo và nằm trong nhật ký xoá. Chỉ dùng cho đơn thử hoặc nhập nhầm; khách trả lại tiền thì dùng Hoàn tiền.', money(o.total))}</p>${field(L('Lý do'), 'why', '', 'maxlength="120"')}${field(L('PIN của bạn'), 'pin', '', 'type="password" inputmode="numeric" maxlength="6" autocomplete="off"')}`, buttons: [{ label: L('Xác nhận xoá đơn'), cls: 'main', act: async () => {
    await api('POST', `/orders/${o.id}/delete`, { why: val(pop.main, 'why'), pin: val(pop.main, 'pin') });
    pop.close(); toast(L('Đã xoá đơn')); done();
  } }] });
}
const dayTime = (t) => new Date(t).toLocaleDateString('vi-VN', { day: '2-digit', month: '2-digit', timeZone: 'Asia/Ho_Chi_Minh' }).replace('-', '/') + ' ' + timeOf(t);
const delNote = (o) => `${L('Xoá bởi {0} lúc {1}', esc(o.del_by), dayTime(o.del_at))} · ${esc(o.del_why)}`;
async function delLog() {
  const pop = popup({ title: L('Nhật ký xoá đơn'), body: `<p class="mut">${L('Đang tải…')}</p>` });
  try {
    const { orders } = await api('GET', '/trash'), where = (o) => storeOf(o)?.name || L('Chưa có cửa hàng');
    pop.set(`<div class="list">${orders.map((o, i) => `<button class="row" data-dl="${i}"><span class="g"><b>${shortNo(o)}</b> <span class="mut">${esc(where(o))} · ${dayTime(o.at)}</span><br><span class="mut">${delNote(o)}</span></span><span class="num">${money(o.total)}</span></button>`).join('') || `<div class="empty">${L('Chưa xoá đơn nào')}</div>`}</div>`);
    pop.main.querySelectorAll('[data-dl]').forEach((b) => (b.onclick = () => { const o = orders[b.dataset.dl]; detail(o, () => {}, { owner: false, place: where(o) }); }));
  } catch (e) { pop.set(`<p class="err">${esc(e.message)}</p>`); }
}

// Tab Đơn hàng trong Admin. Lấy đủ đơn của một ngày rồi lọc ngay trên máy
const OF = { ch: '', day: '', how: '', q: '', list: null }; // khoảng ngày dùng chung RP/RF/RT (report.js)
const oMulti = () => { const [a, b] = spanNow(); return a !== b; };
function vOrders() {
  const all = can(user, 'report');
  $('#v').innerHTML = `<div class="bar wrapb fbar">${storeSeg()}${all ? periodBar() : ''}${findBox('oq', L('Tìm đơn'), L('Số đơn, món, mã app, mã chuyển khoản'), OF.q, 'g')}</div><div id="os"></div><div class="bar flt"><nav class="pick">${[['', L('Tất cả')], ['cash', L('Tiền mặt')], ['transfer', L('Chuyển khoản')], ['app', L('Qua app')], ['refund', L('Đã hoàn')], ['einv', L('Có hoá đơn')]].map(([k, t]) => `<button class="btn sm" data-h="${k}">${t}</button>`).join('')}</nav>${BRANDS.length ? select(L('Thương hiệu'), 'obr', [['', L('Tất cả')], ...BRANDS.map((b) => [b.id, b.name])], OF.br || '') : ''}${select(L('Kênh bán'), 'och', [['', L('Tất cả')], ...srcs()], OF.ch)}</div><div id="ol"><p class="mut">${L('Đang tải…')}</p></div>`;
  if (all) periodWire(() => { OF.list = null; vOrders(); });
  acts(...(user.role === 'owner' ? [['dlog', L('Nhật ký xoá')]] : []), ...(can(user, 'sell') ? [`<a class="btn sm" id="new" href="#cashier" target="${matchMedia('(display-mode: standalone)').matches ? '_self' : '_blank'}">${L('Tạo đơn')}</a>`] : []));
  if ($('#dlog')) $('#dlog').onclick = delLog;
  $('[name=och]').onchange = (e) => { OF.ch = e.target.value; drawOrders(); };
  if ($('[name=obr]')) $('[name=obr]').onchange = (e) => { OF.br = e.target.value; drawOrders(); };
  $('#oq').oninput = (e) => { OF.q = e.target.value; drawOrders(); };
  document.querySelectorAll('[data-h]').forEach((b) => (b.onclick = () => { OF.how = b.dataset.h; drawOrders(); }));
  drawOrders(); loadOrders();
}
async function loadOrders() {
  const [f, t] = spanNow(), d = OF.day = f, all = [], key = f + t; OF.key = key;
  try {
    for (let skip = 0; ; skip += 500) {
      const { orders } = await api('GET', `/orders?limit=500&food=1&skip=${skip}${f === day() && t === day() ? '' : `&from=${f}&to=${t}`}`); // chỉ bill ăn uống; đặt phòng, cho thuê xem ở tab Đặt phòng
      if (OF.key !== key) return; // người dùng vừa đổi khoảng khác
      all.push(...orders); if (orders.length < 500) break;
    }
    if (d === OF.day) { OF.list = all; drawOrders(); }
  } catch (e) { if (d === OF.day && $('#ol')) { if (OF.list) toast(e.message, true); else $('#ol').innerHTML = `<p class="err">${esc(e.message)}</p>`; } }
}
const storeOf = (o) => D.stores.find((s) => s.id === o.store);
// Các dòng tiền trong ô cửa hàng: Gross − Giảm giá − Đã hoàn = Net; rồi trung bình một đơn và từng kênh.
// x: { n, total: Net, off: giảm giá của mọi đơn, backs, back: số đơn và tiền đã hoàn }. Gross tính cả đơn đã hoàn.
const moneyLines = (x, channels) => {
  const gross = x.total + x.back + x.off, cut = (v) => (v ? '−' + money(v) : money(0)), net = x.total - (x.vat || 0) - (x.fee || 0);
  const lines = [['Gross', '', money(gross)], [L('Giảm giá'), x.off ? (x.off * 100 / gross).toFixed(1).replace('.', LANG === 'en' ? '.' : ',') + '%' : '', cut(x.off)], [L('Đã hoàn'), x.backs || '', cut(x.back)], ['VAT', '', cut(x.vat || 0)], [L('Hoa hồng app'), '', cut(Math.round(x.fee || 0))], ...(x.fx ? [[L('· phí chương trình app'), '', cut(Math.round(x.fx))]] : []), [L('Trung bình/đơn'), '', money(x.n ? net / x.n : 0), true]]; // true: gạch ngăn phía trên
  const l = byChannel(channels); if (l.length) l[0][3] = true; // gạch ngăn
  return [...lines, ...l];
};
// Dòng theo kênh trong ô cửa hàng, theo thứ tự kênh ở tab Cửa hàng
const byChannel = (l) => { const order = D.channels.map((c) => c.id), k = (x) => order.indexOf(x.ch) + 1 || 99; return [...l].sort((a, b) => k(a) - k(b)).map((x) => [chName(x.ch) || sourceOf(x), x.n, money(x.total - (x.vat || 0) - (x.fee || 0)), false, true]); }; // phần tử thứ 5: hiện tên kênh thành nhãn màu
// Tiền theo cửa hàng: mỗi cửa hàng một dòng, mỗi khoản một cột, bấm dòng để lọc. Điện thoại dùng ô cửa hàng như cũ.
// rows: [{ id, name, off, x: { n, total, off, backs, back }, ch: [{ ch, n, total }] }], back: đang xem đơn đã hoàn
// Hoa hồng app của một đơn: % phí của kênh ở cửa hàng đó (Thiết lập › Kênh bán), tính trên tổng khách trả; đơn hoàn không tính. Net = tổng − VAT − hoa hồng
const feeOf = (o) => (o.refund_at ? 0 : o.fee || 0); // hoa hồng app ghi sẵn trong bill lúc tạo (kênh + % thêm của chương trình); đổi thiết lập thì bấm Tính lại hoa hồng ở Kênh bán
const netX = (x) => x.total - (x.vat || 0) - (x.fee || 0);
const moneyTable = (rows, back) => {
  const dash = !!$('#drep'); /* Dashboard: bỏ các cột theo kênh (đã có bảng Kênh bán bên dưới, chi tiết từng quán ở Bán hàng › Báo cáo) để bảng vừa màn hình, không kéo ngang */
  const order = D.channels.map((c) => c.id), seen = new Map(rows.flatMap((r) => r.ch.filter((c) => c.n).map((c) => [c.ch, chName(c.ch) || sourceOf(c)]))), chs = [...seen].sort(([a], [b]) => (order.indexOf(a) + 1 || 99) - (order.indexOf(b) + 1 || 99)), cut = (v) => (v ? '−' + money(v) : '<span class="mut">0đ</span>'), allNet = rows.reduce((t, y) => t + (y.id === '' ? 0 : netX(y.x)), 0) || (rows[0] ? netX(rows[0].x) : 0); // Tỷ trọng: phần Net của từng cửa hàng trong tổng (dòng Tổng có id rỗng)
  if (dash && !back) { /* Dashboard: bảng gọn Đơn · Net · Tỷ trọng, biểu đồ tròn bên phải; chi tiết Gross/VAT/hoa hồng ở Bán hàng › Báo cáo */
    const tb0 = grid([[L('Cửa hàng '), 'k'], [L('Đơn'), 'n'], ['Net', 'n b'], [L('Tỷ trọng'), 'n v']], rows.map((r) => ({ attr: r.off ? '' : `data-box="${esc(r.id)}" aria-selected="${r.id === SH}"`, on: r.id === SH && !r.off, c: [esc(r.name), r.x.n.toLocaleString('vi-VN'), money(netX(r.x)), pctOf(netX(r.x), allNet)] })), '', 'sm');
    return rows.length < 2 ? tb0 : withChart(tb0, rows.filter((y) => y.id !== '').map((y) => [y.name, netX(y.x)]), true);
  }
  const tb = grid([[L('Cửa hàng '), 'k'], [L('Đơn'), 'n'], ...(back ? [[L('Đã hoàn'), 'n b']] : [['Gross', 'n'], [L('Giảm giá'), 'n'], [L('Đã hoàn'), 'n'], ['VAT', 'n'], [L('Hoa hồng'), 'n'], ['Net', 'n b'], [L('Trung bình/đơn'), 'n'], [L('Tỷ trọng'), 'n']]), ...(dash ? [] : chs.map(([, t], i) => [chChip(t), 'n' + (i ? '' : ' gap1')]))], rows.map((r) => ({ attr: r.off ? '' : `data-box="${esc(r.id)}" aria-selected="${r.id === SH}"`, on: r.id === SH && !r.off, c: [esc(r.name), r.x.n.toLocaleString('vi-VN'), ...(back ? [money(r.x.total)] : [money(r.x.total + r.x.back + r.x.off), cut(r.x.off), cut(r.x.back), cut(r.x.vat || 0), cut(Math.round(r.x.fee || 0)), money(netX(r.x)), money(r.x.n ? netX(r.x) / r.x.n : 0), pctOf(netX(r.x), allNet)]), ...(dash ? [] : chs).map(([k]) => { const c = r.ch.filter((y) => y.ch === k && y.n), n = c.reduce((t, y) => t + y.n, 0); return n ? `${money(c.reduce((t, y) => t + netX(y), 0))} <small>${n.toLocaleString('vi-VN')}</small>` : '<span class="mut">–</span>'; })] })), '', 'sc mt');
  if (back || rows.length < 2) return tb;
  /* Cơ cấu Gross từng cửa hàng: Net, VAT, Hoa hồng, Giảm giá, Đã hoàn (% của Gross); dòng Tổng trước, biểu đồ nằm dưới bảng rộng */
  const c = stackChart(rows.map((y) => ({ name: y.name, parts: [['Net', netX(y.x)], ['VAT', y.x.vat || 0], [L('Hoa hồng'), Math.round(y.x.fee || 0)], [L('Giảm giá'), y.x.off || 0], [L('Đã hoàn'), y.x.back || 0]] })));
  return c ? `<div class="shr blw"><div class="sht">${tb}</div>${c}</div>` : tb;
};
// Bảng đơn hàng, dùng ở Đơn hàng và Báo cáo. key: tên thuộc tính để gắn bấm
// Thanh toán hiện bằng biểu tượng (tiền mặt / chuyển khoản / qua app), rê chuột thấy chữ; không có cột Người bán cho gọn
const PAY_ICON = { cash: '<path d="M3 7h18v10H3z"/><circle cx="12" cy="12" r="2.500"/><path d="M6 10v4M18 10v4"/>', transfer: '<path d="M3 10l9-6 9 6"/><path d="M5 10v9M9 10v9M15 10v9M19 10v9M3 19h18"/>', app: '<rect x="7" y="2.500" width="10" height="19" rx="2"/><path d="M11 18h2"/>' };
const payIcon = (o) => { const k = o.type === 'app' || o.mode === 'app' ? 'app' : o.mode === 'transfer' ? 'transfer' : 'cash', t = L(METHOD[o.mode]); return `<svg class="pic ${k}" viewBox="0 0 24 24" aria-label="${esc(t)}"><title>${esc(t)}</title>${PAY_ICON[k]}</svg>`; };
const orderGrid = (rows, key, empty, shop) => grid([[L('Số đơn'), 'k'], [L('Giờ'), 'num'], [L('Cửa hàng '), ''], [L('Kênh bán '), ''], [L('Số món'), 'n'], [L('Khách'), 'lo'], [L('Thanh toán '), 'c'], [L('Tạm tính'), 'n'], [L('Giảm'), 'n'], [L('Tổng'), 'n'], ['VAT', 'n'], [L('Hoa hồng'), 'n'], ['Net', 'n v']], rows.map((o, i) => ({ attr: `data-${key}="${i}"`, off: !!o.refund_at, c: [`${shortNo(o)}${o.no && o.label ? ` <small>Offline #${esc(o.label)}</small>` : ''}`, (oMulti() ? `<small class="mut">${esc(o.day.slice(8))}/${esc(o.day.slice(5, 7))}</small> ` : '') + `${timeOf(o.at)}<br><small class="mut byw">${esc(o.seller || '')}${chatBtn(o.seller, o.uid || '', '#' + String(o.no).padStart(3, '0') + ' ' + dm2(o.day))}</small>`, esc(shop(o)), `${brandChip(o)}${brandOf(o) ? ' ' : ''}${chChip(sourceOf(o).replace(/\s*·\s*(Bàn|Table)\s+\S+$/, ''))}${o.app_id ? ` <small>${esc(o.app_id)}</small>` : ''}`, /* bảng Đơn hàng không cần số bàn, chi tiết đơn vẫn có */ String(o.lines.reduce((n, l) => n + (l.hour ? 1 : l.qty || 0), 0)), `${esc(o.client_name || o.client_phone || o.buyer?.legal || '')}${o.einv_no ? ` ${pill('HĐ ' + esc(o.einv_no), 'ok')}` : o.buyer ? ` ${pill(L('HĐ công ty'), '')}` : ''}`, o.refund_at ? pill(L('Đã hoàn'), 'bad') : payIcon(o), money(o.total + (o.discount || 0)), o.discount ? '−' + money(o.discount) : '', money(o.total), o.vat ? '−' + money(o.vat) : '', feeOf(o) ? '−' + money(feeOf(o)) : '', money(o.total - (o.vat || 0) - feeOf(o))] })), empty, 'sm og');
function drawOrders() {
  if (!$('#ol')) return;
  document.querySelectorAll('[data-h]').forEach((b) => b.setAttribute('aria-pressed', b.dataset.h === OF.how));
  if (!OF.list) return;
  const q = plain(OF.q).trim(), no = q.match(/^#?0*(\d{1,4})$/)?.[1];
  // Đơn chỉ có đặt phòng, thiết bị không nằm ở trang Đơn hàng: xem và tính riêng ở Bán hàng › Đặt phòng
  const svcIds = new Set(D.items.filter((i) => D.cats.find((c) => c.id === i.cat)?.service).map((i) => i.id)), onlyBook = (o) => o.lines.length > 0 && o.lines.every((l) => l.book || svcIds.has(l.item));
  const all = OF.list.filter((o) => !onlyBook(o) && inCo(storeOf(o)) && (!OF.ch || o.ch === OF.ch) && (!OF.br || o.brand === OF.br) && (!OF.how || (OF.how === 'refund' ? o.refund_at : OF.how === 'einv' ? (o.einv_no || o.buyer) && !o.refund_at : (o.mode === OF.how || o.type === OF.how) && !o.refund_at)) && (!q || ((no && String(o.no) === no) || (!no || o.app_id) && plain([o.label, o.memo, sourceOf(o), o.app_id, o.seller, o.client_name, o.client_phone, o.einv_no, o.buyer?.legal, o.buyer?.tax, ...o.lines.map(itemName)].join(' ')).includes(q))));
  // Thẻ tổng theo cửa hàng, bên trong chia theo kênh, tính theo các ô lọc đang chọn. Bấm thẻ để xem đơn của cửa hàng đó, bấm lại để đóng. Tìm đơn thì tìm ở mọi cửa hàng.
  const at = (o) => storeOf(o)?.id || '-', sum = (l) => l.reduce((s, o) => s + o.total, 0), vsum = (l) => l.reduce((s, o) => s + (o.vat || 0), 0), fsum = (l) => l.reduce((s, o) => s + feeOf(o), 0), counted = all.filter((o) => OF.how === 'refund' || !o.refund_at);
  const shops = [...coStores().filter((s) => s.active || all.some((o) => o.store === s.id)), ...(all.some((o) => at(o) === '-') ? [{ id: '-', name: L('Chưa có cửa hàng') }] : [])].filter((s) => !user.store || user.role === 'owner' || s.id === user.store);
  if (!shops.some((s) => s.id === SH)) SH = '';
  const byCh = (l) => [...l.reduce((m, o) => m.set(o.ch, [...(m.get(o.ch) || []), o]), new Map())].map(([ch, r]) => ({ ch, ch_name: r[0].ch_name, n: r.length, total: sum(r), vat: vsum(r), fee: fsum(r) }));
  const box = (id, name, l, backs) => ({ id, name, x: { n: l.length, total: sum(l), vat: vsum(l), fee: fsum(l), fx: l.reduce((s, o) => s + (o.refund_at ? 0 : o.fee_x || 0), 0), off: [...l, ...backs].reduce((t, o) => t + o.discount, 0), backs: backs.length, back: sum(backs) }, ch: byCh(l), n: L('{0} đơn', l.length), big: money(OF.how === 'refund' ? sum(l) : sum(l) - vsum(l) - fsum(l)), ...(OF.how === 'refund' ? { title: L('Đã hoàn'), lines: byChannel(byCh(l)) } : { title: 'Net', lines: moneyLines({ n: l.length, total: sum(l), vat: vsum(l), fee: fsum(l), off: [...l, ...backs].reduce((t, o) => t + o.discount, 0), backs: backs.length, back: sum(backs) }, byCh(l)) }) });
  const back = all.filter((o) => o.refund_at);
  const sums = withTotal(box('', L('Tổng'), counted, back), shops.map((s) => box(s.id, s.name, counted.filter((o) => at(o) === s.id), back.filter((o) => at(o) === s.id))));
  $('#os').innerHTML = storeBox(sums);
  boxClick(drawOrders);
  const rows = all.filter((o) => !SH || at(o) === SH);
  const live = rows.filter((o) => !o.refund_at), gone = rows.length - live.length;
  $('#ol').innerHTML = `<p class="mut">${L('{0} đơn', live.length)} · <b class="num">${money(sum(live))}</b>${gone ? ` · ${L('{0} đơn đã hoàn', gone)}` : ''}</p>${orderGrid(rows, 'o', OF.list.length ? L('Không có đơn nào khớp') : L('Chưa có đơn nào'), (o) => storeOf(o)?.name || '')}`;
  document.querySelectorAll('[data-o]').forEach((b) => (b.onclick = () => detail(rows[b.dataset.o], loadOrders, { cfg: cfgAt(D.cfg, storeOf(rows[b.dataset.o])), place: storeOf(rows[b.dataset.o])?.name, owner: can(user, 'refund') })));
}

// ---- Đơn dịch vụ: phòng họp, TV... khách đặt trên trang đặt món. Sắp tới ở trên, đã qua 30 ngày ở dưới ----
const svcJoin = (rows) => { const m = new Map(); for (const r of rows) { const k = r.oid + r.t1 + '-' + r.t2, x = m.get(k); x ? (x.name += ', ' + r.name) : m.set(k, { ...r }); } return [...m.values()]; };
let SVW = 0; // lịch: tuần đang xem, 0 là tuần này
// Khung giờ đặt phòng = giờ mở cửa của quán (quán đang chọn, hoặc sớm nhất–trễ nhất của các quán có đặt phòng); chưa đặt giờ mở cửa thì 06:30–21:00 như trang khách
// svcHours nằm ở gam.js
let SVF = false; // lịch tuần và thuê tháng mặc định gập lần đầu mở trang, bấm mũi tên mới đổ ra
function vSvc() {
  if (!SVF) { SVF = true; FOLD.add('svcal'); FOLD.add('svmonth'); }
  const mng = []; // phòng, thiết bị khai ở Sản phẩm › Cho thuê, không lặp nút ở đây
  if (!can(user, 'orders', 'report')) { acts(); $('#sv').innerHTML = `<p class="mut">${L('Phòng, thiết bị cho thuê khai ở Sản phẩm › Cho thuê.')}</p>`; return; }
  into('/svcorders', ({ rows }) => {
    const now = Date.now(), l = svcJoin(rows.filter((r) => !pickedStore() || r.store === SH)), hm = (t) => new Date(t + 7 * 36e5).toISOString().slice(11, 16);
    // Trạng thái bên cạnh mỗi đặt phòng: giờ đã qua mà chưa thu tiền thì 'Chưa chốt', quản lý bấm Hoàn tất và chọn hình thức nhận tiền → thành bill như thu ngân nhận
    const st = (r) => (r.st === 'no' ? [r.done ? 'Đã hoàn tiền' : 'Đã huỷ', 'bad'] : r.done ? [r.t2 < now ? 'Hoàn tất' : 'Đã thu đủ', 'ok'] : r.t2 < now ? ['Chưa chốt', 'wait'] : r.st === 'wait' ? ['Chờ thu ngân nhận', 'wait'] : r.deposit ? ['Đã cọc', 'ok'] : ['Đã xác nhận', 'ok']); // thu đủ trước ngày dùng: bill ghi ngày thu, lịch vẫn giữ chỗ
    const cols = [[L('Đơn'), 'nw'], [L('Phòng, thiết bị'), 'k'], [L('Ngày '), 'nw'], [L('Khách'), 'nw'], [L('Tạo'), 'nw'], [L('Trạng thái'), 'v nw'], ['', 'a nw']]; // số đơn đứng đầu // ngày + giờ một cột, tên + số điện thoại một cột, cho bảng rộng
    const act = (r) => (!can(user, 'orders') ? '' : !r.done && r.st !== 'no' ? `<button class="btn sm ${r.t2 < now ? 'main' : ''}" data-bf="${esc(r.oid)}">${r.t2 < now ? L('Hoàn tất') : L('Thu đủ')}</button> <button class="btn sm bad" data-bx="${esc(r.oid)}">${L('Huỷ')}</button>` : r.st === 'no' && !r.done ? `<button class="btn sm" data-bd="${esc(r.oid)}">${L('Xoá')}</button>` : ''); // Thu đủ: khách trả hết trước ngày dùng, bill ghi hôm nay
    const row = (r) => ({ attr: `data-bk="${esc(r.id)}"`, c: [`#${String(r.no).padStart(3, '0')}<br><span class="mut">${when(r.at)}</span>${r.deposit && !r.done ? `<br><span class="mut">${L('Cọc {0} · còn {1}', money(r.deposit), money(r.total - r.deposit))}</span>` : ''}`, esc(r.name), `<span class="dwrap"><span>${dayName(r.day)}<br><span class="mut">${hm(r.t1)}–${hm(r.t2)}</span></span>${left(r)}</span>`, `${esc(r.client || '')}${r.phone ? `<br><a href="tel:${esc(r.phone)}">${esc(r.phone)}</a>` : ''}`, r.by ? byAt(r.by, null, '', L('Đặt phòng') + ' #' + String(r.no).padStart(3, '0')) : L('Khách tự đặt'), `<span class="ots ${st(r)[1]}">${L(st(r)[0])}</span>`, act(r)] });
    const next = l.filter((r) => r.t2 >= now), past = l.filter((r) => r.t2 < now && !r.done && r.st !== 'no').reverse(); // đã qua giờ mà chưa chốt: còn phải bấm Hoàn tất; đã xong thì xem ở Lịch sử đặt phòng

    // Lịch tuần: mỗi cột một ngày, mỗi dòng nửa giờ từ 06:00 đến 22:00; mỗi đặt chỗ là một ô màu theo dịch vụ, bấm mở chi tiết
    const day0 = new Date(now + 7 * 36e5); day0.setUTCDate(day0.getUTCDate() - ((day0.getUTCDay() + 6) % 7) + SVW * 7); const days = [...Array(7)].map((_, i) => new Date(day0.getTime() + i * 864e5).toISOString().slice(0, 10)), today = new Date(now + 7 * 36e5).toISOString().slice(0, 10);
    const names = [...new Set(rows.map((x) => x.name))], hue = (n) => ['#dde9f8', '#ddf6cb', '#fff0c9', '#f8dde6', '#e6ddf8', '#d9f0f0'][names.indexOf(n) % 6], [H1, H2] = (([a, b]) => [Math.floor(a), Math.ceil(b)])(svcHours(pickedStore() ? [SH] : null)), rowOf = (t) => { const [h, m] = hm(t).split(':').map(Number); return Math.max(0, Math.min((H2 - H1) * 2, Math.round((h * 60 + m - H1 * 60) / 30))); };
    const wk = svcJoin(rows.filter((r) => days.includes(r.day) && r.st !== 'no' && (!pickedStore() || r.store === SH))).sort((a, b) => a.t1 - b.t1); // cùng đơn cùng giờ gộp một ô
    const lanes = (r) => { const o = wk.filter((x) => x.day === r.day && x.t1 < r.t2 && x.t2 > r.t1); return [o.indexOf(r), o.length]; }; // trùng giờ thì chia cột
    const calGrid = `<div class="svcal"><div class="svcg" style="--n:${(H2 - H1) * 2};grid-template-rows:auto ${days.map((d) => `${Math.max(1, ...wk.filter((r) => r.day === d).map((r) => lanes(r)[1])) * 44}px`).join(' ')}">${[...Array(H2 - H1)].map((_, i) => `<i style="grid-column:${i * 2 + 2}/span 2">${String(H1 + i).padStart(2, '0')}:00</i>`).join('')}${days.map((d, c) => `<b class="${d === today ? 'td' : ''}" style="grid-row:${c + 2}">${dayName(d).replace(/ (\S+)$/, '<small>$1</small>')}</b>`).join('')}${days.flatMap((d, c) => [...Array(H2 - H1)].map((_, i) => `<s style="grid-row:${c + 2};grid-column:${i * 2 + 2}/span 2"></s>`)).join('')}${wk.map((r) => { const a = rowOf(r.t1), z = Math.max(a + 1, rowOf(r.t2)), [k, n] = lanes(r); return `<button data-bk="${esc(r.id)}" style="grid-row:${days.indexOf(r.day) + 2};grid-column:${a + 2}/span ${z - a};background:${hue(r.name.split(',')[0])};margin-top:calc(${k} * (100% - 4px) / ${n} + 2px);height:calc((100% - 4px) / ${n} - 2px)"><b>${esc(r.name)}</b><span>${esc(r.client || '')}</span></button>`; }).join('')}</div></div>`;
    // Số liệu tuần đang xem: mỗi đơn đếm một lần (một đơn có thể có nhiều dịch vụ, nhiều giờ). GMV: giá trị đơn đã đặt (chưa huỷ); đã thu: thu ngân đã nhận tiền
    const seen = new Set(), wkO = rows.filter((r) => days.includes(r.day) && (!pickedStore() || r.store === SH) && !seen.has(r.oid) && seen.add(r.oid)), ok = wkO.filter((r) => r.st !== 'no'), paid = ok.filter((r) => r.done), hrs = rows.filter((r) => days.includes(r.day) && r.st !== 'no' && (!pickedStore() || r.store === SH)).reduce((n, r) => n + (r.t2 - r.t1) / 36e5, 0);
    // Lịch tuần gập lại một dòng: tuần đang xem, nút tuần trước/sau và số liệu tuần; bấm mũi tên mới đổ lịch ra
    const wkHead = `<b class="fst">${L('Lịch tuần')} · ${dayName(days[0])} – ${dayName(days[6])}</b><button class="btn sm" id="wkp" aria-label="${L('Tuần trước')}">‹</button><button class="btn sm" id="wkn" aria-label="${L('Tuần sau')}">›</button>${SVW ? `<button class="btn sm" id="wk0">${L('Tuần này')}</button>` : ''}`;
    // Trong hộp gập: lịch tuần, rồi Sắp tới và Đã qua chưa chốt ngay dưới
    // Sắp tới (và Đã qua chưa chốt) luôn hiện ngay dưới tiêu đề, trên hộp Lịch tuần: đây là danh sách làm việc hằng ngày, gập vào thì khuất
    // Còn mấy ngày nữa tới giờ đặt: hôm nay / ngày mai / còn N ngày, hiện như một nhãn tròn cạnh ngày
    // Vòng tròn đếm ngược cạnh ngày giờ: số ngày còn lại; dưới một ngày thì số giờ; tới giờ thì "đang"
    const left = (r) => { if (r.st === 'no' || r.t2 < now) return ''; const ms = r.t1 - now, h = Math.ceil(ms / 36e5), d = Math.ceil((Date.parse(r.day + 'T00:00:00+07:00') - Date.parse(day() + 'T00:00:00+07:00')) / 864e5); const [n, u, c] = ms <= 0 ? ['●', L('đang'), 'warn'] : h < 24 ? [h, L('giờ'), 'warn'] : [d, L('ngày'), 'ok']; return `<span class="dl ${c}" title="${ms <= 0 ? L('Đang dùng') : h < 24 ? L('Còn {0} giờ', h) : L('Còn {0} ngày', d)}"><b>${n}</b><small>${u}</small></span>`; };
    const colsAs = (t) => [[t, 'nw'], ...cols.slice(1)]; // tên bảng nằm ngay ở cột đầu, không thêm tiêu đề rời
    const lists = `<div class="svup">${grid(colsAs(L('Đặt phòng sắp tới')), next.map(row), L('Chưa có đặt phòng nào sắp tới'))}${past.length ? grid(colsAs(L('Đã qua, chưa chốt')), past.map(row), '') : ''}</div>`;
    const cal = foldSec('svcal', wkHead, calGrid, [[L('Đặt chỗ trong tuần'), ok.length, L('{0} giờ phòng', Math.round(hrs * 10) / 10)], ['GMV', money(ok.reduce((n, r) => n + r.total, 0)), L('giá trị đơn đã đặt')], [L('Đã thu'), money(paid.reduce((n, r) => n + r.total, 0)), L('{0} đơn thu ngân đã nhận', paid.length)], [L('Huỷ'), wkO.length - ok.length, L('đơn trong tuần')]]);
    // Một trang: trên là thuê theo giờ (lịch tuần, đơn khách), giữa là thuê theo tháng (hợp đồng), dưới cùng là lịch sử kèm báo cáo theo tháng. Mỗi phần chỉ hiện khi có quán bật loại đó (Thiết lập › Cửa hàng)
    const inS = (s) => s.active && inCo(s) && (!pickedStore() || s.id === SH), hourOn = D.stores.some((s) => inS(s) && s.booking), monthOn = D.stores.some((s) => inS(s) && s.lease);
    const hourPart = hourOn ? `<h2 class="sec">${L('Thuê theo giờ')}</h2>${lists}${cal}` : '';
    const monthPart = monthOn ? `<h2 class="sec">${L('Thuê theo tháng')}</h2><div id="leases"></div>` : '';
    const histPart = can(user, 'report') ? `<h2 class="sec hf"><span>${L('Lịch sử đặt phòng')}</span><span id="svpf" class="flt"></span></h2><div id="svpay"></div>` : '';
    const renters = D.stores.filter((s) => s.active && (s.booking || s.lease)).length; // chỉ một quán cho thuê thì khỏi thanh lọc quán
    $('#sv').innerHTML = `${renters > 1 ? topBar('') : ''}${hourPart}${monthPart}${histPart}${!hourOn && !monthOn ? `<p class="mut">${L('Chưa quán nào bật cho thuê. Bật ở Thiết lập › Cửa hàng › Bán thêm ngoài đồ ăn, uống.')}</p>` : ''}`;
    acts(...(can(user, 'orders') ? [...(hourOn ? [['nsv', L('Thêm đặt phòng')]] : []), ...(monthOn ? [['nls', L('Thêm hợp đồng')]] : [])] : []));
    if (monthOn) leaseBox();
    if ($('#svpay')) svcPayBox();
    boxClick?.(vSvc); if (!hourOn) return; $('#wkp').onclick = () => { SVW--; vSvc(); }; $('#wkn').onclick = () => { SVW++; vSvc(); }; if ($('#wk0')) $('#wk0').onclick = () => { SVW = 0; vSvc(); };
    if ($('#nsv')) $('#nsv').onclick = () => svcPop();
    document.querySelectorAll('[data-bx]').forEach((b) => (b.onclick = async (e) => { e.stopPropagation(); const all = rows.filter((x) => x.oid === b.dataset.bx); if (!confirm(L('Huỷ đặt chỗ: {0}? Các giờ đó sẽ trống lại.', all.map((x) => x.name).join(', ')))) return; try { await api('DELETE', '/svcorders/' + b.dataset.bx); toast(L('Đã huỷ')); vSvc(); } catch (x) { toast(x.message, true); } }));
    const finish = (oid) => { const all = rows.filter((x) => x.oid === oid), r = all[0]; const early = r.t2 >= now, pop = popup({ title: early ? L('Thu đủ tiền đặt phòng') : L('Hoàn tất đặt phòng'), body: fg(`${early ? `<p class="mut">${L('Khách trả hết trước ngày dùng: bill ghi hôm nay, doanh thu vào hôm nay; đặt phòng vẫn giữ chỗ trên lịch, tới ngày không phải thu gì nữa.')}</p>` : ''}<p>${esc(all.map((x) => x.name).join(', '))} · ${dayName(r.day)} ${hm(r.t1)}–${hm(r.t2)}${r.client ? ' · ' + esc(r.client) : ''}</p><p><b>${money(r.total)}</b>${r.deposit ? ` · ${L('đã cọc {0}', money(r.deposit))} · <b>${L('còn thu {0}', money(r.total - r.deposit))}</b>` : ''}</p><p class="mut">${r.deposit ? L('Khách đã dùng phòng và trả phần còn lại? Chọn hình thức đã nhận phần còn lại.') : L('Khách đã dùng phòng và trả tiền? Chọn hình thức đã nhận.')}</p>${select(L('Nhận tiền'), 'mode', [['transfer', L('Chuyển khoản')], ['cash', L('Tiền mặt')]], 'transfer')}${can(user, 'refund') ? select(L('Ngày ghi bill'), 'when', [['today', L('Hôm nay')], ['book', L('Ngày đặt phòng') + ' (' + dayName(r.day) + ')']], r.day < day() ? 'book' : 'today') : ''}`), buttons: [{ label: L('Hoàn tất'), cls: 'main', act: async () => { await api('POST', '/svcdone/' + oid, { mode: val(pop.main, 'mode'), when: val(pop.main, 'when') || 'today' }); pop.close(); toast(L('Đã ghi bill')); vSvc(); } }] }); };
    document.querySelectorAll('[data-bf]').forEach((b) => (b.onclick = (e) => { e.stopPropagation(); finish(b.dataset.bf); }));
    document.querySelectorAll('[data-bd]').forEach((b) => (b.onclick = async (e) => { e.stopPropagation(); if (!confirm(L('Xoá hẳn đơn đã huỷ này khỏi danh sách?'))) return; try { await api('DELETE', '/svcorders/' + b.dataset.bd + '?purge=1'); toast(L('Đã xoá')); vSvc(); } catch (x) { toast(x.message, true); } }));
    // Bấm một đặt phòng: cùng mẫu bill với Đơn hàng. Đã thu tiền thì mở đúng bill đó (in, hoá đơn, sửa thanh toán, hoàn tiền); chưa thu thì xem trước bill kèm cọc, còn thu
    document.querySelectorAll('[data-bk]').forEach((b) => (b.onclick = async () => {
      const r = l.find((x) => x.id === b.dataset.bk) || rows.find((x) => x.id === b.dataset.bk), all = rows.filter((x) => x.oid === r.oid), may = can(user, 'orders'), sto = byId(D.stores, r.store), [sx, sc] = st(r);
      const head = `<div class="bkh"><div><b>${esc(r.client || L('Khách'))}</b>${r.phone ? ` · <a href="tel:${esc(r.phone)}">${esc(r.phone)}</a>` : ''}<br><span class="mut">${dayName(r.day)} · ${hm(r.t1)}–${hm(r.t2)}</span></div>${pill(L(sx), sc)}</div>`;
      const cancel = async () => { if (!confirm(all.length > 1 ? L('Huỷ cả đơn: {0}? Các giờ đó sẽ trống lại.', all.map((x) => x.name).join(', ')) : L('Huỷ đặt chỗ này? Giờ đó sẽ trống lại.'))) return; await api('DELETE', '/svcorders/' + r.oid); toast(L('Đã huỷ')); vSvc(); };
      if (r.done) {
        let o; try { o = (await api('GET', '/orders?id=' + encodeURIComponent(r.oid))).orders[0]; } catch (e) { return toast(e.message, true); }
        if (o) return detail(o, () => vSvc(), { cfg: cfgAt(D.cfg, sto), place: sto?.name, owner: can(user, 'refund'), head, refundText: r.st === 'no' ? '' : L('Huỷ & hoàn tiền'), extra: o.refund_at && r.st !== 'no' && may ? [{ label: L('Huỷ đặt chỗ'), cls: 'bad', act: cancel }] : [] });
      }
      const live = !r.done && r.st !== 'no' && may, lines = (r.lines || []).map((x) => ({ tops: [], ...x, hour: x.book ? 1 : 0, sum: x.unit * x.qty + (x.tops || []).reduce((n, t) => n + (t.price || 0) * x.qty, 0) }));
      const pop = popup({ title: L('Đặt phòng') + ' #' + String(r.no).padStart(3, '0'), body: `${head}${itemsOf({ lines, total: r.total, discount: r.discount || 0, deposit: r.deposit, dep_mode: r.dep_mode })}<p class="mut">${[sto?.name, L('Tạo') + ' ' + when(r.at), r.by && L('{0} đặt giúp', r.by)].filter(Boolean).map(esc).join(' · ')}</p>`,
        buttons: live ? [{ label: L('Huỷ đặt chỗ'), cls: 'bad', more: 1, act: async () => { pop.close(); await cancel(); } }, { label: r.deposit ? L('Sửa cọc') : L('Đặt cọc'), act: () => { pop.close(); depositPop(r, () => vSvc()); } }, { label: r.t2 < now ? L('Hoàn tất') : L('Thu đủ'), cls: 'main', act: () => { pop.close(); finish(r.oid); } }] : [] });
    }));
  });
}
// ---- Thuê tháng: phòng/tầng của toà nhà cho thuê dài hạn. Hợp đồng theo bên thuê; mỗi tháng bấm Thu tiền → một bill kênh Cho thuê tháng, đủ VAT, hoá đơn điện tử, P&L ----
const monthRooms = () => D.items.filter((i) => i.unit === 'month' && svcCats().some((c) => c.id === i.cat));
// Giao dịch đặt phòng: các bill chỉ có phòng, thiết bị, tiền thuê tháng (không nằm ở trang Đơn hàng), theo tháng; bấm một dòng mở chi tiết bill
let SVM = '';
async function svcPayBox() {
  const box = $('#svpay'); if (!box) return; SVM ||= day().slice(0, 7);
  const f = SVM + '-01', t = SVM === day().slice(0, 7) ? day() : new Date(Date.UTC(+SVM.slice(0, 4), +SVM.slice(5), 0)).toISOString().slice(0, 10), key = f + t; svcPayBox.key = key;
  const pf = $('#svpf'); if (pf) { pf.innerHTML = monthSel('svm', SVM); $('[name=svm]', pf).onchange = (e) => { if (e.target.value) { SVM = e.target.value; svcPayBox(); } }; fancySelects(pf); } // bộ lọc tháng nằm bên phải tiêu đề mục
  box.innerHTML = `${pf ? '' : `<div class="bar flt">${monthSel('svm', SVM)}</div>`}<p class="mut">${L('Đang tải…')}</p>`;
  if (!pf) $('[name=svm]', box).onchange = (e) => { if (e.target.value) { SVM = e.target.value; svcPayBox(); } };
  const all = [];
  for (let skip = 0; ; skip += 500) { const { orders } = await api('GET', `/orders?limit=500&skip=${skip}&from=${f}&to=${t}`); if (svcPayBox.key !== key || !$('#svpay')) return; all.push(...orders); if (orders.length < 500) break; }
  const svcIds = new Set(D.items.filter((i) => D.cats.find((c) => c.id === i.cat)?.service).map((i) => i.id)), rows = all.filter((o) => o.lines.length > 0 && o.lines.every((l) => l.book || svcIds.has(l.item)) && (!pickedStore() || o.store === SH));
  const live = rows.filter((o) => !o.refund_at), kind = (o) => (o.ch === 'lease' ? L('Thuê tháng') : L('Thuê giờ')), hrs = (o) => o.lines.reduce((n, l) => n + (l.hour ? Number(l.qty) || 0 : 0), 0);
  const kpi = (t, v, sub = '') => `<div class="kpi"><span>${t}</span><b>${v}</b>${sub ? `<small>${sub}</small>` : ''}</div>`;
  const cols = [[L('Số đơn'), 'k'], [L('Phòng, thiết bị'), ''], [L('Khách'), ''], [L('Trạng thái'), ''], [L('Tạm tính'), 'n'], [L('Giảm'), 'n'], [L('Tổng'), 'n'], ['VAT', 'n'], ['Net', 'n v']]; // gọn cột: loại (giờ / tháng) ghi nhỏ dưới phòng, cách trả là icon cạnh tên khách // Tạm tính (gross) − Giảm = Tổng khách trả; Tổng − VAT = Net, như bảng Đơn hàng
  box.innerHTML = `${pf ? '' : `<div class="bar flt">${monthSel('svm', SVM)}</div>`}<div class="kpis svk">${kpi(L('Đặt phòng'), live.length, L('{0} thuê tháng', live.filter((o) => o.ch === 'lease').length))}${kpi(L('Doanh thu'), money(live.reduce((n, o) => n + o.total, 0)), L('Net {0}', money(live.reduce((n, o) => n + o.total - (o.vat || 0), 0))))}${kpi(L('Giảm giá'), money(live.reduce((n, o) => n + (o.discount || 0), 0)), L('Gross {0}', money(live.reduce((n, o) => n + o.total + (o.discount || 0), 0))))}${kpi(L('Đã hoàn'), rows.length - live.length, money(rows.filter((o) => o.refund_at).reduce((n, o) => n + o.total, 0)))}</div>${grid(cols, rows.map((o, i) => ({ attr: `data-sp="${i}"`, off: !!o.refund_at, c: [`<span class="nw byw">${shortNo(o)}<br><small>${o.day.slice(8)}/${o.day.slice(5, 7)} ${timeOf(o.at)} · ${esc(storeOf(o)?.name || '')}</small></span>`, `<span class="nw byw">${esc([...new Set(o.lines.map((l) => l.name))].join(', '))}${hrs(o) ? ` <span class="mut">· ${L('{0} giờ', Math.round(hrs(o) * 10) / 10)}</span>` : ''}<br><small>${kind(o)}</small></span>`, `<span class="nw">${payIcon(o)} ${esc(o.client_name || o.client_phone || o.memo || '')}</span>`, o.refund_at ? pill(L('Đã hoàn'), 'bad') : pill(L('Hoàn tất'), 'ok'), money(o.total + (o.discount || 0)), o.discount ? '−' + money(o.discount) : '', money(o.total), o.vat ? '−' + money(o.vat) : '', money(o.total - (o.vat || 0))] })), L('Chưa có đặt phòng nào trong tháng'))}`;
  if (!pf) $('[name=svm]', box).onchange = (e) => { if (e.target.value) { SVM = e.target.value; svcPayBox(); } };
  box.querySelectorAll('[data-sp]').forEach((b) => (b.onclick = () => detail(rows[b.dataset.sp], svcPayBox, { cfg: cfgAt(D.cfg, storeOf(rows[b.dataset.sp])), place: storeOf(rows[b.dataset.sp])?.name, owner: can(user, 'refund') })));
}
async function leaseBox() {
  const box = $('#leases'); if (!box) return;
  const { rows } = await api('GET', '/leases'), l = rows.filter((r) => !pickedStore() || r.store === SH), thisM = day().slice(0, 7), mname = (m) => `${+m.slice(5)}/${m.slice(0, 4)}`, dmy = (d) => (d ? d.split('-').reverse().join('/') : '');
  leasePop.rows = rows; // để form hợp đồng biết phòng nào đang có người thuê
  const stat = (r) => { if (r.till && r.till < day()) return [L('Đã hết hạn'), 'bad']; const p = r.paid[thisM]; return p ? [L('Đã thu tháng {0}', mname(thisM)) + ' · ' + dmy(p.day), 'ok'] : [L('Chưa thu tháng {0}', mname(thisM)), 'wait']; };
  const cols = [[L('Phòng'), 'k'], [L('Bên thuê'), ''], [L('Tiền thuê/tháng'), 'n'], [L('Từ ngày'), 'nw'], [L('Đến'), 'nw'], [L('Ngày thu'), 'n'], [L('Trạng thái'), 'v'], ['', 'a']];
  const act = (r) => (can(user, 'orders') && !(r.till && r.till < day()) && !r.paid[thisM] ? `<button class="btn sm main" data-lc="${esc(r.id)}">${L('Thu tiền tháng {0}', mname(thisM))}</button>` : '');
  const rooms = D.items.filter((x) => x.unit === 'month' && (!pickedStore() || x.sold?.[SH] || !Object.keys(x.sold || {}).length)), live = l.filter((r) => !(r.till && r.till < day())), got = live.filter((r) => r.paid[thisM]), kpi = (t, v, sub = '') => `<div class="kpi"><span>${t}</span><b>${v}</b>${sub ? `<small>${sub}</small>` : ''}</div>`;
  const head = `<b class="fst">${L('Hợp đồng thuê')}</b>`, stats = [[L('Đang cho thuê'), live.length, L('{0} phòng trống', Math.max(0, rooms.length - live.length))], [L('Tiền thuê/tháng'), money(live.reduce((n, r) => n + r.price, 0)), L('theo hợp đồng')], [L('Đã thu tháng {0}', mname(thisM)), money(got.reduce((n, r) => n + r.paid[thisM].total, 0)), L('{0}/{1} hợp đồng', got.length, live.length)]];
  box.innerHTML = foldSec('svmonth', head, `${grid(cols, l.map((r) => ({ attr: `data-ls="${esc(r.id)}"`, c: [esc(r.room || '?'), `<button class="tk" data-lt="${esc(r.id)}">${esc(r.tenant)}</button>${r.buyer?.tax ? ` <span class="mut">· MST ${esc(r.buyer.tax)}</span>` : ''}`, money(r.price), dmy(r.since), r.till ? dmy(r.till) : L('Không hạn'), L('mùng {0}', r.bill_day), `<span class="ots ${stat(r)[1]}">${stat(r)[0]}</span>`, act(r)] })), L('Chưa có hợp đồng thuê. Tạo phòng Tính theo Mỗi tháng ở Sản phẩm › Cho thuê, rồi bấm Thêm hợp đồng.'))}`, stats);
  if ($('#nls')) $('#nls').onclick = () => leasePop();
  box.querySelectorAll('[data-ls]').forEach((b) => (b.onclick = () => leasePop(rows.find((x) => x.id === b.dataset.ls))));
  box.querySelectorAll('[data-lt]').forEach((b) => (b.onclick = (e) => { e.stopPropagation(); tenantPop(rows.find((x) => x.id === b.dataset.lt)); }));
  box.querySelectorAll('[data-lc]').forEach((b) => (b.onclick = async (e) => { e.stopPropagation(); const r = rows.find((x) => x.id === b.dataset.lc); leaseCollect(r, thisM); }));
}
// Hồ sơ bên thuê: thông tin xuất hoá đơn + các bill tiền thuê đã ghi và trạng thái hoá đơn điện tử; sửa thông tin ở hợp đồng
async function tenantPop(r) {
  const { rows } = await api('GET', '/leases/bills/' + r.id), by = r.buyer || {}, dmy = (d) => (d ? d.split('-').reverse().join('/') : ''), EV = { wait: ['Chờ gửi', 'wait'], ok: ['Đã có số', 'ok'], err: ['Lỗi', 'bad'], skip: ['Bỏ', ''] };
  const info = [[L('Bên thuê'), esc(r.tenant)], [L('Số điện thoại'), r.phone ? `<a href="tel:${esc(r.phone)}">${esc(r.phone)}</a>` : ''], [L('Mã số thuế'), esc(by.tax || '')], [L('Tên công ty trên hoá đơn'), esc(by.legal || '')], [L('Địa chỉ công ty'), esc(by.address || '')], [L('Email nhận hoá đơn'), esc(by.email || '')], [L('Phòng'), `${esc(r.room || '')} · ${money(r.price)}/${L('tháng')}`], [L('Thời hạn'), `${dmy(r.since)} – ${r.till ? dmy(r.till) : L('Không hạn')}`], [L('Ghi chú'), esc(r.note || '')]].filter(([, v]) => v);
  const ev = (o) => (o.einv_st ? `${pill(L(EV[o.einv_st]?.[0] || o.einv_st), EV[o.einv_st]?.[1] || '')}${o.einv_no ? ` ${esc(o.series || '')} ${esc(o.einv_no)}` : ''}${o.link ? ` <a href="${esc(o.link)}" target="_blank" rel="noopener">${L('Tra cứu')}</a>` : ''}${o.err ? ` <span class="mut">${esc(o.err)}</span>` : ''}` : by.tax ? '' : `<span class="mut">${L('Chưa có MST')}</span>`);
  const pop = popup({ big: true, title: L('Bên thuê · {0}', r.tenant), body: `<div class="kv">${info.map(([k, v]) => `<div><span>${k}</span><b>${v}</b></div>`).join('')}</div><h3>${L('Bill tiền thuê')}</h3>${grid([[L('Tháng'), 'k'], [L('Ngày thu'), 'nw'], [L('Đơn'), 'nw'], [L('Tổng'), 'n'], ['VAT', 'n'], [L('Hoá đơn điện tử'), '']], rows.map((o) => ({ attr: `data-lo="${esc(o.id)}"`, off: !!o.refund_at, c: [esc(o.memo || ''), dmy(o.day), '#' + String(o.no).padStart(3, '0'), money(o.total), money(o.vat || 0), ev(o)] })), L('Chưa thu tháng nào'))}`,
    buttons: [{ label: L('Đóng'), act: () => pop.close() }, { label: L('Sửa hợp đồng'), cls: 'main', act: () => { pop.close(); leasePop(r); } }] });
  pop.main.querySelectorAll('[data-lo]').forEach((b) => (b.onclick = async () => { const { orders } = await api('GET', '/orders?id=' + b.dataset.lo); if (orders?.[0]) detail(orders[0], () => tenantPop(r)); }));
}
function leaseCollect(r, m) {
  const mname = `${+m.slice(5)}/${m.slice(0, 4)}`, months = [...Array(4)].map((_, i) => { const d = new Date(Date.parse(m + '-01T00:00:00Z')); d.setUTCMonth(d.getUTCMonth() - i); return d.toISOString().slice(0, 7); });
  const pop = popup({ title: L('Thu tiền thuê · {0}', r.room || ''), body: fg(`<p><b>${esc(r.tenant)}</b> · ${money(r.price)}/${L('tháng')}</p>${select(L('Tháng'), 'month', months.filter((x) => !r.paid[x]).map((x) => [x, `${+x.slice(5)}/${x.slice(0, 4)}`]), m)}${select(L('Nhận tiền bằng'), 'mode', [['transfer', L('Chuyển khoản')], ['cash', L('Tiền mặt')]], 'transfer')}<p class="mut">${r.buyer?.tax ? L('Hoá đơn điện tử sẽ gửi cho {0}.', r.buyer.legal) : L('Hợp đồng chưa có mã số thuế nên không xuất hoá đơn công ty.')}</p>`), buttons: [{ label: L('Ghi nhận'), cls: 'main', act: async () => { const month = val(pop.main, 'month'); await api('POST', '/leases/collect/' + r.id, { month, mode: val(pop.main, 'mode') }); toast(L('Đã ghi nhận tiền thuê tháng {0}', `${+month.slice(5)}/${month.slice(0, 4)}`)); pop.close(); leaseBox(); if ($('#svpay')) svcPayBox(); } }] });
}
function leasePop(r) {
  const taken = new Map((leasePop.rows || []).filter((x) => !(x.till && x.till < day()) && x.id !== r?.id).map((x) => [x.item, x.tenant])), rooms = monthRooms().filter((i) => !taken.has(i.id) || i.id === r?.item), shops = D.stores.filter((s) => s.active && s.lease); // phòng đang có hợp đồng thì không chọn lại
  if (!rooms.length) return toast(monthRooms().length ? L('Mọi phòng đang có hợp đồng, kết thúc hợp đồng cũ trước.') : L('Chưa có phòng Tính theo Mỗi tháng. Tạo ở Sản phẩm › Cho thuê trước.'), true);
  const pop = popup({ big: true, title: r ? L('Hợp đồng thuê') : L('Thêm hợp đồng thuê'), body: fg(`${select(L('Phòng'), 'item', rooms.map((i) => [i.id, i.name]), r?.item || rooms[0].id)}${select(L('Cửa hàng / toà nhà'), 'store', shops.map((s) => [s.id, s.name]), r?.store || SH || shops[0]?.id)}${field(L('Bên thuê'), 'tenant', r?.tenant, 'maxlength="80"')}${field(L('Số điện thoại'), 'phone', r?.phone, 'inputmode="tel" maxlength="16"')}${field(L('Tiền thuê mỗi tháng'), 'price', r?.price || '', VND)}${field(L('Thu tiền ngày (1–28)'), 'bill_day', r?.bill_day || 1, 'inputmode="numeric" maxlength="2"')}${field(L('Từ ngày'), 'since', r?.since || day(), 'type="date"')}${field(L('Đến ngày (bỏ trống nếu không hạn)'), 'till', r?.till || '', 'type="date"')}<h4>${L('Hoá đơn điện tử (nếu bên thuê lấy hoá đơn)')}</h4>${buyerFields(r?.buyer)}${wide(field(L('Ghi chú'), 'note', r?.note, 'maxlength="200"'))}`),
    buttons: [...(r ? [{ label: L('Kết thúc hợp đồng'), cls: 'bad', act: async () => { if (!confirm(L('Kết thúc hợp đồng với {0}? Bill đã ghi vẫn còn.', r.tenant))) return; await api('DELETE', '/leases/' + r.id); pop.close(); toast(L('Đã kết thúc')); leaseBox(); } }] : []), { label: L('Lưu'), cls: 'main', act: async () => {
      const m = pop.main, b = buyerVals(m); await api('POST', '/leases', { id: r?.id, item: val(m, 'item'), store: val(m, 'store'), tenant: val(m, 'tenant'), phone: val(m, 'phone'), price: parseMoney(val(m, 'price')), bill_day: Number(val(m, 'bill_day')), since: val(m, 'since'), till: val(m, 'till'), note: val(m, 'note'), buyer: b.tax || b.idno || b.legal ? b : null }); pop.close(); toast(L('Đã lưu')); leaseBox(); } }] });
  buyerWire(pop.main);
}
// Danh sách dịch vụ: phòng họp, TV... Tên, ảnh, giá mỗi giờ, mô tả, nhóm, quán nào có, khách đặt online được hay không. Khách thấy ngay trên trang Dịch vụ
const svcCats = () => D.cats.filter((c) => c.service), svcAt = (i) => (Object.keys(i.sold || {}).length ? D.stores.filter((s) => i.sold[s.id]?.length) : D.stores.filter((s) => s.active));
let svcFill = null; // popup Quản lý dịch vụ đang mở thì reload() vẽ lại sau khi lưu hoặc xoá
// Trang Sản phẩm › Cho thuê: cùng danh sách phòng & thiết bị như popup ở Đặt phòng, nhóm sửa bằng popup Nhóm (không có tem, topping)
function vSpace() {
  acts(['nsi', L('Thêm phòng / thiết bị')], ['nc', L('Nhóm')]);
  $('#nsi').onclick = () => svcEdit(); $('#nc').onclick = catsPop;
  svcGrid({ set: (h) => ($('#sv').innerHTML = h), main: $('#sv') });
}
async function svcGrid(pop) { // hàng theo nhóm, giống trang Menu › Món
  { const sc = new Set(svcCats().map((c) => c.id)), all = D.items.filter((i) => sc.has(i.cat)), mv = (i, d) => `<button class="ab" data-mv="${esc(i.id)}:${d}" aria-label="${d < 0 ? L('Lên') : L('Xuống')}" ${(d < 0 ? all[0] : all[all.length - 1]) === i ? 'disabled' : ''}>${d < 0 ? '↑' : '↓'}</button>`; // thứ tự hiện trên trang đặt món và Cashier
    const today = day(), ls = all.some((i) => i.unit === 'month') && (can(user, 'orders') || can(user, 'report')) ? (await api('GET', '/leases').catch(() => ({ rows: [] }))).rows.filter((l) => l.since <= today && (!l.till || l.till >= today)) : [], st = (i) => { if (i.unit !== 'month') return ''; const l = ls.find((x) => x.item === i.id); return l ? pill(L('Đang thuê'), 'ok') + ' ' + esc(l.tenant) : pill(L('Đang trống')); }; // tình trạng phòng tháng theo hợp đồng
    pop.set(grid([[L('Ảnh'), 'p'], [L('Đặt phòng'), 'k'], [L('Giá'), 'n'], [L('Diện tích'), 'n'], [L('Sức chứa'), 'n'], [L('Tình trạng'), ''], [L('Cửa hàng'), ''], [L('Đặt online'), ''], [L('Thứ tự'), 'a nw ma']], svcCats().flatMap((g) => { const l = all.filter((i) => i.cat === g.id); return [{ fold: 's:' + g.id, head: `<button data-sc="${esc(g.id)}">${esc(g.name)} ✎</button><span class="mut">${L('{0} phòng, thiết bị', l.length)}</span>` }, ...l.map((i) => ({ attr: `data-si="${esc(i.id)}"`, off: !i.sale, c: [`<span class="ph1">${i.pic ? `<img loading="lazy" alt="" src="${picUrl(i)}">` : CAM}</span>`, esc(i.name), money(i.price) + (i.unit === 'hour' ? '/' + L('giờ') : i.unit === 'month' ? '/' + L('tháng') : ''), i.area ? L('{0} m²', String(i.area).replace('.', ',')) : '', i.people ? L('{0} người', i.people) : i.stock ? L('{0} cái', i.stock) : '', st(i), svcAt(i).map((s) => esc(s.name)).join(', ') || L('Chưa chọn quán'), i.sale ? pill(L('Đặt online được'), 'ok') : pill(L('Chỉ gọi quán')), `<span class="mvs">${i.unit !== 'month' && can(user, 'orders') ? `<button class="btn sm" data-bk1="${esc(i.id)}">${L('Đặt phòng')}</button> ` : ''}${mv(i, -1)}${mv(i, 1)}</span>`] }))]; }), L('Chưa có phòng nào. Bấm Thêm phòng / thiết bị để tạo, ví dụ Phòng họp 1.'))); // một danh sách theo thứ tự, như trang đặt món
    pop.main.querySelectorAll('[data-mv]').forEach((b) => (b.onclick = async (e) => { e.stopPropagation(); const [x, d] = b.dataset.mv.split(':'), ids = all.map((i) => i.id), k = ids.indexOf(x), j = k + Number(d); if (j < 0 || j >= ids.length) return; [ids[k], ids[j]] = [ids[j], ids[k]]; await api('POST', '/itemsort', { ids }); await reload(); }));
    pop.main.querySelectorAll('[data-si]').forEach((b) => (b.onclick = () => svcEdit(byId(D.items, b.dataset.si))));
    pop.main.querySelectorAll('[data-bk1]').forEach((b) => (b.onclick = (e) => { e.stopPropagation(); svcPop(b.dataset.bk1); })); // đặt giúp khách ngay từ danh sách phòng
    pop.main.querySelectorAll('[data-sc]').forEach((b) => (b.onclick = () => editCat(byId(D.cats, b.dataset.sc))));
  }
}
function svcEdit(p) {
  const cats = svcCats(), shops = D.stores.filter((s) => s.active && s.booking), on = p ? svcAt(p).map((s) => s.id) : SH ? [SH] : shops.map((s) => s.id); // chỉ quán bật Bookings
  const pop = popup({ big: true, title: p ? L('Sửa phòng / thiết bị') : L('Thêm phòng / thiết bị'), body: fg(`${picBox(L('Ảnh'), L('Ảnh ngang 4:3, khách thấy trên trang Đặt phòng. Tự cắt ở giữa.'))}${wide(field(L('Tên'), 'name', p?.name, `maxlength="80" placeholder="${L('Ví dụ: Phòng họp 1')}"`))}${select(L('Nhóm'), 'cat', [...cats.map((c) => [c.id, c.name]), ['+', L('Nhóm mới…')]], p?.cat || cats[0]?.id || '+')}<div class="fc" id="ncat">${field(L('Tên nhóm mới'), 'ncat', '', `maxlength="40" placeholder="${L('Ví dụ: Phòng họp')}"`)}</div>${field(L('Giá'), 'price', p?.price || '', VND)}${select(L('Tính theo'), 'unit', [['hour', L('Mỗi giờ')], ['', L('Mỗi lần thuê')], ['month', L('Mỗi tháng (cho thuê dài hạn)')]], p ? p.unit : 'hour')}${select(L('Loại'), 'kind', [['room', L('Phòng, khu vực')], ['equip', L('Thiết bị cho thuê kèm phòng')]], p?.stock ? 'equip' : 'room')}<div class="fc" id="kroom">${field(L('Sức chứa (người, tối đa)'), 'people', p?.people || '', 'inputmode="numeric" maxlength="4" placeholder="0"')}</div><div class="fc" id="karea">${field(L('Diện tích (m²)'), 'area', p?.area || '', 'inputmode="decimal" maxlength="7" placeholder="0"')}</div><div class="fc" id="kequip" hidden>${field(L('Số lượng có sẵn'), 'stock', p?.stock || '', 'inputmode="numeric" maxlength="4" placeholder="1"')}</div><p class="mut">${L('Phòng: khách chọn giờ trống. Thiết bị (TV, máy chiếu): khách thuê kèm khi đặt phòng, hết số lượng thì giờ đó báo hết.')}</p>
    ${wide(`<label class="f"><span>${L('Mô tả')}</span><textarea name="descr" rows="4" maxlength="600" placeholder="${L('Ví dụ: 8 chỗ ngồi, có TV, bảng trắng, máy lạnh')}">${esc(p?.descr || '')}</textarea></label>`)}
    
    ${chips(L('Có ở cửa hàng'), 'shops', shops.map((s) => [s.id, esc(s.name)]), on)}${check(L('Khách đặt online được. Tắt thì khách vẫn thấy, nhưng phải gọi quán để đặt'), 'sale', p ? p.sale : true)}<p class="mut" id="mnote" hidden>${L('Phòng cho thuê tháng: bật ô trên để hiện "đang trống, cho thuê" trên trang Đặt phòng khi chưa có người thuê; có hợp đồng rồi thì tự ẩn. Thu tiền hàng tháng ở mục Thuê tháng.')}</p>`),
    buttons: [...(p ? [{ label: L('Xoá'), cls: 'bad', act: async () => { if (!confirm(L('Xoá dịch vụ {0}? Các đơn đã đặt vẫn còn.', p.name))) return; await api('DELETE', '/items/' + p.id); pop.close(); toast(L('Đã xoá')); reload(); } }] : []), { label: L('Lưu'), cls: 'main', act: async () => {
      const m = pop.main, name = val(m, 'name'), price = parseMoney(val(m, 'price')), at = picked(m, 'shops'); let cat = val(m, 'cat');
      if (!name) throw new Error(L('Nhập tên')); if (!price) throw new Error(L('Nhập giá')); if (!at.length) throw new Error(L('Chọn ít nhất một cửa hàng'));
      if (cat === '+') { const t = val(m, 'ncat'); if (!t) throw new Error(L('Nhập tên nhóm mới')); const same = cats.find((c) => c.name.toLowerCase() === t.toLowerCase()); cat = same?.id || uid(); if (!same) await api('PUT', '/cats/' + cat, { name: t, tem: false, vat: '', service: true }); }
      const all = at.length === shops.length && !(p && Object.keys(p.sold || {}).length && on.length === at.length); // chọn hết: quán mở sau này cũng có
      await api('PUT', '/items/' + (p?.id || uid()), { name, cat, price, descr: val(m, 'descr'), people: val(m, 'kind') === 'room' ? Number(val(m, 'people') || 0) : 0, area: val(m, 'kind') === 'room' ? val(m, 'area') : 0, stock: val(m, 'kind') === 'equip' ? Number(val(m, 'stock') || 1) : 0, sizes: [], tops: p?.tops || [], combo: [], unit: val(m, 'unit'), sale: val(m, 'sale'), sold: all ? {} : Object.fromEntries(at.map((s) => [s, p?.sold?.[s]?.length ? p.sold[s] : ['*']])), ...(photo() === undefined ? {} : { photo: photo() }) });
      pop.close(); toast(L('Đã lưu')); reload();
    } }] });
  const photo = picWire(pop.main, p?.pic ? picUrl(p) : '', 800, 600); chipTaps(pop.main); $('.ipic', pop.main).classList.add('wide');
  const kindSync = () => { const k = val(pop.main, 'kind'); $('#kroom', pop.main).hidden = k !== 'room'; $('#karea', pop.main).hidden = k !== 'room'; $('#kequip', pop.main).hidden = k !== 'equip'; }; $('[name=kind]', pop.main).addEventListener('change', kindSync); kindSync(); const unitSync = () => { $('#mnote', pop.main).hidden = val(pop.main, 'unit') !== 'month'; }; $('[name=unit]', pop.main).addEventListener('change', unitSync); unitSync(); // sức chứa cho phòng, số lượng cho thiết bị
  const c = $('[name=cat]', pop.main); (c.onchange = () => { $('#ncat', pop.main).hidden = c.value !== '+'; })();
}
// Quản lý đặt giúp khách gọi điện: một đơn chọn được nhiều phòng, nhiều TV cùng giờ. Khách tới quán trả ở quầy
// svcPop (form đặt phòng) nằm ở gam.js, dùng chung Admin và Cashier

Object.assign(EN, { 'Lịch sử đặt phòng': 'Booking history', 'Chưa có đặt phòng nào trong tháng': 'No bookings this month', 'Đồ ăn, uống': 'Food & drinks', 'Đặt phòng, cho thuê': 'Bookings & rentals', 'Mỗi tháng (cho thuê dài hạn)': 'Per month (long-term lease)', 'Thuê tháng': 'Monthly leases', 'Phòng': 'Room', 'Bên thuê': 'Tenant', 'Tiền thuê/tháng': 'Rent/month', 'Đến': 'Until', 'Ngày thu': 'Bill day', 'Không hạn': 'Open-ended', 'mùng {0}': 'day {0}', 'Đã hết hạn': 'Expired', 'Đã thu tháng {0}': 'Paid {0}', 'Chưa thu tháng {0}': 'Unpaid {0}', 'Thu tiền tháng {0}': 'Collect {0}', 'Thêm hợp đồng': 'Add lease', 'Hợp đồng thuê': 'Lease', 'Thêm hợp đồng thuê': 'Add lease', 'Thu tiền thuê · {0}': 'Collect rent · {0}', 'Tháng': 'Month', 'Nhận tiền bằng': 'Received by', 'Ghi nhận': 'Record', 'Đã ghi nhận tiền thuê tháng {0}': 'Rent for {0} recorded', 'Cửa hàng / toà nhà': 'Store / building', 'Tiền thuê mỗi tháng': 'Monthly rent', 'Thu tiền ngày (1–28)': 'Bill day (1–28)', 'Đến ngày (bỏ trống nếu không hạn)': 'End date (blank if open-ended)', 'Hoá đơn công ty (nếu bên thuê lấy hoá đơn)': 'Company invoice (if the tenant needs one)', 'Kết thúc hợp đồng': 'End lease', 'Kết thúc hợp đồng với {0}? Bill đã ghi vẫn còn.': 'End the lease with {0}? Recorded bills stay.', 'Đã kết thúc': 'Ended', 'Chưa có phòng Tính theo Mỗi tháng. Tạo ở Sản phẩm › Cho thuê trước.': 'No room charged per month yet. Create one in Manage rooms first.', 'Chưa có hợp đồng thuê. Tạo phòng Tính theo Mỗi tháng ở Sản phẩm › Cho thuê, rồi bấm Thêm hợp đồng.': 'No leases yet. Create a per-month room in Manage rooms, then Add lease.', 'Phòng, tầng cho thuê dài hạn. Mỗi tháng bấm Thu tiền khi bên thuê đã chuyển khoản: hệ thống ghi một bill kênh Cho thuê tháng, tách VAT, gửi hoá đơn điện tử nếu có mã số thuế.': 'Rooms or floors leased long-term. Each month press Collect once the tenant has paid: one bill on the Monthly lease channel, VAT split, e-invoice sent if a tax code is set.', 'Hoá đơn điện tử sẽ gửi cho {0}.': 'An e-invoice will go to {0}.', 'Hợp đồng chưa có mã số thuế nên không xuất hoá đơn công ty.': 'No tax code on this lease, so no company invoice.', 'Phòng cho thuê tháng: bật ô trên để hiện "đang trống, cho thuê" trên trang Đặt phòng khi chưa có người thuê; có hợp đồng rồi thì tự ẩn. Thu tiền hàng tháng ở mục Thuê tháng.': 'Monthly room: tick the box above to show "vacant, for lease" on the booking page while empty; it hides once a lease exists. Collect rent under Monthly leases.', 'Cho thuê tháng': 'Monthly lease' });
Object.assign(EN, { 'Diện tích (m²)': 'Area (m²)', '{0} m²': '{0} m²', 'Giá thực thu (đ)': 'Actual price (đ)', 'Theo niêm yết': 'List price', 'Lý do giảm (nếu thu thấp hơn niêm yết)': 'Discount reason (if below list price)', 'Để trống là thu đúng giá niêm yết. Gõ số thấp hơn thì phần chênh ghi thành giảm giá trên bill, Gross vẫn theo niêm yết. Chương trình bên Marketing › Cho thuê vẫn tự áp khi thu tiền.': 'Blank = list price. A lower number records the gap as a discount on the bill; gross stays at list price. Marketing › Rentals promotions still apply at payment.', 'Nhập lý do giảm': 'Enter a discount reason', 'giảm {0}': 'off {0}', 'Phòng, thiết bị (chọn được nhiều)': 'Rooms, equipment (pick several)' });
Object.assign(EN, { '{0} phòng, thiết bị': '{0} rooms, equipment' });
Object.assign(EN, { 'Tình trạng': 'Status', 'Đang thuê': 'Tenant', 'Đang trống': 'Available' });
Object.assign(EN, { 'Thuê theo giờ': 'Hourly', 'Thuê theo tháng': 'Monthly', 'Thêm hợp đồng': 'Add lease', 'Đang cho thuê': 'Leased', '{0} phòng trống': '{0} vacant', 'theo hợp đồng': 'per contracts', '{0}/{1} hợp đồng': '{0}/{1} leases' });
Object.assign(EN, { 'Bên thuê · {0}': 'Tenant · {0}', 'Bill tiền thuê': 'Rent bills', 'Chưa thu tháng nào': 'No rent collected yet', 'Sửa hợp đồng': 'Edit lease', 'Thời hạn': 'Term', 'Chưa có MST': 'No tax code', 'Email nhận hoá đơn': 'Invoice email', 'Chờ gửi': 'Queued', 'Đã có số': 'Issued' });
Object.assign(EN, { 'Giao dịch': 'Transactions', 'Thuê giờ': 'Hourly', 'Thuê tháng': 'Monthly', '{0} thuê tháng': '{0} monthly', 'Phòng, thiết bị': 'Rooms, equipment', 'Chưa có đặt phòng nào trong tháng': 'No transactions this month', 'Đang tải…': 'Loading…' });
