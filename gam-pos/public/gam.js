// Dùng chung cho Order / Admin / Report
const $ = (s, r = document) => r.querySelector(s);
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
const money = (n) => Math.round(Number(n) || 0).toLocaleString('vi-VN') + 'đ';
const byId = (a, i) => a.find((x) => x.id === i);
const plain = (s) => String(s || '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/đ/g, 'd'); // bỏ dấu để tìm
const hit = (text, q) => { const t = plain(text); return plain(q).split(/\s+/).filter(Boolean).every((w) => t.includes(w)); }; // mọi chữ gõ đều có trong text, không phân biệt dấu
const parseMoney = (s) => Number(String(s).replace(/\D/g, '')) || 0;
// Ô gõ tiền: đánh dấu data-vnd là tự thêm dấu phẩy hàng nghìn khi gõ (50,000). Đọc giá trị bằng parseMoney.
const VND = 'data-vnd inputmode="numeric" autocomplete="off"', vnd = (v) => String(v ?? '').replace(/\D/g, '').replace(/^0+(?=\d)/, '').replace(/\B(?=(\d{3})+$)/g, ',');
const digits = (s) => s.replace(/\D/g, '').length, isVnd = (e) => 'vnd' in (e.target?.dataset || {});
const setVnd = (b, v, left) => { b.value = vnd(v); let i = 0; while (i < b.value.length && digits(b.value.slice(0, i)) < left) i++; b.setSelectionRange(i, i); }; // giữ con trỏ sau đúng số chữ số
addEventListener('input', (e) => { if (isVnd(e)) setVnd(e.target, e.target.value, digits(e.target.value.slice(0, e.target.selectionStart))); }, true);
// Xoá lùi ngay sau dấu phẩy thì xoá chữ số phía trước
addEventListener('beforeinput', (e) => { if (!isVnd(e) || e.inputType !== 'deleteContentBackward') return; const b = e.target, i = b.selectionStart; if (i !== b.selectionEnd || b.value[i - 1] !== ',') return; e.preventDefault(); const n = digits(b.value.slice(0, i)) - 1; setVnd(b, b.value.slice(0, i - 2) + b.value.slice(i), n); b.dispatchEvent(new Event('input', { bubbles: true })); }, true);
const uid = () => ([1e7] + -1e3 + -4e3 + -8e3 + -1e11).replace(/[018]/g, (c) => (c ^ (crypto.getRandomValues(new Uint8Array(1))[0] & (15 >> (c / 4)))).toString(16));
// GAM đổi địa chỉ sang gc.gampos.com. Máy còn đơn chưa gửi thì ở lại đây cho tới khi gửi xong, vì dữ liệu offline gắn với địa chỉ cũ
if (location.hostname === 'gamcoffee.gampos.com' && !Object.keys(localStorage).some((k) => k.startsWith('gam_q_'))) location.replace('https://gc.gampos.com' + location.pathname + location.search + location.hash);
const store = {
  get(k) { try { return JSON.parse(localStorage.getItem('gam_' + k)); } catch { return null; } },
  set(k, v) { try { v == null ? localStorage.removeItem('gam_' + k) : localStorage.setItem('gam_' + k, JSON.stringify(v)); } catch {} },
};
const shortNo = (o) => (o.no ? '#' + String(o.no).padStart(3, '0') : o.label ? (/^T\d/.test(o.label) ? '#' : '') + o.label : ''); // mọi số đơn đều có # ở đầu
const timeOf = (t) => new Date(t).toLocaleTimeString('vi-VN', { hour: '2-digit', minute: '2-digit', timeZone: 'Asia/Ho_Chi_Minh' });
// Ảnh tròn của nhân viên: selfie lúc vào ca, không có thì chữ cái đầu của tên. shiftText: tên ca và giờ.
const face = (name, pic) => (pic ? `<img class="face" alt="" src="${esc(pic)}">` : `<i class="face">${esc(name.replace(/\s*\(.*/, '').split(' ').pop()[0] || '')}</i>`);
const shiftText = (s) => (s ? `${L(s.name)} · ${s.t1}–${s.t2}` : L('Chưa xếp ca'));
// Công và bảng lương của một người, dùng chung cho Admin và trang Nhân viên
const RATE = { 200: 'Ngày nghỉ tuần 200%', 300: 'Ngày lễ 300%' };
// Quá giờ tan ca từ một tiếng mà chưa check out thì coi là đang tăng ca. Trả về số phút, theo giờ chẵn
const endOf = (tin, t1, t2) => (t1 && t2 ? Date.parse(`${new Date(tin + 7 * 36e5).toISOString().slice(0, 10)}T${t2}:00+07:00`) + (t2 <= t1 ? 864e5 : 0) : Infinity); // giờ tan ca
const overMin = (tin, t1, t2) => { const end = endOf(tin, t1, t2); return tin < end ? Math.max(0, Math.floor((Date.now() - end) / 36e5)) * 60 : 0; };
const overPill = (tin, t1, t2) => { const m = overMin(tin, t1, t2); return m ? `<span class="ots pill over">${L('Tăng ca {0}', oh(m))}</span>` : ''; };
function clockTag(r) {
  if (r.open) return overMin(r.t_in, r.t1, r.t2) ? [L('Đang tăng ca'), 'over'] : [L('Đang làm'), 'ok'];
  if (!r.t_out) return [L('Quên ra ca'), 'bad'];
  if (r.claim && r.ot == null) return [L('OT {0} chờ duyệt', oh(r.claim)), 'bad'];
  return [hm(r.reg + (r.ot || 0)), ''];
}
// Trạng thái tăng ca: [chữ, màu]. Nhân viên đăng ký, Quản lý duyệt, có thể duyệt ít hơn
const otState = (r) => (r.claim > 0 && r.ot == null ? [L('Chờ duyệt'), 'wait'] : r.plan && r.ot > 0 ? [L('Ca tăng ca đã xếp'), 'ok'] : r.ot > 0 ? [L('Đã duyệt tăng ca'), 'ok'] : r.plus > 0 ? [L('Tính lương thường'), 'reg'] : r.claim > 0 ? [L('Từ chối'), 'bad'] : null);
// Giờ tăng ca luôn là giờ chẵn. Duyệt ít hơn số xin thì gạch số xin
const oh = (m) => String(Math.round(m / 6) / 10).replace('.', ',') + 'h';
const otHours = (r) => (r.ot > 0 && r.claim > r.ot ? `<s class="mut">${oh(r.claim)}</s> ` : '') + oh(r.ot || r.claim);
// Biểu tượng và màu của ca, chọn ở Admin › Ca của quán. shiftPill nhận cả tên ghép như "Ca Chiều + Giờ khác"
const SUNS = { sun: ['Buổi sáng', '<circle cx="12" cy="12" r="4.5" fill="currentColor"/><path d="M12 2.500v2.500M12 19v2.500M2.500 12H5M19 12h2.500M5.300 5.300 7 7M17 17l1.700 1.700M18.700 5.300 17 7M7 17l-1.700 1.700"/>'], dusk: ['Buổi chiều', '<path d="M6.500 16a5.500 5.500 0 0 1 11 0z" fill="currentColor"/><path d="M2.500 16h19M7 20h10M12 4.500V7M4.500 8.500l1.800 1.700M19.500 8.500l-1.800 1.700"/>'], moon: ['Buổi tối', '<path d="M20 14.500A8.500 8.500 0 0 1 9.500 4a8.500 8.500 0 1 0 10.500 10.500z" fill="currentColor"/>'] };
const sunIcon = (k) => `<svg class="sun-i" viewBox="0 0 24 24" aria-hidden="true">${(SUNS[k] || SUNS.sun)[1]}</svg>`;
const sunOf = (t) => (t >= '17:00' || t < '04:00' ? 'moon' : t >= '11:00' ? 'dusk' : 'sun');
const shiftPill = (name, list) => { const [a, ...more] = name.split(' + '), s = typeof list === 'string' ? { icon: list } : (list || []).find((x) => x.name === a), rest = more.length ? ' + ' + esc(more.map((x) => L(x)).join(' + ')) : ''; return (s ? `<span class="sp sp-${esc(s.icon)}">${sunIcon(s.icon)}${esc(a)}</span>` : esc(L(a))) + rest; };
// Nút − + chọn giờ, mỗi lần một giờ. Dùng cho Check out, đăng ký và duyệt tăng ca
const hourBox = () => `<div class="qty otq"><button type="button" data-ot="-60" aria-label="${L('Bớt')}">−</button><span class="num"></span><button type="button" data-ot="60" aria-label="${L('Thêm')}">+</button></div>`;
const hourTaps = (root, n, set, min = 0) => { const show = () => { $('.otq span', root).textContent = oh(n); set(n); }; root.querySelectorAll('[data-ot]').forEach((b) => (b.onclick = () => { n = Math.min(960, Math.max(min, +b.dataset.ot > 0 ? Math.floor(n / 60) * 60 + 60 : Math.ceil(n / 60) * 60 - 60)); show(); })); show(); };
function payLines(r, rate, edit) {
  const line = (a, b, c = '') => `<div class="row"><span class="g">${a}${c ? `<br><span class="mut">${c}</span>` : ''}</span><span class="num">${b}</span></div>`, sg = (n) => (n < 0 ? '−' : '+') + money(Math.abs(n));
  return `<div class="list">${!r.parts.length ? line(L('Lương chính'), money(r.base)) : r.parts.map((p) => line(L('Lương chính') + ' · ' + (p.kind === 'official' ? L('Chính thức') : L('Thử việc')), money(p.sum), p.all ? (p.days < p.all ? `${money(p.pay)} × ${p.days}/${p.all} ${L('ngày')}` : L('Theo tháng')) : `${hm(p.reg)} × ${money(p.pay)}`)).join('')}${r.leave ? line(L('Nghỉ phép, nghỉ lễ có lương'), sg(r.leave), `${(r.days.P || 0) + (r.days.NL || 0)} × 8h`) : ''}${r.special ? line(L('Ngày nghỉ, ngày lễ'), sg(r.special)) : ''}${r.ot ? line(L('Tiền OT'), sg(r.ot_pay), r.paid ? oh(r.ot) : `${oh(r.ot)} × ${money(rate)}`) : ''}${r.list.map((a) => `<div class="row"><span class="g">${esc(a.why)}${edit ? `<br><span class="mut">${esc(a.by)}</span>` : ''}</span><span class="num">${sg(a.amount)}</span>${edit ? `<button class="x" data-ad="${esc(a.id)}" aria-label="${L('Xoá dòng')}">×</button>` : ''}</div>`).join('')}<div class="row"><b class="g">${L('Thực nhận')}</b><b class="num">${money(r.total)}</b></div></div>`;
}
// Ngày dạng 2026-12-20 theo giờ Việt Nam
const day = (n = 0) => new Date(Date.now() + n * 864e5).toLocaleDateString('en-CA', { timeZone: 'Asia/Ho_Chi_Minh' });
const addDay = (d, n) => new Date(Date.parse(d + 'T00:00:00Z') + n * 864e5).toISOString().slice(0, 10);
const monday = (d) => addDay(d, -((new Date(d + 'T00:00:00Z').getUTCDay() + 6) % 7));
const dayName = (d) => new Date(d + 'T00:00:00Z').toLocaleDateString(LANG === 'en' ? 'en-GB' : 'vi-VN', { weekday: 'short', timeZone: 'UTC' }) + ' ' + d.slice(8) + '/' + d.slice(5, 7);
const markText = (c) => (c === 'T2' || c === 'C2' ? 'OFF/2' : c);
const h1 = (t) => +t.slice(0, 2) + 'h' + (t.slice(3) === '00' ? '' : t.slice(3)); // 06:30 -> 6h30
// Khung trang của Admin và Nhân viên: thanh trên, menu trái, nội dung ở #v. Điện thoại thì menu trượt ra khi bấm ☰
const side = (on) => { $('.adm')?.classList.toggle('open', on); $('#mn')?.setAttribute('aria-expanded', on); };
document.addEventListener('keydown', (e) => { if (e.key === 'Escape' && $('.adm.open')) { side(false); $('#mn').focus(); } });
const brand = () => store.get('brand')?.shop || 'GAMPOS'; // tên thương hiệu, màn hình chính lấy từ máy chủ rồi nhớ lại
// tabs: [mã, tên]. head (Admin): tabs là [mã mục, tên mục, [mã trang]], head = { open: mục đang mở, name: tên trang, page(k) → [tên, ô số đếm], first(l, g): trang mở khi bấm vào mục }
function frame(name, tabs, cur, go, me, extra = '', shop = brand(), head = null) {
  const was = $('.side nav')?.scrollTop || 0, on = (k) => `data-tab="${k}" class="${k === cur ? 'on' : ''}" ${k === cur ? 'aria-current="page"' : ''}`; // màn hình thấp: menu dài hơn thì giữ chỗ đang cuộn
  const nav = head ? tabs.map(([g, t, l]) => { const open = g === head.open, one = l.length === 1; return one ? `<button ${on(l[0])} data-grp="${g}">${t}</button>` : `<button class="grp ${open ? 'opn' : ''}" data-grp="${g}" data-first="${head.first(l, g)}" aria-expanded="${open}">${t}</button>${open ? `<div class="subs">${l.map((k) => { const [x, n] = head.page(k); return `<button ${on(k)}>${x}${n ? `<i class="cnt num" id="${n}" hidden></i>` : ''}</button>`; }).join('')}</div>` : ''}`; }).join('') : tabs.map(([k, t]) => `<button ${on(k)}>${t}</button>`).join('');
  const top1 = head ? String(tabs.find(([g]) => g === head.open)?.[1] || head.name).replace(/<(svg|i)\b.*?<\/\1>/gs, '').replace(/<[^>]*>/g, '').trim() : ''; // điện thoại: thanh trên cùng ghi mục lớn đang mở (Bán hàng), tên trang con nằm ngay dưới
  $('#app').innerHTML = `<div class="adm${head ? ' pg' : ''}"><header class="top"><button class="btn" id="mn" aria-label="${L('Mở menu')}" aria-expanded="false">☰</button><h1><span class="big1">${esc(shop)} <span class="mut">${name}</span></span><span class="tab1">${head ? top1 : tabs.find(([k]) => k === cur)[1]}</span></h1>${extra}${inboxBtn()}${meBtn(user)}</header><aside class="side"><p class="sdh"><b>${name}</b><span>${esc(shop)}</span></p><nav aria-label="Menu">${nav}</nav></aside>${head ? `<div class="wrap full"><div class="phd"><h2 class="${top1 === head.name.trim() ? 'one1' : ''}"><span class="hn">${head.name}</span>${head.sub ? `<small>${esc(head.sub)}</small>` : ''}<small class="mut" id="fsum"></small></h2><div class="pst" id="pst"></div><div class="pst" id="fbw"></div><div class="acts" id="acts"></div>${head.help ? `<button class="btn hlpq" id="hlp" aria-label="${L('Hướng dẫn')}" title="${L('Hướng dẫn')}">?</button>` : ''}</div><div id="v"></div></div>` : '<div class="wrap" id="v"></div>'}</div>`;
  { const n = $('.side nav'), b = $('.on', n); n.scrollTop = was; if (b) n.scrollTop = Math.max(b.offsetTop + b.offsetHeight + 60 - n.clientHeight, Math.min(n.scrollTop, b.offsetTop - 80)); }
  $('#me').onclick = me; if ($('#hlp')) $('#hlp').onclick = head.help; inboxWire();
  homeTitle($('.top .big1'));
  $('#mn').onclick = () => { side(true); ($('.side .on') || $('.side button')).focus(); };
  $('.adm').onclick = (e) => { if (e.target === e.currentTarget) side(false); }; // bấm ra ngoài menu
  document.querySelectorAll('[data-tab]').forEach((b) => (b.onclick = () => { go(b.dataset.tab); scrollTo(0, 0); }));
  // Bấm tên mục: mở mục đó. Trên điện thoại menu vẫn mở để chọn tiếp trang bên trong
  document.querySelectorAll('[data-first]').forEach((b) => (b.onclick = () => { const keep = $('.adm').classList.contains('open'); go(b.dataset.first); scrollTo(0, 0); if (keep) side(true); }));
}
// Lịch ca 7 ngày dùng chung: mỗi dòng một ca, mỗi ô một ngày. lines: [[tên, chữ nhỏ, (ngày) => nội dung ô]]
const weekTable = (days, holidays, lines, tap) => `<div class="sx"><table class="mon wish"><thead><tr><th>${L('Ca')}</th>${days.map((d) => { const f = holidays.find((h) => h.day === d)?.name, t = dayName(d) + (f ? `<br>${esc(f)}` : ''); return `<th class="${d === day() ? 'now' : ''} ${f ? 'fest' : ''}">${tap ? `<button data-day="${d}">${t}</button>` : t}</th>`; }).join('')}</tr></thead><tbody>${lines.map(([t, sub, f]) => `<tr><th>${t}${sub ? `<br><span class="mut">${sub}</span>` : ''}</th>${days.map((d) => `<td class="${d === day() ? 'tod' : ''}"><div class="chipv">${f(d)}</div></td>`).join('')}</tr>`).join('')}</tbody></table></div>`;
// Dòng đầu mỗi ô: số người trên số cần, và dấu + ở góc phải
const cellTop = (n, need, few, right) => `<div class="chd"><span class="mut ${few ? 'few' : ''}">${n}${need ? '/' + need : ''}</span>${right}</div>`;
const plusBtn = (data, label) => `<button class="plus" data-plus="${esc(data)}" aria-label="${esc(label)}"><svg viewBox="0 0 16 16" aria-hidden="true"><path d="M8 3v10M3 8h10"/></svg></button>`;
const hoursOf = (s) => (s?.open ? `${s.open}–${s.close}` : ''); // giờ mở cửa của quán
const hm = (m) => `${Math.floor(m / 60)}h${String(m % 60).padStart(2, '0')}`; // phút ra giờ
const METHOD = { cash: 'Tiền mặt', transfer: 'Chuyển khoản', app: 'Qua app' };
const sourceOf = (o) => L(o.ch_name || '');
// Thương hiệu (cloud kitchen): mỗi app giữ danh sách từ /menu vào BRANDS; đơn có o.brand thì phiếu bếp, màn hình, danh sách đơn hiện tên thương hiệu
let BRANDS = [];
const brandOf = (o) => BRANDS.find((b) => b.id === (o?.brand || '')) || null;
const brandChip = (o, cls = 'brt') => { const b = brandOf(o); return b ? `<span class="${cls}" style="${b.color ? `--brc:${b.color}` : ''}">${esc(b.name)}</span>` : ''; };
// Màu theo kênh, để nhìn là biết loại đơn. Kênh lạ dùng màu xám.
const CHC = [[/tai quan|dine/, '#7a4b2a'], [/mang|take|away/, '#2668b8'], [/shopee/, '#d8432a'], [/grab/, '#00863f'], [/xanh/, '#0b8f8c'], [/^be\b/, '#f2b90c'], [/^app/, '#c2541c'], [/./, '#77736e']];
const chColor = (name) => CHC.find(([k]) => k.test(plain(name)))[1], chStyle = (name) => `style="--c:${chColor(name)}${chColor(name) === '#f2b90c' ? ';--t:#1c1b1a' : ''}"`;
// Nhãn kênh bán có màu riêng (Shopee cam, Grab xanh lá…), dùng chung ở Admin
const chChip = (name) => `<span class="chp" ${chStyle(name)}>${esc(name)}</span>`;
// Hình cho nhóm món (Cashier trên điện thoại, trang khách), đoán theo tên nhóm. [từ khoá (bỏ dấu), màu, nét vẽ 24x24]. Nhóm lạ thì dùng ly cà phê.
const ICONS = [
  [/^tat ca mon$|^all items$/, '#1c1b1a', '<rect x="4" y="4" width="6.5" height="6.5" rx="1.5"/><rect x="13.5" y="4" width="6.5" height="6.5" rx="1.5"/><rect x="4" y="13.5" width="6.5" height="6.5" rx="1.5"/><rect x="13.5" y="13.5" width="6.5" height="6.5" rx="1.5"/>'],
  [/^ban chay$|^best sellers$/, '#e8622a', '<path d="M12 3.5l2.6 5.4 5.9.8-4.3 4.1 1 5.9-5.2-2.8-5.2 2.8 1-5.9L3.500 9.700l5.900-.8z"/>'],
  [/robusta|hat rang/, '#7a4b2a', '<ellipse cx="12" cy="12" rx="6.200" ry="9" transform="rotate(35 12 12)"/><path d="M16.500 5.500c-1.500 5-7.500 8-9 13"/>'],
  [/cold ?brew/, '#2f7de0', '<path d="M9.500 3h5M10 3v4.500L7.500 11v8.500A1.500 1.500 0 0 0 9 21h6a1.500 1.500 0 0 0 1.500-1.500V11L14 7.500V3M7.500 14h9"/>'],
  [/sua hat|oat/, '#7a4b2a', '<path d="M7 9l2-5h6l2 5v12H7zM7 9h10M9.500 4h5M12 12.500c-2 2-2 4 0 5.500 2-1.500 2-3.500 0-5.500z"/>'],
  [/tra sua|milk tea|matcha/, '#2f9159', '<path d="M6 8h12l-1.500 13h-9zM5 8h14M12 8l2-5.500"/><path d="M10 17.500h.01M13.500 17.500h.01M11.800 15h.01" stroke-width="2.600"/>'],
  [/ca phe trai cay/, '#dc3f66', '<path d="M6 8h12l-1.500 12.500h-9zM7 13h10M11 8l1.500-5H15"/><circle cx="17.500" cy="6.500" r="3"/>'],
  [/trai cay|juice|nuoc ep|fruit/, '#e8622a', '<circle cx="12" cy="12" r="8.500"/><circle cx="12" cy="12" r="5.800"/><path d="M12 6.200v11.600M7 9.100l10 5.800M17 9.100L7 14.900"/>'],
  [/^tra\b|tea/, '#2f9159', '<path d="M5 19C4 10 9 4.500 20 4c.5 10-5 15.500-13 13.500M5 19c2-5 5-8 9.500-10"/>'],
  [/banh|cake|pastry/, '#dc3f66', '<path d="M3.500 13L15 5.500c3 .5 5 3.500 5.500 7.500zM3.500 13v6h17v-6M3.500 16h17"/>'],
  [/cho thue|dich vu|rental|service/, '#2f7de0', '<rect x="3.500" y="5" width="17" height="11.500" rx="1.500"/><path d="M8.500 20h7M12 16.500V20"/>'],
  [/khac|other/, '#77736e', '<path d="M5.500 8h13l1 13h-15zM8.500 8V7a3.500 3.500 0 0 1 7 0v1"/>'],
  [/special/, '#dc3f66', '<path d="M7 5h10v6.500H7zM5 11.500h14M9.500 5V3.500h5V5M8 11.500l.8 2.500h6.400l.8-2.500M12 15.500v1.500M7 20.500h10"/>'],
  [/./, '#7a4b2a', '<path d="M5 9.500h11.500v6A4.500 4.500 0 0 1 12 20H9.500A4.500 4.500 0 0 1 5 15.500zM16.500 11h1.300a2.300 2.300 0 0 1 0 4.600h-1.300M8.500 3.500v3M12.500 3.500v3"/>'],
];
const catColor = (name) => ICONS.find(([k]) => k.test(plain(name)))[1];
const iconOf = (name) => { const [, c, d] = ICONS.find(([k]) => k.test(plain(name))); return `<svg class="ph" viewBox="0 0 24 24" style="color:${c}" aria-hidden="true">${d}</svg>`; };
const wayOf = (o) => (o.app ? `${o.app} ${o.app_id || ''}`.trim() : `${sourceOf(o)} · ${L(METHOD[o.mode])}`);

let online = true; // theo lần gọi máy chủ gần nhất
// Bản giữ trong máy cho các trang Admin (chỉ trong lúc trang đang mở): mở lại trang vừa xem trong 1 phút thì hiện ngay, quá 1 phút thì tải mới. Lưu, sửa, xoá bất cứ gì thì bỏ hết. Số liệu đang chạy (LIVE) không giữ
const GC = new Map(), GC_NEW = 6e4, LIVE = /^\/(dash|working|mepos|einv|kho\/waits)\b/;
async function get(path) {
  if (LIVE.test(path)) return api('GET', path);
  const x = GC.get(path); if (x && Date.now() - x.at < GC_NEW) return structuredClone(await x.d);
  const d = api('GET', path); GC.set(path, { at: Date.now(), d }); d.catch(() => GC.delete(path)); return structuredClone(await d);
}
async function api(method, path, body, headers = {}) {
  if (method !== 'GET') { GC.clear(); try { return await ask1(method, path, body, headers); } finally { GC.clear(); } }
  return ask1(method, path, body, headers);
}
async function ask1(method, path, body, headers) {
  const s = store.get('session');
  let r;
  try {
    r = await fetch('/api' + path, {
      method,
      headers: { ...(body ? { 'Content-Type': 'application/json' } : {}), ...(s ? { Authorization: 'Bearer ' + s.token } : {}), ...headers },
      body: body ? JSON.stringify(body) : undefined,
      signal: AbortSignal.timeout(path === '/print' ? 15000 : 8000),
    });
    online = true;
  } catch {
    online = false;
    throw Object.assign(new Error(L('Mất kết nối internet. Kiểm tra wifi rồi thử lại.')), { status: 0 });
  }
  const d = await r.json().catch(() => ({}));
  if (r.status === 401 && s && !headers['X-Shop-Token']) { store.set('session', null); location.reload(); } // 401 của tài khoản khách không đụng phiên nhân viên
  if (!r.ok) throw Object.assign(new Error(LE(d.error) || L('Có lỗi xảy ra')), { status: r.status, price: d.price, raw: d.error });
  return d;
}

function toast(msg, bad) {
  $('.toast')?.remove();
  const t = document.createElement('div');
  t.className = 'toast' + (bad ? ' bad' : '');
  t.setAttribute('role', 'status');
  t.textContent = msg;
  t.popover = 'manual';
  document.body.append(t);
  t.showPopover?.();
  setTimeout(() => t.remove(), bad ? 5000 : 2200);
}

// Menu ⋯ dùng chung (đầu trang, chân popup): các nút ít dùng và nút xoá nằm trong đó
const DOTS = '<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="5" cy="12" r="1.900"/><circle cx="12" cy="12" r="1.900"/><circle cx="19" cy="12" r="1.900"/></svg>';
const moreBtnHtml = (inner = '') => `<span class="mw"><button type="button" class="btn sm ib dotb" data-more aria-haspopup="menu" aria-label="${L('Thêm lựa chọn')}" title="${L('Thêm lựa chọn')}">${DOTS}</button><span class="mmenu" popover>${inner}</span></span>`;
document.addEventListener('click', (e) => {
  const b = e.target.closest?.('[data-more]'), m = b ? b.nextElementSibling : e.target.closest?.('.mmenu'); if (!m) return;
  if (!b) { if (e.target.closest('button, a')) m.hidePopover(); return; }
  if (b.was) { b.was = false; if (m.matches(':popover-open')) m.hidePopover(); return; } // bấm lại ⋯ khi menu đang mở thì đóng
  m.showPopover(); const r = b.getBoundingClientRect(), w = m.offsetWidth, h = m.offsetHeight;
  m.style.left = Math.max(8, Math.min(r.left < innerWidth / 2 ? r.left : r.right - w, innerWidth - w - 8)) + 'px'; m.style.top = (r.bottom + 6 + h > innerHeight - 8 ? Math.max(8, r.top - h - 6) : r.bottom + 6) + 'px';
});
document.addEventListener('pointerdown', (e) => { const b = e.target.closest?.('[data-more]'); if (b) b.was = b.nextElementSibling.matches(':popover-open'); }, true);
const BI = { filter: '<path d="M4 6h16M7 12h10M10 18h4"/>', print: '<path d="M7 8V3h10v5M7 17H4V8h16v9h-3"/><path d="M7 14h10v7H7z"/>', inv: '<path d="M6 3h9l4 4v14H6z"/><path d="M9 11h7M9 15h7M9 7h3"/>', tag: '<path d="M3 12V4h8l10 10-8 8z"/><circle cx="7.500" cy="8.500" r="1.200"/>', kit: '<path d="M5 3h14v18l-3-2-2 2-2-2-2 2-2-2-3 2z"/><path d="M9 8h6M9 12h6"/>' };
// Một kiểu popup duy nhất, big là bản rộng cho form dài. buttons: [{label, cls, act(pop)}]; act ném lỗi thì hiện trong popup.
// cls: lớp thêm cho popup, ví dụ 'wide' rộng hơn
function popup({ title, body, buttons = [], onClose, big, cls }) {
  const d = document.createElement('dialog'); d.className = [big ? 'big' : '', cls || ''].join(' ').trim();
  d.innerHTML = `<div class="pop"><header><h2>${esc(title)}</h2><button class="x" aria-label="${L('Đóng')}">×</button></header><main></main><footer></footer></div>`;
  const main = $('main', d), foot = $('footer', d);
  const pop = {
    el: d, main, locked: false,
    close() { d.close(); },
    set(html) { main.innerHTML = html; },
    lock(v) { pop.locked = v; $('.x', d).hidden = v; },
    buttons(list) {
      foot.innerHTML = ''; foot.hidden = !list.length;
      // Từ 3 nút trở lên trong Admin: nút xoá / huỷ vào ⋯, nút duyệt / từ chối vẫn ở ngoài. b.more: luôn vào ⋯; b.icon: nút hình (có chữ thì điện thoại chỉ hiện hình)
      const auto = typeof MENU !== 'undefined' && list.length >= 3 && list.some((b) => !b.cls?.includes('bad')), menu = list.filter((b) => b.more || (auto && b.cls?.includes('bad') && ![L('Không duyệt'), L('Từ chối')].includes(b.label))).sort((x, y) => !!x.cls?.includes('bad') - !!y.cls?.includes('bad')), hold = menu.length ? (foot.insertAdjacentHTML('beforeend', moreBtnHtml()), $('.mmenu', foot)) : null;
      for (const b of [...menu, ...list.filter((x) => !menu.includes(x))]) {
        const e = document.createElement('button');
        e.type = 'button'; e.className = 'btn ' + (b.cls || '') + (b.icon ? ' ib' + (b.text ? ' it' : '') : ''); e.textContent = b.icon ? '' : b.short || b.label; if (b.short) e.title = b.label;
        if (b.icon) { e.innerHTML = `<svg viewBox="0 0 24 24" aria-hidden="true">${BI[b.icon]}</svg>${b.text ? `<span>${esc(b.label)}</span>` : ''}`; e.title = b.label; e.setAttribute('aria-label', b.label); }
        e.onclick = async () => {
          e.disabled = true; $('.err', main)?.remove();
          try { await b.act(pop); } catch (x) {
            const p = document.createElement('p'); p.className = 'err'; p.setAttribute('role', 'alert'); p.textContent = x.message;
            main.append(p); p.scrollIntoView({ block: 'nearest' });
          }
          e.disabled = false;
        };
        (menu.includes(b) ? hold : foot).append(e);
      }
    },
  };
  pop.set(body || ''); pop.buttons(buttons);
  $('.x', d).onclick = () => pop.close();
  d.addEventListener('cancel', (e) => { if (pop.locked) e.preventDefault(); });
  d.addEventListener('close', () => { d.remove(); onClose?.(); });
  document.body.append(d); d.showModal();
  return pop;
}
// ---- Form chuẩn, dùng cho mọi popup tạo / sửa ----
// Hai cỡ: popup nhỏ (tối đa 6 ô) một cột; popup lớn big: true (nhiều hơn 6 ô, hoặc có bảng dòng hàng) hai cột đều nhau. Không tự chia cột trong từng form.
// fg(...): lưới form, ô nhập (field, select) tự xếp theo cỡ popup; chú thích, tiêu đề, nút chọn, bảng thì trải hết hàng. wide(x): ép một ô trải hết hàng. cell(id, x): ô bọc có id để ẩn / hiện. sec(tiêu đề, ...): gom một cột thành mục (popup lớn: hai mục đứng cạnh nhau)
const fg = (...x) => `<div class="fg">${x.filter(Boolean).join('')}</div>`, wide = (x) => `<div class="fw">${x}</div>`, cell = (id, x, attr = '') => `<div class="fc" id="${id}" ${attr}>${x}</div>`, sec = (t, ...x) => `<section class="fs"><h4>${t}</h4>${x.filter(Boolean).join('')}</section>`;
const field = (label, name, value = '', attr = '') => `<label class="f"><span>${label}</span><input name="${name}" value="${esc(attr.includes('data-vnd') ? vnd(value) : value)}" ${attr}></label>`;
const check = (label, name, on) => `<label class="chk"><input type="checkbox" name="${name}" ${on ? 'checked' : ''}>${label}</label>`;
// Ô chọn người: bấm mở danh sách có ảnh, tên và nhãn nhỏ (đang trong ca, quản lý). people: [{ n, tag, pic, on }]. Dùng chung cho mọi chỗ cần chọn nhân viên
const pickPerson = (label, name, people, v = '', none = L('Chọn người')) => `<div class="f pf" data-pf='${esc(JSON.stringify(people))}' data-none="${esc(none)}"><span>${label}</span><input type="hidden" name="${name}" value="${esc(v)}"><button type="button" class="pfb" aria-haspopup="listbox" aria-expanded="false">${pfShow(people.find((p) => p.n === v), none)}</button></div>`;
const pfShow = (p, none) => (p ? `${face(p.n, p.pic)}<span class="g">${esc(p.n)}${p.tag ? `<small class="${p.on ? 'onn' : 'mut'}">${esc(p.tag)}</small>` : ''}</span>` : `<span class="g mut">${esc(none)}</span>`) + '<i class="pfa" aria-hidden="true"></i>';
document.addEventListener('click', (e) => {
  const open = document.querySelector('.pfl'), item = e.target.closest('.pfl [data-p]'), btn = e.target.closest('.pfb'), close = () => { open.closest('.pf').querySelector('.pfb').setAttribute('aria-expanded', false); open.remove(); };
  if (item) { const w = item.closest('.pf'), p = JSON.parse(w.dataset.pf)[item.dataset.p], inp = w.querySelector('input'); inp.value = p.n; w.querySelector('.pfb').innerHTML = pfShow(p, w.dataset.none); close(); inp.dispatchEvent(new Event('change', { bubbles: true })); return; }
  if (open && !open.contains(e.target)) { const same = btn && btn.closest('.pf') === open.closest('.pf'); close(); if (same) return; }
  if (!btn) return;
  const w = btn.closest('.pf'), cur = w.querySelector('input').value, l = document.createElement('div'); l.className = 'pfl'; l.setAttribute('role', 'listbox');
  l.innerHTML = JSON.parse(w.dataset.pf).map((p, i) => `<button type="button" role="option" data-p="${i}" aria-selected="${p.n === cur}">${face(p.n, p.pic)}<span class="g">${esc(p.n)}${p.tag ? `<small class="${p.on ? 'onn' : 'mut'}">${esc(p.tag)}</small>` : ''}</span></button>`).join('');
  w.append(l); btn.setAttribute('aria-expanded', true); l.scrollIntoView({ block: 'nearest' }); l.querySelector('[aria-selected=true]')?.scrollIntoView({ block: 'nearest' });
});
document.addEventListener('keydown', (e) => { if (e.key === 'Escape' && document.querySelector('.pfl')) { e.preventDefault(); e.stopPropagation(); document.querySelector('.pfl').remove(); } }, true);
const select = (label, name, opts, v) => `<label class="f"><span>${label}</span><select name="${name}">${opts.map(([k, t]) => `<option value="${esc(k)}" ${k === v ? 'selected' : ''}>${esc(t)}</option>`).join('')}</select></label>`;
// Nút chọn: one là chọn một, không thì chọn nhiều, nút mã '' nghĩa là tất cả. picked() đọc các mã đang chọn.
const chips = (label, name, opts, on, one) => `<div class="f" data-f="${name}"><span>${label}</span><div class="opts" role="group" aria-label="${label}" data-chips="${name}" ${one ? 'data-one' : ''}>${opts.map(([k, t, sun]) => `<button type="button" ${sun ? `class="sp sp-${sun}"` : ''} data-v="${esc(k)}" aria-pressed="${on.includes(k)}">${sun ? sunIcon(sun) : ''}${esc(t)}</button>`).join('')}</div></div>`;
const picked = (root, n) => [...root.querySelectorAll(`[data-chips="${n}"] [aria-pressed=true]`)].map((b) => b.dataset.v);
const chipTaps = (root, after) => root.querySelectorAll('[data-chips]').forEach((g) => { const all = [...g.querySelectorAll('button')], set = (b, v) => b.setAttribute('aria-pressed', v), is = (b) => b.getAttribute('aria-pressed') === 'true'; all.forEach((b) => (b.onclick = () => {
  if ('one' in g.dataset || !b.dataset.v) all.forEach((x) => set(x, x === b));
  else { set(b, !is(b)); const any = all.find((x) => !x.dataset.v); if (any) set(any, !all.some((x) => x !== any && is(x))); }
  after?.(g.dataset.chips);
})); });
const val = (root, n) => { const e = root.querySelector(`[name="${n}"]`); return !e ? '' : e.type === 'checkbox' ? e.checked : e.value.trim(); }; // ô không có trong form này (chỉ hiện khi sửa, hay theo loại): coi như trống

function failScreen(e) {
  $('#app').innerHTML = `<div class="login"><div><p>${esc(e.message)}</p><button class="btn" onclick="location.reload()">${L('Thử lại')}</button></div></div>`;
  return new Promise(() => {});
}

// Đăng nhập: chọn tên, bấm PIN. Trả về user.
// Topping của một món: tops chứa mã nhóm (được cả nhóm) hoặc mã từng option
const topsOf = (p, groups) => groups.map((g) => ({ ...g, list: p.tops.includes(g.id) ? g.list : g.list.filter((a) => p.tops.includes(a.id)) })).filter((g) => g.list.length);
// Quyền theo vai trò: sell, orders, report, refund, menu, promo, staff, pay, settings
const can = (u, ...ps) => u.role === 'owner' || ps.some((p) => u.perms?.includes(p)); // chủ quán có mọi quyền, kể cả quyền mới thêm sau lúc đăng nhập
// Bàn phím PIN dùng chung cho đăng nhập và chấm công. submit ném lỗi thì hiện lỗi và cho nhập lại.
function pinPad(box, title, submit, back, backText = L('Chọn người khác')) {
  let p = '';
  box.innerHTML = `<div class="pinbox">${title ? `<h1>${esc(title)}</h1>` : ''}<div class="dots"></div><p class="err" role="alert"></p><div class="pad">${[1, 2, 3, 4, 5, 6, 7, 8, 9, '⌫', 0, 'OK'].map((k) => `<button type="button" ${k === '⌫' ? `aria-label="${L('Xoá')}"` : ''}>${k}</button>`).join('')}</div><p><button type="button" class="btn" id="back">${backText}</button></p></div>`;
  $('#back', box).onclick = back;
  box.querySelectorAll('.pad button').forEach((b) => (b.onclick = async () => {
    const k = b.textContent;
    if (k === '⌫') p = p.slice(0, -1);
    else if (k === 'OK') { try { return await submit(p); } catch (e) { p = ''; $('.err', box).textContent = e.message; } } else if (p.length < 6) p += k;
    $('.dots', box).innerHTML = '<i></i>'.repeat(p.length); $('.pad button:last-child', box).classList.toggle('full', p.length === 6); // đủ 6 số thì nút OK đổi màu để khỏi quên bấm
  }));
}
// Ai được vào phần nào. Đăng nhập nằm ở màn hình chính, vào Cashier hay Admin thì đã có sẵn tài khoản.
const ADMIN = ['report', 'orders', 'menu', 'promo', 'clients', 'staff', 'pay', 'settings', 'stock', 'money'];
const spacesFor = (u) => [...(can(u, 'sell') ? ['cashier', 'waiter', 'kitchen', 'screen'] : []), ...(can(u, ...ADMIN) ? ['admin'] : []), ...(u.role !== 'cashier' ? ['me'] : [])];
// Gõ tên, rồi PIN. box: chỗ để vẽ. Nhớ tên đăng nhập lần trước trên máy này.
function signIn(box, done) {
  const ask = () => {
    box.innerHTML = `<form><h2>${L('Đăng nhập')}</h2><p>${L('Nhập tên, rồi PIN của bạn')}</p>${field(L('Tên'), 'name', store.get('name') || '', 'maxlength="40" autocomplete="off" autocapitalize="words" spellcheck="false" required')}<button class="btn main wide">${L('Tiếp tục')}</button></form>`;
    $('form', box).onsubmit = (e) => { e.preventDefault(); const name = val(box, 'name'); if (name) pin(name); };
  };
  const pin = (name) => pinPad(box, name, async (p) => {
    const r = await api('POST', '/login', { name, pin: p });
    if (r.need_pin) return newPin(name, p);
    enter(r);
  }, ask);
  const enter = (r) => { store.set('name', r.user.name); store.set('session', { token: r.token, user: r.user }); done(); };
  // Nhân viên vào lần đầu bằng 123456: đặt PIN riêng, nhập hai lần
  const newPin = (name, old) => {
    pinPad(box, L('Tạo PIN riêng của bạn'), async (a) => {
      if (a.length !== 6 || a === old) throw new Error(L('Chọn PIN 6 số khác 123456'));
      pinPad(box, L('Nhập lại PIN mới'), async (b) => { if (a !== b) { newPin(name, old); $('.err', box).textContent = L('Hai lần nhập không giống nhau, làm lại nhé'); return; } enter(await api('POST', '/login', { name, pin: old, new_pin: a })); }, () => newPin(name, old), L('Quay lại'));
      hint(L('Nhập thêm một lần để chắc chắn'));
    }, ask, L('Quay lại'));
    hint(L('6 số, dùng để đăng nhập và check in'));
  };
  const hint = (t) => $('h1', box).insertAdjacentHTML('afterend', `<p class="pinh">${t}</p>`);
  ask();
}
// Người đang đăng nhập. Không có quyền ở đây thì về màn hình chính.
const login = (ps) => { const s = store.get('session'); if (s && can(s.user, ...ps)) return s.user; goTo(''); return new Promise(() => {}); };
// Dữ liệu nền của Admin: menu và nhân sự tải cùng lúc. Trang chủ gọi trước (BOOT) trong khi còn nạp file, đỡ phải chờ nối tiếp
const adminData = (u) => Promise.all([api('GET', '/menu'), can(u, 'staff', 'pay') ? api('GET', '/staff') : {}]);
// Tải bảng ra CSV mở bằng Excel
function saveCsv(name, rows) {
  const cell = (v) => { const t = String(v); return `"${(/^[=+\-@\t]/.test(t) && typeof v !== 'number' ? "'" + t : t).replace(/"/g, '""')}"`; };
  const a = document.createElement('a');
  a.href = URL.createObjectURL(new Blob(['\ufeff' + rows.map((r) => r.map(cell).join(',')).join('\r\n')], { type: 'text/csv' }));
  a.download = name + '.csv'; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 60000);
}
// Mở từ icon trên iPad/iPhone: đổi địa chỉ trong trang làm thanh trình duyệt hiện lại, nên chỗ đang đứng cất trong sessionStorage và tải lại trang.
const ICON = navigator.standalone === true;
const addr = () => (ICON && sessionStorage.getItem('at')) || location.hash;
const setAddr = (h) => (ICON ? sessionStorage.setItem('at', h || '#') : history.replaceState(null, '', h || '#'));
const goTo = (h) => { if (ICON) { setAddr(h); location.reload(); } else location.hash = h; };
// Dòng chuyển màn hình trong menu tài khoản, dùng chung: Trang chủ, rồi Cashier, Bếp, Admin nếu người này được vào (bỏ màn hình đang mở)
// Bấm tên thương hiệu trên thanh trên cùng: về Trang chủ
const homeTitle = (el, before = () => {}) => { if (!el) return; el.classList.add('home'); el.title = L('Trang chủ'); el.onclick = () => { before(); goTo(''); }; };
// Chụp ảnh lúc chấm công: mở camera trước. Không mở được thì vẫn chấm công, quản lý thấy là không có ảnh.
function selfie(pop, changed) {
  const v = $('.cam', pop.main), say = $('.cams', pop.main); let stream, on = false;
  const no = () => { if (on) return; v.hidden = true; say.className = 'cams err'; say.textContent = L('Không mở được camera. Vẫn chấm công được, quản lý sẽ thấy là không có ảnh.'); changed(false); };
  const late = setTimeout(no, 15000), off = () => { clearTimeout(late); stream?.getTracks().forEach((t) => t.stop()); };
  (async () => {
    try {
      stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: 'user', width: { ideal: 640 }, height: { ideal: 640 } }, audio: false });
      if (!pop.el.open || !v.isConnected) return off();
      v.onloadeddata = () => { clearTimeout(late); on = true; v.hidden = false; say.className = 'cams mut'; say.textContent = L('Ảnh chỉ để chấm công, tự xoá sau 15 ngày.'); changed(true); };
      v.srcObject = stream; await v.play();
    } catch { if (!on) { clearTimeout(late); no(); } }
  })();
  const at = (n, q) => { const c = document.createElement('canvas'), m = Math.min(v.videoWidth, v.videoHeight); c.width = c.height = n; c.getContext('2d').drawImage(v, (v.videoWidth - m) / 2, (v.videoHeight - m) / 2, m, m, 0, 0, n, n); return c.toDataURL('image/jpeg', q); };
  return { off, snap: () => (on && v.videoWidth ? { img: at(400, 0.72), small: at(88, 0.7) } : {}) };
}
// Bước cuối của chấm công, sau khi nhập PIN trên máy thu ngân: ca hôm nay, camera, giờ OT, nút check in / out. s: trạng thái từ máy chủ, send(d): gửi lên
function clockStep(pop, name, s, cas, send) {
  const what = s.open ? 'check out' : 'check in'; let ot = s.plan || 0; // phút OT nhân viên tự nhập, mỗi lần bấm một giờ. Có OT thì chọn lý do, Quản lý duyệt sau. Ca hỗ trợ đã xếp thì điền sẵn
  pop.set(`<p class="c"><b>${esc(name)}</b> · ${s.open ? L('Vào ca lúc {0}', timeOf(s.open)) : L('Chưa vào ca')}</p><p class="c mut">${s.shift ? `${shiftPill(s.shift.name, cas)} <span class="nw">${s.shift.t1}–${s.shift.t2}</span>` : L('Hôm nay chưa được xếp ca')}</p><video class="cam" playsinline muted hidden></video><p class="cams mut">${L('Đang mở camera…')}</p>`);
  if (s.open && s.hourly) {
    pop.main.insertAdjacentHTML('beforeend', `<p class="lab c">${L('Giờ OT hôm nay')}</p>${hourBox()}${s.extra >= 15 ? `<p class="c mut">${L('Bạn đã làm thêm {0} ngoài ca', hm(s.extra))}</p>` : ''}<div id="otw">${chips(L('Lý do tăng ca'), 'why', (s.ot_whys || []).map((w) => [w, L(w)]), [s.why], 1)}</div>`);
    hourTaps(pop.main, ot, (n) => { ot = n; $('#otw', pop.main).hidden = !n; }); chipTaps(pop.main);
  }
  const act = async () => {
    const why = ot ? picked(pop.main, 'why')[0] : undefined; if (ot && s.ot_whys?.length && !why) throw new Error(L('Chọn lý do tăng ca'));
    const shot = cam.snap(), r = await send({ act: s.open ? 'out' : 'in', ot, why, ...shot }); cam.off();
    pop.set(`${shot.img ? `<img class="cam" alt="" src="${shot.img}">` : ''}<p class="c"><b>${esc(name)}</b></p><p class="big">${timeOf(r.out || r.in)}</p><p class="c">${r.out ? L('Đã ra ca · {0}', hm(r.reg)) + (r.claim ? ' · OT ' + oh(r.claim) : '') : L('Đã vào ca')}</p>${r.wait ? `<p class="c mut">${L('OT đang chờ Quản lý duyệt.')}</p>` : ''}`);
    pop.buttons([{ label: L('Xong'), cls: 'main', act: () => pop.close() }]);
  };
  pop.buttons([]);
  const cam = selfie(pop, (ok) => pop.buttons([{ label: ok ? L('Chụp và {0}', what) : L('{0} không có ảnh', what[0].toUpperCase() + what.slice(1)), cls: ok ? 'main' : '', act }]));
  return cam;
}
const spaceLinks = (u, here, before = () => {}) => [...(u.role !== 'store' && spacesFor(u).length > 1 ? [[L('Trang chủ'), () => { before(); goTo(''); }, 1]] : []), ...[['cashier', 'Cashier'], ['waiter', 'Waiter App'], ['kitchen', L('Bếp')], ['admin', 'Admin'], ['me', 'Staff App']].filter(([k]) => k !== here && spacesFor(u).includes(k)).map(([k, t]) => [t, () => { before(); goTo('#' + k); }])];
// Chrome cho biết vị trí màn hình thứ hai thì mở thẳng ở đó, không thì người dùng tự kéo cửa sổ sang
async function secondWindow() {
  let at = '';
  try { const d = await window.getScreenDetails(), s = d.screens.find((x) => x !== d.currentScreen); if (s) at = `popup,left=${s.availLeft},top=${s.availTop},width=${s.availWidth},height=${s.availHeight}`; } catch {}
  if (!window.open(location.pathname + '#screen', 'gam-screen', at)) toast(L('Trình duyệt đang chặn cửa sổ mới. Cho phép rồi bấm lại.'), true);
}
// Màn hình khách. Máy tính: mở cửa sổ thứ hai để kéo sang màn hình phía khách. Máy tính bảng: chính máy đó thành màn hình khách.
function openScreen(before = () => {}) {
  if (!ICON && (/Windows NT/.test(navigator.userAgent) || matchMedia('(pointer: fine)').matches)) return secondWindow(); // máy POS Windows cảm ứng cũng là máy tính
  const pop = popup({ title: L('Màn hình khách'), body: `<p>${L('Máy này sẽ chỉ hiện bill và mã QR cho khách xem. Bán hàng trên một máy khác.')}</p><p>${L('Muốn thoát thì giữ tay trên logo 2 giây.')}</p>`, buttons: [{ label: L('Huỷ'), act: () => pop.close() }, { label: L('Dùng máy này'), cls: 'main', act: () => { before(); goTo('screen'); } }] });
}
// Mục Màn hình khách ngay dưới tên, dùng chung cho menu Cashier và Admin
const screenLink = (u, before) => (spacesFor(u).includes('screen') ? [[L('Màn hình khách'), () => openScreen(before)]] : []);
if (ICON) document.addEventListener('click', (e) => { const a = e.target.closest('a[href^="#"]'); if (a) { e.preventDefault(); goTo(a.getAttribute('href')); } });
// Ô tìm kiếm dùng chung: có chữ thì hiện nút × để xoá, xoá xong vẫn gõ tiếp được
const findBox = (id, label, hint, v = '', cls = '') => `<span class="fbox ${cls}"><input class="in" type="search" id="${id}" aria-label="${label}" placeholder="${hint}" value="${esc(v)}" autocomplete="off" enterkeyhint="search"><button type="button" class="fx" aria-label="${L('Xoá chữ đang tìm')}"><svg viewBox="0 0 22 22" aria-hidden="true"><circle cx="11" cy="11" r="11"/><path d="M7.500 7.500l7 7M14.500 7.500l-7 7"/></svg></button></span>`;
document.addEventListener('mousedown', (e) => { if (e.target.closest?.('.fx')) e.preventDefault(); });
document.addEventListener('click', (e) => { const b = e.target.closest?.('.fx'); if (!b) return; const i = b.previousElementSibling; i.value = ''; i.dispatchEvent(new Event('input', { bubbles: true })); i.focus(); });
const picUrl = (i) => `/api/shop/photo/${i.id}?v=${i.pic}`; // ảnh món
const logoUrl = (c) => (c?.pic ? `/api/shop/logo/${c.id}?v=${c.pic}` : ''); // logo kênh bán
const logoImg = (c, cls = 'lg') => (c?.pic ? `<img class="${cls}" alt="" src="${logoUrl(c)}">` : '');
// Bàn phím trên iPad: bấm ẩn bàn phím, bấm Tìm/Enter, chạm ra ngoài hay cuộn danh sách thì ô đang gõ phải thôi nhận chữ, nếu không bàn phím cứ bật lại
const typing = () => { const e = document.activeElement; return e?.matches?.('textarea, input:not([type=checkbox], [type=radio], [type=date], [type=time], [type=month], [type=file])') ? e : null; };
const hideKeys = (e) => { const i = typing(); if (i && !(e && (i.parentNode.contains(e.target) || e.target.closest?.('label')?.contains(i)))) i.blur(); };
document.addEventListener('click', hideKeys, true); document.addEventListener('touchmove', hideKeys, { passive: true });
document.addEventListener('keydown', (e) => { if (e.key === 'Enter' && !e.isComposing && !e.defaultPrevented && typing()?.matches('input') && !e.target.form) e.target.blur(); });
if (window.visualViewport) { let h = visualViewport.height, w = innerWidth; visualViewport.addEventListener('resize', () => { const n = visualViewport.height; if (n - h > 120 && w === innerWidth) hideKeys(); h = n; w = innerWidth; }); }
// Nút tên người dùng ở góc phải trên và menu xổ xuống của nó, dùng chung cho Cashier và Admin
const ARROW = '<svg class="arr" viewBox="0 0 12 8" aria-hidden="true"><path d="M1.500 1.500L6 6l4.500-4.500"/></svg>';
// ---- Tin nhắn nội bộ (Inbox): icon trên thanh trên cùng, chấm đếm chưa đọc; bấm mở popup hội thoại. Dùng chung Admin, Cashier, Staff App ----
// Quản lý / văn phòng nhắn ai cũng được (chọn người ở "Nhắn mới"); nhân viên quán chỉ trả lời. Nút chat cạnh tên người tạo mở thẳng cuộc với người đó, kèm ngữ cảnh (số đơn, phiếu)
const INB = { th: '', to: null, timer: 0, pop: null, data: null, as: '' }; // as: trên màn Cashier, nhắn với tư cách tài khoản quầy của quán (xem server)
const chatQ = (q = '') => (INB.as ? `${q ? q + '&' : '?'}as=${encodeURIComponent(INB.as)}` : q);
const CHAT_SVG = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 5h16v11H8l-4 4z"/></svg>';
const inboxBtn = () => `<button class="btn inb" id="inb" aria-label="${L('Tin nhắn')}" title="${L('Tin nhắn')}">${CHAT_SVG}<i class="cnt num" id="inbn" hidden></i></button>`;
const chatBtn = (name, uid = '', ref = '') => (name && name !== user?.name ? `<button type="button" class="cb" data-chat="${esc(uid || '')}" data-cname="${esc(name)}" data-ref="${esc(ref)}" aria-label="${L('Nhắn cho {0}', name)}" title="${L('Nhắn cho {0}', name)}">${CHAT_SVG}</button>` : '');
// Ảnh của mình đổi ở máy khác (hoặc quản lý đổi giùm): cập nhật phiên và nút tên trên máy này
function syncAv(av) {
  const s = store.get('session'); if (av === undefined || !s?.user || user?.id !== s.user.id || (s.user.av || '') === av) return;
  user.av = av; store.set('session', { ...s, user: { ...s.user, av } }); const b = $('#me'), old = b && $('.av, .ini', b); if (old) old.outerHTML = mePic(user);
}
async function inboxPoll() {
  if (!$('#inb')) return;
  try { INB.data = await api('GET', '/chat' + chatQ()); syncAv(INB.data.av); await sysPoll(); if (opsOn()) await opsLoad(); inboxBadge(); if (INB.pop) inboxDraw(); } catch {}
}
// Số trên nút Tin nhắn: tin chưa đọc + mục đang hỏng (Hệ thống) + thông báo chưa đọc (Staff App). Còn chưa đọc thì nút nhấp nháy chậm
function inboxBadge() { const n = (INB.data?.threads || []).reduce((a, t) => a + t.unread, 0) + (INB.sys?.red || 0) + (newsOn() ? NN : 0) + (opsOn() ? OPS?.red || 0 : 0), e = $('#inbn'); if (e) { e.hidden = !n; e.textContent = n > 99 ? '99+' : n; } $('#inb')?.classList.toggle('new', n > 0); }
// Cuộc "Thông báo" ghim đầu Tin nhắn ở Staff App: tin Quản lý gửi mọi người, chỉ đọc. Dữ liệu và cách vẽ ở me.js (N, NN, drawNews)
const newsOn = () => !INB.as && typeof drawNews === 'function';
// Cuộc "Vận hành" ghim đầu Tin nhắn ở Admin: bếp đang chờ, ai trong ca, việc cần xử lý. Dữ liệu và cách vẽ ở biz.js (OPS, opsLoad, opsDraw). Việc gấp (đỏ) tính như tin chưa đọc
const opsOn = () => !INB.as && typeof opsLoad === 'function' && typeof goTab === 'function' && opsCan();
const opsItem = () => pinItem('ops', L('Vận hành'), L('Bếp, ca làm, việc cần xử lý'), OPS ? L('{0} bill chờ bếp · {1} người trong ca · {2} việc', OPS.wait, OPS.on.length, OPS.todo.length) : L('Đang tải…'), OPS?.red);
const pinItem = (k, name, sub, last, un) => `<button class="th sys ${INB.th === k ? 'on' : ''} ${un ? 'un' : ''}" data-sys="${k}"><span class="av sysav">${CHAT_SVG}</span><span><b><span class="nm">${name}</span></b><small>${sub}</small><small class="lst">${last}</small></span><span>${un ? '<i class="dot"></i>' : ''}</span></button>`;
// Cuộc "Hệ thống" ghim đầu Tin nhắn, chỉ quản lý (owner) trên trang quản lý: các mục Cần bổ sung / đang hỏng (cùng dữ liệu bong bóng vàng ở Dashboard); bấm một mục thì nhảy tới đúng trang. Đang hỏng (đỏ) tính như tin chưa đọc
const sysOn = () => !INB.as && user?.role === 'owner' && typeof GAPS === 'function' && typeof goTab === 'function';
async function sysPoll() {
  if (!sysOn()) { INB.sys = null; return; } if (INB.sys && Date.now() - INB.sys.at < 3e5) return;
  try { const { gaps } = await api('GET', '/gaps'); INB.sys = { gaps, at: Date.now(), red: gaps.filter((g) => g.red).length }; } catch { INB.sys = INB.sys || { gaps: [], at: Date.now(), red: 0 }; }
}
const sysItem = () => { const g = INB.sys?.gaps || [], red = INB.sys?.red || 0; return pinItem('sys', L('Hệ thống'), L('Thông báo cho quản lý'), g.length ? (red ? L('{0} đang hỏng · {1} cần bổ sung', red, g.length - red) : L('{0} việc cần bổ sung', g.length)) : L('Hệ thống chạy đủ'), red); };
const CHBACK = () => `<button type="button" class="chb" data-chb aria-label="${L('Quay lại')}"><svg viewBox="0 0 10 18" aria-hidden="true"><path d="M8.500 1.500 1.500 9l7 7.500"/></svg></button>`;
const chBack = () => { clearInterval(INB.mt); INB.th = ''; INB.to = null; INB.ref = ''; inboxDraw(); };
function sysDraw(p) {
  const g = INB.sys?.gaps || [], T = GAPS(), where = (x) => (x.go && TABS[x.go] ? L(TABS[x.go][0]) : x.k === 'support' ? 'gampos.com' : '');
  $('.cr', p.main).innerHTML = `<header class="ch">${CHBACK()}<span class="av sysav">${CHAT_SVG}</span><span><b>${L('Hệ thống')}</b><small>${L('Thông báo cho quản lý')}</small></span></header><div class="cm sysm" data-th="sys">${g.length ? g.map((x, i) => `<button type="button" class="mg ${x.red ? 'red' : ''}" data-sg="${i}" ${x.go && !mayOpen(x.go) ? 'disabled' : ''}><em>${esc(where(x))}</em><p><b>${L(T[x.k][0], numOf(x.n))}</b> ${L(T[x.k][1], numOf(x.n), numOf(x.extra || 0), esc(x.eg?.[0] || ''))}${x.eg?.length && x.k !== 'support' ? ` · ${esc(x.eg.join(', '))}${x.n > x.eg.length ? '…' : ''}` : ''}</p></button>`).join('') : `<p class="mut ctr">${L('Hệ thống chạy đủ, không có gì cần bổ sung')}</p>`}</div>`;
  p.main.querySelectorAll('[data-sg]').forEach((b) => (b.onclick = () => { const x = g[+b.dataset.sg]; if (x.go) { p.close(); goTab(x.go); } }));
}
function inboxWire() {
  const b = $('#inb'); if (!b) return; b.onclick = () => inboxOpen();
  clearInterval(INB.timer); INB.timer = setInterval(inboxPoll, 40000); inboxPoll();
  if (!document.body.dataset.chatwire) { document.body.dataset.chatwire = '1'; document.addEventListener('click', (e) => { const c = e.target.closest('[data-chat]'); if (!c) return; e.preventDefault(); e.stopPropagation(); inboxOpen('', { id: c.dataset.chat, name: c.dataset.cname }, c.dataset.ref); }, true); }
}
const AVC = ['#5b7fb8', '#5a9b7a', '#c08a3e', '#b36a7f', '#7f6fb3', '#4e9aa8'];
const avUrl = (av) => (av ? `/api/avatar/${esc(av)}` : '');
// Ảnh đại diện, luôn tròn. Chưa có ảnh thì hai chữ viết tắt trên nền màu theo tên
const avatar = (name, av = '', cls = '') => { const n = String(name || '?').trim(), h = [...n].reduce((a, c) => a + c.charCodeAt(0), 0), ini = n.split(/\s+/).filter(Boolean).slice(-2).map((w) => w[0]).join('').toUpperCase() || '?'; return av ? `<img class="av ${cls}" alt="" loading="lazy" src="${avUrl(av)}">` : `<span class="av ${cls}" style="background:${AVC[h % AVC.length]}">${esc(ini)}</span>`; };
// Đọc ảnh từ máy, cắt giữa theo khung w×h (mặc định vuông 600px) cho nhẹ
const squarePic = (f) => fitPic(f, 600, 600);
async function fitPic(f, w, h) {
  const u = await new Promise((ok, no) => { const r = new FileReader(); r.onload = () => ok(r.result); r.onerror = no; r.readAsDataURL(f); }), i = new Image();
  try { i.src = u; await i.decode(); } catch { throw new Error(L('Không đọc được ảnh này, chọn ảnh JPG hoặc PNG')); }
  const c = document.createElement('canvas'), x = c.getContext('2d'), k = Math.min(i.naturalWidth / w, i.naturalHeight / h), sw = w * k, sh = h * k; c.width = w; c.height = h; x.fillStyle = '#fff'; x.fillRect(0, 0, w, h); x.imageSmoothingQuality = 'high';
  x.drawImage(i, (i.naturalWidth - sw) / 2, (i.naturalHeight - sh) / 2, sw, sh, 0, 0, w, h); return c.toDataURL('image/jpeg', 0.82);
}
// Ô chọn ảnh dùng chung (ảnh món, logo kênh). Ảnh tự cắt vuông. Trả về hàm đọc: undefined là không đổi, '' là xoá, còn lại là ảnh mới
const picBox = (title, hint) => `<div class="ipic"><button type="button" id="pv" aria-label="${L('Chọn ảnh')}"></button><div><b>${title}</b><span class="mut">${hint}</span><nav><button type="button" class="btn sm" id="pk"></button><button type="button" class="btn sm" id="px">${L('Xoá ảnh')}</button></nav></div><input type="file" id="pf" accept="image/*" hidden></div>`;
function picWire(root, now, w = 600, h = 600) {
  let photo; const pf = $('#pf', root), show = () => { const u = photo ?? now; $('#pv', root).innerHTML = u ? `<img alt="" src="${esc(u)}">` : '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 8h3.500L9 5.500h6L16.500 8H20v11H4z"/><circle cx="12" cy="13.200" r="3.200"/></svg>'; { const b = $('#pk', root), t = u ? L('Đổi ảnh') : L('Chọn ảnh'); if (b.dataset.ic == null) b.textContent = t; else { b.title = t; b.setAttribute('aria-label', t); b.hidden = !u; } } $('#px', root).hidden = !u; };
  show(); $('#pv', root).onclick = $('#pk', root).onclick = () => pf.click(); $('#px', root).onclick = () => { photo = ''; show(); };
  pf.onchange = async () => { const f = pf.files[0]; pf.value = ''; if (!f) return; try { photo = await fitPic(f, w, h); show(); } catch (e) { toast(e.message, true); } };
  return () => photo;
}
// Tự đổi ảnh đại diện, mở từ icon máy ảnh trên ảnh của mình
function avatarPop() {
  const u = store.get('session')?.user || {}; const pop = popup({ title: L('Ảnh đại diện'), body: picBox(L('Ảnh của bạn'), L('Mọi người thấy ảnh này trong Tin nhắn, Danh bạ. Ảnh tự cắt ở giữa cho vừa vòng tròn.')), buttons: [{ label: L('Lưu'), cls: 'main', act: async () => {
    const p = photo(); if (p === undefined) return pop.close(); const { av } = await api('PUT', '/my/avatar', { photo: p }), s = store.get('session'); store.set('session', { ...s, user: { ...s.user, av } }); pop.close(); location.reload(); } }] });
  $('.ipic', pop.main).classList.add('rd'); const photo = picWire(pop.main, avUrl(u.av), 320, 320);
}
// Ảnh của mình kèm icon máy ảnh ở góc: bấm vào là đổi ảnh. Dùng ở menu tên và Tổng quan của Staff App
const myAv = (u) => `<button type="button" class="ave" data-ava aria-label="${L('Đổi ảnh đại diện')}" title="${L('Đổi ảnh đại diện')}">${avatar(u.name, u.av)}<i><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 8h3.500L9 5.500h6L16.500 8H20v11H4z"/><circle cx="12" cy="13" r="3.200"/></svg></i></button>`;
document.addEventListener('click', (e) => { if (e.target.closest?.('[data-ava]')) { $('.drop')?.off(); avatarPop(); } });
const roleText = (r) => ({ owner: 'Quản lý', manager: 'Quản lý', staff: 'Nhân viên', cashier: 'Thu ngân', accountant: 'Kế toán', kitchen: 'Bếp', waiter: 'Phục vụ', office: 'Văn phòng' })[r] || r || '';
const chatWhen = (t) => { const d = new Date(t + 7 * 36e5), today = new Date(Date.now() + 7 * 36e5).toISOString().slice(0, 10), s = d.toISOString(); return s.slice(0, 10) === today ? s.slice(11, 16) : `${s.slice(8, 10)}/${s.slice(5, 7)} ${s.slice(11, 16)}`; };
function inboxOpen(th = '', to = null, ref = '') {
  INB.th = th || (to?.id ? [INB.data?.me || user.id, to.id].sort().join('|') : ''); INB.to = to; INB.ref = ref;
  if (!INB.pop) { INB.pop = popup({ title: L('Tin nhắn'), big: true, cls: 'chatp', body: '<div class="chat"><aside class="cl"></aside><section class="cr"></section></div>', onClose: () => { INB.pop = null; clearInterval(INB.mt); } }); }
  INB.pop.main.onclick = (e) => { if (e.target.closest('[data-chb]')) chBack(); };
  inboxDraw(); inboxLoad();
}
const peerAv = (id) => [...(INB.data?.peers || []), ...(INB.data?.threads || []).map((t) => t.with)].find((x) => x.id === id)?.av || '';
function inboxDraw() {
  const p = INB.pop; if (!p) return; const d = INB.data || { threads: [], peers: [] }, cl = $('.cl', p.main), cur = INB.th;
  p.el.classList.toggle('one', !!(INB.th || INB.to)); // điện thoại: đang mở một cuộc thì chỉ hiện cuộc đó, nút ‹ về danh sách
  // Hai tab bên trái: Tin nhắn (các cuộc đã có) và Danh bạ (bấm để mở cuộc). Quản lý, văn phòng thấy mọi người; nhân viên quán chỉ thấy quản lý
  INB.tab ||= 'msg'; if (!d.peers.length) INB.tab = 'msg';
  const tabs = d.peers.length ? `<nav class="ctabs">${[['msg', L('Tin nhắn')], ['ppl', L('Danh bạ')]].map(([k, t]) => `<button type="button" data-ct="${k}" class="${k === INB.tab ? 'on' : ''}">${t}</button>`).join('')}</nav>` : '';
  const item = (x, grouped = false) => `<button class="th ${x.th === cur ? 'on' : ''} ${x.unread ? 'un' : ''}" data-th="${esc(x.th || [INB.data?.me || user.id, x.with.id].sort().join('|'))}" data-id="${esc(x.with.id)}" data-name="${esc(x.with.name)}" data-role="${esc(x.with.role || '')}" data-store="${esc(x.with.store || '')}" data-av="${esc(x.with.av || '')}">${avatar(x.with.name, x.with.av)}<span><b><span class="nm">${esc(x.with.name)}</span></b><small>${grouped ? esc(L(roleText(x.with.role)) || '') : `${esc(x.with.store || L('Văn phòng'))}${x.with.role ? ` · ${esc(L(roleText(x.with.role)))}` : ''}`}</small>${x.last ? `<small class="lst">${x.last.uid === (INB.data?.me || user.id) ? L('Bạn') + ': ' : ''}${esc(x.last.text)}</small>` : ''}</span>${x.last ? `<span><span class="tm">${chatWhen(x.last.at)}</span>${x.unread ? '<i class="dot"></i>' : ''}</span>` : '<span></span>'}</button>`;
  const list = INB.tab === 'ppl'
    ? (() => { const g = new Map(); d.peers.forEach((x) => { const k = x.store || ''; g.set(k, [...(g.get(k) || []), x]); }); const keys = [...g.keys()].sort((a, b) => (b === '') - (a === '') || a.localeCompare(b, 'vi')); return keys.map((k) => `<h4 class="cg">${esc(k || L('Văn phòng'))}</h4>${g.get(k).map((x) => item({ with: x }, true)).join('')}`).join('') || `<p class="mut">${L('Chưa có ai')}</p>`; })() // Danh bạ gom theo quán, Văn phòng xếp đầu
    : `${opsOn() ? opsItem() : ''}${sysOn() ? sysItem() : ''}${newsOn() ? pinItem('news', L('Thông báo'), L('Quản lý gửi mọi người'), esc(N?.rows[0]?.title || L('Chưa có thông báo nào')), NN) : ''}${d.threads.map((t) => item(t)).join('')}${d.threads.length || INB.to || sysOn() || newsOn() || opsOn() ? '' : `<p class="mut">${L('Chưa có tin nhắn nào')}</p>`}`;
  cl.innerHTML = tabs + `<div class="cll">${list}</div>`; // tab đứng yên, chỉ danh sách cuộn
  cl.querySelectorAll('[data-ct]').forEach((b) => (b.onclick = () => { INB.tab = b.dataset.ct; inboxDraw(); }));
  cl.querySelectorAll('[data-sys]').forEach((b) => (b.onclick = () => { INB.th = b.dataset.sys; INB.to = null; INB.ref = ''; inboxDraw(); }));
  if (INB.th === 'sys') { clearInterval(INB.mt); sysDraw(p); return; }
  if (INB.th === 'ops') { clearInterval(INB.mt); opsDraw($('.cr', p.main)); return; }
  if (INB.th === 'news') { clearInterval(INB.mt); drawNews($('.cr', p.main)); return; }
  cl.querySelectorAll('[data-th]').forEach((b) => (b.onclick = () => { INB.th = b.dataset.th; INB.to = { id: b.dataset.id, name: b.dataset.name, role: b.dataset.role, store: b.dataset.store, av: b.dataset.av }; INB.ref = ''; inboxDraw(); inboxLoad(); })); // chọn trong Danh bạ thì vẫn ở Danh bạ; gửi tin xong cuộc mới hiện bên Tin nhắn
  if (!INB.th && !INB.to) { $('.cr', p.main).innerHTML = `<p class="mut ctr">${L('Chọn một cuộc trò chuyện')}</p>`; return; }
  if (!$('.cm', p.main) || $('.cm', p.main).dataset.th !== INB.th) { $('.cr', p.main).innerHTML = `<header class="ch"></header><div class="cm"></div><form class="cf"><textarea rows="1" placeholder="${L('Nhắn tin…')}" aria-label="${L('Tin nhắn')}"></textarea><button class="snd" type="submit" aria-label="${L('Gửi')}" title="${L('Gửi')}"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 12l16-8-5 16-3-6z"/><path d="M12 14l8-10"/></svg></button></form>`; $('.cm', p.main).dataset.th = INB.th; if (!INB.th) $('.cm', p.main).innerHTML = `<p class="mut ctr">${L('Bắt đầu cuộc trò chuyện')}</p>`; }
  $('.ch', p.main).innerHTML = `${CHBACK()}${avatar(INB.to?.name, INB.to?.av ?? peerAv(INB.to?.id))}<span><b>${esc(INB.to?.name || '')}</b><small>${esc(INB.to?.store || L('Văn phòng'))}${INB.to?.role ? ' · ' + esc(L(roleText(INB.to.role))) : ''}</small></span>`;
  const f = $('.cf', p.main), ta = $('textarea', f); if (INB.ref && !ta.value) ta.value = INB.ref + ' ';
  f.onsubmit = async (e) => { e.preventDefault(); const text = ta.value.trim(); if (!text || INB.busy) return; INB.busy = true; try { const r = await api('POST', '/chat' + chatQ(), { to: INB.to?.id || '', name: INB.to?.name || '', text }); INB.th = r.th; INB.to = { ...(INB.to || {}), id: r.with.id, name: r.with.name }; ta.value = ''; INB.ref = ''; await inboxLoad(); inboxPoll(); } catch (x) { toast(x.message, true); } finally { INB.busy = false; } };
  ta.onkeydown = (e) => { if (e.isComposing || e.keyCode === 229) return; if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); f.requestSubmit(); } }; // bộ gõ tiếng Việt: Enter lúc đang ghép chữ bắn hai lần, bỏ lần đang ghép
  p.main.querySelectorAll('.th').forEach((b) => b.classList.toggle('on', b.dataset.th === INB.th || (!b.dataset.th && !!INB.to)));
}
async function inboxLoad() {
  const p = INB.pop; if (!p || !INB.th || ['sys', 'news', 'ops'].includes(INB.th)) return; clearInterval(INB.mt);
  const draw = async () => { if (!INB.pop || !$('.cm', INB.pop.main)) return; try { const { msgs } = await api('GET', '/chat' + chatQ('?th=' + encodeURIComponent(INB.th))); const box = $('.cm', INB.pop.main), was = box.dataset.th === INB.th ? box.dataset.n : ''; box.dataset.n = msgs.length; box.dataset.th = INB.th; if (was === String(msgs.length) && box.children.length) return; let lastDay = ''; const dayLab = (t) => { const d = new Date(t + 7 * 36e5).toISOString().slice(0, 10), today = new Date(Date.now() + 7 * 36e5).toISOString().slice(0, 10); return d === today ? L('Hôm nay') : `${d.slice(8)}/${d.slice(5, 7)}`; }; box.innerHTML = msgs.length ? msgs.map((m) => { const d = new Date(m.at + 7 * 36e5).toISOString().slice(0, 10), sep = d !== lastDay ? `<span class="day">${dayLab(m.at)}</span>` : ''; lastDay = d; return `${sep}<div class="mg ${m.uid === (INB.data?.me || user.id) ? 'me' : ''}"><p>${esc(m.text)}</p><small>${new Date(m.at + 7 * 36e5).toISOString().slice(11, 16)}</small></div>`; }).join('') : `<p class="mut ctr">${L('Bắt đầu cuộc trò chuyện')}</p>`; box.scrollTop = box.scrollHeight; const t = (INB.data?.threads || []).find((x) => x.th === INB.th); if (t && t.unread) { t.unread = 0; inboxPoll(); } } catch {} };
  await draw(); if (!matchMedia('(max-width: 700px)').matches) $('.cf textarea', p.main)?.focus(); /* điện thoại: đừng tự bật bàn phím */ INB.mt = setInterval(draw, 8000);
}
const mePic = (u) => u.av ? avatar(u.name, u.av, "sm") : `<b class="ini" aria-hidden="true">${esc(String(u.name || "?").trim().split(/\s+/).slice(-2).map((w) => w[0]).join("").toUpperCase())}</b>`;
const meBtn = (u, cls = '') => `<button class="btn me ${cls}" id="me" aria-haspopup="menu" aria-expanded="false" aria-label="${esc(u.name)}">${mePic(u)}<span>${esc(u.name)}</span>${ARROW}</button>`;
// items: [[chữ, việc cần làm]]. Mục cuối (đăng xuất) có gạch ngăn phía trên.
function dropMenu(btn, u, items) {
  if ($('.drop')) return $('.drop').off();
  const d = document.createElement('div'), r = btn.getBoundingClientRect(), left = r.left + r.width / 2 < innerWidth / 2;
  d.className = 'drop'; d.style.cssText = `top:${r.bottom + 8}px;${left ? `left:${Math.max(8, r.left)}px` : `right:${Math.max(8, document.documentElement.clientWidth - r.right)}px`}`;
  d.innerHTML = `<p class="${u.role === 'cashier' ? '' : 'wav'}">${u.role === 'cashier' ? '' : myAv(u)}<b>${esc(u.name)}</b>${u.role === 'cashier' || !u.role_name ? '' : `<span class="mut">${esc(L(u.role_name))}</span>`}</p><div role="menu">${items.map(([t, , sep], i) => `<button role="menuitem" data-m="${i}"${sep ? ' class="sep"' : ''}>${t}</button>`).join('')}</div>`;
  // Lớp trong suốt phía sau: bấm ra ngoài chỉ đóng menu, không trúng món hay nút bên dưới
  const back = document.createElement('div'); back.className = 'dropbg'; back.onclick = () => d.off();
  const key = (e) => {
    if (e.key === 'Escape') { d.off(); btn.focus(); }
    if (e.key === 'ArrowDown' || e.key === 'ArrowUp') { e.preventDefault(); const l = [...d.querySelectorAll('button')]; l[(l.indexOf(document.activeElement) + (e.key === 'ArrowDown' ? 1 : l.length - 1)) % l.length].focus(); }
  };
  d.off = () => { back.remove(); d.remove(); btn.setAttribute('aria-expanded', false); document.removeEventListener('keydown', key); removeEventListener('resize', d.off); };
  document.body.append(back, d); btn.setAttribute('aria-expanded', true);
  document.addEventListener('keydown', key); addEventListener('resize', d.off);
  d.querySelectorAll('[data-m]').forEach((b) => (b.onclick = async () => { d.off(); try { await items[b.dataset.m][1](); } catch (e) { toast(e.message, true); } }));
  if (btn.matches(':focus-visible')) $('button', d).focus();
}
// Ô chọn dùng chung: thay ô <select> mặc định của trình duyệt bằng một nút mở danh sách nổi (cùng kiểu menu tài khoản).
// Ô <select> gốc vẫn giữ (ẩn) nên val(), onchange, name vẫn chạy như cũ. Gọi fancySelects() sau khi vẽ, hoặc để MutationObserver tự gọi.
const FX_LAYOUT = ['gridColumnStart', 'gridColumnEnd', 'gridRowStart', 'gridRowEnd', 'flexGrow', 'flexShrink', 'flexBasis', 'alignSelf', 'order'];
function fancySelects(root = document) {
  root.querySelectorAll('select:not([data-fx]):not([multiple])').forEach((sel) => {
    const cs = getComputedStyle(sel), lay = Object.fromEntries(FX_LAYOUT.map((k) => [k, cs[k]]));
    sel.dataset.fx = '1'; const b = document.createElement('button'); b.type = 'button'; b.setAttribute('aria-haspopup', 'listbox'); b.setAttribute('aria-expanded', 'false');
    b.innerHTML = '<span class="fsv"></span>' + ARROW; sel.fxBtn = b; Object.assign(b.style, lay); sel.style.display = 'none'; sel.before(b); sel.addEventListener('change', () => fxSync(sel));
    b.onclick = (e) => { e.preventDefault(); fxOpen(sel); }; fxSync(sel);
  });
  root.querySelectorAll('select[data-fx]').forEach(fxSync);
}
function fxSync(sel) {
  const b = sel.fxBtn; if (!b) return; const t = sel.selectedOptions[0]?.textContent || '', lab = sel.getAttribute('aria-label') || sel.closest('label')?.querySelector('span')?.textContent || '';
  const cls = 'fsel ' + [...sel.classList].join(' '); if (b.className !== cls) b.className = cls;
  if (b.firstChild.textContent !== t) b.firstChild.textContent = t; if (b.disabled !== sel.disabled) b.disabled = sel.disabled; if (lab && b.getAttribute('aria-label') !== lab + ': ' + t) b.setAttribute('aria-label', lab + ': ' + t);
}
// Dùng chung cho Cashier và User App.
// Hình cho mức đá và mức ngọt, nhận theo tên lựa chọn. Ly có số viên đá, giọt đường tô đầy theo mức.
const GLASS = '<path class="gl" d="M9 8h18l-2.500 25h-13z"/>', cube = (x, y, r = 0) => `<rect class="ic" x="${x}" y="${y}" width="7" height="7" rx="1.500" transform="rotate(${r} ${x + 3.5} ${y + 3.5})"/>`, NO = '<path class="no" d="M6 35L34 5"/>';
const drops = (n) => [7, 20, 33].map((x, i) => `<path class="dr${i < n ? ' full' : ''}" d="M${x} 9c3.500 6 5.500 10 5.500 14a5.500 5.500 0 0 1-11 0c0-4 2-8 5.500-14z"/>`).join('');
const PICS = [
  [/^nong|^hot/, '<path class="ht" d="M7 17h21v9a8 8 0 0 1-8 8h-5a8 8 0 0 1-8-8zM28 19h2.500a4 4 0 0 1 0 8H28M13 12c-2-3 2-4 0-7M21 12c-2-3 2-4 0-7"/>'],
  [/khong da|no ice/, GLASS + NO], [/da rieng/, '<path class="gl" d="M3 8h16l-2.500 25h-11z"/>' + cube(26, 25) + cube(29, 16, 12) + cube(22, 17, -10)],
  [/it da/, GLASS + cube(14.5, 23, 10)], [/nhieu da/, GLASS + cube(12, 24, -8) + cube(18.5, 23, 10) + cube(12.5, 15.5, 8) + cube(19, 14, -12)], [/\bda\b/, GLASS + cube(12, 24, -8) + cube(18, 22, 12)],
  [/khong (duong|ngot)/, drops(0) + NO], [/it (duong|ngot)/, drops(1)], [/nhieu (duong|ngot)|(duong|ngot) nhieu/, drops(3)], [/\b(duong|ngot)\b/, drops(2)],
];
const picOf = (name) => { const d = PICS.find(([k]) => k.test(plain(name))); return d ? `<svg viewBox="0 0 40 40" aria-hidden="true">${d[1]}</svg>` : ''; };
// Form nhỏ nổi gắn vào một nút (cùng kiểu với danh sách chọn nổi): body là các ô nhập, check(root) kiểm tra rồi trả giá trị, ném lỗi thì hiện ngay trong form. Bấm ra ngoài thì trả null
// Không có ok: form không có nút riêng, chính nút gắn vào vẫn bấm được (nổi trên nền mờ); onInput(root) chạy mỗi lần gõ
function formAt(anchor, { title = '', body, ok, check, onInput }) {
  return new Promise((done) => {
    $('.dsel')?.off(); $('.frm')?.off(); const r = anchor.getBoundingClientRect(), host = anchor.closest('dialog') || document.body, up = innerHeight - r.bottom < 320;
    const d = document.createElement('div'), back = document.createElement('div'); d.className = 'frm'; d.setAttribute('role', 'dialog'); back.className = 'dropbg dim'; // nền tối phía sau khung
    d.style.cssText = `${up ? `bottom:${innerHeight - r.top + 8}px` : `top:${r.bottom + 8}px`};width:${Math.min(360, innerWidth - 16)}px`;
    d.innerHTML = `<form novalidate>${title ? `<p class="frt">${esc(title)}</p>` : ''}${body}<p class="err" role="alert" hidden></p>${ok ? `<button class="btn main" type="submit">${esc(ok)}</button>` : ''}</form>`;
    const key = (e) => { if (e.key === 'Escape') end(null); };
    const lift = !ok && anchor.style.cssText; if (!ok) { anchor.style.position = 'relative'; anchor.style.zIndex = 21; } // nút gắn vào nổi trên nền mờ để bấm được
    const end = (v) => { back.remove(); d.remove(); if (!ok) anchor.style.cssText = lift || ''; document.removeEventListener('keydown', key); done(v); };
    d.off = () => end(null); back.onclick = () => end(null); host.append(back, d); d.style.left = Math.max(8, Math.min(r.left + r.width - d.offsetWidth, innerWidth - d.offsetWidth - 8)) + 'px'; document.addEventListener('keydown', key);
    const er = $('.err', d), btn = $('[type=submit]', d);
    d.err = (m) => { er.textContent = m || ''; er.hidden = !m; };
    $('form', d).onsubmit = async (e) => { e.preventDefault(); if (!btn) return; er.hidden = true; btn.disabled = true; try { end(await check(d)); } catch (x) { er.textContent = x.message; er.hidden = false; btn.disabled = false; } };
    if (onInput) { d.oninput = () => onInput(d); onInput(d); }
    $('input', d)?.focus();
  });
}
// Danh sách chọn nổi gắn vào một nút (cùng kiểu dropdown): list = [{ v, label, sub, off }], off: hiện mờ, không chọn được, trả về v đã chọn, hoặc null nếu bấm ra ngoài
function pickAt(anchor, list, cur) {
  return new Promise((done) => {
    $('.dsel')?.off(); const r = anchor.getBoundingClientRect(), host = anchor.closest('dialog') || document.body, up = innerHeight - r.bottom < 60 + list.length * 46;
    const d = document.createElement('div'), back = document.createElement('div'); d.className = 'drop dsel' + (list.some((o) => o.v === cur) ? '' : ' nosel'); d.setAttribute('role', 'listbox'); back.className = 'dropbg';
    d.style.cssText = `${up ? `bottom:${innerHeight - r.top + 8}px` : `top:${r.bottom + 8}px`};left:${r.left}px;min-width:${Math.min(Math.max(r.width, 200), innerWidth - 16)}px;max-width:${innerWidth - 16}px`;
    d.innerHTML = `<div class="dso">${list.map((o, i) => `<button type="button" role="option" data-i="${i}" aria-selected="${o.v === cur}" ${o.off ? 'disabled' : ''}>${esc(o.label)}${o.sub ? `<small>${esc(o.sub)}</small>` : ''}</button>`).join('')}</div>`;
    const key = (e) => { if (e.key === 'Escape') end(null); };
    const end = (v) => { back.remove(); d.remove(); document.removeEventListener('keydown', key); done(v); };
    d.off = () => end(null); back.onclick = () => end(null); host.append(back, d); d.style.left = Math.max(8, Math.min(r.left, innerWidth - d.offsetWidth - 8)) + 'px'; document.addEventListener('keydown', key); // không lọt ra ngoài mép màn hình
    d.querySelectorAll('[data-i]').forEach((x) => (x.onclick = () => end(list[x.dataset.i].v))); const sel = $('[aria-selected=true]', d); if (sel) sel.focus(); else { d.tabIndex = -1; d.focus({ preventScroll: true }); } // chưa chọn thì không tô sẵn dòng nào
  });
}
function fxOpen(sel) {
  if ($('.dsel')) return $('.dsel').off(); const b = sel.fxBtn, r = b.getBoundingClientRect(), host = b.closest('dialog') || document.body, all = [...sel.options].filter((o) => !o.hidden);
  const d = document.createElement('div'), back = document.createElement('div'), below = innerHeight - r.bottom, up = below < 260 && r.top > below, maxH = Math.max(160, Math.min(360, (up ? r.top : below) - 16));
  d.className = 'drop dsel'; d.setAttribute('role', 'listbox'); back.className = 'dropbg';
  d.style.cssText = `${up ? `bottom:${innerHeight - r.top + 6}px` : `top:${r.bottom + 6}px`};left:${Math.max(8, Math.min(r.left, innerWidth - Math.max(r.width, 200) - 8))}px;min-width:${Math.max(r.width, 200)}px;max-height:${maxH}px`;
  d.innerHTML = `${all.length > 10 ? `<input class="dsq" placeholder="${L('Tìm')}" aria-label="${L('Tìm')}">` : ''}<div class="dso">${all.map((o, i) => `<button type="button" role="option" data-i="${i}" aria-selected="${o.selected}" ${o.disabled ? 'disabled' : ''}>${esc(o.textContent)}</button>`).join('')}</div>`;
  const key = (e) => { if (e.key === 'Escape') { d.off(); b.focus(); } if (e.key === 'ArrowDown' || e.key === 'ArrowUp') { e.preventDefault(); const l = [...d.querySelectorAll('.dso button:not([hidden])')]; l[(l.indexOf(document.activeElement) + (e.key === 'ArrowDown' ? 1 : l.length - 1)) % l.length]?.focus(); } };
  d.off = () => { back.remove(); d.remove(); b.setAttribute('aria-expanded', false); document.removeEventListener('keydown', key); removeEventListener('resize', d.off); };
  back.onclick = d.off; host.append(back, d); d.style.left = Math.max(8, Math.min(r.left, innerWidth - d.offsetWidth - 8)) + 'px'; b.setAttribute('aria-expanded', true); document.addEventListener('keydown', key); addEventListener('resize', d.off);
  d.querySelectorAll('[data-i]').forEach((x) => (x.onclick = () => { const o = all[x.dataset.i]; d.off(); b.focus(); if (sel.value !== o.value) { sel.value = o.value; sel.dispatchEvent(new Event('input', { bubbles: true })); sel.dispatchEvent(new Event('change', { bubbles: true })); } fxSync(sel); }));
  const q = $('.dsq', d); if (q) { q.oninput = () => { const w = plain(q.value); d.querySelectorAll('.dso button').forEach((x) => (x.hidden = !plain(x.textContent).includes(w))); }; q.focus(); } else ($('[aria-selected=true]', d) || $('.dso button', d))?.focus();
  $('[aria-selected=true]', d)?.scrollIntoView({ block: 'nearest' });
}
function logout() { store.set('session', null); sessionStorage.removeItem('ord'); setAddr(''); location.reload(); }

// ---- In: vẽ bill ra ảnh 1-bit ----
function drawSlip(paper, lines) {
  const W = { 40: 280, 58: 384 }[paper] || 576, c = document.createElement('canvas'), x = c.getContext('2d');
  const font = (l) => `${l.b ? 700 : 500} ${l.s || 24}px -apple-system,"Segoe UI",Roboto,Arial,sans-serif`;
  const wrap = (t, w) => {
    const out = ['']; for (const k of String(t).split(' ')) { const n = out.at(-1) ? out.at(-1) + ' ' + k : k; if (x.measureText(n).width > w && out.at(-1)) out.push(k); else out[out.length - 1] = n; } return out;
  };
  const rows = []; let y = 6;
  for (const l of lines) {
    if (l.hr) { rows.push({ hr: 1, y: y + 8 }); y += 18; continue; }
    if (l.qr) { const q = qrcode(0, 'M'); q.addData(l.qr); q.make(); const n = q.getModuleCount(), m = Math.max(3, Math.floor(Math.min(220, W * 0.5) / n)); rows.push({ q, n, m, y }); y += n * m + 10; continue; } // mã QR theo dõi đơn
    x.font = font(l); const s = l.s || 24, rw = l.r ? x.measureText(l.r).width + 14 : 0;
    wrap(l.t, W - rw - (l.in || 0)).forEach((t, i) => { rows.push({ ...l, t, r: i ? '' : l.r, y: y + s }); y += Math.round(s * 1.34); });
  }
  c.width = W; c.height = y + 8;
  x.fillStyle = '#fff'; x.fillRect(0, 0, W, c.height); x.fillStyle = '#000';
  for (const l of rows) {
    if (l.hr) { x.fillRect(0, l.y, W, 2); continue; }
    if (l.q) { const x0 = Math.round((W - l.n * l.m) / 2); for (let r = 0; r < l.n; r++) for (let k = 0; k < l.n; k++) if (l.q.isDark(r, k)) x.fillRect(x0 + k * l.m, l.y + r * l.m, l.m, l.m); continue; }
    x.font = font(l); x.textAlign = l.c ? 'center' : 'left'; x.fillText(l.t, l.c ? W / 2 : l.in || 0, l.y);
    if (l.r) { x.textAlign = 'right'; x.fillText(l.r, W, l.y); }
  }
  return c;
}
function packSlip(c) {
  const d = c.getContext('2d').getImageData(0, 0, c.width, c.height).data, bpr = c.width / 8, bands = [];
  for (let y0 = 0; y0 < c.height; y0 += 800) {
    const h = Math.min(800, c.height - y0), o = new Uint8Array(bpr * h);
    for (let i = 0; i < c.width * h; i++) if (d[(y0 * c.width + i) * 4] < 150) o[((i / c.width) | 0) * bpr + ((i % c.width) >> 3)] |= 128 >> (i % c.width & 7);
    let t = ''; for (let i = 0; i < o.length; i += 8192) t += String.fromCharCode(...o.subarray(i, i + 8192));
    bands.push([h, btoa(t)]);
  }
  return { width: c.width, bands };
}
const itemName = (l) => l.name + (l.size ? ` (${l.size})` : '');
// Món theo giờ thì ghi '1,5 giờ', còn lại ghi số phần. Bill luôn tiếng Việt nên h mặc định là 'giờ'.
const amount = (l, h = 'giờ') => String(l.qty).replace('.', ',') + (l.hour ? ' ' + h : '');
const brief = (o) => o.lines.map((l) => `${amount(l, L('giờ'))} ${l.name}`).join(', ');
// Cấu hình theo quán: địa chỉ trên bill, máy in, và tài khoản ngân hàng của công ty mà quán thuộc về
const cfgAt = (cfg, s) => ({ ...cfg, store: s?.id, address: s?.address || s?.name || '', phone: s?.phone || '', printer: s?.printer ? '1' : '0', paper: s?.paper || '80', tprinter: s?.tprinter ? '1' : '0', tpaper: s?.tpaper || '58', tlate: String(s?.tlate === true ? 1 : s?.tlate || 0), ticket: s?.ticket ? '1' : '0', drawer: s?.drawer ? '1' : '0', bank_bin: s?.bank_bin || '', bank_acc: s?.bank_acc || '', bank_name: s?.bank_name || '', bill: s?.bill || 'print', wifi: s?.wifi || '', wifi_pass: s?.wifi_pass || '' });
// Món con của combo, ví dụ '1 x Cà phê sữa (M)'
const comboOf = (l) => (l.combo || []).map((c) => `${c.qty * (l.qty || 1)} x ${c.name}${c.size ? ` (${c.size})` : ''}`);
// Tiền VAT đã gồm trong bill, theo từng mức có thuế
const vatOf = (o) => { try { return Object.entries(JSON.parse(o.vat_json || '{}')).filter(([r, [, t]]) => r !== 'none' && t > 0); } catch { return []; } };
function billLines(cfg, o) {
  const L = [{ t: cfg.shop, s: 36, b: 1, c: 1 }];
  if (cfg.address) L.push({ t: cfg.address, s: 22, c: 1 });
  if (cfg.phone) L.push({ t: cfg.phone, s: 22, c: 1 });
  L.push({ t: shortNo(o), s: 44, b: 1, c: 1 }, ...(o.tag || o.client_name ? [{ t: o.tag || 'Khách: ' + o.client_name, s: 22 }] : []), { t: o.app ? wayOf(o) : o.ch_name, r: new Date(o.at).toLocaleString('vi-VN', { timeZone: 'Asia/Ho_Chi_Minh', dateStyle: 'short', timeStyle: 'short' }), s: 22 }, { hr: 1 });
  for (const l of o.lines) {
    L.push({ t: `${amount(l)} x ${itemName(l)}`, r: money(l.sum) });
    for (const c of comboOf(l)) L.push({ t: c, s: 21, in: 34 });
    for (const t of l.tops) L.push({ t: '+ ' + t.name, s: 21, in: 34 });
    if (l.note) L.push({ t: l.note, s: 21, in: 34 });
    if (l.cut) L.push({ t: 'Giảm ' + (l.cut.kind === 'pct' ? l.cut.v + '%' : money(l.cut.v * (l.qty || 1))), s: 21, in: 34 });
  }
  L.push({ hr: 1 });
  if (o.discount) L.push({ t: 'Tạm tính', r: money(o.total + o.discount), s: 22 }, { t: o.promo, r: '-' + money(o.discount), s: 22 });
  L.push({ t: 'Tổng cộng', r: money(o.total), s: 32, b: 1 }, { t: o.app ? 'Thanh toán qua app' : METHOD[o.mode], r: money(o.given - (o.deposit || 0)), s: 22 });
  if (o.deposit) L.push({ t: 'Đã đặt cọc' + (o.dep_mode ? ` (${METHOD[o.dep_mode] || ''})` : ''), r: '-' + money(o.deposit), s: 22 }, { t: 'Còn thu', r: money(o.total - o.deposit), s: 22 });
  if (o.given > o.total) L.push({ t: 'Tiền thối', r: money(o.given - o.total), s: 22 });
  for (const [r, [, t]] of vatOf(o)) L.push({ t: `Giá đã gồm VAT ${r}%`, r: money(t), s: 21 });
  // Khách trả chuyển khoản: in mã VietQR đúng số tiền bill (nội dung = mã chuyển khoản của bill)
  const due = o.total - (o.deposit || 0);
  if (o.mode === 'transfer' && cfg.bank_bin && cfg.bank_acc && due > 0 && typeof qrcode === 'function') L.push({ t: ' ', s: 8 }, { qr: vietqrText(cfg, due, o.memo || shortNo(o).replace(/\W/g, '')) }, { t: `Chuyển khoản ${money(due)} · ${cfg.bank_name || ''} ${cfg.bank_acc}`.trim(), s: 20, c: 1 });
  if (cfg.wifi) L.push({ t: ' ', s: 8 }, { t: `Wifi: ${cfg.wifi}${cfg.wifi_pass ? ' · Mật khẩu: ' + cfg.wifi_pass : ''}`, s: 22, c: 1 });
  L.push({ t: ' ', s: 10 }, { t: 'Cảm ơn quý khách!', s: 22, c: 1 });
  if (cfg.web && o.id && !o.app && typeof qrcode === 'function') L.push({ t: ' ', s: 8 }, { qr: cfg.web + '?don=' + o.id }, { t: 'Quét mã để xem món nào xong, điện thoại sẽ báo khi xong', s: 20, c: 1 });
  return L;
}
function ticketLines(o) {
  const L = [{ t: shortNo(o), s: 60, b: 1, c: 1 }, { t: `${(o.app ? wayOf(o) : o.ch_name).toUpperCase()} · ${timeOf(o.at)}`, s: 28, b: 1, c: 1 }, ...(o.tag ? [{ t: o.tag, s: 34, b: 1, c: 1 }] : []), { hr: 1 }];
  for (const l of o.lines.filter((x) => !x.hour && x.item !== 'fee-line')) {
    L.push({ t: `${amount(l)} x ${itemName(l)}`, s: 34, b: 1 });
    for (const t of l.tops) L.push({ t: '+ ' + t.name, s: 28, in: 40 });
    if (l.note) L.push({ t: l.note, s: 28, in: 40 });
  }
  return L;
}
// Tem dán ly: mỗi ly một tem, gồm số đơn, ly thứ mấy, tên món, topping và ghi chú. cfg.noTem là các món không cần tem (bánh, cho thuê...)
const cupsOf = (cfg, o) => o.lines.filter((l) => !l.hour && l.item !== 'fee-line' && !cfg.noTem?.has(l.item || l.id)).flatMap((l) => Array(l.qty).fill(l));
const noTemOf = (d) => new Set(d.items.filter((p) => d.cats.some((c) => c.id === p.cat && c.tem === 0)).map((p) => p.id)); // món thuộc nhóm không in tem
// Dòng đầu: kênh (Grab + mã app, Tại quán, Mang đi…) bên trái, số bàn hoặc giờ bên phải. Dòng hai: số đơn bên trái, ly thứ mấy bên phải. Chữ nhỏ hơn bill
const cupLines = (o, l, i, n) => [{ t: o.app ? wayOf(o) : String(o.ch_name || '').replace(/ · Bàn .*$/, ''), r: o.tbl ? `Bàn ${o.tbl}` : timeOf(o.at), s: 26, b: 1 }, { t: shortNo(o), r: `${i}/${n}`, s: 26 }, { hr: 1 }, { t: itemName(l), s: 30, b: 1 }, ...(l.combo ? [{ t: comboOf({ ...l, qty: 1 }).join(', '), s: 22 }] : []), ...(l.tops.length ? [{ t: l.tops.map((t) => t.name).join(', '), s: 22 }] : []), ...(l.note ? [{ t: l.note, s: 22, b: 1 }] : []), ...(o.tag || o.client_name || o.tbl ? [{ t: [o.tag || o.client_name, o.tbl ? timeOf(o.at) : ''].filter(Boolean).join(' · '), s: 18 }] : [])];
// Xong đơn thì in: bill cho khách rồi phiếu bếp, ra liền nhau trên máy in bill. Tem dán ly ra máy in tem.
const canPrint = (cfg) => cfg?.printer === '1' || cfg?.tprinter === '1';
const printErrs = (cfg, r) => [cfg.printer === '1' && r.error ? LE(r.error) : '', cfg.tprinter === '1' && r.terror ? `${L('Máy in tem')}: ${LE(r.terror)}` : ''].filter(Boolean).join(' · ');
// Tem của vài món chọn sẵn, có thể ở nhiều đơn. list: [{ o, i }], i là vị trí món trong đơn. Số 1/3 vẫn đếm theo cả đơn
const temOf = (cfg, list) => (cfg.tprinter === '1' ? list.flatMap(({ o, i }) => cupsOf(cfg, o).map((l, k, all) => (l === o.lines[i] ? packSlip(drawSlip(cfg.tpaper, cupLines(o, l, k + 1, all.length))) : null)).filter(Boolean)) : []);
// Quán có màn hình bếp thì tem chờ bếp bấm bắt đầu mới in (cfg.tlate), nên lúc thu tiền không in tem
// Quán chọn bill QR (cfg.bill) thì không in bill giấy, chỉ in phiếu bếp; khách quét mã trên màn hình khách
async function printOrder(cfg, o, { bill = true, ticket = true, cups = cfg.tlate === '0', drawer = false } = {}) {
  const page = (paper, lines) => packSlip(drawSlip(paper, lines)), pages = [];
  if (cfg.printer === '1') { if (bill && cfg.bill !== 'qr') pages.push(page(cfg.paper, billLines(cfg, o))); if (ticket && cfg.ticket === '1' && o.lines.some((l) => !l.hour && l.item !== 'fee-line')) pages.push(page(cfg.paper, ticketLines(o))); }
  const tem = cups ? temOf(cfg, o.lines.map((l, i) => ({ o, i }))) : [];
  const what = [...(cfg.printer === '1' && bill && cfg.bill !== 'qr' ? ['bill'] : []), ...(cfg.printer === '1' && ticket && cfg.ticket === '1' && o.lines.some((l) => !l.hour && l.item !== 'fee-line') ? ['kit'] : []), ...(tem.length ? ['tem'] : [])];
  return sendSlips(cfg, pages, tem, drawer && cfg.drawer === '1' && cfg.printer === '1', { oid: o.id, what });
}
async function sendSlips(cfg, pages, tem, drawer = false, ref = {}) {
  if (!pages.length && !tem.length) return;
  let r = await api('POST', '/print', { store: cfg.store, pages, tem: tem.slice(0, 60), drawer, ...ref });
  for (let i = 60; i < tem.length; i += 60) r = { ...r, ...(({ terror }) => ({ terror }))(await api('POST', '/print', { store: cfg.store, tem: tem.slice(i, i + 60), ...ref })) }; // đơn rất lớn thì gửi tem thành nhiều lần
  const e = printErrs(cfg, r);
  if (e) throw new Error(e + L(pages.length ? '. Bill đang chờ, sẽ tự in khi máy in sẵn sàng trong 30 phút.' : '. Tem đang chờ, sẽ tự in khi máy in sẵn sàng trong 30 phút.'));
}
// Quán chưa bật máy in bill (hoặc xem trên điện thoại): in bill qua trình duyệt — AirPrint, máy in của máy tính, lưu PDF
function webPrint(cfg, o) {
  $('#bill-print')?.remove(); const e = document.createElement('div'); e.id = 'bill-print'; e.innerHTML = `<img alt="" src="${drawSlip(cfg.paper, billLines(cfg, o)).toDataURL()}" style="width:${cfg.paper === '58' ? 48 : cfg.paper === '40' ? 35 : 72}mm">`;
  document.body.append(e); document.body.classList.add('prb'); const off = () => { e.remove(); document.body.classList.remove('prb'); };
  addEventListener('afterprint', () => setTimeout(off, 500), { once: true }); setTimeout(() => print(), 250);
}
// Phần tổng của bill, nền xám: tạm tính, giảm giá (nếu có), tổng
const billSum = (o) => { const n = o.lines.reduce((t, l) => t + (l.hour ? 1 : l.qty), 0), row = (a, b, c = '') => `<div class="row ${c}"><span class="g">${a}</span><span class="num">${b}</span></div>`; return `<div class="bsum">${row(`${L('Tạm tính')} <span class="mut">${n === 1 ? L('(1 món)') : L('({0} món)', n)}</span>`, money(o.total + (o.discount || 0)))}${o.discount ? row(`${L('Giảm giá')}${o.promo ? ` <span class="mut">${esc(o.promo)}</span>` : ''}`, '−' + money(o.discount), 'less') : ''}${row(L('Tổng'), money(o.total), 'sum')}${o.deposit ? row(`${L('Đã cọc')} <span class="mut">${L(METHOD[o.dep_mode] || '')}</span>`, '−' + money(o.deposit), 'less') + row(L('Còn thu'), money(o.total - o.deposit)) : ''}</div>`; };
const itemsOf = (o) => `<div class="list">${o.lines.map((l) => `<div class="row"><span class="g">${amount(l, L('giờ'))} x ${esc(itemName(l))}${l.tops.length || l.note || l.combo ? `<br><span class="mut">${esc([...comboOf(l), ...l.tops.map((t) => t.name), l.note].filter(Boolean).join(', '))}</span>` : ''}${l.cut ? `<br><span class="mut">${esc(`−${l.cut.kind === 'pct' ? l.cut.v + '%' : money(l.cut.v * (l.qty || 1))} · ${L(l.cut.why)}`)}</span>` : ''}</span><span class="num">${money(l.sum)}</span></div>`).join('')}${billSum(o)}</div>`;
// Dòng phụ dưới danh sách món, dùng chung cho popup đơn ở Admin và cột chi tiết ở Cashier
// Ghi chú riêng của đơn: tiền khách đưa, giữ giá, hoàn tiền
const orderMore = (o) => [
  o.tag && plain(o.tag) !== plain(o.client_name || '') && [L('Tên trên đơn web'), esc(o.tag)],
  o.given > o.total && [L('Khách đưa'), money(o.given)], o.given > o.total && [L('Tiền thối'), money(o.given - o.total)],
  o.fixed && [L('Giá'), L('Giữ giá lúc bán')],
  o.refund_at && (o.refund_how === 'void' ? [L('Đã huỷ'), esc([o.refund_by, o.refund_why].filter(Boolean).join(' · '))] : [L('Đã hoàn'), esc([L(METHOD[o.refund_how]), o.refund_why].filter(Boolean).join(' · '))]),
  o.wait_at && !o.refund_at && [L('Bill sai'), `<span class="warnt">${L('Chờ hủy')}${o.wait_by ? ' · ' + esc(o.wait_by) : ''}</span>`]].filter(Boolean);
// Thông tin dưới bill: mỗi thông tin một dòng, nhãn bên trái, giá trị bên phải. Dùng chung popup đơn ở Admin và cột chi tiết ở Cashier
const infoRows = (l) => l.map(([k, v, c = '']) => `<div class="${c}"><dt>${k}</dt><dd>${v}</dd></div>`).join('');
// Thao tác kho trên bill đã thanh toán, dùng chung Cashier và Admin: khách đổi sang mang đi, sửa hình thức thanh toán, đánh dấu bill sai, hủy bill
// Trả về [[nhãn, hàm]] theo quyền và trạng thái bill. after(): vẽ lại sau khi làm xong
function billActs(o, after) {
  if (!o || o.refund_at || o.del_at || o.a) return [];
  const l = [], bk = o.ch === 'lease' || o.ch === 'booking' || (o.lines || []).some((x) => x.book); // bill đặt phòng, tiền thuê: không có mang đi, đổi kênh, báo món xong
  if (o.ch === 'dine_in' && !bk && can(user, 'togo', 'sell')) l.push([L('Khách đổi sang mang đi'), () => toGo(o, after)]);
  if (o.mode !== 'app' && can(user, 'pay_fix')) l.push([L('Sửa hình thức thanh toán'), () => payFix(o, after)]);
  if (!bk && can(user, 'pay_fix')) l.push([L('Đổi kênh bán'), () => chFix(o, after)]);
  if (can(user, 'void_mark', 'void')) l.push(o.wait_at ? [L('Bỏ đánh dấu chờ hủy'), async () => { await api('POST', `/orders/${o.id}/wait`, { off: true }); toast(L('Đã bỏ đánh dấu')); after(); }] : [L('Bill sai, chờ hủy'), () => markWait(o, after)]);
  if (can(user, 'void')) l.push([L('Hủy bill'), () => voidBill(o, after), 'bad']);
  if (!bk && Date.now() - o.at < 864e5 && can(user, 'sell')) l.push([L('Báo lại khách món xong'), async () => { try { await api('POST', `/orders/${o.id}/ring`, {}); toast(L('Đã báo lại khách')); } catch (e) { toast(e.message, true); } }]); // khách bật thông báo thì điện thoại kêu lại
  return l;
}
// Chọn món nào, mấy ly (mặc định cả bill). Chỉ trừ thêm bao bì mang đi, không đổi tiền
function toGo(o, after) {
  const ls = o.lines.map((x, i) => ({ ...x, i })).filter((x) => !x.hour && x.qty > 0);
  const pop = popup({ title: L('Khách đổi sang mang đi'), body: `<p class="mut">${L('Trừ thêm ly, nắp, ống hút mang đi cho số ly chọn. Tiền bill giữ nguyên.')}</p><div class="list">${ls.map((x) => `<label class="row"><span class="g">${esc(x.name)}${x.size ? ' ' + esc(x.size) : ''}</span><input class="in num" data-tg="${x.i}" type="number" min="0" max="${x.qty}" value="${x.qty}" aria-label="${esc(x.name)}"><span class="mut">/ ${x.qty}</span></label>`).join('')}</div>`, buttons: [{ label: L('Đổi sang mang đi'), cls: 'main', act: async () => {
    const lines = [...pop.main.querySelectorAll('[data-tg]')].map((e) => ({ line: Number(e.dataset.tg), n: Math.min(Number(e.max), Math.max(0, Math.floor(Number(e.value) || 0))) })).filter((x) => x.n);
    if (!lines.length) throw new Error(L('Chọn ít nhất một ly')); const r = await api('POST', `/orders/${o.id}/togo`, { lines }); pop.close(); toast(L('Đã trừ bao bì mang đi cho {0} ly', r.n)); after(); } }] });
}
function payFix(o, after) {
  const pop = popup({ title: L('Sửa hình thức thanh toán {0}', shortNo(o)), body: `<p class="mut">${L('Chỉ sửa cách ghi nhận trên POS, không gọi hoàn tiền tới ngân hàng hay ví. Kho không đổi.')}</p>${select(L('Khách đã trả bằng'), 'to', [['cash', L('Tiền mặt')], ['transfer', L('Chuyển khoản')]], o.mode === 'cash' ? 'transfer' : 'cash')}${field(L('Ghi chú'), 'note', '', 'maxlength="200"')}`, buttons: [{ label: L('Lưu'), cls: 'main', act: async () => { await api('POST', `/orders/${o.id}/paymode`, { to: val(pop.main, 'to'), note: val(pop.main, 'note') }); pop.close(); toast(L('Đã sửa')); after(); } }] });
}
// Đổi kênh bán: dùng chung pick list kênh. Từ kênh app sang quầy thì chọn lại cách khách trả
async function chFix(o, after) {
  const chs = ((await api('GET', '/menu')).channels || []).filter((c) => c.id !== o.ch);
  const pop = popup({ title: L('Đổi kênh bán {0}', shortNo(o)), body: `<p class="mut">${L('Đang ở kênh {0}. Tiền bill giữ nguyên, kho không đổi.', esc(wayOf(o)))}</p>${select(L('Kênh mới'), 'to', chs.map((c) => [c.id, c.name]), chs[0]?.id)}${o.mode === 'app' ? select(L('Khách đã trả bằng'), 'mode', [['transfer', L('Chuyển khoản')], ['cash', L('Tiền mặt')]], 'transfer') : ''}${field(L('Ghi chú'), 'note', '', 'maxlength="150"')}`, buttons: [{ label: L('Lưu'), cls: 'main', act: async () => { await api('POST', `/orders/${o.id}/chfix`, { to: val(pop.main, 'to'), mode: o.mode === 'app' ? val(pop.main, 'mode') : undefined, note: val(pop.main, 'note') }); pop.close(); toast(L('Đã đổi kênh')); after(); } }] });
  const sel = pop.main.querySelector('[name=to]'), md = pop.main.querySelector('[name=mode]')?.closest('label, .fld, div');
  if (sel && md) { const app = new Set(chs.filter((c) => c.kind === 'app').map((c) => c.id)), sync = () => (md.hidden = app.has(sel.value)); sel.onchange = sync; sync(); }
}
function markWait(o, after) {
  const pop = popup({ title: L('Bill sai, chờ hủy {0}', shortNo(o)), body: `<p class="mut">${L('Chỉ đánh dấu, chưa hủy và chưa đổi kho. Người có quyền hủy sẽ duyệt cuối ngày.')}</p>${field(L('Số bill thay thế (nếu đã bấm lại)'), 'no', '', 'inputmode="numeric" maxlength="6" placeholder="#"')}`, buttons: [{ label: L('Đánh dấu'), cls: 'main', act: async () => { await api('POST', `/orders/${o.id}/wait`, { no: val(pop.main, 'no').replace(/\D/g, '') }); pop.close(); toast(L('Đã đánh dấu chờ hủy')); after(); } }] });
}
function voidBill(o, after) {
  const pop = popup({ title: L('Hủy bill {0}', shortNo(o)), body: `<p>${L('Bill {0} ra khỏi doanh thu của ngày bán. Kho được trả lại theo giờ bán.', money(o.total))}</p>${chips(L('Lý do'), 'why', [['wrong', L('Bấm sai, đã bấm lại bill khác')], ['not_made', L('Khách hủy, chưa pha')], ['made', L('Khách hủy, đã pha (tính vào hàng hủy)')]], [o.wait_at ? 'wrong' : ''], true)}${field(L('Số bill thay thế (nếu có)'), 'no', '', 'inputmode="numeric" maxlength="6"')}${field(L('Ghi chú'), 'note', '', 'maxlength="200"')}${field(L('PIN của bạn'), 'pin', '', 'type="password" inputmode="numeric" maxlength="6" autocomplete="off"')}`, buttons: [{ label: L('Hủy bill'), cls: 'bad', act: async () => {
    const why = picked(pop.main, 'why')[0]; if (!why) throw new Error(L('Chọn lý do hủy'));
    await api('POST', `/orders/${o.id}/void`, { why, no: val(pop.main, 'no').replace(/\D/g, ''), note: val(pop.main, 'note'), pin: val(pop.main, 'pin') }); pop.close(); toast(L('Đã hủy bill')); after(); } }] });
  chipTaps(pop.main);
}
const orderNote = (o, place = '') => { const fee = typeof feeOf === 'function' ? feeOf(o) : 0, src = (o.app || sourceOf(o)) + (o.web ? ' · Mobile' : ''); return `<dl class="oinf">${infoRows([
  (place || o.seller) && [place ? L('Cửa hàng') : L('Thu ngân'), esc([place, o.seller].filter(Boolean).join(' · '))], [L('Thời gian'), `${o.day ? o.day.split('-').reverse().join('/') + ' ' : ''}${timeOf(o.at)}`], [L('Kênh bán'), esc(src)], o.app_id && [L('Mã đơn app'), esc(o.app_id)],
  !o.app && [L('Thanh toán'), esc([L(METHOD[o.mode]), o.mode === 'transfer' && o.memo].filter(Boolean).join(' · '))],
  (o.client_name || o.client_phone) && [L('Khách'), [esc(o.client_name || ''), o.client_phone && `<a class="nw" href="tel:${esc(o.client_phone)}">${esc(o.client_phone)}</a>`].filter(Boolean).join(' · ')], ...orderMore(o),
  o.vat && ['VAT', '−' + money(o.vat), 'mny'], fee && [L('Hoa hồng app'), '−' + money(fee), 'mny'], fee && o.fee_x && [L('trong đó phí chương trình'), money(o.fee_x), 'subr'], fee && o.fee_vat && [L('trong đó VAT trên phí'), money(o.fee_vat), 'subr'],
  (o.vat || fee) && [L('Thực nhận '), money(o.total - (o.vat || 0) - fee), 'tot']].filter(Boolean))}</dl>`; };
const orderRow = (o, attr, tag = '') => `<button class="row" ${attr}><span class="g"><b>${shortNo(o)}</b> <span class="mut">${timeOf(o.at)} · ${esc(wayOf(o))}${o.no && o.label ? ' · Offline #' + esc(o.label) : ''}${o.refund_at ? ' · ' + L('đã hoàn') : ''}</span>${tag}<br><span class="mut">${esc(brief(o))}</span></span><span class="num">${money(o.total)}</span></button>`;

Object.assign(EN, { 'Bán hàng': 'Sales', 'Số đơn': 'Order no.', 'Doanh thu': 'Revenue', 'Giảm giá': 'Discount', 'Hoàn tiền ({0} đơn)': 'Refunds ({0} orders)', 'Theo kênh': 'By channel', 'Tiền mặt trong két': 'Cash in drawer', 'Lệch': 'Difference', 'Mở ca: {0}, {1}': 'Opened: {0}, {1}', 'Kết ca: {0}, {1}': 'Closed: {0}, {1}', 'Lúc mở ca, két {0} so với ca trước để lại': 'At opening, drawer was {0} vs. what the last shift left', 'Cửa hàng này chưa cài máy in bill': 'This store has no receipt printer', 'Món đã bán ({0})': 'Items sold ({0})', 'Phải có lúc này': 'Expected now', 'Đơn hoàn tiền': 'Refunded orders', 'Đơn đã xoá': 'Deleted orders', 'Nhân viên trong ca': 'Staff on shift', 'đang làm': 'working', '{0} giờ': '{0} h', 'Xem lúc {0}, ca chưa kết': 'Viewed at {0}, shift still open', 'Báo cáo giữa ca': 'Mid-shift report', 'Số liệu': 'Figures', 'Món ({0})': 'Items ({0})', 'Chưa bán món nào': 'No items sold yet' });
// ---- Báo cáo ca: dùng chung cho Cashier (xem và in ngay khi kết ca) và Admin (xem lại). tr là hàm dịch, bản in luôn tiếng Việt ----
const viT = (t, ...a) => t.replace(/\{(\d)\}/g, (_, i) => a[i]), dtOf = (t) => new Date(t).toLocaleString('vi-VN', { timeZone: 'Asia/Ho_Chi_Minh', dateStyle: 'short', timeStyle: 'short' });
// r.counted trống là ca đang chạy (xem giữa ca): chỉ có số phải có, chưa có đếm và lệch. fold: mục dài, trên màn hình thì gập lại, bản in bỏ qua
function shiftReport(r, tr = L) {
  const s = typeof r.sum === 'string' ? JSON.parse(r.sum || '{}') : r.sum || {}, M = s.modes || {}, live = r.counted == null, want = live ? r.open + r.sales - r.backs - r.outs : r.counted - r.diff, d = (v) => (v ? (v > 0 ? '+' : '−') + money(Math.abs(v)) : tr('Khớp'));
  const by = (x) => (x.by ? ' · ' + x.by : ''), num = (x) => '#' + String(x.no).padStart(3, '0');
  const rt = s.rent, RM = rt?.modes || {}; // đặt phòng, cho thuê thu trong ca: khối riêng, rồi tổng chung
  return [...(s.orders === undefined ? [] : [{ h: rt ? tr('F&B') : tr('Bán hàng'), rows: [[tr('Số đơn'), String(s.orders)], [rt ? tr('Doanh thu F&B') : tr('Doanh thu'), money(s.total), 1], ...['cash', 'transfer', 'app'].filter((k) => M[k]).map((k) => ['· ' + tr(METHOD[k]) + ` (${M[k].n})`, money(M[k].t)]), ...(s.discount ? [[tr('Giảm giá'), '−' + money(s.discount)]] : []), ...(s.refunds?.n ? [[tr('Hoàn tiền ({0} đơn)', s.refunds.n), '−' + money(s.refunds.t)]] : [])] }, ...(s.chans?.length ? [{ h: tr('Theo kênh'), rows: s.chans.map((c) => [`${c.name} (${c.n})`, money(c.t)]) }] : []),
    ...(rt ? [{ h: tr('Đặt phòng, cho thuê'), rows: [[tr('Số đơn'), String(rt.orders)], [tr('Doanh thu cho thuê'), money(rt.total), 1], ...['cash', 'transfer'].filter((k) => RM[k]).map((k) => ['· ' + tr(METHOD[k]) + ` (${RM[k].n})`, money(RM[k].t)]), ...(rt.deposit ? [[tr('Trong đó đã cọc trước'), money(rt.deposit)]] : [])] }, { h: tr('Tổng cả ca'), rows: [[tr('F&B'), money(s.total)], [tr('Cho thuê'), money(rt.total)], [tr('Tổng'), money(s.total + rt.total), 1]] }] : [])]),
    ...(s.items?.length ? [{ h: tr('Món đã bán ({0})', String(s.items.reduce((n, x) => n + x.n, 0)).replace('.', ',')), fold: 1, rows: s.items.map((x) => [`${String(x.n).replace('.', ',')} x ${x.name}`, money(x.t)]) }] : []),
    ...(r.open == null ? [] : [{ h: tr('Tiền mặt trong két'), rows: [[tr('Tiền đầu ca'), money(r.open)], [tr('Bán tiền mặt'), money(r.sales)], ...(r.backs ? [[tr('Hoàn tiền mặt'), '−' + money(r.backs)]] : []), ...(r.outs ? [[tr('Chi từ két'), '−' + money(r.outs)]] : []), ...(live ? [[tr('Phải có lúc này'), money(want), 1]] : [[tr('Phải có'), money(want)], [tr('Đếm được'), money(r.counted)], [tr('Lệch'), d(r.diff), 1], [tr('Để lại'), money(r.keep)], [tr('Mang về'), money(r.counted - r.keep)]])] }]),
    ...(s.outs?.length ? [{ h: tr('Chi từ két'), rows: s.outs.map((x) => [`${timeOf(x.at)} ${x.what}${x.note ? ': ' + x.note : ''}${by(x)}`, '−' + money(x.t)]) }] : []),
    ...(s.backs?.length ? [{ h: tr('Đơn hoàn tiền'), rows: s.backs.map((x) => [`${num(x)} ${timeOf(x.at)} · ${tr(METHOD[x.how] || '')}${x.why ? ': ' + x.why : ''}${by(x)}`, money(x.t)]) }] : []),
    ...(s.dels?.length ? [{ h: tr('Đơn đã xoá'), rows: s.dels.map((x) => [`${num(x)} ${timeOf(x.at)}${x.why ? ': ' + x.why : ''}${by(x)}`, money(x.t)]) }] : []),
    ...(s.staff?.length ? [{ h: tr('Nhân viên trong ca'), rows: s.staff.map((x) => [`${x.name} · ${timeOf(x.t_in)}–${x.t_out ? timeOf(x.t_out) : tr('đang làm')}`, tr('{0} giờ', String(x.h).replace('.', ','))]) }] : [])];
}
const shiftWho = (r, tr = L) => [tr('Mở ca: {0}, {1}', r.open_by || '–', dtOf(r.from_at)), r.counted == null ? tr('Xem lúc {0}, ca chưa kết', dtOf(r.at)) : tr('Kết ca: {0}, {1}', r.by, dtOf(r.at)), ...(r.open_diff ? [tr('Lúc mở ca, két {0} so với ca trước để lại', (r.open_diff > 0 ? 'dư ' : 'thiếu ') + money(Math.abs(r.open_diff)))] : [])];
const shiftRow = ([a, b, k]) => `<div class="row"><span class="g">${k ? `<b>${esc(a)}</b>` : esc(a)}</span><b class="num">${esc(b)}</b></div>`;
const shiftHtml = (r, folds = true) => `<p class="mut">${shiftWho(r).map(esc).join('<br>')}</p>${shiftReport(r).filter((x) => folds || !x.fold).map((x) => (x.fold ? `<details class="sfold"><summary><h4>${esc(x.h)}</h4></summary><div class="list">${x.rows.map(shiftRow).join('')}</div></details>` : `<h4>${esc(x.h)}</h4><div class="list">${x.rows.map(shiftRow).join('')}</div>`)).join('')}${r.note ? `<p class="mut">${L('Ghi chú')}: ${esc(r.note)}</p>` : ''}`;
// Báo cáo ca hai thẻ: Số liệu (tiền, kênh, chi, hoàn, nhân viên) và Món (món đã bán, nhiều nhất lên đầu)
const shiftTabs = (r) => {
  const s = typeof r.sum === 'string' ? JSON.parse(r.sum || '{}') : r.sum || {}, it = s.items || [], n = String(it.reduce((a, x) => a + x.n, 0)).replace('.', ',');
  const items = it.length ? `<div class="list">${it.map((x) => `<div class="row"><span class="g"><b class="num">${String(x.n).replace('.', ',')}</b> × ${esc(x.name)}</span><span class="num">${money(x.t)}</span></div>`).join('')}</div>` : `<p class="mut">${L('Chưa bán món nào')}</p>`;
  return `<div class="seg type stab" role="tablist"><button type="button" role="tab" data-stab="0" class="on">${L('Số liệu')}</button><button type="button" role="tab" data-stab="1">${L('Món ({0})', n)}</button></div><div data-sp="0">${shiftHtml(r, false)}</div><div data-sp="1" hidden>${items}</div>`;
};
// Thanh tab dùng chung trong popup: tabsBar(['A', 'B']) rồi các khung <div data-sp="0">, <div data-sp="1" hidden> ngay sau nó
const tabsBar = (labels) => `<div class="seg type stab" role="tablist">${labels.map((t, i) => `<button type="button" role="tab" data-stab="${i}" class="${i ? '' : 'on'}">${esc(t)}</button>`).join('')}</div>`;
document.addEventListener('click', (e) => { const b = e.target.closest('[data-stab]'); if (!b) return; const w = b.closest('.stab').parentElement; w.querySelectorAll('[data-stab]').forEach((x) => x.classList.toggle('on', x === b)); w.querySelectorAll(':scope > [data-sp]').forEach((p) => (p.hidden = p.dataset.sp !== b.dataset.stab)); });
function shiftLines(cfg, r, place) {
  const L2 = [{ t: r.counted == null ? 'BÁO CÁO GIỮA CA' : 'BÁO CÁO CA', s: 36, b: 1, c: 1 }, { t: place || cfg.address, s: 22, c: 1 }, { hr: 1 }, ...shiftWho(r, viT).map((t) => ({ t, s: 22 }))];
  for (const x of shiftReport(r, viT).filter((y) => !y.fold)) L2.push({ hr: 1 }, { t: x.h.toUpperCase(), s: 24, b: 1 }, ...x.rows.map(([t, v, k]) => ({ t, r: v, s: k ? 26 : 22, b: k ? 1 : 0 })));
  if (r.note) L2.push({ hr: 1 }, { t: 'Ghi chú: ' + r.note, s: 22 });
  if (r.counted != null) L2.push({ t: ' ', s: 10 }, { t: 'Ký tên', s: 22, c: 1 }, { t: ' ', s: 60 });
  return L2;
}
const printShift = (cfg, r, place) => { if (cfg.printer !== '1') throw new Error(L('Cửa hàng này chưa cài máy in bill')); return sendSlips(cfg, [packSlip(drawSlip(cfg.paper, shiftLines(cfg, r, place)))], []); };
// ---- VietQR: tạo mã ngay trên máy nên mất mạng vẫn hiện được (chuẩn NAPAS/EMVCo) ----
// Ảnh mã QR của một chữ hay một đường link
const qrPic = (t, size = 8) => { const q = qrcode(0, 'M'); q.addData(t); q.make(); return q.createDataURL(size, size * 2); };
let snd; // tiếng báo đơn mới, dùng ở Bếp và đơn web. iPad chỉ cho phát tiếng sau khi có người chạm vào màn hình
const audio = () => { try { snd ||= new (window.AudioContext || window.webkitAudioContext)(); if (snd.state !== 'running') snd.resume(); } catch {} };
const ding = () => { if (snd?.state !== 'running') return; [[880, 0], [1175, 0.16]].forEach(([f, t]) => { const o = snd.createOscillator(), g = snd.createGain(), at = snd.currentTime + t; o.frequency.value = f; g.gain.setValueAtTime(0.0001, at); g.gain.exponentialRampToValueAtTime(0.5, at + 0.02); g.gain.exponentialRampToValueAtTime(0.0001, at + 0.5); o.connect(g).connect(snd.destination); o.start(at); o.stop(at + 0.55); }); };
function vietqrText(cfg, amount, memo) { // chuỗi EMVCo, in thành QR trên bill hay màn hình
  const t = (id, v) => id + String(v.length).padStart(2, '0') + v;
  const s = t('00', '01') + t('01', '12') + t('38', t('00', 'A000000727') + t('01', t('00', cfg.bank_bin) + t('01', cfg.bank_acc)) + t('02', 'QRIBFTTA')) + t('53', '704') + t('54', String(amount)) + t('58', 'VN') + t('62', t('08', memo)) + '6304';
  let c = 0xffff;
  for (const ch of s) { c ^= ch.charCodeAt(0) << 8; for (let i = 0; i < 8; i++) c = (c & 0x8000 ? (c << 1) ^ 0x1021 : c << 1) & 0xffff; }
  return s + c.toString(16).toUpperCase().padStart(4, '0');
}
function vietqr(cfg, amount, memo) { const q = qrcode(0, 'M'); q.addData(vietqrText(cfg, amount, memo)); q.make(); return q.createDataURL(10, 10); }
// Đường link bill điện tử của một đơn: khách quét mã QR là mở trang đơn trên web của quán (món nào xong, tiền, giảm giá)
const billLink = (cfg, o) => (cfg.web && o?.id && !o.app ? cfg.web + '?don=' + o.id : '');
const billQr = (cfg, o) => { const u = billLink(cfg, o); return u && typeof qrcode === 'function' ? `<div class="qrc"><img alt="" src="${qrPic(u, 6)}"><span>${L('Quét mã để nhận bill trên điện thoại')}</span></div>` : ''; };

// ---- Đặt phòng theo giờ: giờ mở cửa của các quán và form đặt phòng, dùng chung Admin (Bán hàng › Đặt phòng) và Cashier (nhóm Đặt phòng) ----
const svcHours = (ids) => { const l = (typeof D !== 'undefined' ? D.stores : stores).filter((s) => s.active && (ids ? ids.includes(s.id) : s.booking)), mins = (t) => { const [h, m] = String(t || '').split(':').map(Number); return h * 60 + (m || 0); }; const o = l.filter((s) => s.open && s.close); if (!o.length) return [6.5, 21]; return [Math.min(...o.map((s) => mins(s.open))) / 60, Math.max(...o.map((s) => (mins(s.close) > mins(s.open) ? mins(s.close) : 24 * 60))) / 60]; };
// Cùng một form cho Admin và Cashier. fix: { store, done(id) } — Cashier: cố định quán đang bán, đặt xong gọi done để thu tiền, in bill ngay
async function svcPop(pre = '', fix = null) { // pre: phòng chọn sẵn (bấm Đặt phòng từ danh sách phòng)
  const [m0, { rows }] = await Promise.all([api('GET', '/menu'), api('GET', '/svcorders')]), sc = m0.cats.filter((c) => c.service), list = m0.items.filter((i) => sc.some((c) => c.id === i.cat) && i.unit !== 'month'); // phòng, tầng cho thuê tháng không đặt theo giờ
  if (!list.length) return toast(L('Chưa có phòng. Bấm Quản lý phòng & thiết bị để thêm.'), true);
  const today = new Date(Date.now() + 7 * 36e5).toISOString().slice(0, 10), has = (i, s) => !Object.keys(i.sold || {}).length || !!i.sold[s]?.length, allShops = fix ? (typeof D !== 'undefined' ? D.stores : stores).filter((s) => s.id === fix.store) : myStores(), shops = allShops.filter((s) => list.some((i) => has(i, s.id))), times = [], on = new Set(pre && list.some((i) => i.id === pre) ? [pre] : []);
  const [o1, o2] = svcHours(shops.map((s) => s.id)); for (let m = Math.round(o1 * 60 / 30) * 30; m <= o2 * 60 - 60; m += 30) times.push(`${String(m / 60 | 0).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`); // bắt đầu trong giờ mở cửa, ít nhất một giờ trước giờ đóng
  if (!shops.length) return toast(L('Cửa hàng này chưa có phòng nào'), true);
  const pop = popup({ title: L('Thêm đặt phòng'), big: true, body: fg(`<section class="fs"><h4>${L('Thời gian và phòng')}</h4>${shops.length > 1 ? select(L('Cửa hàng'), 'store', shops.map((s) => [s.id, s.name]), (pre && shops.find((s) => has(byId(list, pre), s.id))?.id) || (shops.some((s) => s.id === SH) ? SH : shops[0].id)) : ''}${field(L('Ngày'), 'day', today, `type="date" ${can(user, 'refund') ? '' : `min="${today}"`}`)}${select(L('Bắt đầu'), 't', times.map((t) => [t, t]), '09:00')}${select(L('Số giờ'), 'hours', [1, 2, 3, 4, 5, 6, 8, 10, 12].map((h) => [String(h), h + ' ' + L('giờ')]), '2')}<div class="f"><span>${L('Phòng, thiết bị (chọn được nhiều)')}</span><div id="spk"></div></div></section><section class="fs"><h4>${L('Khách và tiền')}</h4>${field(L('Tên khách'), 'name', '', 'maxlength="40"')}${field(L('Số điện thoại'), 'phone', '', 'type="tel" maxlength="16"')}${field(L('Ghi chú'), 'note', '', 'maxlength="60"')}<label class="f"><span>${L('Giá thực thu (đ)')}</span><input name="price" ${VND} placeholder="${L('Theo niêm yết')}"></label>${field(L('Lý do giảm (nếu thu thấp hơn niêm yết)'), 'why', '', 'maxlength="90" placeholder="Khách quen, thuê dài…"')}<p class="mut" id="pxh">${L('Để trống là thu đúng giá niêm yết. Gõ thấp hơn thì phần chênh ghi thành giảm giá trên bill.')}</p><label class="f"><span>${L('Đặt cọc trước (đ)')}</span><input name="deposit" ${VND} placeholder="0"></label>${select(L('Cọc bằng'), 'dep_mode', [['cash', L('Tiền mặt')], ['transfer', L('Chuyển khoản')]], 'cash')}<p class="mut">${L('Lúc hoàn tất chỉ thu phần còn lại.')}</p></section>`),
    buttons: [{ label: L('Đặt chỗ'), cls: 'main', act: async () => {
      if (!on.size) throw new Error(L('Chọn ít nhất một phòng hoặc TV'));
      const px = parseMoney(val(m, 'price')); if (px && px < listSum() && !val(m, 'why').trim()) throw new Error(L('Nhập lý do giảm'));
      const dep = parseMoney(val(m, 'deposit')); if (dep > (px || listSum())) throw new Error(L('Tiền cọc không được quá tổng tiền'));
      const r = await api('POST', '/svcorders', { items: [...on], store: at(), day: val(m, 'day'), t: val(m, 't'), hours: Number(val(m, 'hours')), name: val(m, 'name'), phone: val(m, 'phone'), note: val(m, 'note'), price: px || 0, why: val(m, 'why'), deposit: dep, dep_mode: val(m, 'dep_mode') });
      pop.close(); toast(L('Đã đặt chỗ')); if (fix?.done) fix.done(r.id); else vSvc(); } }] });
  const m = pop.main, at = () => ($('[name=store]', m) ? val(m, 'store') : shops[0].id), go = $('.btn.main', pop.el);
  const fill = () => { // quán không có thì ẩn, giờ đó có người đặt rồi thì khoá lại
    const s = at(), h = Number(val(m, 'hours')), t1 = Date.parse(`${val(m, 'day')}T${val(m, 't')}:00+07:00`), t2 = t1 + h * 36e5, hm = (t) => new Date(t + 7 * 36e5).toISOString().slice(11, 16);
    const busy = (i) => rows.find((r) => r.item === i.id && r.store === s && r.st !== 'no' && r.t1 < t2 && r.t2 > t1), show = list.filter((i) => has(i, s));
    for (const x of [...on]) { const i = show.find((y) => y.id === x); if (!i || busy(i)) on.delete(x); }
    // Ô chọn gọn như chips: tên · giá, cái nào trùng giờ thì mờ và không bấm được
    $('#spk', m).innerHTML = sc.map((c) => [c, show.filter((i) => i.cat === c.id)]).filter(([, l]) => l.length).map(([c, l]) => `<p class="lab">${esc(c.name)}</p><div class="opts">${l.map((i) => { const b = busy(i); return `<button type="button" data-v="${esc(i.id)}" aria-pressed="${on.has(i.id)}" ${b ? 'disabled' : ''} title="${b ? esc(L('Đã đặt {0}', `${hm(b.t1)}–${hm(b.t2)}`)) : ''}">${esc(i.name)} <small>${b ? L('Đã đặt {0}', `${hm(b.t1)}–${hm(b.t2)}`) : `${money(i.price)}${i.unit === 'hour' ? `/${L('giờ')}` : ''}`}</small></button>`; }).join('')}</div>`).join('');
    m.querySelectorAll('#spk [data-v]').forEach((x) => (x.onclick = () => { const v = x.dataset.v, now = x.getAttribute('aria-pressed') !== 'true'; x.setAttribute('aria-pressed', String(now)); now ? on.add(v) : on.delete(v); sum(); })); sum();
  };
  const listSum = () => [...on].reduce((t, x) => { const i = byId(list, x); return t + i.price * (i.unit === 'hour' ? Number(val(m, 'hours')) : 1); }, 0);
  const sum = () => { const n = listSum(), px = parseMoney(val(m, 'price')); $('[name=price]', m).placeholder = on.size ? vnd(n) : L('Theo niêm yết'); go.textContent = on.size ? `${L('Đặt chỗ')} · ${money(px || n)}${px && px < n ? ` <small>(${L('giảm {0}', money(n - px))})</small>` : ''}` : L('Đặt chỗ'); };
  $('[name=price]', m).addEventListener('input', sum);
  for (const k of ['store', 'day', 't', 'hours']) if ($(`[name=${k}]`, m)) $(`[name=${k}]`, m).addEventListener('change', fill);
  fill();
}
// Nhận hay sửa tiền cọc của một đặt phòng chưa thu tiền (Admin và Cashier). r: { oid hoặc id, total, deposit, dep_mode }
function depositPop(r, done) {
  const oid = r.oid || r.id, pop = popup({ title: L('Đặt cọc'), body: fg(`<p><b>${money(r.total)}</b>${r.deposit ? ` · ${L('đang cọc {0}', money(r.deposit))}` : ''}</p><label class="f"><span>${L('Tiền cọc (đ)')}</span><input name="deposit" ${VND} placeholder="0" value="${r.deposit ? vnd(r.deposit) : ''}"></label>${select(L('Cọc bằng'), 'dep_mode', [['cash', L('Tiền mặt')], ['transfer', L('Chuyển khoản')]], r.dep_mode || 'cash')}<p class="mut">${L('Lúc hoàn tất chỉ thu phần còn lại. Gõ 0 để bỏ cọc.')}</p>`), buttons: [{ label: L('Lưu'), cls: 'main', act: async () => {
    const dep = parseMoney(val(pop.main, 'deposit')); if (dep > r.total) throw new Error(L('Tiền cọc không được quá tổng tiền'));
    await api('POST', '/svcdeposit', { id: oid, deposit: dep, dep_mode: val(pop.main, 'dep_mode') }); pop.close(); toast(dep ? L('Đã ghi cọc {0}', money(dep)) : L('Đã bỏ cọc')); done?.();
  } }] });
}

// ---- Kho ở quán, dùng chung Cashier, điện thoại và Admin: nhận hàng kho giao tới, đếm kho, ghi hủy. Không hiện giá ----
const qn = (n, d = 4) => (+n || 0).toLocaleString(LANG === 'en' ? 'en-US' : 'vi-VN', { maximumFractionDigits: d }), qv = (v) => { const t = String(v ?? '').trim().replace(/\s/g, '').replace(',', '.'); return t === '' ? null : Number(t); };
const dmS = (d) => `${d.slice(8)}/${d.slice(5, 7)}`;
const DIFF_WHY = () => [['', L('Lý do')], ['Thiếu', L('Thiếu')], ['Thừa', L('Thừa')], ['Sai hàng', L('Sai hàng')]];
// Phiếu đang giao: số nhận điền sẵn bằng số gửi. Đủ thì bấm một nút; dòng nào sửa khác số gửi thì phải chọn lý do
function recvPop(x, after) {
  const P = x.lines.map((l) => ({ ...l, f: l.pack > 1 && Math.abs(l.qty / l.pack - Math.round((l.qty / l.pack) * 100) / 100) < 1e-9 ? l.pack : 1 })), un = (l) => (l.f > 1 ? l.pack_name : l.unit);
  const pop = popup({ big: true, title: `${L('Nhận hàng')} · ${x.src_name} → ${x.dst_name}`, body: `<p class="mut">${dmS(x.day)} ${timeOf(x.at)} · ${L('Người gửi')}: ${esc(x.by)}${x.note ? ' · ' + esc(x.note) : ''}</p><div class="rcv">${P.map((l, i) => `<div class="rv1" data-i="${i}"><span><b>${esc(l.name)}</b><small class="mut">${L('Gửi {0}', `${qn(l.qty / l.f)} ${esc(un(l))}`)}</small></span><label><input data-q inputmode="decimal" maxlength="9" aria-label="${L('Số thực nhận')}: ${esc(l.name)}" value="${qn(l.qty / l.f)}"><em>${esc(un(l))}</em></label><select data-w aria-label="${L('Lý do')}" hidden>${DIFF_WHY().map(([k, t]) => `<option value="${k}">${t}</option>`).join('')}</select></div>`).join('')}</div><p class="mut">${L('Vỡ, hỏng khi giao: vẫn nhận đủ, rồi ghi Hủy với lý do "vỡ khi giao".')}</p>`,
    buttons: [{ label: L('Nhận đủ'), cls: 'main', act: async () => { const lines = read(); if (lines.some((l) => !(l.got >= 0))) throw new Error(L('Số nhận không đúng')); if (lines.some((l) => l.off && !l.why)) throw new Error(L('Dòng nào nhận khác số gửi thì chọn lý do')); const r = await api('POST', '/kho/xget/' + x.id, { lines: lines.map(({ ing, got, why }) => ({ ing, got, why })) }); pop.close(); toast(r.diff ? L('Đã nhận, báo kho {0} dòng lệch', r.diff) : L('Đã nhận đủ hàng')); after?.(); } }] });
  const rows = [...pop.main.querySelectorAll('.rv1')], read = () => rows.map((d) => { const l = P[+d.dataset.i], n = qv($('[data-q]', d).value), got = n == null ? NaN : Math.abs(n - Math.round((l.qty / l.f) * 1e4) / 1e4) < 1e-9 ? l.qty : n * l.f; return { ing: l.ing, got, off: Math.abs(got - l.qty) > 1e-9, why: $('[data-w]', d).value }; });
  const sync = () => { const l = read(); rows.forEach((d, i) => { const s = $('[data-w]', d); if (l[i].off && !s.value && l[i].got >= 0) s.value = l[i].got < P[i].qty ? 'Thiếu' : 'Thừa'; if (!l[i].off) s.value = ''; s.hidden = !l[i].off; d.classList.toggle('off', l[i].off); }); $('footer .main', pop.main.closest('dialog')).textContent = l.some((y) => y.off) ? L('Nhận theo số này') : L('Nhận đủ'); };
  rows.forEach((d) => { $('[data-q]', d).oninput = sync; });
}
const recvList = async (after) => { const { rows } = await api('GET', '/kho/incoming'); return rows; };
// Đếm kho ở quán: mỗi mã một dòng, ô đơn vị mua (hộp, kg) + ô lẻ. Ô trống là chưa đếm, khác số 0. Lưu lúc nào cũng được, đếm tiếp sau; Quản lý duyệt trong Admin
async function cntPop(store, scope = 'daily') {
  const d = await api('GET', `/kho/tocount?store=${store}&scope=${scope}`), id = d.id || uid(); let made = !!d.id;
  const g = (l) => d.groups.find((x) => x.id === l.grp)?.name || '', part = (l) => { if (l.qty == null) return ['', '']; const w = l.u2 ? Math.floor(l.qty / l.f2 + 1e-9) : 0; return [l.u2 ? qn(w) : '', l.u2 ? (l.qty - w * l.f2 > 1e-6 ? qn(l.qty - w * l.f2) : '') : qn(l.qty)]; };
  let cur;
  const pop = popup({ big: true, title: scope === 'full' ? L('Kiểm kê cuối tháng') : L('Kiểm kê hằng ngày'), body: `<nav class="seg" style="margin-bottom:12px"><button type="button" data-sc="daily" class="${scope === 'daily' ? 'on' : ''}">${L('Hằng ngày')}</button><button type="button" data-sc="full" class="${scope === 'full' ? 'on' : ''}">${L('Cuối tháng')}</button></nav>${findBox('cntq', L('Tìm mã'), L('Tên hoặc mã'))}<p class="mut" id="cntn"></p><div class="rcv">${d.lines.map((l) => { const [w, r] = part(l), h = g(l) !== cur ? `<p class="lab">${esc(g(l) || L('Khác'))}</p>` : ''; cur = g(l); return `${h}<div class="rv1" data-i="${esc(l.ing)}" data-n="${esc(plain(l.code + ' ' + l.name))}"><span><b>${esc(l.name)}</b><small class="mut">${esc(l.code)}${l.ok ? ' · ' + L('Đã duyệt') : ''}</small></span>${l.u2 ? `<label><input data-w inputmode="decimal" maxlength="9" aria-label="${esc(l.name)}, ${esc(l.u2)}" value="${w}" ${l.ok ? 'disabled' : ''}><em>${esc(l.u2)}</em></label>` : ''}<label><input data-l inputmode="decimal" maxlength="9" aria-label="${esc(l.name)}, ${esc(l.unit)}" value="${r}" ${l.ok ? 'disabled' : ''}><em>${esc(l.unit)}</em></label></div>`; }).join('')}</div>`,
    buttons: [{ label: L('Lưu số đếm'), cls: 'main', act: async () => { const lines = read(); if (lines.some((l) => l.qty != null && !(l.qty >= 0))) throw new Error(L('Có số đếm không đúng')); const l = made ? lines.filter((x) => x.touch) : lines; if (l.length || !made) await api('PUT', '/kho/count/' + id, { store, scope, lines: l.map(({ ing, qty, raw }) => ({ ing, qty, raw })) }); made = true; pop.close(); toast(L('Đã lưu, chờ duyệt')); } }] });
  const m = pop.main, by = new Map(d.lines.map((l) => [l.ing, l])), rows = [...m.querySelectorAll('.rv1')];
  const read = () => rows.map((e) => { const l = by.get(e.dataset.i), w = qv($('[data-w]', e)?.value), r = qv($('[data-l]', e).value), none = w == null && r == null; return { ing: l.ing, qty: none ? null : (w || 0) * l.f2 + (r || 0), raw: [w != null && `${w} ${l.u2}`, r != null && `${r} ${l.unit}`].filter(Boolean).join(' + '), touch: e.dataset.t === '1', ok: l.ok }; }).filter((x) => !x.ok);
  const count = () => { const l = read(), n = l.filter((x) => x.qty != null).length; $('#cntn', m).textContent = L('Đã đếm {0}/{1} mã, còn {2}', n, l.length, l.length - n); };
  rows.forEach((e) => e.querySelectorAll('input').forEach((i) => (i.oninput = () => { e.dataset.t = '1'; count(); }))); count();
  $('#cntq', m).oninput = (e) => { rows.forEach((x) => (x.hidden = !hit(x.dataset.n, e.target.value))); m.querySelectorAll('.rcv .lab').forEach((x) => (x.hidden = !!e.target.value)); };
  m.querySelectorAll('[data-sc]').forEach((b) => (b.onclick = () => { if (b.dataset.sc !== scope) { pop.close(); cntPop(store, b.dataset.sc); } }));
}
// Ghi hủy / test / nội bộ ở quán: theo món (máy tự bung công thức) hoặc theo nguyên liệu
async function wastePop(store, items) {
  const d = await api('GET', `/kho/tocount?store=${store}&all=1`), its = items.flatMap((p) => (p.sizes?.length ? p.sizes.map((s) => [`${p.id}|${s.id}`, `${p.name} (${s.name})`]) : [[p.id + '|', p.name]]));
  const pop = popup({ big: true, title: L('Ghi hủy / test / nội bộ'), body: fg(`${select(L('Loại'), 'kind', [['waste', L('Hủy')], ['test', L('Test')], ['internal', L('Nội bộ')]])}${field(L('Lý do'), 'note', '', 'maxlength="200"')}${select(L('Món'), 'item', [['', L('Không chọn món')], ...its])}${field(L('Số lượng'), 'n', '1', 'inputmode="numeric" maxlength="3"')}${check(L('Có dùng ly, bao bì mang đi'), 'pack', false)}<p class="lab">${L('Hoặc theo nguyên liệu')}</p>${select(L('Nguyên liệu'), 'ing', [['', L('Không chọn')], ...d.lines.map((l) => [l.ing, l.name])])}<div class="fc rv2">${field(L('Số lượng'), 'q', '', 'inputmode="decimal" maxlength="9"')}${select(L('Đơn vị'), 'u', [['', '–']])}</div>`),
    buttons: [{ label: L('Ghi'), cls: 'main', act: async () => { const v = (k) => val(pop.main, k), b = { kind: v('kind'), store, note: v('note').trim(), rows: [], items: [] }; if (v('item')) { const [i, s] = v('item').split('|'); b.items.push({ item: i, size: s, qty: qv(v('n')), pack: !!v('pack') }); } if (v('ing')) b.rows.push({ ing: v('ing'), qty: qv(v('q')), unit: v('u') }); if (!b.items.length && !b.rows.length) throw new Error(L('Chọn món hoặc nguyên liệu')); if (b.note.length < 2) throw new Error(L('Ghi lý do')); await api('POST', '/kho/move', b); pop.close(); toast(L('Đã ghi')); } }] });
  $('[name=ing]', pop.main).onchange = (e) => { const l = d.lines.find((x) => x.ing === e.target.value), s = $('[name=u]', pop.main); s.innerHTML = !l ? '<option value="">–</option>' : [[l.unit, l.unit], ...(l.u2 ? [[l.u2, l.u2]] : [])].map(([k, t]) => `<option value="${esc(k)}">${esc(t)}</option>`).join(''); if (l?.u2) s.value = l.u2; s.dispatchEvent(new Event('change')); };
}
// In một trang giấy A4 (biên bản giao nhận…): dùng chung cơ chế in của webPrint
function paperPrint(html) {
  $('#bill-print')?.remove(); const e = document.createElement('div'); e.id = 'bill-print'; e.className = 'a4'; e.innerHTML = html;
  document.body.append(e); document.body.classList.add('prb'); addEventListener('afterprint', () => setTimeout(() => { e.remove(); document.body.classList.remove('prb'); }, 500), { once: true }); setTimeout(() => print(), 250);
}

// ---- Đọc món bằng giọng nói: dùng chung cho Cashier (thu ngân đọc hộ khách) và User App (khách tự đọc) ----
// Máy nghe bằng bộ nghe có sẵn của trình duyệt (Google, Apple), GAMPOS chỉ nhận chữ rồi so với menu, không giữ tiếng.
// Hình sóng cùng nét với nút giọng nói của PlatformS, tách từng vạch để nhấp nhô khi đang nghe
const WAVE = '<svg class="wv" viewBox="0 0 24 24" aria-hidden="true"><path d="M4 10v4"/><path d="M8 7v10"/><path d="M12 4v16"/><path d="M16 7v10"/><path d="M20 10v4"/></svg>';
/* voice-parse */
const V_NUM = { 'một': 1, mot: 1, hai: 2, ba: 3, 'bốn': 4, bon: 4, 'năm': 5, 'sáu': 6, 'bảy': 7, 'bẩy': 7, 'tám': 8, 'chín': 9, chin: 9, 'mười': 10, 'chục': 10, one: 1, two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, eight: 8, nine: 9, ten: 10 };
const V_SKIP = new Set('hả nhỉ vậy hen nghen nghe trong cô chú bác cháu coi xem menu chút dạ ạ à ừ ờ ơi nha nhé nhe nhá cho anh chị em mình tôi tao mày bạn với và rồi thêm lấy gọi đặt muốn ly cốc cái phần tách món nữa giúp dùm giùm uống ăn order đơn khách là thì mang đi về tại quán please and of cups cup the i want get me with'.split(' '));
// Cách đọc khác nhau của cùng một chữ trên menu (đã bỏ dấu). Chữ trong tên món cũng đổi theo bảng này nên hai bên luôn khớp
const V_SAME = [['kap', 'cappuccino'], ['capp', 'cappuccino'], ['cap nong', 'cappuccino nong'], ['cap da', 'cappuccino da'], ['cap sua hat', 'cappuccino sua hat'], ['cap oat', 'cappuccino oat'], ['ca phe den da', 'caphe da'], ['ca phe den', 'caphe da'], ['cafe den da', 'caphe da'], ['cafe den', 'caphe da'], ['den da', 'caphe da'], ['black coffee', 'caphe da'], ['milk coffee', 'caphe sua'], ['salted coffee', 'caphe muoi'], ['salt coffee', 'caphe muoi'], ['coconut coffee', 'caphe sua dua'], ['ca phe', 'caphe'], ['ca fe', 'caphe'], ['cafe', 'caphe'], ['coffee', 'caphe'], ['cold brew', 'coldbrew'], ['con bru', 'coldbrew'], ['o long', 'oolong'], ['olong', 'oolong'], ['la te', 'latte'], ['lat te', 'latte'], ['late', 'latte'], ['ca pu chi no', 'cappuccino'], ['capuchino', 'cappuccino'], ['capuccino', 'cappuccino'], ['cappuchino', 'cappuccino'], ['mat cha', 'matcha'], ['bac siu', 'bac xiu'], ['so co la', 'choco'], ['socola', 'choco'], ['chocolate', 'choco'], ['dua thom', 'thom'], ['trai thom', 'thom'], ['sua yen mach', 'oat milk'], ['yen mach', 'oat milk'], ['sua oat milk', 'oat milk'], ['sua oat', 'oat milk'], ['nau da', 'caphe sua'], ['caphe nau', 'caphe sua'], ['ame', 'americano'], ['a me', 'americano'], ['es', 'espresso'], ['robusta', 'ro'], ['a me ri ca no', 'americano'], ['ep xo', 'espresso'], ['et pret so', 'espresso'], ['al mon', 'almond'], ['phomai', 'cheese'], ['pho mai', 'cheese']].map(([a, b]) => [a.split(' '), b.split(' ')]);
const V_WEAK = new Set('caphe tra banh sua da hong vang hat kem chai gao mat ong mo cay den tieu nuoc milk thit xanh rang lac ro com ga sot cam nong gam tui premium coffee'.split(' '));
// Lựa chọn của món: mỗi dòng là [tên ghi trên bill, các cách nói]. Món có lựa chọn đó trong menu thì chọn đúng ô đó, không có thì ghi chú; dòng có dấu + là thứ tính tiền, món không bán thì báo chứ không ghi chú
const V_OPTS = [
  ['Nóng', 'nong|hot|uong nong|lam nong'], ['Ít đá', 'it da|da it|less ice'], ['Không đá', 'khong da|ko da|bo da|khoi da|dung bo da|no ice'], ['Nhiều đá', 'nhieu da|them da|da nhieu'], ['Đá riêng', 'da rieng|da de rieng|de da rieng|de rieng da|rieng da'],
  ['Không đường', 'khong duong|ko duong|bo duong|khoi duong|khong bo duong|dung bo duong|khong ngot|no sugar'], ['Ít ngọt', 'it ngot|it duong|ngot it|giam ngot|giam duong|bot ngot|bot duong|less sugar|less sweet|ngot vua|ngot nhe'], ['Ngọt nhiều', 'ngot nhieu|nhieu ngot|nhieu duong|them duong|them ngot|ngot hon|ngot xiu|more sugar'],
  ['Ít cà phê', 'it caphe|bot caphe|giam caphe|caphe it'], ['Nhiều sữa', 'nhieu sua|them sua|sua nhieu|more milk'], ['Ít sữa', 'it sua|sua it|bot sua|less milk'], ['Không kem', 'khong kem|ko kem|bo kem|khoi kem|no cream'], ['Đậm', 'dam|dam hon|dam xiu|pha dam|strong'], ['Nhạt', 'nhat|nhat xiu|pha nhat|loang'],
  ['+Hạt đác', 'hat dac|hat dat|topping dac|them dac'], ['+Trân châu trắng', 'tran chau trang|tran chau|chan chau|chan chau trang|tran trau'], ['+Extra cafe', 'extra caphe|extra shot|them shot|them mot shot|double shot|them caphe|nhieu caphe|gap doi caphe|ec tra caphe|ech tra caphe'], ['+Extra matcha', 'extra matcha|extra matcha latte|them matcha|nhieu matcha|ec tra matcha|ech tra matcha'],
].map(([name, l]) => ({ name: name.replace('+', ''), paid: name[0] === '+', say: l.split('|').map((x) => x.split(' ')) }));
// Ô lựa chọn trong menu ứng với dòng nào ở trên (tên trong menu có thể viết khác: "Extra Matcha (TS)", "Ít Cà Phê")
const vOptOf = (name) => { const t = vWords(name.replace(/\(.*?\)/g, ''), true).map((w) => w.p).filter(Boolean).join(' '); return V_OPTS.find((o) => vPlain(o.name.toLowerCase()) === t || o.say.some((x) => x.join(' ') === t)) || null; };
const vAddTop = (list, t) => [...list.filter((x) => x.id !== t.id && !(t.g && x.g === t.g)), t]; // nhóm chỉ chọn một (Nóng/Đá, Độ ngọt): nói sau thay cái nói trước
// "capu sữa hạt", "bạc xỉu robusta": bản khác của cùng món, trong menu là một món riêng
const V_KIND = [[['oat', 'milk'], ['oat'], ['sua', 'hat']], [['ro']], [['premium']]];
// "đổi sữa hạt", "đổi lại sữa thường": lệnh đổi bản của ly đã gọi. Mỗi cách nói quy về một cụm chuẩn (to). Đây là bộ có sẵn cho mọi quán, dạy thêm ở Admin thì V_TRAIN thay vào
const V_SWAPS = [
  { id: 'oat', to: 'oat milk', kind: 0, say: 'sữa hạt|oat milk|sữa oat milk|sữa oat|oat|oatmeal|sữa yến mạch|yến mạch|sữa milo|milo|ốt miu|sữa ốt miu|ót miu|ốt min|ốt meo|ốt mịt|ốt mai|ốt milk|ót milk|ô miu|ao miu|âu miu|út miu|sữa ốt|sữa ót|sữa út|out milk|old milk|ounce milk|sữa ounce|đốt mail|đốt mai|ốt mail|ốt may|sữa thực vật|sữa không lactose|plant milk|plant based milk|nut milk|non dairy milk' },
  { id: 'ro', to: 'robusta', kind: 1, say: 'robusta|hạt robusta|cà phê robusta|rô bu sta|rô bút ta|rô bớt ta|hạt rô|hạt ro|loại robusta|bản robusta|rồ bu ta' },
  { id: 'milk', to: 'sữa thường', kind: 0, back: true, say: 'sữa thường|sữa bình thường|sữa thông thường|sữa tươi|sữa bò|sữa tươi thường|sữa nguyên kem|sữa như cũ|sữa cũ|regular milk|normal milk|whole milk|fresh milk|cow milk|dairy milk' },
  { id: 'ara', to: 'hạt thường', kind: 1, back: true, say: 'hạt thường|hạt bình thường|hạt cũ|arabica|hạt arabica|a ra bi ca|a ra bi ga|a rà bi ca|cà phê arabica|loại thường|bản thường|không robusta' },
].map((x) => ({ ...x, say: x.say.split('|') }));
let V_TRAIN = null; const voiceSwapSay = (id) => V_TRAIN?.[id] || V_SWAPS.find((x) => x.id === id).say;
const V_RM = new Set(['bỏ', 'khỏi', 'hủy', 'huỷ', 'xóa', 'xoá']), V_SWAP = new Set(['đổi', 'thay']), V_MONEY = new Set(['nghin', 'ngan', 'k', 'dong', 'tram', 'trieu', 'phan']);
const V_SIZE = { lon: 'L', to: 'L', l: 'L', large: 'L', big: 'L', nho: 'M', vua: 'M', m: 'M', em: 'M', small: 'M', medium: 'M', lo: 'L', s: 'S', xl: 'XL' };
// Tên món tiếng Anh: bộ nghe tiếng Việt viết ra đủ kiểu ("cáp pu chi nô", "an mần lát tê"). Ghép các chữ lại, so theo âm với các cách đọc dưới đây, lệch một hai âm vẫn nhận
const V_FOREIGN = {
  'almondica latte': 'almondicalatte anmondicalatte amondicalate aomondicalate',
  almondica: 'almondica amondica anmondica aomondica ormondica anmandica amandica olmondica',
  romandica: 'romandica romang roman romantica lomandica romondica dromandica',
  'almond latte': 'almondlatte omunglate omunlate omailate ongmunglate ormondlatte amonlatte anmonlate anmanlate amanlate ormonlate omonlate aomonlate anhmonlate anmonlatde almonladi amonlacte haimonlatte anmuonlate amunlate armandlatte allmonlatte anmonletter elmonlatte onmonlate ngomonlate emmonlate',
  'matcha macchiato': 'matchamacchiato matchamakiato matchamachiato matramakiato machamakiato',
  'coco matcha': 'cocomatcha cocomatra cocomacha cocomatxa kokomatcha',
  'choco bac ha': 'chocobacha socobacha trocobacha xocobacha docobacha chococolabacha socolabacha chocolatebacha',
  choco: 'socola chocola chocolate xocola',
  'oat milk': 'oatmeal otmeal outmeal otmeo otmieu oatmin oatmel otmel utmiu oatmilk otmilk otmiu oatmiu outmilk ocmilk ocmiu otmin otminh ormilk otmeo olmilk ottmilk utmilk otmui',
  coldbrew: 'coldbrew conbru conbrew conboru colbru colburu coldblue conblue conbiu conburu combru comboru combrew cobru cobrew coolbrew coolblue golfbrew conviu cobiu cuoibru colbui conbu conbo',
  cappuccino: 'capu cappu cappuc capuc cappucci capuch capbu cabu capbu capphu catbu caphu cappuccino capuchino caphuchino caphechino capachino capochino cafuchino cabuchino capuchinu kabuchino cappuchin capuxino capusino cachino capbuchino catbuchino cabbuchino campuchino tapochino pochino apochino kapochino kaputino caputino cappotino',
  americano: 'americano americano ameliricano mericano americalo amelicano amricano amerikano emericano',
  espresso: 'espresso expresso etpretso etxpretso eppretso epretso expresssho itpretso ichpretso echpheso etphoretso esspresso eppheso expo etpheso etpetso',
  macchiato: 'macchiato machiato makiato mackiato matkiato matchiato',
  matcha: 'matcha matra macha mattra matchat machcha matxa',
  latte: 'latte late lacte latde latti lathe lade natte nate letter latter lattee latty',
  cheese: 'cheese chiz chis chit chise',
  wasan: 'wasan oasan hoasan quasan goasan oaxan waxan hoaxan oasang wassan vuasan',
};
// Rút về âm gần đúng theo tai người Việt
const vSound = (w) => w.replace(/ph/g, 'f').replace(/gh?|qu|ck|[cqk](?!h)/g, 'k').replace(/ch|tr/g, 'c').replace(/[sx]h?/g, 's').replace(/d|gi|z/g, 'd').replace(/w|oa|ua/g, 'o').replace(/y/g, 'i').replace(/h/g, '').replace(/(.)\1+/g, '$1');
function vLev(a, b, max) { if (Math.abs(a.length - b.length) > max) return 99; let row = [...Array(b.length + 1).keys()]; for (let i = 1; i <= a.length; i++) { let prev = row[0]; row[0] = i; for (let j = 1; j <= b.length; j++) { const t = row[j]; row[j] = Math.min(row[j] + 1, row[j - 1] + 1, prev + (a[i - 1] === b[j - 1] ? 0 : 1)); prev = t; } } return row[b.length]; }
const V_KEYS = Object.entries(V_FOREIGN).flatMap(([to, l]) => [...new Set(l.split(' ').map(vSound))].map((k) => [to, k]));
// "Almond Latte (Ro)": chữ Ro bị nghe thành roll, row, rose...
const vRo = (t) => t.replace(/(^|[\s,.])(?:r[ôồổỗộố]\s*(?:bu|bút|búp|bớt|bus|bư)\s*(?:x|s)?(?:ta|tà|tá|xa|sa|a)|ro\s?busta|robustar?|r[oôồổỗộố]|rolls?|rols?|row|rows|rose|rode|role|roe|raw|rod|rob|rau|rốp)(?=$|[\s,.])(?!\s+m[aaăâàảãáạầẩẫấậeê]n)/giu, '$1robusta');
function vForeign(text) {
  const ws = vRo(String(text || '').normalize('NFC').replace(/(^|\s)(đổi|thay|trả|quay|lấy|làm)\s+lại(?=\s|$)/gi, '$1$2')).split(/\s+/).filter(Boolean), pl = ws.map((w) => vPlain(w.toLowerCase()).replace(/[^a-z]/g, '')), out = [];
  const at = (i) => { // cách ghép khớp nhất bắt đầu từ chữ thứ i; khớp như nhau thì lấy cụm dài hơn
    let hit = null;
    for (let n = Math.min(7, ws.length - i); n > 0; n--) {
      const part = pl.slice(i, i + n); if (part.some((x) => !x) || ws.slice(i, i + n - 1).some((w) => /[,.;]$/.test(w)) || ws.slice(i, i + n - 1).some((w, j) => V_NUM[w.toLowerCase()] != null && /^(ly|cốc|cái|phần|chai|tách)$/i.test(ws[i + j + 1]))) continue; if (ws.slice(i, i + n).some((w) => w.toLowerCase() === 'một') && !(i && (V_NUM[ws[i - 1].toLowerCase()] != null || /^ly$/i.test(ws[i - 1])))) continue; /* "anh một ly cà" không phải Almondica, "anh một latte" là một Latte; "một ly anh một latte" mới là Almond */ const key = vSound(part.join('')); if (key.length < 3) continue;
      for (const [to, k] of V_KEYS) { const max = k.length >= 9 ? 2 : k.length >= 6 ? 1 : 0, d = vLev(key, k, max); if (d <= max && (!hit || d < hit.d) && !(n > 1 && d && V_NUM[ws[i].toLowerCase()] != null)) hit = { to, d, n }; }
    }
    return hit;
  };
  for (let i = 0; i < ws.length; i++) {
    const hit = at(i), own = V_WEAK.has(pl[i]) || V_SKIP.has(ws[i].toLowerCase()) || ['ca', 'phe'].includes(pl[i]), next = hit?.d && own && i + 1 < ws.length ? at(i + 1) : null; // chữ đầu vốn là chữ thường gặp thì thử bỏ nó ra xem có khớp hơn không
    if (hit && !(next && next.d < hit.d)) { const end = ws[i + hit.n - 1].match(/[,.;]$/); out.push(hit.to + (end ? end[0] : '')); i += hit.n - 1; } else out.push(ws[i]);
  }
  return out.join(' ');
}
const vPlain = (s) => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/đ/g, 'd');
function vWords(text, menu) {
  if (!menu) text = String(text).normalize('NFC').replace(/(^|\s)(?:sai|sài|xai|xài|sao) (mở|mờ|em mờ|lờ|lớn|nhỏ|vừa|m|l)(?=\s|$)/giu, (_, a, b) => a + 'size ' + (/^(lờ|lớn|l)$/i.test(b) ? 'l' : 'm')); // máy nghe "size M" thành "sai mở"
  const out = [];
  for (let r of (menu ? String(text || '') : vForeign(text)).toLowerCase().normalize('NFC').replace(/\([^)]*\d[^)]*\)/g, menu ? ' ' : '$&').replace(/(?<!ꓫ\d*)(\d)(?=\p{L})/gu, '$1 ').split(/[^\p{L}\d]+/u)) {
    if (!r) continue; if (!menu && r.startsWith(V_MARK)) { out.push({ r, p: r, mark: +r.slice(1) }); continue; } if (!menu) r = { 'nắm': 'nóng', 'ngọc': 'ngọt', 'ngột': 'ngọt' }[r] || r; const n = menu ? null : /^\d+$/.test(r) ? +r : V_NUM[r] ?? null, last = out.at(-1);
    if (!menu && r === 'mươi' && last?.n) { last.n *= 10; continue; }
    if (n != null) { if (last?.n && last.n % 10 === 0 && n < 10 && !/\d/.test(r + last.r)) last.n += n; else out.push({ r, n }); continue; }
    if (!menu && V_SKIP.has(r)) { out.push({ r, skip: true }); continue; }
    out.push({ r, p: vPlain(r) });
  }
  for (let i = 0; i < out.length; i++) for (const [a, b] of V_SAME) if (a.every((w, k) => out[i + k]?.p === w)) { const r = out.slice(i, i + a.length).map((x) => x.r).join(' '); out.splice(i, a.length, ...b.map((p, k) => ({ p, r: k ? '' : r }))); i += b.length - 1; break; }
  return out;
}
// Chữ dài nghe lệch một ký tự vẫn tính là đúng (machiato, macchiato)
function vEq(a, b) {
  if (a === b) return true; if (!a || !b || a[0] !== b[0] || Math.min(a.length, b.length) < 6 || Math.abs(a.length - b.length) > 1) return false;
  let i = 0; while (i < a.length && a[i] === b[i]) i++; let j = 0; while (j < Math.min(a.length, b.length) - i && a.at(-1 - j) === b.at(-1 - j)) j++;
  return Math.max(a.length, b.length) - i - j <= 1;
}
// items: [{id, name, price, sizes, tops, rank}]; last: món vừa đọc ở câu trước, để "size lớn nha" nói sau vẫn hiểu là của món đó.
// Trả về { rows: [{item, size, sized, qty, num, tops, note, alts, sure, rm, swap, more}], miss, odd (món lạ thật sự), ctx (thêm cho món trước), carry (số đọc dở) }
// Cách gọi đã dạy trong Admin: thấy đúng cụm chữ đó thì là món đó, xét trước mọi cách so khác. Cụm từ hai chữ trở lên thì không cần đúng dấu. Trả về câu đã thay cụm đó bằng ký hiệu riêng
const V_MARK = 'ꓫ', vTopsOf = (items) => [...new Map(items.flatMap((i) => i.tops || []).filter((t) => t.says?.length).map((t) => [t.id, t])).values()]; // topping, lựa chọn cũng dạy được như món
const V_LIB = new WeakMap();
function vTaught(text, items) {
  let lib = V_LIB.get(items); if (!lib) { const own = [...items, ...vTopsOf(items)]; lib = { all: [...own.flatMap((it, i) => [...(it.says || []), i < items.length ? { name: it.name } : null].filter(Boolean).map((s) => ({ i, it, top: i >= items.length, s, name: !!s.name, w: (s.name || s).toLowerCase().normalize('NFC').split(/[^\p{L}\d]+/u).filter(Boolean) }))), ...V_SWAPS.filter((k) => items.some((i) => { const t = vWords(i.name, true).map((w) => w.p); return V_KIND[k.kind].some((p) => p.every((w) => t.includes(w))); })).flatMap((k) => voiceSwapSay(k.id).map((s) => ({ sub: k.to, w: s.toLowerCase().normalize('NFC').split(/\s+/).filter(Boolean) })))].map((x) => ({ ...x, p: x.w.map(vPlain) })).filter((x) => x.w.length).sort((a, b) => b.w.length - a.w.length) }; V_LIB.set(items, lib); }
  if (lib.all.every((x) => x.name)) return text;
  // Cách gọi mà máy vốn đã hiểu đúng thì để phần so tên lo, vì nó còn xét cả chữ đứng sau ("cà phê sữa" rồi "dừa"). Chỉ cách gọi máy hiểu sai hoặc không hiểu mới thay thẳng
  const need = (x) => x.need ??= x.top ? vOptOf(x.s) !== (vOptOf(x.it.name) || 0) && vPlain(x.s) !== vPlain(x.it.name.toLowerCase()) : !((r) => r.rows.length === 1 && r.rows[0].item === x.it && r.rows[0].sure && !r.miss.length && !r.rows[0].note && !r.rows[0].tops.length)(vParse0(x.s, items, null, true));
  const ws = String(text || '').normalize('NFC').split(/\s+/).filter(Boolean), cl = ws.map((w) => w.toLowerCase().replace(/[^\p{L}\d]/gu, '')), pl = cl.map(vPlain), out = [];
  // Ở mỗi vị trí lấy cụm dài nhất (kể cả tên món), nên "trà sữa" không cắt ngang "trà sữa sen"; dài bằng nhau thì cụm đúng dấu thắng. Cụm máy vốn hiểu thì để nguyên chữ
  for (let i = 0; i < ws.length; i++) {
    let h = null, ex = false; for (const x of lib.all) { if (h && x.w.length < h.w.length) break; const e = x.w.every((w, k) => cl[i + k] === w); if (e ? !ex : !h && x.w.length > 1 && x.p.every((w, k) => pl[i + k] === w)) { h = x; ex = e; } }
    if (!h) out.push(ws[i]); else { if (h.sub) out.push(h.sub + (/[,.;]$/.test(ws[i + h.w.length - 1]) ? ',' : '')); else if (!h.name && need(h)) out.push(V_MARK + h.i + (/[,.;]$/.test(ws[i + h.w.length - 1]) ? ',' : '')); else out.push(...ws.slice(i, i + h.w.length)); i += h.w.length - 1; }
  }
  return out.join(' ');
}
// Rút cách gọi từ câu vừa đọc: bỏ số lượng, size, chữ đệm và lựa chọn ở hai đầu ("một ly ô môn lát tê ít đá nha" còn "ô môn lát tê")
function voiceAlias(text) {
  let w = String(text || '').toLowerCase().normalize('NFC').replace(/[^\p{L}\d\s]/gu, ' ').split(/\s+/).filter(Boolean); const soft = (x) => V_SKIP.has(x) || V_NUM[x] != null || /^\d+$/.test(x) || x === 'size';
  for (let go = true; go && w.length > 1; ) { go = false; if (soft(w[0])) { w.shift(); go = true; } else if (soft(w.at(-1)) || (w.at(-2) === 'size')) { w.pop(); go = true; } else for (const o of V_OPTS) for (const t of o.say) if (!go && t.length > 1 && w.length > t.length && t.every((y, k) => vPlain(w[w.length - t.length + k]) === y)) { w = w.slice(0, -t.length); go = true; } if (!go && w.length > 2 && ['nóng', 'nắm'].includes(w.at(-1))) { w.pop(); go = true; } }
  return w.join(' ').slice(0, 60);
}
const voiceParse = (text, items, last = null) => vParse0(vTaught(text, items), items, last);
// Chữ lạ không khớp món nào: tìm món có âm gần nhất ("pu tino" → Cappuccino) để hỏi lại "Có phải ...?", thay vì báo không có món
const V_SND = new WeakMap();
function vNear(ws, items) {
  const sd = vSound(ws.map((w) => vPlain(w.r || w.p || '').replace(/[^a-z]/g, '')).join('')); if (sd.length < 5) return [];
  let l = V_SND.get(items); if (!l) V_SND.set(items, (l = items.flatMap((it) => [...new Set([it.name.replace(/\([^)]*\)/g, ' '), ...(it.says || [])].map((x) => vSound(vPlain(x.normalize('NFC').toLowerCase()).replace(/[^a-z]/g, ''))))].filter((x) => x.length > 4).map((k) => ({ it, k })))));
  const best = new Map(); for (const { it, k } of l) { const m = Math.max(sd.length, k.length), lim = Math.floor(m * 0.3), d = vLev(sd, k, lim) / m; if (d <= 0.3 && d < (best.get(it) ?? 1)) best.set(it, d); }
  return [...best].sort((a, b) => a[1] - b[1] || (a[0].rank ?? 999) - (b[0].rank ?? 999)).filter((x, _, a) => x[1] <= a[0][1] + 0.06).slice(0, 2).map(([it]) => it);
}
function vParse0(text, items, last = null, plainOnly = false) {
  const ws = vWords(text), list = items.map((it) => ({ it, t: vWords(it.name, true).map((w) => w.p).filter(Boolean) })), ev = [], miss = [], odd = [], ctx = last ? { it: last, ctx: true, tops: [], note: [] } : null; let bad = [], i = 0, rm = '', more = false; if (ctx) ev.push(ctx);
  const q = (k) => ws[k]?.p ?? (ws[k]?.n == null && ws[k] ? vPlain(ws[k].r) : ws[k]?.r === 'một' ? 'mot' : undefined), runAt = (k) => Math.max(0, ...list.map((x) => { let b = 0; for (let s = 0; s < x.t.length; s++) { let c = 0; while (ws[k + c]?.p && vEq(ws[k + c].p, x.t[s + c])) c++; b = Math.max(b, c); } return b; }));
  let pend = [], pkind = null; // lựa chọn nói trước tên món
  const giveOpt = (h, o) => { if (o.neg) return void (h.neg ||= []).push(o); const t = (h.it.tops || []).find((a) => (o.tid ? a.id === o.tid : vOptOf(a.name) === o)); if (t) h.tops = vAddTop(h.tops, t); else if (!o.paid) { if (!h.note.includes(o.name)) h.note.push(o.name); } else { const m = `${h.it.name} ${o.name.toLowerCase()}`; miss.push(m); odd.push(m); } };
  const kindOf = (h, kind) => { const own = new Set(kind.flat()), base = vWords(h.it.name, true).map((w) => w.p).filter((w) => w && !own.has(w) && w !== 'hat'), ok = list.filter((x) => x.it !== h.it && kind.some((k) => k.every((w) => x.t.includes(w))) && base.every((w) => x.t.includes(w))).sort((a, b) => a.t.length - b.t.length)[0]; return ok?.it || null; };
  const has = (it, kind) => { const t = vWords(it.name, true).map((w) => w.p); return kind.some((k) => k.every((w) => t.includes(w))); };
  // Bản khác của cùng món. back: quay về bản thường (sữa thường, hạt thường). Trả về chính nó khi vốn đã đúng bản, null khi quán không bán bản đó
  const turnOf = (it, kind, back) => { if (has(it, kind) !== !!back) return it; if (!back) return kindOf({ it }, kind); const t = new Set(vWords(it.name, true).map((w) => w.p)); return list.filter((x) => x.it !== it && !has(x.it, kind) && kindOf({ it: x.it }, kind) === it).sort((a, b) => b.t.filter((w) => t.has(w)).length - a.t.filter((w) => t.has(w)).length || a.t.length - b.t.length)[0]?.it || null; };
  const noKind = (it, kind, back) => { const m = it.name + (back ? '' : kind === V_KIND[0] ? ' sữa hạt' : kind === V_KIND[1] ? ' robusta' : ' premium'); miss.push(m); odd.push(m); };
  const giveKind = (h, kind, back, late) => { const to = turnOf(h.it, kind, back); if (to === h.it) return; if (!to) return back ? undefined : noKind(h.it, kind, back); if (!late) h.from ||= h.it; h.it = to; h.to = to; h.sure = true; h.peers = []; h.alts = []; h.tops = h.tops.filter((t) => (to.tops || []).some((x) => x.id === t.id)); };
  const askKind = (kind, back, n) => { // lệnh đổi bản đứng trước tên món, hoặc đi với số lượng ("một ly đổi sữa hạt")
    pkind = { kind, back, late: rm !== 'swap' }; if (n) { (n.free ||= []).push({ turn: (it) => turnOf(it, kind, back) }); if (last && !back && !turnOf(last, kind, back)) noKind(last, kind, back); } };
  const flush = () => { if (bad.length && bad.length < 5 && !plainOnly && !rm && (ev.at(-1)?.n != null || /(^|\s)(ly|cốc|gọi|order|lấy|thêm|uống|cho (anh|chị|em|tôi|mình|bạn))\s/i.test(String(text).normalize('NFC')))) { // chỉ đoán khi câu có vẻ đang gọi món
      const g = vNear(bad, items); if (g.length) { bad = []; ev.push({ it: g[0], tops: [], note: [], alts: g.slice(1), sure: false, peers: g.slice(1), rm: '', more }); more = false; const me = ev.at(-1); if (pkind) giveKind(me, pkind.kind, pkind.back, pkind.late); pend.forEach((o) => giveOpt(me, o)); pend = []; ev.forEach((e) => delete e.free); pkind = null; return; } }
    if (bad.some((w) => !V_WEAK.has(w.p)) || bad.some((w) => ['caphe', 'tra', 'banh'].includes(w.p))) { const t = bad.map((w) => w.r).filter(Boolean).join(' '), named = bad.some((w) => ['caphe', 'tra', 'banh'].includes(w.p)) && bad.length > 1; miss.push(t); if (named || (ev.at(-1)?.n && bad.length > 1)) { odd.push(t); if (ev.at(-1)?.n) ev.pop(); } } bad = []; };
  const lastItem = () => ev.findLast((e) => e.it), full = (t, at) => t.length > 0 && t.every((w, k) => vEq(ws[at + k]?.p, w));
  while (i < ws.length) {
    const w = ws[i];
    if (w.mark >= items.length) { flush(); const t = vTopsOf(items)[w.mark - items.length], o = { tid: t.id, name: t.name, paid: t.price > 0, neg: rm === 'rm' }, h = ev.at(-1)?.it ? ev.at(-1) : null; rm = ''; more = false; if (h) giveOpt(h, o); else { pend.push(o); if (ev.at(-1)?.n != null) (ev.at(-1).free ||= []).push(o); } i++; continue; }
    if (w.mark != null) { flush(); ev.push({ it: items[w.mark], tops: [], note: [], alts: [], sure: true, peers: [], rm, more }); rm = ''; more = false; i++; const me = ev.at(-1); if (pkind) giveKind(me, pkind.kind, pkind.back, pkind.late); pend.forEach((o) => giveOpt(me, o)); pend = []; ev.forEach((e) => delete e.free); pkind = null; continue; }
    { // lựa chọn: lấy cách nói dài nhất khớp từ chữ này. "thêm cà phê sữa" là gọi món chứ không phải thêm cà phê, nên nhường cho tên món
      let o = null, len = 0; if (w.n == null) for (const x of V_OPTS) for (const t of x.say) if (t.length > len && t.every((y, k) => q(i + k) === y) && !(t.at(-1) === 'it' && ['ngot', 'duong', 'da', 'caphe', 'sua'].includes(q(i + t.length)))) { o = x; len = t.length; }
      const h0 = ev.at(-1)?.it ? ev.at(-1) : null;
      if (o && runAt(i + (w.r === 'thêm' || w.p === 'extra' ? 1 : 0)) < (len === 1 || w.r === 'thêm' ? 2 : len + 1)) { flush(); if (rm === 'rm') o = { ...o, base: o, neg: true }; rm = ''; const h = ev.at(-1)?.it ? ev.at(-1) : h0; if (h) giveOpt(h, o); else { pend.push(o); if (ev.at(-1)?.n != null) (ev.at(-1).free ||= []).push(o); } i += len; continue; }
      const bk = q(i + 1) === 'thuong' && (w.p === 'sua' ? V_KIND[0] : w.p === 'hat' ? V_KIND[1] : null), kd = bk ? [bk, 2] : w.p ? V_KIND.map((k) => [k, k.find((t) => t.every((y, j) => ws[i + j]?.p === y))?.length]).find(([, n]) => n) : null;
      if (kd && (bk || runAt(i) <= kd[1])) { flush(); const back = !!bk !== (rm === 'rm'); if (h0) giveKind(h0, kd[0], back); else askKind(kd[0], back, ev.at(-1)?.n != null ? ev.at(-1) : null); rm = ''; i += kd[1]; continue; }
    }
    if (w.skip) { flush(); if (w.r === 'thêm') more = true; if (w.r === 'nữa' && ev.at(-1)?.it && !ev.at(-1).ctx) ev.at(-1).more = true; i++; continue; }
    if (w.n != null) { flush(); if (w.n <= 50 && !V_MONEY.has(ws[i + 1]?.p)) ev.push({ n: w.n }); i++; continue; }
    if (w.r === 'không' && ws[i + 1]?.r === 'lấy') { flush(); rm = 'rm'; i += 2; continue; }
    const host = ev.at(-1)?.it ? ev.at(-1) : null;
    // size: "size L", "ly lớn". Đứng sau món thì của món đó, đứng giữa số lượng và món thì của món sắp đọc
    const sz = w.p === 'size' ? V_SIZE[ws[i + 1]?.p] : V_SIZE[w.p]; if (sz && !list.some((x) => vEq(x.t[0], w.p))) { flush(); const hz = ev.at(-1)?.it ? ev.at(-1) : host; if (hz) hz.size = sz; else ev.push({ size: sz }); i += w.p === 'size' ? 2 : 1; continue; }
    const top = lastItem() && ev.at(-1).it && (host.it.tops || []).map((a) => [a, vWords(a.name, true).map((x) => x.p).filter(Boolean)]).filter(([, t]) => full(t, i)).sort((a, b) => b[1].length - a[1].length)[0];
    if (top) { flush(); if (rm === 'rm') (host.neg ||= []).push({ tid: top[0].id, name: top[0].name, neg: true }); else host.tops = vAddTop(host.tops, top[0]); rm = ''; i += top[1].length; continue; }
    if (V_RM.has(w.r) || V_SWAP.has(w.r)) { flush(); rm = V_RM.has(w.r) ? 'rm' : 'swap'; i++; continue; }
    if (['thành', 'sang', 'qua'].includes(w.r)) { flush(); i++; continue; }
    if (w.r === 'không' && host && !host.ctx && (!ws[i + 1] || ws[i + 1].skip)) { flush(); ev.pop(); i++; continue; } // "có lấy latte không ạ": thu ngân đang hỏi, không phải khách gọi
    const hits = [];
    for (const x of list) { let best = null; for (let s = 0; s < x.t.length; s++) { let k = 0, j = s, gap = 0; while (ws[i + k]?.p && !ws[i + k].skip) { let q = j; while (q < x.t.length && !vEq(ws[i + k].p, x.t[q])) q++; if (q === x.t.length || (k === 0 && q !== s)) break; gap += q - j; j = q + 1; k++; } if (k && (!best || k > best.k)) best = { k, s, gap }; }
      if (best && x.t[0] === 'banh' && best.s > 0 && w.p === 'tra') best = null; // "trà xanh latte" là nước, không phải bánh trà xanh
      if (best && (best.k > 1 || x.t.length === 1 || !V_WEAK.has(w.p))) hits.push({ it: x.it, k: best.k, gap: best.gap, t: x.t, miss: x.t.length - best.k, sc: best.k * 10 - (x.t.length - best.k) - best.s / 2 - best.gap * 0.8 }); }
    hits.sort((a, b) => b.sc - a.sc || (a.it.rank ?? 999) - (b.it.rank ?? 999));
    if (hits[0]) {
      // Chữ lạ đứng ngay trước "latte": chắc là bản có tên riêng (Almond, Almondica, Romandica...) bị nghe sai. Chọn bản có âm gần nhất rồi hỏi lại, thay vì lẳng lặng ghi Latte thường
      const h0 = hits[0], odd0 = bad.filter((x) => x.p && !V_WEAK.has(x.p)); const gs = [];
      if (odd0.length && !h0.miss && h0.k === 1 && !rm) { const sd = vSound(bad.map((x) => vPlain(x.r || x.p)).join('')); for (const x of list) { const at = x.t.length - h0.t.length; if (x.it === h0.it || at < 1 || !h0.t.every((y, k) => y === x.t[at + k]) || x.t.includes('ro')) continue; const pre = vSound(x.t.slice(0, at).join('')), d = vLev(sd, pre, 99); if (d <= Math.ceil(Math.max(sd.length, pre.length) * 0.7)) gs.push({ x, d }); } gs.sort((a, b) => a.d - b.d); }
      const guess = gs[0];
      if (guess) { bad = []; ev.push({ it: guess.x.it, tops: [], note: [], alts: [h0.it, ...gs.slice(1).map((g) => g.x.it)], sure: false, peers: [...gs.slice(1, 2).map((g) => g.x.it), h0.it], rm: '', more }); more = false; i += h0.k; const me = ev.at(-1); if (pkind) giveKind(me, pkind.kind, pkind.back, pkind.late); pend.forEach((o) => giveOpt(me, o)); pend = []; ev.forEach((e) => delete e.free); pkind = null; continue; }
      flush(); const h = h0, near = hits.filter((x) => x !== h && x.k >= h.k - 1), peers = near.filter((x) => x.k === h.k && x.gap <= h.gap && !h.t.every((w) => x.t.includes(w))); ev.push({ it: h.it, tops: [], note: [], alts: near.slice(0, 6).map((x) => x.it), sure: !h.miss || !peers.length, peers: peers.slice(0, 2).map((x) => x.it), rm, more }); rm = ''; more = false; i += h.k; const me = ev.at(-1); if (pkind) giveKind(me, pkind.kind, pkind.back, pkind.late); pend.forEach((o) => giveOpt(me, o)); pend = []; ev.forEach((e) => delete e.free); pkind = null; continue; }
    bad.push(w); rm = ''; i++;
  }
  flush();
  // Số đọc trước món ("hai bạc xỉu") hay sau món ("bạc xỉu hai ly"): nhìn đầu và cuối câu để biết
  if (ctx) ev.shift(); const core = ev.filter((e) => e.it || e.n != null), after = core[0]?.it && core.at(-1)?.n != null; let n = null, size = null, prev = null; const rows = [];
  for (const e of ev) {
    if (e.free) continue;
    if (e.size && !e.it) size = e.size;
    else if (e.n != null) { if (after || (e === core.at(-1) && prev && !prev.num)) { if (prev) { prev.qty = e.n; prev.num = true; } } else n = e.n; }
    else { const want = e.size || size, zs = e.it.sizes || [], z = zs.find((x) => x.name.trim().toUpperCase() === want) || (want === 'L' ? zs.at(-1) : zs[0]); rows.push((prev = { item: e.it, size: z || null, sized: !!want, qty: n ?? 1, num: n != null, tops: e.tops, neg: e.neg || [], from: e.from || null, note: e.note.join(', '), alts: e.alts, sure: e.sure, peers: e.peers, rm: !!e.rm, swap: e.rm === 'swap', more: !!e.more })); n = size = null; }
  }
  // "anh muốn latte" nghe giống hệt "almond latte": hỏi lại cho chắc
  if (/(^|\s)(anh|em|chị|con|cháu|mình|tôi)\s+(muốn|mượn)\s+(latte|late|la |lát|lat)/i.test(String(text).normalize('NFC'))) for (const x of rows) if (vWords(x.item.name, true).map((w) => w.p).join(' ') === 'almond latte') { const b = list.find((y) => y.t.join(' ') === 'latte'); if (b) { x.sure = false; x.peers = [b.it]; x.alts = [b.it, ...x.alts.filter((y) => y !== b.it)]; } }
  return { rows: rows.map((r) => ({ ...r, qty: Math.max(1, Math.min(30, r.qty)) })), miss, odd, ctx: ctx && (ctx.size || ctx.note.length || ctx.tops.length || ctx.to || ctx.neg) ? ctx : null, carry: n, loose: size, free: ev.filter((e) => e.free).map((e) => ({ n: e.n, opts: e.free })) };
}
// Gộp câu mới vào danh sách đã nghe. Nhắc lại món của câu trước là sửa số lượng, không cộng dồn (thu ngân hay lặp lại lời khách); "thêm", "nữa" mới là gọi thêm.
// Trả về { out: dòng phải rút ra, in: dòng phải đưa vào }
// Khách quay lại sửa món đã gọi: "cả hai ly ít ngọt", "ly đầu tiên thêm hạt đác". Cắt câu tại đó để phần sau áp đúng những ly được nhắc
const V_WHO = /(?:^|\s)((?:tất cả|cả hết|hết thảy)(?:\s+(?:các\s+)?(?:ly|cái|món|phần))?|cả\s+(?:\d+|hai|ba|bốn|năm|sáu|mấy)\s*(?:ly|cái|món|phần)?|(?:\d+|hai|ba|bốn|năm|sáu|mấy)\s+(?:ly|cái|món|phần)\s+(?:này\s+)?đều|(?:mỗi|từng)\s+(?:ly|cái|món|phần)|(?:cái\s+)?(?:ly|món|cái|phần)\s+(?:đầu tiên|đầu|cuối cùng|cuối|thứ\s+(?:nhất|hai|ba|tư|bốn|năm|\d)))(?=\s|$)/i;
function voiceSteps(text) {
  const t = String(text).normalize('NFC'), m = t.match(V_WHO); if (!m) return [{ t }];
  const at = m.index + m[0].length - m[1].length, k = m[1].toLowerCase(), nth = /đầu|nhất/.test(k) ? 0 : /cuối/.test(k) ? -1 : ({ hai: 1, ba: 2, tư: 3, bốn: 3, năm: 4 }[k.match(/thứ\s+(\S+)/)?.[1]] ?? (Number(k.match(/thứ\s+(\d)/)?.[1]) - 1 || null)), head = t.slice(0, at).trim();
  return [...(head ? [{ t: head }] : []), { t: t.slice(at + m[1].length).trim(), who: nth == null || /cả|đều|mỗi|từng|hết/.test(k) ? 'all' : nth }].filter((x) => x.t);
}
// Thêm hoặc bỏ một lựa chọn trên dòng đã có. Trả về false khi món không có thứ tính tiền đó
const vTurn = (g, to) => { const zn = g.size?.name; g.item = to; g.size = (to.sizes || []).find((z) => z.name === zn) || to.sizes?.[0] || null; g.tops = g.tops.filter((t) => (to.tops || []).some((x) => x.id === t.id)); g.sure = true; g.peers = []; g.alts = []; };
function vPutOpt(g, o) {
  if (o.turn) { const to = o.turn(g.item); if (to && to !== g.item) vTurn(g, to); return !!to; }
  const hit = (a) => (o.tid ? a.id === o.tid : vOptOf(a.name) === (o.base || o)); if (o.neg) { g.tops = g.tops.filter((a) => !hit(a)); g.note = g.note.split(', ').filter((x) => x && x !== o.name).join(', '); return true; }
  const t = (g.item.tops || []).find(hit); if (t) g.tops = vAddTop(g.tops, t); else if (!o.paid) g.note = [...new Set([...g.note.split(', '), o.name].filter(Boolean))].join(', '); else return false; return true;
}
function voiceMerge(got, r) {
  const old = [...got], out = new Set(), inn = new Set(), same = (g, x) => g.note === x.note && g.tops.map((t) => t.id).join() === x.tops.map((t) => t.id).join(), plainRow = (x) => !x.note && !x.tops.length && !x.neg?.length; let keep = 0;
  const touch = (g) => { if (!inn.has(g)) out.add({ ...g, src: g }); inn.add(g); };
  if (r.ctx && got.length) { const g = got.at(-1); touch(g); if (r.ctx.to) vTurn(g, r.ctx.to); if (r.ctx.size) { const zs = g.item.sizes; g.size = zs.find((x) => x.name.trim().toUpperCase() === r.ctx.size) || (r.ctx.size === 'L' ? zs.at(-1) : zs[0]) || null; g.sized = true; } for (const t of r.ctx.tops) g.tops = vAddTop(g.tops, t); (r.ctx.neg || []).forEach((o) => vPutOpt(g, o)); g.note = [...new Set([g.note, ...r.ctx.note].filter(Boolean))].join(', '); }
  // "một ly ít đá" nói sau "hai latte": tách một ly ra; nhắc hết cả dòng thì sửa cả dòng
  if (r.free?.length && !r.rows.length && got.length) { const g = got.at(-1); for (const f of r.free) { touch(g); let x = g; if (f.n < g.qty) { g.qty -= f.n; x = { ...g, qty: f.n, num: true, key: null, tops: [...g.tops] }; got.push(x); inn.add(x); } f.opts.forEach((o) => vPutOpt(x, o)); } }
  let prev = null;
  for (const x of r.rows) {
    const p = prev; prev = x; if (p && !x.rm && !p.rm && !x.more && p.item === x.item && p.size === x.size && p.qty === x.qty && same(p, x)) continue; // nói lặp (hay bộ nghe lặp) y hệt trong một câu: chỉ tính một lần
    if (x.from && (x.swap || !x.num) && !x.more) { // "ly cappuccino đổi sữa hạt": sửa ly cappuccino đã gọi, giữ nóng, ngọt, số lượng
      let g = got.findLast((y) => y.item === x.from); if (g) { touch(g); if (x.num && x.qty < g.qty) { g.qty -= x.qty; g = { ...g, qty: x.qty, key: null, tops: [...g.tops] }; got.push(g); inn.add(g); } vTurn(g, x.item); for (const t of x.tops) g.tops = vAddTop(g.tops, t); g.note = [...new Set([...g.note.split(', '), ...x.note.split(', ')].filter(Boolean))].join(', '); continue; }
      x.rm = x.swap = false;
    }
    if (x.rm) { const g = got.findLast((y) => y.item === x.item && (!x.sized || y.size === x.size)); if (g) { if (x.num && x.qty < g.qty) { touch(g); g.qty -= x.qty; if (x.swap) keep = x.qty; continue; } if (!inn.has(g) || old.includes(g)) out.add({ ...g, src: g }); inn.delete(g); got.splice(got.indexOf(g), 1); if (x.swap) keep = g.qty; } continue; }
    if (keep && !x.num) x.qty = keep; keep = 0;
    const g = x.more ? null : old.findLast((y) => got.includes(y) && y.item === x.item && (!y.stale || (!x.num && !plainRow(x))) && (!x.sized || !y.sized || y.size === x.size) && (plainRow(x) || plainRow(y) || !x.num || same(x, y))); // "latte ít ngọt" không kèm số lượng là nói về ly latte đã gọi
    if (g) { touch(g); if (x.num) { g.qty = x.qty; g.num = true; } if (x.sized) { g.size = x.size; g.sized = true; } if (!plainRow(x)) { for (const t of x.tops) g.tops = vAddTop(g.tops, t); g.note = [...new Set([...g.note.split(', '), ...x.note.split(', ')].filter(Boolean))].join(', '); (x.neg || []).forEach((o) => vPutOpt(g, o)); } } else { got.push(x); inn.add(x); }
  }
  let carry = r.carry;
  if (r.loose && !r.rows.length && got.length) { // "một ly size lớn" nói sau "hai cà phê sữa": tách một ly ra size lớn
    const g = got.at(-1), zs = g.item.sizes, z = zs.find((x) => x.name.trim().toUpperCase() === r.loose) || (r.loose === 'L' ? zs.at(-1) : zs[0]) || null; touch(g);
    if (carry && carry < g.qty) { g.qty -= carry; const x = { ...g, qty: carry, num: true, size: z, sized: true, key: null }; got.push(x); inn.add(x); } else { g.size = z; g.sized = true; if (carry) g.qty = carry; } carry = null;
  }
  if (carry != null && !r.rows.length && got.length && !got.at(-1).num) { const g = got.at(-1); touch(g); g.qty = Math.min(30, carry); g.num = true; carry = null; } // "mấy ly ạ?" "hai ly"
  return { out: [...out], in: [...inn], carry };
}
// Nhân viên hỏi, khách trả lời, máy nghe cả hai. Câu hỏi ("anh dùng nóng hay đá ạ?", "có thêm hạt đác không?") chỉ để nhớ là đang hỏi gì, không được chọn gì cả.
// Trả về { t: phần còn lại không phải câu hỏi, q: { a } hỏi chọn một trong hai | { yes } hỏi có lấy thứ đó không | { wh } hỏi mấy ly, size gì }
const V_END = '(?:ạ|á|hả|vậy|nhỉ|ta|nè|anh|chị|em|mình|bạn|cô|chú|dạ|ơi|nha|nhé|thế)', V_YOU = '(?:(?:dạ|vậy|rồi|thế|còn)\\s+)*(?:anh|chị|em|mình|bạn|cô|chú|bác|khách)?(?:\\s+(?:ơi|này))?';
function voiceAsk(text) {
  let t = ' ' + String(text).normalize('NFC').toLowerCase().replace(/[?.!,;]+/g, ' ').replace(/\s+/g, ' ').trim() + ' ', q = null; const rx = (x) => new RegExp(x, 'u');
  const OPT = '(?:nóng|lạnh|(?:ít |không |nhiều )?đá(?: riêng)?|(?:ít |không |nhiều )?(?:ngọt|đường)|size \\S+|(?:ly |cỡ )?(?:lớn|nhỏ|vừa)|sữa (?:hạt|thường|tươi)|oat milk|robusta|arabica|mang (?:đi|về)|(?:uống )?tại (?:quán|chỗ|đây)|\\S+ \\S+|\\S+)';
  let m = t.match(rx(`\\s(?:${V_YOU}\\s+)?(?:(?:muốn|dùng|uống|lấy|thích|chọn|là|cho|làm|có|mình)\\s+)+(?:[^\\s]+\\s+){0,4}?${OPT}\\s+hay\\s+(?:là\\s+)?${OPT}(?:\\s+${V_END})*(?=\\s)`)) || t.match(rx(`\\s${OPT}\\s+hay\\s+(?:là\\s+)?${OPT}(?:\\s+${V_END})*(?=\\s)`));
  if (m) { const a = m[0].match(rx(`(${OPT})\\s+hay\\s`)); q = { a: a?.[1] || '' }; t = t.slice(0, m.index) + ' ' + t.slice(m.index + m[0].length); }
  else if ((m = t.match(rx(`\\s(?:${V_YOU}\\s+)?có\\s+(?:muốn|lấy|dùng|thêm|uống|cần|ăn|bỏ|cho|đổi)\\s+((?:\\S+\\s+){1,6}?)(?:gì\\s+)?(?:không|hông|hong|chưa)(?:\\s+${V_END})*(?=\\s(?:$|có|không|hông|thôi|khỏi|ừ|ờ|ok|được|lấy|dạ))`)))) { q = { yes: m[1].trim() }; t = t.slice(0, m.index) + ' ' + t.slice(m.index + m[0].length); }
  else if ((m = t.match(rx(`\\s(?:${V_YOU}\\s+)?(?:(?:muốn|dùng|uống|lấy|gọi|order|chọn|cần|thêm|là|có)\\s+)*(?:mấy (?:ly|cái|phần|món)|(?:size|ly|loại|món|ngọt|đường|đá|topping|bánh) (?:gì|nào|sao|thế nào|như thế nào|mấy|bao nhiêu)|(?:gì|chi) (?:thêm|nữa|không|hông|khác)|gì)(?:\\s+(?:nữa|thêm|không|hông))?(?:\\s+${V_END})*(?=\\s)`)))) { q = { wh: true, n: /mấy (?:ly|cái|phần|món)|bao nhiêu/.test(m[0]) }; t = t.slice(0, m.index) + ' ' + t.slice(m.index + m[0].length); }
  return { t: q ? t.trim() : String(text), q };
}
// Món này còn thiếu lựa chọn quan trọng nào: s là ly vừa hay ly lớn (món có đúng hai size), h là nóng hay đá, w là độ ngọt. Không hỏi topping. Món vốn lạnh (cold brew, cà phê đá, nước ép) thì không hỏi nóng hay đá
const V_ASK = { h: 'Nóng', w: 'Ít ngọt' };
function voiceNeed(row) {
  const ts = row.item.tops || [], nm = row.item.name.normalize('NFC').toLowerCase(), cold = /cold ?brew|^(ép|nước) |(^|\s)đá(?=\s|$)/u.test(nm); if (/hạt rang|\d ?(gr|g|kg)\b/.test(nm)) return [];
  return ['s', ...Object.keys(V_ASK)].filter((k) => { if (k === 's') return row.item.sizes?.length === 2 && !row.sized; const t = ts.find((x) => vOptOf(x.name)?.name === V_ASK[k]); return t && !(k === 'h' && cold) && !row.tops.some((x) => x.id === t.id || (t.g && ts.find((y) => y.id === x.id)?.g === t.g)); });
}
// Câu vừa nói đã trả lời những gì (nói "đá", "ngọt bình thường" là mức thường, không thêm lựa chọn nào nhưng vẫn là đã trả lời)
const voiceTold = (text) => { const t = ' ' + String(text).normalize('NFC').toLowerCase().replace(/[^\p{L}\d ]/gu, ' ') + ' ', all = /\s(sao cũng|gì cũng|như cũ)\s/.test(t); return ['s', ...Object.keys(V_ASK)].filter((k) => all || (k === 's' ? /\s(size|lớn|nhỏ|vừa|to)\s/ : k === 'h' ? /\s(nóng|đá|lạnh|ấm)\s/ : /\s(ngọt|đường|bình thường)\s/).test(t)); };
// Nghe một câu rồi gộp vào danh sách: cắt câu theo ly được nhắc, làm lần lượt từng phần. Trả về các bước { out, in } để sửa bill theo thứ tự
function voiceTake(got, text, items) {
  text = String(text).normalize('NFC').replace(/(^|\s)(?:đừng|không phải|không|chứ không|đâu phải)\s+(?:là\s+)?(?:không|khỏi)\s+(ngọt|đường)(?=\s|$)/gi, '$1ngọt bình thường'); // "đừng không ngọt", "không không đường": là muốn ngọt như thường
  const re = { steps: [], rows: [], miss: [], odd: [], ctx: false, carry: null, asked: false }, d = voiceAsk(text); text = d.t;
  if (d.q) { got.q = { ...d.q, at: Date.now() }; re.asked = true; } const Q = got.q && Date.now() - got.q.at < 25000 ? got.q : null, g0 = got.at(-1);
  const u = ` ${String(text).normalize('NFC').toLowerCase().replace(/[^\p{L}\d ]/gu, ' ')} `.replace(/\s(?:dạ|ạ|à|ừm|ờm|nha|nhé|nhá|anh|chị|em|mình|tôi|tui|cho|đi|thì|ơi|luôn|giúp|giùm|nè|á|lấy|uống|dùng|làm|ly)(?=\s)/g, ' ').replace(/\s+/g, ' ').trim();
  if (d.q && !u) return re; // câu này chỉ có câu hỏi
  if (got.length && /^(?:(?:ở|thôi|là|vậy|cứ|như|uống|nói|ờ|ừ|hả|được|rồi)\s+)*(?:bình thường|như thường)(?:\s+(?:thôi|vậy|rồi|là|được|á|hết|như|bình|thường))*$/.test(u) && !/ngọt|đường/.test(Q?.a || '') && !/nóng|đá/.test(Q?.a || '')) { re.asked = true; return re; } // "bình thường thôi" khi không hỏi gì cụ thể: giữ nguyên
  if (Q?.yes) { got.q = null; if (/^(?:có|ừ|ờ|vâng|ok|oke|được|rồi|thêm|đúng rồi|có thêm|có chứ|ừ có)$/.test(u) || (!u && /lấy|cho|dạ/i.test(text))) text = 'thêm ' + Q.yes; else if (/^(?:không|hông|hong|thôi|khỏi|không cần|thôi khỏi|không có|không thêm|thôi không)$/.test(u)) { re.asked = true; return re; } }
  if (Q && !Q.yes && /^(?:không|hông|hong|thôi|khỏi|không cần)$/.test(u)) { re.asked = true; return re; }
  if (Q?.n && g0?.item) { const w = vWords(text).filter((x) => !x.skip), n = w[0]?.n; if (n && n <= 30 && w.length === 1) { got.q = null; if (n !== g0.qty) { re.steps.push({ out: [{ ...g0, src: g0 }], in: [g0] }); g0.qty = n; g0.num = true; } re.asked = true; return re; } } // "mấy ly ạ?" "hai ly"
  if (Q?.a && /^(?:ít|nhiều)(?: thôi)?$/.test(u)) text = /đá/.test(Q.a) ? u + ' đá' : /ngọt|đường/.test(Q.a) ? u + ' ngọt' : text; // "ngọt nhiều hay ít ạ?" "ít"
  // "đá", "ngọt bình thường": là mức thường, tức bỏ lựa chọn đang có trong nhóm đó
  if (g0 && g0.item) {
    const ref = /^(?:đá|lạnh|đá bình thường|đá thường|đá vừa|uống đá|có đá)$/.test(u) ? 'Nóng' : /^(?:ngọt|đường|ngọt bình thường|ngọt thường|đường bình thường|ngọt như bình thường)$/.test(u) ? 'Ít ngọt' : /^(?:(?:ở|là|cứ|như|ờ|ừ)\s+)*(?:bình thường|thường|vừa|sao cũng được|gì cũng được)(?:\s+(?:thôi|vậy|rồi|là|được|hết))*$/.test(u) && Q?.a ? vOptOf(Q.a)?.name || (/đá|nóng|lạnh/.test(Q.a) ? 'Nóng' : /ngọt|đường/.test(Q.a) ? 'Ít ngọt' : '') : '';
    if (ref) { re.asked = true; got.q = null; const grp = (g0.item.tops || []).find((t) => vOptOf(t.name)?.name === ref)?.g, cut = g0.tops.filter((t) => grp ? t.g === grp || (g0.item.tops || []).find((x) => x.id === t.id)?.g === grp : vOptOf(t.name)?.name === ref); if (cut.length) { re.steps.push({ out: [{ ...g0, src: g0 }], in: [g0] }); g0.tops = g0.tops.filter((t) => !cut.includes(t)); } return re; }
  }
  if (d.q && got.length && !/\d|(^|\s)(một|hai|ba|bốn|năm|sáu|bảy|tám|chín|mười|thêm)(\s|$)/i.test(text)) { const r = voiceParse(text, items, g0?.item); if (r.rows.length && r.rows.every((x) => !x.tops.length && !x.note && got.some((y) => y.item === x.item))) return re; } // nhân viên nhắc lại tên món rồi hỏi
  const run = (list, t, last) => { const r = voiceParse(t, items, last), m = voiceMerge(list, r); re.steps.push(m); re.rows.push(...r.rows); re.miss.push(...r.miss); re.odd.push(...r.odd); re.ctx ||= !!r.ctx || !!r.free?.length; re.carry = m.carry; };
  for (const s of voiceSteps(text)) {
    if (s.who == null || !got.length || voiceParse(s.t, items, got.at(-1).item).rows.length) { run(got, s.t, got.at(-1)?.item); continue; }
    if (s.who === 'all') { for (const g of [...got]) run([g], s.t, g.item); continue; }
    let k = s.who < 0 ? got.reduce((n, g) => n + g.qty, 0) - 1 : s.who, g = null; for (const x of got) { if (k < x.qty) { g = x; break; } k -= x.qty; } if (!g) continue; // đếm theo ly, không theo dòng
    if (g.qty > 1) { const was = { ...g, src: g }, one = { ...g, qty: 1, num: true, key: null, tops: [...g.tops] }; g.qty--; got.splice(got.indexOf(g) + 1, 0, one); re.steps.push({ out: [was], in: [g, one] }); g = one; } run([g], s.t, g.item);
  }
  return re;
}
// Khách trả lời câu hỏi lại "Trà Sen Nhãn hay Trà Sen Vàng ạ?": nói chữ riêng của món nào thì là món đó, "đúng rồi" là món đầu. Trả về { item, rest } hoặc null
function voiceAnswer(text, opts) {
  const toks = opts.map((o) => vWords(o.name, true).map((w) => w.p).filter(Boolean)), ws = vWords(text), all = (w) => toks.every((t) => t.some((x) => vEq(x, w)));
  if (opts.length > 1) { const t = vPlain(String(text).toLowerCase()), nth = /(thu hai|cai sau|mon sau)/.test(t) ? 1 : /(thu ba|cai cuoi)/.test(t) ? 2 : /(dau tien|thu nhat|cai dau|mon dau)/.test(t) ? 0 : -1; if (opts[nth]) return { item: opts[nth], rest: '' }; }
  const sc = toks.map((t) => ws.filter((w) => w.p && !all(w.p) && t.some((x) => vEq(x, w.p))).length), top = Math.max(...sc);
  let k = top > 0 && sc.filter((x) => x === top).length === 1 ? sc.indexOf(top) : -1;
  if (k < 0 && /^(dạ |vâng |ừ )*(đúng|phải|ừ|ờ|uh|vâng|ok|oke|okay|chính xác|chuẩn|yes|yeah|yep|rồi|được|có|dạ$|right|correct)(?=\s|$|[,.!])(?! không)/i.test(String(text).trim().normalize('NFC'))) k = 0;
  if (k < 0) return null; const more = String(text).normalize('NFC').match(/(?:^|\s)(thêm|với|và)\s.+$/i); return { item: opts[k], rest: more ? more[0].trim() : '' };
}
/* voice-end */
// Bộ nghe riêng: thu từng câu trong máy rồi gửi lên máy chủ nghe, máy chủ được đưa sẵn tên món trong menu nên trúng tên tiếng Anh hơn hẳn bộ nghe của điện thoại.
// Cùng cách dùng với SpeechRecognition (start, stop, abort, onresult, onend) nên hai bộ nghe thay nhau được; máy chủ lỗi thì tự về bộ nghe của trình duyệt. Tiếng nói không lưu lại
// Chỉ iPhone, iPad mới cần: bộ nghe của Apple nghe sai tên món tiếng Anh. Android và máy tính dùng bộ nghe của Google, vừa nhanh vừa đúng
let HEAR = false; const AC = window.AudioContext || window.webkitAudioContext;
const voiceReady = () => fetch('/api/shop/hear').then((r) => r.json()).then((r) => { HEAR = !!r.on && !!AC && !!navigator.mediaDevices?.getUserMedia && (/iP(hone|ad|od)/.test(navigator.userAgent) || (/Mac/.test(navigator.userAgent) && navigator.maxTouchPoints > 1) || !(window.SpeechRecognition || window.webkitSpeechRecognition)); }).catch(() => {});
const earOf = () => (HEAR ? CloudEar : window.SpeechRecognition || window.webkitSpeechRecognition);
class CloudEar {
  start() {
    this.hold = false; this.res = []; this.chain = Promise.resolve(); this.jobs = 0; this.on = true; this.pre = []; this.cur = null; this.floor = 0.006; this.ctx = new AC(); this.ctx.resume?.();
    navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true } }).then((st) => {
      if (!this.on) return st.getTracks().forEach((t) => t.stop()); this.st = st; const src = this.ctx.createMediaStreamSource(st); this.node = this.ctx.createScriptProcessor(4096, 1, 1); this.node.onaudioprocess = (e) => this.feed(e.inputBuffer.getChannelData(0)); src.connect(this.node); this.node.connect(this.ctx.destination); this.ctx.resume?.();
    }).catch((e) => { const denied = /NotAllowed|Security/.test(e?.name); if (!denied) HEAR = false; if (denied) this.onerror?.({ error: 'not-allowed' }); this.end(); });
  }
  feed(f) {
    if (!this.on) return; if (this.hold) { this.cur = null; this.pre = []; return; } const k = this.ctx.sampleRate / 16000, n = Math.floor(f.length / k), a = new Int16Array(n); let sum = 0;
    for (let i = 0; i < n; i++) { let v = 0, c = 0; for (let j = Math.floor(i * k); j < Math.floor((i + 1) * k); j++) { v += f[j]; c++; } v /= c || 1; sum += v * v; a[i] = Math.max(-1, Math.min(1, v)) * 32767; }
    const rms = Math.sqrt(sum / n), dur = n / 16000, gate = Math.max(0.01, this.floor * 2.6), loud = rms > (this.cur ? Math.max(gate * 0.8, this.cur.peak * 0.16) : gate); if (!this.cur || !loud) this.floor = Math.min(0.05, rms < this.floor ? rms * 0.5 + this.floor * 0.5 : this.floor * 1.02 + 0.00002);
    if (!this.cur) { this.pre.push(a); if (this.pre.length > Math.ceil(0.3 / dur)) this.pre.shift(); if (!loud) return; this.cur = { parts: this.pre, voiced: 0, hush: 0, len: 0, peak: rms }; this.pre = []; } else this.cur.parts.push(a);
    const c = this.cur; c.len += dur; c.peak = Math.max(c.peak, rms); if (loud) { c.voiced += dur; c.hush = 0; this.onlevel?.(rms); } else c.hush += dur; if (c.hush > 0.5 || c.len > 11) this.cut();
  }
  cut() {
    const c = this.cur; this.cur = null; if (!c || c.voiced < 0.25) return; const n = c.parts.reduce((t, p) => t + p.length, 0), b = new ArrayBuffer(44 + n * 2), v = new DataView(b), w = (o, t) => [...t].forEach((x, i) => v.setUint8(o + i, x.charCodeAt(0)));
    w(0, 'RIFF'); v.setUint32(4, 36 + n * 2, true); w(8, 'WAVEfmt '); v.setUint32(16, 16, true); v.setUint16(20, 1, true); v.setUint16(22, 1, true); v.setUint32(24, 16000, true); v.setUint32(28, 32000, true); v.setUint16(32, 2, true); v.setUint16(34, 16, true); w(36, 'data'); v.setUint32(40, n * 2, true);
    let o = 44; for (const p of c.parts) for (const x of p) { v.setInt16(o, x, true); o += 2; }
    this.jobs++; this.onbusy?.(true); const ask = CloudEar.send(b, this.lang); ask.catch(() => {}); // gửi liền, không chờ câu trước; chữ vẫn hiện đúng thứ tự
    this.chain = this.chain.then(async () => {
      try { const t = await ask; if (t && !this.dead) { const e = [{ transcript: t }]; e.isFinal = e.now = true; this.res.push(e); this.onresult?.({ results: this.res }); } } catch { HEAR = false; if (!this.dead) this.end(); }
      if (!--this.jobs) this.onbusy?.(false);
    });
  }
  static async send(body, lang) { const r = await fetch(`/api/shop/hear?lang=${/^en/.test(lang || '') ? 'en' : 'vi'}&store=${encodeURIComponent(CloudEar.store?.() || '')}`, { method: 'POST', headers: { 'Content-Type': 'audio/wav' }, body, signal: AbortSignal.timeout(12000) }); if (r.status === 429) return ''; if (!r.ok) throw new Error('hear'); return (await r.json()).text || ''; }
  pending() { return this.jobs > 0 || (this.cur?.voiced || 0) >= 0.25; }
  free() { this.on = false; this.st?.getTracks().forEach((t) => t.stop()); this.node?.disconnect(); this.ctx?.close?.().catch(() => {}); this.ctx = { close: async () => {} }; }
  end() { if (this.over) return; this.over = true; this.free(); this.onend?.(); }
  stop() { if (this.over) return; this.cut(); this.free(); this.chain.then(() => this.end()); } // câu đang nói dở vẫn gửi đi rồi mới nghỉ
  abort() { this.dead = true; this.end(); }
}
// Tiếng báo voice: mở thì hai tiếng tít đi lên, tắt thì hai tiếng đi xuống, nghe là biết không cần nhìn máy
const voiceTone = (on) => { try { snd ||= new AC(); snd.resume?.(); (on ? [[740, 0], [1110, 0.11]] : [[1110, 0], [740, 0.11]]).forEach(([f, t]) => { const o = snd.createOscillator(), g = snd.createGain(), at = snd.currentTime + 0.02 + t; o.frequency.value = f; g.gain.setValueAtTime(0.0001, at); g.gain.exponentialRampToValueAtTime(0.25, at + 0.015); g.gain.exponentialRampToValueAtTime(0.0001, at + 0.1); o.connect(g).connect(snd.destination); o.start(at); o.stop(at + 0.12); }); } catch {} };
const V_IDLE = 2500; // im lặng chừng này thì coi như đọc xong
// items như trên; put(row) đưa từng dòng vào bill hay giỏ; done() chạy sau khi đưa hết
function voicePop({ items, put, done, label, qcls = 'qty', lang = 'vi-VN', note = '' }) {
  const SR = earOf(); let got = [], miss = [], heard = '', on = false, typed = !SR || !!note, why = '', rec = null, idle, base = '';
  const pop = popup({ title: L('Đọc món'), cls: 'vo', onClose: () => { clearTimeout(idle); on = false; rec?.abort(); } });
  const price = (r) => (r.size ? r.size.price : r.item.price) + r.tops.reduce((s, t) => s + t.price, 0), nameOfRow = (it, z) => it.name + (z && it.sizes.length > 1 ? ` (${z.name})` : '');
  const take = (t) => { miss = voiceTake(got, t, items).miss; };
  const draw = () => {
    if (!pop.el.isConnected) return; const sum = got.reduce((s, r) => s + price(r) * r.qty, 0);
    pop.set(`${typed ? `<label class="f"><span>${L('Gõ tên món và số lượng, hoặc bấm mic trên bàn phím để đọc')}</span><textarea name="vt" rows="2" placeholder="${L('Ví dụ: 2 cà phê sữa, 1 bạc xỉu ít đá')}">${esc(heard)}</textarea></label>` : `<div class="vmic"><button type="button" class="vbtn ${on ? 'on' : ''}" data-mic aria-label="${on ? L('Dừng') : L('Đọc món')}">${WAVE}</button><p aria-live="polite">${heard ? esc(heard) : on ? L('Đang nghe. Đọc tên món và số lượng…') : L('Bấm nút rồi đọc, ví dụ: 2 cà phê sữa, 1 bạc xỉu ít đá')}</p></div>`}${
      why ? `<p class="mut">${why}</p>` : ''}${got.length ? `<div class="list">${got.map((r, k) => `<div class="row"><span class="g"><button type="button" class="vn" data-alt="${k}"><b>${esc(nameOfRow(r.item, r.size))}</b>${r.alts.length || r.item.sizes.length > 1 ? ARROW : ''}</button>${r.tops.length || r.note ? `<span class="mut">${esc([...r.tops.map((t) => '+ ' + t.name), r.note].filter(Boolean).join(', '))}</span>` : ''}${r.sure ? '' : `<span class="vq">${L('Món gần giống nhất, bấm tên món để đổi')}</span>`}<span class="num">${money(price(r) * r.qty)}</span></span><span class="${qcls}"><button type="button" data-vd="${k}" aria-label="${L('Bớt')}">−</button><b class="num">${r.qty}</b><button type="button" data-vu="${k}" aria-label="${L('Thêm')}">+</button></span></div>`).join('')}</div>` : ''}${
      miss.length ? `<p class="vq">${L('Chưa tìm ra trên menu: {0}', esc(miss.join(', ')))}</p>` : ''}`);
    pop.main.querySelectorAll('[data-vd]').forEach((b) => (b.onclick = () => { const r = got[b.dataset.vd]; --r.qty || got.splice(b.dataset.vd, 1); draw(); }));
    pop.main.querySelectorAll('[data-vu]').forEach((b) => (b.onclick = () => { const r = got[b.dataset.vu]; r.qty = Math.min(30, r.qty + 1); draw(); }));
    pop.main.querySelectorAll('[data-alt]').forEach((b) => (b.onclick = async () => {
      const r = got[b.dataset.alt], opts = [r.item, ...r.alts].flatMap((it, a) => (it.sizes.length ? it.sizes : [null]).map((z) => ({ v: a + '|' + (z?.id || ''), it, z, label: nameOfRow(it, z), sub: money(z ? z.price : it.price) }))); if (opts.length < 2) return;
      const v = await pickAt(b, opts, '0|' + (r.size?.id || '')); const o = opts.find((x) => x.v === v); if (!o) return;
      if (o.it !== r.item) { r.alts = [r.item, ...r.alts.filter((x) => x !== o.it)]; r.item = o.it; r.tops = r.tops.filter((t) => (o.it.tops || []).some((x) => x.id === t.id)); } r.size = o.z; r.sure = true; draw();
    }));
    const m = $('[data-mic]', pop.main); if (m) m.onclick = () => (on ? rec?.stop() : listen());
    const ta = $('[name=vt]', pop.main); if (ta) ta.onchange = ta.oninput = () => { heard = ta.value; };
    pop.buttons([...(typed ? [{ label: L('Tìm món'), cls: got.length ? '' : 'main', act: () => { const t = heard.trim(); if (!t) throw new Error(L('Chưa có chữ nào')); take(t); if (got.length) heard = ''; draw(); } }] : on ? [{ label: L('Đọc xong'), cls: 'main', act: () => rec?.stop() }] : got.length ? [{ label: L('Đọc thêm'), act: () => listen() }] : []),
      ...(got.length && !on ? [{ label: `${label} · ${money(sum)}`, cls: 'main', act: () => { const l = got; pop.close(); l.forEach(put); done?.(l); } }] : [])]);
  };
  function listen() {
    why = ''; miss = []; heard = base = ''; on = true; rec = new (earOf() || SR)(); const me = rec; rec.lang = lang; rec.onlevel = () => { vHot($('.vbtn', pop.main)); wait(V_IDLE); }; rec.onbusy = (b) => { if (b) wait(9000); }; rec.interimResults = true; rec.maxAlternatives = 5; rec.continuous = !/Android/i.test(navigator.userAgent); // Android nghe liền mạch bị lặp chữ
    const wait = (ms) => { clearTimeout(idle); idle = setTimeout(() => me.stop(), ms); };
    rec.onresult = (e) => { heard = [...e.results].map((r) => vBest(r, items)).join(' '); const p = $('.vmic p', pop.main); if (p) p.textContent = heard; vHot($('.vbtn', pop.main)); wait(V_IDLE); };
    rec.onerror = (e) => { if (e.error === 'aborted') return; if (e.error === 'no-speech') why = L('Chưa nghe thấy gì, bấm nút đọc lại'); else { typed = true; why = e.error === 'not-allowed' ? L('Máy chưa cho dùng mic. Mở quyền mic cho trang này, hoặc gõ món ở trên') : L('Máy này chưa nghe được giọng nói, gõ món ở trên'); } };
    rec.onend = () => { clearTimeout(idle); if (!pop.el.isConnected || me !== rec) return; on = false; if (heard) { take(heard); if (!got.length && !miss.length) why = L('Chưa nghe ra món nào, bấm nút đọc lại'); } else if (!why) why = L('Chưa nghe thấy gì, bấm nút đọc lại'); draw(); };
    draw(); wait(12000); try { rec.start(); } catch { on = false; typed = true; draw(); }
  }
  if (typed) { why = note; draw(); } else listen();
}
// Máy nghe đưa ra vài cách hiểu: lấy cách khớp nhiều món trên menu nhất
function vBest(res, items) { const l = [...res].map((a) => a.transcript.trim()); if (!res.isFinal || l.length < 2) return l[0] || ''; let best = l[0], top = -99; for (const t of l) { const p = voiceParse(t, items), n = p.rows.reduce((s, x) => s + (x.sure ? 3 : 2), 0) - p.miss.length * 2; if (n > top) { top = n; best = t; } } return best; }
// Có tiếng thì nút bùng đỏ lên một nhịp
const vHot = (b) => { if (!b) return; b.classList.add('hot'); clearTimeout(b.hotT); b.hotT = setTimeout(() => b.classList.remove('hot'), 650); };

// Cashier: bấm một lần rồi để khách nói. Mỗi câu nghe xong là món vào bill ngay, thu ngân không phải đọc lại; bấm lần nữa thì dừng.
// add(row) đưa dòng vào bill và trả về mã dòng; drop(mã, số lượng) rút ra khi khách đổi ý. host: chỗ đặt thanh nghe
let VLIVE = null;
// Máy hỏi lại bằng giọng. Câu chung ("em nghe chưa rõ") là tiếng thu sẵn, máy nào cũng phát được; câu có tên món thì dùng giọng tiếng Việt của máy, máy không có giọng hay không chịu đọc thì phát câu thu sẵn thay
const viVoice = () => { const l = window.speechSynthesis?.getVoices() || []; return l.find((v) => /^vi/i.test(v.lang)) || (l.length ? null : undefined); }, canSay = () => !!AC || 'speechSynthesis' in window, sayOn = () => canSay() && store.get('say') !== 'off';
window.speechSynthesis?.getVoices(); // lần gọi đầu chỉ để trình duyệt nạp danh sách giọng
let SAYPACK = null; const sayPack = () => (SAYPACK ||= Promise.all([0, 1, 2, 3, 4, 5, 6, 7].map((i) => fetch(`say-pack${i}.json`).then((r) => { if (!r.ok) throw 0; return r.json(); }))).then((l) => Object.assign({}, ...l)).catch(() => { SAYPACK = null; return {}; })); // tên món, lựa chọn và câu hỏi chia 8 file (một file to quá trang deploy không gửi được), chỉ Cashier tải, lúc bấm voice
const CLIPS = {}, clipOf = (k) => (CLIPS[k] ||= (/^(n-|nh-|m-|o-|q-|add)/.test(k) ? sayPack().then((d) => { if (!d[k]) throw 0; return Uint8Array.from(atob(d[k]), (c) => c.charCodeAt(0)).buffer; }) : fetch(`say-${k}.mp3`).then((r) => { if (!r.ok) throw 0; return r.arrayBuffer(); })).then((b) => { snd ||= new AC(); return new Promise((ok, no) => snd.decodeAudioData(b, ok, no)); }).catch(() => { delete CLIPS[k]; return null; }));
// Phát nhiều câu thu sẵn nối nhau (câu nhắc rồi tới từng số của đơn). Trả về false nếu máy chưa cho phát tiếng
async function clipSeq(keys) { if (snd?.state !== 'running') return false; const l = await Promise.all(keys.map(clipOf)); let at = snd.currentTime + 0.35; for (const b of l) if (b) { const n = snd.createBufferSource(); n.buffer = b; n.connect(snd.destination); n.start(at); at += b.duration + 0.02; } return true; }
// Nối nhiều câu thu sẵn thành một ("Dạ, một" + "cappuccino" + "nóng" + câu hỏi)
const clipJoin = (l) => { if (l.length < 2) return l[0]; const gap = 0.12, sr = l[0].sampleRate, out = snd.createBuffer(1, Math.ceil(l.reduce((n, b) => n + b.length + gap * sr, 0)), sr), to = out.getChannelData(0); let at = 0; for (const b of l) { to.set(b.getChannelData(0), at); at += b.length + Math.round(gap * sr); } return out; };
const vSlug = (n) => vPlain(n.normalize('NFC').toLowerCase()).replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, ''), O_CLIPS = new Set(['nong', 'it-da', 'khong-da', 'da-rieng', 'khong-duong', 'it-ngot', 'ngot-nhieu', 'hat-dac', 'tran-chau-trang']);
let SAYING = null; const sayStop = () => { const f = SAYING; SAYING = null; f?.(); if ('speechSynthesis' in window) speechSynthesis.cancel(); };
function sayOut(text, then, clip) { // text rỗng: chỉ phát câu thu sẵn
  sayStop(); let done = false, t; const end = () => { if (done) return; done = true; clearTimeout(t); SAYING = null; then(); };
  const play = async () => { const b = clip && clipJoin((await Promise.all([clip].flat().map(clipOf))).filter(Boolean)); if (done) return; if (!b) return end(); try { await Promise.race([snd.resume?.(), new Promise((ok) => setTimeout(ok, 400))]); if (done) return; const n = snd.createBufferSource(); n.buffer = b; n.connect(snd.destination); n.onended = end; n.start(); SAYING = () => { done = true; clearTimeout(t); try { n.stop(); } catch {} }; clearTimeout(t); t = setTimeout(end, b.duration * 1000 + 700); } catch { end(); } };
  SAYING = () => { done = true; clearTimeout(t); }; if (!text || !('speechSynthesis' in window) || viVoice() === null) return void setTimeout(play, 150);
  const u = new SpeechSynthesisUtterance(text), v = viVoice(); let began = false, left = false; const swap = () => { if (began || left || done) return; left = true; speechSynthesis.cancel(); play(); };
  u.lang = 'vi-VN'; if (v) u.voice = v; u.rate = 1.05; u.onstart = () => { began = true; clearTimeout(t); t = setTimeout(end, 2500 + text.length * 110); }; u.onend = () => { if (!left) end(); }; u.onerror = () => { if (!left) (began ? end() : swap()); }; t = setTimeout(swap, 1300); speechSynthesis.speak(u);
}
const SPK = (on) => `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 9.500v5h3.500L12 18.500v-13L7.500 9.500z"/>${on ? '<path d="M15.500 9a4 4 0 0 1 0 6M18 6.500a7.500 7.500 0 0 1 0 11"/>' : '<path d="M16 9.500l5 5M21 9.500l-5 5"/>'}</svg>`;
// hear(câu, nói xong): lọc lệnh ra khỏi câu, trả về phần còn lại để tìm món. hint(): câu gợi ý bước kế. place(box): chỗ đặt thanh nghe
// Gửi chữ nghe được mà chưa hiểu về máy chủ để dạy thêm. Không gửi tiếng, bỏ câu có số dài (số điện thoại)
const voiceTrain = (v) => { V_TRAIN = v && Object.keys(v).length ? v : null; };
const voiceMiss = (t, rows) => { t = String(t).toLowerCase().trim().slice(0, 80); if (t.length > 2 && !/^(dạ |ừ |ok )*(đúng|đúng rồi|rồi|ok|được rồi|cảm ơn|vâng)( ạ| em| anh)*$/.test(t) && !/\d{3}|tên|(không|một|hai|ba|bốn|năm|sáu|bảy|tám|chín)( (không|một|hai|ba|bốn|năm|sáu|bảy|tám|chín)){3}/.test(t)) fetch('/api/shop/miss', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ t, got: rows.map((r) => r.item.name).join(', ') }) }).catch(() => {}); };
let VLAST = null; // món của lần nghe vừa tắt: mở lại trong 25 giây mà nhắc lại món đó thì sửa dòng cũ, không thêm dòng mới
function voiceLive({ items, add, drop, lines, show, place, btn, pop, hear, hint, brief, talk, quiz, lang = 'vi-VN' }) {
  if (VLIVE) return VLIVE.stop(); if (!earOf()) return pop('');
  // Món đang có trong bill, kể cả món bấm tay hay gọi từ lúc nãy: nhờ vậy khách quay lại nói "thêm hạt đác" vẫn hiểu. same0: mới đọc trong 25 giây, nhắc lại là sửa chứ không phải gọi thêm
  const got = [], same0 = VLAST && Date.now() - VLAST.at < 25000 ? new Set(VLAST.got.filter((r) => !r.stale).map((r) => r.key)) : new Set(), refresh = () => {
    if (!lines) return; const l = lines(); for (const r of [...got]) if (r.held) continue; else if (!r.key || !l.some((x) => x.key === r.key)) got.splice(got.indexOf(r), 1);
    for (const x of l) {
      const mine = got.filter((r) => r.key === x.key).reverse(); let d = x.qty - mine.reduce((n, r) => n + r.qty, 0);
      if (mine.length) { for (const r of mine) { if (!d) break; const q = Math.max(0, r.qty + d); d -= q - r.qty; if (q) r.qty = q; else got.splice(got.indexOf(r), 1); } continue; }
      const item = items.find((i) => i.id === x.item); if (item) got.push({ key: x.key, item, size: (item.sizes || []).find((z) => z.id === x.size) || null, sized: true, qty: x.qty, num: true, tops: x.tops.map((t) => (item.tops || []).find((a) => a.id === t.id) || t), neg: [], note: x.note || '', alts: [], peers: [], sure: true, old: true, stale: !same0.has(x.key) });
    }
  }; const box = document.createElement('div'); box.className = 'vlive'; box.setAttribute('aria-live', 'polite'); let on = true, rec = null, used = 0, words = [], carry = null, odd = [], news = [], idle, quiet, said = '', ask = null, mute = false, ending = false, good = Date.now(), blur = false, lostN = 0, any = false, qt, qa = ''; const asked = new Set(), need = new Map(); // need: món vừa gọi bằng giọng còn thiếu lựa chọn nào
  const told = (r) => [`${r.qty} ${nm(r)}`, ...r.tops.map((t) => t.name), r.note].filter(Boolean).join(', '); // hiểu rồi thì hiện món trong bill, không hiện lại chữ nghe được vì chữ đó hay sai
  const nm = (r) => r.item.name + (r.size && r.item.sizes.length > 1 ? ` (${r.size.name})` : ''), sync = (m) => { m.out.forEach((o) => { if (o.src.key) drop(o.src.key, o.qty); o.src.key = null; }); m.in.forEach((r) => { if (!r.held) r.key = add(r); }); }; // held: món máy mới đoán, chờ khách nói đúng mới vào bill
  const draw = () => {
    const weak = got.filter((r) => !r.sure), qOf = (r) => (r.peers.length && !r.held ? [r.item, ...r.peers].map((i) => `<b>${esc(i.name)}</b>`).join(', ').replace(/, (?=[^,]*$)/, ` ${L('hay')} `) + '?' : L('Có phải {0}?', `<b>${esc(nm(r))}</b>`)); if (!on && !weak.length && !odd.length) return box.remove();
    box.innerHTML = `<div class="vl1"><button type="button" class="vbtn ${on ? 'on' : ''}" data-vs aria-label="${on ? L('Dừng nghe') : L('Nghe khách')}">${WAVE}</button><p>${said ? esc(said) : on ? hint?.() || L('Đang nghe khách…') : L('Đã dừng nghe')}</p>${talk && canSay() ? `<button type="button" class="vx vsp" data-spk aria-label="${sayOn() ? L('Tắt giọng hỏi lại') : L('Bật giọng hỏi lại')}" title="${sayOn() ? L('Tắt giọng hỏi lại') : L('Bật giọng hỏi lại')}">${SPK(sayOn())}</button>` : ''}${on ? '' : `<button type="button" class="vx vcl" aria-label="${L('Đóng')}">×</button>`}</div>${
      said && on && hint?.() ? `<p class="vh">${hint()}</p>` : ''}${qa ? `<p class="vq">${qa}</p>` : ''}${blur ? `<p class="vq vblur">${L('Chưa nghe rõ món nào, nói lại tên món giúp em')}</p>` : ''}${weak.map((r) => `<button type="button" class="vwk" data-w="${got.indexOf(r)}"><span>${qOf(r)}</span>${ARROW}</button>`).join('')}${odd.length ? `<p class="vq">${L('Không có trên menu: {0}', esc(odd.join(', ')))}</p>` : ''}`;
    $('[data-vs]', box).onclick = () => (on ? stop() : (box.remove(), voiceLive({ items, add, drop, lines, show, place, btn, pop, hear, hint, brief, lang, talk, quiz }))); if ($('.vcl', box)) $('.vcl', box).onclick = () => box.remove(); if ($('[data-spk]', box)) $('[data-spk]', box).onclick = () => { store.set('say', sayOn() ? 'off' : null); if (!sayOn()) sayStop(); draw(); };
    box.querySelectorAll('[data-w]').forEach((b) => (b.onclick = async () => {
      const r = got[b.dataset.w], opts = [r.item, ...r.alts].flatMap((it, a) => (it.sizes.length ? it.sizes : [null]).map((z) => ({ v: a + '|' + (z?.id || ''), it, z, label: nm({ item: it, size: z }), sub: money(z ? z.price : it.price) })));
      const v = await pickAt(b, opts, '0|' + (r.size?.id || '')), c = opts.find((x) => x.v === v); if (!c) return;
      const was = { ...r, src: r }; if (c.it !== r.item) { r.alts = [r.item, ...r.alts.filter((x) => x !== c.it)]; r.item = c.it; r.tops = r.tops.filter((t) => c.it.tops.some((x) => x.id === t.id)); } r.size = c.z; r.sized = true; r.sure = true; r.held = false; if (ask?.row === r) ask = null; news = [r]; sync({ out: [was], in: [r] }); show?.(r.key); draw();
    }));
  };
  // Hỏi lại bằng giọng: ngưng nghe lúc máy nói để không nghe trúng chính mình, nói xong nghe tiếp câu trả lời
  const speak = (text, clip) => { if (!on) return; mute = true; clearTimeout(idle); if (rec?.hold != null) { const me = rec; me.hold = true; return sayOut(text, () => { mute = false; me.hold = false; good = Date.now(); if (on) hush(); }, clip); } const x = rec; rec = null; x?.abort(); sayOut(text, () => { mute = false; good = Date.now(); if (on) hush(); if (on && box.isConnected) try { run(); } catch { stop(); } }, clip); };
  const plainName = (i) => i.name.replace(/\(\s*ro\s*\)/i, 'robusta').replace(/["().]/g, ' ').replace(/\s+/g, ' ').trim();
  const question = (r) => {
    const w = got.find((x) => !x.sure && !asked.has(x)), none = !w && !r.odd.length && r.blank; blur = none; if (none || (r.odd.length && !w)) lostN++; else if (!r.odd.length) lostN = 0; if (none) draw(); if (!talk || !on) return; let q = '', clip = '';
    if (w?.held) { asked.add(w); ask = { row: w, opts: [w.item] }; if (sayOn()) echo(w, 'q-ok', 'Đúng không ạ?'); return; }
    if (w) { asked.add(w); ask = { row: w, opts: [w.item, ...w.peers] }; q = ask.opts.length > 1 ? `Dạ, mình lấy ${ask.opts.map(plainName).join(', ').replace(/, (?=[^,]*$)/, ' hay ')} ạ?` : `Dạ, có phải ${plainName(w.item)} không ạ?`; clip = 'pick'; }
    else if (lostN && lostN < 4) clip = r.odd.length ? 'menu' : 'lost'; // không hiểu thì nói cho biết; ba lần liền vẫn không hiểu (ồn, nói chuyện riêng) thì chỉ hiện chữ
    if (clip && sayOn()) speak(q, clip);
  };
  const pickRow = (r, item) => { setTimeout(() => show?.(r.key)); if (item !== r.item) { const was = { ...r, src: r }, z = item.sizes.find((x) => r.sized && x.name === r.size?.name) || item.sizes[0] || null; r.alts = [r.item, ...r.alts.filter((x) => x !== item)]; r.item = item; r.size = z; r.tops = r.tops.filter((t) => item.tops.some((x) => x.id === t.id)); sync({ out: [was], in: [r] }); } r.sure = true; news = [r]; };
  // Món vừa gọi chưa nói nóng hay đá, ngọt ra sao: chờ hơn một giây xem nhân viên có tự hỏi không, không thì máy hỏi. Mỗi món hỏi một lần, khách mới trả lời một nửa thì hỏi nốt nửa kia. Gọi nhiều món một lượt thì để nhân viên hỏi, máy hỏi sẽ không biết là món nào
  const QA = { s: ['Ly vừa hay ly lớn?', 'ly vừa hay ly lớn'], h: ['Nóng hay đá?', 'nóng hay lạnh'], w: ['Ngọt bình thường, ít ngọt hay nhiều ngọt?', 'ngọt bình thường, ít ngọt hay nhiều ngọt'] };
  // Nhắc lại món cho khách nghe rồi mới hỏi hay báo xong: "Dạ, một cappuccino nóng. Mình chọn ly vừa hay ly lớn ạ?". Món có tiếng thu sẵn thì ghép tiếng, món mới thêm thì nhờ giọng tiếng Việt của máy, không có nữa thì chỉ nói câu hỏi
  const echo = async (r, clip, text) => {
    const k = vSlug(r.item.name), hot = r.tops.some((t) => vSlug(t.name) === 'nong'), one = r.qty === 1 && (hot && (await clipOf('nh-' + k)) ? 'nh-' + k : (await clipOf('n-' + k)) ? 'n-' + k : ''), ks = one ? [one] : r.qty > 1 && r.qty < 10 && (await clipOf('m-' + k)) ? ['m-' + k] : null; if (!on || mute) return; // "Dạ, một ly latte nóng" là một câu thu liền, nghe rõ hơn ghép từng chữ
    const os = [...(r.sized && r.size && r.item.sizes.length === 2 ? [r.item.sizes[1] === r.size ? 'ly lớn' : 'ly vừa'] : []), ...r.tops.map((t) => t.name), ...r.note.split(', ').filter(Boolean)];
    const say = (x) => (x === 'ly lớn' ? 'o-size-l' : x === 'ly vừa' ? 'o-size-m' : vSlug(x) === 'nong' && one.startsWith('nh-') ? '' : O_CLIPS.has(vSlug(x)) ? 'o-' + vSlug(x) : ''); speak(ks || !viVoice() ? '' : `Dạ, ${r.qty} ${plainName(r.item)} ${os.join(', ').toLowerCase()}. ${text}`, ks ? [...ks, ...os.map(say).filter(Boolean), clip] : clip);
  };
  const plan = (text, fresh) => {
    clearTimeout(qt); qa = ''; if (!quiz) return; const row = got.at(-1), a = voiceAsk(text), told = [...voiceTold(a.t), ...(a.q ? voiceTold([a.q.a, a.q.yes, text].join(' ')) : [])];
    for (const x of fresh) if (!need.has(x)) { need.set(x, { k: voiceNeed(x), n: 0 }); if (talk && sayOn()) clipOf('n-' + vSlug(x.item.name)); } const d = need.get(row); if (d) { const was = d.k.length; d.k = d.k.filter((k) => voiceNeed(row).includes(k) && !told.includes(k)); if (d.n && d.k.length === was) d.k = []; }
    const open = [...need].filter(([x, y]) => got.includes(x) && y.k.length), voice = talk && sayOn(), later = (f, ms) => { qt = setTimeout(() => (on && mute ? later(f, 400) : on && f()), ms); }; if (open.length > 1) open.forEach(([, y]) => (y.k = [])); if (!on || got.some((x) => !x.sure)) return; for (const [x, y] of need) if (x.told) y.said = true;
    if (!d?.k.length) { // món đã đủ lựa chọn: đóng bảng lựa chọn, báo cho khách một câu, mỗi món một lần. Khách sửa thêm sau đó thì chỉ đóng lại bảng
      const ready = [...need].filter(([x, y]) => got.includes(x) && !y.ok); return later(() => { if (ask) return; quiz(null); if (!ready.length) return; refresh(); const l = ready.filter(([x]) => got.includes(x)); l.forEach(([, y]) => (y.ok = true)); if (!l.length || !voice) return; if (l.length > 1) speak('', 'added2'); else if (l[0][1].n || l[0][1].said) speak('', 'added'); else echo(l[0][0], 'addok', 'Em thêm xong rồi ạ.'); }, ready.length ? 1000 : 1800);
    }
    if (!voice) return;
    later(() => { if (ask || got.at(-1) !== row || !d.k.length) return; refresh(); if (!got.includes(row)) return; const k = d.k.join(''); d.n++; qa = d.k.map((x) => L(QA[x][0])).join(' '); got.q = { a: d.k.includes('w') ? 'ngọt' : d.k.includes('h') ? 'nóng' : '', at: Date.now() + 6000 }; draw(); quiz(row.key); if (d.n > 1 || d.said) speak('', 'q-' + k); else echo(row, 'q-' + k, `Mình chọn ${d.k.map((x) => QA[x][1]).join(', ')} ạ?`); }, 1300);
  };
  const commit = () => { clearTimeout(idle); let t = words.slice(used).join(' '); used = words.length; if (!t) return; refresh();
    let back = null; if (ask?.row.held && got.includes(ask.row)) { // máy vừa hỏi "món này đúng không ạ?"
      const w = ask.row, no = t.normalize('NFC').match(/^\s*(?:(?:dạ|à|ờ|ủa|em|anh|chị|ơi)\s+)*(?:không phải|hông phải|hổng phải|không đúng|chưa đúng|không|hông|hổng|sai rồi|sai|nhầm rồi|nhầm|no)(?=\s|$|[,.!])(?:\s*(?:rồi|đâu|em|ạ|nha|món đó|món này|cái đó))*[\s,.!]*/i), a = no ? null : voiceAnswer(t, ask.opts); good = Date.now();
      const yes = () => { ask = null; w.sure = true; w.held = false; w.told = true; w.key = add(w); news = [w]; said = told(w); back = w; show?.(w.key); };
      if (no) { t = t.slice(no[0].length); const nx = w.peers.find((x) => !w.nope?.includes(x)); w.nope = [...(w.nope || []), w.item]; if (!t && nx) { w.item = nx; w.size = nx.sizes?.[0] || null; w.tops = w.tops.filter((x) => nx.tops.some((y) => y.id === x.id)); ask = { row: w, opts: [nx] }; said = told(w); draw(); if (sayOn()) echo(w, 'q-ok', 'Đúng không ạ?'); return; } got.splice(got.indexOf(w), 1); ask = null; said = ''; if (!t) { draw(); if (talk && sayOn()) speak('', 'q-no'); return; } }
      else if (a) { yes(); t = a.rest; if (!t) { plan('', [w]); draw(); return; } }
      else { const p = voiceParse(voiceAsk(t).t, items, w.item); if (p.rows.length) { got.splice(got.indexOf(w), 1); ask = null; } else if (p.ctx) yes(); } // gọi luôn món khác thì bỏ món đoán; trả lời "nóng", "ít ngọt" tức là đồng ý món đó
    } else if (ask) { const a = got.includes(ask.row) ? voiceAnswer(t, ask.opts) : null; if (a) { good = Date.now(); pickRow(ask.row, a.item); ask = null; t = a.rest; if (!t) { draw(); return question({ odd: [], blank: false }); } } else ask = null; } const left = hear ? hear((carry ? carry + ' ' : '') + t) : (carry ? carry + ' ' : '') + t; if (left !== (carry ? carry + ' ' : '') + t) good = Date.now(); if (!box.isConnected && !on) return; if (!left) { carry = null; if (back) plan('', [back]); return draw(); } const r = voiceTake(got, left, items); carry = r.carry; if (r.asked) { good = Date.now(); if (got.length) said = told(got.at(-1)); } if (!r.asked && (r.odd.length || r.rows.some((x) => !x.sure) || (!r.rows.length && !r.ctx && r.miss.length))) voiceMiss(left, r.rows); if (r.odd.length) odd = [...new Set([...odd, ...r.odd])].slice(-3); const ch = r.steps.filter((m) => m.in.length || m.out.length); if (ch.length || carry != null) good = Date.now(); if (ch.length) { if (!r.odd.length) odd = []; news = [...new Set(ch.flatMap((m) => m.in))].filter((x) => got.includes(x)); if (news.length) said = news.map(told).join('; '); if (talk && quiz) for (const x of news) if (!x.sure && !x.key && !x.old) x.held = true; ch.forEach(sync); show?.(news.at(-1)?.key || null); } r.blank = !r.asked && !ch.length && !r.ctx && carry == null && r.miss.length > 0; plan(left, [...(back ? [back] : []), ...r.steps.flatMap((m) => m.in)].filter((x) => got.includes(x) && !x.old && !x.held)); draw(); question(r); if (on) hush(); };
  // Quên tắt: chưa có món nào mà 5 giây không có tiếng ai nói thì tự tắt; đã có món thì chờ 15 giây, để khách kịp nghĩ món tiếp. Có tiếng mà 20 giây liền không ra món hay lệnh nào (bàn bên nói chuyện, nói chơi) cũng tắt. Lúc máy đang hỏi lại hoặc đang hiểu câu vừa nói thì chưa tính
  const hush = () => { clearTimeout(quiet); const wait = mute || rec?.pending?.(); if (!wait && Date.now() - good > 20000) return stop(true); quiet = setTimeout(() => (mute || rec?.pending?.() ? hush() : stop(true)), got.some((r) => !r.old) ? 15000 : 5000); };
  function stop(now) { if (!on) return; if (now !== true && !ending && rec?.pending?.()) { ending = true; setTimeout(voiceTone, 120, false); rec.stop(); return; } const w = talk; talk = false; commit(); talk = w; on = false; clearTimeout(qt); qa = ''; sayStop(); const dumb = now === true && talk && !any && !got.some((r) => !r.old) && sayOn(); clearTimeout(quiet); VLIVE = null; btn?.classList.remove('on', 'hot'); const x = rec; rec = null; x?.abort(); if (!ending) setTimeout(voiceTone, 120, false); VLAST = { got: [...got], at: Date.now() }; draw(); if (dumb && box.dataset.off == null) setTimeout(() => { if (!VLIVE) sayOut('', () => {}, 'none'); }, 450); }
  function run() {
    rec = new (earOf())(); const me = rec; used = 0; words = []; rec.lang = lang; rec.onlevel = () => { vHot($('.vbtn', box)); vHot(btn); hush(); }; rec.onbusy = (b) => { const p = $('.vl1 p', box); if (p) p.textContent = b ? L('Đang hiểu…') : said || hint?.() || L('Đang nghe khách…'); }; rec.interimResults = true; rec.maxAlternatives = 5; rec.continuous = !/Android/i.test(navigator.userAgent);
    rec.onspeechstart = () => hush(); rec.onresult = (e) => { if (me !== rec) return; if (!box.isConnected) return stop(); const l = [...e.results]; words = []; for (const x of l) words.push(...(words.length >= used ? vBest(x, items) : x[0].transcript).trim().split(/\s+/).filter(Boolean)); const t = words.slice(used).join(' '); if (!t) return; said = t; any = true; clearTimeout(qt); if (blur) { blur = false; $('.vblur', box)?.remove(); } const p = $('.vl1 p', box); if (p) p.textContent = t; vHot($('.vbtn', box)); vHot(btn); hush(); clearTimeout(idle); idle = setTimeout(commit, l.at(-1).now ? 0 : l.at(-1).isFinal ? 300 : 1400); };
    rec.onerror = (e) => { if (['not-allowed', 'service-not-allowed', 'audio-capture', 'language-not-supported'].includes(e.error)) { stop(); box.remove(); pop(e.error === 'not-allowed' ? L('Máy chưa cho dùng mic. Mở quyền mic cho trang này, hoặc gõ món ở trên') : L('Máy này chưa nghe được giọng nói, gõ món ở trên')); } };
    rec.onend = () => { if (me !== rec) return; commit(); if (on && !ending && earOf() && box.isConnected) setTimeout(() => { if (on && !mute && me === rec) try { run(); } catch { stop(); } }, 150); else stop(); };
    rec.start();
  }
  if (talk && sayOn()) ['lost', 'menu', 'pick', 'none', ...(quiz ? ['q-s', 'q-h', 'q-w', 'q-sh', 'q-sw', 'q-hw', 'q-shw', 'added', 'addok', 'q-ok', 'q-no'] : [])].forEach(clipOf);
  if (talk && sayOn() && 'speechSynthesis' in window) { const u = new SpeechSynthesisUtterance(' '); u.volume = 0; speechSynthesis.speak(u); } // mở khoá loa ngay lúc bấm nút, iPhone mới cho máy nói sau đó
  refresh(); voiceTone(true); VLIVE = { stop, draw, move: (f) => { box.classList.remove('vtip'); box.style.cssText = ''; f(box); draw(); }, clear: () => { got.length = 0; VLAST = null; carry = null; odd = []; news = []; said = ''; ask = null; draw(); }, off: () => { box.dataset.off = 1; stop(true); box.remove(); } }; place(box); btn?.classList.add('on'); draw(); hush(); try { run(); } catch { stop(); box.remove(); pop(L('Máy này chưa nghe được giọng nói, gõ món ở trên')); }
}
Object.assign(EN, { 'Dừng nghe': 'Stop listening', 'Nghe khách': 'Listen to the customer', 'Đang nghe khách…': 'Listening to the customer…', 'Đã dừng nghe': 'Stopped listening', 'Có phải {0}?': 'Is it {0}?', 'Không có trên menu: {0}': 'Not on the menu: {0}' });
Object.assign(EN, { 'Đọc món': 'Voice order', 'Đọc xong': 'Done', 'Đọc thêm': 'Add more', 'Gõ tên món và số lượng, hoặc bấm mic trên bàn phím để đọc': 'Type items and quantities, or use the mic on your keyboard', 'Ví dụ: 2 cà phê sữa, 1 bạc xỉu ít đá': 'e.g. 2 cà phê sữa, 1 bạc xỉu less ice', 'Đang nghe. Đọc tên món và số lượng…': 'Listening. Say items and quantities…', 'Bấm nút rồi đọc, ví dụ: 2 cà phê sữa, 1 bạc xỉu ít đá': 'Tap the button and speak, e.g. 2 cà phê sữa, 1 bạc xỉu less ice', 'Món gần giống nhất, bấm tên món để đổi': 'Closest match, tap the name to change', 'Chưa tìm ra trên menu: {0}': 'Not found on the menu: {0}', 'Chưa có chữ nào': 'Nothing typed yet', 'Chưa nghe thấy gì, bấm nút đọc lại': 'Heard nothing, tap the button to try again', 'Chưa nghe ra món nào, bấm nút đọc lại': 'No items recognised, tap the button to try again', 'Máy chưa cho dùng mic. Mở quyền mic cho trang này, hoặc gõ món ở trên': 'Microphone is blocked. Allow it for this page, or type above', 'Máy này chưa nghe được giọng nói, gõ món ở trên': 'Voice is not available on this device, type above' });
Object.assign(EN, { 'hay': 'or', 'Tắt giọng hỏi lại': 'Turn off spoken questions', 'Bật giọng hỏi lại': 'Turn on spoken questions' });
Object.assign(EN, { 'Đang hiểu…': 'Working it out…', 'Đã lưu {0}. Đọc tiếp cách khác': 'Saved {0}. Say another way', 'Nóng hay đá?': 'Hot or iced?', 'Ngọt bình thường, ít ngọt hay nhiều ngọt?': 'Regular, less or more sweet?', 'Ly vừa hay ly lớn?': 'Medium or large?' });
Object.assign(EN, { 'Dạy voice': 'Teach voice', 'Topping & combo': 'Toppings & combo', 'Món này tính giá vốn theo công thức, sửa ở Sản phẩm › Công thức.': 'This item is costed from its recipe. Edit it in Products › Recipes.', 'Sửa topping: {0}': 'Edit topping: {0}', 'Voice': 'Voice', 'Đang dồn {0} đơn chưa làm, làm trước {1}': '{0} orders not started, make {1} first', '{0} chờ {1} phút, chưa ai bấm làm': '{0} waiting {1} min, nobody started it', '{0} đã {1} phút chưa xong': '{0} still not done after {1} min', 'Tắt nhắc đơn bằng giọng': 'Turn off voice reminders', 'Bật nhắc đơn bằng giọng': 'Turn on voice reminders', 'Đã bật nhắc đơn bằng giọng': 'Voice reminders on', 'Đã tắt nhắc đơn bằng giọng': 'Voice reminders off', 'Chưa hiểu': 'Not understood', 'Đổi sữa, đổi hạt': 'Milk and bean swaps', 'Đổi sang sữa hạt': 'Switch to oat milk', 'Đổi sang Robusta': 'Switch to Robusta', 'Đổi lại sữa thường': 'Back to regular milk', 'Đổi lại hạt thường': 'Back to regular beans', 'Đọc tên loại sữa, loại hạt như khách hay nói, mỗi lần một cách, ví dụ "sữa hạt", "oat milk". Nghe được thì máy đổi ly đã gọi sang bản đó, giữ nguyên nóng, ngọt, số lượng.': 'Say the milk or bean the way guests do, one way at a time, e.g. "oat milk". When heard, the ordered cup switches to that version and keeps its options and quantity.', 'Chưa có câu nào': 'Nothing yet', 'Chưa nghe rõ món nào, nói lại tên món giúp em': 'Could not catch the item, please say it again', '{0}: đã có rồi': '{0}: already saved', '{0} đang là {1}, không dùng được ở đây': '{0} already means {1}, so it cannot be used here', 'Đã thêm {0}. Đọc tiếp cách khác, hoặc bấm Lưu': 'Added {0}. Say another way, or press Save', 'Máy chưa cho dùng mic. Mở quyền mic cho trang này, hoặc gõ vào ô dưới': 'The microphone is blocked. Allow it for this page, or type below', 'Đọc tên món như khách hay gọi, mỗi lần một cách. Máy nghe ra chữ gì thì nhớ chữ đó, lần sau khách nói vậy là hiểu.': 'Say the item the way guests do, one way at a time. Whatever the device hears is remembered, so it understands next time.', 'Dạy bằng giọng nói': 'Teach by voice', 'Đang nghe…': 'Listening…', 'Bấm nút rồi đọc': 'Press the button, then speak', 'Đọc như khách hay nói, mỗi lần một cách, ví dụ "nhiều ngọt", "thêm đường". Không cần đọc tên món.': 'Say it the way guests do, one way at a time, e.g. "extra sweet". No need to say the item name.', 'Gõ cách gọi': 'Type a spoken name', 'Hoặc gõ cách gọi, ví dụ: ô môn lát tê': 'Or type one, e.g. o mon lat te', 'Từ giờ "{0}" là {1}': '"{0}" now means {1}', 'Chữ máy nghe được mà chưa chắc là món nào. Chọn đúng món thì lần sau máy hiểu. Không lưu tiếng, không lưu ai nói.': 'What the device heard but could not match. Pick the right item and it will understand next time. No audio or speaker is stored.',  });
