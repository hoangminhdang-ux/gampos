// Trang Nhân viên, cùng khung với Admin: Lịch ca (thấy lịch của cả quán, ca nào còn chỗ thì đăng ký), Bảng công, Thu nhập
let user, W, M, TB = 'work', MO, P; // W: thứ 2 của tuần đang xem, mặc định tuần này, M: dữ liệu tuần đó. MO: tháng đang xem, P: công và lương tháng đó
const AHEAD = 35; // đăng ký trước tối đa 5 tuần
const dm = (d) => d.slice(8) + '/' + d.slice(5, 7);
const week = (d) => new Date(d + 'T00:00:00Z').toLocaleDateString(LANG === 'en' ? 'en-GB' : 'vi-VN', { weekday: 'short', timeZone: 'UTC' });
const mins = (s) => { const f = (t) => +t.slice(0, 2) * 60 + +t.slice(3), n = f(s.t2) - f(s.t1); return n > 0 ? n : n + 1440; };
const CODE = { OFF: 'Off tuần', P: 'Phép năm', NL: 'Nghỉ lễ', K: 'Vắng', T2: 'Đi trễ', C2: 'Thiếu check in/out' };
const TABS = () => [['home', L('Tổng quan ')], ['work', L('Bảng công')], ...(user.store ? [['plan', L('Lịch ca')]] : []), ['pay', L('Thu nhập')], ['ask', L('Yêu cầu')], ['rate', L('Đánh giá') + `<i class="cnt num" id="rn" ${RN ? '' : 'hidden'}>${RN || ''}</i>`]];
let NN = 0, N, A, RN = 0, R; // NN: số thông báo chưa đọc, N: thông báo, A: đơn từ, R: đánh giá tháng này, RN: đánh giá chưa phản hồi
const wideMe = matchMedia('(min-width: 761px)'); // máy tính và iPad: lịch dạng bảng như Admin. Điện thoại: mỗi ngày một dòng
// Hình của từng mục ở menu trái, cùng kiểu với Admin
const MICO = { home: '<rect x="4" y="4" width="6.500" height="6.500" rx="1.200"/><rect x="13.500" y="4" width="6.500" height="6.500" rx="1.200"/><rect x="4" y="13.500" width="6.500" height="6.500" rx="1.200"/><rect x="13.500" y="13.500" width="6.500" height="6.500" rx="1.200"/>', work: '<rect x="4" y="5" width="16" height="16" rx="2.5"/><path d="M8 3v4M16 3v4M4 10h16M8.500 15.500l2.500 2.500 4.500-4.500"/>', plan: '<circle cx="12" cy="12" r="8.500"/><path d="M12 7v5l3.500 2"/>', pay: '<rect x="3" y="6" width="18" height="13" rx="2.500"/><path d="M3 10h18M15 15h3"/>', ask: '<path d="M6 3h8l4 4v14H6zM14 3v4h4M9 12h6M9 16h6"/>', rate: '<path d="M12 3.500l2.600 5.400 5.900.8-4.300 4.100 1 5.900-5.200-2.800-5.200 2.800 1-5.900L3.500 9.700l5.900-.8z"/>' };
function shell() {
  setAddr('#me/' + TB);
  frame('Staff App', TABS(), TB, (k) => { TB = k; shell(); open(); }, (e) => dropMenu(e.currentTarget, user, [...spaceLinks(user, 'me'), [L('Đăng xuất'), logout]]));
  $('#v').classList.add('wide', 'my'); $('.adm').classList.add('ico');
  document.querySelectorAll('.side [data-tab]').forEach((b) => b.insertAdjacentHTML('afterbegin', `<svg class="mi" viewBox="0 0 24 24" aria-hidden="true">${MICO[b.dataset.tab]}</svg>`));
}
const open = () => (TB === 'home' ? home1() : TB === 'ask' ? asks() : TB === 'rate' ? rate() : TB === 'plan' ? (M ? (draw(), load()) : load()) : month());
// ---- Tổng quan: ca hôm nay, ca tới, giờ công và thu nhập tháng này, thông báo chưa đọc. Bấm vào đâu thì mở trang đó ----
let HM; // { p: công và lương tháng này, m: lịch 7 ngày từ hôm nay }
async function home1() {
  if (HM) drawHome(); else $('#v').innerHTML = `<p class="mut">${L('Đang tải…')}</p>`;
  try { const [p, m] = await Promise.all([api('GET', '/my/month?month=' + day().slice(0, 7)), user.store ? api('GET', `/my?from=${day()}&to=${addDay(day(), 6)}`) : null]); HM = { p, m }; if (TB === 'home') drawHome(); }
  catch (e) { if (TB === 'home' && !HM) $('#v').innerHTML = `<p class="err">${esc(e.message)}</p>`; }
}
function drawHome() {
  const { p, m } = HM, t = day(), l = m?.roster || [], on = p.work.find((r) => r.open), done = p.work.filter((r) => r.day === t && r.t_out), today = l.filter((x) => x.day === t), next = l.find((x) => x.day > t), news = (N?.rows || []).filter((n) => !n.read);
  const ca = (x) => `${shiftPill(x.name, p.shifts)} <span class="nw">${x.t1}–${x.t2}</span>${x.place && x.place !== m.store.name ? ' · ' + esc(x.place) : ''}${x.ot ? ` <em class="otg">${L('Tăng ca')}</em>` : ''}`;
  const now = on ? `<span class="hon">${L('Vào ca lúc {0}', timeOf(on.t_in))}</span>` : done.length ? `<span class="mut">${L('Đã ra ca {0}', timeOf(done[0].t_out))}</span>` : '';
  const row = (k, name, html, right = '') => `<button class="wrow hrw" data-go="${k}"><span><span class="mut">${name}</span><br>${html}</span><span class="mut">${right}<b class="har">›</b></span></button>`;
  $('#v').innerHTML = `<div class="hhi">${myAv(user)}<span><b>${L('Chào {0}', esc(user.name))}</b><small class="mut">${dayName(t)}${m ? ' · ' + esc(m.store.name) : ''}</small></span></div>
    <div class="hgr"><div class="days">${m ? row('plan', L('Ca hôm nay'), (today.map(ca).join('<br>') || L('Không có ca')) + (now ? '<br>' + now : '')) + row('plan', L('Ca tiếp theo'), next ? `${dayName(next.day)}<br>${ca(next)}` : L('Chưa có ca nào được xếp')) : ''}${row('news', L('Thông báo'), news.length ? `<b class="hnw">${esc(news[0].title)}</b>` : L('Không có tin mới'), news.length ? `<i class="cnt num">${news.length}</i>` : '')}</div>
    <div><button class="inc hinc" data-go="pay"><span>${L('Tạm tính tháng này')}</span><b class="num">${money(p.pay.total)}</b></button><button class="stats hst" data-go="work">${stat(L('Ca chính'), hm(p.pay.reg))}${stat(L('Tăng ca'), oh(p.pay.ot))}${stat(L('Ngày công'), new Set(p.work.map((r) => r.day)).size)}</button></div></div>`;
  document.querySelectorAll('[data-go]').forEach((b) => (b.onclick = () => { const k = b.dataset.go; if (k === 'news') return inboxOpen('news'); TB = k; if (k === 'work' || k === 'pay') MO = day().slice(0, 7); shell(); open(); scrollTo(0, 0); }));
}
// ---- Bảng công và Thu nhập: theo tháng, cùng một lần tải ----
const moText = (m) => L('Tháng {0}', m.slice(5) + '/' + m.slice(0, 4)), moAdd = (m, n) => { const d = new Date(m + '-01T00:00:00Z'); d.setUTCMonth(d.getUTCMonth() + n); return d.toISOString().slice(0, 7); };
async function month() {
  const m = MO, tab = TB, now = day().slice(0, 7);
  const paint = (body, more = '') => { $('#v').innerHTML = `<div class="wkn ${more ? 'wbar' : ''}"><button class="btn" id="pv" aria-label="${L('Tháng trước')}">‹</button><div><b>${moText(m)}</b><span class="mut">${m === now ? L('Tháng này') : ''}</span></div><button class="btn" id="nx" aria-label="${L('Tháng sau')}" ${m >= now ? 'disabled' : ''}>›</button>${more}</div>${body}`; $('#pv').onclick = () => { MO = moAdd(m, -1); P = null; month(); }; $('#nx').onclick = () => { MO = moAdd(m, 1); P = null; month(); }; };
  const show = () => { if (tab === 'work') paint(workView(), workBar()); else { paint(payView(m === now)); myCodes(); } if ($('#ot')) $('#ot').onclick = () => editOt(); document.querySelectorAll('[data-otr]').forEach((b) => (b.onclick = () => editOt(b.dataset.otr))); };
  if (P) show(); else paint(`<p class="mut">${L('Đang tải…')}</p>`);
  try { const d = await api('GET', '/my/month?month=' + m); if (m === MO && tab === TB) { P = d; show(); } } catch (e) { if (m === MO && tab === TB && !P) paint(`<p class="err">${esc(e.message)}</p>`); }
}
const stat = (t, v) => `<div><span>${t}</span><b class="num">${v}</b></div>`;
// Mã giảm giá được phát cho tôi (quyền lợi nhân viên): đưa mã cho thu ngân, mỗi mã dùng một lần
async function myCodes() {
  const { rows } = await api('GET', '/vouchers/mine').catch(() => ({ rows: [] })); const box = $('#myv'); if (!box) return;
  if (!rows.length) return;
  const cut = (v) => (v.kind === 'pct' ? `${v.v}%${v.cap ? ' (' + L('tối đa {0}', money(v.cap)) + ')' : ''}` : money(v.v)), st = (v) => (v.used_at ? L('Đã dùng') : v.gone ? L('Thu hồi') : v.till && v.till < day() ? L('Hết hạn') : v.till ? L('Dùng tới {0}', v.till.split('-').reverse().slice(0, 2).join('/')) : L('Còn dùng được'));
  box.innerHTML = `<h3>${L('Mã giảm giá của tôi')}</h3><p class="mut">${L('Đưa mã cho thu ngân khi tính tiền. Mỗi mã dùng một lần, giảm trên cả đơn.')}</p><div class="list">${rows.map((v) => `<div class="row ${v.used_at || v.gone ? 'off' : ''}"><span class="g"><b class="num">${esc(v.code)}</b><br><span class="mut">${esc(v.batch)} · ${cut(v)}</span></span><span class="mut">${st(v)}</span></div>`).join('')}</div>`;
}
const waiting = () => P.work.filter((r) => !r.open && clockTag(r)[1] === 'bad').length; // quên ra ca hoặc OT chưa duyệt, không tính ca đang làm
// Tăng ca: nhân viên tự đăng ký cho ngày đã ra ca, Quản lý duyệt thì mới tính tiền
const canOt = (r) => P.pay.pay_type === 'hour' && r.t_out && !(r.ot > 0) && r.day >= day(-31);
function editOt(id) {
  const l = P.work.filter(canOt), cur = () => l.find((r) => r.id === val(pop.main, 'row')), wait = (r) => r?.claim > 0 && r.ot == null; let ot = 0;
  if (!l.length) return popup({ title: L('Đăng ký tăng ca'), body: `<p>${L('Chưa có ngày nào đăng ký được. Ra ca xong mới đăng ký tăng ca.')}</p>` });
  const first = l.find((r) => r.id === id) || l.find((r) => !r.claim) || l[0];
  const send = async (n) => { const r = cur(), why = picked(pop.main, 'why')[0]; if (n && !why) throw new Error(L('Chọn lý do tăng ca')); await api('PUT', '/my/ot', { id: r.id, ot: n, why }); pop.close(); toast(n ? L('Đã gửi, chờ Quản lý duyệt') : L('Đã bỏ đăng ký tăng ca')); month(); };
  const pop = popup({ title: L('Đăng ký tăng ca'), body: `${select(L('Ngày làm'), 'row', l.map((r) => [r.id, `${dayName(r.day)} · ${r.shift || L('Không xếp ca')} · ${timeOf(r.t_in)}–${timeOf(r.t_out)}`]), first.id)}<div id="otf"></div>` });
  const fill = () => {
    const r = cur(), n = r.claim || Math.min(960, Math.max(60, Math.floor(r.extra / 60) * 60));
    $('#otf', pop.main).innerHTML = `${r.claim > 0 && !wait(r) ? `<p class="err">${L('Quản lý không duyệt {0}. Bạn có thể gửi lại.', oh(r.claim))}</p>` : ''}<p class="lab c">${L('Làm thêm mấy giờ')}</p>${hourBox()}<p class="c mut">${r.extra ? L('Máy chấm công ghi bạn làm thêm {0}', hm(r.extra)) : L('Máy chấm công không ghi giờ làm thêm ngày này')}</p>${chips(L('Lý do'), 'why', P.ot_whys.map((w) => [w, L(w)]), [r.why], 1)}`;
    hourTaps(pop.main, n, (x) => (ot = x), 60); chipTaps(pop.main);
    pop.buttons([...(wait(r) ? [{ label: L('Bỏ đăng ký'), cls: 'bad', act: () => send(0) }] : []), { label: wait(r) ? L('Lưu') : L('Gửi Quản lý'), cls: 'main', act: () => send(ot) }]);
  };
  $('[name=row]', pop.main).onchange = fill; fill();
}
// Tháng, ba số tổng và nút đăng ký tăng ca nằm chung một thanh
const workBar = () => `<div class="stats">${stat(L('Ca chính'), hm(P.pay.reg))}${stat(L('Tăng ca'), oh(P.pay.ot))}${stat(L('Ngày công'), new Set(P.work.map((r) => r.day)).size)}</div>${P.pay.pay_type === 'hour' ? `<button class="btn otb" id="ot">+ ${L('Đăng ký tăng ca')}</button>` : ''}`;
// Mỗi lần vào ca một dòng, tăng ca là dòng riêng ngay bên dưới. Điện thoại xếp lại bằng CSS
function workView() {
  const l = P.work, wait = waiting(), cells = (...c) => c.map((x, i) => `<span class="${['cd', 'cs', 'cp', 'ct', 'cw', 'cz'][i]}">${x}</span>`).join('');
  const tag1 = (t, c) => `<span class="ots pill ${c}">${t}</span>`;
  const row = (r) => {
    const st = otState(r), tap = r.claim > 0 && canOt(r), tag = tap ? 'button' : 'div';
    return `<div class="wrow">${cells(`<b>${week(r.day)} ${r.day.split('-').reverse().join('/')}</b>`, (r.shift ? shiftPill(r.shift, P.shifts) : L('Không xếp ca')) + (r.plan_ot ? `<em class="otg">${L('Tăng ca')}</em>` : '') + (RATE[r.rate] ? ` <span class="mut">· ${L(RATE[r.rate])}</span>` : ''), esc(r.place), `<span class="num">${timeOf(r.t_in)} – ${r.t_out ? timeOf(r.t_out) : '…'}</span>${r.late ? ` <span class="warnt">${L('trễ {0} phút', r.late)}</span>` : ''}`, `<b class="num">${r.t_out ? hm(r.reg) : '–'}</b>`, r.open ? tag1(...clockTag(r)) : r.t_out ? tag1(L('Đã xong'), 'end') : tag1(L('Quên ra ca'), 'bad'))}</div>${st ? `<${tag} class="wrow wot" ${tap ? `data-otr="${esc(r.id)}"` : ''}>${cells('', L('Tăng ca'), '', r.why ? esc(L(r.why)) : '', `<b class="num">${otHours(r)}</b>`, tag1(...st))}</${tag}>` : ''}`;
  };
  return `${wait ? `<p class="wait">${L('{0} ngày chờ Quản lý xem lại, chưa tính đủ giờ.', wait)}</p>` : ''}<div class="days wtab">${l.length ? `<div class="wrow whd">${cells(L('Ngày'), L('Ca'), L('Quán'), L('Giờ vào – ra'), L('Giờ công'), L('Trạng thái'))}</div>${l.map(row).join('')}` : `<div class="empty">${L('Tháng này chưa có công nào')}</div>`}</div>`;
}
function payView(cur) {
  const r = P.pay, wait = waiting();
  return `<div class="inc"><span>${cur ? L('Tạm tính tháng này') : L('Thu nhập trong tháng')}</span><b class="num">${money(r.total)}</b></div>${wait ? `<p class="wait">${L('{0} ngày chờ Quản lý xem lại, chưa tính đủ giờ.', wait)}</p>` : ''}${payLines(r, P.ot_hour)}<p class="mut foot">${L('Chưa tính thuế, bảo hiểm và phụ cấp làm đêm.')} ${L('Có gì chưa đúng thì báo Quản lý.')}</p><div id="myv"></div>`;
}
async function load() {
  const w = W; if (!M) $('#v').innerHTML = `<p class="mut">${L('Đang tải…')}</p>`;
  try { const d = await api('GET', `/my?from=${w}&to=${addDay(w, 6)}`); if (w === W && TB === 'plan') { M = d; document.activeElement?.blur?.(); draw(); } }
  catch (e) { if (TB !== 'plan') return; if (w === W && M) toast(e.message, true); else if (w === W) $('#v').innerHTML = `<p class="err">${esc(e.message)}</p><button class="btn" id="re">${L('Thử lại')}</button>`, $('#re').onclick = load; }
}
function draw() {
  const t = day(), days = Array.from({ length: 7 }, (_, i) => addDay(W, i)), mine = (d) => M.roster.filter((x) => x.day === d), wish = (d) => M.wishes.filter((x) => x.day === d).map((x) => x.shift), hours = M.roster.reduce((n, x) => n + mins(x), 0);
  // Chia đều ca: đếm theo tuần thứ hai tới chủ nhật, kể cả ngày ngoài màn hình
  const max = M.shifts.length > 1 ? M.store.same_max : 0, same = (d, name) => new Set(M.load.filter((x) => x.name === name && monday(x.day) === monday(d)).map((x) => x.day)).size;
  const head = (d, i) => { if (!max || (i && monday(d) !== d)) return ''; const a = monday(d), c = M.shifts.map((s) => [s, same(d, s.name)]), low = c.filter(([, n]) => !n), tot = c.reduce((t, [, n]) => t + n, 0); return `<div class="wkh"><b>${L('Tuần {0}', dm(a) + ' – ' + dm(addDay(a, 6)))}</b><span>${c.map(([s, n]) => `<span class="${n > max ? 'full' : ''}">${esc(s.name.replace(/^Ca (?!\d)/, ''))} <b>${n}/${max}</b></span>`).join('')}</span>${tot > 1 && low.length ? `<em>${L('Chọn thêm {0} để chia đều', low.map(([s]) => esc(s.name)).join(', '))}</em>` : ''}</div>`; };
  // Ca tăng ca Quản lý xếp trước: tô cam và ghi rõ chữ Tăng ca
  const otOf = (d, name) => M.roster.some((x) => x.day === d && x.ot && (!name || x.name === name)), otg = (d, name) => (otOf(d, name) ? `<em class="otg">${L('Tăng ca')}</em>` : '');
  const wo1 = (d) => M.wishes.some((x) => x.shift === 'WO' && x.day !== d && monday(x.day) === monday(d)) || M.marks.some((m) => m.code === 'OFF' && monday(m.day) === monday(d));
  const free = (d) => d > t && d <= addDay(t, AHEAD) && !mine(d).length && !M.marks.some((m) => m.day === d);
  const heldOn = (d, s) => M.all.filter((x) => x.day === d && x.shift === s.id), fullOn = (d, s) => heldOn(d, s).filter((x) => !x.me).length >= s.need, muchOn = (d, s) => max && wish(d)[0] !== s.id && same(d, s.name) >= max;
  // Bảng như Admin. Dấu + là đăng ký ca đó, bấm vào tên mình (viền đậm) để bỏ
  // Ca đã xếp: bấm vào để xin nghỉ, trước giờ vào ca. Trạng thái xin nghỉ hiện ngay trong ô
  const leave = (d) => M.leaves.find((x) => x.day === d && x.status !== 'ok'), ahead = (d) => mine(d).length && Date.parse(`${d}T${mine(d).map((x) => x.t1).sort()[0]}:00+07:00`) > Date.now();
  const offTag = (d) => { const x = leave(d); return x ? `<span class="offt ${x.status === 'wait' ? '' : 'bad'}">${x.status === 'wait' ? L('Xin nghỉ, chờ duyệt') : L('Không duyệt nghỉ')}</span>` : ''; };
  const got1 = (d, text) => `<button class="yes mine" ${ahead(d) ? `data-off="${d}" aria-label="${L('Xin nghỉ {0}', dayName(d))}"` : 'disabled'}><span>${text}${offTag(d)}</span><b>✓</b></button>`;
  const you = (d, ok, text) => ok ? got1(d, text) : (free(d) ? `<button class="ask mine" data-pick="${d}|" aria-label="${L('Bỏ đăng ký {0}', dayName(d))}">${text}<b>×</b></button>` : `<button class="${ok ? 'yes' : 'ask'} mine" disabled>${text}<b>✓</b></button>`);
  const table = () => {
    const extra = M.roster.filter((x) => x.place !== M.store.name || !M.all.some((y) => y.me && y.ok && y.day === x.day && M.shifts.find((s) => s.id === y.shift)?.name === x.name));
    return weekTable(days, M.holidays, [
      ...M.shifts.map((s) => [shiftPill(s.name, s.icon), `${s.t1}–${s.t2}`, (d) => { const h = heldOn(d, s), can1 = free(d) && wish(d)[0] !== s.id, stop = fullOn(d, s) ? L('đủ người') : muchOn(d, s) ? L('đủ {0} ngày', max) : '';
        return cellTop(h.length, s.need, false, !can1 ? '' : stop ? `<span class="stop">${stop}</span>` : plusBtn(`${d}|${s.id}`, L('Đăng ký {0} {1}', s.name, dayName(d)))) + h.map((x) => (x.me ? you(d, x.ok, L('Bạn') + (x.ok ? otg(d, s.name) : '')) : `<button class="${x.ok ? 'yes' : 'ask'}" disabled>${esc(x.name)}</button>`)).join(''); }]),
      ...(extra.length ? [[L('Ca khác của bạn'), '', (d) => extra.filter((x) => x.day === d).map((x) => got1(d, `${esc(x.name)}<br>${x.t1}–${x.t2}${x.place !== M.store.name ? ' · ' + esc(x.place) : ''}${x.ot ? `<em class="otg">${L('Tăng ca')}</em>` : ''}`)).join('')]] : []),
      [L('Bạn nghỉ'), '', (d) => { const mark = M.marks.find((m) => m.day === d)?.code; return mark ? `<span class="busy">${L(CODE[mark])}</span>` : !free(d) ? '' : wish(d)[0] === 'WO' ? `<button class="wo mine" data-pick="${d}|" aria-label="${L('Bỏ xin off {0}', dayName(d))}">${L('Off tuần · chờ duyệt')}<b>×</b></button>` : wish(d)[0] === 'OFF' ? `<button class="busy mine" data-pick="${d}|" aria-label="${L('Bỏ báo nghỉ {0}', dayName(d))}">${L('Không làm được')}<b>×</b></button>` : `<div class="chd"><span></span>${plusBtn(d + '|?', L('Báo nghỉ {0}', dayName(d)))}</div>`; }],
    ]);
  };
  const row = (d) => {
    const l = mine(d), mark = M.marks.find((m) => m.day === d)?.code, fest = M.holidays.find((h) => h.day === d)?.name, on = wish(d);
    // Mỗi ngày một dòng: ca của mình, bên dưới là ai đang giữ chỗ ở từng ca. Ca đủ người thì không chọn được nữa
    const now = on[0] || '', held = (s) => heldOn(d, s), full = (s) => fullOn(d, s), much = (s) => muchOn(d, s);
    const body = l.length ? `<button class="got" ${ahead(d) ? `data-off="${d}"` : 'disabled'}>${l.map((x) => `<span><b>${esc(x.name)}</b> ${x.t1}–${x.t2} ✓${x.place !== M.store.name ? ' · ' + esc(x.place) : ''}${x.ot ? `<em class="otg">${L('Tăng ca')}</em>` : ''}</span>`).join('')}${offTag(d)}</button>`
      : mark ? `<span class="mut">${L(CODE[mark])}</span>`
        : free(d) ? `<select class="${now === 'OFF' ? 'no' : now ? 'ask' : ''}" data-d="${d}" aria-label="${week(d)} ${dm(d)}">${[['', L('Chọn ca')], ...M.shifts.map((s) => [s.id, `${s.name} ${s.t1}–${s.t2}${full(s) ? ' · ' + L('đủ người') : much(s) ? ' · ' + L('đủ {0} ngày', max) : ''}`, (full(s) || much(s)) && now !== s.id]), ['OFF', L('Không làm được')], ['WO', L('Xin off tuần (chờ duyệt)'), wo1(d) && now !== 'WO']].map(([k, t, shut]) => `<option value="${esc(k)}" ${k === now ? 'selected' : ''} ${shut ? 'disabled' : ''}>${esc(t)}</option>`).join('')}</select>`
          : `<span class="mut">${L('Không có ca')}</span>`;
    const plan = d < t ? '' : M.shifts.map((s) => { const h = held(s); return `<p class="${full(s) ? 'full' : ''}"><span class="pi-${esc(s.icon)}">${sunIcon(s.icon)}${esc(s.name.replace(/^Ca (?!\d)/, ''))} <b>${h.length}/${s.need}</b></span><span>${h.map((x) => `<span>${x.me ? `<u>${L('Bạn')}</u>` : esc(x.name)}${x.ok ? '\u00a0✓' : ''}</span>`).join('') || `<i>${L('chưa có ai')}</i>`}</span></p>`; }).join('');
    return `<div class="dayr ${d === t ? 'now' : ''}"><div class="dd"><b>${d === t ? L('Hôm nay') : week(d)}</b> <span>${dm(d)}</span>${fest ? `<em>${esc(fest)}</em>` : ''}</div><div class="db">${body}${plan ? `<div class="plan">${plan}</div>` : ''}</div></div>`;
  };
  $('#v').innerHTML = `<div class="wkn"><button class="btn" id="pv" aria-label="${L('Tuần trước')}">‹</button><div><b>${dm(W)} – ${dm(addDay(W, 6))}</b><span class="mut">${W === monday(t) ? L('Tuần này') : ''}</span></div><button class="btn" id="nx" aria-label="${L('Tuần sau')}" ${addDay(W, 7) > addDay(t, AHEAD) ? 'disabled' : ''}>›</button>${W === monday(t) ? '' : `<button class="btn tdb" id="td">${L('Tuần này')}</button>`}</div>
    <p class="sumr"><b>${esc(M.store.name)}</b> · ${M.roster.length ? L('{0} ca đã xếp, {1}', M.roster.length, hm(hours)) : L('Chưa có ca nào được xếp')}</p>
    ${days.some(free) ? `<p class="mut">${M.shifts.length ? (wideMe.matches ? L('Bấm dấu + để đăng ký ca còn chỗ, bấm vào tên mình để bỏ. Xanh dương là bạn, có dấu ✓ là Quản lý đã xếp. Người khác: xanh lá là đã xếp, vàng là đang chờ.') + ' ' + L('Bấm vào ca đã xếp để xin nghỉ.') : L('Chọn ca còn chỗ cho từng ngày. Xanh dương là ca của bạn, dấu ✓ là Quản lý đã xếp.') + ' ' + L('Bấm vào ca đã xếp để xin nghỉ.')) + (max ? ' ' + L('Mỗi tuần tối đa {0} ngày cùng một ca.', max) : '') : L('Cửa hàng chưa có ca nào, nhờ Quản lý thêm.')}</p>` : ''}${wideMe.matches ? `${max ? `<div class="wks">${days.map(head).join('')}</div>` : ''}${table()}` : `<div class="days">${days.map((d, i) => head(d, i) + row(d)).join('')}</div>`}`;
  $('#pv').onclick = () => go(-7); $('#nx').onclick = () => go(7);
  if ($('#td')) $('#td').onclick = () => { W = monday(day()); M = null; load(); };
  document.querySelectorAll('[data-off]').forEach((b) => (b.onclick = () => {
    const d = b.dataset.off, x = leave(d), wait = x?.status === 'wait';
    const send = async (why) => { if (why === undefined) throw new Error(L('Chọn lý do xin nghỉ')); await api('PUT', '/my/leave', { day: d, why }); pop.close(); toast(why ? L('Đã gửi, chờ Quản lý duyệt') : L('Đã bỏ yêu cầu nghỉ')); load(); };
    const pop = popup({ title: L('Xin nghỉ {0}', dayName(d)), body: `<p>${mine(d).map((s) => `${shiftPill(s.name, M.shifts)} ${s.t1}–${s.t2}${s.place !== M.store.name ? ' · ' + esc(s.place) : ''}`).join('<br>')}</p>${x && !wait ? `<p class="err">${L('Quản lý không duyệt yêu cầu trước. Bạn có thể gửi lại.')}</p>` : ''}${chips(L('Lý do'), 'why', M.off_whys.map((w) => [w, L(w)]), [x?.why], 1)}<p class="mut">${L('Bạn vẫn giữ ca này cho tới khi Quản lý duyệt.')}</p>`, buttons: [
      ...(wait ? [{ label: L('Bỏ yêu cầu'), cls: 'bad', act: () => send('') }] : []), { label: wait ? L('Lưu') : L('Gửi Quản lý'), cls: 'main', act: () => send(picked(pop.main, 'why')[0]) }] });
    chipTaps(pop.main);
  }));
  const pick = async (b, d, shift) => { if (shift === '?') { const v = await pickAt(b, [{ v: 'OFF', label: L('Không làm được') }, { v: 'WO', label: L('Xin off tuần'), sub: wo1(d) ? L('Tuần này đã chọn ngày off') : L('Mỗi tuần một ngày, Quản lý duyệt'), off: wo1(d) }]); if (!v) return; shift = v; } const w = W; b.disabled = true; try { await api('PUT', '/my', { day: d, shift }); } catch (e) { toast(e.message, true); } if (w === W) load(); }; // tải lại để thấy đúng ai vừa đăng ký
  document.querySelectorAll('select[data-d]').forEach((b) => (b.onchange = () => pick(b, b.dataset.d, b.value)));
  document.querySelectorAll('[data-plus], [data-pick]').forEach((b) => (b.onclick = () => pick(b, ...(b.dataset.plus || b.dataset.pick).split('|'))));
}
const go = (n) => { W = addDay(W, n); M = null; load(); scrollTo(0, 0); };

// ---- Thông báo của Quản lý: lễ, Tết, lịch nghỉ và các tin khác, có thể kèm ảnh hoặc PDF ----
const when = (t) => new Date(t + 7 * 36e5).toISOString().replace(/^(\d+)-(\d+)-(\d+)T(\d+:\d+).*/, '$4 · $3/$2/$1');
const kb = (n) => (n > 1e6 ? (n / 1e6).toFixed(1).replace('.', ',') + ' MB' : Math.max(1, Math.round(n / 1e3)) + ' KB');
const setNN = (n) => { NN = n; inboxBadge(); if (TB === 'home' && HM) drawHome(); };
const unread = () => Promise.all([api('GET', '/notices').then((d) => { N = d; setNN(d.unread); if (INB.pop) inboxDraw(); }), api('GET', '/scores/my').then((d) => { R = d; setRN(d.rows.filter((r) => r.st === 'new').length); if (TB === 'rate') drawRate(); })]).catch((e) => console.warn('notices', e));
const setRN = (n) => { RN = n; const b = $('#rn'); if (b) { b.hidden = !n; b.textContent = n || ''; } };
// Máy nhận thông báo đẩy tự hỏi lại tiêu đề, nên cần phiên đăng nhập. Chỉ cất trong máy này
const keepToken = () => { try { const s = store.get('session'); if (s?.token && 'caches' in window) caches.open('gam-me').then((c) => c.put('/me-token', new Response(JSON.stringify({ token: s.token, en: LANG === 'en' })))); } catch {} };
const IOS = /iPhone|iPad|iPod/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1), canPush = () => 'serviceWorker' in navigator && 'PushManager' in window && 'Notification' in window;
async function bellOn() {
  if ((await Notification.requestPermission()) !== 'granted') throw new Error(L('Bạn chưa cho phép thông báo. Mở cài đặt trình duyệt để cho phép.'));
  const sw = await navigator.serviceWorker.register('/sw.js', { updateViaCache: 'none' }); await navigator.serviceWorker.ready;
  const raw = Uint8Array.from(atob(N.key.replace(/-/g, '+').replace(/_/g, '/')), (c) => c.charCodeAt(0));
  const sub = (await sw.pushManager.getSubscription()) || (await sw.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: raw }));
  keepToken(); await api('POST', '/mypush', { endpoint: sub.endpoint }); store.set('bell', 1);
}
const bellBox = () => {
  if (canPush() && Notification.permission === 'granted' && store.get('bell')) return `<p class="mut nbell">${L('Máy này sẽ nhận thông báo khi Quản lý gửi tin mới.')}</p>`;
  if (canPush() && Notification.permission !== 'denied') return `<div class="nbox"><p>${L('Bật thông báo để nhận tin ngay cả khi không mở app.')}</p><button class="btn main" id="bell">${L('Bật thông báo')}</button></div>`;
  if (IOS && !navigator.standalone) return `<div class="nbox"><p>${L('Trên iPhone, iPad: bấm nút Chia sẻ, chọn Thêm vào Màn hình chính, mở app từ biểu tượng đó rồi bật thông báo.')}</p></div>`;
  return '';
};
function drawNews(box) {
  const l = N?.rows || [], html = `<header class="ch">${CHBACK()}<span class="av sysav">${CHAT_SVG}</span><span><b>${L('Thông báo')}</b><small>${L('Quản lý gửi mọi người')}</small></span></header><div class="cm nws" data-th="news">${bellBox()}<div class="nlist">${l.length ? l.map((n) => `<article class="note ${n.read ? '' : 'new'}"><header><b>${esc(n.title)}</b>${n.read ? '' : `<em class="nnew">${L('Mới')}</em>`}</header><p class="mut">${when(n.at)}${n.by ? ' · ' + esc(n.by) : ''}</p>${n.body ? `<p class="nbody">${esc(n.body)}</p>` : ''}${n.file_name ? `<button class="btn nfile" data-nf="${esc(n.id)}">📎 ${esc(n.file_name)} <span class="mut">${kb(n.file_size)}</span></button>` : ''}</article>`).join('') : `<p class="mut">${L('Chưa có thông báo nào')}</p>`}</div></div>`;
  if (box.news === html && $('.nws', box)) return; box.news = html; box.innerHTML = html;
  if ($('#bell')) $('#bell').onclick = async (e) => { e.target.disabled = true; try { await bellOn(); toast(L('Đã bật thông báo')); } catch (x) { toast(x.message, true); } box.news = ''; drawNews(box); };
  document.querySelectorAll('[data-nf]').forEach((b) => (b.onclick = () => openFile(b.dataset.nf, b)));
  const fresh = l.filter((n) => !n.read); if (fresh.length) { fresh.forEach((n) => { n.read = true; api('PUT', '/notices/' + n.id).catch(() => {}); }); setNN(0); }
}
// Tải file đính kèm rồi mở trong tab mới (ảnh, PDF xem được ngay trên điện thoại)
async function openFile(nid, b, path = '/nfile/') {
  const w = window.open('', '_blank'); if (b) b.disabled = true;
  try { const f = await api('GET', path + nid), bin = Uint8Array.from(atob(f.data), (c) => c.charCodeAt(0)), url = URL.createObjectURL(new Blob([bin], { type: f.type })); if (w) w.location = url; else { const a = document.createElement('a'); a.href = url; a.download = f.name; a.click(); } }
  catch (e) { w?.close(); toast(e.message, true); } finally { if (b) b.disabled = false; }
}
// ---- Đơn từ: đi trễ, về sớm, quên chấm công. Xin nghỉ cả ngày thì vào Lịch ca ----
const KIND = { late: 'Đi trễ', early: 'Về sớm', miss: 'Quên chấm công', leave: 'Xin nghỉ phép' }, AST = { wait: ['Chờ duyệt', 'wait'], ok: ['Đã duyệt', 'ok'], no: ['Không duyệt', 'bad'] };
const askText = (a) => (a.kind === 'leave' ? (a.day2 && a.day2 !== a.day ? L('Đến {0}', a.day2.split('-').reverse().join('/')) : L('Một ngày')) : a.kind === 'late' ? L('Đến lúc {0}', a.t) : a.kind === 'early' ? L('Về lúc {0}', a.t) : [a.t ? L('Vào {0}', a.t) : '', a.t2 ? L('Ra {0}', a.t2) : ''].filter(Boolean).join(' · '));
async function asks() {
  if (A) drawAsks(); else $('#v').innerHTML = `<p class="mut">${L('Đang tải…')}</p>`;
  try { A = await api('GET', '/asks/my'); if (TB === 'ask') drawAsks(); } catch (e) { if (!A) $('#v').innerHTML = `<p class="err">${esc(e.message)}</p>`; }
}
function drawAsks() {
  const lv = A.leave, left = Math.max(0, lv.days - lv.used), tag = (s) => `<span class="ots pill ${AST[s][1]}">${L(AST[s][0])}</span>`;
  $('#v').innerHTML = `<div class="stats">${stat(L('Phép năm {0}', A.year), String(lv.days).replace('.', ','))}${stat(L('Đã dùng'), String(lv.used))}${stat(L('Còn lại'), String(left).replace('.', ','))}</div>
    <button class="btn main otb" id="newask">+ ${L('Gửi yêu cầu')}</button><p class="mut">${L('Xin nghỉ phép, đi trễ, về sớm, quên chấm công. Gửi kèm ảnh hoặc file nếu cần. Quản lý duyệt phép năm thì trừ vào số ngày còn lại.')}</p>
    <div class="days wtab alist">${A.rows.length ? A.rows.map((a) => `<${a.status === 'wait' ? 'button' : 'div'} class="wrow arow" ${a.status === 'wait' ? `data-ak="${esc(a.id)}"` : ''}><span><b>${L(KIND[a.kind])}</b> · ${a.day.split('-').reverse().join('/')}<br><span class="mut">${esc(askText(a))}${a.why ? ' · ' + esc(a.why) : ''}${a.file_name ? ' · 📎 ' + esc(a.file_name) : ''}${a.note ? ' · ' + L('Quản lý: {0}', esc(a.note)) : ''}</span></span><span class="cw">${tag(a.status)}</span></${a.status === 'wait' ? 'button' : 'div'}>`).join('') : `<p class="mut wrow">${L('Chưa gửi yêu cầu nào')}</p>`}</div>`;
  $('#newask').onclick = () => askPop();
  document.querySelectorAll('[data-ak]').forEach((b) => (b.onclick = () => { const a = A.rows.find((x) => x.id === b.dataset.ak), pop = popup({ title: L(KIND[a.kind]) + ' · ' + a.day.split('-').reverse().join('/'), body: `<p>${esc(askText(a))}</p><p class="mut">${esc(a.why)}</p>${a.file_name ? `<button class="btn" data-af="${esc(a.id)}">📎 ${esc(a.file_name)}</button>` : ''}`, buttons: [{ label: L('Bỏ yêu cầu'), cls: 'bad', act: async () => { await api('DELETE', '/asks/' + a.id); pop.close(); toast(L('Đã bỏ yêu cầu')); asks(); } }, { label: L('Đóng'), act: () => pop.close() }] }); if ($('[data-af]', pop.main)) $('[data-af]', pop.main).onclick = (e) => openFile(a.id, e.currentTarget, '/afile/'); }));
}
function askPop() {
  const tm = (label, n) => `<label class="f"><span>${label}</span><input type="time" name="${n}"></label>`;
  const pop = popup({ title: L('Gửi yêu cầu'), body: `${chips(L('Loại yêu cầu'), 'kind', Object.entries(KIND).map(([k, t]) => [k, L(t)]), ['late'], 1)}<label class="f"><span>${L('Ngày')}</span><input type="date" name="day" value="${day()}" min="${day(-31)}" max="${day(90)}"></label>
    <label class="f" data-k="leave" hidden><span>${L('Đến ngày (nghỉ nhiều ngày)')}</span><input type="date" name="day2" min="${day()}" max="${day(120)}"></label><div data-k="late">${tm(L('Giờ đến dự kiến'), 'tl')}</div><div data-k="early" hidden>${tm(L('Giờ về'), 'te')}</div><div data-k="miss" hidden class="two">${tm(L('Giờ vào'), 'ti')}${tm(L('Giờ ra'), 'to')}</div><p class="mut" data-k="miss" hidden>${L('Chỉ nhập giờ bị quên. Quản lý duyệt thì giờ công tự sửa.')}</p>
    <label class="f"><span>${L('Lý do')}</span><textarea name="why" rows="3" maxlength="200"></textarea></label><label class="f"><span>${L('Ảnh hoặc file đính kèm (tối đa 1,5 MB)')}</span><input type="file" name="file" accept="image/png,image/jpeg,image/webp,application/pdf"></label>`,
    buttons: [{ label: L('Huỷ'), act: () => pop.close() }, { label: L('Gửi Quản lý'), cls: 'main', act: async () => {
      const m = pop.main, k = picked(m, 'kind')[0], why = val(m, 'why'); if (!why) throw new Error(L('Nhập lý do'));
      const d = { kind: k, day: val(m, 'day'), why, file, ...(k === 'leave' ? { day2: val(m, 'day2') || val(m, 'day') } : k === 'late' ? { t: val(m, 'tl') } : k === 'early' ? { t: val(m, 'te') } : { t: val(m, 'ti'), t2: val(m, 'to') }) };
      if (k === 'leave' && d.day2 < d.day) throw new Error(L('Ngày kết thúc phải sau ngày bắt đầu'));
      if (!['miss', 'leave'].includes(k) && !d.t) throw new Error(L('Nhập giờ')); if (k === 'miss' && !d.t && !d.t2) throw new Error(L('Nhập giờ vào hoặc giờ ra'));
      await api('POST', '/asks', d); pop.close(); toast(L('Đã gửi, chờ Quản lý duyệt')); asks(); } }] });
  chipTaps(pop.main, () => { const k = picked(pop.main, 'kind')[0]; pop.main.querySelectorAll('[data-k]').forEach((x) => (x.hidden = x.dataset.k !== k)); });
  let file = null; $('[name=file]', pop.main).onchange = (e) => { const f = e.target.files[0]; file = null; if (!f) return; if (f.size > 1.5e6) { toast(L('File tối đa 1,5 MB'), true); e.target.value = ''; return; } const r = new FileReader(); r.onload = () => { file = { name: f.name, type: f.type, data: String(r.result).split(',')[1] }; }; r.readAsDataURL(f); };
}
// ---- Đánh giá: 100 điểm đầu tháng, khen thưởng +10, nhắc nhở -20. Nhân viên chấp nhận hoặc khiếu nại, Quản lý xét ----
const RST = { new: ['Chờ phản hồi', 'wait'], ok: ['Đã chấp nhận', 'ok'], appeal: ['Đang khiếu nại', 'wait'], kept: ['Khiếu nại không được duyệt', 'bad'], void: ['Khiếu nại được duyệt, đã bỏ', 'ok'] };
async function rate() { if (R) drawRate(); else $('#v').innerHTML = `<p class="mut">${L('Đang tải…')}</p>`; try { R = await api('GET', '/scores/my'); setRN(R.rows.filter((r) => r.st === 'new').length); if (TB === 'rate') drawRate(); } catch (e) { if (!R) $('#v').innerHTML = `<p class="err">${esc(e.message)}</p>`; } }
function drawRate() {
  const when = (t) => new Date(t + 7 * 36e5).toISOString().replace(/^(\d+)-(\d+)-(\d+)T(\d+:\d+).*/, '$3/$2 $4');
  $('#v').innerHTML = `<div class="stats">${stat(L('Điểm {0}', moText(R.month)), String(R.score))}${stat(L('Khen thưởng'), String(R.rows.filter((r) => r.kind === 'praise' && r.st !== 'void').length))}${stat(L('Nhắc nhở'), String(R.rows.filter((r) => r.kind === 'warn' && r.st !== 'void').length))}</div>
    <p class="mut">${L('Đầu tháng 100 điểm. Khen thưởng +10, nhắc nhở −20, tối đa 200, tối thiểu 0. Không đồng ý thì bấm Khiếu nại, Quản lý sẽ xem.')}</p>
    <div class="days wtab alist">${R.rows.length ? R.rows.map((r) => `<div class="wrow arow ${r.st === 'void' ? 'off' : ''}"><span><b class="${r.kind === 'praise' ? 'ok' : 'bad'}">${r.kind === 'praise' ? L('Khen thưởng +10') : L('Nhắc nhở −20')}</b> · ${when(r.at)}${r.by ? ' · ' + esc(r.by) : ''}<br><span class="mut">${esc(r.note)}</span>${r.appeal ? `<br><span class="mut">${L('Khiếu nại')}: ${esc(r.appeal)}</span>` : ''}${r.verdict_note ? `<br><span class="mut">${L('Quản lý: {0}', esc(r.verdict_note))}</span>` : ''}</span><span class="cw">${r.st === 'new' ? `<button class="btn sm" data-ap="${esc(r.id)}">${L('Khiếu nại')}</button><button class="btn sm main" data-ok="${esc(r.id)}">${L('Chấp nhận')}</button>` : `<span class="ots pill ${RST[r.st][1]}">${L(RST[r.st][0])}</span>`}</span></div>`).join('') : `<p class="mut wrow">${L('Tháng này chưa có đánh giá nào')}</p>`}</div>`;
  document.querySelectorAll('[data-ok]').forEach((b) => (b.onclick = async () => { b.disabled = true; try { await api('POST', '/scores/' + b.dataset.ok, {}); toast(L('Đã chấp nhận')); rate(); } catch (e) { toast(e.message, true); b.disabled = false; } }));
  document.querySelectorAll('[data-ap]').forEach((b) => (b.onclick = () => { const pop = popup({ title: L('Khiếu nại'), body: `<label class="f"><span>${L('Nội dung khiếu nại')}</span><textarea name="appeal" rows="4" maxlength="500"></textarea></label>`, buttons: [{ label: L('Huỷ'), act: () => pop.close() }, { label: L('Gửi khiếu nại'), cls: 'main', act: async () => { const t = val(pop.main, 'appeal'); if (!t) throw new Error(L('Nhập nội dung khiếu nại')); await api('POST', '/scores/' + b.dataset.ap, { appeal: t }); pop.close(); toast(L('Đã gửi, chờ Quản lý xem')); rate(); } }] }); }));
}
(() => {
  const s = store.get('session'); user = s?.user; if (!user || !spacesFor(user).includes('me')) return goTo('');
  W = monday(day()); MO = day().slice(0, 7); TB = addr().split('/')[1]; const toNews = TB === 'news'; if (!TABS().some(([k]) => k === TB)) TB = TABS()[0][0]; shell(); open(); if (toNews) inboxOpen('news'); wideMe.onchange = () => { if (TB === 'plan' && M) draw(); };
  // Người khác đăng ký thì thấy ngay, trừ lúc đang mở danh sách chọn
  const again = () => { if (!document.hidden && document.activeElement?.tagName !== 'SELECT' && !document.querySelector('dialog[open]')) { unread(); if (TB === 'plan') load(); else if (TB === 'work' || TB === 'pay') month(); else if (TB === 'home') home1();; } };
  unread(); keepToken();
  document.addEventListener('visibilitychange', again); setInterval(again, 20000);
})();
