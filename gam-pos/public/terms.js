// Lịch thanh toán mua hàng của công ty, dùng chung máy chủ và admin để hai bên tính ra cùng một hạn trả.
// pay_terms: {kind: 'now' trả ngay khi nhận hoá đơn | 'weekly' hàng tuần vào thứ dow (1 = Thứ 2 … 7 = Chủ nhật) | 'monthly' hàng tháng ngày dom | 'days' sau days ngày kể từ ngày hoá đơn}
const payTermsOf = (c) => { const v = c?.pay_terms; if (v && typeof v === 'object') return v.kind ? v : null; try { const o = JSON.parse(v || 'null'); return o && o.kind ? o : null; } catch { return null; } };
// Hạn trả tính từ ngày hoá đơn (YYYY-MM-DD). Hàng tuần: thứ X gần nhất kể từ ngày đó (trùng thì lấy luôn). Hàng tháng: ngày X tháng này nếu chưa qua, không thì tháng sau; tháng ngắn lấy ngày cuối
function dueOf(t, day) {
  if (!t || !day) return ''; const d = new Date(day + 'T00:00:00Z'), iso = (x) => x.toISOString().slice(0, 10), add = (n) => { const x = new Date(d); x.setUTCDate(x.getUTCDate() + n); return iso(x); };
  if (t.kind === 'now') return day;
  if (t.kind === 'days') return add(t.days || 0);
  if (t.kind === 'weekly') { const w = d.getUTCDay() || 7; return add(((t.dow || 4) - w + 7) % 7); }
  if (t.kind === 'monthly') { const y = d.getUTCFullYear(), m = d.getUTCMonth(), last = (yy, mm) => new Date(Date.UTC(yy, mm + 1, 0)).getUTCDate(), dom = t.dom || 1, cur = Math.min(dom, last(y, m)); if (cur >= d.getUTCDate()) return iso(new Date(Date.UTC(y, m, cur))); return iso(new Date(Date.UTC(y, m + 1, Math.min(dom, last(y, m + 1))))); }
  return '';
}
// Mô tả ngắn: "Hàng tuần, Thứ 5" …; L là hàm dịch của trang (máy chủ truyền x => x)
const termsText = (t, L = (x) => x) => { const DOW = ['', L('Thứ 2'), L('Thứ 3'), L('Thứ 4'), L('Thứ 5'), L('Thứ 6'), L('Thứ 7'), L('Chủ nhật')]; return !t ? L('Chưa đặt lịch') : t.kind === 'now' ? L('Trả ngay khi nhận hoá đơn') : t.kind === 'weekly' ? `${L('Hàng tuần')}, ${DOW[t.dow || 4]}` : t.kind === 'monthly' ? L('Hàng tháng, ngày {0}', t.dom || 1) : L('Sau {0} ngày kể từ ngày hoá đơn', t.days || 0); };
if (typeof module === 'object') module.exports = { payTermsOf, dueOf, termsText };
