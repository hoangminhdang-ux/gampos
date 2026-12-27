// Tính công và lương. Toàn bộ theo giờ Việt Nam.
export const DAY_MIN = 480, SLACK = 10; // một ngày công 8 tiếng; OT nhập lệch tối đa 10 phút so với giờ làm thật thì vẫn nhận
const mins = (a, b) => Math.max(0, Math.floor((b - a) / 60000));

// Công của một lần vào ca: reg = phút công thường, extra = phút làm thêm đo được, late = phút đi trễ.
// used: phút công thường đã tính ở các lần vào ca trước trong cùng ngày, để cả ngày không quá 8 tiếng.
export function workOf(c, used = 0) {
  if (!c.t_out) return { reg: 0, extra: 0, late: 0 };
  if (c.plan_ot) return { reg: 0, extra: mins(c.t_in, c.t_out), late: 0 }; // ca tăng ca đã xếp: cả ca là làm thêm
  let w1 = 0, w2 = 0;
  if (c.t1 && c.t2) {
    w1 = Date.parse(`${c.day}T${c.t1}:00+07:00`); w2 = Date.parse(`${c.day}T${c.t2}:00+07:00`);
    if (w2 <= w1) w2 += 864e5;
    if (c.t_in >= w2 || c.t_out <= w1) w1 = w2 = 0; // làm ngoài giờ ca hẳn thì tính như không có ca
  }
  // Vào sớm không tính thêm. Về trễ, hoặc quá 8 tiếng trong ngày, là làm thêm.
  const inside = w1 ? mins(Math.max(c.t_in, w1), Math.min(c.t_out, w2)) : mins(c.t_in, c.t_out), reg = Math.min(inside, Math.max(0, DAY_MIN - used));
  const late = w1 ? mins(w1, c.t_in) : 0;
  return { reg, extra: inside - reg + (w1 ? mins(w2, c.t_out) : 0), late: late >= 5 && !used ? late : 0 };
}
// Tính công cho nhiều dòng, cộng dồn theo từng người từng ngày
export function workAll(rows) {
  const used = {};
  const done = new Map([...rows].sort((a, b) => a.t_in - b.t_in).map((c) => { const k = c.uid + c.day, w = workOf(c, used[k]); used[k] = (used[k] || 0) + w.reg; return [c, w]; }));
  return rows.map((c) => ({ ...c, ...done.get(c) }));
}

// Vị trí trong một ngày: từ ngày since là chính thức, trước đó là thử việc
export const official = (u, day) => !!u.since && day >= u.since;

// Lương một người trong tháng. Theo giờ: giờ công x lương giờ của vị trí hôm đó (rates = { trial, official }) + giờ OT x mức OT chung. Theo tháng: đúng mức lương tháng, lên chính thức giữa tháng thì chia theo số ngày.
// off: các ngày nghỉ phép năm và nghỉ lễ có lương, mỗi ngày tính 8 tiếng
export function salaryOf(u, rows, adj, otHour, off = [], rates = { trial: 0, official: 0 }, month = '') {
  const bonus = adj.reduce((s, a) => s + a.amount, 0), r = Math.round, reg = rows.reduce((s, c) => s + c.reg + (c.plus || 0), 0);
  const kind = (day) => (official(u, day) ? 'official' : 'trial');
  if (u.pay_type === 'month') {
    const all = new Date(+month.slice(0, 4), +month.slice(5), 0).getDate(), n = { trial: 0, official: 0 };
    for (let d = 1; d <= all; d++) n[kind(`${month}-${String(d).padStart(2, '0')}`)]++;
    const parts = ['trial', 'official'].filter((k) => n[k]).map((k) => ({ kind: k, days: n[k], all, pay: rates[k], sum: r((rates[k] * n[k]) / all) })), base = parts.reduce((s, p) => s + p.sum, 0);
    return { reg, ot: 0, base, leave: 0, special: 0, ot_pay: 0, adj: bonus, total: base + bonus, pending: 0, parts };
  }
  const sum = { trial: 0, official: 0 };
  let ot = 0, otPay = 0, special = 0, pending = 0;
  for (const c of rows) {
    const o = (c.t_out && c.ot) || 0, k = kind(c.day);
    sum[k] += c.reg + (c.plus || 0); // giờ dư Quản lý duyệt tính lương thường
    ot += o;
    if (!c.t_out || (c.claim && c.ot == null)) pending++;
    special += (c.reg / 60) * rates[k] * ((c.rate - 100) / 100); // phần cộng thêm ngày nghỉ, ngày lễ
    otPay += (o / 60) * otHour * (c.rate / 100);
  }
  const parts = ['trial', 'official'].filter((k) => sum[k]).map((k) => ({ kind: k, reg: sum[k], pay: rates[k], sum: r((sum[k] / 60) * rates[k]) }));
  const base = parts.reduce((s, p) => s + p.sum, 0), leave = r(off.reduce((s, d) => s + (DAY_MIN / 60) * rates[kind(d)], 0));
  return { reg, ot, base, leave, special: r(special), ot_pay: r(otPay), adj: bonus, total: base + leave + r(special) + r(otPay) + bonus, pending, parts };
}
