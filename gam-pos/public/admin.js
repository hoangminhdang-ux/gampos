// Workspace Admin: quản lý và báo cáo
let user, tab = addr().split('/')[1], D; // tab nằm trong địa chỉ nên tải lại trang vẫn đúng chỗ
const BANKS = [['', 'Chọn ngân hàng'], ['970436', 'Vietcombank'], ['970407', 'Techcombank'], ['970422', 'MB Bank'], ['970416', 'ACB'], ['970415', 'VietinBank'], ['970418', 'BIDV'], ['970405', 'Agribank'], ['970432', 'VPBank'], ['970423', 'TPBank'], ['970403', 'Sacombank'], ['970441', 'VIB'], ['970437', 'HDBank'], ['970448', 'OCB'], ['970443', 'SHB'], ['970426', 'MSB']];
// Menu trái hai cấp: [mã mục, tên mục, { mã trang: [tên, quyền cần có, hàm vẽ, ô số đếm] }]. Mục đang mở thì hiện các trang bên trong. Mục nào không có quyền trang nào thì ẩn.
Object.assign(EN, { 'Cả phần đặt phòng': 'All booking lines', 'Mọi hàng của đối tác': 'All goods of this partner', 'Khuyến mãi': 'Promotions', 'Có số bàn thì Cashier có thêm tab Bàn: gọi tại bàn, gửi bếp dần, bill treo ở bàn tới khi khách tính tiền.': 'With a table count, Cashier gets a Tables tab: order at the table, send to the kitchen as you go, the bill stays on the table until the guest pays.', 'Link ngân hàng để thu ngân xem tiền vào': 'Bank link for cashiers to check incoming money', 'Áp dụng cho': 'Applies to', 'Tất cả món': 'All items', 'Theo nhóm món': 'By category', 'Chọn món': 'Choose items', 'Số bàn (0 là không chọn bàn)': 'Tables (0 means no table picking)', 'Hiện ở Cashier khi chọn kênh. Tự cắt vuông ở giữa.': 'Shown on Cashier when picking the channel. Cropped square from the centre.', 'Phí sàn (%) từng cửa hàng': 'App fee (%) per store', 'Không cần nhập mã đơn': 'Order code not needed', 'Báo cáo ': 'Reports', 'Thiết lập ': 'Settings', 'Nhân sự ': 'People', 'Công ty  ': 'Companies' });
const staffPage = (f) => () => { ST = tab; WK ||= monday(day()); WW ||= monday(day()); MO ||= day().slice(0, 7); RM ||= day().slice(0, 7); f(); };
const MENU = [
  ['dash', 'Tổng quan ', { dash: ['Tổng quan ', ['report', 'money', 'staff'], () => vToday()] }],
  ['sales', 'Bán hàng  ', { orders: ['Đơn hàng', ['orders', 'report'], () => vOrders()], svc: ['Đặt phòng', ['orders', 'report', 'menu'], () => vSvc()], refunds: ['Hoàn và huỷ', ['report'], () => vRefunds()], pays: ['Thanh toán  ', ['report'], () => vPays()], einv: ['Hoá đơn ĐT', ['orders', 'report', 'money', 'einv'], () => vEinv()], tills: ['Kết ca', ['money'], () => vTills()] }],
  ['mkt', 'Marketing', { promo: ['F&B', ['promo'], () => { PMT = 'food'; vPromo(); }], promo2: ['Cho thuê', ['promo'], () => { PMT = 'space'; vPromo(); }], codes: ['Mã giảm giá', ['promo', 'report'], () => vCodes()] }], // khuyến mãi hàng ký gửi nằm trong trang từng đối tác
  ['crm', 'Khách hàng ', { clients: ['Cá nhân', ['clients'], () => vClients()], buyers: ['Công ty', ['clients'], () => vBuyers()] }],
  ['menu', 'Sản phẩm', { menu: ['F&B', ['menu'], () => vItems('food')], tops: ['Topping', ['menu'], () => vTop()], recipes: ['Công thức', ['menu', 'recipe', 'cost', 'price'], () => vRcp()], optfx: ['Option & kho', ['menu', 'recipe'], () => vOptFx()], rd: ['R&D', ['menu', 'recipe'], () => vRd()], space: ['Cho thuê', ['menu'], () => { PT = 'space'; vSpace(); }] }],
  ['stock', 'Kho hàng', { stock: ['Tồn kho', ['stock', 'count', 'loss'], () => vStock2()], docs: ['Phiếu kho', ['stock', 'purchase', 'loss'], () => vDocs()], counts: ['Kiểm kê', ['count', 'adjust', 'loss'], () => vCounts()], ledger: ['Sổ kho', ['stock', 'loss'], () => vLedger()], out: ['Nhập xuất', ['stock', 'cost'], () => vOut()], xfers: ['Chuyển kho', ['stock', 'purchase', 'transfer_fix'], () => vXfers()], prods: ['Sản xuất', ['stock'], () => vProds()], ings: ['Nguyên liệu ', ['stock', 'catalog', 'recipe'], () => vIngs()] }],
  ['buy', 'Mua hàng', { prs: ['Yêu cầu', ['stock'], () => vPrs()], buys: ['Đơn đặt', ['stock', 'money'], () => vBuys()], grns: ['Phiếu nhập', ['stock', 'money'], () => vGrns()], invs: ['Hoá đơn ', ['money'], () => vInvoices()], rets: ['Trả hàng', ['stock', 'money'], () => vRets()], prices: ['Giá nguyên liệu', ['price', 'cost'], () => vPrices()], sups: ['Nhà cung cấp', ['stock'], () => vSups()] }],
  ['hr', 'Nhân sự ', { staff: ['Đội ngũ', ['staff'], staffPage(() => vTeam())], shift: ['Lịch ca', ['staff'], staffPage(() => (RV === 'staff' ? vRoster() : vWeek())), 'wn'], cas: ['Ca của quán', ['staff'], staffPage(() => vCas())], clock: ['Chấm công', ['staff'], staffPage(() => vClock())], ot: ['Tăng ca', ['staff'], staffPage(() => vOt()), 'on'], ask: ['Yêu cầu', ['staff'], staffPage(() => vAsk()), 'an'], rate: ['Đánh giá', ['staff'], staffPage(() => vRate()), 'rn'], hpay: ['Lương', ['pay'], staffPage(() => vHpay())], news: ['Thông báo', ['staff'], staffPage(() => vNews())], pos: ['Vị trí', ['owner'], staffPage(() => vPos())], pin: ['Mã PIN', ['owner'], staffPage(() => vPin())] }],
  ['asset', 'Tài sản', { assets: ['Tài sản', ['settings', 'money', 'stock'], () => vGear()] }],
  ['spend', 'Chi tiêu', { spend: ['Tổng quan', ['money'], () => vSpend()], sowe: ['Mua hàng', ['stock', 'money'], () => vSupMoney()], spay: ['Lương', ['pay'], staffPage(() => vPay())], sexp: ['Chi phí vận hành', ['money'], () => vExpenses('ga')], sads: ['Quảng cáo', ['money'], () => vExpenses('ads')] }],
  ['fin', 'Tài chính', { pnl: ['P&L', ['money'], () => vPnl()], cash: ['Dòng tiền', ['money'], () => vCash()], tax: ['VAT', ['money'], () => vTax()], cit: ['Thuế TNDN', ['money'], () => vCit()], mfee: ['Phí quản lý', ['money'], () => vFees()] }],
  ['ptn', 'Đối tác', { partners: ['Đối tác', ['menu'], () => vPartners()] }], // đối tác ký gửi bán chung trong quán: công ty riêng, hàng riêng, chia doanh thu
  ['set', 'Thiết lập ', { stores: ['Cửa hàng', ['settings'], () => vStoreList()], channels: ['Kênh bán', ['settings'], () => vChannels()], companies: ['Công ty  ', ['settings'], () => vCompanies()], brands: ['Thương hiệu ', ['settings'], () => vBrands()], depots: ['Kho', ['settings'], () => vDepots()], roles: ['Phân quyền', ['owner'], staffPage(() => vRoles())], audit: ['Nhật ký', ['owner'], () => vAudit()], mepos: ['MePOS', ['owner'], () => vMepos()] }],
  ['help', 'Hướng dẫn', { help: ['Hướng dẫn sử dụng', [], () => vHelp()] }], // ai cũng xem được; nút ? góc phải mỗi trang mở đúng bài
];
// Biểu tượng nét mảnh cho từng mục menu trái
const MICON = {
  dash: '<rect x="3.5" y="3.5" width="7" height="7" rx="1.5"/><rect x="13.5" y="3.5" width="7" height="7" rx="1.5"/><rect x="3.5" y="13.5" width="7" height="7" rx="1.5"/><rect x="13.5" y="13.5" width="7" height="7" rx="1.5"/>',
  sales: '<path d="M6 3h12v18l-3-2-3 2-3-2-3 2z"/><path d="M9 8h6M9 12h6"/>',
  mkt: '<path d="M4 10v4h3l6 4V6L7 10z"/><path d="M16.500 9a4 4 0 0 1 0 6"/>',
  crm: '<circle cx="9" cy="8" r="3.500"/><path d="M3 20a6 6 0 0 1 12 0"/><path d="M16 4.600a3.500 3.500 0 0 1 0 6.800M18 14.200A6 6 0 0 1 21 19.500"/>',
  menu: '<path d="M5 9h11v5a5 5 0 0 1-5 5h-1a5 5 0 0 1-5-5z"/><path d="M16 10h1.500a2.500 2.500 0 0 1 0 5H16"/><path d="M8 3.500v2M11 3.500v2"/>',
  stock: '<path d="M12 3l8 4.500v9L12 21l-8-4.500v-9z"/><path d="M4 7.500l8 4.500 8-4.500M12 12v9"/>',
  buy: '<circle cx="9" cy="20" r="1.300"/><circle cx="18" cy="20" r="1.300"/><path d="M3 4h2l2.400 11h11.100L21 7H6.300"/>',
  hr: '<rect x="4" y="5" width="16" height="15" rx="2"/><circle cx="12" cy="11" r="2.500"/><path d="M8 17a4 4 0 0 1 8 0M9 3v3M15 3v3"/>',
  fin: '<path d="M4 7h14a2 2 0 0 1 2 2v9a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2h11"/><circle cx="16" cy="13.500" r="1.200"/>',
  spend: '<path d="M12 4v16M8 8.5c0-1.400 1.800-2.500 4-2.500s4 1.100 4 2.500-1.800 2.500-4 2.500-4 1.100-4 2.500 1.800 2.500 4 2.500 4-1.100 4-2.500"/>',
  ptn: '<path d="M8 11l3 3 5-5"/><rect x="3" y="4" width="18" height="16" rx="3"/>',
  asset: '<rect x="3" y="8" width="18" height="12" rx="2"/><path d="M9 8V5.500A1.500 1.500 0 0 1 10.500 4h3A1.500 1.500 0 0 1 15 5.500V8M3 13h18M10 13v2.500M14 13v2.500"/>',
  help: '<circle cx="12" cy="12" r="9"/><path d="M9.500 9.500a2.500 2.500 0 1 1 3.500 2.300c-.700.400-1 .900-1 1.700"/><circle cx="12" cy="17" r=".600"/>',
  set: '<circle cx="12" cy="12" r="3"/><path d="M12 2.500v2.500M12 19v2.500M2.500 12H5M19 12h2.500M5.300 5.300l1.800 1.800M16.900 16.900l1.800 1.800M5.300 18.700l1.800-1.800M16.900 7.100l1.800-1.800"/>',
};
const TABS = Object.assign({}, ...MENU.map(([, , l]) => l)), SECT = Object.fromEntries(MENU.flatMap(([g, , l]) => Object.keys(l).map((k) => [k, g]))), seeSect = (g) => user.role === 'owner' || !user.menus || user.menus.includes(g), // vai trò chỉ thấy các mục được tick ở Thiết lập › Phân quyền (menus null: mọi mục mà quyền cho phép)
  OWN = ['dash', 'live', 'orders', 'clients', 'promo', 'promo2', 'report']; // OWN: trang tự vẽ cả #v, các trang khác chỉ cần ô #sv
const ptypeOf = (c) => c?.ptype || (c?.service ? 'space' : 'food'), PTYPE_NAME = { food: 'F&B', space: 'Cho thuê', partner: 'Hàng ký gửi' };
const sellSpace = () => D.stores.some((s) => s.active && (s.booking || s.lease) && inCo(s)) /* theo công ty đang chọn: công ty không có quán cho thuê thì ẩn Đặt phòng */, sellPartner = () => D.stores.some((s) => s.active && s.partner); // Products hiện Cho thuê / Hàng ký gửi khi có ít nhất một quán bật
const mayOpen = (k) => (k === 'help' ? true : !seeSect(SECT[k]) ? false : k === 'promo2' && !sellSpace() ? false : k === 'svc' && !sellSpace() ? false : k === 'space' && !sellSpace() ? false : SECT[k] === 'ptn' && !sellPartner() ? false : TABS[k][1][0] === 'owner' ? user.role === 'owner' : can(user, ...TABS[k][1])), LAST = {}; // Đặt phòng chỉ hiện khi có quán bật Bookings // LAST: trang mở gần nhất của mỗi mục
const reload = async () => { const [m, s] = await (window.BOOT || adminData(user)); window.BOOT = null; D = Object.assign(m, s); BRANDS = D.brands || []; draw(); svcFill?.(); };
// Cấp công ty, trên cấp cửa hàng. Áp dụng cho Realtime, Báo cáo, Đơn hàng, Nhân viên và Cửa hàng. Người thuộc một công ty thì luôn ở công ty đó.
let CO = store.get('co') || '';
// Một người có thể thuộc nhiều công ty: company là danh sách mã cách nhau bằng dấu phẩy. myCos: các công ty người đang đăng nhập được xem, trống là tất cả
const cosOf = (x) => (x?.company ? String(x.company).split(',').filter(Boolean) : []), myCos = () => (user.role === 'owner' ? [] : cosOf(user));
const coOf = () => CO || (myCos().length === 1 ? myCos()[0] : '');
const inCo = (x) => { const c = coOf(), l = cosOf(x); return c ? l.includes(c) : !myCos().length || l.some((v) => myCos().includes(v)); };
const coNames = (x) => cosOf(x).map((c) => byId(D.cos, c)?.name).filter(Boolean).join(', ');
const coStores = () => D.stores.filter((s) => inCo(s) && (!s.depot || STOCK_TABS.has(tab))), noCo = ['cats', 'tops', 'recipes', 'optfx', 'ings', 'channels', 'companies', 'audit', 'pos', 'roles', 'sups', 'mepos', 'einv']; // trang không chia theo công ty
// Ô cửa hàng dùng chung: đứng đầu mọi trang có dữ liệu và là bộ lọc đầu tiên. SH: cửa hàng đang chọn, giữ nguyên khi đổi trang, '' là tất cả.
// rows: [{ id, name, n: chữ nhỏ bên phải, big: số lớn, title: tên số lớn (nếu có thì số nằm bên phải), lines: [[tên, số lượng, giá trị]] }]
let SH = '', DRAW_G = '';
const STOCK_TABS = new Set([...Object.keys(MENU.find(([k]) => k === 'stock')[2]), ...Object.keys(MENU.find(([k]) => k === 'buy')[2]), 'stores', 'depots', 'sexp', 'sads', 'spend']), myStores = () => coStores().filter((s) => user.role === 'owner' || !user.store || s.id === user.store); // kho tổng chỉ hiện ở Kho hàng, Mua hàng, Cửa hàng, Chi phí
const pickedStore = () => { if (SH && !byId(myStores(), SH)) SH = ''; return SH; };
const atStore = (x) => inCo(x) && (!SH || x.store === SH);
const storeQuery = () => pickedStore() || (coOf() ? coStores().map((s) => s.id).join(',') || 'store-khong-co' : '');
// Bảng dùng chung cho mọi trang có dữ liệu. cols: [tên cột, kiểu]. Kiểu: k cột chính, n số canh phải, v giá trị chính (điện thoại: bên phải), p ảnh, a nút bấm, lo ẩn khi màn hình hẹp, w chữ dài.
// rows: { attr, off, on, c: [ô HTML] } hoặc { head: HTML } là dòng tên nhóm. Dòng có attr thì bấm được, sự kiện gắn vào attr như trước. Điện thoại tự xếp thành dòng.
// Nhóm thu gọn được: dòng tiêu đề có fold (khoá nhớ trạng thái) thì có nút ▾, bấm để ẩn/hiện các dòng bên dưới tới tiêu đề kế tiếp
const FOLD = new Set();
const foldSec = (k, head, body, stats = [], cls = '') => `<section class="fsec ${cls}" data-fs="${esc(k)}"><div class="fsh" data-fsh="${esc(k)}">${head}${stats.length ? `<span class="fsk">${stats.map(([t, v]) => `<span>${t} <b>${v}</b></span>`).join('<i>·</i>')}</span>` : ''}${foldBtn(k)}</div><div class="fsb" ${FOLD.has(k) ? 'hidden' : ''}>${body}</div></section>`; // gập lại còn một dòng: tiêu đề, các số liệu, mũi tên; bấm cả dòng để gập/mở // khối gập/mở: dòng đầu luôn hiện (tóm tắt), phần dưới bấm mũi tên mới đổ ra; FOLD.add(k) trước khi vẽ thì mặc định gập
const foldBtn = (k, kids = false) => `<button class="fold" data-fold="${esc(k)}" ${kids ? 'data-kids="1"' : ''} aria-expanded="${!FOLD.has(k)}" aria-label="${L('Thu gọn / mở rộng')}"><svg viewBox="0 0 12 8" aria-hidden="true"><path d="M1.500 1.500L6 6l4.500-4.500"/></svg></button>`;
document.addEventListener('click', (e) => { let b = e.target.closest('[data-fold]'); if (!b && e.target.closest('[data-fsh]') && !e.target.closest('button, a, select, input')) b = e.target.closest('[data-fsh]').parentElement.querySelector('[data-fold]'); if (!b && e.target.closest('tr[data-fr]') && !e.target.closest('button:not(.tk), a, select, input')) b = e.target.closest('tr[data-fr]').querySelector('[data-fold]'); /* bấm cả dòng, kể cả tên khoản (button.tk) */ if (!b) return; e.stopPropagation(); const k = b.dataset.fold, shut = !FOLD.has(k); shut ? FOLD.add(k) : FOLD.delete(k); b.ariaExpanded = String(!shut); const sec = b.closest('.fsec'); if (sec && !b.closest('tr')) { sec.querySelector(':scope > .fsb').hidden = shut; return; } if (b.dataset.kids) { const tb = b.closest('table'), row = b.closest('tr'); if (!shut) for (const o of tb.querySelectorAll('tr[data-fr] [data-fold][data-kids]')) { const ok = o.dataset.fold, orow = o.closest('tr'); if (ok !== k && !FOLD.has(ok) && (orow.dataset.anc || '') === (row.dataset.anc || '')) { FOLD.add(ok); o.ariaExpanded = 'false'; } } /* mở nhóm này thì các nhóm cùng cấp tự gập */ tb.querySelectorAll('tr[data-anc]').forEach((r) => (r.hidden = r.dataset.anc.split(' ').some((a) => FOLD.has(a)))); return; } /* gập nhiều cấp: con cháu hiện khi mọi tổ tiên đều mở */ for (let r = b.closest('tr').nextElementSibling; r && !r.classList.contains('hd'); r = r.nextElementSibling) r.hidden = shut; }, true); // data-kids: chỉ gập các dòng con (data-pf) của dòng đó, dùng cho P&L
// Mọi ô chọn trong Admin dùng ô chọn chung (fancySelects), kể cả ô vẽ sau và trong popup
// Nút thêm mới trong Admin (chữ bắt đầu bằng Thêm / Add) tự có dấu + phía trước để dễ nhận ra, kể cả nút trong popup
const plusAdd = () => { if (!$('.adm')) return; document.querySelectorAll('button:not([data-pl])').forEach((b) => { b.dataset.pl = ''; const t = b.firstChild; if (t?.nodeType === 3 && /^\s*(Thêm|Add)(\s|$)/.test(t.textContent)) b.insertAdjacentHTML('afterbegin', '<span class="pls" aria-hidden="true">+</span>'); }); };
new MutationObserver(() => { fancySelects(); plusAdd(); }).observe(document.body, { childList: true, subtree: true });
// Bảng dài phân trang: mọi dòng vẫn vẽ (để nút, data-* vẫn chạy), dòng ngoài trang đang xem thì ẩn (data-pg); thanh trang .pgr nằm cuối .tb, căn phải, chọn 10/15/20/25 dòng mỗi trang (nhớ trong máy). Bảng có nhóm (head) hay có Xem thêm (hide) thì không phân trang
const PGS = [10, 15, 20, 25], pgSize = () => (PGS.includes(+store.get('pg')) ? +store.get('pg') : 15);
const pager = (n, cur = 1) => { const sz = pgSize(), last = Math.ceil(n / sz); if (n <= PGS[0]) return ''; const ps = [...new Set([1, 2, cur - 1, cur, cur + 1, last - 1, last].filter((p) => p >= 1 && p <= last))].sort((a, b) => a - b), bits = []; ps.forEach((p, i) => { if (i && p - ps[i - 1] > 1) bits.push('<i>…</i>'); bits.push(`<button type="button" data-p="${p}" class="${p === cur ? 'on' : ''}">${p}</button>`); }); return `<nav class="pgr" data-n="${n}" data-cur="${cur}"><span class="mut">${L('{0}–{1} / {2}', (cur - 1) * sz + 1, Math.min(n, cur * sz), n)}</span><select class="pgs" aria-label="${L('Dòng mỗi trang')}">${PGS.map((k) => `<option value="${k}" ${k === sz ? 'selected' : ''}>${k} / ${L('trang')}</option>`).join('')}</select>${last > 1 ? `<button type="button" data-p="${cur - 1}" ${cur === 1 ? 'disabled' : ''} aria-label="${L('Trang trước')}">‹</button>${bits.join('')}<button type="button" data-p="${cur + 1}" ${cur === last ? 'disabled' : ''} aria-label="${L('Trang sau')}">›</button>` : ''}</nav>`; };
const pageTo = (tb, p) => { if (tb.turn) return tb.turn(p); const sz = pgSize(); let i = 0; tb.querySelectorAll('tr[data-pg]').forEach((r) => { const pg = Math.floor(i++ / sz) + 1; r.dataset.pg = pg; r.hidden = pg !== p; }); const nav = $('.pgr', tb); nav.outerHTML = pager(+nav.dataset.n, p); };
document.addEventListener('click', (e) => { const b = e.target.closest('.pgr button'); if (!b || b.disabled) return; const tb = b.closest('.tb'); pageTo(tb, +b.dataset.p); tb.scrollIntoView({ block: 'nearest' }); });
document.addEventListener('change', (e) => { const s = e.target.closest('.pgr .pgs'); if (!s) return; store.set('pg', +s.value); pageTo(s.closest('.tb'), 1); });
// Bảng trên điện thoại (mc): mỗi dòng chỉ còn tên (mk), số chính bên phải (mv) và 2 ô phụ (ms). Còn lại (mh) nằm trong popup của dòng; dòng không có popup thì bấm để mở ngay tại chỗ, nút bấm cũng nằm trong đó.
// Chọn cột theo tiêu đề, dùng chung cho mọi bảng; gắn sẵn lớp ma thì ô nút luôn hiện
const mobCols = (cols) => {
  const T = cols.map(([t]) => String(t).replace(/<[^>]*>/g, '').trim()), C = cols.map(([, c = '']) => c.split(/\s+/)), has = (i, ...k) => k.some((x) => C[i].includes(x)), rank = (l, t) => l.findIndex((x) => L(x).trim() === t || x.trim() === t), R = cols.map(() => 'mh');
  const at = (f) => cols.findIndex((_, i) => R[i] === 'mh' && f(i)), shop = (i) => has(i, 'n') && D?.stores?.some((s) => s.name === T[i]);
  let k = at((i) => has(i, 'k')); if (k < 0) k = 0; R[k] = 'mk'; cols.forEach((_, i) => { if (has(i, 'p')) R[i] = 'mp'; else if (i !== k && (has(i, 'a') || !T[i])) R[i] = has(i, 'ma') ? 'ma' : 'mb'; });
  const shops = cols.map((_, i) => i).filter((i) => i !== k && shop(i));
  const val = ['Cuối kỳ', 'Số lượng', 'Giá / đơn vị kho', 'Giá vốn', 'Giá', 'Số tiền', 'Xin', 'Phí sàn'], st = ['Trạng thái', 'Tình trạng'];
  let v = at((i) => has(i, 'v')); if (v < 0 && shops.length === 1) v = shops[0]; if (v < 0) v = at((i) => has(i, 'b') && has(i, 'n')); for (const x of val) if (v < 0 && !shops.length) v = at((i) => has(i, 'n') && rank([x], T[i]) === 0); if (v < 0) v = at((i) => rank(st, T[i]) >= 0); if (v >= 0) R[v] = 'mv';
  if (shops.length > 1) shops.forEach((i) => (R[i] = 'ms'));
  else { const pri = [['Trạng thái', 'Tình trạng', 'Đối tượng'], ['Mức giảm'], ['Kênh bán ', 'Cửa hàng ', 'Cửa hàng', 'Hạn trả'], ['Ngày ', 'Ngày', 'Ngày giờ', 'Giờ']], pr = (i) => { const r = pri.findIndex((l) => rank(l, T[i]) >= 0); return r < 0 ? 5 : r; }; const l = cols.map((_, i) => i).filter((i) => R[i] === 'mh' && !has(i, 'n', 'lo') && (pr(i) < 5 || !has(i, 'w', 'w2'))).sort((a, b) => pr(a) - pr(b) || a - b); l.slice(0, l.length && pr(l[0]) === 0 ? 3 : 2).forEach((i) => (R[i] = 'ms')); }
  return R;
};
document.addEventListener('click', (e) => { const tr = e.target.closest?.('.tb.mc tr.xr'); if (!tr || e.target.closest('button:not(.tk), a, input, select, label')) return; if (getComputedStyle(tr).display === 'flex') tr.classList.toggle('xo'); }); // chỉ khi bảng đang ở dạng dòng gọn
const grid = (cols, rows, empty = L('Chưa có dữ liệu'), cls = '', srv = null) => { let shut = false; const PG = pgSize(), paged = !srv && rows.length > PGS[0] && !/\bnopg\b/.test(cls) && !rows.some((x) => x.head || x.hide); /* nopg: bảng báo cáo cố định (P&L…) không phân trang */ let pi = 0; const small = /\b(sm|og)\b/.test(cls), mc = !/\b(sc|nomc)\b/.test(cls) && (!small || (cols.length > 4 && innerWidth <= 760)), MC = mc ? mobCols(cols) : []; return `<div class="tb ${cls}${mc ? ' mc' : ''}"><table class="gt"><thead><tr>${cols.map(([t, c = '']) => `<th class="${c}">${t}</th>`).join('')}</tr></thead><tbody>${rows.map((x) => (x.head ? ((shut = !!x.fold && FOLD.has(x.fold)), `<tr class="hd${x.fold ? ' fd' : ''}"><td colspan="${cols.length}"><div>${x.fold ? foldBtn(x.fold) : ''}${x.head}</div></td></tr>`) : `<tr ${shut || x.hide || (paged && pi >= PG) ? 'hidden' : ''} ${x.hide ? 'data-xm' : ''} ${paged ? `data-pg="${Math.floor(pi++ / PG) + 1}"` : ''} class="${x.attr ? 'tap' : mc && x.c.some((v, i) => v && /^m[hb]$/.test(MC[i])) ? 'xr' : ''} ${x.off ? 'off' : ''} ${x.on ? 'on' : ''}" ${x.attr || ''}>${x.c.map((v, i) => { const [t, c = ''] = cols[i], k = /\bk\b/.test(c); return `<td class="${c}${mc ? ' ' + (MC[i] === 'ms' && /^\s*–?\s*$/.test(v ?? '') ? 'mh' : MC[i]) : ''}" ${mc ? `data-h="${esc(String(t).replace(/<[^>]*>/g, ''))}"` : ''} ${/\bn\b/.test(c) && !/\bv\b/.test(c) ? `data-l="${esc(String(t).replace(/<[^>]*>/g, ''))}"` : ''}>${k && x.attr ? `<button class="tk">${v}</button>` : v ?? ''}</td>`; }).join('')}</tr>`)).join('') || `<tr class="no"><td colspan="${cols.length}"><div class="empty">${empty}</div></td></tr>`}</tbody></table>${paged ? pager(rows.length) : srv ? pager(srv.n, srv.cur) : ''}</div>`; }; // srv { n, cur }: rows chỉ là một trang do server trả; nơi gọi gắn .tb.turn = (trang) => tải trang đó
const day2 = (t) => new Date(t).toLocaleDateString('vi-VN', { timeZone: 'Asia/Ho_Chi_Minh', day: '2-digit', month: '2-digit', year: 'numeric' }).replace(/-/g, '/');
const pill = (t, c = '') => `<span class="pl ${c}">${t}</span>`;
Object.assign(EN, { 'Cửa hàng ': 'Store', 'Kênh bán ': 'Channel', 'Thanh toán ': 'Payment', 'Công ty ': 'Company', 'Món ': 'Item', 'Bán ở đâu': 'Sold at', 'Đang bán': 'On sale', 'Tạm hết': 'Sold out', 'Trạng thái': 'Status', 'Ảnh': 'Photo', 'Thêm ảnh': 'Add photo', 'Đã lưu ảnh': 'Photo saved', 'Chưa có ảnh ({0})': 'No photo ({0})', 'Lựa chọn': 'Options', 'Kiểu chọn': 'Choose', 'Chọn một': 'One only', 'Chọn nhiều': 'Several', 'Số món dùng': 'Used by', 'Chương trình': 'Program', 'Áp dụng cho': 'Applies to', 'Cả đơn ': 'Whole order', 'Tự áp dụng': 'Automatic', 'Luôn chạy ': 'Always', 'Lần cuối': 'Last order', 'Đơn': 'Orders', 'Tổng chi': 'Total spent', 'Giờ mở cửa ': 'Opening hours', 'Các ca': 'Shifts', 'Món riêng': 'Own items', 'Máy in': 'Printers', 'Bill': 'Bill', 'Tem': 'Label', 'Cách thanh toán': 'How guests pay', 'Chủ tài khoản': 'Account name', 'Không có': 'None' });
// Ô Tổng đứng đầu, chọn sẵn khi chưa chọn cửa hàng. Chỉ có một cửa hàng thì không cần.
// Bảng dài: chỉ hiện N dòng đầu, nút "Xem thêm" mở phần còn lại (dòng ẩn có data-xm, nút .xmb nằm ngay sau bảng)
const moreRows = (rows, n = 10) => rows.map((x, i) => (i < n ? x : { ...x, hide: true })), moreBtn = (rows, n = 10) => (rows.length > n ? `<button type="button" class="xmb">${L('Xem thêm {0}', rows.length - n)}</button>` : '');
document.addEventListener('click', (e) => { const b = e.target.closest('.xmb'); if (!b) return; const tb = b.previousElementSibling, open = b.dataset.on === '1'; tb.querySelectorAll('tr[data-xm]').forEach((r) => (r.hidden = open)); b.dataset.on = open ? '' : '1'; b.textContent = open ? L('Xem thêm {0}', tb.querySelectorAll('tr[data-xm]').length) : L('Thu gọn'); });
// Biểu đồ tỷ trọng cạnh bảng: ≤8 phần thì vẽ tròn (donut) + chú thích, nhiều hơn thì thanh ngang 10 phần đầu + Khác. list: [[tên, giá trị]]
const SHARE_C = ['#1d5fa8', '#5b9bd5', '#f0a02a', '#2e9e6b', '#c0504d', '#8064a2', '#4bacc6', '#a3a8b1', '#d4a017', '#6b7a8f', '#9bbb59'];
const shareChart = (list) => {
  const l = list.filter(([, v]) => v > 0), all = l.reduce((t, [, v]) => t + v, 0); if (!all || l.length < 2) return '';
  const pc = (v) => pct2((v * 100) / all);
  if (l.length <= 8) {
    let a = -Math.PI / 2; const R = 48, r = 30, arc = l.map(([n, v], i) => { const b = a + (v / all) * 2 * Math.PI, big = b - a > Math.PI ? 1 : 0, P = (t, k) => `${(60 + k * Math.cos(t)).toFixed(2)} ${(60 + k * Math.sin(t)).toFixed(2)}`, d = l.length === 1 ? '' : `M${P(a, R)}A${R} ${R} 0 ${big} 1 ${P(b, R)}L${P(b, r)}A${r} ${r} 0 ${big} 0 ${P(a, r)}Z`; a = b; return `<path d="${d}" fill="${SHARE_C[i % SHARE_C.length]}"><title>${esc(n)} · ${pc(v)}</title></path>`; }).join('');
    return `<div class="shc pie"><svg viewBox="0 0 120 120" aria-hidden="true">${l.length === 1 ? `<circle cx="60" cy="60" r="39" fill="none" stroke="${SHARE_C[0]}" stroke-width="18"/>` : arc}</svg><ul>${l.map(([n, v], i) => `<li><i style="background:${SHARE_C[i % SHARE_C.length]}"></i><span>${esc(n)}</span><b class="num">${pc(v)}</b></li>`).join('')}</ul></div>`;
  }
  const top = [...l].sort((x, y) => y[1] - x[1]), head = top.slice(0, 10), rest = top.slice(10).reduce((t, [, v]) => t + v, 0), rows = rest ? [...head, [L('Khác'), rest]] : head, max = Math.max(...rows.map(([, v]) => v));
  return `<div class="shc shbars">${rows.map(([n, v], i) => `<div class="shb"><span>${esc(n)}</span><i><b style="width:${Math.max(2, Math.round((v * 100) / max))}%;background:${i === head.length && rest ? SHARE_C[7] : SHARE_C[0]}"></b></i><em class="num">${pc(v)}</em></div>`).join('')}</div>`;
};
// Biểu đồ cơ cấu Gross: mỗi dòng một thanh 100% chia Net / VAT / Hoa hồng / Giảm giá / Đã hoàn, chú thích % của dòng đầu (Tổng). rows: [{name, parts:[[nhãn, giá trị]]}]
const STACK_C = ['#1d5fa8', '#f0a02a', '#c0504d', '#8064a2', '#a3a8b1'];
const stackChart = (rows) => {
  const l = rows.filter((r) => r.parts.reduce((t, [, v]) => t + v, 0) > 0); if (!l.length) return '';
  const bar = (r) => { const all = r.parts.reduce((t, [, v]) => t + v, 0); return `<div class="stk"><span>${esc(r.name)}</span><i>${r.parts.map(([n, v], i) => (v > 0 ? `<b style="width:${((v * 100) / all).toFixed(2)}%;background:${STACK_C[i % STACK_C.length]}"><title>${esc(n)} · ${pct2((v * 100) / all)}</title></b>` : '')).join('')}</i></div>`; };
  const h = l[0], allH = h.parts.reduce((t, [, v]) => t + v, 0);
  return `<div class="shc stack"><ul>${h.parts.map(([n, v], i) => `<li><i style="background:${STACK_C[i % STACK_C.length]}"></i><span>${esc(n)}</span><b class="num">${pct2((v * 100) / allH)}</b></li>`).join('')}</ul>${l.map(bar).join('')}</div>`;
};
// Tỷ trọng kèm thanh ngang ngay trong ô bảng (dùng cho bảng dài thay vì biểu đồ riêng): % của tổng, thanh so với dòng lớn nhất
const pctBar = (v, all, max) => (all ? `<span class="pcb"><i><b style="width:${Math.max(2, Math.round((v * 100) / (max || all)))}%"></b></i>${pct2((v * 100) / all)}</span>` : '');
// Biểu đồ cột theo thứ tự thời gian (giờ, thứ, ngày, tháng): list [[nhãn, giá trị]]; nhãn thưa khi nhiều cột, rê chuột xem từng cột
const colChart = (list) => {
  const l = list.filter(([, v]) => v != null), n = l.length; if (n < 2) return ''; const max = Math.max(1, ...l.map(([, v]) => v)), W = 320, H = 96, T = 6, B = 16, h = H - T - B, s = W / n, bw = Math.max(2, Math.min(14, s * 0.62)), every = Math.ceil(n / 6);
  const bars = l.map(([t, v], i) => { const bh = (v / max) * h, x = s * (i + 0.5) - bw / 2, y = T + h - bh, r = Math.min(2, bh / 2, bw / 2); return v > 0 ? `<path d="M${x.toFixed(1)} ${T + h}V${(y + r).toFixed(1)}q0 ${-r} ${r} ${-r}h${(bw - 2 * r).toFixed(1)}q${r} 0 ${r} ${r}V${T + h}z"><title>${esc(t)} · ${money(v)}</title></path>` : ''; }).join('');
  const ax = l.map(([t], i) => (i % every === 0 || (i === n - 1 && (n - 1) % every > every / 2) ? `<text x="${(s * (i + 0.5)).toFixed(1)}" y="${H - 3}" text-anchor="middle">${esc(t)}</text>` : '')).join('');
  return `<div class="shc colc"><svg viewBox="0 0 ${W} ${H}" aria-hidden="true"><line x1="0" x2="${W}" y1="${T + h}" y2="${T + h}"/>${bars}${ax}</svg></div>`;
};
const withChart = (table, list, below) => { const c = shareChart(list); return c ? `<div class="shr${below ? ' blw' : ''}"><div class="sht">${table}</div>${c}</div>` : table; };
const withTotal = (total, rows) => (rows.length > 1 ? [{ id: '', name: L('Tổng'), ...total }, ...rows] : rows);
const storeBox = (rows, on = SH) => `<div class="cards">${rows.map((r) => `<button class="card" data-box="${esc(r.id)}" ${r.off ? 'disabled' : `aria-pressed="${r.id === on}"`}><span class="cl"><span>${esc(r.name)}</span><span class="mut">${esc(r.n || '')}</span></span>${r.title ? `<span class="cl net"><b>${esc(r.title)}</b><b class="num">${r.big}</b></span>` : `<b class="num">${r.big}</b>`}${(r.lines || []).map(([a, n, v, top, chip]) => `<span class="cl ch${top ? ' sep' : ''}"><span>${chip ? chChip(a) : esc(a)} <span class="mut">${esc(n)}</span></span><span class="num">${v}</span></span>`).join('')}</button>`).join('')}</div>`;
// must: trang luôn cần một cửa hàng nên bấm lại không bỏ chọn
const boxClick = (redraw, must) => {
  const on = $('.card[aria-pressed=true]'); if (on) on.parentNode.scrollLeft = on.offsetLeft - on.parentNode.offsetLeft - 16; // điện thoại: kéo tới ô đang chọn
  // Thanh cửa hàng và ô số dùng chung một lựa chọn SH: bấm chỗ nào cũng cập nhật cả hai (thanh nằm ngoài phần vẽ lại thì sửa trạng thái tại chỗ)
  const set = (v) => { SH = v; document.querySelectorAll('[data-box]').forEach((x) => x.ariaPressed = String(x.dataset.box === SH)); if ($('#stsel')) $('#stsel').value = SH; const y = scrollY; redraw(); setTimeout(() => scrollTo(0, y), 0); }; // đổi cửa hàng thì vẽ lại tại chỗ, không nhảy lên đầu trang
  document.querySelectorAll('[data-box]').forEach((b) => (b.onclick = () => set(SH === b.dataset.box && !must && b.closest('.cards') ? '' : b.dataset.box)));
  if ($('#stsel')) $('#stsel').onchange = (e) => set(e.target.value);
};
// Thanh lọc dùng chung đầu mỗi trang: cửa hàng luôn đứng đầu bên trái, sau đó là thời gian và lọc riêng của trang (rest).
// Thanh con (.bar) truyền vào được trải phẳng vào cùng một dòng. must: trang luôn cần một cửa hàng (không có Tất cả). Hơn 5 cửa hàng thì thành ô chọn.
// Điện thoại: ô chọn cửa hàng nằm cạnh tên trang (#pst), không chiếm một hàng riêng
const storeSeg = (cur = SH, must = false) => { const small = innerWidth <= 760 && !PGP && $('#pst'), l = [...(must ? [] : [{ id: '', name: L('Tất cả') }]), ...myStores()]; const html = myStores().length < 2 ? '' : small || l.length > 6 ? `<select class="in sts" id="stsel" aria-label="${L('Cửa hàng')}">${(() => { const opt = (s) => `<option value="${esc(s.id)}" ${s.id === cur ? 'selected' : ''}>${esc(s.name)}</option>`, cities = [...new Set(l.map((s) => s.city || ''))].filter(Boolean); return cities.length ? l.filter((s) => !s.id).map(opt).join('') + cities.map((c) => `<optgroup label="${esc(c)}">${l.filter((s) => s.city === c).map(opt).join('')}</optgroup>`).join('') + (l.some((s) => s.id && !s.city) ? `<optgroup label="${L('Khác')}">${l.filter((s) => s.id && !s.city).map(opt).join('')}</optgroup>` : '') : l.map(opt).join(''); })()}</select>` : `<nav class="pick st" aria-label="${L('Cửa hàng')}">${l.map((s) => `<button class="btn sm" data-box="${esc(s.id)}" aria-pressed="${s.id === cur}">${esc(s.name)}</button>`).join('')}</nav>`; if (!small) return html; small.innerHTML = html; return ''; };
const topBar = (rest = '', cur = SH, must = false) => { const s = storeSeg(cur, must); return s || rest ? `<div class="bar flt fbar">${s}${rest}</div>` : ''; };
const coPick = () => (D.cos.length > 1 && !noCo.includes(tab) && (user.role === 'owner' || myCos().length !== 1) ? `<select class="in cop${CO ? ' cof' : ''}" id="cop" aria-label="${L('Công ty')}">${[['', L('Tất cả công ty')], ...D.cos.filter((c) => !myCos().length || myCos().includes(c.id)).map((c) => [c.id, c.name])].map(([k, t]) => `<option value="${esc(k)}" ${k === CO ? 'selected' : ''}>${esc(t)}</option>`).join('')}</select>` : '');
function draw() {
  if (!SUP) supLoad();
  if (!byId(D.cos, CO) || (myCos().length && !myCos().includes(CO))) CO = '';
  const mine = MENU.map(([g, t, l]) => [g, `${MICON[g] ? `<svg class="mi" viewBox="0 0 24 24" aria-hidden="true">${MICON[g]}</svg>` : ''}<span>${L(t)}</span>`, Object.keys(l).filter((k) => mayOpen(k) && !HIDE.has(k))]).filter(([, , l]) => l.length), all = [...mine.flatMap(([, , l]) => l), ...[...HIDE].filter(mayOpen)];
  if (tab === 'set') tab = 'stores'; if (HIDE.has(tab)) { const k = tab; tab = 'menu'; setTimeout(() => pagePop(k), 50); } if (!all.includes(tab)) tab = all[0]; // set: địa chỉ cũ; tops/recipes/optfx: mở popup trên trang Món
  const now = mine.find(([g, , l]) => l.includes(tab) || (HIDE.has(tab) && g === 'menu')); LAST[now[0]] = HIDE.has(tab) ? 'menu' : tab; setAddr('#admin/' + tab);
  // Kho hàng, Mua hàng: vào từ mục khác thì đứng sẵn ở kho tổng (chỗ hàng về); chọn chi nhánh là xem kho chi nhánh đó. Rời hai mục này thì về "Tất cả" vì kho tổng không bán hàng
  const KHO_G = ['stock', 'buy']; if (KHO_G.includes(now[0])) { if (!KHO_G.includes(DRAW_G)) { const dp = myStores().find((s) => s.depot && s.active); if (dp) SH = dp.id; } } else if (SH && byId(D.stores, SH)?.depot) SH = '';
  DRAW_G = now[0];
  frame('Admin', mine, HIDE.has(tab) ? 'menu' : tab, (k) => { tab = k; draw(); }, account, planNote() + coPick(), D.cfg.shop, { open: now[0], name: L(TABS[FD[tab] ? 'menu' : tab][0]), sub: CO && !noCo.includes(tab) ? byId(D.cos, CO)?.name || '' : '', page: (k) => [L(TABS[k][0]), TABS[k][3]], first: (l, g) => (l.includes(LAST[g]) ? LAST[g] : l[0]), help: tab === 'help' ? null : () => helpPop(tab) });
  if (innerWidth <= 760) acts(); // trang không có nút riêng vẫn có ⋯ › Hướng dẫn
  if (now[0] === 'hr' && can(user, 'staff')) { countWish(); countOt(); countAsk(); }
  if ($('#cop')) $('#cop').onchange = (e) => { CO = e.target.value; store.set('co', CO); draw(); };
  if (!OWN.includes(tab)) $('#v').innerHTML = '<div id="sv"></div>';
  TABS[tab][2]();
  drawTodo(); if (Date.now() - TODO_AT > 20000) loadTodo();
}
const account = (e) => dropMenu(e.currentTarget, user, [...screenLink(user), ...spaceLinks(user, 'admin'), [L('Đăng xuất'), logout]]);
// Dãy tab dài hơn màn hình thì kéo tab đang chọn vào giữa
new MutationObserver(() => document.querySelectorAll('#v .seg .on:not([data-in])').forEach((b) => { const n = b.parentNode; document.querySelectorAll('[data-in]').forEach((x) => n.contains(x) && x.removeAttribute('data-in')); b.dataset.in = ''; if (n.scrollWidth > n.clientWidth) n.scrollLeft = b.offsetLeft - n.offsetLeft - (n.clientWidth - b.offsetWidth) / 2; })).observe($('#app'), { childList: true, subtree: true, attributes: true, attributeFilter: ['class'] });
// byId nằm ở gam.js
const del = (path, pop) => ({ label: L('Xoá'), cls: 'bad', act: async () => { await api('DELETE', path); pop().close(); reload(); } });

// Nút thao tác dùng chung mọi trang: nhỏ, chỉ có viền, nằm bên phải thanh tab (ô #acts). Nút trong popup giữ nguyên.
const actBtn = (id, t) => `<button class="btn sm" id="${id}">${t}</button>`;
// Khách dùng thử hoặc gói theo năm: nhắc ngày hết hạn cho chủ quán
const planNote = () => { const p = D.plan; if (!p?.until) return ''; const n = Math.ceil((p.until - Date.now()) / 864e5); if (n > 30) return ''; /* còn hơn 30 ngày thì không nhắc chuyện trả tiền */ if (p.auto) return ''; return `<a class="plan ${n <= 5 ? 'bad' : ''}" target="_blank" rel="noopener" href="https://gampos.com/pay?store=${esc(p.slug)}&lang=${LANG}">${n <= 0 ? L('Gói đã hết hạn') : p.plan === 'trial' ? L('Dùng thử: {0} ngày', n) : L('Gói còn {0} ngày', n)}</a>`; };
// F&B gom Món, Topping, Công thức, Option & kho thành thanh chọn ở góc phải trang; bên menu trái chỉ còn một mục
const FD = { menu: 'Món', tops: 'Topping', recipes: 'Công thức', optfx: 'Option & kho' }, HIDE = new Set(['tops', 'recipes', 'optfx']);
// Topping, Công thức, Option & kho mở trong popup ngay trên trang Món (như Nhóm món), không đổi trang. Trong popup, #sv và #acts tạm trỏ vào popup để trang con vẽ như thường
let PGP = null;
const fdBtns = () => (tab === 'menu' ? Object.entries(FD).filter(([k]) => k !== 'menu' && mayOpen(k)).map(([k, t]) => `<button class="btn sm" data-fd="${k}">${L(t)}</button>`).join('') : '');
// ---- Nút lọc (chỉ điện thoại): mọi ô lọc của trang gom vào một popup "Bộ lọc", cạnh tên trang ghi đang lọc gì ----
// Trang vẫn vẽ thanh lọc (.bar) như cũ. Ở đây chuyển nguyên các ô đó (id, onclick giữ nguyên) sang FLT.el; trang vẽ lại thì thay ô mới vào đúng nhóm. Ở lại trang: ô tìm, chuyển tuần / tháng ‹ ›, đổi cách xem
const FILT = 'label.f, .orgc, nav.pick:not(.st), nav.seg:not(.rv), button[aria-pressed]:not([data-box]), .fsel, select';
let FLT = null; // { phd, el, groups: Map(id khung chứa → div) }
function filterSync(muts = []) {
  const phd = $('.phd'); if (innerWidth > 760 || !phd || PGP) return;
  if (FLT?.phd !== phd) { const el = document.createElement('div'); el.className = 'fpan'; FLT = { phd, el, groups: new Map() }; const hold = document.createElement('div'); hold.id = 'fhold'; hold.hidden = true; hold.append(el); phd.append(hold); }
  const fresh = new Map();
  document.querySelectorAll('#v .bar').forEach((bar) => { if (bar.parentElement.closest('.bar')) return; const l = [...bar.querySelectorAll(FILT)].filter((e) => !e.parentElement.closest(FILT)); if (!l.length) return; const k = bar.closest('[id]').id; fresh.set(k, [...(fresh.get(k) || []), ...l]); l.forEach((e) => e.remove()); bar.hidden = !bar.children.length; });
  for (const m of muts) if (m.addedNodes.length && FLT.groups.has(m.target.id) && !fresh.has(m.target.id)) { FLT.groups.get(m.target.id).remove(); FLT.groups.delete(m.target.id); }
  fresh.forEach((l, k) => { let g = FLT.groups.get(k); if (!g) { g = document.createElement('div'); FLT.groups.set(k, g); FLT.el.append(g); } g.replaceChildren(...l); });
  const w = $('#fbw'); if (!FLT.groups.size) w.innerHTML = ''; else if (!w.firstChild) { w.innerHTML = `<button type="button" class="btn sm ib" id="fbt" aria-label="${L('Bộ lọc')}"><svg viewBox="0 0 24 24" aria-hidden="true">${BI.filter}</svg></button>`; $('#fbt').onclick = filterPop; }
  filterSum();
}
function filterPop() {
  const f = FLT, pop = popup({ title: L('Bộ lọc'), body: '', buttons: [{ label: L('Xong'), cls: 'main', act: () => pop.close() }], onClose: () => { if (f.phd.isConnected) $('#fhold').append(f.el); } });
  pop.main.append(f.el);
}
// Dòng nhỏ dưới tên trang: thời gian và các lọc đang bật. Có lọc bật (ngoài thời gian) thì nút xanh
function filterSum() {
  if (!FLT || !$('#fsum')) return; const t = []; let on = 0, vis = (e) => !e.hidden && !e.closest('[hidden]:not(#fhold)');
  FLT.el.querySelectorAll('select, .orgc, nav, button[aria-pressed]').forEach((e) => {
    if (!vis(e) || (e.tagName === 'BUTTON' && e.closest('nav'))) return;
    if (e.tagName === 'SELECT') { if (e.value === 'custom') return; const all = [...e.options].some((o) => o.value === ''); if (all && !e.value) return; t.push(e.selectedOptions[0]?.textContent || ''); if (all) on++; }
    else if (e.className === 'orgc') t.push([...e.querySelectorAll('input')].map((i) => i.value.slice(5).split('-').reverse().join('/')).join('–'));
    else if (e.tagName === 'NAV') { const b = e.querySelector('[aria-pressed=true], .on'); if (b && b !== e.firstElementChild) { t.push(b.textContent.trim()); on++; } }
    else if (e.ariaPressed === 'true') { t.push(e.textContent.trim()); on++; }
  });
  const s = t.join(' · '); if ($('#fsum').textContent !== s) $('#fsum').textContent = s; $('#fbt')?.classList.toggle('cof', on > 0);
}
new MutationObserver(filterSync).observe(document.body, { childList: true, subtree: true });
for (const k of ['change', 'click']) document.addEventListener(k, () => setTimeout(filterSum, 0));
// Nút đầu trang: máy tính để ngoài 2 nút, còn lại vào ⋯. Điện thoại: gom hết vào ⋯, cả Hướng dẫn. Nút trong ⋯ vẫn nằm trong trang nên id và onclick như cũ
const ACT_MAIN = /id="(n|np|nn|nco|nb|npn|nsi|nsv|ni|new)"/;
const acts = (...l) => {
  const all = [...(PGP || tab !== 'menu' ? [] : [fdBtns()]).join('').split(/(?=<button)/).filter(Boolean), ...l.map((x) => (Array.isArray(x) ? actBtn(...x) : x))], phone = innerWidth <= 760, keep = phone && !PGP ? 0 : phone ? 1 : 2, sorted = [...all.filter((x) => ACT_MAIN.test(x)), ...all.filter((x) => !ACT_MAIN.test(x))], help = !keep && $('#hlp') ? `<button type="button" class="btn sm" data-hlp>${L('Hướng dẫn')}</button>` : '', split = !keep ? !!(all.length || help) : all.length > keep + 1 || (keep === 1 && all.length > 1);
  (PGP ? $('#acts', PGP.main) : $('#acts')).innerHTML = split ? sorted.slice(0, keep).join('') + moreBtnHtml(sorted.slice(keep).join('') + help) : all.join('');
  document.querySelectorAll('[data-fd]').forEach((b) => (b.onclick = () => pagePop(b.dataset.fd))); if (help) $('[data-hlp]').onclick = () => $('#hlp').click();
};
function pagePop(k) {
  const real = $('#sv'), racts = $('#acts'); real.id = 'sv-hold'; racts.id = 'acts-hold';
  const pop = popup({ big: true, cls: 'wide pgp', title: L(TABS[k][0]), body: `<div class="bar acts" id="acts"></div><div id="sv"></div>`, buttons: [], onClose: () => { PGP = null; real.id = 'sv'; racts.id = 'acts'; if (['menu', 'tops', 'recipes', 'optfx'].includes(tab)) vItems(PT); } });
  PGP = pop; TABS[k][2]();
}
// Bán ở đâu: Master là mọi cửa hàng, mọi kênh. Còn không thì liệt kê cửa hàng và kênh.
const master = (p) => !Object.keys(p.sold).length;
const chName = (k) => srcs().find(([x]) => x === k)?.[1];
const soldAt = (p) => (master(p) ? 'Master' : D.stores.filter((s) => p.sold[s.id]).map((s) => s.name + (p.sold[s.id].includes('*') ? '' : ': ' + p.sold[s.id].map(chName).filter(Boolean).join(', '))).join(' · '));
// Bảng chọn cửa hàng x kênh. Bấm tên cửa hàng để chọn hoặc bỏ cả hàng.
const soldGrid = (sold) => `<div class="sx"><table class="sg"><tr><th></th>${srcs().map(([, t]) => `<th>${esc(t)}</th>`).join('')}</tr>${D.stores.map((s) => `<tr data-sr="${esc(s.id)}"><th><button type="button">${esc(s.name)}</button></th>${srcs().map(([k, t]) => !s.channels.includes(k) ? '<td></td>' : `<td><label class="chk"><input type="checkbox" value="${esc(k)}" aria-label="${esc(s.name + ', ' + t)}" ${sold?.[s.id]?.some((c) => c === '*' || c === k) ? 'checked' : ''}></label></td>`).join('')}</tr>`).join('')}</table></div>`;
const gridRows = (root) => [...root.querySelectorAll('[data-sr]')].map((r) => [r.dataset.sr, [...r.querySelectorAll('input')], $('button', r)]);
const readGrid = (root) => Object.fromEntries(gridRows(root).map(([id, c]) => [id, c.length > 1 && c.every((x) => x.checked) ? ['*'] : c.filter((x) => x.checked).map((x) => x.value)]).filter(([, c]) => c.length));
let IC = '', NP = false; // NP: chỉ xem món chưa có ảnh
const CAM = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 8h3.500L9 5.500h6L16.500 8H20v11H4z"/><circle cx="12" cy="13.200" r="3.200"/></svg>';
// Bấm ô ảnh trong bảng: chọn ảnh là lưu luôn, không cần mở món
function quickPic(p) {
  const f = Object.assign(document.createElement('input'), { type: 'file', accept: 'image/*' });
  f.onchange = async () => { if (!f.files[0]) return; try { await api('PUT', '/items/' + p.id, { name: p.name, cat: p.cat, price: p.price, sizes: p.sizes, sold: p.sold, unit: p.unit, tops: p.tops, sale: p.sale, combo: p.combo || [], photo: await squarePic(f.files[0]) }); const y = scrollY; await reload(); scrollTo(0, y); toast(L('Đã lưu ảnh')); } catch (e) { toast(e.message, true); } };
  f.click();
}
let PT = 'food', PPN = ''; // loại sản phẩm đang xem ở Sản phẩm: food | space | partner; PPN: đối tác đang xem ở Hàng ký gửi
function vItems(pt = PT) { // gọi lại không tham số (đổi quán, lọc) thì giữ loại đang xem
  PT = pt;
  // Master là menu chung. Cửa hàng kế thừa hết Master nên ô cửa hàng chỉ có món riêng.
  pickedStore(); if (!srcs().some(([k]) => k === IC)) IC = '';
  if (PT === 'partner' && !byId(D.partners || [], PPN)) { PV = ''; return vPartners(); } // hàng ký gửi luôn xem trong trang của một đối tác
  const okc = new Set(D.cats.filter((c) => ptypeOf(c) === PT && (PT !== 'partner' || !PPN || c.partner === PPN)).map((c) => c.id)), food = D.items.filter((p) => okc.has(p.cat) && !p.rd), /* món R&D xem ở tab R&D */ own = (id) => food.filter((p) => !master(p) && p.sold[id]), base = food.filter(master), shop = byId(D.stores, SH); // dịch vụ quản ở Bán hàng › Dịch vụ, không hiện ở đây
  // Chọn một cửa hàng: thấy cả menu quán đó đang bán (Master kế thừa + món riêng), cột "Bán ở đâu" phân biệt; không chỉ món riêng để danh sách khỏi co lại khi đổi quán
  const here = (p) => PT === 'partner' ? true : (SH ? master(p) || !!p.sold[SH] : master(p)) && (!IC || D.stores.some((s) => (!SH || s.id === SH) && s.channels.includes(IC) && soldIn(p.sold, s.id, IC)));
  const items = food.filter(here), boxes = [{ id: '', name: 'Master', big: L('{0} món', base.length), lines: [[L('Mọi cửa hàng'), '', '']] }, ...myStores().map((s) => { const n = own(s.id).length; return { id: s.id, name: s.name, big: n ? L('{0} món riêng', n) : L('Như Master'), lines: [[L('Kế thừa Master'), '', L('{0} món', base.length)]] }; })];
  if (PT === 'partner') acts(['np', L('Thêm hàng')], ['nc', L('Nhóm hàng')], ['ppr', L('Khuyến mãi')], ['psl', L('Đã bán')], ['ped', L('Hồ sơ')]); else acts(['np', L('Thêm món')], ['nc', L('Nhóm món')], ...(PT === 'food' ? [['vm', L('Voice')]] : []));
  const bare = items.filter((p) => !p.pic), rows = NP ? bare : items, names = [...new Set(food.flatMap((p) => p.sizes.map((v) => v.name)))], wide = names.length < 5; if (NP && !bare.length) NP = false;
  const per = (p) => (p.unit === 'hour' ? '/' + L('giờ') : ''), price = (p) => (wide ? [p.sizes.length ? '' : money(p.price) + per(p), ...names.map((n) => { const v = p.sizes.find((x) => x.name === n); return v ? money(v.price) : ''; })] : [p.sizes.map((v) => `${esc(v.name)} ${money(v.price)}`).join(' · ') || money(p.price) + per(p)]), tops = (p) => D.tops.filter((g) => p.tops.includes(g.id) || g.list.some((a) => p.tops.includes(a.id))).map((g) => g.name).join(', ');
  $('#sv').innerHTML = `${PT === 'partner' ? '' : topBar() + storeBox(boxes)}<div class="bar flt">${PT === 'partner' ? '' : select(L('Kênh bán'), 'ic', [['', L('Tất cả')], ...srcs()], IC)}<button class="btn sm" id="npic" aria-pressed="${NP}" ${bare.length ? '' : 'hidden'}>${L('Chưa có ảnh ({0})', bare.length)}</button></div>${grid([[L('Ảnh'), 'p'], [L('Món '), 'k'], [L('Giá'), 'n'], ...(wide ? names.map((n) => [esc(n), 'n']) : []), [PT === 'partner' ? L('Đối tác') : L('Topping'), 'lo w'], ...(PT === 'partner' ? [[L('Còn'), 'n']] : []), [L('Bán ở đâu'), ''], [L('Trạng thái'), '']],
    D.cats.filter((c) => okc.has(c.id) && (!(SH || IC || NP) || rows.some((p) => p.cat === c.id))).flatMap((c) => { const l = rows.filter((p) => p.cat === c.id); return [{ fold: 'm:' + c.id, head: `<button data-c="${esc(c.id)}">${esc(c.name)} ✎</button><span class="mut">${L('{0} món', l.length)}</span>` }, ...l.map((p) => ({ attr: `data-p="${esc(p.id)}"`, off: !p.sale, c: [`<button class="ph1" data-ph="${esc(p.id)}" aria-label="${esc(L('Thêm ảnh') + ': ' + p.name)}">${p.pic ? `<img loading="lazy" alt="" src="${picUrl(p)}">` : CAM}</button>`, esc(p.name), ...((a) => (a[0] || !a.slice(1).some(Boolean) ? a : [`<span class="mop">${a.slice(1).filter(Boolean).map((x, i, l) => (i < l.length - 1 ? x.replace('đ', '') : x)).join(' / ')}</span>`, ...a.slice(1)]))(price(p)), `<span class="mut">${esc(PT === 'partner' ? byId(D.partners || [], c.partner)?.name || '' : tops(p))}</span>`, ...(PT === 'partner' ? [p.stock || ''] : []), esc(soldAt(p)), p.sale ? pill(L('Đang bán'), 'ok') : pill(L('Tạm hết'))] }))]; }), L('Chưa có món'))}`;
  $('#npic').onclick = () => { NP = !NP; vItems(); };
  if (PT === 'partner') { partnerHead(); $('#ppr').onclick = () => { PV = 'promo'; vPartners(); }; $('#psl').onclick = () => { PV = 'sales'; vPartners(); }; $('#ped').onclick = () => editPartner(byId(D.partners || [], PPN)); }
  document.querySelectorAll('[data-ph]').forEach((b) => (b.onclick = (e) => { e.stopPropagation(); quickPic(byId(D.items, b.dataset.ph)); }));
  boxClick(vItems);
  if ($('[name=ic]')) $('[name=ic]').onchange = (e) => { IC = e.target.value; vItems(); };
  $('#np').onclick = () => (D.cats.some((c) => ptypeOf(c) === PT) ? editItem() : toast(PT === 'partner' ? L('Thêm đối tác và nhóm hàng trước') : L('Thêm nhóm trước'), true));
  $('#nc').onclick = catsPop; if ($('#vm')) $('#vm').onclick = missPop; if ($('#im')) $('#im').onclick = importMenu;
  document.querySelectorAll('[data-p]').forEach((b) => (b.onclick = () => editItem(byId(D.items, b.dataset.p))));
  document.querySelectorAll('[data-c]').forEach((b) => (b.onclick = () => editCat(byId(D.cats, b.dataset.c))));
}
// Mức VAT chung hôm nay theo lịch ở Cài đặt
const vatPlan = () => { try { return JSON.parse(D.cfg?.vat_plan || '[]'); } catch { return []; } };
const vatNow = (day = new Date(Date.now() + 7 * 36e5).toISOString().slice(0, 10)) => { let r = 0; for (const p of vatPlan()) if (p.from <= day) r = p.rate; return r; };
// Nhóm món nằm trong trang Món (không còn tab riêng): nút Nhóm món mở danh sách nhóm, bấm một nhóm để sửa, có nút thêm nhóm
function catsPop() {
  const n = (c) => D.items.filter((p) => p.cat === c.id), pop = popup({ big: true, title: PT === 'food' ? L('Nhóm món') : L('Nhóm'), body: grid([[L('Tên nhóm'), 'k'], ...(D.brands?.length ? [[L('Thương hiệu'), '']] : []), [PT === 'space' ? L('Phòng, thiết bị') : L('Món '), 'n'], [PT === 'space' ? L('Chỉ gọi quán') : L('Tạm hết'), 'n'], ...(PT === 'food' ? [[L('In tem'), '']] : []), [L('Loại'), '']], D.cats.filter((c) => ptypeOf(c) === PT).map((c) => ({ attr: `data-cc="${esc(c.id)}"`, c: [esc(c.name), ...(D.brands?.length ? [brandTag(c.brand) || `<span class="mut">${L('Chung')}</span>`] : []), n(c).length, n(c).filter((p) => !p.sale).length || '–', ...(PT === 'food' ? [c.tem ? L('Có in') : L('Không in')] : []), L(PTYPE_NAME[ptypeOf(c)]) + (ptypeOf(c) === 'partner' && c.share ? ` · ${L('đối tác {0}%', c.share)}` : '')] })), L('Chưa có nhóm nào')), buttons: [{ label: L('Thêm nhóm'), cls: 'main', act: () => { pop.close(); editCat(); } }] });
  pop.main.querySelectorAll('[data-cc]').forEach((r) => (r.onclick = () => { pop.close(); editCat(byId(D.cats, r.dataset.cc)); }));
}
function editCat(c) {
  const pop = popup({ title: c ? L('Sửa nhóm') : L('Thêm nhóm'), body: field(L('Tên nhóm'), 'name', c?.name) + (D.brands?.length ? select(L('Thương hiệu'), 'brand', brandOpts(), c?.brand || '') : '') + select(L('Thuế VAT'), 'vat', [['', L('Theo mức chung ({0})', vatNow() + '%')], ['10', '10%'], ['8', '8%'], ['5', '5%'], ['0', '0%'], ['none', L('Không chịu thuế')]], c?.vat || '') + `<div id="temq">${check(L('In tem dán ly cho nhóm này'), 'tem', c ? c.tem !== 0 : true)}</div>` + select(L('Loại sản phẩm'), 'ptype', [['food', L('F&B')], ...(sellSpace() ? [['space', L('Cho thuê không gian, thiết bị (đặt phòng)')]] : []), ...(sellPartner() ? [['partner', L('Hàng ký gửi của đối tác (thời trang, quà…)')]] : [])], c ? ptypeOf(c) : PT) + `<div id="shr">${select(L('Đối tác'), 'partner', [['', L('Chọn đối tác')], ...(D.partners || []).filter((x) => x.active || x.id === c?.partner).map((x) => [x.id, x.name])], c?.partner || PPN || '')}${field(L('Đối tác nhận % trên doanh thu (trống: theo % của đối tác)'), 'share', c?.share || '', 'inputmode="decimal" maxlength="5"')}<p class="mut">${L('Chưa có đối tác? Thêm ở mục Đối tác.')}</p></div>`, buttons: [...(c ? [del('/cats/' + c.id, () => pop)] : []),
    { label: L('Lưu'), cls: 'main', act: async () => { const pt = val(pop.main, 'ptype'), pn = byId(D.partners || [], val(pop.main, 'partner')); await api('PUT', '/cats/' + (c?.id || uid()), { name: val(pop.main, 'name'), tem: pt === 'food' ? val(pop.main, 'tem') : 0, vat: val(pop.main, 'vat'), ptype: pt, partner: val(pop.main, 'partner'), share: val(pop.main, 'share') || (pt === 'partner' ? pn?.share || 0 : 0), brand: $('[name=brand]', pop.main) ? val(pop.main, 'brand') : c?.brand || '' }); pop.close(); reload(); } }] });
  const shr = () => { $('#shr', pop.main).hidden = val(pop.main, 'ptype') !== 'partner'; $('#temq', pop.main).hidden = val(pop.main, 'ptype') !== 'food'; }; $('[name=ptype]', pop.main).onchange = shr; shr();
}
// Đối tác › Đối tác: trang danh sách (cùng bảng với popup dùng ở trang Hàng ký gửi)
let PV = ''; // trang Đối tác: '' danh sách; 'goods' / 'sales' là trang của đối tác PPN (bấm vào đối tác mới vào)
function vPartners() {
  if (PV && byId(D.partners || [], PPN)) { if (!$('#sv')) $('#v').innerHTML = '<div id="sv"></div>'; if (PV === 'sales') return vPartnerSales(); if (PV === 'promo') { PMT = 'partner'; return vPromo(); } PT = 'partner'; return vItems('partner'); }
  if (!$('#sv')) $('#v').innerHTML = '<div id="sv"></div>';
  PV = ''; acts(['npn', L('Thêm đối tác')], ['pcat', L('Nhóm đối tác')]); $('#npn').onclick = () => editPartner(); $('#pcat').onclick = () => listPop({ title: L('Nhóm đối tác'), key: 'partner_cats', one: L('Nhóm'), after: vPartners });
  $('#sv').innerHTML = `<p class="mut">${L('Đối tác bán hàng chung trong quán (quần áo, phụ kiện, quà…): mỗi đối tác gắn với quán họ bán, có % chia doanh thu và link báo cáo riêng. Hàng của họ khai ở Hàng ký gửi, tiền bán được xem ở Đã bán.')}</p>${partnerGrid()}`;
  document.querySelectorAll('[data-pn]').forEach((r) => (r.onclick = () => { PPN = r.dataset.pn; PV = 'goods'; vPartners(); })); // bấm đối tác: vào trang hàng + đã bán của họ
  document.querySelectorAll('[data-pg]').forEach((b) => (b.onclick = (e) => { e.stopPropagation(); editPartner(byId(D.partners, b.dataset.pg)); }));
}
// Đầu trang của một đối tác: quay lại danh sách, tên, hai mục Hàng / Đã bán, nút sửa hồ sơ
function partnerHead() {
  const x = byId(D.partners || [], PPN); if (!x) return;
  ($('#sv') || $('#v')).insertAdjacentHTML('afterbegin', `<div class="bar flt fbar pthd"><button class="btn sm" id="pback">‹ ${PV === 'goods' ? L('Đối tác') : L('Hàng')}</button><b>${esc(x.name)}</b><span class="mut">${esc(x.stores.map((k) => byId(D.stores, k)?.name || k).join(', '))} · ${x.share}%${PV !== 'goods' ? ` · ${PV === 'promo' ? L('Khuyến mãi') : L('Đã bán')}` : ''}</span></div>`);
  $('#pback').onclick = () => { PV = PV === 'goods' ? '' : 'goods'; vPartners(); };
}
const partnerCats = () => (D.cfg?.partner_cats || '').split(',').map((w) => w.trim()).filter(Boolean); // nhóm đối tác: danh sách trong thiết lập, sửa bằng nút Nhóm đối tác
const partnerGrid = () => { const l = (D.partners || []).filter((x) => !pickedStore() || x.stores.includes(SH)), byCat = [...partnerCats(), ...[...new Set(l.map((x) => x.cat))].filter((c) => c && !partnerCats().includes(c)), ''].map((c) => [c, l.filter((x) => (x.cat || '') === c)]).filter(([, g]) => g.length), grouped = byCat.some(([c]) => c), nCat = (x) => D.cats.filter((c) => ptypeOf(c) === 'partner' && c.partner === x.id), nItem = (x) => D.items.filter((i) => nCat(x).some((c) => c.id === i.cat)).length; return grid([[L('Đối tác'), 'k'], [L('Liên hệ'), ''], [L('Bán ở'), ''], [L('Nhóm hàng'), 'n'], [L('Món'), 'n'], [L('% chia'), 'n'], [L('Trạng thái'), '']], byCat.flatMap(([c, g]) => [...(grouped ? [{ head: c || L('Chưa xếp nhóm') }] : []), ...g.map((x) => ({ attr: `data-pn="${esc(x.id)}"`, off: !x.active, c: [esc(x.name), esc([x.contact, x.phone].filter(Boolean).join(' · ')), esc(x.stores.map((k) => byId(D.stores, k)?.name || k).join(', ')), nCat(x).length, nItem(x), x.share + '%', x.active ? pill(L('Đang hợp tác'), 'ok') : pill(L('Tạm dừng'))] }))]), L('Chưa có đối tác nào. Thêm đối tác trước, rồi tạo nhóm hàng của họ.')); };
// Đối tác › Đã bán: hàng của từng đối tác bán được trong tháng, phần họ nhận. Bấm dòng để xem chi tiết từng món
function vPartnerSales() {
  MO ||= day().slice(0, 7); pickedStore();
  show(['/partners/sales?month=' + MO + (SH ? '&store=' + SH : '')], ({ rows, lines }) => {
    const r = rows.find((x) => x.id === PPN) || { qty: 0, total: 0, share: 0 }, l = lines.filter((x) => x.partner === PPN), kpi = (t, v, sub = '') => `<div class="kpi"><span>${t}</span><b>${v}</b>${sub ? `<small>${sub}</small>` : ''}</div>`;
    $('#sv').innerHTML = `${topBar(monthSel('mo', MO))}<div class="kpis svk">${kpi(L('Đã bán'), money(r.total), L('{0} món', r.qty))}${kpi(L('Trả đối tác'), money(r.share), L('theo % từng nhóm'))}${kpi(L('Quán giữ lại'), money(r.total - r.share))}</div>${grid([[L('Hàng'), 'k'], [L('Số lượng'), 'n'], [L('Doanh thu'), 'n'], [L('Trả đối tác'), 'n v']], l.map((x) => ({ c: [esc(x.name), x.qty, money(x.total), money(x.share)] })), L('Tháng này chưa bán hàng ký gửi'))}<p class="mut">${L('Số tiền là giá khách trả, chưa trừ VAT. Đối tác tự xem được phần của mình qua link báo cáo trong hồ sơ đối tác.')}</p>`;
    acts(); wire(vPartnerSales); partnerHead();
  });
}
// Đối tác ký gửi: bán chung trong quán (quần áo, phụ kiện, quà…). Mỗi đối tác gắn với vài quán, có % chia mặc định và link báo cáo riêng (partner.html?k=) để tự xem hàng mình bán được
function partnersPop() {
  const pop = popup({ big: true, title: L('Đối tác ký gửi'), body: partnerGrid(), buttons: [{ label: L('Đóng'), act: () => pop.close() }, { label: L('Thêm đối tác'), cls: 'main', act: () => { pop.close(); editPartner(); } }] });
  pop.main.querySelectorAll('[data-pn]').forEach((r) => (r.onclick = () => { pop.close(); editPartner(byId(D.partners, r.dataset.pn)); }));
}
function editPartner(x) {
  const shops = D.stores.filter((s) => s.active && s.partner), link = x?.key ? `${location.origin}/partner.html?k=${x.key}` : '';
  const pop = popup({ big: true, cls: 'stpop', title: x ? L('Sửa đối tác') : L('Thêm đối tác'), body: `${tabsBar([L('Thông tin'), L('Hoá đơn & ngân hàng'), ...(x ? [L('Báo cáo cho đối tác')] : [])])}<div class="stp" data-sp="0">${fg(`${field(L('Tên đối tác, thương hiệu'), 'name', x?.name, 'maxlength="60"')}${field(L('Đối tác nhận % trên doanh thu'), 'share', x?.share || '', 'inputmode="decimal" maxlength="5"')}${select(L('Nhóm đối tác'), 'cat', [['', L('Chưa xếp nhóm')], ...partnerCats().map((c) => [c, c]), ...(x?.cat && !partnerCats().includes(x.cat) ? [[x.cat, x.cat]] : [])], x?.cat || '')}${field(L('Người liên hệ'), 'contact', x?.contact, 'maxlength="60"')}${field(L('Số điện thoại'), 'phone', x?.phone, 'inputmode="tel" maxlength="20"')}${field(L('Email'), 'email', x?.email, 'inputmode="email" maxlength="80"')}${chips(L('Bán ở cửa hàng'), 'stores', shops.map((s) => [s.id, s.name]), x?.stores || (SH ? [SH] : []))}${shops.length ? '' : `<p class="mut">${L('Chưa quán nào bật Hàng ký gửi: Thiết lập › Cửa hàng › Bán thêm.')}</p>`}${wide(field(L('Ghi chú'), 'note', x?.note, 'maxlength="300"'))}${x ? check(L('Đang hợp tác'), 'active', x.active) : ''}`)}</div><div class="stp" data-sp="1" hidden>${fg(`${field(L('Tên công ty / hộ kinh doanh trên hoá đơn'), 'legal', x?.legal, 'maxlength="120"')}${field(L('Mã số thuế'), 'tax', x?.tax, 'maxlength="20" inputmode="numeric"')}${field(L('Địa chỉ'), 'address', x?.address, 'maxlength="200"')}${select(L('Ngân hàng nhận tiền'), 'bank_bin', BANKS.map(([k, t]) => [k, L(t)]), x?.bank_bin)}${field(L('Số tài khoản'), 'bank_acc', x?.bank_acc, 'autocomplete="off"')}${field(L('Tên chủ tài khoản'), 'bank_name', x?.bank_name, 'maxlength="60"')}`)}</div>${x ? `<div class="stp" data-sp="2" hidden><p class="mut">${L('Gửi link này cho đối tác: họ tự xem hàng của mình bán được theo tháng và phần họ nhận, không cần đăng nhập, không thấy gì khác của quán.')}</p><label>${L('Link báo cáo')}<input readonly value="${esc(link)}" onclick="this.select()"></label></div>` : ''}`, buttons: [...(x ? [del('/partners/' + x.id, () => pop)] : []), { label: L('Lưu'), cls: 'main', act: async () => { const m = pop.main; await api('PUT', '/partners/' + (x?.id || uid()), { ...Object.fromEntries(['name', 'share', 'cat', 'contact', 'phone', 'email', 'note', 'legal', 'tax', 'address', 'bank_bin', 'bank_acc', 'bank_name'].map((k) => [k, val(m, k)])), stores: picked(m, 'stores'), active: x ? val(m, 'active') : true }); pop.close(); reload(); } }] });
  chipTaps(pop.main);
}
function sizeRows(root, rows, hint) {
  const box = $('#szs', root);
  const add = (v = {}) => { const d = document.createElement('div'); d.className = 'sz'; if (v.id) d.dataset.id = v.id; d.innerHTML = `<input aria-label="${L('Tên')}" placeholder="${hint}" value="${esc(v.name || '')}"><input aria-label="${L('Giá')}" ${VND} placeholder="${L('Giá')}" value="${v.price != null ? vnd(v.price) : ''}"><button class="x" aria-label="${L('Xoá dòng')}">×</button>`; $('button', d).onclick = () => d.remove(); box.append(d); };
  rows.forEach(add); $('#addsz', root).onclick = () => add();
  return () => [...box.children].map((d) => { const [n, p] = d.querySelectorAll('input'); return { id: d.dataset.id, name: n.value.trim(), price: parseMoney(p.value), raw: p.value.trim() }; }).filter((r) => r.name || r.raw).map((r) => { if (!r.name || !r.raw) throw new Error(L('Nhập đủ tên và giá từng dòng')); delete r.raw; r.id ||= uid(); return r; });
}
// Ảnh quán cho User App: một ảnh bìa (ngang 16:7) và bộ ảnh tối đa 8 tấm (4:3). Trả về hàm đọc: null là không đổi, còn lại là { cover, gallery } để gửi PUT /storepics
function picsWire(box, s) {
  const p = (() => { try { return JSON.parse(s?.pics || '{}'); } catch { return {}; } })(), url = (k, v) => `/api/shop/sphoto/${k}?v=${v}`;
  let cover, gallery = (p.g || []).map((x) => ({ k: x.k, src: url(x.k, x.v) })), dirty = false; const cur = p.c ? url('sc:' + s.id, p.c) : '';
  const paint = () => {
    const cv = cover ?? cur;
    box.innerHTML = `<div class="ipic spc"><button type="button" data-c aria-label="${L('Chọn ảnh')}">${cv ? `<img alt="" src="${esc(cv)}">` : '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 8h3.500L9 5.500h6L16.500 8H20v11H4z"/><circle cx="12" cy="13.200" r="3.200"/></svg>'}</button><div><b>${L('Ảnh bìa')}</b><span class="mut">${L('Ảnh ngang, tự cắt theo khung')}</span><nav><button type="button" class="btn sm" data-c>${cv ? L('Đổi ảnh') : L('Chọn ảnh')}</button>${cv ? `<button type="button" class="btn sm" data-cx>${L('Xoá ảnh')}</button>` : ''}</nav></div></div>
      <p class="lab">${L('Bộ ảnh ({0}/8)', gallery.length)}</p><div class="spg">${gallery.map((g, i) => `<span><img alt="" src="${esc(g.src)}"><button type="button" data-gx="${i}" aria-label="${L('Xoá ảnh')}">×</button></span>`).join('')}${gallery.length < 8 ? `<button type="button" data-g aria-label="${L('Thêm ảnh')}">+</button>` : ''}</div>
      <input type="file" accept="image/*" data-cf hidden><input type="file" accept="image/*" multiple data-gf hidden>`;
    box.querySelectorAll('[data-c]').forEach((b) => (b.onclick = () => $('[data-cf]', box).click()));
    if ($('[data-cx]', box)) $('[data-cx]', box).onclick = () => { cover = ''; dirty = true; paint(); };
    if ($('[data-g]', box)) $('[data-g]', box).onclick = () => $('[data-gf]', box).click();
    box.querySelectorAll('[data-gx]').forEach((b) => (b.onclick = () => { gallery.splice(+b.dataset.gx, 1); dirty = true; paint(); }));
    $('[data-cf]', box).onchange = async (e) => { const f = e.target.files[0]; if (!f) return; try { cover = await fitPic(f, 1200, 525); dirty = true; paint(); } catch (x) { toast(x.message, true); } };
    $('[data-gf]', box).onchange = async (e) => { for (const f of [...e.target.files].slice(0, 8 - gallery.length)) { try { const d = await fitPic(f, 800, 600); gallery.push({ data: d, src: d }); dirty = true; } catch (x) { toast(x.message, true); } } paint(); };
  };
  paint();
  return () => (dirty ? { ...(cover !== undefined ? { cover } : {}), gallery: gallery.map((g) => (g.k ? { k: g.k } : { data: g.data })) } : null);
}
// Đầu popup món: ảnh và tên đứng yên, dùng chung cho mọi tab nên luôn biết đang sửa món nào
const itemHead = (p) => `<div class="ith"><div class="iph"><button type="button" id="pv" aria-label="${L('Chọn ảnh')}"></button><button type="button" class="ic" id="pk" data-ic>${CAM}</button><button type="button" class="ic x2" id="px" aria-label="${L('Xoá ảnh')}" title="${L('Xoá ảnh')}">×</button></div>${field(L('Tên món'), 'name', p?.name)}<input type="file" id="pf" accept="image/*" hidden></div>`;
function editItem(p) {
  const isP = p ? ptypeOf(byId(D.cats, p.cat)) === 'partner' : PT === 'partner', cats = D.cats.filter((c) => (ptypeOf(c) === 'partner') === isP && (!isP || !PPN || c.partner === PPN || c.id === p?.cat)); // hàng ký gửi: form gọn, không topping / combo / cách tính; size dùng làm phân loại (S, M, L, màu…)
  const money$ = !isP && (can(user, 'recipe') || can(user, 'cost')), pop = popup({ big: !isP, title: p ? (isP ? L('Sửa hàng ký gửi') : L('Sửa món')) : isP ? L('Thêm hàng ký gửi') : L('Thêm món'), cls: isP ? 'ptn' : 'stpop itp', body: isP ? fg(`${picBox(isP ? L('Ảnh') : L('Ảnh món'), L('Một ảnh, khách thấy trên app. Tự cắt vuông ở giữa.'))}${field(isP ? L('Tên hàng') : L('Tên món'), 'name', p?.name)}${select(isP ? L('Nhóm (đối tác)') : L('Nhóm'), 'cat', cats.map((c) => [c.id, isP ? `${c.name} · ${byId(D.partners || [], c.partner)?.name || '?'}` : c.name]), p?.cat)}${isP ? `<p class="mut">${L('Bán ở {0} (theo hồ sơ đối tác)', (byId(D.partners || [], PPN)?.stores || []).map((k) => byId(D.stores, k)?.name || k).join(', '))}</p>` : select(L('Bán ở'), 'at', [['', L('Master: mọi cửa hàng, mọi kênh')], ['some', L('Chỉ một số nơi')]], p ? (master(p) ? '' : 'some') : SH ? 'some' : '')}<div id="ats" ${isP ? 'hidden' : ''}>${soldGrid(p && !isP ? p.sold : isP ? {} : SH ? { [SH]: ['*'] } : undefined)}</div>${field(L('Giá'), 'price', p?.price || '', VND)}${isP ? field(L('Số lượng đang có'), 'stock', p?.stock || '', 'inputmode="numeric" maxlength="4" placeholder="0"') : select(L('Cách tính'), 'unit', [['', L('Theo phần')], ['hour', L('Theo giờ')]], p?.unit)}<div class="f"><span>${isP ? L('Phân loại: size, màu… (bỏ trống nếu chỉ có một loại)') : L('Size (bỏ trống nếu chỉ có một giá)')}</span><div id="szs"></div><button class="btn sm" id="addsz">${isP ? L('Thêm phân loại') : L('Thêm size')}</button></div>${D.tops.length && !isP ? `<div class="f"><span>${L('Topping được chọn')}</span></div>${D.tops.map((g) => `<p class="lab">${esc(g.name)}</p><div class="opts">${g.list.map((a) => `<button type="button" data-a="${esc(a.id)}" aria-pressed="${!!p && (p.tops.includes(g.id) || p.tops.includes(a.id))}">${esc(a.name)}</button>`).join('')}</div>`).join('')}` : ''}${isP ? '<div id="cbs" hidden></div>' : `<div class="f"><span>${L('Combo gồm (bỏ trống nếu là món thường)')}</span><div id="cbs"></div><button class="btn sm" id="addcb">${L('Thêm món vào combo')}</button></div>`}${!isP && (can(user, 'recipe') || can(user, 'cost')) ? `${check(L('Mua sẵn về bán, không cần công thức (bánh, cơm, hàng mua ngoài…)'), 'bought', p?.cost != null)}<div id="bcost" hidden>${field(L('Giá vốn mỗi phần (để tính lãi khi bán)'), 'cost', p?.cost ?? '', VND)}</div>` : ''}${check(L('Đang bán'), 'sale', p ? p.sale : true)}`) : itemHead(p) + tabsBar([L('Chi tiết'), L('Topping & combo'), ...(money$ ? [L('Giá vốn')] : []), 'Voice']) + '<div class="stp" data-sp="0">' + fg((`${select(isP ? L('Nhóm (đối tác)') : L('Nhóm'), 'cat', cats.map((c) => [c.id, isP ? `${c.name} · ${byId(D.partners || [], c.partner)?.name || '?'}` : c.name]), p?.cat)}${isP ? `<p class="mut">${L('Bán ở {0} (theo hồ sơ đối tác)', (byId(D.partners || [], PPN)?.stores || []).map((k) => byId(D.stores, k)?.name || k).join(', '))}</p>` : select(L('Bán ở'), 'at', [['', L('Master: mọi cửa hàng, mọi kênh')], ['some', L('Chỉ một số nơi')]], p ? (master(p) ? '' : 'some') : SH ? 'some' : '')}<div id="ats" ${isP ? 'hidden' : ''}>${soldGrid(p && !isP ? p.sold : isP ? {} : SH ? { [SH]: ['*'] } : undefined)}</div>${field(L('Giá'), 'price', p?.price || '', VND)}${isP ? field(L('Số lượng đang có'), 'stock', p?.stock || '', 'inputmode="numeric" maxlength="4" placeholder="0"') : select(L('Cách tính'), 'unit', [['', L('Theo phần')], ['hour', L('Theo giờ')]], p?.unit)}<div class="f"><span>${isP ? L('Phân loại: size, màu… (bỏ trống nếu chỉ có một loại)') : L('Size (bỏ trống nếu chỉ có một giá)')}</span><div id="szs"></div><button class="btn sm" id="addsz">${isP ? L('Thêm phân loại') : L('Thêm size')}</button></div>${check(L('Đang bán'), 'sale', p ? p.sale : true)}`)) + '</div><div class="stp" data-sp="1" hidden>' + fg((`${D.tops.length && !isP ? `<div class="f"><span>${L('Topping được chọn')}</span></div>${D.tops.map((g) => `<p class="lab">${esc(g.name)}</p><div class="opts">${g.list.map((a) => `<button type="button" data-a="${esc(a.id)}" aria-pressed="${!!p && (p.tops.includes(g.id) || p.tops.includes(a.id))}">${esc(a.name)}</button>`).join('')}</div>`).join('')}` : ''}${isP ? '<div id="cbs" hidden></div>' : `<div class="f"><span>${L('Combo gồm (bỏ trống nếu là món thường)')}</span><div id="cbs"></div><button class="btn sm" id="addcb">${L('Thêm món vào combo')}</button></div>`}`)) + '</div>' + (money$ ? `<div class="stp" data-sp="2" hidden>${check(L('Mua sẵn về bán, không cần công thức (bánh, cơm, hàng mua ngoài…)'), 'bought', p?.cost != null)}<div id="bcost" hidden>${field(L('Giá vốn mỗi phần (để tính lãi khi bán)'), 'cost', p?.cost ?? '', VND)}</div><p class="mut" id="rcost">${L('Món này tính giá vốn theo công thức, sửa ở Sản phẩm › Công thức.')}</p></div>` : '') + `<div class="stp" data-sp="${money$ ? 3 : 2}" hidden><div id="says" class="saybox"></div></div>`, buttons: [...(p ? [del('/items/' + p.id, () => pop)] : []),
    { label: L('Lưu'), cls: 'main', act: async () => {
      const sizes = rows(), price = sizes[0]?.price ?? parseMoney(val(pop.main, 'price'));
      if (!price) throw new Error(L('Nhập giá'));
      const some = isP ? 'some' : val(pop.main, 'at'), sold = isP ? Object.fromEntries((byId(D.partners || [], PPN)?.stores || []).map((k) => [k, ['*']])) : some ? readGrid(pop.main) : {}; // hàng ký gửi bán ở các quán ghi trong hồ sơ đối tác
      if (some && !Object.keys(sold).length) throw new Error(isP ? L('Chọn cửa hàng trong hồ sơ đối tác trước') : L('Chọn nơi bán món này'));
      await api('PUT', '/items/' + (p?.id || uid()), { name: val(pop.main, 'name'), cat: val(pop.main, 'cat'), price, sizes, sold, unit: isP ? '' : val(pop.main, 'unit'), ...(isP ? { stock: Number(val(pop.main, 'stock')) || 0 } : {}), ...(photo() === undefined ? {} : { photo: photo() }), tops: isP ? [] : D.tops.flatMap((g) => { const on = g.list.filter((a) => $(`[data-a="${a.id}"]`, pop.main).ariaPressed === 'true').map((a) => a.id); return on.length === g.list.length ? [g.id] : on; }), sale: val(pop.main, 'sale'), combo: combo(), ...(says ? { says: says() } : {}), ...($('[name=bought]', pop.main) ? { cost: val(pop.main, 'bought') ? parseMoney(val(pop.main, 'cost')) : null } : {}) });
      pop.close(); reload();
    } }] });
  const photo = picWire(pop.main, p?.pic ? picUrl(p) : ''), says = isP ? null : sayRows($('#says', pop.main), p);
  const rows = sizeRows(pop.main, p?.sizes || [], isP ? 'S, M, L, Đen…' : 'M, L…'), at = $('[name=at]', pop.main), combo = isP ? () => [] : comboRows(pop.main, p);
  if (at) (at.onchange = () => { $('#ats', pop.main).hidden = !at.value; })();
  const bt = $('[name=bought]', pop.main); if (bt) (bt.onchange = () => { $('#bcost', pop.main).hidden = !bt.checked; if ($('#rcost', pop.main)) $('#rcost', pop.main).hidden = bt.checked; })();
  gridRows(pop.main).forEach(([, c, b]) => (b.onclick = () => { const on = !c.every((x) => x.checked); c.forEach((x) => (x.checked = on)); }));
  pop.main.querySelectorAll('[data-a]').forEach((b) => (b.onclick = () => (b.ariaPressed = String(b.ariaPressed !== 'true'))));
}
// Dạy voice: bấm nút rồi đọc tên món như khách hay gọi, bộ nghe viết ra chữ gì thì giữ đúng chữ đó làm cách gọi của món. Dạy bằng chính cái máy dùng ở quán thì trúng nhất
const sayItems = () => D.items.filter((i) => !i.rd && ['food', undefined].includes(ptypeOf(byId(D.cats, i.cat) || {}))).map((i) => ({ ...i, tops: topsOf(i, D.tops).flatMap((g) => g.list.map((t) => ({ ...t, top: g.id }))) })), sayOwners = (it) => [...it, ...D.tops.flatMap((g) => g.list.map((t) => ({ ...t, top: g.id })))];
function sayRows(box, p) { // p: món, hoặc một topping (có p.top là mã nhóm)
  const SR = window.SpeechRecognition || window.webkitSpeechRecognition; let l = [...(p?.says || [])], rec = null, msg = '', idle, heard = '', fresh = [];
  const put = (t) => {
    const a = voiceAlias(p?.swap ? String(t).replace(/(^|\s)(đổi|thay|sang|qua|thành|bằng|dùng|lại|loại|được không|được hông)(?=\s|$)/gi, ' ').replace(/(^|\s)(đổi|thay|sang|qua|thành|bằng|dùng|lại|loại)(?=\s|$)/gi, ' ') : t); if (a.length < 2) return; const q = (x) => `"${esc(x)}"`; if (l.includes(a)) return (msg = L('{0}: đã có rồi', q(a)));
    const it = sayItems(), own = sayOwners(it).find((i) => i.id !== p?.id && ((i.says || []).includes(a) || vPlain(i.name.toLowerCase()).replace(/[^a-z\d ]/g, '').trim() === vPlain(a))); if (p?.swap) { const o = V_SWAPS.find((x) => x.id !== p.swap && voiceSwapSay(x.id).includes(a)); if (o) return (msg = L('{0} đang là {1}, không dùng được ở đây', q(a), swapName(o.id))); } if (own) return (msg = L('{0} đang là {1}, không dùng được ở đây', q(a), esc(own.name)));
    l.push(a); fresh.push(a); msg = L('Đã thêm {0}. Đọc tiếp cách khác, hoặc bấm Lưu', q(a));
  };
  // Nút Xong: lấy liền câu đang hiện và ghi luôn, khỏi chờ máy nghe ngừng, khỏi bấm Lưu. Mic vẫn mở để đọc cách tiếp theo. Món chưa tạo thì chỉ giữ lại, chờ bấm Lưu
  const done = async () => {
    const t = heard; heard = ''; if (t) put(t); const now = fresh.filter((x) => l.includes(x)), x = rec; if (x) { rec = null; x.abort(); setTimeout(() => { if (box.isConnected && !rec) { const m = msg; listen(); msg = m; wait(); draw(); } }, 200); } draw(); if (!p?.id || !now.length) return;
    try {
      if (p.swap) { await api('PUT', '/swaps/' + p.swap, { set: l }); D.voice = { ...D.voice, [p.swap]: [...l] }; voiceTrain(D.voice); }
      else { for (const say of now) await api('PUT', '/says/' + p.id, { say, top: p.top }); const o = (p.top ? D.tops.find((g) => g.id === p.top)?.list : D.items)?.find((y) => y.id === p.id); if (o) o.says = [...new Set([...(o.says || []), ...now])]; }
      fresh = fresh.filter((y) => !now.includes(y)); msg = L('Đã lưu {0}. Đọc tiếp cách khác', now.map((y) => `"${esc(y)}"`).join(', ')); draw();
    } catch (e) { toast(e.message, true); }
  };
  const stop = () => { clearTimeout(idle); const x = rec; rec = null; if (x) { x.abort(); voiceTone(false); } draw(); }, wait = () => { clearTimeout(idle); idle = setTimeout(stop, 8000); };
  function listen() {
    msg = heard = ''; const me = (rec = new SR()); me.lang = 'vi-VN'; me.interimResults = true; me.continuous = !/Android/i.test(navigator.userAgent); let used = 0;
    me.onresult = (e) => { if (me !== rec) return; wait(); vHot($('.vbtn', box)); const a = [...e.results]; heard = a.slice(used).map((r) => r[0].transcript).join(' ').trim(); if (a.at(-1).isFinal) { a.slice(used).forEach((r) => put(r[0].transcript)); used = a.length; heard = ''; draw(); } else { const m = $('.saym', box), b = $('[data-sd]', box); if (m) m.textContent = heard; if (b) b.hidden = false; } };
    me.onerror = (e) => { if (['not-allowed', 'service-not-allowed', 'audio-capture'].includes(e.error)) { msg = L('Máy chưa cho dùng mic. Mở quyền mic cho trang này, hoặc gõ vào ô dưới'); stop(); } };
    me.onend = () => { if (me !== rec) return; if (heard) put(heard); if (!box.isConnected) return stop(); listen.again = setTimeout(() => { if (me === rec) { const m = msg; listen(); msg = m; draw(); } }, 150); };
    try { me.start(); } catch { rec = null; }
  }
  const draw = () => {
    if (!box.isConnected) return; const typed = $('[name=say]', box)?.value || '';
    box.innerHTML = `<p class="mut">${p?.swap ? L('Đọc tên loại sữa, loại hạt như khách hay nói, mỗi lần một cách, ví dụ "sữa hạt", "oat milk". Nghe được thì máy đổi ly đã gọi sang bản đó, giữ nguyên nóng, ngọt, số lượng.') : p?.top ? L('Đọc như khách hay nói, mỗi lần một cách, ví dụ "nhiều ngọt", "thêm đường". Không cần đọc tên món.') : L('Đọc tên món như khách hay gọi, mỗi lần một cách. Máy nghe ra chữ gì thì nhớ chữ đó, lần sau khách nói vậy là hiểu.')}</p>${SR ? `<div class="saym1"><button type="button" class="vbtn ${rec ? 'on' : ''}" aria-label="${rec ? L('Dừng') : L('Dạy bằng giọng nói')}">${WAVE}</button><p class="saym" aria-live="polite">${msg || (rec ? L('Đang nghe…') : L('Bấm nút rồi đọc'))}</p><button type="button" class="btn main sm" data-sd ${heard || fresh.length ? '' : 'hidden'}>${L('Xong')}</button></div>` : msg ? `<p class="saym">${msg}</p>` : ''}${l.length ? `<div class="bm">${l.map((t, i) => [t, i]).reverse().map(([t, i]) => `<span class="chip on">${esc(t)}<button type="button" data-sx="${i}" aria-label="${L('Xoá')} ${esc(t)}">×</button></span>`).join('')}</div>` : ''}<div class="sayt"><input name="say" maxlength="60" aria-label="${L('Gõ cách gọi')}" placeholder="${L('Hoặc gõ cách gọi, ví dụ: ô môn lát tê')}" value="${esc(typed)}"><button type="button" class="btn sm" data-sa>${L('Thêm')}</button></div>`;
    const b = $('.vbtn', box), inp = $('[name=say]', box); if ($('[data-sd]', box)) $('[data-sd]', box).onclick = done; if (b) b.onclick = () => { if (rec) return stop(); voiceTone(true); listen(); wait(); draw(); };
    box.querySelectorAll('[data-sx]').forEach((x) => (x.onclick = () => { l.splice(x.dataset.sx, 1); fresh = fresh.filter((y) => l.includes(y)); msg = ''; draw(); })); $('[data-sa]', box).onclick = () => { const t = inp.value; inp.value = ''; if (t.trim()) put(t); draw(); }; inp.onkeydown = (e) => { if (e.key === 'Enter') { e.preventDefault(); $('[data-sa]', box).click(); } };
  };
  draw(); return () => { const t = $('[name=say]', box)?.value.trim(); if (t) put(t); if (rec) stop(); return l; };
}
const swapName = (k) => ({ oat: L('Đổi sang sữa hạt'), ro: L('Đổi sang Robusta'), milk: L('Đổi lại sữa thường'), ara: L('Đổi lại hạt thường') })[k];
// Câu khách nói mà máy chưa chắc là món nào, nhiều lần nhất lên đầu: chọn đúng món (hay lựa chọn) là lần sau hiểu
async function missPop() {
  voiceTrain(D.voice); let miss = [], cur = null, get = null; const said = {}, all = [...sayItems(), ...D.tops.flatMap((g) => g.list.map((t) => ({ ...t, top: g.id, grp: g.name })))], opts = [...V_SWAPS.map((x) => ({ v: 'swap:' + x.id, label: swapName(x.id), sub: L('Đổi sữa, đổi hạt') })), ...all.map((x) => ({ v: x.id, label: x.name, sub: x.grp || '' }))];
  const keep = () => { if (cur && get) { const l = get(); if (l.join('|') !== voiceSwapSay(cur).join('|') || said[cur]) said[cur] = l; } }, saveSwap = async (k, set, t) => { await api('PUT', '/swaps/' + k, { set, ...(t ? { t } : {}) }); D.voice = { ...D.voice, [k]: set }; voiceTrain(D.voice); };
  const pop = popup({ cls: 'tbp', title: L('Voice'), body: `${tabsBar([L('Chưa hiểu'), L('Đổi sữa, đổi hạt')])}<div data-sp="0"><p class="mut">${L('Đang tải…')}</p></div><div data-sp="1" hidden><div class="bm sayl"></div><div class="saybox"></div></div>`, buttons: [{ label: L('Lưu'), cls: 'main', act: async () => { keep(); for (const [k, l] of Object.entries(said)) await saveSwap(k, l); pop.close(); toast(L('Đã lưu')); } }] }), m = pop.main;
  const send = async (x, v) => { const k = v?.startsWith?.('swap:') && v.slice(5), o = v && !k && all.find((y) => y.id === v), say = k ? voiceAlias(x.t.replace(/(^|\s)(đổi|thay|sang|qua|thành|bằng|dùng|lại|được không|được hông)(?=\s|$)/gi, ' ')) : voiceAlias(x.t); try { if (k) { await saveSwap(k, [...new Set([...voiceSwapSay(k), say])], x.t); delete said[k]; cur = null; pick(k); toast(L('Từ giờ "{0}" là {1}', say, swapName(k))); } else await api('PUT', '/says/' + (v || 'x'), { t: x.t, ...(o ? { say, top: o.top } : {}) }); if (o) { const r = (o.top ? D.tops.find((g) => g.id === o.top).list : D.items).find((y) => y.id === v); r.says = [...new Set([...(r.says || []), say])]; toast(L('Từ giờ "{0}" là {1}', say, o.name)); } miss = miss.filter((y) => y !== x); draw(); } catch (e) { toast(e.message, true); } };
  const chipsOf = () => { $('.sayl', m).innerHTML = V_SWAPS.map((x) => `<button type="button" class="chip ${x.id === cur ? 'on' : ''}" data-sw="${x.id}" aria-pressed="${x.id === cur}">${swapName(x.id)} · ${(said[x.id] || voiceSwapSay(x.id)).length}</button>`).join(''); m.querySelectorAll('[data-sw]').forEach((b) => (b.onclick = () => pick(b.dataset.sw))); }, pick = (k) => { keep(); cur = k; get = sayRows($('.saybox', m), { id: k, swap: k, name: swapName(k), says: said[k] || voiceSwapSay(k) }); chipsOf(); };
  const draw = () => {
    if (!pop.el.isConnected) return; $('[data-sp="0"]', m).innerHTML = `<p class="mut">${L('Chữ máy nghe được mà chưa chắc là món nào. Chọn đúng món thì lần sau máy hiểu. Không lưu tiếng, không lưu ai nói.')}</p>${miss.map((x, i) => `<div class="saymi"><span><b>${esc(x.t)}</b> <span class="mut">${L('{0} lần', x.n)}</span></span><button type="button" class="btn sm" data-mk="${i}">${L('Chọn món')}</button><button type="button" class="btn sm" data-mx="${i}">${L('Bỏ qua')}</button></div>`).join('') || `<p>${L('Chưa có câu nào')}</p>`}`;
    m.querySelectorAll('[data-mk]').forEach((b) => (b.onclick = async () => { const v = await pickAt(b, opts, ''); if (v) send(miss[b.dataset.mk], v); })); m.querySelectorAll('[data-mx]').forEach((b) => (b.onclick = () => send(miss[b.dataset.mx])));
  };
  pick('oat'); try { miss = (await api('GET', '/says')).miss; draw(); } catch (e) { toast(e.message, true); pop.close(); }
}
// Combo: mỗi dòng một món con, chọn size và số lượng. Không chọn combo khác làm món con
function comboRows(root, p) {
  const box = $('#cbs', root), can = D.items.filter((i) => !i.combo?.length && i.id !== p?.id), szs = (i) => (byId(D.items, i)?.sizes || []).map((z) => [z.id, z.name]);
  const add = (v = {}) => {
    const d = document.createElement('div'); d.className = 'cb';
    d.innerHTML = `<select aria-label="${L('Món')}">${opts([['', L('Chọn món')], ...can.map((i) => [i.id, i.name])], v.item || '')}</select><select aria-label="${L('Size')}"></select><input aria-label="${L('Số lượng')}" inputmode="numeric" value="${v.qty || 1}"><button class="x" aria-label="${L('Xoá dòng')}">×</button>`;
    const [it, sz] = d.querySelectorAll('select'), fill = (k) => { const l = szs(it.value); sz.innerHTML = opts(l.length ? l : [['', '—']], k ?? l[0]?.[0] ?? ''); sz.disabled = !l.length; };
    fill(v.size); it.onchange = () => fill(); $('button', d).onclick = () => d.remove(); box.append(d);
  };
  (p?.combo || []).forEach(add); $('#addcb', root).onclick = () => add();
  return () => [...box.children].map((d) => { const [it, sz] = d.querySelectorAll('select'), q = Number($('input', d).value); return { item: it.value, size: sz.disabled ? '' : sz.value, qty: q }; }).filter((r) => r.item).map((r) => { if (!Number.isInteger(r.qty) || r.qty < 1 || r.qty > 19) throw new Error(L('Số lượng món trong combo từ 1 đến 19')); return r; });
}
// Mỗi dòng: Nhóm; Món; 25000   hoặc   Nhóm; Món; M=25000; L=30000
function parseMenu(t) {
  return t.split('\n').map((l) => l.trim()).filter(Boolean).map((l, n) => {
    const [cat, name, ...pr] = l.split(/[;\t]/).map((x) => x.trim()), ps = pr.filter(Boolean).map((x) => { const m = x.match(/^(?:(.+?)\s*=\s*)?([\d.,\s]+)(k)?đ?$/i); return m && { name: m[1], price: parseMoney(m[2]) * (m[3] ? 1000 : 1) }; });
    if (!cat || !name || !ps.length || ps.some((x) => !x || !x.price) || (ps.length > 1 && ps.some((x) => !x.name))) throw new Error(L('Dòng {0} chưa đúng: {1}', n + 1, l));
    return { cat, name, price: ps[0].price, sizes: ps[0].name ? ps : [] };
  });
}
function importMenu() {
  const pop = popup({ title: L('Nhập danh sách'), body: `<p class="mut">${L('Mỗi dòng một món: Nhóm; Tên món; Giá. Có size thì ghi M=25000; L=30000. Món trùng tên được bỏ qua.')}</p><label class="f"><span>${L('Danh sách món')}</span><textarea name="t"></textarea></label>`, buttons: [{ label: L('Nhập vào'), cls: 'main', act: async () => {
    const rows = parseMenu(val(pop.main, 't')); if (!rows.length) throw new Error(L('Chưa có dòng nào'));
    const { added } = await api('POST', '/import', { rows }); pop.close(); await reload(); toast(L('Đã thêm {0} món', added));
  } }] });
}

function vTop() {
  acts(['n', L('Thêm nhóm topping')]);
  const used = (g) => D.items.filter((p) => p.tops.includes(g.id) || g.list.some((a) => p.tops.includes(a.id))).length;
  $('#sv').innerHTML = grid([[L('Tên nhóm'), 'k'], [L('Lựa chọn'), 'w'], [L('Kiểu chọn'), ''], [L('Số món dùng'), 'n']], D.tops.map((g) => ({ attr: `data-g="${esc(g.id)}"`, c: [esc(g.name), g.list.map((a) => `<span class="op">${esc(a.name)}${a.price ? ` <span class="mut num">${money(a.price)}</span>` : ''}</span>`).join(''), g.one ? L('Chọn một') : L('Chọn nhiều'), L('{0} món', used(g))] })), L('Chưa có topping. Tạo nhóm rồi gắn vào từng món ở tab Món.'));
  $('#n').onclick = () => editTop();
  document.querySelectorAll('[data-g]').forEach((b) => (b.onclick = () => editTop(byId(D.tops, b.dataset.g))));
}
function editTop(g) {
  const said = {}; let cur = null, get = null; const keep = () => { if (!cur || !get) return; const l = get(); if (l.join('|') !== (cur.says || []).join('|') || said[cur.id]) said[cur.id] = l; };
  const live = D.items.filter((p) => p.unit !== 'hour'), has = (p) => !!g && (p.tops.includes(g.id) || g.list.some((a) => p.tops.includes(a.id))), on0 = live.filter(has).map((p) => p.id);
  const cats0 = D.cats.filter((c) => live.some((p) => p.cat === c.id) && live.filter((p) => p.cat === c.id).every(has)).map((c) => c.id);
  const mode0 = !g || on0.length === live.length ? 'all' : live.filter(has).every((p) => cats0.includes(p.cat)) && cats0.length ? 'cats' : 'items';
  const pop = popup({ cls: 'tbp', title: g ? L('Sửa topping: {0}', g.name) : L('Thêm nhóm topping'), body: (g ? tabsBar([L('Topping'), 'Voice']) : '') + '<div data-sp="0">' + fg(`${field(L('Tên nhóm'), 'name', g?.name || 'Topping')}<div class="f"><span>${L('Topping và giá')}</span><div id="szs"></div><button class="btn sm" id="addsz">${L('Thêm dòng')}</button></div>${check(L('Khách chỉ chọn một'), 'one', g?.one)}${chips(L('Áp dụng cho'), 'scope', [['all', L('Tất cả món')], ['cats', L('Theo nhóm món')], ['items', L('Chọn món')]], [mode0], 1)}<div id="tsc"></div>`) + '</div><div data-sp="1" hidden><div class="bm sayl"></div><div class="saybox"></div></div>', buttons: [...(g ? [del('/tops/' + g.id, () => pop)] : []),
    { label: L('Lưu'), cls: 'main', act: async () => { keep(); for (const [k, l] of Object.entries(said)) await api('PUT', '/says/' + k, { top: g.id, set: l }); await api('PUT', '/tops/' + (g?.id || uid()), { name: val(pop.main, 'name'), one: val(pop.main, 'one'), items: chosen(), list: rows() }); pop.close(); reload(); } }] });
  const rows = sizeRows(pop.main, g?.list || [{}], L('Trân châu')), m = pop.main;
  // Dạy voice: chọn một lựa chọn rồi đọc các cách khách hay nói; đổi qua lựa chọn khác vẫn giữ, bấm Lưu mới ghi
  const saysOf = (a) => said[a.id] || a.says || [], pickSay = (a) => { keep(); cur = a; get = sayRows($('.saybox', m), { ...a, says: saysOf(a), top: g.id }); chipsSay(); }, chipsSay = () => { $('.sayl', m).innerHTML = g.list.map((a) => `<button type="button" class="chip ${a === cur ? 'on' : ''}" data-ts="${esc(a.id)}" aria-pressed="${a === cur}">${esc(a.name)} · ${saysOf(a).length}</button>`).join(''); m.querySelectorAll('[data-ts]').forEach((b) => (b.onclick = () => pickSay(g.list.find((a) => a.id === b.dataset.ts)))); };
  if (g?.list.length) pickSay(g.list[0]);
  // Món nào đang dùng nhóm này: theo chế độ đang chọn
  const chosen = () => { const k = picked(m, 'scope')[0]; return k === 'all' ? live.map((p) => p.id) : k === 'cats' ? live.filter((p) => picked(m, 'tc').includes(p.cat)).map((p) => p.id) : picked(m, 'ti'); };
  const paint = () => { const k = picked(m, 'scope')[0]; $('#tsc', m).innerHTML = k === 'cats' ? chips(L('Nhóm món'), 'tc', D.cats.map((c) => [c.id, c.name]), cats0) : k === 'items' ? chips(L('Món '), 'ti', live.map((p) => [p.id, p.name]), on0) : ''; chipTaps(m, (n) => { if (n === 'scope') paint(); }); };
  paint();
}

// Khuyến mãi theo từng nguồn đơn
let PS = '';
const srcs = () => [...D.channels.filter((c) => c.id !== 'lease' && c.id !== 'booking').map((c) => [c.id, L(c.name)]), ['web', L('User App')]]; // 'lease' là bill thu tiền thuê tháng, không khuyến mãi // kênh bán, quản lý ở tab Cửa hàng; 'web' là đơn khách tự gọi trên User App, áp thêm vào kênh tại quán / mang đi của đơn đó
// Người tạo và lúc tạo, cho mọi bảng có tạo dữ liệu: tên đậm, dưới là dd/mm HH:mm
const byAt = (by, at, uid = '', ref = '') => (by || at ? `<span class="nw byw">${esc(by || '')}${chatBtn(by, uid, ref)}${at ? `<br><small class="mut">${new Date(at + 7 * 36e5).toISOString().replace(/^\d+-(\d+)-(\d+)T(\d+:\d+).*/, '$2/$1 $3')}</small>` : ''}</span>` : '');
const dmy = (d) => d.split('-').reverse().slice(0, d.slice(0, 4) === day().slice(0, 4) ? 2 : 3).join('/');
function promoState(p) {
  const [day] = promoTime(Date.now());
  return !p.on ? [L('Đang tắt')] : p.to && day > p.to ? [L('Đã kết thúc')] : p.from && day < p.from ? [L('Sắp chạy')] : [L('Đang chạy'), 'ok'];
}
const short = (l) => l.slice(0, 3).join(', ') + (l.length > 3 ? ' ' + L('và {0} món khác', l.length - 3) : '');
const promoCut = (p) => p.kind === 'bxgy' ? (p.value >= 100 ? L('Mua {0} tặng {1}', p.buy, p.get) : L('Mua {0}, {1} phần tiếp giảm {2}%', p.buy, p.get, p.value)) : p.kind === 'combo' ? L('Combo {0}', money(p.value)) : p.kind === 'percent' ? L('Giảm {0}%', p.value) + (p.cap ? ', ' + L('tối đa {0}', money(p.cap)) : '') : p.kind === 'price' ? L('Đồng giá {0}', money(p.value)) : p.kind === 'item' ? L('Giảm {0} mỗi món', money(p.value)) : p.kind === 'itempct' ? L('Giảm {0} mỗi món', p.value + '%') : L('Giảm {0}', money(p.value));
// Nhãn trên bảng khuyến mãi: mức giảm một nhãn màu (điều kiện ghi nhỏ bên cạnh), kênh bán là nhãn có chấm màu, cửa hàng là nhãn xám
const cutPill = (t, sub = '') => `<span class="pl cut">${t}</span>${sub ? ` <span class="mut">${sub}</span>` : ''}`;
const promoPill = (p) => cutPill(p.kind === 'bxgy' ? (p.value >= 100 ? L('Mua {0} tặng {1}', p.buy, p.get) : p.buy === 1 && p.get === 1 ? L('Món thứ 2 −{0}%', p.value) : L('Mua {0}, {1} phần −{2}%', p.buy, p.get, p.value)) : p.kind === 'combo' ? L('Combo {0}', money(p.value)) : p.kind === 'percent' || p.kind === 'itempct' ? `−${String(p.value).replace('.', ',')}%` : p.kind === 'price' ? L('Đồng giá {0}', money(p.value)) : '−' + money(p.value), [p.cap && p.kind === 'percent' ? L('tối đa {0}', money(p.cap)) : '', p.min ? L('đơn từ {0}', money(p.min)) : ''].filter(Boolean).join(' · '));
const chDot = (n) => (/grab/i.test(n) ? '#00a651' : /shopee/i.test(n) ? '#ee4d2d' : /^be\b/i.test(n) ? '#f2b600' : '#1d5fa8');
const tags = (l) => `<span class="tgs">${l.join('')}</span>`, chTags = (names) => tags(names.filter(Boolean).map((n) => `<span class="chb"><i style="background:${chDot(n)}"></i>${esc(n)}</span>`)), shopTags = (ids) => (ids?.length ? tags(D.stores.filter((s) => ids.includes(s.id)).map((s) => `<span class="pl">${esc(s.name)}</span>`)) : L('Tất cả'));
const DOW = () => [[1, 'T2'], [2, 'T3'], [3, 'T4'], [4, 'T5'], [5, 'T6'], [6, 'T7'], [0, 'CN']].map(([k, t]) => [String(k), L(t)]);
const promoFor = (p, noMin) => p.kind === 'combo' ? [...p.items.map((i) => byId(D.items, i)?.name), ...p.cats.map((c) => byId(D.cats, c)?.name)].filter(Boolean).join(' + ') : [p.items?.length ? short(p.items.map((i) => byId(D.items, i)?.name).filter(Boolean)) : '',
  p.min && !noMin ? L('đơn từ {0}', money(p.min)) : '', p.cats.length ? (p.cats.length > 4 ? L('{0} nhóm món', p.cats.length) : p.cats.map((c) => byId(D.cats, c)?.name).filter(Boolean).join(', ')) : '',
].filter(Boolean).join(' · ') || L('Cả đơn ');
const promoWhen = (p) => [p.from || p.to ? `${p.from ? dmy(p.from) : '…'} → ${p.to ? dmy(p.to) : '…'}` : '', p.t1 ? `${p.t1}–${p.t2}` : '', p.days?.length ? DOW().filter(([k]) => p.days.includes(+k)).map(([, t]) => t).join(' ') : ''].filter(Boolean).join(' · ') || L('Luôn chạy ');
let PMT = 'food'; // Marketing: loại sản phẩm đang xem, cùng chia như Sản phẩm (food | space | partner)
const ptOf = (p) => p.pt || 'food';
// ---- Marketing › Mã giảm giá: lô mã dùng một lần (bán/đổi cho đối tác, quyền lợi nhân viên, chăm sóc khách). Thu ngân nhập mã ở Giảm giá ----
let VB = ''; // lô đang mở
const VSRC = { partner: 'Đối tác (bán, trao đổi)', staff: 'Nhân viên (quyền lợi)', care: 'Chăm sóc khách (làm sai, lỗi món…)' };
const vcut = (b) => (b.kind === 'pct' ? `${b.v}%${b.cap ? ' ' + L('tối đa {0}', money(b.cap)) : ''}` : money(b.v)) + (b.min ? ' · ' + L('đơn từ {0}', money(b.min)) : '');
const vwhen = (b) => [b.from_day || b.from, b.till].some(Boolean) ? `${dmy(b.from_day || b.from || '') || '…'} – ${b.till ? dmy(b.till) : '…'}` : L('Không hạn');
async function vCodes() {
  acts(...(can(user, 'promo') ? [['n', L('Tạo lô mã')], ['ns', L('Phát mã tháng cho nhân viên')]] : []));
  $('#v').innerHTML = `<p class="mut">${L('Mỗi mã dùng đúng một lần, cho cả đơn. Thu ngân bấm Giảm giá › Nhập mã giảm giá. Bill huỷ hay hoàn tiền thì mã dùng lại được.')}</p><div id="vcl"><p class="mut">${L('Đang tải…')}</p></div>`;
  if ($('#n')) $('#n').onclick = () => codesPop(); if ($('#ns')) $('#ns').onclick = () => codesPop(true);
  const r = await api('GET', '/vouchers' + (VB ? '?batch=' + encodeURIComponent(VB) : '')).catch((e) => { toast(e.message, true); return null; }); if (!r || !$('#vcl')) return;
  const open = r.batches.find((b) => b.batch === VB);
  $('#vcl').innerHTML = `${grid([[L('Lô mã'), 'k'], [L('Nguồn'), ''], [L('Giảm'), ''], [L('Hạn'), 'nw'], [L('Cửa hàng '), ''], [L('Mã'), 'n'], [L('Đã dùng'), 'n'], [L('Hết hạn'), 'n'], [L('Thu hồi'), 'n']], r.batches.map((b) => ({ attr: `data-vb="${esc(b.batch)}"`, c: [`<b>${esc(b.batch)}</b>${b.whos > 1 ? `<br><span class="mut">${L('{0} người, mỗi người {1} mã', b.whos, Math.round(b.n / b.whos))}</span>` : b.who_name ? `<br><span class="mut">${esc(b.who_name)}</span>` : ''}`, L(VSRC[b.src]?.split(' (')[0] || b.src), vcut(b), vwhen(b), esc(b.stores.length ? b.stores.map((k) => byId(D.stores, k)?.name || k).join(', ') : L('Tất cả')), b.n, b.used, b.expired, b.gone] })), L('Chưa có lô mã nào. Bấm Tạo lô mã.'))}${open ? codesList(open, r.rows) : ''}`;
  document.querySelectorAll('[data-vb]').forEach((b) => (b.onclick = () => { VB = VB === b.dataset.vb ? '' : b.dataset.vb; vCodes(); }));
  if (open) { if ($('#vcsv')) $('#vcsv').onclick = () => saveCsv('ma-giam-gia-' + open.batch.replace(/\W+/g, '-'), [[L('Mã'), L('Lô mã'), L('Nhân viên / đối tác'), L('Giảm'), L('Hạn'), L('Đã dùng')], ...r.rows.map((v) => [v.code, v.batch, v.who_name || '', vcut(v), v.till ? dmy(v.till) : '', v.used_at ? when(v.used_at) : ''])]); if ($('#vdel')) $('#vdel').onclick = async () => { if (!confirm(L('Thu hồi {0} mã chưa dùng của lô {1}?', open.n - open.used - open.gone, open.batch))) return; await api('DELETE', '/vouchers?batch=' + encodeURIComponent(open.batch)); toast(L('Đã thu hồi')); vCodes(); }; }
}
function codesList(b, rows) {
  const st = (v) => (v.used_at ? pill(L('Đã dùng'), '') + ' ' + esc(when(v.used_at)) + (v.used_store ? ' · ' + esc(byId(D.stores, v.used_store)?.name || '') : '') : v.gone ? pill(L('Thu hồi')) : v.till && v.till < day() ? pill(L('Hết hạn'), 'warn') : pill(L('Còn'), 'ok'));
  return `<h2 class="sec hf"><span>${esc(b.batch)} · ${L('{0} mã', rows.length)}</span><span>${can(user, 'promo') && b.n - b.used - b.gone > 0 ? `<button class="btn sm" id="vdel">${L('Thu hồi mã chưa dùng')}</button> ` : ''}<button class="btn sm" id="vcsv">${L('Tải Excel (CSV)')}</button></span></h2>${b.note ? `<p class="mut">${esc(b.note)}</p>` : ''}${grid([[L('Mã'), 'k num'], [L('Nhân viên / đối tác'), ''], [L('Trạng thái'), 'w']], rows.map((v) => ({ off: !!v.used_at || v.gone, c: [`<b>${esc(v.code)}</b>`, esc(v.who_name || ''), st(v)] })))}`;
}
// Tạo lô: perStaff = quyền lợi tháng, mỗi nhân viên đang làm n mã
function codesPop(perStaff = false) {
  const m0 = day().slice(0, 7), endM = new Date(+m0.slice(0, 4), +m0.slice(5), 0).toLocaleDateString('en-CA'), staff = D.staff.filter((s) => s.active && s.role !== 'owner' && s.role !== 'cashier');
  const pop = popup({ big: true, title: perStaff ? L('Phát mã tháng cho nhân viên') : L('Tạo lô mã giảm giá'), body: fg(`${perStaff ? `<p class="mut">${L('Mỗi nhân viên đang làm ({0} người) nhận số mã dưới đây, mã ghi tên người đó, hạn cuối tháng. Nhân viên thấy mã của mình ở Lịch của tôi.', staff.length)}</p>` : ''}${field(L('Tên lô'), 'name', perStaff ? L('Nhân viên {0}', m0.slice(5) + '/' + m0.slice(0, 4)) : '', 'maxlength="60"')}${perStaff ? '' : select(L('Nguồn'), 'src', Object.entries(VSRC).map(([k, t]) => [k, L(t)]), 'care')}<div class="fc" id="vwho" ${perStaff ? 'hidden' : ''}>${select(L('Phát cho nhân viên'), 'who', staff.map((s) => [s.id, s.name]), staff[0]?.id)}${field(L('Đối tác / ghi chú ai nhận'), 'who2', '', 'maxlength="60"')}</div>${select(L('Giảm theo'), 'kind', [['amt', L('Số tiền (đ)')], ['pct', L('Phần trăm (%)')]], 'amt')}${field(L('Mức giảm'), 'v', '', 'inputmode="numeric" maxlength="11"')}${field(L('Giảm tối đa (đ, cho %)'), 'cap', '', VND)}${field(L('Đơn tối thiểu (đ)'), 'min', '', VND)}${field(perStaff ? L('Số mã mỗi người') : L('Số mã'), 'n', perStaff ? 5 : 10, 'inputmode="numeric" maxlength="3"')}${field(L('Hạn dùng tới'), 'till', perStaff ? endM : '', 'type="date"')}${chips(L('Dùng ở'), 'stores', D.stores.filter((s) => s.active && !s.depot).map((s) => [s.id, s.name]), [])}<p class="mut">${L('Không chọn quán nào là dùng ở mọi quán.')}</p>${wide(field(L('Ghi chú'), 'note', '', 'maxlength="200"'))}`), buttons: [{ label: L('Tạo mã'), cls: 'main', act: async () => {
    const m = pop.main, src = perStaff ? 'staff' : val(m, 'src'), kind = val(m, 'kind');
    const r = await api('POST', '/vouchers', { name: val(m, 'name'), src, per_staff: perStaff, who: src === 'staff' ? val(m, 'who') : val(m, 'who2'), kind, v: kind === 'pct' ? Number(val(m, 'v')) : parseMoney(val(m, 'v')), cap: parseMoney(val(m, 'cap') || '0'), min: parseMoney(val(m, 'min') || '0'), n: Number(val(m, 'n')), till: val(m, 'till'), stores: picked(m, 'stores'), note: val(m, 'note') });
    pop.close(); toast(L('Đã tạo {0} mã', r.n)); VB = val(m, 'name'); vCodes();
  } }] });
  chipTaps(pop.main);
  const m = pop.main, sync = () => { const src = perStaff ? 'staff' : val(m, 'src'); $('[name=who]', m).closest('.f').hidden = src !== 'staff' || perStaff; $('[name=who2]', m).closest('.f').hidden = src === 'staff'; $('[name=cap]', m).closest('.f').hidden = val(m, 'kind') !== 'pct'; };
  if (!perStaff) $('[name=src]', m).onchange = sync; $('[name=kind]', m).onchange = sync; sync();
}
function vPromo() {
  const S = srcs(); if (!S.some(([k]) => k === PS)) PS = '';
  if (!['food', 'space', 'partner'].includes(PMT)) PMT = 'food';
  const name = chName, at = (p, id) => !p.stores?.length || p.stores.includes(id), every = D.promos.filter((p) => p.id !== 'web' && ptOf(p) === PMT && (PMT !== 'partner' || p.partner === PPN) && (!PS || p.sources.includes(PS))), rows = every.filter((p) => (pickedStore() ? at(p, SH) : !coOf() || coStores().some((s) => at(p, s.id))));
  const boxes = myStores().map((s) => { const l = every.filter((p) => at(p, s.id)), on = l.filter((p) => promoState(p)[1]).length; return { id: s.id, name: s.name, n: L('{0} chương trình', l.length), big: L('{0} đang chạy', on) }; }), whole = every.filter((p) => !coOf() || coStores().some((s) => at(p, s.id)));
  const line = (p) => { const [t, c] = promoState(p); return { attr: `data-pr="${esc(p.id)}"`, off: !p.on, c: [esc(p.name), promoPill(p), esc(promoFor(p, 1)), p.sources.length === S.length ? L('Tất cả') : chTags(p.sources.map(name)), shopTags(p.stores), promoWhen(p), pill(t, c)] }; };
  // Mỗi loại một bảng, cột canh thẳng hàng nhau. Ba chương trình có sẵn nằm đầu loại của nó: Giảm tay, Khách tự đặt (trên đơn), Giảm tay theo app
  const isApp = (p) => p.sources.length && p.sources.every((k) => byId(D.channels, k)?.kind === 'app'), kindOf = (p) => (p.hand ? 'hand' : isApp(p) ? 'app' : onSet(p) ? 'set' : onItem(p) ? 'item' : 'bill');
  const bi = PMT === 'food' ? builtin() : {}, own = { hand: PS !== 'web' && bi.hand, bill: (!PS || PS === 'web') && bi.bill, app: (!PS || byId(D.channels, PS)?.kind === 'app') && bi.app }, // đang lọc kênh nào thì chỉ hiện chương trình có sẵn chạy ở kênh đó
     sets = [['hand', L('Thu ngân giảm tay')], ['bill', L('Giảm trên đơn')], ['item', L('Giảm trên món')], ['set', L('Mua tặng, combo')], ['app', L('Giảm trên app')]].map(([k, t]) => [t, [...(own[k] ? [own[k]] : []), ...rows.filter((p) => kindOf(p) === k).map(line)]]).filter(([, l]) => l.length);
  const cols = [[L('Chương trình'), 'k'], [L('Mức giảm'), ''], [L('Áp dụng cho'), ''], [L('Kênh bán '), ''], [L('Cửa hàng '), ''], [L('Thời gian'), ''], [L('Trạng thái'), '']];
  $('#v').innerHTML = `<div class="bar flt fbar">${storeSeg()}${select(L('Kênh bán'), 'psrc', [['', L('Tất cả')], ...S], PS)}</div>${storeBox(withTotal({ n: L('{0} chương trình', whole.length), big: L('{0} đang chạy', whole.filter((p) => promoState(p)[1]).length) }, boxes))}${sets.map(([t, l]) => `<h2 class="sec">${t} <span class="mut">${l.length}</span></h2>${grid(cols, l, '', 'pmg')}`).join('') || grid(cols, [], L('Chưa có chương trình nào'))}<p class="mut">${L('Giảm trên món và combo tính trước, sau đó giảm trên đơn tính trên số còn lại. Món đã được giảm thì không vào bộ mua tặng, combo nữa. Chương trình mặc định tự áp dụng. Nếu nhiều chương trình mặc định cùng chạy trên đơn, Cashier lấy cái giảm nhiều nhất.')}</p>`;
  $('[name=psrc]').onchange = (e) => { PS = e.target.value; vPromo(); };
  if (PMT === 'partner') partnerHead();
  acts(['n', L('Thêm chương trình')]); boxClick(vPromo); $('#n').onclick = () => editPromo();
  // Hai chương trình có sẵn, không xoá được: giảm tay ở quầy (0% là tắt) và giảm theo app (bật/tắt). Người có quyền Thiết lập mới sửa được
  const ok = can(user, 'settings');
  if ($('[data-bi="cut"]')) $('[data-bi="cut"]').onclick = () => ok && cfgPop(L('Giảm tay'), [['cut_max', L('Thu ngân được giảm một món tối đa, %'), 'inputmode="numeric" maxlength="3"'], ['whys', L('Lý do giảm cho thu ngân chọn'), 'list']], vPromo, L('Giảm ngay trên bill, ví dụ món sắp hết hạn. Đặt 0 để tắt. Quản lý không bị giới hạn.'));
  if ($('[data-bi="web"]')) $('[data-bi="web"]').onclick = () => ok && cfgPop(L('User App'), [['web_pct', L('Giảm cả đơn, %'), 'inputmode="numeric" maxlength="3"'], ['web_cap', L('Giảm tối đa, đ'), VND]], vPromo, L('Cho đơn khách tự gọi món trên User App, dù ngồi tại quán hay mang đi. Đặt 0 để tắt. Cashier lấy chương trình giảm nhiều nhất, nên đặt cao hơn tại quầy thì khách tự đặt luôn được ưu đãi hơn.'));
  if ($('[data-bi="app"]')) $('[data-bi="app"]').onclick = () => ok && cfgPop(L('Giảm tay theo app'), [['app_off', L('Thu ngân nhập số giảm app báo trên từng đơn'), 'check']], vPromo, L('Grab, ShopeeFood, Be gộp nhiều chương trình nên không tạo trước được. Thu ngân gõ đúng số app báo, bill ghi "Giảm trên Grab".'));
  document.querySelectorAll('[data-pr]').forEach((b) => (b.onclick = () => editPromo(byId(D.promos, b.dataset.pr))));
}
const builtin = () => { const c = D.cfg, cut = Number(c.cut_max) > 0, app = c.app_off !== '0', wp = Number(c.web_pct) > 0, apps = D.channels.filter((x) => x.kind === 'app').map((x) => x.name);
  const st = (on) => pill(on ? L('Đang chạy') : L('Đang tắt'), on ? 'ok' : ''), all = L('Tất cả');
  return { hand: { attr: 'data-bi="cut"', off: !cut, c: [esc(L('Giảm tay')), cut ? cutPill(L('Tối đa {0}%', c.cut_max)) : '–', L('Một món'), chTags([L('Tại quầy')]), all, L('Luôn chạy '), st(cut)] },
    bill: { attr: 'data-bi="web"', off: !wp, c: [esc(L('User App')), !wp ? '–' : cutPill(`−${c.web_pct}%`, Number(c.web_cap) ? L('tối đa {0}', money(Number(c.web_cap))) : ''), L('Cả đơn '), chTags([L('User App')]), all, L('Luôn chạy '), st(wp)] },
    app: { attr: 'data-bi="app"', off: !app, c: [esc(L('Giảm tay theo app')), cutPill(L('Theo app báo')), L('Cả đơn '), chTags(apps.length ? apps : [L('Kênh app')]), all, L('Luôn chạy '), st(app)] } }; };
function editPromo(p) {
  const S = srcs(), num = VND, none = `placeholder="${L('Không cần')}"`, set = new Set(p?.items), timed = !!(p?.from || p?.to || p?.t1 || p?.days?.length);
  let ty = !p ? 'bill' : onSet(p) ? p.kind : onItem(p) ? 'item' : 'bill', item = ty !== 'bill'; // bill: trên đơn, item: trên món, bxgy: mua X tặng Y, combo: giá trọn bộ
  const TY = [['bill', L('Giảm trên đơn'), L('Trừ vào tổng đơn. Mỗi đơn chỉ dùng một.')], ['item', L('Giảm trên món'), L('Trừ vào từng món đã chọn. Vẫn cộng thêm giảm trên đơn.')], ['bxgy', L('Mua X tặng Y'), L('Mua 2 tặng 1, hoặc món thứ hai giảm nửa giá. Phần rẻ hơn được giảm.')], ['combo', L('Combo giá cố định'), L('Mỗi nhóm hoặc món đã chọn lấy một phần, cả bộ một giá.')]];
  const pt = p ? ptOf(p) : PMT, myCats = D.cats.filter((c) => ptypeOf(c) === pt && (pt !== 'partner' || c.partner === (p?.partner || PPN))), here = myCats.map((c) => [c, D.items.filter((x) => x.cat === c.id)]).filter(([, l]) => l.length), part = p?.items?.length ? 'items' : p?.cats.length ? 'cats' : '';
  const whole = pt === 'space' ? L('Cả phần đặt phòng') : pt === 'partner' ? L('Mọi hàng của đối tác') : L('Cả đơn'); // "cả đơn" chỉ tính các dòng thuộc loại này
  const pop = popup({ big: true, title: !p ? L('Thêm chương trình') : L('Sửa {0}', TY.find(([k]) => k === ty)[1].replace(/^./, (c) => c.toLowerCase())), body: `${p ? '' : `<div class="kinds">${TY.map(([k, t, s]) => `<button type="button" data-on="${k}" aria-pressed="${k === ty}"><b>${t}</b><span class="mut">${s}</span></button>`).join('')}</div>`}
    <div class="fg"><section class="fs">${field(L('Tên chương trình'), 'name', p?.name, 'maxlength="60"')}
    <div class="two" id="bxg">${field(L('Mua (phần)'), 'buy', p?.buy || 2, 'inputmode="numeric" maxlength="2"')}${field(L('Tặng / giảm (phần)'), 'get', p?.get || 1, 'inputmode="numeric" maxlength="2"')}</div>
    <div class="f"><span id="mlab">${L('Mức giảm')}</span><div class="much"><div class="opts" data-chips="kb" data-one>${[['percent', '%'], ['amount', 'đ']].map(([k, t]) => `<button type="button" data-v="${k}" aria-pressed="${(p && !item ? p.kind : 'percent') === k}">${t}</button>`).join('')}</div><div class="opts" data-chips="ki" data-one>${[['item', L('Bớt đ')], ['itempct', L('Bớt %')], ['price', L('Giá mới')]].map(([k, t]) => `<button type="button" data-v="${k}" aria-pressed="${(item ? p.kind : 'item') === k}">${t}</button>`).join('')}</div><input name="value" aria-label="${L('Mức giảm')}" value="${vnd(p?.value || '')}" ${num}></div></div>
    ${chips(L('Món được giảm'), 'pb', [['', whole], ['cats', L('Một số nhóm')], ['items', L('Một số món')]], [part], 1)}${chips(L('Món được giảm'), 'pi', [['items', L('Chọn món')], ['cats', L('Chọn nhóm món')]], p?.kind === 'combo' ? ['items', 'cats'].filter((k) => p[k].length) : [part || 'items'], 1)}
    <div class="pickbox" id="pcats"><div class="opts" data-chips="cats">${myCats.map((c) => `<button type="button" data-v="${esc(c.id)}" aria-pressed="${!!p?.cats.includes(c.id)}">${esc(c.name)}</button>`).join('')}</div></div>
    <p class="lab" id="pcount"></p><div class="pickbox" id="pitems">${findBox('pq', L('Tìm món'), L('Tìm món'))}${here.map(([c, l]) => `<div data-g><p class="lab">${esc(c.name)}</p><div class="opts">${l.map((x) => `<button type="button" data-pi="${esc(x.id)}" aria-pressed="${set.has(x.id)}">${esc(x.name)}</button>`).join('')}</div></div>`).join('')}</div>
    <div id="lims">${field(L('Đơn tối thiểu'), 'min', p?.min || '', num + ' ' + none)}<div id="capb">${field(L('Giảm tối đa'), 'cap', p?.cap || '', num + ` placeholder="${L('Không giới hạn')}"`)}</div></div>
    </section><section class="fs">${chips(L('Cách áp dụng'), 'hand', [['', L('Mặc định, tự áp dụng')], ['1', L('Thu ngân chọn')]], [p?.hand ? '1' : ''], 1)}
    ${chips(L('Cửa hàng'), 'stores', [['', L('Tất cả')], ...D.stores.map((s) => [s.id, s.name])], p?.stores?.length ? p.stores : [''])}
    ${chips(L('Kênh bán'), 'src', S, p ? p.sources : PS ? [PS] : D.channels.filter((c) => c.kind !== 'app').map((c) => c.id))}<p class="mut">${L('Chỉ chọn "User App" thì chương trình dành riêng cho khách tự gọi món trên User App; Cashier lấy chương trình giảm nhiều nhất nên đặt mức cao hơn tại quầy.')}</p>
    <div id="pfee">${field(L('Hoa hồng app thu thêm (%)'), 'fee', p?.fee || '', 'inputmode="decimal" maxlength="6" placeholder="0"')}<p class="mut">${L('Tham gia chương trình của ShopeeFood, Grab… thường bị trừ thêm 2–3% hoa hồng. Nhập ở đây: mỗi bill của kênh đó, ở quán đã chọn, trong thời gian chạy sẽ cộng thêm % này vào hoa hồng theo hợp đồng.')}</p></div>
    ${chips(L('Thời gian'), 'when', [['', L('Luôn chạy')], ['1', L('Đặt ngày giờ')]], [timed ? '1' : ''], 1)}
    <div id="times">${field(L('Từ ngày'), 'from', p?.from, 'type="date"')}${field(L('Đến hết ngày'), 'to', p?.to, 'type="date"')}${field(L('Từ giờ'), 't1', p?.t1, 'type="time"')}${field(L('Đến giờ'), 't2', p?.t2, 'type="time"')}${chips(L('Chỉ các thứ (không chọn là mọi ngày)'), 'days', DOW(), (p?.days || []).map(String))}</div>
    ${check(L('Đang bật'), 'on', p ? p.on : true)}</section></div>`, buttons: [...(p ? [del('/promos/' + p.id, () => pop)] : []),
    { label: L('Lưu'), cls: 'main', act: async () => {
      const m = pop.main, kind = ty === 'bxgy' || ty === 'combo' ? ty : picked(m, item ? 'ki' : 'kb')[0], by = picked(m, item ? 'pi' : 'pb')[0], time = !!picked(m, 'when')[0], at = (k) => (time ? val(m, k) : ''), sources = picked(m, 'src');
      const cats = by === 'cats' ? picked(m, 'cats') : pt === 'partner' && by === '' ? myCats.map((c) => c.id) : [], items = by === 'items' ? [...set] : []; // hàng ký gửi "cả phần" = mọi nhóm của đối tác này
      if (!val(m, 'name')) throw new Error(L('Nhập tên chương trình')); if (!parseMoney(val(m, 'value'))) throw new Error(L('Nhập mức giảm'));
      if (by === 'cats' && !cats.length) throw new Error(L('Chọn ít nhất một nhóm món')); if (by === 'items' && !items.length) throw new Error(L('Chọn ít nhất một món'));
      if (ty === 'combo' && cats.length + items.length < 2) throw new Error(L('Combo cần ít nhất hai món hoặc hai nhóm món'));
      if (!sources.length) throw new Error(L('Chọn ít nhất một kênh bán'));
      await api('PUT', '/promos/' + (p?.id || uid()), { name: val(m, 'name'), pt, partner: pt === 'partner' ? (p?.partner || PPN) : '', sources, kind, value: parseMoney(val(m, 'value')), min: parseMoney(val(m, 'min')), cap: kind === 'percent' ? parseMoney(val(m, 'cap')) : 0, from: at('from'), to: at('to'), t1: at('t1'), t2: at('t2'), days: time ? picked(m, 'days').map(Number) : [], ...(ty === 'bxgy' ? { buy: Number(val(m, 'buy')), get: Number(val(m, 'get')) } : {}), cats, items, hand: !!picked(m, 'hand')[0], stores: picked(m, 'stores').filter(Boolean), on: val(m, 'on'), fee: $('#pfee', m).hidden ? 0 : dec(val(m, 'fee')) });
      pop.close(); reload();
    } }] });
  const m = pop.main, box = $('#pq', m);
  const sync = () => {
    const by = picked(m, item ? 'pi' : 'pb')[0], hide = (q, v) => ($(q, m).hidden = v);
    hide('[data-chips=kb]', item); hide('[data-chips=ki]', ty !== 'item'); hide('#bxg', ty !== 'bxgy'); $('#mlab', m).textContent = ty === 'bxgy' ? L('Giảm phần tặng (%), 100 là miễn phí') : ty === 'combo' ? L('Giá cả bộ (đ)') : L('Mức giảm'); $('[data-f=pi] > span', m).textContent = ty === 'combo' ? L('Bộ gồm (mỗi thứ một phần)') : L('Món được giảm'); hide('[data-f=pb]', item); hide('[data-f=pi]', !item);
    hide('#pcats', by !== 'cats'); hide('#pitems', by !== 'items'); hide('#pcount', by !== 'items'); $('#pcount', m).textContent = L('Đã chọn {0} món', set.size);
    hide('#lims', item && !p?.min); hide('#capb', item || picked(m, 'kb')[0] !== 'percent'); hide('#times', !picked(m, 'when')[0]); hide('#pfee', !picked(m, 'src').some((k) => byId(D.channels, k)?.kind === 'app'));
  };
  chipTaps(m, sync); sync();
  m.querySelectorAll('[data-on]').forEach((b) => (b.onclick = () => { ty = b.dataset.on; item = ty !== 'bill'; if (ty === 'bxgy' && !val(m, 'value')) $('[name=value]', m).value = '100'; m.querySelectorAll('[data-on]').forEach((x) => x.setAttribute('aria-pressed', x === b)); sync(); }));
  m.querySelectorAll('[data-pi]').forEach((b) => (b.onclick = () => { const i = b.dataset.pi; set.has(i) ? set.delete(i) : set.add(i); b.setAttribute('aria-pressed', set.has(i)); sync(); }));
  box.oninput = () => { const q = plain(box.value.trim()); m.querySelectorAll('[data-g]').forEach((g) => { let any = false; g.querySelectorAll('[data-pi]').forEach((b) => { b.hidden = !plain(b.textContent).includes(q); any ||= !b.hidden; }); g.hidden = !any; }); };
}

// Bán hàng › Kênh bán. Chọn kênh cho từng cửa hàng lúc sửa cửa hàng.
const KIND = { counter: 'Khách trả tại quán', app: 'Khách trả qua app, đơn có mã riêng' };
function vChannels() {
  acts(['n', L('Thêm kênh')], ...(user.role === 'owner' ? [['rf', L('Tính lại hoa hồng')]] : []));
  if ($('#rf')) $('#rf').onclick = () => { // hoa hồng đã ghi trong bill; đổi % kênh hay chương trình thì áp lại cho một khoảng ngày
    const pop = popup({ title: L('Tính lại hoa hồng'), body: fg(`<p class="mut">${L('Hoa hồng app được ghi vào từng bill lúc tạo. Sau khi đổi % ở kênh hoặc % thêm của chương trình, bấm đây để áp thiết lập hiện tại cho các bill trong khoảng ngày (mọi quán, mọi kênh).')}</p>${field(L('Từ ngày'), 'from', day().slice(0, 8) + '01', 'type="date"')}${field(L('Đến ngày'), 'to', day(), 'type="date"')}`), buttons: [{ label: L('Tính lại'), cls: 'main', act: async () => { const r = await api('POST', '/channels/recalc', { from: val(pop.main, 'from'), to: val(pop.main, 'to') }); pop.close(); toast(L('Đã xem {0} bill, sửa {1}', r.n, r.changed)); } }] });
  };
  $('#sv').innerHTML = grid([[L('Kênh bán '), 'k'], ...(D.brands?.length ? [[L('Thương hiệu'), '']] : []), [L('Cách thanh toán'), ''], [L('Phí sàn'), 'n'], [L('Cửa hàng '), 'w']], D.channels.map((c) => ({ attr: `data-ch="${esc(c.id)}"`, c: [`<span class="chn">${logoImg(c, 'lp')}${esc(L(c.name))}</span>`, ...(D.brands?.length ? [brandTag(c.brand) || none] : []), L(KIND[c.kind]), feeText(c) || none, esc(D.stores.filter((s) => s.channels.includes(c.id)).map((s) => s.name).join(', ')) || `<span class="mut">${L('Chưa cửa hàng nào bán')}</span>`] })));
  $('#n').onclick = () => editChannel();
  document.querySelectorAll('[data-ch]').forEach((b) => (b.onclick = () => editChannel(byId(D.channels, b.dataset.ch))));
}
// Phí sàn của một kênh ở một cửa hàng: cửa hàng không ghi thì lấy phí chung của kênh
const feeAt = (c, s) => { const v = JSON.parse(s.fees || '{}')[c.id]; return v ?? c.fee ?? 0; };
const feeText = (c) => { if (c.kind !== 'app') return ''; const l = [...new Set(D.stores.filter((s) => s.channels.includes(c.id)).map((s) => feeAt(c, s)))].sort((a, b) => a - b); return l.length && l.some(Boolean) ? l.map((x) => numOf(x) + '%').join(', ') + (c.fvat ? ` <span class="mut">+ VAT ${numOf(c.fvat)}% = ${l.map((x) => numOf(Math.round(x * (1 + c.fvat / 100) * 100) / 100) + '%').join(', ')}</span>` : '') : ''; }; // % hợp đồng, và tỷ lệ thực trừ sau VAT trên phí
function editChannel(c) {
  const shops = c ? D.stores.filter((s) => s.channels.includes(c.id)) : [], pc = (v) => (v ? String(v).replace('.', ',') : '');
  const pop = popup({ big: true, title: c ? L('Sửa kênh') : L('Thêm kênh'), body: fg(`${picBox(L('Logo'), L('Hiện ở Cashier khi chọn kênh. Tự cắt vuông ở giữa.'))}${field(L('Tên kênh'), 'name', c?.name, 'maxlength="30"')}${D.brands?.length ? select(L('Thương hiệu'), 'brand', brandOpts(L('Chung (quầy, mọi thương hiệu)')), c?.brand || '') : ''}${c ? `<p class="mut">${L(KIND[c.kind])}</p>` : wide(select(L('Cách trả tiền'), 'kind', Object.entries(KIND).map(([k, t]) => [k, L(t)]), 'app')) + `<p class="mut">${L('Lưu xong, mở từng cửa hàng và chọn kênh này để bắt đầu bán.')}</p>`}${!c || c.kind === 'app' ? (shops.length ? `<p class="lab">${L('Phí sàn (%) từng cửa hàng')}</p>${shops.map((s) => field(esc(s.name), 'fee_' + s.id, pc(feeAt(c, s)), 'inputmode="decimal" maxlength="5" placeholder="0"')).join('')}` : field(L('Phí sàn (%)'), 'fee', pc(c?.fee), 'inputmode="decimal" maxlength="5" placeholder="0"')) + field(L('VAT app thu trên phí (%)'), 'fvat', pc(c?.fvat), 'inputmode="decimal" maxlength="5" placeholder="0"') + `<p class="mut">${L('Nhập % hoa hồng theo hợp đồng (Grab 13,63). App thu thêm VAT trên tiền phí (8% tới hết 2026, tự lên 10% từ 1/1/2027): mỗi bill ghi hoa hồng + VAT phí = số app thực trừ; phần VAT phí kê vào VAT mua vào ở Tài chính › VAT. Chương trình khuyến mãi app có % thu thêm thì cộng vào.')}</p>` + check(L('Không cần nhập mã đơn'), 'noid', c?.noid) + check(L('Thu ngân gõ số app trừ trên từng bill (app hiện sẵn số, như Shopee); bỏ trống thì tính theo % ở trên'), 'askfee', c?.askfee) : ''}`), buttons: [...(c ? [del('/channels/' + c.id, () => pop)] : []),
    { label: L('Lưu'), cls: 'main', act: async () => { await api('PUT', '/channels/' + (c?.id || uid()), { name: val(pop.main, 'name'), kind: c?.kind || val(pop.main, 'kind'), fee: $('[name=fee]', pop.main) ? dec(val(pop.main, 'fee') || '0') : c?.fee || 0, fees: Object.fromEntries(shops.filter((s) => $(`[name="fee_${s.id}"]`, pop.main)).map((s) => [s.id, dec(val(pop.main, 'fee_' + s.id) || '0')])), fvat: $('[name=fvat]', pop.main) ? dec(val(pop.main, 'fvat') || '0') : c?.fvat || 0, askfee: !!$('[name=askfee]', pop.main)?.checked, noid: !!$('[name=noid]', pop.main)?.checked, brand: $('[name=brand]', pop.main) ? val(pop.main, 'brand') : c?.brand || '', ...(logo() === undefined ? {} : { photo: logo() }) }); pop.close(); reload(); } }] });
  const logo = picWire(pop.main, logoUrl(c));
}
// Cửa hàng. Món Master bán ở mọi cửa hàng, món riêng thì chọn cửa hàng trong lúc sửa món.
function vStoreList() {
  const own = (s) => D.items.filter((p) => p.sold[s.id]).length, chs = (s) => srcs().filter(([k]) => s.channels.includes(k)).map(([, t]) => t).join(', ');
  acts(['n', L('Thêm cửa hàng')]);
  const none = '<span class="mut">–</span>';
  $('#sv').innerHTML = grid([[L('Cửa hàng '), 'k'], [L('Công ty'), ''], [L('Địa chỉ'), 'w'], [L('Điện thoại'), 'lo'], [L('Giờ mở cửa '), 'nw'], [L('Các ca'), 'lo nw'], [L('Kênh bán '), 'w'], [L('Món riêng'), 'n'], [L('Máy in'), ''], [L('Trạng thái'), '']], coStores().map((s) => ({ attr: `data-s="${esc(s.id)}"`, off: !s.active, c: [esc(s.name), esc(s.company_name || '') || none, esc(s.address || '') || none, esc(s.phone || '') || none, hoursOf(s) || none, D.shifts ? shiftsOf(s.id).map((x) => `${esc(x.name)} ${x.t1}–${x.t2}`).join('<br>') || none : none, esc(chs(s)), own(s) || none, [s.printer ? L('Bill') : '', s.tprinter ? L('Tem') : ''].filter(Boolean).join(', ') || none, s.depot ? pill(L('Kho tổng')) : s.active ? pill(L('Đang mở'), 'ok') : pill(L('Đang đóng'))] })));
  $('#n').onclick = () => editStore();
  document.querySelectorAll('[data-s]').forEach((b) => (b.onclick = () => editStore(byId(D.stores, b.dataset.s))));
}
function editStore(s) {
  let storePics;
  const cos = s ? D.companies : [['', L('Chọn công ty')]].map(([id, name]) => ({ id, name })).concat(D.companies);
  const save = async () => {
    const m = pop.main, channels = srcs().filter(([k]) => val(m, 'ch_' + k)).map(([k]) => k); if (!channels.length && !val(m, 'depot')) throw new Error(L('Chọn ít nhất một kênh')); if (!val(m, 'open') !== !val(m, 'close')) throw new Error(L('Nhập cả giờ mở cửa và giờ đóng cửa'));
    await api('PUT', '/stores/' + sid, { einv_from: val(m, 'einv_from'), wifi: val(m, 'wifi'), wifi_pass: val(m, 'wifi_pass'), name: val(m, 'name'), full: val(m, 'full'), company: val(m, 'company'), address: val(m, 'address'), phone: val(m, 'phone'), active: val(m, 'active'), channels, ...Object.fromEntries(['open', 'close', 'tables', 'printer', 'paper', 'ticket', 'drawer', 'net', 'tprinter', 'tpaper', 'tlate', 'bill', 'booking', 'lease', 'city', 'depot', 'partner', 'grab_id', 'grab_mid', 'shopee_id', ...(D.web ? ['web'] : [])].map((k) => [k, val(m, k)])) });
    const sp = storePics?.(); if (sp) await api('PUT', '/storepics/' + sid, sp);
  };
  // Hai máy in cùng một kiểu cài đặt. k: '' là máy in bill, 't' là máy in tem dán ly
  const printerBox = (k, title, hint, more = '') => { const st = s?.[k + 'status']; return `<h3>${title}</h3><p class="mut">${hint}</p>${check(L('Dùng máy in này'), k + 'printer', s?.[k + 'printer'])}<div class="fg" id="${k}prn">${s ? `<p class="mut">${st.online ? LE(st.error) || (k === 't' ? L('Máy in tem đang kết nối') : L('Máy in đang kết nối')) : k === 't' ? L('Máy in tem chưa kết nối') : L('Máy in chưa kết nối')}</p>` : ''}${select(L('Khổ giấy'), k + 'paper', k === 't' ? [['58', '58 mm'], ['40', '40 mm']] : [['80', '80 mm'], ['58', '58 mm']], s?.[k + 'paper'])}${more}${s ? `<button type="button" class="btn sm" data-test="${k}">${L('In thử')}</button>` : ''}</div>`; };
  // Hai cách nối máy in: app GAM Print trên máy tính Windows của quán, hoặc máy in Epson tự nhận bill từ cloud
  const url = (t, p) => `<label class="f"><span>${t}</span><input class="purl" readonly value="${esc(location.origin + s[p])}"></label>`;
  const link = `<h3>${L('Nối máy in')}</h3>${s ? `<p class="mut">${L('Trên máy tính Windows ở quán: tải GAM Print, mở lên, dán mã kết nối, rồi chọn máy in.')}</p>${url(L('Mã kết nối'), 'pcpath')}<a class="btn sm" href="/gam-print.exe" download>${L('Tải GAM Print')}</a><details class="eps"><summary>${L('Dùng máy in Epson in qua cloud, không cần máy tính')}</summary><div class="fg">${url(L('URL cho máy in bill'), 'path')}${url(L('URL cho máy in tem'), 'tpath')}</div></details>` : `<p class="mut">${L('Lưu cửa hàng rồi mở lại để lấy mã kết nối.')}</p>`}`;
  // Bốn tab: Thông tin (tên, liên hệ, giờ), Hình ảnh (ảnh bìa, bộ ảnh cho User App), Kênh bán (kênh, User App đặt món), Máy in và thiết bị
  const info = fg(`<h3>${L('Tên và liên hệ')}</h3>${field(L('Tên ngắn (NGT, DBP…)'), 'name', s?.name, 'maxlength="30"')}${field(L('Thành phố / khu vực (gom khi có nhiều cửa hàng)'), 'city', s?.city, 'maxlength="40" placeholder="Sài Gòn"')}${field(L('Tên đầy đủ (hiện cho khách)'), 'full', s?.full || '', 'maxlength="60" placeholder="GAM Coffee - Nguyễn Gia Trí"')}${field(L('Địa chỉ'), 'address', s?.address, 'maxlength="120"')}${field(L('Điện thoại'), 'phone', s?.phone, 'inputmode="tel" maxlength="20"')}${select(L('Công ty'), 'company', cos.map((c) => [c.id, c.name]), s?.company)}${field(L('Hoá đơn điện tử: phát hành từ ngày'), 'einv_from', s?.einv_from || '', 'type="date"')}
    <h3>${L('Giờ và hoạt động')}</h3>${field(L('Giờ mở cửa'), 'open', s?.open, 'type="time"')}${field(L('Giờ đóng cửa'), 'close', s?.close, 'type="time"')}<p class="mut">${L('Các ca của cửa hàng nằm ở Ca làm › Ca của quán.')}</p>${check(L('Đang mở'), 'active', s ? s.active : true)}`);
  const pics = `<h3>${L('Ảnh cho User App')}</h3><p class="mut">${L('Ảnh bìa hiện dưới ô tìm món. Bộ ảnh hiện khi khách bấm vào tên quán.')}</p><div id="spics"></div>`;
  const chans = fg(`<h3>${L('Kênh bán')}</h3><p class="mut">${L('Các kênh quán này bán. Thu ngân chỉ thấy các kênh được chọn.')}</p><div class="chks">${srcs().map(([k, t]) => check(esc(t), 'ch_' + k, s ? s.channels.includes(k) : true)).join('')}</div>${field(L('Mã quán trên trang Grab Merchant'), 'grab_id', s?.grab_id, 'maxlength="40" placeholder="5-C8ATRFJWJCDDAN" autocomplete="off"')}${field(L('merchantID trong Grab API'), 'grab_mid', s?.grab_mid, 'maxlength="40" placeholder="1-CYNGRUNGSBCCC" autocomplete="off"')}${wide(field(L('Store ID trong ShopeeFood API'), 'shopee_id', s?.shopee_id, 'maxlength="40" autocomplete="off"'))}<div id="dinein"><h3>${L('Tại quán')}</h3>${field(L('Số bàn (0 là không chọn bàn)'), 'tables', s?.tables ?? 0, 'inputmode="numeric" maxlength="3"')}<p class="mut">${L('Có số bàn thì Cashier có thêm tab Bàn: gọi tại bàn, gửi bếp dần, bill treo ở bàn tới khi khách tính tiền.')}</p></div><h3>${L('Kho')}</h3>${check(L('Kho tổng: chỉ nhập hàng và chuyển kho, không bán (không hiện ở Cashier, web)'), 'depot', s?.depot)}<p class="mut">${L('Bật thì Admin có mục Bán hàng › Đặt phòng, Cashier có nhóm Đặt phòng, trang khách và Meet at Cafe hiện phòng của quán. Tắt thì ẩn hết.')}</p>${!D.web ? '' : `<h3>${L('User App')}</h3>${check(L('Nhận đơn khách tự gọi từ gamcoffee.com'), 'web', s?.web)}<p class="mut">${L('Khách chọn món và chuyển khoản trên điện thoại. Thu ngân thấy tiền vào thì nhận đơn, bếp làm xong bấm báo khách xuống lấy.')}</p>${s?.web && !D.companies.find((c) => c.id === s.company)?.bank_acc ? `<p class="err">${L('Công ty của quán chưa có tài khoản ngân hàng nên khách chưa đặt được. Nhập ở Thiết lập › Công ty.')}</p>` : ''}${s ? `<button type="button" class="btn sm" id="qrs">${L('Mã QR gọi món')}</button>` : ''}`}`);
  const extra = fg(`<h3>${L('Bán thêm ngoài F&B')}</h3><p class="mut">${L('Quán nào bật thì quán đó bán; menu Sản phẩm hiện mục tương ứng khi có ít nhất một quán bật.')}</p>${check(L('Cho thuê theo giờ: phòng họp, TV… khách đặt trước (Bookings)'), 'booking', s?.booking)}<p class="mut">${L('Khách đặt trước trên web, thu ngân thấy ở tab Đặt phòng; phòng, thiết bị khai ở Sản phẩm › Cho thuê.')}</p>${check(L('Cho thuê theo tháng: phòng, tầng cho thuê dài hạn theo hợp đồng'), 'lease', s?.lease)}<p class="mut">${L('Hợp đồng và thu tiền hàng tháng ở Bán hàng › Đặt phòng; phòng, tầng khai ở Sản phẩm › Cho thuê, tính theo Mỗi tháng.')}</p>${check(L('Hàng ký gửi của đối tác: thời trang, quà… (đối tác nhận % theo nhóm hàng)'), 'partner', s?.partner)}<p class="mut">${L('Nhóm hàng ký gửi và % của đối tác khai ở Sản phẩm › Hàng ký gửi.')}</p>`);
  const devs = fg(`<h3>${L('Bill cho khách')}</h3>${select(L('Khách nhận bill bằng'), 'bill', [['print', L('In bill giấy')], ['qr', L('Mã QR (khách quét, bill trên điện thoại)')], ['both', L('Cả hai')]], s?.bill || 'print')}<p class="mut">${L('Chọn mã QR thì thu tiền xong màn hình khách hiện mã, khách quét là mở bill trên web của quán: món nào xong, tiền, giảm giá. Phiếu bếp vẫn in như thường.')}</p>${printerBox('', L('Máy in bill'), L('Bill cho khách và phiếu bếp ra liền nhau'), `${check(L('In kèm phiếu bếp'), 'ticket', s ? s.ticket : true)}${check(L('Mở két khi thu tiền mặt'), 'drawer', s?.drawer)}${field(L('Tên wifi (in cuối bill)'), 'wifi', s?.wifi || '', 'maxlength="40" autocomplete="off"')}${field(L('Mật khẩu wifi'), 'wifi_pass', s?.wifi_pass || '', 'maxlength="40" autocomplete="off"')}${field(L('Máy in Wi‑Fi qua Internet (không cần máy tính)'), 'net', s?.net || '', 'placeholder="113.161.20.5:39100" maxlength="110" autocapitalize="off" spellcheck="false"')}<p class="mut">${L('Để trống nếu in qua GAM Print hoặc Epson. Điền địa chỉ IP công khai (hoặc tên miền DDNS) và cổng đã mở trên router tới máy in, cổng 9100.')}</p>`)}
    ${printerBox('t', L('Máy in tem'), L('Mỗi ly một tem: số đơn, tên món, topping, ghi chú. Chọn nhóm có tem ở Menu, bấm tên nhóm.'), select(L('In tem khi'), 'tlate', [['1', L('Bếp bấm ▶ từng món')], ['2', L('Bếp bấm nút In tem')], ['0', L('Thu tiền xong')]], String(s ? (s.tlate === true ? 1 : s.tlate || 0) : 1)))}${link}`);
  const sid = s?.id || uid(), pop = popup({ big: true, cls: 'stpop', title: s ? L('Sửa cửa hàng') : L('Thêm cửa hàng'), body: `${tabsBar([L('Thông tin'), L('Hình ảnh'), L('Kênh bán'), L('Máy in & thiết bị'), L('Bán thêm')])}<div class="stp" data-sp="0">${info}</div><div class="stp" data-sp="1" hidden>${pics}</div><div class="stp" data-sp="2" hidden>${chans}</div><div class="stp" data-sp="3" hidden>${devs}</div><div class="stp" data-sp="4" hidden>${extra}</div>`, buttons: [
    { label: L('Lưu'), cls: 'main', act: async () => { await save(); pop.close(); reload(); } }] });
  const m = pop.main, sync = () => { for (const k of ['', 't']) $(`#${k}prn`, m).hidden = !val(m, k + 'printer'); }; 
  storePics = picsWire($('#spics', m), s);
  $('[name=printer]', m).onchange = $('[name=tprinter]', m).onchange = sync; sync();
  const din = $('[name=ch_dine_in]', m); if (din) { const t = () => ($('#dinein', m).hidden = !din.checked); din.addEventListener('change', t); t(); } // số bàn chỉ cần khi quán bán tại chỗ
  if (!s) return;
  if ($('#qrs', m)) $('#qrs', m).onclick = () => shopQr(s);
  m.querySelectorAll('.purl').forEach((b) => (b.onfocus = (e) => e.target.select()));
  m.querySelectorAll('[data-test]').forEach((b) => (b.onclick = async () => {
    b.disabled = true; const k = b.dataset.test, now = new Date().getTime();
    try {
      await save();
      const head = (t) => [{ t, s: 36, b: 1, c: 1 }, { t: val(m, 'name'), s: 24, c: 1 }, { hr: 1 }];
      const page = packSlip(drawSlip(val(m, k + 'paper'), k === 't' ? cupLines({ no: 1, at: now, ch_name: 'In thử' }, { name: 'Cà phê sữa đá', size: 'M', tops: [{ name: 'Trân châu' }], note: 'Ít đá' }, 1, 1)
        : [...head(D.cfg.shop), { t: 'In thử tiếng Việt: Cà phê sữa đá, bạc xỉu, trà đào', s: 24 }, { t: 'Tổng cộng', r: money(123000), s: 32, b: 1 }]));
      const r = await api('POST', '/print', { store: sid, [k ? 'tem' : 'pages']: [page] }), e = r[k + 'error'];
      if (e) throw new Error(LE(e) + L('. Bill đang chờ máy in.'));
      toast(L('Đã gửi máy in'));
    } catch (x) { toast(x.message, true); }
    b.disabled = false;
  }));
}
// Mã QR chung của quán để khách mở trang gọi món, in ra dán ở quầy
const shopUrl = (s) => D.web + '?q=' + encodeURIComponent(plain(s.name).replace(/\s+/g, '-'));
function shopQr(s) {
  const card = `<div class="qrc"><b>${esc(D.cfg.shop)}</b><img alt="" src="${qrPic(shopUrl(s))}"><strong>${esc(s.name)}</strong><span>${L('Quét mã để gọi món')}</span></div>`;
  const pop = popup({ title: L('Mã QR gọi món') + ' · ' + s.name, body: `<div class="qrp">${card}</div><p class="mut">${esc(shopUrl(s))}</p>`, buttons: [{ label: L('In mã QR'), cls: 'main', act: () => {
    const e = document.createElement('div'); e.id = 'qrs-print'; e.innerHTML = card;
    $('#qrs-print')?.remove(); document.body.append(e); pop.close(); addEventListener('afterprint', () => e.remove(), { once: true }); setTimeout(() => print(), 200);
  } }] });
}
function editCompany(c) {
  const info = fg(`${field(L('Tên công ty'), 'name', c?.name, 'maxlength="60"')}${field(L('Tên đầy đủ trên hoá đơn'), 'legal', c?.legal, 'maxlength="120" placeholder="CÔNG TY CỔ PHẦN …"')}${field(L('Mã số thuế'), 'tax', c?.tax, 'maxlength="20" inputmode="numeric"')}${field(L('Địa chỉ đăng ký'), 'address', c?.address, 'maxlength="200"')}${field(L('Người đại diện'), 'rep', c?.rep, 'maxlength="60"')}${field(L('Chức vụ'), 'rep_title', c?.rep_title, 'maxlength="40" placeholder="Giám đốc"')}${field(L('Email nhận hoá đơn'), 'email', c?.email, 'maxlength="80" inputmode="email"')}${field(L('Điện thoại'), 'phone', c?.phone, 'maxlength="20" inputmode="tel"')}${user.role === 'owner' ? wide(select(L('Loại công ty'), 'hq', [['0', L('Nhượng quyền (trả phí quản lý)')], ['1', L('Công ty mẹ (quản lý hệ thống, thu phí quản lý)')]], c?.hq ? '1' : '0')) + (c?.hq ? '' : `<p class="mut">${L('Chỉ một công ty là công ty mẹ. Công ty nhượng quyền đặt mức phí của mình ở tab Phí quản lý.')}</p>`) : ''}`);
  const bank = fg(`${select(L('Ngân hàng'), 'bank_bin', BANKS.map(([k, t]) => [k, L(t)]), c?.bank_bin)}${field(L('Số tài khoản'), 'bank_acc', c?.bank_acc, 'autocomplete="off"')}${field(L('Tên chủ tài khoản'), 'bank_name', c?.bank_name, 'maxlength="60"')}${field(L('Link ngân hàng để thu ngân xem tiền vào'), 'bank_url', c?.bank_url, 'maxlength="200" placeholder="https://business.techcombank.com.vn" inputmode="url"')}<p class="mut">${L('Tài khoản nhận chuyển khoản của các cửa hàng thuộc công ty này; mã QR trên bill và màn hình khách lấy từ đây.')}</p>`);
  const owner = user.role === 'owner', fee = owner && c && !c.hq && (D.companies || []).some((x) => x.hq), tabs = [L('Thông tin'), L('Tài khoản ngân hàng'), ...(owner ? [L('Hoá đơn điện tử'), L('App giao hàng')] : []), ...(fee ? [L('Phí quản lý')] : []), L('Thanh toán mua hàng')];
  const pop = popup({ big: true, cls: 'stpop', title: c ? L('Sửa công ty') : L('Thêm công ty'), body: `${tabsBar(tabs)}<div class="stp" data-sp="0">${info}</div><div class="stp" data-sp="1" hidden>${bank}</div>${owner ? `<div class="stp" data-sp="2" hidden>${einvBox(c)}</div><div class="stp" data-sp="3" hidden>${appsBox(c)}</div>` : ''}${fee ? `<div class="stp" data-sp="4" hidden>${mfeeBox(c)}</div>` : ''}<div class="stp" data-sp="${tabs.length - 1}" hidden>${termsBox(c)}</div>`, buttons: [...(c ? [del('/companies/' + c.id, () => pop)] : []),
    { label: L('Lưu'), cls: 'main', act: async () => { const m = pop.main; await api('PUT', '/companies/' + (c?.id || uid()), { ...Object.fromEntries(['name', 'legal', 'tax', 'address', 'rep', 'rep_title', 'email', 'phone', 'bank_bin', 'bank_acc', 'bank_name', 'bank_url'].map((k) => [k, val(m, k)])), ...(owner ? { einv: einvVal(m), apps: appsVal(m) } : {}), ...(owner ? { hq: val(m, 'hq') === '1' } : {}), ...(fee ? { mfee: mfeeVal(m) } : {}), pay_terms: termsVal(m) }); pop.close(); reload(); } }] });
  termsWire(pop.main);
  if (owner) { einvWire(pop, c); appsWire(pop, c); }
  if (fee) { const m = pop.main; m.querySelectorAll('[data-mk]').forEach((w) => { const sel = $('select', w), on = () => { const k = sel.value; $(`[data-mb="${w.dataset.mk}"]`, m).hidden = k === 'fix'; $(`[data-mv="${w.dataset.mk}"]`, m).hidden = k === 'tier'; $(`[data-mt="${w.dataset.mk}"]`, m).hidden = k !== 'tier'; }; sel.onchange = on; on(); });
    m.querySelectorAll('[data-ma]').forEach((b) => (b.onclick = () => { const row = document.createElement('div'); row.className = 'fg tr1'; row.innerHTML = `<label class="f"><span>${L('Doanh thu tháng từ (đ)')}</span><input name="tf" value="" ${VND}></label><label class="f"><span>${L('Phí (%)')}</span><input name="tp" value="" inputmode="decimal"></label>`; b.before(row); })); }
}
// Lịch thanh toán mua hàng của công ty: hoá đơn NCC không ghi hạn trả thì tự lấy hạn theo lịch này (kế toán GAM trả thứ 5 hàng tuần)
const DOWS = () => [['1', L('Thứ 2')], ['2', L('Thứ 3')], ['3', L('Thứ 4')], ['4', L('Thứ 5')], ['5', L('Thứ 6')], ['6', L('Thứ 7')], ['7', L('Chủ nhật')]];
function termsBox(c) {
  const t = payTermsOf(c) || {};
  return fg(`<p class="mut">${L('Kế toán nhận hàng, nhận hoá đơn rồi trả tiền nhà cung cấp theo lịch này. Hoá đơn mua tự có hạn trả, Mua hàng › Hoá đơn báo đỏ khi quá hạn. Sửa hạn từng hoá đơn vẫn được.')}</p>${select(L('Lịch trả tiền'), 'pt_kind', [['', L('Chưa đặt (tự ghi hạn từng hoá đơn)')], ['now', L('Trả ngay khi nhận hoá đơn')], ['weekly', L('Hàng tuần vào một thứ cố định')], ['monthly', L('Hàng tháng vào một ngày cố định')], ['days', L('Sau N ngày kể từ ngày hoá đơn')]], t.kind || '')}<div class="fc" data-pt="weekly">${select(L('Thứ'), 'pt_dow', DOWS(), String(t.dow || 4))}</div><div class="fc" data-pt="monthly">${field(L('Ngày trong tháng'), 'pt_dom', t.dom || 1, 'inputmode="numeric" maxlength="2"')}</div><div class="fc" data-pt="days">${field(L('Số ngày'), 'pt_days', t.days ?? 30, 'inputmode="numeric" maxlength="3"')}</div><p class="mut" data-pt="weekly">${L('Hoá đơn ngày nào thì hạn là thứ đó gần nhất kể từ ngày hoá đơn (trùng thứ thì trả luôn tuần đó).')}</p>`);
}
const termsWire = (m) => { const sel = $('[name=pt_kind]', m); if (!sel) return; const on = () => m.querySelectorAll('[data-pt]').forEach((x) => (x.hidden = x.dataset.pt !== sel.value)); sel.onchange = on; on(); };
const termsVal = (m) => { const kind = val(m, 'pt_kind'); return kind ? { kind, dow: Number(val(m, 'pt_dow')), dom: Number(val(m, 'pt_dom')), days: Number(val(m, 'pt_days')) } : null; };
// ---- Hướng dẫn sử dụng: trang riêng (menu dưới cùng) có ô tìm, và popup ? ở góc phải mỗi trang mở bài của trang đó ----
let HQ = '';
const helpT = (a, k) => a[k][LANG === 'en' ? 'en' : 'vi'] || a[k].vi, helpHit = (a, q) => !q || plain([helpT(a, 't'), a.k, a.id, helpT(a, 'b').replace(/<[^>]*>/g, ' ')].join(' ')).includes(q);
const helpCard = (a, open) => `<details class="hlp" ${open ? 'open' : ''}><summary>${esc(helpT(a, 't'))}</summary><div class="hlpb">${helpT(a, 'b')}</div></details>`;
let SUP = null; // {on, zalo} từ máy chủ, đọc một lần
const supLoad = async () => { if (!SUP) { try { SUP = await api('GET', '/support'); } catch { SUP = { on: false, zalo: '' }; } } return SUP; };
// Gửi yêu cầu hỗ trợ cho GAMPOS: vấn đề, mô tả, ảnh chụp màn hình (thu nhỏ tối đa 1400px); máy chủ kèm tên quán, người gửi, trang, bản
function supportPop(page) {
  const pop = popup({ title: L('Gửi yêu cầu hỗ trợ'), body: fg(`${field(L('Vấn đề'), 'subject', '', 'maxlength="120" placeholder="' + L('Ví dụ: không in được bill ở DBP') + '"')}<label class="f"><span>${L('Mô tả')}</span><textarea name="text" rows="5" maxlength="4000" placeholder="${L('Làm gì, thấy gì, mong đợi gì. Càng cụ thể càng sửa nhanh.')}"></textarea></label><label class="f"><span>${L('Ảnh chụp màn hình (nếu có)')}</span><input type="file" name="shot" accept="image/*"></label><p class="mut" id="sph"></p><p class="mut">${L('Email gửi kèm tên quán, tài khoản của bạn, trang đang mở ({0}) và phiên bản.', esc(L(TABS[page]?.[0] || page)))}${SUP?.zalo ? ` <a href="${esc(SUP.zalo)}" target="_blank" rel="noopener">${L('Hoặc nhắn Zalo cho GAMPOS')}</a>` : ''}</p>`),
    buttons: [{ label: L('Gửi'), cls: 'main', act: async () => { const m = pop.main, f = $('[name=shot]', m).files[0]; let shot = ''; if (f) { if (f.size > 8e6) throw new Error(L('Ảnh quá lớn, chọn ảnh dưới 8 MB')); shot = await shrinkPic(f, 1400); } await api('POST', '/support', { subject: val(m, 'subject'), text: val(m, 'text'), shot, page: L(TABS[page]?.[0] || page) }); pop.close(); toast(L('Đã gửi. GAMPOS sẽ trả lời qua email hoặc Zalo.')); } }] });
  $('[name=shot]', pop.main).onchange = (e) => { const f = e.target.files[0]; $('#sph', pop.main).textContent = f ? `${f.name} · ${Math.round(f.size / 1024)} KB` : ''; };
}
async function shrinkPic(f, max) { // giữ tỷ lệ, cạnh dài tối đa max px, JPEG
  const u = await new Promise((ok, no) => { const r = new FileReader(); r.onload = () => ok(r.result); r.onerror = no; r.readAsDataURL(f); }), i = new Image(); try { i.src = u; await i.decode(); } catch { throw new Error(L('Không đọc được ảnh này, chọn ảnh JPG hoặc PNG')); }
  const k = Math.min(1, max / Math.max(i.naturalWidth, i.naturalHeight)), c = document.createElement('canvas'); c.width = Math.round(i.naturalWidth * k); c.height = Math.round(i.naturalHeight * k); const x = c.getContext('2d'); x.imageSmoothingQuality = 'high'; x.drawImage(i, 0, 0, c.width, c.height); return c.toDataURL('image/jpeg', 0.85);
}
const supBtns = (page) => (SUP?.on ? [['sup', L('Gửi yêu cầu hỗ trợ')]] : []);
function vHelp() {
  supLoad().then((s) => { if (tab === 'help' && s.on && !$('#sup')) { acts(...supBtns('help')); $('#sup').onclick = () => supportPop('help'); } });
  acts(...supBtns('help')); if ($('#sup')) $('#sup').onclick = () => supportPop('help');
  const q = plain(HQ).trim(), hits = HELP.filter((a) => helpHit(a, q)), groups = Object.keys(HELP_G).map((g) => [g, hits.filter((a) => a.g === g)]).filter(([, l]) => l.length);
  $('#sv').innerHTML = `<div class="bar wrapb fbar">${findBox('hq', L('Tìm hướng dẫn'), L('Ví dụ: hạn trả, huỷ bill, công thức, lịch ca'), HQ, 'g')}</div>${groups.length ? `<div class="hlpg">${groups.map(([g, l]) => `<section><h3>${L(HELP_G[g])}</h3>${l.map((a) => helpCard(a, !!q)).join('')}</section>`).join('')}</div>` : `<p class="mut">${L('Không có bài nào khớp. Thử từ khác, hoặc gửi câu hỏi cho GAMPOS.')}</p>`}`;
  $('#hq').oninput = (e) => { HQ = e.target.value; const y = scrollY; vHelp(); $('#hq').focus(); $('#hq').setSelectionRange(HQ.length, HQ.length); scrollTo(0, y); };
}
// Nút ? của trang: bài của trang đó (mở sẵn bài đầu), kèm link sang trang Hướng dẫn
function helpPop(k) {
  const l = HELP.filter((a) => a.tabs.includes(k)), g = SECT[k], more = l.length ? [] : HELP.filter((a) => a.g === g);
  const pop = popup({ big: true, title: `${L('Hướng dẫn')} · ${L(TABS[k]?.[0] || '')}`, body: `${[...l, ...more].length ? [...l, ...more].map((a, i) => helpCard(a, i === 0)).join('') : `<p class="mut">${L('Chưa có bài cho trang này.')}</p>`}`, buttons: [{ label: L('Tất cả hướng dẫn'), act: () => { pop.close(); HQ = ''; tab = 'help'; draw(); } }, ...(SUP?.on ? [{ label: L('Gửi yêu cầu hỗ trợ'), act: () => { pop.close(); supportPop(k); } }] : []), { label: L('Đóng'), cls: 'main', act: () => pop.close() }] });
}
// Phí quản lý: công ty này (franchise) trả cho công ty mẹ mỗi tháng — cố định, hoặc % doanh thu các quán của mình (gross: tổng khách trả; thuần: sau VAT). Mỗi franchise một mức riêng
function mfeeBox(c) {
  const v = c.mfee || {}, hq = (D.companies || []).find((x) => x.hq), tiers = v.tiers?.length ? v.tiers : [{ from: 0, pct: '' }, { from: '', pct: '' }, { from: '', pct: '' }];
  const tierRows = (l) => l.map((t) => `<div class="fg tr1"><label class="f"><span>${L('Doanh thu tháng từ (đ)')}</span><input name="tf" value="${esc(vnd(t.from || 0))}" ${VND}></label><label class="f"><span>${L('Phí (%)')}</span><input name="tp" value="${esc(t.pct ?? '')}" inputmode="decimal" placeholder="0 = không thu"></label></div>`).join('');
  return fg(`<p class="mut">${L('{0} trả phí quản lý hàng tháng cho {1}, đổi lại công ty mẹ lo nhân sự văn phòng, hệ thống. Trong P&L: bên trả ghi dòng Phí quản lý, bên thu ghi khoản thu; cần hợp đồng và hoá đơn VAT giữa hai công ty.', esc(c.name), esc(hq?.name || L('Công ty mẹ')))}</p><div class="fc" data-mk="me">${select(L('Cách tính'), 'mk', [['fix', L('Cố định mỗi tháng')], ['pct', L('% doanh thu')], ['tier', L('% bậc thang theo doanh thu')]], v.kind || 'pct')}</div><div class="fc" data-mv="me">${field(L('Mức phí (đ/tháng hoặc %)'), 'mv', v.value || '', 'inputmode="decimal" placeholder="0 = không trả"')}</div><div data-mt="me">${tierRows(tiers)}<button type="button" class="btn sm" data-ma="me">${L('Thêm bậc')}</button><p class="mut">${L('Doanh thu tháng đạt từ mức nào thì cả tháng tính theo % của bậc đó. Bậc để trống % thì bỏ qua.')}</p></div><div data-mb="me">${select(L('% tính trên'), 'mb', [['net', L('Doanh thu thuần (sau VAT, hoa hồng app)')], ['gross', L('Doanh thu gộp (tổng khách trả)')]], v.base || 'net')}</div><div data-mf="me">${field(L('Bắt đầu tính từ tháng'), 'mfrom', v.from || '', 'type="month"')}</div>`);
}
const mfeeVal = (m) => { const box = $('[data-mt="me"]', m), tiers = [...box.querySelectorAll('.tr1')].map((r) => ({ from: parseMoney($('[name=tf]', r).value), pct: Number(String($('[name=tp]', r).value).replace(',', '.')) || 0 })); return { kind: val(m, 'mk'), value: Number(String(val(m, 'mv') || '0').replace(/[^\d.]/g, '')) || 0, base: val(m, 'mb'), from: val(m, 'mfrom') || '', tiers }; };
// Đăng nhập app giao hàng của công ty: máy chủ dùng để tự đọc đơn Grab (Shopee chặn máy chủ nước ngoài, mới lưu để sau). Mật khẩu chỉ ghi, không đọc lại.
const APP_NAMES = [['grab', 'Grab Merchant'], ['shopee', 'Shopee Partner']];
function appsBox(c) {
  const a = c?.apps || {};
  return fg(`<h3>${L('Đăng nhập trang quản lý')}</h3><p class="mut">${L('Tài khoản chủ quán trên Grab Merchant / Shopee Partner của công ty này. Máy chủ đăng nhập thay để đọc đơn về GAMPOS. Mật khẩu lưu mã hoá, không dán vào chat.')}</p>${APP_NAMES.map(([k, t]) => `${field(t + ' · ' + L('tài khoản'), k + '_user', a[k]?.user, 'maxlength="120" autocomplete="off"')}${field(L('Mật khẩu'), k + '_pass', '', `type="password" autocomplete="new-password" placeholder="${a[k]?.has_pass ? L('Để trống nếu không đổi') : ''}"`)}`).join('')}${check(L('Tự đọc đơn Grab về GAMPOS (mỗi 5 phút trong giờ mở cửa)'), 'grab_on', !!a.grab?.on)}${c ? `<button type="button" class="btn sm" id="grab_test">${L('Đăng nhập thử Grab')}</button> <span class="mut" id="grab_st"></span>` : ''}
  <h3>${L('Kết nối API chính thức')}</h3><p class="mut">${L('Khi Grab / ShopeeFood cấp API: nhập mã họ cấp, gửi họ địa chỉ nhận đơn bên dưới. Tên ô theo tài liệu hai bên, sẽ chỉnh khi có.')}</p>
  <h4>GrabFood Partner API</h4>${field('Client ID', 'grab_client_id', a.grab?.api?.client_id, 'maxlength="120" autocomplete="off"')}${field('Client Secret', 'grab_secret', '', `type="password" autocomplete="new-password" placeholder="${a.grab?.api?.has_secret ? L('Để trống nếu không đổi') : ''}"`)}${select(L('Môi trường'), 'grab_env', [['sandbox', L('Thử nghiệm (sandbox)')], ['live', L('Chính thức')]], a.grab?.api?.env || 'sandbox')}${check(L('Nhận đơn Grab qua API'), 'grab_api_on', !!a.grab?.api?.on)}${hookRow(c, 'grab', a.grab?.api?.hook)}${c ? `<button type="button" class="btn sm" id="grab_api_test">${L('Kiểm tra kết nối Grab')}</button> <span class="mut" id="grab_api_st"></span>` : ''}
  <h4>ShopeeFood Partner API</h4>${field('Partner ID', 'shopee_partner_id', a.shopee?.api?.partner_id, 'maxlength="120" autocomplete="off"')}${field('Partner Key', 'shopee_key', '', `type="password" autocomplete="new-password" placeholder="${a.shopee?.api?.has_secret ? L('Để trống nếu không đổi') : ''}"`)}${check(L('Nhận đơn ShopeeFood qua API'), 'shopee_api_on', !!a.shopee?.api?.on)}${hookRow(c, 'shopee', a.shopee?.api?.hook)}<p class="mut">${L('Mã quán bên Grab (merchantID) và bên Shopee (store id) nhập ở Thiết lập › Cửa hàng › Kênh bán.')}</p>`);
}
const hookRow = (c, app, hook) => (c && hook ? `<label>${L('Địa chỉ nhận đơn (webhook) gửi cho {0}', app === 'grab' ? 'Grab' : 'Shopee')}<input readonly value="${esc(location.origin + '/api/hooks/' + app + '/' + c.id + '?k=' + hook)}" onclick="this.select()"></label>` : c ? `<p class="mut">${L('Lưu một lần để có địa chỉ nhận đơn.')}</p>` : '');
const appsVal = (m) => ({ grab: { user: val(m, 'grab_user'), pass: val(m, 'grab_pass'), on: val(m, 'grab_on'), api: { client_id: val(m, 'grab_client_id'), secret: val(m, 'grab_secret'), env: val(m, 'grab_env'), on: val(m, 'grab_api_on') } }, shopee: { user: val(m, 'shopee_user'), pass: val(m, 'shopee_pass'), on: false, api: { partner_id: val(m, 'shopee_partner_id'), secret: val(m, 'shopee_key'), on: val(m, 'shopee_api_on') } } });
function appsWire(pop, c) {
  const m = pop.main, b = $('#grab_test', m); if (!b) return;
  const save = async () => { await api('PUT', '/companies/' + c.id, { ...Object.fromEntries(['name', 'legal', 'tax', 'address', 'rep', 'rep_title', 'email', 'phone', 'bank_bin', 'bank_acc', 'bank_name', 'bank_url'].map((k) => [k, val(m, k)])), apps: appsVal(m) }); for (const k of ['grab_pass', 'shopee_pass', 'grab_secret', 'shopee_key']) $(`[name=${k}]`, m).value = ''; };
  $('#grab_api_test', m).onclick = async (e) => { e.target.disabled = true; const st = $('#grab_api_st', m); st.textContent = '…'; try { await save(); const r = await api('POST', '/grab/api', { company: c.id }); st.textContent = L('Grab cấp token được, hạn {0} giây', r.expires_in); } catch (x) { st.textContent = x.message; } e.target.disabled = false; };
  b.onclick = async (e) => { e.target.disabled = true; const st = $('#grab_st', m); st.textContent = L('Đang đăng nhập Grab, chờ khoảng một phút…'); try { await api('PUT', '/companies/' + c.id, { ...Object.fromEntries(['name', 'legal', 'tax', 'address', 'rep', 'rep_title', 'email', 'phone', 'bank_bin', 'bank_acc', 'bank_name', 'bank_url'].map((k) => [k, val(m, k)])), apps: appsVal(m) }); $('[name=grab_pass]', m).value = ''; $('[name=shopee_pass]', m).value = ''; const r = await api('POST', '/grab/probe', { company: c.id }); st.textContent = r.ok ? L('Đăng nhập được, đã ghi {0} lượt gọi', r.calls) : r.error; } catch (x) { st.textContent = x.message; } e.target.disabled = false; };
}
// Hoá đơn điện tử từ máy tính tiền (NĐ 254/2026), nhà cung cấp MISA meInvoice. Chế độ thử: tự sinh số, không gọi MISA. Mật khẩu MISA lưu mã hoá trên máy chủ.
const EINV_MODES = () => [['sandbox', L('Chạy thử (tự sinh số, chưa gửi thuế)')], ['test', L('MISA môi trường test')], ['live', L('MISA chính thức')]];
function einvBox(c) {
  const e = c?.einv || {};
  return fg(`${check(L('Xuất hoá đơn điện tử từ máy tính tiền cho mỗi bill'), 'ev_on', !!e.on)}${select(L('Chế độ'), 'ev_mode', EINV_MODES(), e.mode || 'sandbox')}${field(L('Ký hiệu hoá đơn'), 'ev_series', e.series, 'maxlength="8" placeholder="C26MGC" autocomplete="off"')}${field(L('Giờ gửi mỗi ngày'), 'ev_hour', e.hour || '23:00', 'type="time"')}<div class="fg" id="ev_misa" ${(e.mode || 'sandbox') === 'sandbox' ? 'hidden' : ''}>${field(L('AppID do MISA cấp'), 'ev_appid', e.appid, 'maxlength="120" autocomplete="off"')}${field(L('Tài khoản meInvoice'), 'ev_user', e.user, 'maxlength="120" autocomplete="off"')}${field(L('Mật khẩu meInvoice'), 'ev_pass', '', `type="password" autocomplete="new-password" placeholder="${e.has_pass ? L('Để trống nếu không đổi') : ''}"`)}<details><summary class="mut">${L('Nâng cao')}</summary><div class="fg">${field(L('Địa chỉ API (trống là mặc định theo chế độ)'), 'ev_base', e.base, 'maxlength="120" inputmode="url"')}${field(L('Đường dẫn phát hành hoá đơn máy tính tiền'), 'ev_path', e.path, 'maxlength="160" placeholder="code/itg/invoicepublished/publishinvoicecalculatingmachine"')}${field(L('Đường dẫn huỷ hoá đơn'), 'ev_path_del', e.path_del, 'maxlength="160" placeholder="code/itg/invoicepublished/delete"')}</div></details><p class="mut">${L('Chỉ chủ quán nhập, mật khẩu lưu mã hoá trên máy chủ. Không dán mật khẩu vào chat.')}</p>${c ? `<button type="button" class="btn sm" id="ev_test">${L('Kiểm tra kết nối')}</button> <span class="mut" id="ev_st"></span>` : ''}</div><p class="mut">${L('Bill trong ngày gom lại, tới giờ thì gửi từng hoá đơn, không cần chữ ký số. Bill huỷ, hoàn tiền hay đổi mã số thuế sau khi đã có số thì vào mục Cần xử lý, kế toán bấm mới huỷ hoặc thay thế. Xem ở Bán hàng › Hoá đơn ĐT.')}</p>`);
}
const einvVal = (m) => ({ on: val(m, 'ev_on'), mode: val(m, 'ev_mode'), series: val(m, 'ev_series'), hour: val(m, 'ev_hour'), appid: val(m, 'ev_appid'), user: val(m, 'ev_user'), pass: val(m, 'ev_pass'), base: val(m, 'ev_base'), path: val(m, 'ev_path'), path_del: val(m, 'ev_path_del') });
function einvWire(pop, c) {
  const m = pop.main, sel = $('[name=ev_mode]', m); sel.onchange = () => { $('#ev_misa', m).hidden = sel.value === 'sandbox'; };
  if ($('#ev_test', m)) $('#ev_test', m).onclick = async (e) => { e.target.disabled = true; const st = $('#ev_st', m); st.textContent = '…'; try { await api('PUT', '/companies/' + c.id, { ...Object.fromEntries(['name', 'legal', 'tax', 'address', 'rep', 'rep_title', 'email', 'phone', 'bank_bin', 'bank_acc', 'bank_name', 'bank_url'].map((k) => [k, val(m, k)])), einv: einvVal(m) }); $('[name=ev_pass]', m).value = ''; const r = await api('POST', '/einv/test', { company: c.id }); st.textContent = r.note; } catch (x) { st.textContent = x.message; } e.target.disabled = false; };
}

// Khách hàng: tìm ở máy chủ theo tên không dấu hoặc số điện thoại
const CF = { q: '', list: null };
function vClients() {
  $('#v').innerHTML = `<div class="bar wrapb fbar">${storeSeg()}${findBox('cq', L('Tìm khách'), L('Tên hoặc số điện thoại'), CF.q, 'g')}</div><div id="cl"><p class="mut">${L('Đang tải…')}</p></div>`;
  let t; $('#cq').oninput = (e) => { CF.q = e.target.value; clearTimeout(t); t = setTimeout(loadClients, 250); };
  acts(['n', L('Thêm khách')]); $('#n').onclick = () => editClient();
  loadClients();
}
async function loadClients() {
  const q = CF.q, at = storeQuery();
  try {
    const { clients, cards, total } = await api('GET', `/clients?q=${encodeURIComponent(q.trim())}&store=${at}&scope=${coOf() ? coStores().map((s) => s.id).join(',') || 'store-khong-co' : ''}`);
    if (q !== CF.q || at !== storeQuery() || !$('#cl')) return;
    const boxes = myStores().map((s) => { const c = cards.find((x) => x.store === s.id); return { id: s.id, name: s.name, n: L('{0} đơn', c?.orders || 0), big: L('{0} khách', c?.n || 0) }; });
    $('#cl').innerHTML = `${storeBox(withTotal({ n: L('{0} đơn', total.orders), big: L('{0} khách', total.n) }, boxes))}${grid([[L('Khách'), 'k'], [L('Điện thoại'), 'num'], [L('Cửa hàng '), ''], [L('Đơn'), 'n'], [L('Lần cuối'), 'n'], [L('Ghi chú'), 'w'], [L('Tổng chi'), 'n v']], clients.map((c, i) => ({ attr: `data-cl="${i}"`, c: [esc(c.name || c.phone), esc(c.phone), esc((c.stores || '').split(',').filter(Boolean).map((k) => byId(D.stores, k)?.name || k).join(', ')), c.n, c.last ? day2(c.last) : '', esc(c.note || ''), money(c.total)] })), q ? L('Không tìm thấy khách') : L('Chưa có khách nào. Nhân viên thêm khách trên Cashier lúc bán.'))}`;
    boxClick(loadClients); document.querySelectorAll('[data-cl]').forEach((b) => (b.onclick = () => editClient(clients[b.dataset.cl])));
  } catch (e) { if ($('#cl')) $('#cl').innerHTML = `<p class="err">${esc(e.message)}</p>`; }
}
// Khách hàng › Công ty: khách lấy hoá đơn VAT, một dòng mỗi mã số thuế. Tự có khi thu ngân nhập hoá đơn công ty; sửa được tên, địa chỉ, email, ghi chú
function vBuyers() {
  $('#v').innerHTML = `<div class="bar wrapb fbar">${findBox('bq', L('Tìm công ty'), L('Tên hoặc mã số thuế'), CF.bq || '', 'g')}</div><div id="cl"><p class="mut">${L('Đang tải…')}</p></div>`;
  let t; $('#bq').oninput = (e) => { CF.bq = e.target.value; clearTimeout(t); t = setTimeout(loadBuyers, 250); };
  acts(['n', L('Thêm công ty')]); $('#n').onclick = () => editBuyer();
  loadBuyers();
}
async function loadBuyers() {
  const q = CF.bq || '';
  try {
    const { buyers } = await api('GET', '/clients/buyers?q=' + encodeURIComponent(q.trim())); if (q !== (CF.bq || '') || !$('#cl')) return;
    $('#cl').innerHTML = grid([[L('Công ty'), 'k'], [L('Mã số thuế'), 'num'], ['Email', ''], [L('Người'), 'n'], [L('Hoá đơn'), 'n'], [L('Lần cuối'), 'n'], [L('Ghi chú'), 'w'], [L('Tổng chi'), 'n v']], buyers.map((b, i) => ({ attr: `data-by="${i}"`, c: [esc(b.legal), esc(b.tax), esc(b.email || ''), b.people || '', b.n, b.last ? day2(b.last) : '', esc(b.note || ''), money(b.total)] })), q ? L('Không tìm thấy công ty') : L('Chưa có công ty nào. Thu ngân nhập hoá đơn công ty lúc bán là tự có ở đây.'));
    document.querySelectorAll('[data-by]').forEach((b) => (b.onclick = () => editBuyer(buyers[b.dataset.by])));
  } catch (e) { if ($('#cl')) $('#cl').innerHTML = `<p class="err">${esc(e.message)}</p>`; }
}
function editBuyer(b) {
  const pop = popup({ title: b ? esc(b.legal) : L('Thêm công ty'), body: fg(`${field(L('Mã số thuế'), 'tax', b?.tax, b ? 'readonly' : 'inputmode="numeric" maxlength="14"')}${field(L('Tên công ty trên hoá đơn'), 'legal', b?.legal, 'maxlength="160"')}${field(L('Địa chỉ công ty'), 'address', b?.address, 'maxlength="240"')}${field(L('Email nhận hoá đơn'), 'email', b?.email, 'type="email" maxlength="120"')}${field(L('Số điện thoại'), 'phone', b?.phone, 'inputmode="tel" maxlength="20"')}${wide(field(L('Ghi chú'), 'note', b?.note, 'maxlength="200"'))}${b ? `<p class="mut">${L('{0} hoá đơn · {1} người gắn với công ty này', b.n, b.people || 0)}</p>` : ''}`), buttons: [{ label: L('Lưu'), cls: 'main', act: async () => { await api('PUT', '/buyers/' + val(pop.main, 'tax').replace(/[\s.]/g, ''), Object.fromEntries(['legal', 'address', 'email', 'phone', 'note'].map((k) => [k, val(pop.main, k)]))); pop.close(); loadBuyers(); } }] });
}
function editClient(c) {
  const pop = popup({ title: c ? c.name || c.phone : L('Thêm khách'), body: fg(`${field(L('Số điện thoại'), 'phone', c?.phone, 'inputmode="tel" maxlength="20"')}${field(L('Tên khách'), 'name', c?.name, 'maxlength="60"')}${wide(field(L('Ghi chú'), 'note', c?.note, 'maxlength="200"'))}${c ? `<h3>${L('Đơn gần nhất')}</h3><div id="co"><p class="mut">${L('Đang tải…')}</p></div>` : ''}`), buttons: [
    ...(c ? [{ label: L('Xoá'), cls: 'bad', act: () => { pop.close(); const ask = popup({ title: L('Xoá khách này?'), body: `<p>${L('Tên, số điện thoại và ghi chú bị xoá hẳn, không lấy lại được. Đơn hàng vẫn giữ.')}</p>`, buttons: [{ label: L('Xoá khách'), cls: 'bad', act: async () => { await api('DELETE', '/clients/' + c.id); ask.close(); loadClients(); } }] }); } }] : []),
    { label: L('Lưu'), cls: 'main', act: async () => { const m = pop.main; await api('PUT', '/clients/' + (c?.id || uid()), { phone: val(m, 'phone'), name: val(m, 'name'), note: val(m, 'note') }); pop.close(); loadClients(); } }] });
  if (c) api('GET', '/clients/' + c.id).then(({ orders }) => { $('#co', pop.main).innerHTML = orders.length ? `<div class="list">${orders.map((o, i) => orderRow(o, `data-x="${i}"`, ` <span class="mut">· ${dmy(o.day)} · ${esc(storeOf(o)?.name || '')}</span>`)).join('')}</div>` : `<p class="mut">${L('Chưa có đơn nào')}</p>`; pop.main.querySelectorAll('[data-x]').forEach((b) => (b.onclick = () => detail(orders[b.dataset.x], () => {}, { place: storeOf(orders[b.dataset.x])?.name, owner: false }))); }).catch((e) => { $('#co', pop.main).innerHTML = `<p class="err">${esc(e.message)}</p>`; });
}

// Công ty và tài khoản ngân hàng nhận chuyển khoản
// Popup thiết lập dùng chung cho vài khoá trong settings (Tăng ca, Đơn từ…): fields = [[khoá, nhãn, thuộc tính input]]
const vatText = (c) => { try { return JSON.parse(c.vat_plan).map((x) => x.from + '=' + x.rate).join(', '); } catch { return ''; } };
const vatJson = (t) => JSON.stringify(t.split(/[,;\n]/).map((x) => x.trim()).filter(Boolean).map((x) => { const m = x.match(/^(\d{4}-\d\d-\d\d)\s*=\s*(\d+(?:[.,]\d+)?)\s*%?$/); if (!m) throw new Error(L('Lịch VAT chưa đúng: {0}', x)); return { from: m[1], rate: Number(m[2].replace(',', '.')) }; }));
function cfgPop(title, fields, after, note = '') {
  const c = D.cfg, pop = popup({ title, body: fg(fields.map(([k, lab, attr]) => (attr === 'check' ? check(lab, k, c[k] !== '0') : attr === 'list' ? `<label class="f"><span>${lab}</span></label><div class="row"><span class="g" data-ls="${k}">${esc(c[k] || L('Chưa có'))}</span><button type="button" class="btn sm" data-lp="${k}">${L('Sửa danh sách')}</button></div>` : field(lab, k, attr === VND ? vnd(c[k]) : k === 'vat_plan' ? vatText(c) : c[k], attr || 'maxlength="400"'))).join(''), note && `<p class="mut">${note}</p>`), buttons: [{ label: L('Lưu'), cls: 'main', act: async () => {
    const d = Object.fromEntries(fields.filter(([, , attr]) => attr !== 'list').map(([k, , attr]) => [k, attr === VND || k === 'cut_max' || k === 'web_pct' ? String(parseMoney(val(pop.main, k))) : attr === 'check' ? (val(pop.main, k) ? '1' : '0') : k === 'vat_plan' ? vatJson(val(pop.main, k)) : val(pop.main, k)]));
    if (!Object.keys(d).length) { pop.close(); after?.(); return; }
    await api('PUT', '/config', d); Object.assign(D.cfg, d); pop.close(); toast(L('Đã lưu')); after?.(); } }] });
  pop.main.querySelectorAll('[data-lp]').forEach((b) => (b.onclick = () => { const k = b.dataset.lp, lab = fields.find((f) => f[0] === k)[1]; listPop({ title: lab, key: k, one: L('Lý do'), after: () => { const el = $(`[data-ls="${k}"]`, pop.main); if (el) el.textContent = D.cfg[k] || L('Chưa có'); } }); }));
}
function vCompanies() {
  acts(['nco', L('Thêm công ty')]);
  // Danh sách: loại (HQ / franchise), MST, quán, số nhân viên, phí quản lý (bên franchise: trả cho HQ; bên HQ: thu từ ai), hoá đơn điện tử, ngân hàng. Chi tiết tài khoản xem trong form
  const hq = D.companies.find((c) => c.hq), feeTxt = (v) => (v.kind === 'tier' ? (v.tiers || []).map((t) => `${t.pct}%${t.from ? ' ' + L('từ') + ' ' + money(t.from) : ''}`).join(' · ') + ' ' + (v.base === 'gross' ? L('doanh thu gộp') : L('doanh thu thuần')) : v.kind === 'pct' ? v.value + '% ' + (v.base === 'gross' ? L('doanh thu gộp') : L('doanh thu thuần')) : money(v.value) + '/' + L('tháng')), feeOf = (c) => { if (c.hq) { const l = D.companies.filter((x) => !x.hq && x.mfee?.kind).map((x) => `${esc(x.name)}: ${feeTxt(x.mfee)}`); return l.length ? L('Thu') + ' · ' + l.join('<br>') : `<span class="mut">${L('Chưa thu')}</span>`; } const v = c.mfee?.kind ? c.mfee : null; return v ? `${L('Trả {0}', esc(hq?.name || 'HQ'))} · ${feeTxt(v)}${v.from ? ' ' + L('từ {0}', v.from.slice(5) + '/' + v.from.slice(0, 4)) : ''}` : `<span class="mut">${hq ? L('Chưa đặt') : ''}</span>`; };
  const staffN = (c) => (D.staff || []).filter((u) => u.active && u.role !== 'cashier' && (u.company || '').split(',').includes(c.id)).length;
  $('#sv').innerHTML = grid([[L('Công ty'), 'k'], [L('Loại'), ''], [L('Mã số thuế'), 'num'], [L('Số cửa hàng'), 'n'], [L('Cửa hàng '), ''], [L('Nhân viên'), 'n'], [L('Phí quản lý'), ''], [L('Hoá đơn ĐT'), ''], [L('Ngân hàng'), '']], D.companies.map((c) => ({ attr: `data-co="${esc(c.id)}"`, c: [`${esc(c.name)}${c.legal ? `<br><span class="mut">${esc(c.legal)}</span>` : ''}`, c.hq ? pill(L('Công ty mẹ'), 'ok') : L('Nhượng quyền'), c.tax ? esc(c.tax) : `<span class="warnt">${L('Chưa có')}</span>`, D.stores.filter((s) => s.company === c.id && !s.depot && s.active).length, esc(D.stores.filter((s) => s.company === c.id && !s.depot).map((s) => s.name).join(', ')), D.staff ? staffN(c) : '', feeOf(c), c.einv?.on ? pill(c.einv.mode === 'live' ? L('MISA chính thức') : c.einv.mode === 'test' ? L('MISA test') : L('chạy thử'), c.einv.mode === 'live' ? 'ok' : '') : `<span class="mut">${L('Tắt')}</span>`, c.bank_acc ? `${esc(BANKS.find(([k]) => k && k === c.bank_bin)?.[1] || '')} <span class="mut">…${esc(c.bank_acc.slice(-4))}</span>` : `<span class="warnt">${L('Chưa có tài khoản ngân hàng')}</span>`] })));
  $('#nco').onclick = () => editCompany();
  document.querySelectorAll('[data-co]').forEach((b) => (b.onclick = () => editCompany(byId(D.companies, b.dataset.co))));
}
// Thương hiệu (tuỳ chọn): một bếp bán nhiều thương hiệu, mỗi thương hiệu có nhóm món và gian hàng sàn riêng. Không tạo thì mọi thứ như cũ
const brandUrl = (b) => (b?.pic ? `/api/shop/brand/${b.id}?v=${b.pic}` : '');
const brandTag = (id) => { const b = byId(D.brands || [], id); return b ? `<span class="brt" style="${b.color ? `--brc:${b.color}` : ''}">${esc(b.name)}</span>` : ''; };
const brandOpts = (none = L('Chung, mọi thương hiệu')) => [['', none], ...(D.brands || []).map((b) => [b.id, b.name])];
// Cấu trúc kho: kho tổng nào cấp cho cửa hàng nào. Cửa hàng chưa gán thì theo kho tổng duy nhất (nếu chỉ có một)
const depotsAll = () => D.stores.filter((s) => s.depot && s.active), depotFor = (sid) => { const st = byId(D.stores, sid); if (!st || st.depot) return null; const dp = depotsAll(); return byId(dp, st.depot_of) || (dp.length === 1 ? dp[0] : null); };
function vDepots() {
  acts(...(can(user, 'settings') ? [['xfs', L('Thiết lập chuyển kho')]] : []));
  if ($('#xfs')) $('#xfs').onclick = () => cfgPop(L('Thiết lập chuyển kho'), [['xfer_markup', L('Chuyển kho sang công ty khác: bán theo giá vốn cộng %'), 'inputmode="decimal" maxlength="5"']], vDepots, L('Cùng công ty là chuyển nội bộ theo giá vốn. Khác công ty (nhượng quyền) thì bên gửi bán, bên nhận tự có phiếu nhập và hoá đơn mua, nhà cung cấp là công ty gửi. Để 0 là bán đúng giá vốn.'));
  const dps = depotsAll(), shops = D.stores.filter((s) => !s.depot && s.active), coN = (c) => byId(D.cos, c)?.name || '';
  const line = (st, dp) => { const sale = dp && st.company && dp.company && st.company !== dp.company; return `<button class="row" data-dp="${esc(st.id)}"><span class="g">${esc(st.name)}${st.full ? ` <span class="mut">· ${esc(st.full)}</span>` : ''}<br><span class="mut">${esc(coN(st.company))}${st.depot_of ? '' : dp ? ' · ' + L('mặc định') : ''}</span></span><span>${!dp ? pill(L('Chưa gán kho tổng'), 'warn') : sale ? pill(L('Nhượng quyền +{0}%', st.markup ?? D.cfg.xfer_markup ?? 0), 'ok') : pill(L('Nội bộ'))}</span></button>`; };
  const tree = dps.map((dp) => `<section class="box"><h3>${esc(dp.name)} <span class="mut">· ${esc(dp.full || '')} · ${esc(coN(dp.company))}${dp.address ? ' · ' + esc(dp.address) : ''}</span></h3><div class="list">${shops.filter((st) => depotFor(st.id)?.id === dp.id).map((st) => line(st, dp)).join('') || `<p class="mut">${L('Chưa có cửa hàng nào')}</p>`}</div></section>`).join('');
  const loose = shops.filter((st) => !depotFor(st.id));
  $('#sv').innerHTML = `<p class="mut">${L('Hàng nhà cung cấp về kho tổng, cửa hàng xin hàng từ kho tổng của mình. Cùng công ty là chuyển nội bộ theo giá vốn; khác công ty (nhượng quyền) là bán theo giá vốn cộng %. Kho tổng tạo ở tab Cửa hàng, tick "Kho tổng".')}</p>${dps.length ? tree : `<p class="mut">${L('Chưa có kho tổng. Chưa có thì cửa hàng xin mua thẳng qua Mua hàng.')}</p>`}${loose.length ? `<section class="box"><h3>${L('Chưa gán kho tổng')}</h3><div class="list">${loose.map((st) => line(st, null)).join('')}</div></section>` : ''}`;
  document.querySelectorAll('[data-dp]').forEach((b) => (b.onclick = () => editDepot(byId(D.stores, b.dataset.dp))));
}
function editDepot(st) {
  const dps = depotsAll(), cur = depotFor(st.id);
  const pop = popup({ title: st.name, body: fg(`${select(L('Kho tổng cấp hàng'), 'depot_of', [['', dps.length === 1 ? L('Mặc định ({0})', dps[0].name) : L('Chưa gán')], ...dps.map((d) => [d.id, `${d.name} · ${byId(D.cos, d.company)?.name || ''}`])], st.depot_of || '')}<div id="mk">${field(L('Bán cho cửa hàng này: giá vốn cộng % (trống là dùng mức chung {0}%)', D.cfg.xfer_markup ?? 0), 'markup', st.markup ?? '', 'inputmode="decimal" maxlength="5"')}</div><p class="mut" id="mkh"></p>`),
    buttons: [{ label: L('Lưu'), cls: 'main', act: async () => { await api('PUT', '/depot/' + st.id, { depot_of: val(pop.main, 'depot_of'), markup: val(pop.main, 'markup') }); pop.close(); reload(); } }] });
  const hint = () => { const dp = byId(dps, val(pop.main, 'depot_of')) || (dps.length === 1 ? dps[0] : null), sale = dp && dp.company && st.company && dp.company !== st.company; $('#mk', pop.main).hidden = !sale; $('#mkh', pop.main).textContent = !dp ? L('Chưa có kho tổng cấp hàng, cửa hàng sẽ xin mua thẳng qua Mua hàng.') : sale ? L('Khác công ty: {0} bán cho {1}, bên nhận có hoá đơn mua.', byId(D.cos, dp.company)?.name || dp.name, byId(D.cos, st.company)?.name || st.name) : L('Cùng công ty: chuyển nội bộ theo giá vốn.'); };
  $('[name=depot_of]', pop.main).onchange = hint; hint();
}
function vBrands() {
  acts(['nb', L('Thêm thương hiệu')]);
  // Ma trận: mỗi dòng một thương hiệu (dòng đầu là tên quán, thương hiệu gốc), mỗi cột một cửa hàng; trong ô là các kênh quán đó có, bấm bật / tắt ngay. Trống hết = bán mọi nơi
  const list = D.brands || [], shops = D.stores.filter((s) => s.active && !s.depot), chs = (s) => srcs().filter(([k]) => s.channels.includes(k)), mainSold = (() => { try { return JSON.parse(D.cfg.brand_sold || '{}'); } catch { return {}; } })();
  const rows = [{ id: '', name: D.cfg.shop, sold: mainSold, main: true }, ...list];
  const cell = (b, s) => `<div class="bm">${chs(s).map(([k, t]) => `<button type="button" class="chip ${soldIn(b.sold, s.id, k) ? 'on' : ''}" data-bm="${esc(b.id)}" data-st="${esc(s.id)}" data-ch="${esc(k)}">${esc(t)}</button>`).join('')}</div>`;
  $('#sv').innerHTML = `<p class="mut">${L('Mỗi thương hiệu bật theo từng cửa hàng và từng kênh: bấm vào kênh để bật / tắt. Thương hiệu tắt ở đâu thì Cashier và User App ở đó không hiện món của nó. Nhóm món gán thương hiệu ở Sản phẩm › Nhóm; gian hàng sàn riêng ở Thiết lập › Kênh bán.')}</p>${grid([[L('Thương hiệu'), 'k'], ...shops.map((s) => [esc(s.name), ''])], rows.map((b) => ({ attr: `data-br="${esc(b.id)}"`, c: [`<span class="chn">${b.pic ? `<img class="lp" alt="" src="${brandUrl(b)}">` : ''}${b.main ? `<b>${esc(b.name)}</b>` : brandTag(b.id)}</span>`, ...shops.map((s) => cell(b, s))] })), '', 'sc bmx')}`;
  $('#nb').onclick = () => editBrand();
  document.querySelectorAll('[data-br]').forEach((b) => (b.onclick = (e) => { if (e.target.closest('[data-bm]')) return; b.dataset.br ? editBrand(byId(list, b.dataset.br)) : can(user, 'settings') ? cfgPop(L('Thương hiệu'), [['shop', L('Tên thương hiệu'), 'maxlength="60"']], () => { reload(); }, L('In trên bill, đầu trang User App và tiêu đề Admin.')) : null; }));
  document.querySelectorAll('[data-bm]').forEach((c) => (c.onclick = async (e) => {
    e.stopPropagation(); const b = rows.find((x) => x.id === c.dataset.bm); if (!b) return;
    // Bản đồ trống nghĩa là mọi nơi: tắt một kênh thì ghi rõ hết các kênh đang có trước, rồi bỏ kênh đó; bật đủ lại thì về trống
    let m = Object.keys(b.sold || {}).length ? Object.fromEntries(Object.entries(b.sold).map(([k, v]) => [k, v.includes('*') ? chs(D.stores.find((s) => s.id === k) || { channels: [] }).map(([x]) => x) : [...v]])) : Object.fromEntries(shops.map((s) => [s.id, chs(s).map(([k]) => k)]));
    const l = m[c.dataset.st] || []; m[c.dataset.st] = l.includes(c.dataset.ch) ? l.filter((x) => x !== c.dataset.ch) : [...l, c.dataset.ch]; if (!m[c.dataset.st].length) delete m[c.dataset.st];
    if (shops.every((s) => chs(s).every(([k]) => m[s.id]?.includes(k)))) m = {};
    try { if (b.main) { await api('PUT', '/config', { brand_sold: JSON.stringify(m) }); } else { await api('PUT', '/brands/' + b.id, { name: b.name, color: b.color, sold: m }); } b.sold = m; c.classList.toggle('on'); } catch (x) { toast(x.message, true); }
  }));
}
function editBrand(b) {
  const pop = popup({ title: b ? L('Sửa thương hiệu') : L('Thêm thương hiệu'), body: fg(`${picBox(L('Logo'), L('Hiện trên phiếu bếp và báo cáo. Tự cắt vuông ở giữa.'))}${field(L('Tên thương hiệu'), 'name', b?.name, 'maxlength="40"')}<label class="f"><span>${L('Màu nhãn')}</span><input type="color" name="color" value="${esc(b?.color || '#2f5fd0')}"></label><p class="mut">${L('Bán ở quán nào, kênh nào: bật trong bảng Thương hiệu. Gán nhóm món cho thương hiệu ở Sản phẩm › Nhóm; gian hàng sàn ở Thiết lập › Kênh bán.')}</p>`), buttons: [...(b ? [{ label: L('Xoá'), cls: 'bad', act: async () => { if (!confirm(L('Xoá thương hiệu này? Nhóm món và kênh của nó chuyển về chung.'))) return; await api('DELETE', '/brands/' + b.id); pop.close(); reload(); } }] : []),
    { label: L('Lưu'), cls: 'main', act: async () => { await api('PUT', '/brands/' + (b?.id || uid()), { name: val(pop.main, 'name'), color: val(pop.main, 'color'), sold: b?.sold || {}, ...(logo() === undefined ? {} : { photo: logo() }) }); pop.close(); reload(); } }] });
  const logo = picWire(pop.main, brandUrl(b));
}

function setup() {
  return new Promise((done) => {
    $('#app').innerHTML = `<div class="wrap" style="max-width:460px"><h1>${L('Cài đặt lần đầu')}</h1>${field(L('Tên quán'), 'shop', store.get('brand')?.shop || '')}${field(L('Tên quản lý'), 'name')}${field(L('PIN quản lý, 6 số'), 'pin', '', 'type="password" inputmode="numeric" maxlength="6" autocomplete="off"')}<p class="err" role="alert"></p><button class="btn main wide" id="go">${L('Bắt đầu')}</button></div>`;
    const v = $('#app');
    $('#go').onclick = async (e) => {
      e.target.disabled = true;
      try { const r = await api('POST', '/setup', { shop: val(v, 'shop'), name: val(v, 'name'), pin: val(v, 'pin'), claim: store.get('claim') || '' }); store.set('claim', null); store.set('session', { token: r.token, user: r.user }); done(); }
      catch (x) { $('.err').textContent = x.message; e.target.disabled = false; }
    };
  });
}
(async () => {
  if (!store.get('session')) await setup(); // chỉ tới đây khi chưa có tài khoản nào
  user = await login(ADMIN);
  try { await reload(); const t = () => { if (document.hidden || document.querySelector('dialog')) return; if (tab === 'orders') loadOrders(); if (tab === 'report') loadReport(); }; setInterval(t, 30000); document.addEventListener('visibilitychange', t); } catch (e) { failScreen(e); }
})();
// Tiếng Anh cho mục Đối tác, phí quản lý, loại công ty
Object.assign(EN, { 'Cá nhân': 'Individuals', 'Tìm công ty': 'Find company', 'Tên hoặc mã số thuế': 'Name or tax code', 'Thêm công ty': 'Add company', 'Người': 'People', 'Hoá đơn': 'Invoices', 'Không tìm thấy công ty': 'No company found', 'Chưa có công ty nào. Thu ngân nhập hoá đơn công ty lúc bán là tự có ở đây.': 'No companies yet. They appear here once a cashier enters a company invoice at checkout.', '{0} hoá đơn · {1} người gắn với công ty này': '{0} invoices · {1} people linked to this company', 'Nhóm đối tác': 'Partner category', 'Chưa xếp nhóm': 'No category', 'Nhóm': 'Category', 'Bán ở {0} (theo hồ sơ đối tác)': 'Sold at {0} (per partner profile)', 'Chọn cửa hàng trong hồ sơ đối tác trước': 'Pick the stores in the partner profile first', 'Hàng': 'Goods', 'Đối tác': 'Partners', 'Hàng ký gửi': 'Partner products', 'Đã bán': 'Sold', 'Thêm hàng': 'Add item', 'Nhóm hàng': 'Categories', 'Thêm đối tác': 'Add partner', 'Thêm đối tác và nhóm hàng trước': 'Add a partner and a category first', 'Chọn đối tác': 'Choose a partner', 'Đối tác nhận % trên doanh thu (trống: theo % của đối tác)': 'Partner share % of sales (blank: partner default)', 'Chưa có đối tác? Thêm ở mục Đối tác.': 'No partner yet? Add one under Partners.',
  'Đối tác bán hàng chung trong quán (quần áo, phụ kiện, quà…): mỗi đối tác gắn với quán họ bán, có % chia doanh thu và link báo cáo riêng. Hàng của họ khai ở Hàng ký gửi, tiền bán được xem ở Đã bán.': 'Partners selling in the café (clothes, accessories, gifts…): each is tied to the stores they sell at, has a revenue share and a private report link. Their goods live under Consignment goods; sales under Sold.',
  'Đang hợp tác': 'Active', 'Tạm dừng': 'Paused', 'Chưa có đối tác nào. Thêm đối tác trước, rồi tạo nhóm hàng của họ.': 'No partners yet. Add a partner first, then their categories.', 'Doanh thu hàng ký gửi': 'Consignment sales', 'Trả đối tác': 'Partner payout', 'theo % từng nhóm': 'by category share', 'Quán giữ lại': 'Store keeps', 'Quán giữ': 'Store keeps', 'Tháng này chưa bán hàng ký gửi': 'No consignment sales this month', 'Số tiền là giá khách trả, chưa trừ VAT. Đối tác tự xem được phần của mình qua link báo cáo trong hồ sơ đối tác.': 'Amounts are what customers paid, before VAT. Partners see their own figures via the report link in their profile.',
  'Đối tác ký gửi': 'Consignment partners', 'Sửa đối tác': 'Edit partner', 'Hoá đơn & ngân hàng': 'Invoice & bank', 'Báo cáo cho đối tác': 'Partner report', 'Tên đối tác, thương hiệu': 'Partner / brand name', 'Đối tác nhận % trên doanh thu': 'Partner share of revenue, %', 'Người liên hệ': 'Contact person', 'Bán ở cửa hàng': 'Sells at stores', 'Chưa quán nào bật Hàng ký gửi: Thiết lập › Cửa hàng › Bán thêm.': 'No store has consignment on: Settings › Stores › Extras.', 'Tên công ty / hộ kinh doanh trên hoá đơn': 'Company / business name on invoices', 'Ngân hàng nhận tiền': 'Payout bank', 'Gửi link này cho đối tác: họ tự xem hàng của mình bán được theo tháng và phần họ nhận, không cần đăng nhập, không thấy gì khác của quán.': 'Send this link to the partner: they see their own monthly sales and payout, no login, nothing else of the store.', 'Link báo cáo': 'Report link', 'Liên hệ': 'Contact', 'Bán ở': 'Sold at', '% chia': 'Share', 'Còn': 'Left',
  'Sửa hàng ký gửi': 'Edit consignment item', 'Thêm hàng ký gửi': 'Add consignment item', 'Tên hàng': 'Item name', 'Nhóm (đối tác)': 'Category (partner)', 'Số lượng đang có': 'Quantity on hand', 'Phân loại: size, màu… (bỏ trống nếu chỉ có một loại)': 'Variants: size, colour… (blank if only one)', 'Thêm phân loại': 'Add variant', 'Ảnh': 'Photo',
  'Loại công ty': 'Company type', 'Franchise (nhượng quyền, trả phí quản lý)': 'Franchise (pays the management fee)', 'Headquarter (công ty mẹ, quản lý hệ thống, thu phí quản lý)': 'Headquarter (runs the system, collects the management fee)', 'Chỉ một công ty là Headquarter. Chọn xong lưu, mở lại để thấy tab Phí quản lý.': 'Only one company can be Headquarter. Save and reopen to see the Management fee tab.', 'Loại': 'Type', 'Số cửa hàng': 'Stores', 'Nhân viên': 'Staff', 'Phí quản lý': 'Management fee', 'Hoá đơn ĐT': 'E-invoices', 'Tắt': 'Off', 'Chưa thu': 'Not collecting', 'Chưa đặt': 'Not set', 'Thu': 'Collects', 'Trả {0}': 'Pays {0}', 'từ': 'from', 'doanh thu gộp': 'of gross sales', 'doanh thu thuần': 'of net sales', 'tháng': 'month', 'Công ty mẹ': 'Headquarter',
  '{0} là công ty mẹ: thu phí quản lý hàng tháng từ công ty bên dưới, đổi lại lo toàn bộ nhân sự văn phòng. Bên trả ghi là chi phí Administration, bên thu là doanh thu dịch vụ; cần hợp đồng và hoá đơn VAT giữa hai công ty.': '{0} is the headquarter: it collects a monthly management fee from the companies below and carries the office staff. The payer books it under Administration, the collector as service revenue; a contract and VAT invoice between the two companies are needed.',
  'Cách tính': 'Method', 'Cố định mỗi tháng': 'Fixed per month', '% doanh thu': '% of sales', '% bậc thang theo doanh thu': 'Tiered % by sales', 'Mức phí (đ/tháng hoặc %)': 'Fee (đ/month or %)', 'Doanh thu tháng từ (đ)': 'Monthly sales from (đ)', 'Phí (%)': 'Fee (%)', 'Thêm bậc': 'Add tier', 'Doanh thu tháng đạt từ mức nào thì cả tháng tính theo % của bậc đó. Bậc để trống % thì bỏ qua.': 'When monthly sales reach a tier, the whole month is charged at that tier. Tiers with no % are ignored.', '% tính trên': '% based on', 'Doanh thu thuần (sau VAT, hoa hồng app)': 'Net sales (after VAT and app commission)', 'Doanh thu gộp (tổng khách trả)': 'Gross sales (what customers paid)',
  'F&B': 'F&B', 'Cho thuê': 'Rentals', 'Đặt phòng, cho thuê': 'Bookings & rentals', 'F&B': 'F&B' });
