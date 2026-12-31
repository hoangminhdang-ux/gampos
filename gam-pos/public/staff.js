// Admin › Nhân viên: đội ngũ, lương, vai trò. Admin › Ca làm: lịch ca, đăng ký, chấm công, các ca
let RV = 'shift', ST = '', WW = null, WK = null, MO = null, RM = null, RS = null, BR = '';
const isTill = (s) => s.role === 'cashier'; // tài khoản chung của máy thu ngân, không phải người
const team = () => D.staff.filter((s) => s.role !== 'owner' && !isTill(s) && s.active);
const weekBar = () => `<div class="bar wrapb"><button class="btn sm" id="pv" aria-label="${L('Tuần trước')}">‹</button><span class="wk">${WK.slice(8)}/${WK.slice(5, 7)} – ${addDay(WK, 6).slice(8)}/${addDay(WK, 6).slice(5, 7)}</span><button class="btn sm" id="nx" aria-label="${L('Tuần sau')}">›</button></div>`;
const weekNav = (f) => { $('#pv').onclick = () => { WK = addDay(WK, -7); f(); }; $('#nx').onclick = () => { WK = addDay(WK, 7); f(); }; };

const vShift = () => draw();
// Số người-ngày đã đăng ký mà chưa xếp, trên tab Lịch ca
const countWish = () => api('GET', `/wishes?from=${day()}&to=${day(40)}`).then(({ wishes }) => { const b = $('#wn'), n = new Set(wishes.filter((w) => w.open && w.shift !== 'OFF' && inCo(byId(D.staff, w.uid))).map((w) => w.uid + w.day)).size; if (b) { b.hidden = !n; b.textContent = n; } }).catch(() => {});
// Số đăng ký tăng ca đang chờ duyệt, trên tab Tăng ca
const otWait = (r) => r.claim > 0 && r.ot == null, otMine = (r) => inCo(byId(D.staff, r.uid)) || inCo(byId(D.stores, r.store));
const countOt = () => api('GET', '/ot?month=' + day().slice(0, 7)).then(({ rows }) => { const b = $('#on'), n = rows.filter((r) => otWait(r) && otMine(r)).length; if (b) { b.hidden = !n; b.textContent = n; } }).catch(() => {});
// Tải dữ liệu rồi vẽ; đổi tab hay đổi tuần giữa chừng thì bỏ kết quả cũ
async function into(path, draw) {
  const at = () => ST + WK + WW + MO + RM + RS + SH + coOf(), mark = at(), old = $('#sv');
  if (!old.innerHTML) old.innerHTML = `<p class="mut">${L('Đang tải…')}</p>`;
  try { const d = await Promise.all([path].flat().map(get)); if (mark === at() && $('#sv') === old) draw(...d); } catch (e) { old.innerHTML = `<p class="err">${esc(e.message)}</p>`; }
}

Object.assign(EN, { '{0} công ty, tính {1}': '{0} companies, {1} here', 'Tick mục nào thì người giữ vai trò thấy mục đó trong Admin. Thiết lập chỉ Quản lý thấy. Bấm tên vai trò để sửa quyền chi tiết (hoàn tiền, giá vốn, kho…).': 'Tick a section and people with that role see it in Admin. Settings is for Managers only. Click a role name to edit detailed permissions (refunds, costs, stock…).', 'Cửa hàng chính': 'Home store', 'Văn phòng, không cố định': 'Office, no fixed store', 'Chọn ít nhất một công ty': 'Pick at least one company', 'Trả theo': 'Paid by', 'Giờ ': 'Hour', 'Tháng ': 'Month', 'Từ ngày': 'From date', 'Đang làm': 'Active', 'Đã nghỉ': 'Left', 'Mức lương': 'Pay rate', 'Số người': 'People', 'Vào': 'In', 'Ra': 'Out', 'Trễ': 'Late', 'Làm': 'Worked', 'Xin': 'Asked', 'Máy ghi': 'Recorded', 'Người duyệt': 'Handled by', 'Giờ làm ': 'Worked', 'Lương chính': 'Base pay', 'Tiền OT': 'OT pay', 'Nghỉ, lễ': 'Leave, holiday', 'Thưởng, phạt ': 'Bonus', 'Cần': 'Staff needed', 'Đều ca: tối đa {0} ngày': 'Balance: max {0} days', 'Đều ca: tắt': 'Balance: off', '{0} phút': '{0} min', 'Trong ca': 'On shift' });
const shopOf = (i) => byId(D.stores, i)?.name || '';
// Nơi làm: cửa hàng, hoặc công ty nếu là văn phòng
const placeOf = (s) => shopOf(s.store) || (s.role === 'owner' ? '' : coNames(s) || L('Mọi công ty'));
// ---- Đội ngũ ----
const dm = (d) => (d ? d.split("-").reverse().slice(0, 2).join("/") : "");
const trialOver = (s) => !s.official && !!s.trial_till && s.trial_till <= day(); // hết hạn thử việc, chưa xác nhận chính thức
const posOf = (s) => (s.role === 'owner' || isTill(s) ? '' : s.official ? L('Chính thức') : s.trial_till ? L('Thử việc tới {0}', dm(s.trial_till)) : L('Thử việc'));
const payText = (s) => (s.pay && s.role !== 'owner' && !isTill(s) ? money(s.pay) + (s.pay_type === 'month' ? L('/tháng') : L('/giờ')) : '');
// Ô cửa hàng theo người: số người, chính thức, thử việc
const teamBox = () => { const box = (id, name, l) => { const n = l.filter((x) => x.official).length; return { id, name, big: L('{0} người', l.length), lines: [[L('Chính thức'), '', n], [L('Thử việc'), '', l.length - n]] }; }, all = team().filter(inCo); return storeBox(withTotal(box('', L('Tổng'), all), myStores().map((s) => box(s.id, s.name, all.filter((x) => x.store === s.id))))); };
let TS = 'on', TR = '', TP = '', TQ = ''; // Đội ngũ: trạng thái, vai trò, vị trí đang lọc, chữ đang tìm
function vTeam() {
  pickedStore();
  acts(['n', L('Thêm nhân viên')]);
  const show = (s) => atStore(s) && (TS === 'all' || (TS === 'off') === !s.active) && (!TR || s.role === TR) && (!TP || (TP === 'till' ? isTill(s) : s.role !== 'owner' && !isTill(s) && (TP === 'on') === !!s.official)) && hit(`${s.name} ${L(s.role_name || byId(D.roles, s.role)?.name || "")} ${placeOf(s)}`, TQ); // lọc theo trạng thái (mặc định Đang làm), vai trò, vị trí; tìm theo tên, vai trò, cửa hàng
  const roles = [['', L('Mọi vai trò')], ['owner', L('Quản lý')], ...D.roles.map((r) => [r.id, L(r.name)])];
  const tbl = () => grid([[L('Nhân viên'), 'k'], [L('Vai trò'), ''], [L('Vị trí'), ''], [L('Cửa hàng '), ''], [L('Từ ngày'), 'lo num'], ...(can(user, 'pay') ? [[L('Mức lương'), 'lo num']] : []), [L('Trạng thái'), 'v']], D.staff.filter(show).map((s) => ({ attr: `data-s="${esc(s.id)}"`, off: !s.active, c: [`<span class="who">${isTill(s) ? '' : avatar(s.name, s.av, 'sm')}${esc(s.name)}</span>`, roleTag(s), esc(posOf(s)) + (s.active && trialOver(s) ? ' ' + pill(L('Hết thử việc'), 'warn') : ''), esc(placeOf(s)), s.since ? s.since.split('-').reverse().join('/') : '', ...(can(user, 'pay') ? [esc(payText(s))] : []), s.active ? pill(L('Đang làm'), 'ok') : pill(L('Đã nghỉ'))] })), TQ || TR || TP ? L('Không có ai khớp') : undefined);
  $('#sv').innerHTML = `${topBar(`${select(L('Vai trò'), 'tr', roles, TR)}${select(L('Vị trí'), 'tp', [['', L('Mọi vị trí')], ['try', L('Thử việc')], ['on', L('Chính thức')], ['till', L('Máy thu ngân')]], TP)}${select(L('Trạng thái'), 'ts', [['on', L('Đang làm')], ['off', L('Đã nghỉ')], ['all', L('Tất cả')]], TS)}${findBox('tq', L('Tìm nhân viên'), L('Tên, vai trò, cửa hàng'), TQ, 'g')}`)}${teamBox()}<div id="tml">${tbl()}</div>`;
  const wire = () => document.querySelectorAll('[data-s]').forEach((b) => (b.onclick = () => editStaff(byId(D.staff, b.dataset.s))));
  boxClick(vTeam); $('#n').onclick = () => editStaff(); $('[name=ts]').onchange = (e) => { TS = e.target.value; vTeam(); }; $('[name=tr]').onchange = (e) => { TR = e.target.value; vTeam(); }; $('[name=tp]').onchange = (e) => { TP = e.target.value; vTeam(); };
  $('#tq').oninput = (e) => { TQ = e.target.value; $('#tml').innerHTML = tbl(); wire(); }; wire();
}
function editStaff(s) {
  const own = s?.role === 'owner';
  if (own && !user.super && s.id !== user.id) return toast(L('Chỉ Chủ mới sửa được tài khoản Quản lý khác.'), true);
  const roles = own ? [['owner', L('Quản lý')]] : [...D.roles.filter((r) => user.role === 'owner' || r.id === s?.role || r.perms.every((p) => p === 'sell' || (can(user, p) && p !== 'staff' && p !== 'pay'))).map((r) => [r.id, L(r.name)]), ...(user.super ? [['owner', L('Quản lý')]] : [])]; // chỉ Chủ mới tạo được Quản lý khác
  const money1 = can(user, 'pay') && !own;
  // Công ty trước, rồi tới cửa hàng của công ty đó. Bỏ trống cửa hàng là văn phòng.
  // Công ty: chọn một hoặc nhiều (chỉ trong các công ty mình quản lý). Cửa hàng chính lấy trong các công ty đã chọn
  const coList = D.cos.filter((c) => !myCos().length || myCos().includes(c.id)), cos0 = s ? cosOf(s) : [coOf() || coList[0]?.id].filter(Boolean);
  const shopList = (cos) => [...(user.role !== 'owner' && user.store ? [] : [['', L('Văn phòng, không cố định')]]), ...D.stores.filter((x) => cos.includes(x.company) && (user.role === 'owner' || !user.store || x.id === user.store)).map((x) => [x.id, x.name])];
  const save = async (active) => {
    const m = pop.main, r = await api('PUT', '/staff/' + (s?.id || uid()), { name: val(m, 'name'), role: val(m, 'role'), ...(own || val(m, 'role') === 'owner' ? {} : { store: val(m, 'store'), companies: picked(m, 'cos') }), active, ...(photo() === undefined ? {} : { photo: photo() }), ...(money1 ? { since: val(m, 'pos') ? val(m, 'since') || day() : '', trial_till: val(m, 'pos') ? '' : val(m, 'trial_till') || '', payco: $('[name=payco]', m) ? val(m, 'payco') : '' } : {}) });
    pop.close(); r.out && s.id === user.id ? logout() : reload();
  };
  const pop = popup({ title: s ? L('Sửa nhân viên') : L('Thêm nhân viên'), body: fg(`${s && isTill(s) ? '' : picBox(L('Ảnh đại diện'), L('Nhân viên tự đổi được trong menu tên của mình'))}${field(L('Tên'), 'name', s?.name)}${select(L('Vai trò'), 'role', roles, s?.role || 'store')}${own ? '' : `<div class="cosb">${chips(L('Công ty'), 'cos', coList.map((c) => [c.id, c.name]), cos0)}${select(L('Cửa hàng chính'), 'store', shopList(cos0), s ? s.store : shopList(cos0).at(-1)?.[0] ?? '')}</div>`}${money1 && s && !s.store && !own && s.role !== 'owner' && coList.length > 1 ? select(L('Công ty trả lương'), 'payco', [['', L('Theo công ty ở trên')], ...coList.map((c) => [c.id, c.name])], s.payco || '') : ''}${money1 ? `<div class="fg posb">${select(L('Vị trí'), 'pos', [['', L('Thử việc')], ['1', L('Chính thức')]], s?.since ? '1' : '')}${field(L('Chính thức từ ngày'), 'since', s?.since || day(), 'type="date"')}${field(L('Hết thử việc ngày'), 'trial_till', s?.trial_till || (s?.since ? '' : day(60)), 'type="date"')}</div>${s && trialOver(s) ? `<p class="warn">${L('Đã hết hạn thử việc từ {0}. Chọn Chính thức để chuyển, hoặc dời ngày hết thử việc.', dm(s.trial_till))}</p>` : ''}<p class="mut" id="prate"></p>` : ''}`), buttons: [
    ...(s && (!own || (user.super && s.id !== user.id && !s.super)) ? [{ label: s.active ? L('Cho nghỉ') : L('Mở lại'), cls: s.active ? 'bad' : '', act: () => save(!s.active) }] : []), // Chủ cho nghỉ được Quản lý khác (trừ chính mình)
    { label: L('Lưu'), cls: 'main', act: () => save(s ? s.active : true) }] });
  const role = $('[name=role]', pop.main), photo = s && isTill(s) ? () => undefined : picWire(pop.main, avUrl(s?.av), 320, 320); $('.ipic', pop.main)?.classList.add('rd');
  if (!own) chipTaps(pop.main, () => { const st = $('[name=store]', pop.main), was = st.value, l = shopList(picked(pop.main, 'cos')); st.innerHTML = l.map(([k, t]) => `<option value="${esc(k)}" ${k === was ? 'selected' : ''}>${esc(t)}</option>`).join(''); });
  // Lương cơ bản lấy theo vai trò và vị trí
  const show = () => {
    const boss1 = role.value === 'owner'; // Quản lý: mọi công ty, mọi cửa hàng, không tính lương
    if (!own) $('.cosb', pop.main).hidden = boss1;
    if (!money1) return;
    $('[name=pos]', pop.main).closest('.posb').hidden = boss1; $('#prate', pop.main).hidden = boss1; if (boss1) return;
    $('#prate', pop.main).hidden = false;
    const till = role.value === 'cashier';
    $('[name=pos]', pop.main).closest('.posb').hidden = till;
    if (till) { $('#prate', pop.main).textContent = L('Tài khoản chung của máy thu ngân, không tính công và lương.'); return; }
    const m = pop.main, pos = !!val(m, 'pos'), r = byId(D.roles, role.value), pay = r[pos ? 'pay_official' : 'pay_trial'];
    $('[name=since]', m).closest('.f').hidden = !pos; $('[name=trial_till]', m).closest('.f').hidden = pos;
    $('#prate', m).textContent = `${L('Lương cơ bản')}: ${payText({ ...r, pay }) || L('chưa có mức lương')}`;
  };
  role.onchange = show; if (money1) $('[name=pos]', pop.main).onchange = show; show();
}

// ---- Vị trí: mỗi vai trò có lương cơ bản thử việc và chính thức ----
function vPos() {
  $('#sv').innerHTML = `<p class="mut">${L('Mỗi vai trò có hai vị trí. Bấm vào vai trò để đặt lương cơ bản.')}</p>${grid([[L('Vai trò'), 'k'], [L('Trả theo'), ''], [L('Thử việc'), 'n'], [L('Chính thức'), 'n v']], D.roles.filter((r) => r.id !== 'cashier').map((r) => ({ attr: `data-ps="${esc(r.id)}"`, c: [esc(L(r.name)), r.pay_type === 'month' ? L('Tháng ') : L('Giờ '), ...['pay_trial', 'pay_official'].map((k) => payText({ ...r, pay: r[k] }) || `<span class="mut">${L('chưa có mức lương')}</span>`)] })))}`;
  document.querySelectorAll('[data-ps]').forEach((b) => (b.onclick = () => editPos(byId(D.roles, b.dataset.ps))));
}
function editPos(r) {
  const money2 = (k, t) => field(`${t} (đ)`, k, r[k] || '', VND + ' placeholder="0"');
  const pop = popup({ title: L(r.name), body: fg(`${select(L('Lương cơ bản'), 'pay_type', [['hour', L('Theo giờ')], ['month', L('Theo tháng')]], r.pay_type)}${money2('pay_trial', L('Thử việc'))}${money2('pay_official', L('Chính thức'))}`), buttons: [
    { label: L('Lưu'), cls: 'main', act: async () => { const m = pop.main; await api('PUT', '/roles/' + r.id, { name: r.name, icon: r.icon || '', perms: r.perms, pay_type: val(m, 'pay_type'), pay_trial: parseMoney(val(m, 'pay_trial')), pay_official: parseMoney(val(m, 'pay_official')) }); pop.close(); reload(); } }] });
}

// ---- Mã PIN: chỉ Quản lý tạo hoặc đổi ----
const signsIn = (s) => s.perms.length > 0;
function vPin() {
  pickedStore();
  const state = (s) => (s.own_pin ? `<span class="mut">${L('Đã có PIN')}</span>` : signsIn(s) ? `<span class="warn">${L('Chưa có PIN')}</span>` : '<span class="mut num">123456</span>');
  $('#sv').innerHTML = `${topBar()}${teamBox()}<p class="mut">${L('Bấm vào tên để tạo hoặc đổi PIN. Nhân viên chưa có PIN riêng thì check in bằng 123456.')}</p>${grid([[L('Nhân viên'), 'k'], [L('Vai trò'), ''], [L('Cửa hàng '), ''], ['PIN', 'v']], D.staff.filter((s) => s.active && atStore(s)).map((s) => ({ attr: `data-pn="${esc(s.id)}"`, c: [esc(s.name), esc(L(s.role_name)), esc(placeOf(s)), state(s)] })))}`;
  boxClick(vPin); document.querySelectorAll('[data-pn]').forEach((b) => (b.onclick = () => { const x = byId(D.staff, b.dataset.pn); if (x.role === 'owner' && !user.super && x.id !== user.id) return toast(L('Chỉ Chủ mới đặt PIN cho Quản lý khác.'), true); editPin(x); }));
}
function editPin(s) {
  const save = async (pin) => { await api('PUT', '/pin/' + s.id, { pin }); pop.close(); if (s.id === user.id) return logout(); toast(L('Đã lưu PIN của {0}', s.name)); reload(); };
  const pop = popup({ title: s.name, body: `${field(signsIn(s) || s.role === 'owner' ? L('PIN mới, 6 số') : L('PIN mới, 4-6 số'), 'pin', '', 'inputmode="numeric" maxlength="6" autocomplete="off"')}<p class="mut">${s.id === user.id ? L('Lưu xong phải đăng nhập lại.') : signsIn(s) ? L('Dùng để đăng nhập. Người này phải đăng nhập lại bằng PIN mới.') : L('Dùng để check in trên máy thu ngân.')}</p>`, buttons: [
    ...(s.own_pin && !signsIn(s) ? [{ label: L('Về 123456'), act: () => save('') }] : []),
    { label: L('Lưu'), cls: 'main', act: () => { const p = val(pop.main, 'pin'); if (!(signsIn(s) || s.role === 'owner' ? /^\d{6}$/ : /^\d{4,6}$/).test(p)) throw new Error(signsIn(s) || s.role === 'owner' ? L('PIN đăng nhập phải đủ 6 số') : L('PIN phải có 4-6 số')); return save(p); } }] });
}

// ---- Xếp ca: bảng tháng, mỗi người một dòng ----
const MARK = { OFF: 'Nghỉ tuần, không lương', P: 'Phép năm, có lương', NL: 'Nghỉ lễ, có lương', K: 'Có ca nhưng không đến', T2: 'OFF/2: trễ không phép', C2: 'OFF/2: không check in/out' };
const minOf = (t) => +t.slice(0, 2) * 60 + +t.slice(3);
const spanOf = (x) => { const a = minOf(x.t1), b = minOf(x.t2); return [a, b > a ? b : b + 1440]; };
const shiftsOf = (sid) => D.shifts.filter((x) => x.store === sid); // ca thuộc từng cửa hàng
// Lịch ca có hai cách xem: theo ca (từng tuần, ô là tên nhân viên) và theo nhân viên (cả tháng, có ngày nghỉ phép)
const viewSeg = () => `<nav class="seg">${[['shift', L('Theo ca')], ['staff', L('Theo nhân viên')]].map(([k, t]) => `<button data-rv="${k}" class="${k === RV ? 'on' : ''}">${t}</button>`).join('')}</nav>`;
const viewTap = () => document.querySelectorAll('[data-rv]').forEach((b) => (b.onclick = () => { RV = b.dataset.rv; vShift(); }));
function vRoster() {
  const shops = myStores(); RS = pickedStore() || shops[0]?.id || ''; // lịch luôn xem theo một cửa hàng
  const CA = shiftsOf(RS); if (BR && !['OFF', 'x'].includes(BR) && !byId(CA, BR)) BR = '';
  if (!CA.length) { acts(['ns', L('Thêm ca')]); $('#sv').innerHTML = `${topBar('', RS, true)}${storeBox(shops.map((s) => ({ id: s.id, name: s.name, big: L('{0} người', team().filter((x) => x.store === s.id).length) })), RS)}<div class="list"><div class="empty">${L('Chưa có ca nào. Thêm ca đầu tiên, ví dụ Ca Sáng.')}</div></div>`; boxClick(vRoster, true); $('#ns').onclick = () => editShift(); return; }
  const n = new Date(+RM.slice(0, 4), +RM.slice(5), 0).getDate(), days = Array.from({ length: n }, (_, i) => RM + '-' + String(i + 1).padStart(2, '0'));
  into(`/roster?from=${days[0]}&to=${days[n - 1]}`, ({ roster, marks, holidays }) => {
    const fest = (d) => holidays.find((h) => h.day === d), at = (u, d) => roster.filter((x) => x.uid === u && x.day === d), mark = (u, d) => marks.find((m) => m.uid === u && m.day === d)?.code;
    const label = (x) => (x.shift ? x.name.replace(/^Ca (?!\d)/, '') : `${h1(x.t1)}–${h1(x.t2)}`) + (x.store !== RS ? ' ' + shopOf(x.store) : '');
    // Người của cửa hàng này, và người cửa hàng khác qua phụ trong tháng
    const people = () => D.staff.filter((s) => s.role !== 'owner' && !isTill(s) && (s.active || roster.some((x) => x.uid === s.id)) && (!RS || s.store === RS || roster.some((x) => x.uid === s.id && x.store === RS))).sort((a, b) => (b.store === RS) - (a.store === RS) || a.name.localeCompare(b.name, 'vi'));
    // Có mặt từ nửa ca trở lên thì tính là đủ người cho ca đó
    const cover = (d, s, RS1 = RS) => { const [a, b] = spanOf(s); return new Set(roster.filter((x) => x.day === d && (!RS1 || x.store === RS1) && mark(x.uid, d) !== 'K' && (([p, q]) => Math.min(b, q) - Math.max(a, p) >= (b - a) / 2)(spanOf(x))).map((x) => x.uid)).size; };
    const set = async (u, d, v) => {
      await api('PUT', '/roster', { uid: u, day: d, ...v });
      for (let i = roster.length; i--;) if (roster[i].uid === u && roster[i].day === d) roster.splice(i, 1);
      for (let i = marks.length; i--;) if (marks[i].uid === u && marks[i].day === d) marks.splice(i, 1);
      if (v.code) marks.push({ uid: u, day: d, code: v.code });
      (v.shifts || []).forEach((x, i) => { const s = byId(D.shifts, x.shift); roster.push({ uid: u, day: d, n: i, store: x.store, shift: x.shift, name: s?.name || '', t1: s?.t1 || x.t1, t2: s?.t2 || x.t2 }); });
      paint();
    };
    const paint = () => {
      const x0 = $('.mon', $('#sv'))?.parentNode.scrollLeft;
      acts(['csv', L('Tải ra Excel (CSV)')]);
      const now = days.includes(day()), boxes = shops.map((s) => ({ id: s.id, name: s.name, big: L('{0} người', team().filter((x) => x.store === s.id).length), lines: now ? shiftsOf(s.id).map((x) => [x.name + ' ' + L('hôm nay'), '', cover(day(), x, s.id)]) : [] }));
      $('#sv').innerHTML = `<div class="bar wrapb fbar">${storeSeg(RS, true)}${viewSeg()}${monthSel('rm', RM)}</div>${storeBox(boxes, RS)}
        <div class="bar"><nav class="seg" aria-label="${L('Bút xếp ca')}">${[['', L('Chi tiết')], ...CA.map((s) => [s.id, esc(s.name)]), ['OFF', 'OFF'], ['x', L('Xoá')]].map(([k, t]) => `<button data-br="${esc(k)}" class="${k === BR ? 'on' : ''}">${t}</button>`).join('')}</nav></div>
        <p class="mut">${BR ? L('Bấm vào từng ô để điền nhanh. Chọn Chi tiết để nhập ca hỗ trợ, giờ khác, cửa hàng khác hoặc ngày phép.') : L('Bấm vào ô để sửa. Chọn một ca ở trên rồi bấm từng ô để điền nhanh.')}</p>
        <div class="sx"><table class="mon"><thead><tr><th>${L('Nhân viên')}</th>${days.map((d) => `<th class="${[d === day() ? 'now' : '', fest(d) ? 'fest' : '', new Date(d).getUTCDay() ? '' : 'sun'].join(' ')}"><button data-day="${d}" title="${esc(fest(d)?.name || '')}">${d.slice(8)}<br>${(LANG === 'en' ? ['Su', 'Mo', 'Tu', 'We', 'Th', 'Fr', 'Sa'] : ['CN', 'T2', 'T3', 'T4', 'T5', 'T6', 'T7'])[new Date(d).getUTCDay()]}</button></th>`).join('')}</tr></thead><tbody>
        ${people().map((p) => `<tr><th>${esc(p.name)}<br><span class="mut">${esc([posOf(p), p.store !== RS ? shopOf(p.store) : ''].filter(Boolean).join(' · '))}</span></th>${days.map((d) => { const m = mark(p.id, d), l = at(p.id, d); return `<td class="${m ? 'm-' + m : ''}"><button data-u="${esc(p.id)}" data-d="${d}" aria-label="${esc(p.name)} ${d.slice(8)}/${d.slice(5, 7)}">${[m ? `<b>${markText(m)}</b>` : '', ...l.map((x) => (x.n ? '+ ' : '') + esc(label(x)))].filter(Boolean).join('<br>')}</button></td>`; }).join('')}</tr>`).join('')}
        </tbody></table></div>
        <p class="mut">${L('Bấm vào ngày để đặt ngày lễ.')}</p>`;
      const box = $('.mon').parentNode; box.scrollLeft = x0 ?? (days.includes(day()) ? $('th.now', box).offsetLeft - $('th', box).offsetWidth - 60 : 0);
      viewTap(); $('[name=rm]').onchange = (e) => { if (e.target.value) { RM = e.target.value; vRoster(); } }; boxClick(vRoster, true);
      $('#csv').onclick = () => saveCsv(`gam-lich-${shopOf(RS)}-${RM}`, [[L('Tên'), L('Vị trí'), ...days.map((d) => d.slice(8) + '/' + d.slice(5, 7))], ...people().map((p) => [p.name, posOf(p), ...days.map((d) => [markText(mark(p.id, d) || ''), ...at(p.id, d).map(label)].filter(Boolean).join(' + '))])]);
      document.querySelectorAll('[data-br]').forEach((b) => (b.onclick = () => { BR = b.dataset.br; paint(); }));
      document.querySelectorAll('[data-day]').forEach((b) => (b.onclick = () => editFest(b.dataset.day, fest(b.dataset.day))));
      document.querySelectorAll('.mon [data-u]').forEach((b) => (b.onclick = async () => {
        const { u, d } = b.dataset, p = byId(D.staff, u);
        if (!BR) return editDay(p, d, mark(u, d), at(u, d), set);
        b.disabled = true;
        try { await set(u, d, BR === 'x' ? {} : BR === 'OFF' ? { code: 'OFF' } : { shifts: [{ shift: BR, store: RS }] }); } catch (e) { toast(e.message, true); b.disabled = false; }
      }));
    };
    paint();
  });
}
// ---- Lịch theo ca: mỗi dòng một ca, mỗi ô là tên người làm ngày đó. Tên vàng là nhân viên tự đăng ký, đang chờ xếp ----
function vWeek() { // luôn trọn tuần thứ 2 tới chủ nhật; mũi tên lùi / tới từng tuần
  const shops = myStores(); RS = pickedStore() || shops[0]?.id || '';
  const to = addDay(WW, 6), days = Array.from({ length: 7 }, (_, i) => addDay(WW, i)), CA = shiftsOf(RS);
  into([`/roster?from=${WW}&to=${to}`, `/wishes?from=${WW}&to=${to}`, '/leaves'], ({ roster: wide, marks, holidays }, { wishes }, { rows: leaves }) => {
    const offAsk = (u, d) => leaves.find((x) => x.uid === u && x.day === d);
    const roster = wide.filter((x) => x.day >= WW && x.day <= to), max = CA.length > 1 ? byId(D.stores, RS)?.same_max || 0 : 0;
    // Chia đều ca: số ngày người này đã có cùng ca trong tuần thứ hai tới chủ nhật chứa ngày d
    const same = (u, d, name) => new Set(wide.filter((x) => x.uid === u && x.day !== d && x.name === name && monday(x.day) === monday(d)).map((x) => x.day)).size, over = (u, d, name) => max && same(u, d, name) >= max;
    const who = (u) => byId(D.staff, u), name = (u) => esc(who(u)?.name || '?'), here = (u) => who(u)?.store === RS, has = (u, d) => roster.filter((x) => x.uid === u && x.day === d), mark = (u, d) => marks.find((m) => m.uid === u && m.day === d)?.code || '', fest = (d) => holidays.find((h) => h.day === d);
    const again = () => { countWish(); vWeek(); };
    // Ghi lại trọn ngày của người đó, giữ các ca đã có
    const put = (u, d, l) => api('PUT', '/roster', { uid: u, day: d, code: mark(u, d) === 'OFF' ? '' : mark(u, d), shifts: l.map((x) => ({ shift: x.shift, store: x.store, t1: x.t1, t2: x.t2, ot: x.ot ? 1 : 0 })) });
    const add = (w) => { const l = has(w.uid, w.day); if (l.length >= 2) throw new Error(L('{0} đã có 2 ca trong ngày này', who(w.uid).name)); const c = byId(CA, w.shift).name; if (over(w.uid, w.day, c)) toast(L('{0} làm quá {1} ngày {2} trong tuần này', who(w.uid).name, max, c), true); return put(w.uid, w.day, [...l, { shift: w.shift, store: RS }]); };
    const detail = (u, d) => editDay(who(u), d, mark(u, d), has(u, d), async (uid, day1, v) => { await api('PUT', '/roster', { uid, day: day1, ...v }); again(); });
    const wait = (d, s) => wishes.filter((w) => w.day === d && w.shift === s && here(w.uid) && !has(w.uid, d).length && !mark(w.uid, d));
    const all = days.flatMap((d) => CA.flatMap((s) => wait(d, s.id))).filter((w) => w.day >= day());
    const asked = new Set(wishes.map((w) => w.uid)), quiet = team().filter((s) => s.store === RS && !asked.has(s.id) && !roster.some((x) => x.uid === s.id));
    const boxes = shops.map((s) => { const n = new Set(roster.filter((x) => x.store === s.id).map((x) => x.uid)).size, short = shiftsOf(s.id).reduce((t, c) => t + days.filter((d) => d >= day()).reduce((k, d) => k + Math.max(0, c.need - new Set(roster.filter((x) => x.day === d && x.shift === c.id).map((x) => x.uid)).size), 0), 0); return { id: s.id, name: s.name, big: L('{0} người', n), lines: short ? [[L('Còn thiếu'), '', L('{0} chỗ', short)]] : [] }; });
    const other = roster.filter((x) => x.store === RS && !x.shift), rest = (d) => marks.filter((m) => m.day === d && here(m.uid)), busy = (d) => wishes.filter((w) => w.day === d && w.shift === 'OFF' && here(w.uid) && !has(w.uid, d).length && !mark(w.uid, d)), wo = (d) => wishes.filter((w) => w.day === d && w.shift === 'WO' && here(w.uid) && !mark(w.uid, d));
    acts(...(all.length ? [['wall', L('Xếp tất cả ({0})', all.length)]] : []));
    $('#sv').innerHTML = `<div class="bar wrapb fbar">${storeSeg(RS, true)}${viewSeg()}<button class="btn sm" id="pv" aria-label="${L('Tuần trước')}">‹</button><span class="wk">${dayName(WW).split(' ').pop()} – ${dayName(to).split(' ').pop()}</span><button class="btn sm" id="nx" aria-label="${L('Tuần sau')}">›</button>${WW === monday(day()) ? '' : `<button class="btn sm" id="td">${L('Tuần này')}</button>`}</div>${storeBox(boxes, RS)}
      ${CA.length ? `<p class="mut">${L('Màu xanh là đã xếp. Màu vàng là nhân viên tự đăng ký, bấm vào tên để xếp. Bấm dấu + ở góc ô để thêm người.')}</p>${weekTable(days, holidays, [
        ...CA.map((s) => [shiftPill(s.name, s.icon), `${s.t1}–${s.t2}`, (d) => { const got = roster.filter((x) => x.day === d && x.shift === s.id); return `${cellTop(got.length, s.need, got.length < s.need && d >= day(), plusBtn(`${d}|${s.id}`, L('Thêm người vào {0} {1}', s.name, dayName(d))))}${got.map((x) => `<button class="yes ${over(x.uid, d, s.name) ? 'ovr' : ''}" data-u="${esc(x.uid)}" data-d="${d}" data-n="${x.n}">${name(x.uid)}${x.ot ? `<em class="otg">${L('Tăng ca')}</em>` : ''}${offAsk(x.uid, d) ? `<span class="offt">${L('Xin nghỉ')} · ${esc(L(offAsk(x.uid, d).why))}</span>` : ''}${over(x.uid, d, s.name) ? `<br><span>${L('{0} ngày/tuần', same(x.uid, d, s.name) + 1)}</span>` : ''}</button>`).join('')}${wait(d, s.id).map((w) => `<button class="ask" data-add="${esc(w.uid)}|${d}|${esc(s.id)}" ${d < day() ? 'disabled' : ''}>${name(w.uid)}</button>`).join('')}`; }]),
        ...(other.length ? [[L('Giờ khác'), '', (d) => other.filter((x) => x.day === d).map((x) => `<button class="yes" data-u="${esc(x.uid)}" data-d="${d}">${name(x.uid)}${x.ot ? `<em class="otg">${L('Tăng ca')}</em>` : ''}<br><span>${h1(x.t1)}–${h1(x.t2)}</span></button>`).join('')]] : []),
        [L('Nghỉ'), '', (d) => rest(d).map((m) => `<button class="busy" data-u="${esc(m.uid)}" data-d="${d}">${name(m.uid)} · ${markText(m.code)}</button>`).join('') + busy(d).map((w) => `<button class="busy" data-u="${esc(w.uid)}" data-d="${d}">${name(w.uid)}<br><span>${L('Không làm được')}</span></button>`).join('') + wo(d).map((w) => `<button class="wo" data-wo="${esc(w.uid)}|${d}">${name(w.uid)}<br><span>${L('Xin off tuần · chờ duyệt')}</span></button>`).join('')],
      ], true)}` : `<div class="list"><div class="empty">${L('Cửa hàng chưa có ca. Thêm ở tab Ca của quán.')}</div></div>`}
      ${quiet.length ? `<p><b>${L('Chưa đăng ký ngày nào')}:</b> ${esc(quiet.map((s) => s.name).join(', '))}</p>` : ''}`;
    if ($('#td')) $('#td').onclick = () => { WW = monday(day()); vWeek(); };
    viewTap(); $('#pv').onclick = () => { WW = addDay(WW, -7); vWeek(); }; $('#nx').onclick = () => { WW = addDay(WW, 7); vWeek(); }; boxClick(vWeek, true);
    document.querySelectorAll('[data-day]').forEach((b) => (b.onclick = () => editFest(b.dataset.day, fest(b.dataset.day))));
    document.querySelectorAll('[data-add]').forEach((b) => (b.onclick = async () => { const [uid, d, shift] = b.dataset.add.split('|'); b.disabled = true; try { await add({ uid, day: d, shift }); } catch (e) { toast(e.message, true); } again(); }));
    // Bấm vào tên đã xếp: bỏ ca này, hoặc sửa cả ngày (ca hỗ trợ, giờ khác, phép)
    document.querySelectorAll('.mon.wish [data-u]').forEach((b) => (b.onclick = () => {
      const { u, d, n } = b.dataset; if (n === undefined) return detail(u, d);
      const x = has(u, d).find((y) => y.n === +n), pop = popup({ title: `${who(u)?.name || ''} · ${dayName(d)}`, body: `<p><b>${esc(shiftText(x))}</b></p>${offAsk(u, d) ? `<p>${L('Xin nghỉ')}: ${esc(L(offAsk(u, d).why))}</p>` : ''}`, buttons: offAsk(u, d) ? offBtns(offAsk(u, d), () => { pop.close(); again(); }) : [{ label: L('Bỏ ca này'), cls: 'bad', act: async () => { await put(u, d, has(u, d).filter((y) => y.n !== +n)); pop.close(); again(); } }, { label: L('Sửa ngày này'), act: () => { pop.close(); detail(u, d); } },
        // Ca tăng ca xếp trước: nhân viên thấy rõ trên lịch, làm ca này thì giờ trong ca tự tính tăng ca
        { label: x.ot ? L('Bỏ tăng ca') : L('Xếp là tăng ca'), cls: x.ot ? '' : 'main', act: async () => { await put(u, d, has(u, d).map((y) => (y.n === +n ? { ...y, ot: y.ot ? 0 : 1 } : y))); pop.close(); again(); } }] });
    }));
    // Thêm người: nhân viên của quán trước, rồi quán khác qua phụ. Ai đang nghỉ phép hoặc đủ 2 ca thì không hiện
    document.querySelectorAll('[data-plus]').forEach((b) => (b.onclick = () => {
      const [d, sid] = b.dataset.plus.split('|'), s = byId(CA, sid), w = (u) => wishes.find((x) => x.uid === u && x.day === d);
      const note = (p) => { const l = has(p.id, d); if (l.length) return L('Đã có {0}', l.map((x) => (x.name || `${h1(x.t1)}–${h1(x.t2)}`) + (x.store !== RS ? ' ' + shopOf(x.store) : '')).join(', ')); if (mark(p.id, d)) return markText(mark(p.id, d)); const q = w(p.id); return !q ? '' : q.shift === 'OFF' ? L('Không làm được') : L('Đăng ký {0}', byId(D.shifts, q.shift)?.name || ''); };
      const tell = (p) => [note(p), over(p.id, d, s.name) ? L('Đã đủ {0} ngày {1} trong tuần', max, s.name) : ''].filter(Boolean).join(' · ');
      const can1 = D.staff.filter((p) => p.active && p.role !== 'owner' && !isTill(p) && !['P', 'NL'].includes(mark(p.id, d)) && has(p.id, d).length < 2 && !has(p.id, d).some((x) => x.shift === sid));
      const rows = (t, l) => (l.length ? `<p class="lab">${t}</p><div class="list">${l.map((p) => `<button class="row" data-p="${esc(p.id)}"><span class="g">${esc(p.name)}${tell(p) ? `<br><span class="mut">${esc(tell(p))}</span>` : ''}</span></button>`).join('')}</div>` : '');
      const pop = popup({ title: `${s.name} · ${dayName(d)}`, body: rows(esc(shopOf(RS)), can1.filter((p) => p.store === RS)) + rows(L('Cửa hàng khác'), can1.filter((p) => p.store && p.store !== RS)) || `<p>${L('Không còn ai để thêm')}</p>` });
      pop.main.querySelectorAll('[data-p]').forEach((r) => (r.onclick = async () => { r.disabled = true; try { await add({ uid: r.dataset.p, day: d, shift: sid }); pop.close(); again(); } catch (e) { r.disabled = false; toast(e.message, true); } }));
    }));
    // Off tuần nhân viên xin: duyệt thì ghi OFF (nghỉ tuần, không lương) và bỏ ca đã xếp hôm đó
    document.querySelectorAll('[data-wo]').forEach((b) => (b.onclick = () => {
      const [u, d] = b.dataset.wo.split('|'), l = has(u, d), pop = popup({ title: `${who(u)?.name || ''} · ${dayName(d)}`, body: `<p>${L('Xin off tuần ngày này (mỗi tuần một ngày).')}</p>${l.length ? `<p class="err wn">${L('Đang có {0}, duyệt off sẽ bỏ ca này.', l.map(shiftText).join(', '))}</p>` : ''}`, buttons: [
        { label: L('Không duyệt'), cls: 'bad', act: async () => { await api('PUT', '/wishno', { uid: u, day: d }); pop.close(); again(); } },
        { label: L('Duyệt off'), cls: 'main', act: async () => { await api('PUT', '/roster', { uid: u, day: d, code: 'OFF', shifts: [] }); pop.close(); again(); } }] });
    }));
    if ($('#wall')) $('#wall').onclick = () => { const pop = popup({ title: L('Xếp tất cả ({0})', all.length), body: `<p>${L('Mọi người đang chờ trong tuần này ở {0} sẽ được xếp đúng ca đã đăng ký.', esc(shopOf(RS)))}</p>`, buttons: [{ label: L('Xếp'), cls: 'main', act: async () => { const one = [...new Map([...all].reverse().map((w) => [w.uid + w.day, w])).values()]; for (const w of one) await add(w); pop.close(); again(); } }] }); };
  });
}
// ---- Ca của quán: mỗi cửa hàng có các ca riêng ----
function vCas() {
  $('#sv').innerHTML = `<p class="mut">${L('Mỗi cửa hàng có ca riêng. Bấm vào ca để sửa.')}</p>${grid([[L('Ca '), 'k'], [L('Giờ'), 'num'], [L('Cần'), 'n v']], myStores().filter((s) => s.active).flatMap((s) => [{ head: `<b>${esc(s.name)}</b><span class="mut">${hoursOf(s) ? L('Mở cửa {0}', hoursOf(s)) : ''}</span><span class="acts"><button class="btn sm" data-rule="${esc(s.id)}">${s.same_max ? L('Đều ca: tối đa {0} ngày', s.same_max) : L('Đều ca: tắt')}</button><button class="btn sm" data-new="${esc(s.id)}">${L('Thêm ca')}</button></span>` }, ...shiftsOf(s.id).map((x) => ({ attr: `data-ca="${esc(x.id)}"`, c: [shiftPill(x.name, x.icon), `${x.t1}–${x.t2}`, L('{0} người', x.need)] }))]))}`;
  document.querySelectorAll('[data-ca]').forEach((b) => (b.onclick = () => editShift(byId(D.shifts, b.dataset.ca))));
  document.querySelectorAll('[data-rule]').forEach((b) => (b.onclick = () => editRule(byId(D.stores, b.dataset.rule))));
  document.querySelectorAll('[data-new]').forEach((b) => (b.onclick = () => editShift(null, b.dataset.new)));
}
// Quy định chia đều ca của một cửa hàng
function editRule(s) {
  const pop = popup({ title: L('Chia đều ca trong tuần') + ' · ' + s.name, body: `${chips(L('Cùng một ca tối đa mấy ngày một tuần'), 'sm', [...[2, 3, 4, 5].map((n) => [String(n), L('{0} ngày', n)]), ['0', L('Không giới hạn')]], [String(s.same_max)], 1)}<p class="mut">${L('Ví dụ 3 ngày: một tuần làm 6 ngày thì 3 ngày Ca Sáng, 3 ngày Ca Chiều. Tuần tính từ thứ hai tới chủ nhật. Nhân viên không tự đăng ký quá số này, Quản lý vẫn xếp thêm được nhưng sẽ có cảnh báo.')}</p>`, buttons: [{ label: L('Lưu'), cls: 'main', act: async () => { await api('PUT', '/shiftrule/' + s.id, { same_max: +picked(pop.main, 'sm')[0] }); pop.close(); reload(); } }] });
  chipTaps(pop.main);
}
function editDay(p, d, code, l, set) {
  const cas = (i, sid) => [['', i ? L('Không có') : L('Chưa xếp')], ...shiftsOf(sid).map((s) => [s.id, `${s.name} (${h1(s.t1)}–${h1(s.t2)})`]), ['*', L('Giờ khác')]];
  const part = (i, t) => { const x = l.find((y) => y.n === i); return `<h4>${t}</h4>${select(L('Ca '), 's' + i, cas(i, x?.store || RS || p.store), x ? x.shift || '*' : '')}${select(L('Cửa hàng'), 'p' + i, D.stores.map((s) => [s.id, s.name]), x?.store || RS || p.store)}<div class="fg" id="t${i}">${field(L('Từ giờ'), 'a' + i, x && !x.shift ? x.t1 : i ? '14:00' : '', 'type="time"')}${field(L('Đến giờ'), 'b' + i, x && !x.shift ? x.t2 : i ? '21:00' : '', 'type="time"')}</div>`; };
  const pop = popup({ title: `${p.name} · ${dayName(d)}`, body: fg(`${select(L('Ký hiệu'), 'code', [['', L('Đi làm')], ...Object.entries(MARK).map(([k, t]) => [k, `${markText(k)} · ${L(t).replace('OFF/2: ', '')}`])], code || '')}<div class="fg" id="work">${part(0, L('Ca chính'))}${part(1, L('Ca hỗ trợ'))}</div>`), buttons: [{ label: L('Lưu'), cls: 'main', act: async () => {
    const m = pop.main, shifts = [0, 1].filter((i) => val(m, 's' + i)).map((i) => { const s = val(m, 's' + i); if (s === '*' && (!val(m, 'a' + i) || !val(m, 'b' + i))) throw new Error(L('Nhập đủ giờ bắt đầu và giờ kết thúc')); return { shift: s === '*' ? '' : s, store: val(m, 'p' + i), ot: l.find((y) => y.n === i)?.ot ? 1 : 0, ...(s === '*' ? { t1: val(m, 'a' + i), t2: val(m, 'b' + i) } : {}) }; }), c = val(m, 'code');
    await set(p.id, d, { code: c, shifts: ['OFF', 'P', 'NL'].includes(c) ? [] : shifts }); pop.close();
  } }] });
  const sync = () => { $('#work', pop.main).hidden = ['OFF', 'P', 'NL'].includes(val(pop.main, 'code')); for (const i of [0, 1]) $('#t' + i, pop.main).hidden = val(pop.main, 's' + i) !== '*'; };
  pop.main.querySelectorAll('select').forEach((e) => (e.onchange = sync)); sync();
  // Đổi cửa hàng thì danh sách ca đổi theo, giữ ca cùng tên nếu có
  for (const i of [0, 1]) $(`[name=p${i}]`, pop.main).onchange = (e) => { const b = $(`[name=s${i}]`, pop.main), name = byId(D.shifts, b.value)?.name, l = cas(i, e.target.value), keep = b.value === '*' ? '*' : shiftsOf(e.target.value).find((s) => s.name === name)?.id || ''; b.innerHTML = l.map(([k, t]) => `<option value="${esc(k)}">${esc(t)}</option>`).join(''); b.value = keep; sync(); };
}
function editFest(d, h) {
  const pop = popup({ title: L('Ngày lễ {0}', d.split('-').reverse().join('/')), body: `${field(L('Tên ngày lễ'), 'name', h?.name, 'maxlength="60"')}<p class="mut">${L('Ai chấm công vào ngày này được tính 300% lương.')}</p>`, buttons: [...(h ? [{ label: L('Bỏ ngày lễ'), cls: 'bad', act: async () => { await api('DELETE', '/holidays/' + d); pop.close(); vShift(); } }] : []),
    { label: L('Lưu'), cls: 'main', act: async () => { await api('PUT', '/holidays/' + d, { name: val(pop.main, 'name') }); pop.close(); vShift(); } }] });
}
function editShift(s, at = RS) {
  const pop = popup({ title: (s ? L('Sửa ca') : L('Thêm ca')) + ' · ' + shopOf(s?.store || at), body: fg(`${field(L('Tên ca'), 'name', s?.name, 'placeholder="Ca Sáng"')}${field(L('Từ giờ'), 't1', s?.t1, 'type="time"')}${field(L('Đến giờ'), 't2', s?.t2, 'type="time"')}${chips(L('Biểu tượng và màu'), 'icon', Object.entries(SUNS).map(([k, [t]]) => [k, L(t), k]), [s?.icon || 'sun'], 1)}${field(L('Số người cần'), 'need', s?.need ?? 2, 'inputmode="numeric" maxlength="2"')}<p class="mut">${L('Đủ số này thì nhân viên khác không đăng ký được nữa. Quản lý vẫn xếp thêm được.')}</p>`), buttons: [...(s ? [del('/shifts/' + s.id, () => pop)] : []),
    { label: L('Lưu'), cls: 'main', act: async () => { await api('PUT', '/shifts/' + (s?.id || uid()), { name: val(pop.main, 'name'), t1: val(pop.main, 't1'), t2: val(pop.main, 't2'), store: s?.store || at, need: +val(pop.main, 'need'), icon: picked(pop.main, 'icon')[0] }); pop.close(); reload(); } }] });
  chipTaps(pop.main);
  // Ca mới: gõ giờ bắt đầu thì đoán sẵn biểu tượng
  if (!s) $('[name=t1]', pop.main).onchange = (e) => e.target.value && $(`[data-chips=icon] [data-v=${sunOf(e.target.value)}]`, pop.main).click();
}

// ---- Chấm công ----
const noPic = (r) => [r.photo_in === 0 ? L('vào ca không có ảnh') : '', r.photo_out === 0 ? L('ra ca không có ảnh') : ''].filter(Boolean);
const mugs = (r) => (r.pic_in || r.pic_out || noPic(r).length ? `<span class="mugs">${['in', 'out'].map((k) => (r['pic_' + k] ? `<img alt="${k === 'in' ? L('Vào ca') : L('Ra ca')}" src="${esc(r['pic_' + k])}">` : '<i></i>')).join('')}</span>` : '');
const blind = (l) => l.filter((r) => !r.gone && noPic(r).length).length;
function vClock() {
  into(`/clock?from=${WK}&to=${addDay(WK, 6)}`, ({ rows, absent }) => {
    const mine = (x) => inCo(byId(D.staff, x.uid)) || inCo(byId(D.stores, x.store)), every = [...rows, ...absent.map((a) => ({ ...a, gone: true }))].filter(mine), box = (id, name, l) => { const bad = l.filter((r) => !r.gone && clockTag(r)[1] === 'bad').length, gone = l.filter((r) => r.gone).length; return { id, name, n: L('{0} người', new Set(l.filter((r) => !r.gone).map((r) => r.uid)).size), big: hm(l.reduce((t, r) => t + (r.reg || 0) + (r.ot || 0), 0)), lines: [...(bad ? [[L('Cần xem lại'), '', bad]] : []), ...(blind(l) ? [[L('Không có ảnh'), '', blind(l)]] : []), ...(gone ? [[L('Vắng'), '', gone]] : [])] }; }, boxes = withTotal(box('', L('Tổng'), every), myStores().map((s) => box(s.id, s.name, every.filter((r) => r.store === s.id)))), all = every.filter((r) => !pickedStore() || r.store === SH), days = [...new Set(all.map((r) => r.day))].sort().reverse();
    acts(['n', L('Thêm công')]);
    $('#sv').innerHTML = `${topBar(weekBar())}${storeBox(boxes)}${grid([[L('Ảnh'), 'p'], [L('Nhân viên'), 'k'], [L('Cửa hàng '), ''], [L('Ca '), ''], [L('Giờ ca'), 'num lo nw'], [L('Vào'), 'n'], [L('Ra'), 'n'], [L('Trễ'), 'n'], ['OT', 'n'], [L('Ghi chú'), 'w'], [L('Trạng thái'), 'v']], days.flatMap((d) => [{ head: dayName(d) }, ...all.filter((r) => r.day === d).map((r) => {
      const shift = [esc(shopOf(r.store)), r.shift ? shiftPill(r.shift, shiftsOf(r.store)) : L('Không xếp ca'), r.shift ? `${r.t1}–${r.t2}` : ''];
      if (r.gone) return { attr: `data-ab="${esc(r.day + '|' + r.uid)}"`, c: ['', esc(r.name), ...shift, '', '', '', '', '', pill(L('Vắng'), 'bad')] };
      const [t, c] = clockTag(r);
      return { attr: `data-ck="${esc(r.id)}"`, c: [mugs(r), esc(r.name) + (r.plan_ot ? `<em class="otg">${L('Tăng ca')}</em>` : ''), ...shift, timeOf(r.t_in), r.t_out ? timeOf(r.t_out) : '…', r.late ? L('{0} phút', r.late) : '', r.ot ? oh(r.ot) : '', [RATE[r.rate] ? L(RATE[r.rate]) : '', r.note ? esc(r.note) : '', r.edited ? L('sửa bởi {0}', esc(r.edited)) : '', ...noPic(r).map((x) => `<span class="warnt">${x}</span>`)].filter(Boolean).join(' · '), pill(t, 'num ' + c)] };
    })]), L('Tuần này chưa có ai chấm công'))}`;
    weekNav(vClock); boxClick(vClock);
    $('#n').onclick = () => editClock();
    document.querySelectorAll('[data-ck]').forEach((b) => (b.onclick = () => editClock(byId(rows, b.dataset.ck))));
    document.querySelectorAll('[data-ab]').forEach((b) => (b.onclick = () => { const [d, u] = b.dataset.ab.split('|'), a = absent.find((x) => x.day === d && x.uid === u); editClock({ day: d, uid: u, a }); }));
  });
}
// ---- Tăng ca: nhân viên đăng ký, Quản lý duyệt ----
// Nhân viên xin nhiều hơn giờ máy ghi quá 10 phút thì tô đỏ. Dùng chung với mục Cần xử lý ở Realtime
const otNote = (r) => (r.t_out ? `<span class="${r.claim > r.extra + 10 ? 'warnt' : ''}">${L('Máy ghi làm thêm {0}', hm(r.extra))}</span>` : L('đang trong ca'));
const otCols = () => [[L('Nhân viên'), 'k'], [L('Ngày '), 'nw'], [L('Ca '), ''], [L('Cửa hàng '), ''], [L('Giờ'), 'num nw'], [L('Xin'), 'n'], [L('Máy ghi'), 'n'], [L('Lý do'), 'w']];
const otCells = (r) => [esc(r.name), dayName(r.day), r.shift ? shiftPill(r.shift, shiftsOf(r.store)) : L('Không xếp ca'), esc(shopOf(r.store)), `${timeOf(r.t_in)}–${r.t_out ? timeOf(r.t_out) : '…'}`, `<b>${otHours(r)}</b>`, r.t_out ? `<span class="${r.claim > r.extra + 10 ? 'warnt' : ''}">${hm(r.extra)}</span>` : L('đang trong ca'), r.why ? esc(L(r.why)) : ''];
function vOt() {
  into('/ot?month=' + MO, ({ rows }) => {
    const every = rows.filter(otMine), box = (id, name, l) => { const n = l.filter(otWait).length; return { id, name, n: n ? L('{0} chờ duyệt', n) : '', big: oh(l.filter((r) => r.day.startsWith(MO)).reduce((t, r) => t + (r.ot || 0), 0)) }; };
    const boxes = withTotal(box('', L('Tổng'), every), myStores().map((s) => box(s.id, s.name, every.filter((r) => r.store === s.id)))), all = every.filter((r) => !pickedStore() || r.store === SH), wait = all.filter(otWait), done = all.filter((r) => !otWait(r));
    // Ba lựa chọn: duyệt tăng ca, tính lương giờ thường (as: 'reg'), không duyệt
    const put = async (r, ot, as) => { await api('PUT', '/ot/' + r.id, { ot, claim: r.claim, as }); countOt(); loadTodo(); vOt(); };
    acts(...(can(user, 'settings') ? [['ots', L('Thiết lập tăng ca')]] : []));
    if ($('#ots')) $('#ots').onclick = () => cfgPop(L('Thiết lập tăng ca'), [['ot_pay', L('Mức OT chung, đồng một giờ'), VND], ['ot_whys', L('Lý do tăng ca cho nhân viên chọn'), 'list']]);
    $('#sv').innerHTML = `<div class="bar wrapb fbar">${storeSeg()}${monthSel('mo', MO)}</div>${storeBox(boxes)}${otOver(Object.values(Object.groupBy(all.filter((r) => r.day.startsWith(MO)), (r) => r.uid)).map((l) => ({ name: l[0].name, ot: l.reduce((t, r) => t + (r.ot ?? r.claim ?? 0), 0) })))}
      <h3>${L('Chờ duyệt')}</h3>${grid([...otCols(), ['', 'a']], wait.map((r) => ({ attr: `data-oe="${esc(r.id)}"`, c: [...otCells(r), `<span class="ota"><button class="btn sm" data-no="${esc(r.id)}">${L('Không duyệt')}</button><button class="btn sm" data-rg="${esc(r.id)}">${L('Lương thường')}</button><button class="btn sm main" data-ok="${esc(r.id)}">${L('Tăng ca')}</button></span>`] })), L('Không có tăng ca nào chờ duyệt'))}
      <h3>${L('Đã xử lý trong tháng')}</h3>${grid([...otCols(), [L('Người duyệt'), 'lo'], [L('Trạng thái'), 'v']], done.map((r) => { const [t, c] = otState(r); return { attr: `data-oe="${esc(r.id)}"`, c: [...otCells(r), esc(r.by || ''), `<span class="ots ${c}">${t}</span>`] }; }), L('Tháng này chưa có'))}`;
    boxClick(vOt); $('[name=mo]').onchange = (e) => { if (e.target.value) { MO = e.target.value; vOt(); } };
    const tap = (k, f) => document.querySelectorAll(`[data-${k}]`).forEach((b) => (b.onclick = async (e) => { e.stopPropagation(); b.disabled = true; try { await f(byId(rows, b.dataset[k])); } catch (e) { toast(e.message, true); vOt(); } }));
    tap('ok', (r) => put(r, r.claim)); tap('rg', (r) => put(r, r.claim, 'reg')); tap('no', (r) => put(r, 0));
    document.querySelectorAll('[data-oe]').forEach((b) => (b.onclick = () => {
      const r = byId(rows, b.dataset.oe); let ot = 0;
      const go = (n, as) => async () => { await put(r, n ?? ot, as); pop.close(); };
      const pop = popup({ title: `${r.name} · ${dayName(r.day)}`, body: `<p class="mut">${[r.claim ? L('Nhân viên đăng ký {0}', oh(r.claim)) : '', r.why ? esc(L(r.why)) : '', r.t_out ? L('Máy ghi làm thêm {0}', hm(r.extra)) : L('đang trong ca')].filter(Boolean).join(' · ')}</p><p class="lab c">${L('Số giờ duyệt')}</p>${hourBox()}<p class="mut">${L('Lương thường: số giờ này cộng vào giờ làm, trả như giờ bình thường, không nhân hệ số tăng ca.')}</p>`, buttons: [{ label: L('Không duyệt'), cls: 'bad', act: go(0) }, { label: L('Lương thường'), act: go(undefined, 'reg') }, { label: L('Duyệt tăng ca'), cls: 'main', act: go() }] });
      hourTaps(pop.main, r.ot || r.plus || r.claim, (n) => (ot = n), 60);
    }));
  });
}
function editClock(r) {
  const is = !!r?.id, t = (x) => (x ? new Date(x + 7 * 36e5).toISOString().slice(11, 16) : ''), people = [...team(), ...(r && !team().some((s) => s.id === r.uid) ? [{ id: r.uid, name: r.name || byId(D.staff, r.uid)?.name }] : [])];
  const put = (ot) => { const m = pop.main; return api('PUT', '/clock/' + (r?.id || uid()), { uid: val(m, 'uid'), day: val(m, 'day'), in: val(m, 'in'), out: val(m, 'out'), rate: +val(m, 'rate'), note: val(m, 'note'), ot }); };
  const pop = popup({ big: true, title: is ? L('Sửa công') : L('Thêm công'), body: fg(`${r?.pic_in || r?.pic_out ? '<div class="shots" id="sh"></div>' : ''}${select(L('Nhân viên'), 'uid', people.map((s) => [s.id, s.name]), r?.uid)}${field(L('Ngày'), 'day', r?.day || day(), `type="date" max="${day()}"`)}
    ${field(L('Vào ca'), 'in', is ? t(r.t_in) : r?.a?.t1, 'type="time"')}${field(L('Ra ca'), 'out', is ? t(r.t_out) : r?.a?.t2, 'type="time"')}
    ${select(L('Loại ngày'), 'rate', [['100', L('Ngày thường')], ['200', L(RATE[200])], ['300', L(RATE[300])]], String(r?.rate || 100))}
    ${!is || r.hourly ? `${field(L('Giờ OT'), 'ot', r?.ot || r?.claim ? String(Math.round((r.ot ?? r.claim) / 6) / 10).replace('.', ',') : '', 'inputmode="decimal" maxlength="5" placeholder="0"')}${is && r.claim ? `<p class="mut">${L('Nhân viên nhập OT {0}. Máy chấm công ghi làm thêm {1}.', oh(r.claim), hm(r.extra))}</p>` : ''}` : ''}
    ${wide(field(L('Ghi chú'), 'note', r?.note || '', 'maxlength="120"'))}`), buttons: [...(is ? [{ label: L('Xoá'), cls: 'bad', act: async () => { await api('DELETE', '/clock/' + r.id); pop.close(); vClock(); } }] : []),
    { label: is && r.claim && r.ot == null ? L('Duyệt và lưu') : L('Lưu'), cls: 'main', act: async () => { const o = $('[name=ot]', pop.main); const h = o ? Number((o.value.trim() || '0').replace(',', '.')) : 0; if (!(Number.isInteger(h) && h >= 0 && h <= 16) && h * 60 !== r?.ot) throw new Error(L('Giờ OT nhập giờ chẵn, từ 0 đến 16')); await put(o ? Math.round(h * 60) : r?.ot ?? null); pop.close(); vClock(); } }] });
  if ($('#sh', pop.main)) api('GET', '/shots/' + r.id).then((p) => { const e = $('#sh', pop.main); if (e) e.innerHTML = [['in', L('Vào ca')], ['out', L('Ra ca')]].map(([k, t]) => `<figure>${p[k] ? `<img alt="${t}" src="${esc(p[k])}">` : '<i></i>'}<figcaption class="mut">${t}${r['t_' + k] ? ' ' + timeOf(r['t_' + k]) : ''}${p[k] ? '' : ' · ' + L('Không có ảnh')}</figcaption></figure>`).join(''); }).catch(() => {});
}

// ---- Đơn từ: đi trễ, về sớm, quên chấm công, xin nghỉ. Phép năm của từng người ----
const AKIND = { late: 'Đi trễ', early: 'Về sớm', miss: 'Quên chấm công', leave: 'Xin nghỉ phép' }, ASTATE = { wait: ['Chờ duyệt', 'wait'], ok: ['Đã duyệt', 'ok'], no: ['Không duyệt', 'bad'] };
const aText = (a) => (a.kind === 'leave' ? (a.day2 && a.day2 !== a.day ? L('Đến {0}', dayName(a.day2)) : L('Một ngày')) : a.kind === 'late' ? L('Đến lúc {0}', a.t) : a.kind === 'early' ? L('Về lúc {0}', a.t) : [a.t ? L('Vào {0}', a.t) : '', a.t2 ? L('Ra {0}', a.t2) : ''].filter(Boolean).join(' · '));
const countAsk = () => Promise.all([api('GET', '/asks'), api('GET', '/leaves')]).then(([a, l]) => { const b = $('#an'), n = a.rows.filter((r) => r.status === 'wait').length + l.rows.length; if (b) { b.hidden = !n; b.textContent = n; } }).catch(() => {});
function vAsk() {
  into(['/asks', '/leaves'], ({ rows, leave, year }, { rows: offs }) => {
    const pick = (l) => l.filter((r) => !pickedStore() || r.store === SH), wait = pick(rows.filter((r) => r.status === 'wait')), done = pick(rows.filter((r) => r.status !== 'wait')), off = pick(offs), bal = pick(leave);
    const box = (id, name, l, o) => ({ id, name, n: '', big: L('{0} chờ duyệt', l.filter((r) => r.status === 'wait').length + o.length) });
    const boxes = withTotal(box('', L('Tổng'), rows, offs), myStores().map((s) => box(s.id, s.name, rows.filter((r) => r.store === s.id), offs.filter((r) => r.store === s.id))));
    const cols = [[L('Nhân viên'), 'k'], [L('Loại yêu cầu'), ''], [L('Ngày '), 'nw'], [L('Giờ'), 'nw'], [L('Lý do'), 'w']];
    const cells = (r) => [esc(r.name), L(AKIND[r.kind]), dayName(r.day), esc(aText(r)), esc(r.why) + (r.file_name ? ` <button class="lnk" data-af="${esc(r.id)}">📎 ${esc(r.file_name)}</button>` : '')];
    acts(...(can(user, 'settings') ? [['offs', L('Lý do xin nghỉ')]] : []));
    if ($('#offs')) $('#offs').onclick = () => listPop({ title: L('Lý do xin nghỉ cho nhân viên chọn'), key: 'off_whys', one: L('Lý do') });
    $('#sv').innerHTML = `<div class="bar wrapb fbar">${storeSeg()}</div>${storeBox(boxes)}
      <h3>${L('Chờ duyệt')}</h3>${grid([...cols, ['', 'a']], wait.map((r) => ({ c: [...cells(r), `<span class="ota"><button class="btn sm" data-an="${esc(r.id)}">${L('Không duyệt')}</button><button class="btn sm main" data-ay="${esc(r.id)}">${L('Duyệt')}</button></span>`] })), L('Không có yêu cầu nào chờ duyệt'))}
      ${off.length ? `<h3>${L('Xin nghỉ')}</h3>${grid([[L('Nhân viên'), 'k'], [L('Ngày '), 'nw'], [L('Ca '), ''], [L('Lý do'), 'w'], ['', 'a']], off.map((r, i) => ({ c: [esc(r.name), dayName(r.day), (r.shifts || []).map((x) => `${esc(L(x.name))} ${x.t1}–${x.t2}`).join(', '), esc(L(r.why)), `<button class="btn sm main" data-lv="${i}">${L('Xem và duyệt')}</button>`] })))}` : ''}
      <h3>${L('Phép năm {0}', year)}</h3>${grid([[L('Nhân viên'), 'k'], [L('Được nghỉ'), 'n'], [L('Đã dùng'), 'n'], [L('Còn lại'), 'n v']], bal.map((r) => ({ attr: `data-lb="${esc(r.id)}"`, c: [esc(r.name), String(r.days).replace('.', ','), String(r.used), `<b>${String(Math.max(0, r.days - r.used)).replace('.', ',')}</b>`] })), L('Chưa có nhân viên'))}<p class="mut">${L('Bấm vào một người để đổi số ngày phép. Mặc định 12 ngày một năm. Đã dùng là số ngày có ký hiệu P (phép năm) trên Lịch ca.')}</p>
      <h3>${L('Đã xử lý 45 ngày qua')}</h3>${grid([...cols, [L('Người duyệt'), 'lo'], [L('Trạng thái'), 'v']], done.map((r) => ({ c: [...cells(r), esc(r.by || ''), `<span class="ots ${ASTATE[r.status][1]}">${L(ASTATE[r.status][0])}</span>`] })), L('Chưa có'))}`;
    boxClick(vAsk);
    document.querySelectorAll('[data-af]').forEach((b) => (b.onclick = async (e) => { e.stopPropagation(); const w = window.open('', '_blank'); try { const f = await api('GET', '/afile/' + b.dataset.af), url = URL.createObjectURL(new Blob([Uint8Array.from(atob(f.data), (c) => c.charCodeAt(0))], { type: f.type })); if (w) w.location = url; } catch (x) { w?.close(); toast(x.message, true); } }));
    const after = () => { countAsk(); loadTodo(); vAsk(); };
    document.querySelectorAll('[data-ay], [data-an]').forEach((b) => (b.onclick = async () => {
      const r = byId(rows, b.dataset.ay || b.dataset.an), ok = !!b.dataset.ay;
      const pop = popup({ title: `${r.name} · ${L(AKIND[r.kind])} · ${dayName(r.day)}`, body: `<p>${esc(aText(r))}</p><p class="mut">${esc(r.why)}</p>${ok && r.kind === 'miss' ? `<p class="mut">${L('Duyệt thì giờ công ngày này tự sửa theo giờ nhân viên nhập.')}</p>` : ''}${ok && r.kind === 'leave' ? chips(L('Tính là'), 'code', [['P', L('Phép năm (trừ ngày phép)')], ['OFF', L('Nghỉ không lương')]], ['P'], 1) + `<p class="mut">${L('Duyệt thì mỗi ngày được ghi ký hiệu trên Lịch ca, ca đã xếp bị bỏ.')}</p>` : ''}${field(L('Ghi chú cho nhân viên'), 'note', '', 'maxlength="200"')}`,
        buttons: [{ label: ok ? L('Duyệt') : L('Không duyệt'), cls: ok ? 'main' : 'bad', act: async () => { await api('PUT', '/asks/' + r.id, { ok, note: val(pop.main, 'note'), ...(ok && r.kind === 'leave' ? { code: picked(pop.main, 'code')[0] } : {}) }); pop.close(); toast(ok ? L('Đã duyệt') : L('Đã không duyệt')); after(); } }] });
      if ($('[data-chips=code]', pop.main)) chipTaps(pop.main);
    }));
    document.querySelectorAll('[data-lv]').forEach((b) => (b.onclick = () => { const r = off[+b.dataset.lv], x = bal.find((y) => y.id === r.uid), left = x ? Math.max(0, x.days - x.used) : null, pop = popup({ title: `${r.name} · ${L('Xin nghỉ {0}', dayName(r.day))}`, body: `<p>${esc(L(r.why))}</p>${left !== null ? `<p class="mut">${L('Phép năm còn {0} ngày', String(left).replace('.', ','))}</p>` : ''}`, buttons: offBtns(r, () => { pop.close(); after(); }) }); }));
    document.querySelectorAll('[data-lb]').forEach((b) => (b.onclick = () => {
      const r = byId(bal, b.dataset.lb), pop = popup({ title: L('Phép năm · {0}', r.name), body: field(L('Số ngày được nghỉ trong năm'), 'days', String(r.days).replace('.', ','), 'inputmode="decimal" maxlength="4"'), buttons: [{ label: L('Lưu'), cls: 'main', act: async () => { await api('PUT', '/leavedays/' + r.id, { days: Number(val(pop.main, 'days').replace(',', '.')) }); pop.close(); vAsk(); } }] });
    }));
  });
}
// ---- Đánh giá nhân viên: điểm tháng, khen thưởng, nhắc nhở, xét khiếu nại ----
const countRate = () => api('GET', '/scores').then((d) => { const b = $('#rn'), n = d.rows.filter((r) => r.st === 'appeal').length; if (b) { b.hidden = !n; b.textContent = n; } }).catch(() => {});
let RTM = ''; // tháng đang xem ở Đánh giá
const rmText = (m) => L('Tháng {0}', m.slice(5) + '/' + m.slice(0, 4)), rmAdd = (m, n) => { const d = new Date(m + '-01T00:00:00Z'); d.setUTCMonth(d.getUTCMonth() + n); return d.toISOString().slice(0, 7); };
function vRate() {
  into(['/scores' + (RTM ? '?m=' + RTM : '')], ({ month, people, rows }) => {
    RTM = month; const pick = (l) => l.filter((r) => !pickedStore() || r.store === SH), ppl = pick(people), all = pick(rows), appeals = all.filter((r) => r.st === 'appeal'), when = (t) => new Date(t + 7 * 36e5).toISOString().replace(/^(\d+)-(\d+)-(\d+)T(\d+:\d+).*/, '$3/$2 $4');
    const RST = { new: ['Chờ nhân viên', 'wait'], ok: ['Đã chấp nhận', 'ok'], appeal: ['Khiếu nại', 'wait'], kept: ['Giữ nguyên', 'bad'], void: ['Đã bỏ', ''] }, kindOf = (r) => (r.kind === 'praise' ? `<span class="ots ok">${L('Khen thưởng +10')}</span>` : `<span class="ots bad">${L('Nhắc nhở −20')}</span>`);
    acts();
    $('#sv').innerHTML = `<div class="bar wrapb fbar">${storeSeg()}<span class="seg"><button class="btn sm" id="rmp">‹</button><b class="mo">${esc(rmText(month))}</b><button class="btn sm" id="rmn">›</button></span></div>
      <p class="mut">${L('Đầu tháng mỗi người 100 điểm. Khen thưởng +10, nhắc nhở −20, tối đa 200, tối thiểu 0. Nhân viên thấy ngay trên Staff App và có thể khiếu nại.')}</p>
      ${appeals.length ? `<h3>${L('Khiếu nại chờ xét')}</h3>${grid([[L('Nhân viên'), 'k'], [L('Đánh giá'), ''], [L('Lý do'), 'w'], [L('Khiếu nại'), 'w'], ['', 'a']], appeals.map((r) => ({ c: [esc(r.name), kindOf(r), esc(r.note), esc(r.appeal || ''), `<span class="ota"><button class="btn sm" data-rk="${esc(r.id)}">${L('Không duyệt')}</button><button class="btn sm main" data-rv="${esc(r.id)}">${L('Duyệt, bỏ điểm')}</button></span>`] })))}` : ''}
      <h3>${L('Điểm tháng')}</h3>${grid([[L('Nhân viên'), 'k'], [L('Cửa hàng'), ''], [L('Khen'), 'n'], [L('Nhắc'), 'n'], [L('Điểm'), 'n v'], ['', 'a']], ppl.map((p) => ({ c: [esc(p.name), esc(shopOf(p.store) || ''), String(all.filter((r) => r.uid === p.id && r.kind === 'praise' && r.st !== 'void').length), String(all.filter((r) => r.uid === p.id && r.kind === 'warn' && r.st !== 'void').length), `<b>${p.score}</b>`, `<span class="ota"><button class="btn sm" data-rw="${esc(p.id)}">${L('Nhắc nhở')}</button><button class="btn sm main" data-rp="${esc(p.id)}">${L('Khen thưởng')}</button></span>`] })), L('Chưa có nhân viên'))}
      <h3>${L('Đã ghi trong tháng')}</h3>${grid([[L('Nhân viên'), 'k'], [L('Đánh giá'), ''], [L('Lý do'), 'w'], [L('Lúc'), 'nw'], [L('Người ghi'), 'lo'], [L('Trạng thái'), 'v']], all.map((r) => ({ off: r.st === 'void', c: [esc(r.name), kindOf(r), esc(r.note) + (r.appeal ? `<br><span class="mut">${L('Khiếu nại')}: ${esc(r.appeal)}</span>` : ''), when(r.at), esc(r.by || ''), `<span class="ots ${RST[r.st][1]}">${L(RST[r.st][0])}</span>`] })), L('Tháng này chưa ghi đánh giá nào'))}`;
    boxClick?.(vRate); $('#rmp').onclick = () => { RTM = rmAdd(month, -1); vRate(); }; $('#rmn').onclick = () => { RTM = rmAdd(month, 1); vRate(); };
    const after = () => { countRate(); vRate(); };
    document.querySelectorAll('[data-rp], [data-rw]').forEach((b) => (b.onclick = () => { const praise = !!b.dataset.rp, p = byId(people, b.dataset.rp || b.dataset.rw), pop = popup({ title: `${praise ? L('Khen thưởng') : L('Nhắc nhở')} · ${p.name}`, body: `<p class="mut">${praise ? L('Cộng 10 điểm. Ghi rõ lý do, nhân viên sẽ thấy.') : L('Trừ 20 điểm. Ghi rõ lý do, nhân viên có thể khiếu nại.')}</p><label class="f"><span>${L('Lý do')}</span><textarea name="note" rows="4" maxlength="300"></textarea></label>`, buttons: [{ label: praise ? L('Khen thưởng +10') : L('Nhắc nhở −20'), cls: praise ? 'main' : 'bad', act: async () => { const note = val(pop.main, 'note'); if (!note) throw new Error(L('Nhập lý do')); await api('POST', '/scores', { uid: p.id, kind: praise ? 'praise' : 'warn', note }); pop.close(); toast(L('Đã ghi')); after(); } }] }); }));
    document.querySelectorAll('[data-rv], [data-rk]').forEach((b) => (b.onclick = () => { const ok = !!b.dataset.rv, r = byId(rows, b.dataset.rv || b.dataset.rk), pop = popup({ title: `${r.name} · ${L('Khiếu nại')}`, body: `<p>${kindOf(r)} <span class="mut">${esc(r.note)}</span></p><p>${esc(r.appeal || '')}</p>${field(L('Trả lời nhân viên'), 'note', '', 'maxlength="300"')}`, buttons: [{ label: ok ? L('Duyệt khiếu nại, bỏ điểm này') : L('Không duyệt, giữ nguyên'), cls: ok ? 'main' : 'bad', act: async () => { await api('PUT', '/scores/' + r.id, { ok, note: val(pop.main, 'note') }); pop.close(); toast(L('Đã xử lý')); after(); } }] }); }));
  });
}
// ---- Thông báo: gửi tin và file (lịch nghỉ lễ, Tết...) tới nhân viên, xem ai đã đọc ----
const nWhen = (t) => new Date(t + 7 * 36e5).toISOString().replace(/^(\d+)-(\d+)-(\d+)T(\d+:\d+).*/, '$3/$2 $4');
function vNews() {
  into('/notices/admin', ({ rows }) => {
    const l = rows.filter((n) => !pickedStore() || !n.store || n.store === SH);
    acts(...(can(user, 'settings') ? [['hl', L('Lời chào')]] : []), ['nn', L('Thêm thông báo')]);
    if ($('#hl')) $('#hl').onclick = () => cfgPop(L('Lời chào nhân viên'), [['hello', L('Lời chào nhân viên'), 'maxlength="200"']], null, L('Hiện dưới tên thương hiệu ở màn hình đăng nhập.'));
    $('#sv').innerHTML = `<div class="bar wrapb fbar">${storeSeg()}</div>${grid([[L('Tiêu đề'), 'k w'], [L('Gửi tới'), ''], [L('Ngày gửi'), 'nw'], [L('Người gửi'), 'lo'], [L('File'), 'lo'], [L('Đã đọc'), 'n v']], l.map((n) => ({ attr: `data-ns="${esc(n.id)}"`, c: [esc(n.title), n.store ? esc(shopOf(n.store)) : L('Tất cả nhân viên'), nWhen(n.at), esc(n.by || ''), n.file_name ? '📎 ' + esc(n.file_name) : '', `${n.reads.length}/${n.total}`] })), L('Chưa gửi thông báo nào'))}`;
    $('#nn').onclick = () => newsPop();
    document.querySelectorAll('[data-ns]').forEach((b) => (b.onclick = () => {
      const n = byId(rows, b.dataset.ns), pop = popup({ title: n.title, body: `<p class="mut">${nWhen(n.at)} · ${n.store ? esc(shopOf(n.store)) : L('Tất cả nhân viên')}${n.by ? ' · ' + esc(n.by) : ''}</p>${n.body ? `<p class="nbody">${esc(n.body)}</p>` : ''}${n.file_name ? `<button class="btn" id="nf">📎 ${esc(n.file_name)}</button>` : ''}<p class="lab">${L('Đã đọc {0}/{1}', n.reads.length, n.total)}</p><p class="mut">${n.reads.map((r) => `${esc(r.name)} <span class="num">${nWhen(r.at)}</span>`).join('<br>') || L('Chưa ai đọc')}</p>`,
        buttons: [{ label: L('Xoá thông báo'), cls: 'bad', act: async () => { if (!confirm(L('Xoá thông báo này? Nhân viên sẽ không thấy nữa.'))) return; await api('DELETE', '/notices/' + n.id); pop.close(); vNews(); } }, { label: L('Đóng'), act: () => pop.close() }] });
      if ($('#nf', pop.main)) $('#nf', pop.main).onclick = async (e) => { const w = window.open('', '_blank'); try { const f = await api('GET', '/nfile/' + n.id), url = URL.createObjectURL(new Blob([Uint8Array.from(atob(f.data), (c) => c.charCodeAt(0))], { type: f.type })); if (w) w.location = url; } catch (x) { w?.close(); toast(x.message, true); } };
    }));
  });
}
function newsPop() {
  let file = null;
  const shops = myStores(), pop = popup({ title: L('Thêm thông báo'), body: fg(`${field(L('Tiêu đề'), 'title', '', 'maxlength="120" placeholder="' + L('Ví dụ: Lịch nghỉ Tết 2027') + '"')}<label class="f"><span>${L('Nội dung')}</span><textarea name="body" rows="6" maxlength="4000"></textarea></label>
    ${shops.length > 1 || user.role === 'owner' ? select(L('Gửi tới'), 'store', [['', L('Tất cả nhân viên')], ...shops.map((s) => [s.id, s.name])], SH || '') : ''}
    <label class="f"><span>${L('File đính kèm (ảnh hoặc PDF, tối đa 1,5 MB)')}</span><input type="file" name="file" accept="image/png,image/jpeg,image/webp,application/pdf"></label><p class="mut">${L('Nhân viên đã bật thông báo sẽ nhận tin ngay trên điện thoại.')}</p>`),
    buttons: [{ label: L('Gửi'), cls: 'main', act: async () => {
      const m = pop.main, title = val(m, 'title'); if (!title) throw new Error(L('Nhập tiêu đề'));
      await api('POST', '/notices', { title, body: val(m, 'body'), store: $('[name=store]', m) ? val(m, 'store') : '', file }); pop.close(); toast(L('Đã gửi thông báo')); vNews(); } }] });
  $('[name=file]', pop.main).onchange = (e) => { const f = e.target.files[0]; file = null; if (!f) return; if (f.size > 1.5e6) { toast(L('File tối đa 1,5 MB'), true); e.target.value = ''; return; } const r = new FileReader(); r.onload = () => { file = { name: f.name, type: f.type, data: String(r.result).split(',')[1] }; }; r.readAsDataURL(f); };
}
// ---- Lương ----
// Tăng ca quá 40 giờ một tháng thì chỉ cảnh báo, tiền vẫn tính theo giờ làm thật. l: [{ name, ot (phút) }]
const OT_MAX = 2400, otOver = (l) => { const o = l.filter((r) => r.ot > OT_MAX).sort((a, b) => b.ot - a.ot); return o.length ? `<p class="err wn">${L('{0} người tăng ca trên 40 giờ trong tháng: {1}. Chỉ là cảnh báo, lương vẫn tính theo giờ thực tế.', o.length, o.map((r) => `${esc(r.name)} ${oh(r.ot)}`).join(', '))}</p>` : ''; };
function vPay() {
  into('/salary?month=' + MO, ({ rows: every, ot_hour }) => {
    pickedStore(); const rows = every.filter(atStore);
    const part = (r) => r.total, split = () => '';
    const box = (id, name, l) => { const add = (f) => l.reduce((t, r) => t + f(r), 0); return { id, name, n: L('{0} người', l.length), big: money(add(part)), lines: [[L('Giờ công'), '', hm(add((r) => r.reg))], ['OT', '', oh(add((r) => r.ot))]] }; }, mine = every.filter(inCo), boxes = withTotal(box('', L('Tổng'), mine), myStores().map((s) => box(s.id, s.name, mine.filter((r) => r.store === s.id))));

    const sum = rows.reduce((s, r) => s + part(r), 0), wait = rows.reduce((s, r) => s + r.pending, 0);
    acts(['csv', L('Tải ra Excel (CSV)')]);
    $('#sv').innerHTML = `<div class="bar wrapb fbar">${storeSeg()}${monthSel('mo', MO)}</div>${storeBox(boxes)}<p class="mut">${L('{0} người', rows.length)} · <b class="num">${money(sum)}</b></p>${wait ? `<p class="err wn">${L('Còn {0} công chưa chốt: quên ra ca hoặc OT cần xem lại. Xem ở Chấm công.', wait)}</p>` : ''}${otOver(rows)}${grid([[L('Nhân viên'), 'k'], [L('Vai trò'), ''], [L('Vị trí'), 'lo'], [L('Cửa hàng '), 'lo'], [L('Mức lương'), 'n'], [L('Giờ công'), 'n'], ['OT', 'n'], [L('Lương chính'), 'n'], [L('Nghỉ, lễ'), 'n lo'], [L('Tiền OT'), 'n'], [L('Thưởng, phạt '), 'n'], [L('Thực nhận'), 'n v b']], rows.map((r) => ({ attr: `data-u="${esc(r.id)}"`, c: [esc(r.name), roleTag(r), esc(posOf(r)), esc(placeOf(r)), payText(r) || `<span class="warnt">${L('chưa có mức lương')}</span>`, r.pay_type === 'month' ? '' : hm(r.reg), r.ot > OT_MAX ? `<span class="warnt">${oh(r.ot)}</span>` : r.ot ? oh(r.ot) : '', money(r.base), r.leave + r.special ? money(r.leave + r.special) : '', r.ot_pay ? money(r.ot_pay) : '', r.adj ? (r.adj > 0 ? '+' : '−') + money(Math.abs(r.adj)) : '', money(part(r)) + split(r) + (r.paid ? ` <small class="mut">${L('BL kế toán')}</small>` : '')] })), L('Chưa có nhân viên'))}<p class="mut">${rows.some((r) => r.paid) ? L('BL kế toán: theo bảng lương kế toán đã trả, Thực nhận = tổng thu nhập + bảo hiểm, công đoàn công ty đóng (thực lãnh của nhân viên thấp hơn). Người khác: ') : ''}${L('Chưa tính thuế, bảo hiểm và phụ cấp làm đêm.')}</p>`;
    boxClick(vPay); $('[name=mo]').onchange = (e) => { if (e.target.value) { MO = e.target.value; vPay(); } };
    $('#csv').onclick = () => saveCsv('gam-luong-' + MO, [[L('Tên'), L('Công ty'), L('Cửa hàng'), L('Vai trò'), L('Vị trí'), L('Cách trả lương'), L('Mức lương'), L('Giờ công'), L('Giờ OT'), L('Lương chính'), L('Nghỉ phép, nghỉ lễ có lương'), L('Ngày nghỉ, ngày lễ'), L('Tiền OT'), L('Thưởng, phạt'), L('Thực nhận')], ...rows.map((r) => [r.name, coNames(r), shopOf(r.store), L(r.role_name), posOf(r), r.pay_type === 'month' ? L('Theo tháng') : L('Theo giờ'), r.pay, (r.reg / 60).toFixed(2), (r.ot / 60).toFixed(2), r.base, r.leave, r.special, r.ot_pay, r.adj, part(r)])]);
    document.querySelectorAll('[data-u]').forEach((b) => (b.onclick = () => payDetail(byId(rows, b.dataset.u), ot_hour)));
  });
}
// ---- Nhân sự › Lương: Tổng hợp (mỗi người một dòng) và Chi tiết (một người: từng ngày trong tháng, hoặc từng tháng trong năm). Tách công thường, tăng ca, lễ tết ----
let HP = { view: 'sum', span: 'm', y: '', uid: '' };
const HCOLS = () => [[L('Giờ thường'), 'n'], [L('Giờ tăng ca'), 'n'], [L('Giờ lễ, tết'), 'n'], [L('Tiền công thường'), 'n'], [L('Tiền tăng ca'), 'n'], [L('Tiền lễ, tết'), 'n'], [L('Thưởng, phạt '), 'n lo'], [L('Thực lãnh'), 'n'], [L('Tổng thu nhập'), 'n v b']];
const HADD = (l) => l.reduce((t, r) => { for (const k of ['reg', 'ot', 'hol', 'reg_pay', 'ot_pay', 'hol_pay', 'adj', 'total', 'net']) t[k] = (t[k] || 0) + (r[k] || 0); t.part = t.part || r.net === null; return t; }, {});
const HCELL = (r) => [r.reg ? hm(r.reg) : '', r.ot ? oh(r.ot) : '', r.hol ? hm(r.hol) : '', r.reg_pay ? money(r.reg_pay) : '', r.ot_pay ? money(r.ot_pay) : '', r.hol_pay ? money(r.hol_pay) : '', r.adj ? (r.adj > 0 ? '+' : '−') + money(Math.abs(r.adj)) : '', r.net ? money(r.net) + (r.part ? '*' : '') : '', money(r.total)];
function vHpay() {
  const now = day().slice(0, 7); MO ||= now; HP.y ||= now.slice(0, 4); pickedStore();
  const yr = HP.span === 'y', one = HP.view === 'one', to = yr ? (HP.y + '-12' < now ? HP.y + '-12' : now) : MO, from = yr ? HP.y + '-01' : MO, mt = (m) => m.slice(5) + '/' + m.slice(0, 4);
  const staff = D.staff.filter((s) => !isTill(s) && inCo(s) && atStore(s) && (s.active || s.id === HP.uid)).sort((a, b) => a.name.localeCompare(b.name, 'vi')); if (one && !staff.some((s) => s.id === HP.uid)) HP.uid = staff[0]?.id || '';
  if (one && !HP.uid) { $('#sv').innerHTML = topBar() + `<div class="empty">${L('Chưa có nhân viên')}</div>`; return; }
  into(`/paylog?from=${from}&to=${to}${one ? '&uid=' + HP.uid : ''}`, ({ rows: all, days }) => {
    const rows = one ? all : all.filter(atStore).filter(inCo), seg = (k, l) => `<nav class="seg">${l.map(([v, t]) => `<button data-${k}="${v}" class="${v === HP[k === 'hv' ? 'view' : 'span'] ? 'on' : ''}">${t}</button>`).join('')}</nav>`;
    const bar = topBar(`${seg('hv', [['sum', L('Tổng hợp')], ['one', L('Chi tiết')]])}${seg('hs', [['m', L('Tháng ')], ['y', L('Năm')]])}${yr ? select(L('Năm'), 'hy', [0, 1].map((i) => String(+now.slice(0, 4) - i)).concat(+now.slice(0, 4) - 2 >= 2026 ? [String(+now.slice(0, 4) - 2)] : []).map((y) => [y, y]), HP.y) : monthSel('mo', MO)}${one ? select(L('Nhân viên'), 'hu', staff.map((s) => [s.id, s.name]), HP.uid) : ''}`);
    let html, csv, sumRow = (t, n = 1) => ({ c: [`<b>${t}</b>`, ...Array(n - 1).fill(''), ...HCELL(HADD(rows)).map((x) => (x ? `<b>${x}</b>` : ''))] });
    const paid = rows.some((r) => r.net !== null), note = `<p class="mut">${paid ? L('Tháng đã có bảng lương kế toán thì tiền lấy theo bảng đó (lễ tết nằm trong công thường); giờ lấy từ chấm công trên GAMPOS.') + ' ' : ''}${rows.some((r) => r.net === null) ? L('Tháng chưa có bảng lương kế toán: chưa tính thuế và bảo hiểm.') : ''}</p>`;
    if (!one) {
      const by = Object.values(Object.groupBy(rows, (r) => r.id)).map((l) => ({ ...l[0], ...HADD(l) })).filter((r) => r.total || r.reg || r.ot).sort((a, b) => a.name.localeCompare(b.name, 'vi'));
      csv = [[L('Nhân viên'), L('Cửa hàng'), ...HCOLS().map((c) => c[0].trim())], ...by.map((r) => [r.name, placeOf(r), ...['reg', 'ot', 'hol'].map((k) => (r[k] / 60).toFixed(2)), r.reg_pay, r.ot_pay, r.hol_pay, r.adj, r.net || '', r.total])];
      html = grid([[L('Nhân viên'), 'k'], [L('Cửa hàng '), 'lo'], ...HCOLS()], by.length ? [...by.map((r) => ({ attr: `data-hu="${esc(r.id)}"`, c: [esc(r.name), esc(placeOf(r)), ...HCELL(r)] })), sumRow(L('Tổng'), 2)] : [], L('Chưa có công nào'), 'nopg');
    } else if (yr) {
      csv = [[L('Tháng '), ...HCOLS().map((c) => c[0].trim())], ...rows.map((r) => [mt(r.m), ...['reg', 'ot', 'hol'].map((k) => (r[k] / 60).toFixed(2)), r.reg_pay, r.ot_pay, r.hol_pay, r.adj, r.net || '', r.total])];
      html = grid([[L('Tháng '), 'k'], ...HCOLS()], rows.length ? [...rows.map((r) => ({ attr: `data-hm="${r.m}"`, c: [mt(r.m), ...HCELL(r)] })), sumRow(L('Tổng'))] : [], L('Chưa có công nào'), 'nopg');
    } else {
      const s = HADD(rows), k = (t, v, m) => `<div class="kpi"><span>${t}</span><b>${v}</b><small>${m}</small></div>`;
      csv = [[L('Ngày'), L('Ca'), L('Cửa hàng'), L('Vào'), L('Ra'), L('Giờ thường'), L('Giờ tăng ca'), L('Giờ lễ, tết'), L('Tiền')], ...days.map((r) => [r.day, r.shift || '', shopOf(r.store), timeOf(r.t_in), r.t_out ? timeOf(r.t_out) : '', ...['reg', 'ot', 'hol'].map((x) => (r[x] / 60).toFixed(2)), r.pay])];
      html = `<div class="kpis svk">${k(L('Công thường'), hm(s.reg || 0), money(s.reg_pay || 0))}${k(L('Tăng ca'), oh(s.ot || 0), money(s.ot_pay || 0))}${k(L('Lễ, tết'), hm(s.hol || 0), money(s.hol_pay || 0))}${k(L('Tổng thu nhập'), money(s.total || 0), s.net ? L('Thực lãnh {0}', money(s.net)) : '')}</div>${grid([[L('Ngày '), 'k'], [L('Ca '), ''], [L('Cửa hàng '), 'lo'], [L('Vào'), 'n'], [L('Ra'), 'n'], [L('Giờ thường'), 'n'], [L('Giờ tăng ca'), 'n'], [L('Giờ lễ, tết'), 'n'], [L('Tiền'), 'n v']], days.map((r) => ({ c: [dayName(r.day), r.shift ? shiftPill(r.shift, shiftsOf(r.store)) : L('Không xếp ca'), esc(shopOf(r.store)), timeOf(r.t_in), r.t_out ? timeOf(r.t_out) : '…', r.reg ? hm(r.reg) : '', r.ot ? oh(r.ot) : '', r.hol ? hm(r.hol) : '', r.pay ? money(r.pay) : ''] })), L('Tháng này chưa có chấm công từng ngày trên GAMPOS'), 'nopg')}`;
    }
    acts(['csv', L('Tải ra Excel (CSV)')]);
    $('#sv').innerHTML = bar + html + note; boxClick(vHpay);
    const on = (q, ev, f) => document.querySelectorAll(q).forEach((b) => (b[ev] = () => { f(b); vHpay(); }));
    on('[data-hv]', 'onclick', (b) => (HP.view = b.dataset.hv)); on('[data-hs]', 'onclick', (b) => (HP.span = b.dataset.hs)); on('[name=mo]', 'onchange', (b) => b.value && (MO = b.value)); on('[name=hy]', 'onchange', (b) => (HP.y = b.value)); on('[name=hu]', 'onchange', (b) => (HP.uid = b.value));
    on('[data-hu]', 'onclick', (b) => { HP.uid = b.dataset.hu; HP.view = 'one'; }); on('[data-hm]', 'onclick', (b) => { MO = b.dataset.hm; HP.span = 'm'; });
    $('#csv').onclick = () => saveCsv('gam-luong-' + (one ? plain(byId(D.staff, HP.uid)?.name || '').replace(/ /g, '-') + '-' : '') + (yr ? HP.y : MO), csv);
  });
}
function payDetail(r, rate) {
  const marks = [...Object.entries(r.days).map(([k, n]) => `${markText(k)} ${n}`), r.late ? L('trễ {0} lần', r.late) : ''].filter(Boolean).join(' · '), where = Object.entries(r.where).filter(([k, n]) => k && n).map(([k, n]) => `${esc(shopOf(k))} ${hm(n)}`).join(' · ');
  const info = [marks, where && L('Giờ làm: {0}', where)].filter(Boolean).join('<br>');
  const pop = popup({ title: `${r.name} · ${MO.slice(5)}/${MO.slice(0, 4)}`, body: fg(`${payLines(r, rate, true)}${info ? `<p class="mut">${info}</p>` : ''}
    <h3>${L('Thêm thưởng hoặc phạt')}</h3>${select(L('Loại'), 'sign', [['1', L('Thưởng, phụ cấp')], ['-1', L('Trừ, ứng lương')]])}${field(L('Số tiền (đ)'), 'amount', '', VND + ' placeholder="0"')}${field(L('Lý do'), 'why', '', 'maxlength="120"')}`), buttons: [
    { label: L('Thêm'), cls: 'main', act: async () => { await api('PUT', '/adj/' + uid(), { uid: r.id, month: MO, amount: parseMoney(val(pop.main, 'amount')) * +val(pop.main, 'sign'), why: val(pop.main, 'why') }); pop.close(); vPay(); } }] });
  pop.main.querySelectorAll('[data-ad]').forEach((b) => (b.onclick = async () => { try { await api('DELETE', '/adj/' + b.dataset.ad); pop.close(); vPay(); } catch (e) { toast(e.message, true); } }));
}

// ---- Vai trò ----
const PERM = { sell: 'Bán hàng trên Cashier', orders: 'Xem đơn hôm nay trong Admin', report: 'Xem doanh thu và đơn mọi ngày', refund: 'Hoàn tiền, duyệt đơn lệch giá', menu: 'Sửa món, giá, topping', promo: 'Khuyến mãi', clients: 'Khách hàng', staff: 'Nhân viên, xếp ca, chấm công', pay: 'Xem và tính lương', settings: 'Cài đặt quán, máy in, ngân hàng', stock: 'Xem tồn kho, mua hàng', money: 'Chốt két, chi phí, lãi lỗ' };
// Quyền kho (bộ tài liệu GAM 20/12/2026, file 05 mục 9). Máy chủ kiểm tra từng quyền; không gửi giá vốn cho tài khoản không có quyền xem
const KPERM = { cost: 'Xem giá vốn, lãi gộp', price: 'Xem / sửa giá nguyên liệu, bao bì', recipe: 'Sửa, áp dụng công thức', catalog: 'Sửa danh mục, đơn vị', count: 'Nhập số đếm', count_book: 'Thấy số sổ trong lúc đếm', loss: 'Xem hao hụt', adjust: 'Duyệt điều chỉnh kho', purchase: 'Nhập mua, chuyển kho', receive: 'Xác nhận nhận hàng tại quán', transfer_fix: 'Xử lý số lệch khi giao', waste: 'Ghi hủy / test / nội bộ', togo: 'Bấm "Khách đổi sang mang đi"', void_mark: 'Đánh dấu bill sai, chờ hủy', pay_fix: 'Sửa hình thức thanh toán', void: 'Hủy bill đã thanh toán', period: 'Khóa / mở kỳ', einv: 'Xử lý hoá đơn điện tử' };
// Thiết lập › Phân quyền: bảng vai trò × mục Admin. Tick mục nào thì người giữ vai trò thấy mục đó; tick xong tự thêm quyền cơ bản để mở được các trang trong mục. Bấm tên vai trò để sửa quyền chi tiết
const SECT_NEED = (g) => [...new Set(Object.entries(MENU.find(([k]) => k === g)[2]).map(([, t]) => t[1][0]).filter((p) => p !== 'owner'))]; // quyền cơ bản của một mục: quyền đầu của mỗi trang
// Icon vai trò (emoji) chọn trong Sửa vai trò, hiện trước tên vai trò ở Đội ngũ, Lương, Phân quyền
const ROLE_ICONS = ['☕', '🧑‍🍳', '🧋', '🧾', '💰', '📦', '🛒', '📣', '🧹', '🔧', '🧑‍💼', '📊', '🏪', '🛵', '🖥️', '⭐'];
const roleTag = (x) => { const r = byId(D.roles, x.role), ic = r?.icon ? `<span class="ric" aria-hidden="true">${esc(r.icon)}</span>` : ''; return ic + esc(L(x.role_name || r?.name || '')); };
function vRoles() {
  const n = (id) => D.staff.filter((s) => s.role === id && s.active).length, groups = MENU.filter(([g]) => g !== 'set');
  acts(['n', L('Thêm vai trò')]);
  const yes = `<svg class="yes1" viewBox="0 0 16 16" role="img" aria-label="${L('Có')}"><path d="M3 8.500l3.500 3.500L13 4.500"/></svg>`;
  const on = (r, g) => !r.menus || r.menus.includes(g), cell = (r, g) => `<input type="checkbox" data-rm="${esc(r.id)}" data-g="${g}" ${on(r, g) ? 'checked' : ''} aria-label="${esc(L(r.name))} · ${L(groups.find(([k]) => k === g)[1].trim())}">`;
  const boss1 = D.staff.find((x) => x.super), owners = D.staff.filter((x) => x.role === 'owner' && x.active);
  const superBox = `<section class="fsec"><div class="fsh"><b>${L('Chủ')}</b>: ${boss1 ? esc(boss1.name) : L('chưa đặt (mọi Quản lý đều là Chủ)')} · <span class="mut">${L('Chỉ Chủ mới thêm, sửa, cho nghỉ, đặt PIN các Quản lý khác và sửa trang này. Quản lý khác quản nhân viên, không đụng được tài khoản Quản lý.')}</span>${user.super ? ` <button class="btn sm" id="sup">${L('Chuyển quyền Chủ')}</button>` : ''}</div></section>`;
  $('#sv').innerHTML = `${superBox}<p class="mut">${L('Tick mục nào thì người giữ vai trò thấy mục đó trong Admin. Thiết lập chỉ Quản lý thấy. Bấm tên vai trò để sửa quyền chi tiết (hoàn tiền, giá vốn, kho…).')}${user.super ? '' : ` <b>${L('Bạn không phải Chủ nên chỉ xem.')}</b>`}</p>${grid([[L('Vai trò'), 'k'], [L('Số người'), 'n'], ...groups.map(([, t]) => [L(t.trim()), 'c'])], [{ c: [L('Quản lý'), n('owner'), ...groups.map(() => yes)] }, ...D.roles.map((r) => ({ c: [`<button class="tk" data-r="${esc(r.id)}">${roleTag({ role: r.id, role_name: r.name })}</button>`, n(r.id), ...groups.map(([g]) => cell(r, g))] }))], '', 'sc')}`;
  $('#n').onclick = () => editRole(); if (!user.super) { $('#n').hidden = true; document.querySelectorAll('[data-rm]').forEach((c) => (c.disabled = true)); }
  if ($('#sup')) $('#sup').onclick = () => { const pop = popup({ title: L('Chuyển quyền Chủ'), body: `<p>${L('Người được chuyển sẽ là Chủ duy nhất; bạn vẫn là Quản lý nhưng không sửa được Quản lý khác và phân quyền nữa.')}</p>${select(L('Chuyển cho'), 'to', owners.filter((x) => x.id !== user.id).map((x) => [x.id, x.name]), '')}`, buttons: [{ label: L('Chuyển'), cls: 'bad', act: async () => { const to = val(pop.main, 'to'); if (!to) throw new Error(L('Chọn người')); if (!confirm(L('Chuyển quyền Chủ cho {0}? Không tự lấy lại được.', byId(D.staff, to).name))) return; await api('PUT', '/super/' + to); pop.close(); logout(); } }] }); };
  document.querySelectorAll('[data-r]').forEach((b) => (b.onclick = () => editRole(byId(D.roles, b.dataset.r))));
  document.querySelectorAll('[data-rm]').forEach((c) => (c.onchange = async () => {
    const r = byId(D.roles, c.dataset.rm), menus = groups.map(([g]) => g).filter((g) => (g === c.dataset.g ? c.checked : on(r, g))), perms = [...new Set([...r.perms, ...(c.checked ? SECT_NEED(c.dataset.g) : [])])];
    try { await api('PUT', '/roles/' + r.id, { name: r.name, icon: r.icon || '', perms, menus, pay_type: r.pay_type || 'hour', pay_trial: r.pay_trial || 0, pay_official: r.pay_official || 0 }); r.menus = menus; r.perms = perms; toast(L('Đã lưu')); } catch (e) { c.checked = !c.checked; toast(e.message, true); }
  }));
}
function editRole(r) {
  const pop = popup({ big: true, title: r ? L('Sửa vai trò') : L('Thêm vai trò'), body: fg(`${wide(field(L('Tên vai trò'), 'name', r ? L(r.name) : '', 'maxlength="40"'))}<div class="f"><span>${L('Icon')}</span><div class="opts ricp">${ROLE_ICONS.map((i) => `<button type="button" data-ic="${i}" aria-pressed="${r?.icon === i}">${i}</button>`).join('')}</div></div><section class="fs"><h4>${L('Được làm gì')}</h4>${Object.entries(PERM).map(([k, t]) => check(L(t), 'p_' + k, r?.perms.includes(k))).join('')}</section><section class="fs"><h4>${L('Quyền kho')}</h4>${Object.entries(KPERM).map(([k, t]) => check(L(t), 'p_' + k, r?.perms.includes(k))).join('')}</section>${r ? `<p class="mut">${L('Đổi quyền thì người giữ vai trò này phải đăng nhập lại.')}</p>` : ''}`), buttons: [...(r ? [del('/roles/' + r.id, () => pop)] : []),
    { label: L('Lưu'), cls: 'main', act: async () => { const nm = val(pop.main, 'name'); await api('PUT', '/roles/' + (r?.id || uid()), { name: r && nm === L(r.name) ? r.name : nm, icon: $('.ricp [aria-pressed=true]', pop.main)?.dataset.ic || '', perms: [...Object.keys(PERM), ...Object.keys(KPERM)].filter((k) => val(pop.main, 'p_' + k)), menus: r?.menus || null, pay_type: r?.pay_type || 'hour', pay_trial: r?.pay_trial || 0, pay_official: r?.pay_official || 0 }); pop.close(); reload(); } }] });
  pop.main.querySelectorAll('[data-ic]').forEach((b) => (b.onclick = () => { const on = b.getAttribute('aria-pressed') === 'true'; pop.main.querySelectorAll('[data-ic]').forEach((x) => x.setAttribute('aria-pressed', 'false')); b.setAttribute('aria-pressed', String(!on)); }));
}
