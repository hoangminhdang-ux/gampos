// Hoá đơn điện tử khởi tạo từ máy tính tiền (NĐ 254/2026, TT 91/2026). Mỗi bill thanh toán xong xếp vào hàng đợi einvs,
// máy chủ gửi dần tới nhà cung cấp HĐĐT của công ty bán (companies.einv) và nhận ký hiệu, số, mã tra cứu về. Không cần chữ ký số.
// Gom cuối ngày: bill xếp hàng với giờ gửi = giờ gom của công ty (mặc định 23:00) cùng ngày bán; tới giờ thì gửi lần lượt, mỗi bill một hoá đơn. Trước giờ gom sửa được người mua, hình thức trả tiền; bill huỷ thì không xuất.
// Hoá đơn đã phát hành rồi mà bill đổi (huỷ, hoàn, thêm MST, đổi cách trả) thì nằm ở trạng thái hold, có người bấm mới gửi huỷ / thay thế.
// Nhà cung cấp: MISA meInvoice (API v3). Chế độ sandbox: chưa có tài khoản, tự sinh số giả để chạy thử toàn bộ quy trình.
import { seal, open } from './mepos.js';
import { vatRate } from './vat.js';

const MISA = { test: 'https://testapi.meinvoice.vn/api/v3', live: 'https://api.meinvoice.vn/api/v3' };
const PATH = 'code/itg/invoicepublished/publishinvoicecalculatingmachine', PATH_DEL = 'code/itg/invoicepublished/delete'; // đường dẫn theo tài liệu MISA "Tạo và phát hành hóa đơn với máy tính tiền"; sửa ở Thiết lập › Công ty nếu MISA đổi
const LOOKUP = 'https://meinvoice.vn/tra-cuu/?code=';
const MAX_TRY = 6, RETRY = 90000;
export let EINV_DUE = 0; // có hàng đợi: fetch() gọi tick ngay sau khi trả lời
const put = (DB, k, v) => DB.prepare('INSERT INTO settings (k, v) VALUES (?, ?) ON CONFLICT(k) DO UPDATE SET v = excluded.v').bind(k, String(v)).run();
const get = async (DB, k) => (await DB.prepare('SELECT v FROM settings WHERE k = ?').bind(k).first())?.v ?? '';

export function einvConf(c) {
  let x = {}; try { x = JSON.parse(c?.einv || '{}'); } catch {}
  return { on: !!x.on, mode: ['sandbox', 'test', 'live'].includes(x.mode) ? x.mode : 'sandbox', appid: x.appid || '', user: x.user || '', pass: x.pass || '', series: x.series || '', hour: /^([01]\d|2[0-3]):[0-5]\d$/.test(x.hour || '') ? x.hour : '23:00', base: x.base || '', path: x.path || '', path_del: x.path_del || '' };
}
export const einvPublic = (c) => { const { pass, ...x } = einvConf(c); return { ...x, has_pass: !!pass }; }; // cho Admin, không trả mật khẩu
export async function einvSave(env, c, d) {
  const old = einvConf(c), s = (v, n) => String(v ?? '').trim().slice(0, n);
  const x = { on: !!d.on, mode: ['sandbox', 'test', 'live'].includes(d.mode) ? d.mode : 'sandbox', appid: s(d.appid, 120), user: s(d.user, 120), pass: old.pass, series: s(d.series, 12).toUpperCase(), hour: /^([01]\d|2[0-3]):[0-5]\d$/.test(d.hour || '') ? d.hour : old.hour, base: s(d.base, 120), path: s(d.path, 160), path_del: s(d.path_del, 160) };
  if (x.base && !/^https:\/\/[^\s"'<>]+$/.test(x.base)) throw new Error('Địa chỉ API phải bắt đầu bằng https://');
  if (x.series && !/^[A-Z0-9]{6,8}$/.test(x.series)) throw new Error('Ký hiệu hoá đơn gồm 6–8 ký tự, ví dụ C26MGC');
  if (typeof d.pass === 'string' && d.pass) { x.pass = await seal(env, d.pass.slice(0, 200)); await put(env.DB, 'einv_tok:' + c.id, ''); }
  if (x.on && x.mode !== 'sandbox' && !(x.appid && x.user && x.pass)) throw new Error('Nhập AppID, tài khoản và mật khẩu MISA, hoặc chọn chế độ thử');
  return JSON.stringify(x);
}

// ---- Số tiền bằng chữ ----
const D1 = ['không', 'một', 'hai', 'ba', 'bốn', 'năm', 'sáu', 'bảy', 'tám', 'chín'];
function three(n, full) {
  const a = Math.floor(n / 100), b = Math.floor((n % 100) / 10), c = n % 10, o = [];
  if (full || a) o.push(D1[a], 'trăm');
  if (b === 0) { if (c && (full || a)) o.push('lẻ'); } else if (b === 1) o.push('mười'); else o.push(D1[b], 'mươi');
  if (c) o.push(b === 0 ? D1[c] : c === 1 && b > 1 ? 'mốt' : c === 5 && b ? 'lăm' : c === 4 && b > 1 ? 'tư' : D1[c]);
  return o.join(' ');
}
export function words(n) {
  n = Math.round(Math.abs(n)); if (!n) return 'Không đồng';
  const U = ['', ' nghìn', ' triệu', ' tỷ'], parts = []; let i = 0;
  while (n > 0) { const p = n % 1000; if (p) parts.unshift(three(p, n >= 1000) + U[i]); else if (i === 3 && n >= 1000) parts.unshift('tỷ'); n = Math.floor(n / 1000); i++; }
  const t = parts.join(' ').replace(/\s+/g, ' ').trim();
  return t.charAt(0).toUpperCase() + t.slice(1) + ' đồng';
}

// ---- Dựng hoá đơn từ bill: giá đã gồm VAT, giảm giá chia đều theo tiền dòng, mỗi dòng tách thuế theo mức của nhóm món ----
export function invoiceLines(o, catVat, itemCat, plan) {
  const lines = JSON.parse(o.lines).filter((l) => l.qty > 0), sumOf = (l) => l.sum ?? Math.round((l.unit ?? 0) * l.qty), gross = lines.reduce((n, l) => n + sumOf(l), 0) || 1, day = o.day;
  let left = o.total; const out = lines.map((l, i) => {
    const sum = sumOf(l), amt = i === lines.length - 1 ? left : Math.round((o.total * sum) / gross); left -= amt;
    const c = catVat.get(l.cat ?? itemCat.get(l.item) ?? '') ?? '', r = c === 'none' ? 0 : c ? Number(c) : vatRate(plan, day), tax = Math.round((amt * r) / (100 + r));
    const name = [l.name, l.size && (typeof l.size === 'string' ? l.size : l.size.name) ? `(${typeof l.size === 'string' ? l.size : l.size.name})` : '', l.tops?.length ? '+ ' + l.tops.map((t) => t.name).join(', ') : ''].filter(Boolean).join(' ');
    return { name, unit: l.hour ? 'Giờ' : 'Ly', qty: l.qty, gross: amt, net: amt - tax, vat: tax, rate: c === 'none' ? 'KCT' : r + '%' };
  });
  return out;
}
function misaBody(ref, o, lines, co, cfg, buyer, orig) {
  const net = lines.reduce((n, l) => n + l.net, 0), vat = lines.reduce((n, l) => n + l.vat, 0), day = o.day;
  const rates = {}; for (const l of lines) { rates[l.rate] ??= { VATRateName: l.rate, AmountWithoutVATOC: 0, VATAmountOC: 0 }; rates[l.rate].AmountWithoutVATOC += l.net; rates[l.rate].VATAmountOC += l.vat; }
  const inv = {
    RefID: ref, InvSeries: cfg.series, InvoiceName: 'Hóa đơn giá trị gia tăng khởi tạo từ máy tính tiền', InvDate: day, CurrencyCode: 'VND', ExchangeRate: 1,
    PaymentMethodName: o.mode === 'cash' ? 'Tiền mặt' : 'Chuyển khoản', IsInvoiceCalculatingMachine: true,
    SellerLegalName: co.legal || co.name, SellerTaxCode: co.tax, SellerAddress: co.address,
    ...(buyer?.tax ? { BuyerLegalName: buyer.legal, BuyerTaxCode: buyer.tax, BuyerAddress: buyer.address, BuyerEmail: buyer.email || '', ContactName: buyer.legal } : buyer?.idno ? { BuyerLegalName: '', BuyerFullName: buyer.legal, BuyerCode: buyer.idno, BuyerAddress: buyer.address, BuyerEmail: buyer.email || '', ContactName: buyer.legal } : { BuyerLegalName: '', BuyerFullName: 'Khách lẻ không lấy hoá đơn' }), // cá nhân, hộ kinh doanh không có MST: tên + căn cước
    ...(orig ? { ReferenceType: 1, OrgInvoiceType: 1, OrgInvTemplateNo: orig.series.slice(0, 1), OrgInvSeries: orig.series.slice(1), OrgInvNo: orig.no, OrgInvDate: orig.day, InvoiceNote: 'Thay thế do bổ sung thông tin người mua' } : {}),
    TotalSaleAmountOC: net, TotalSaleAmount: net, TotalDiscountAmountOC: 0, TotalDiscountAmount: 0, TotalAmountWithoutVATOC: net, TotalAmountWithoutVAT: net, TotalVATAmountOC: vat, TotalVATAmount: vat, TotalAmountOC: net + vat, TotalAmount: net + vat, TotalAmountInWords: words(net + vat),
    OriginalInvoiceDetail: lines.map((l, i) => ({ ItemType: 1, LineNumber: i + 1, SortOrder: i + 1, ItemName: l.name, UnitName: l.unit, Quantity: l.qty, UnitPrice: Math.round((l.net / l.qty) * 100) / 100, UnitPriceAfterTax: Math.round((l.gross / l.qty) * 100) / 100, AmountOC: l.net, Amount: l.net, AmountWithoutVATOC: l.net, AmountAfterTax: l.gross, VATRateName: l.rate, VATAmountOC: l.vat, VATAmount: l.vat })),
    TaxRateInfo: Object.values(rates),
  };
  return [{ RefID: ref, OrgInvoiceData: inv, OriginalInvoiceData: inv, IsSendEmail: false }];
}

// ---- MISA meInvoice ----
class EvErr extends Error { constructor(m, relogin) { super(m); this.relogin = relogin; } }
const base = (cfg) => (cfg.base || MISA[cfg.mode] || MISA.test).replace(/\/+$/, '');
async function misaToken(env, co, cfg, fresh) {
  const k = 'einv_tok:' + co.id; if (!fresh) { const t = await get(env.DB, k); if (t) { try { const { v, at } = JSON.parse(t); if (Date.now() - at < 13 * 864e5) return open(env, v); } catch {} } }
  const pass = await open(env, cfg.pass); if (!cfg.appid || !cfg.user || !pass) throw new EvErr('Chưa nhập AppID, tài khoản MISA');
  const r = await fetch(base(cfg) + '/auth/token', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ appid: cfg.appid, taxcode: co.tax, username: cfg.user, password: pass }), signal: AbortSignal.timeout(20000) });
  const j = await r.json().catch(() => null);
  if (!j?.Success || !j.Data) throw new EvErr('MISA không nhận đăng nhập: ' + (j?.ErrorCode || j?.Errors?.[0] || r.status));
  await put(env.DB, k, JSON.stringify({ v: await seal(env, j.Data), at: Date.now() }));
  return j.Data;
}
async function misaCall(env, co, cfg, path, body, again = true) {
  const tok = await misaToken(env, co, cfg, !again), r = await fetch(`${base(cfg)}/${path.replace(/^\/+/, '')}`, { method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + tok, CompanyTaxCode: co.tax }, body: JSON.stringify(body), signal: AbortSignal.timeout(30000) });
  const t = await r.text(); let j = null; try { j = JSON.parse(t); } catch {}
  if (r.status === 401 || j?.ErrorCode === 'TokenExpiredCode') { if (again) return misaCall(env, co, cfg, path, body, false); throw new EvErr('MISA từ chối phiên đăng nhập'); }
  if (!r.ok || !j) throw new EvErr(`MISA trả lỗi ${r.status} ở ${path}: ${t.slice(0, 160)}`);
  if (!j.Success) throw new EvErr(`MISA: ${j.ErrorCode || ''} ${Array.isArray(j.Errors) ? j.Errors.join('; ') : j.Errors || ''}`.trim());
  let d = j.Data; if (typeof d === 'string') { try { d = JSON.parse(d); } catch {} }
  return d;
}
const pick = (o, ...keys) => { for (const k of keys) { const f = Object.keys(o || {}).find((x) => x.toLowerCase() === k.toLowerCase()); if (f && o[f] != null && o[f] !== '') return String(o[f]); } return ''; };

export async function einvTest(env, co) { // Admin bấm Kiểm tra: đăng nhập MISA lấy token mới
  const cfg = einvConf(co); if (cfg.mode === 'sandbox') return { ok: true, note: 'Chế độ thử, không gọi MISA' };
  if (!co.tax) throw new EvErr('Công ty chưa có mã số thuế');
  await misaToken(env, co, cfg, true); return { ok: true, note: 'Đã đăng nhập MISA' };
}

// ---- Hàng đợi ----
async function orderCo(env, oid) {
  const o = await env.DB.prepare('SELECT o.*, s.company, s.name store_name, s.einv_from FROM orders o LEFT JOIN stores s ON s.id = o.store WHERE o.id = ?').bind(oid).first(); if (!o) return null;
  const co = o.company ? await env.DB.prepare('SELECT * FROM companies WHERE id = ?').bind(o.company).first() : null;
  return { o, co, cfg: co ? einvConf(co) : null };
}
const lastOk = (env, oid) => env.DB.prepare("SELECT * FROM einvs WHERE oid = ?1 AND kind IN ('new', 'replace') AND st = 'ok' AND NOT EXISTS (SELECT 1 FROM einvs c WHERE c.of_id = einvs.id AND c.kind = 'cancel' AND c.st = 'ok') ORDER BY done_at DESC LIMIT 1").bind(oid).first();
const dueAt = (day, hour) => Date.parse(`${day}T${hour}:00+07:00`);
export async function einvQueue(env, oid, nowOn) { // bill mới thanh toán xong: chờ tới giờ gom. nowOn: người bấm xuất ngay
  const x = await orderCo(env, oid); if (!x?.cfg?.on || x.o.refund_at || !(x.o.total > 0) || (x.o.einv_from && x.o.day < x.o.einv_from)) return false; // bill 0đ, bill trước ngày bắt đầu của quán: không phát hành
  const had = await env.DB.prepare("SELECT id, st FROM einvs WHERE oid = ? AND kind = 'new' AND st IN ('wait', 'err', 'ok') LIMIT 1").bind(oid).first();
  if (had) { if (nowOn && had.st !== 'ok') { await env.DB.prepare("UPDATE einvs SET st = 'wait', at = ?2, tries = 0 WHERE id = ?1").bind(had.id, Date.now()).run(); EINV_DUE = 1; } return true; }
  const at = nowOn ? Date.now() : Math.max(Date.now(), dueAt(x.o.day, x.cfg.hour));
  await env.DB.prepare("INSERT INTO einvs (id, oid, company, kind, st, at, total, buyer, mode) VALUES (?1, ?2, ?3, 'new', 'wait', ?4, ?5, ?6, ?7)").bind(crypto.randomUUID(), oid, x.co.id, at, x.o.total, x.o.buyer || null, x.cfg.mode).run();
  if (at <= Date.now()) EINV_DUE = 1; return true;
}
// Bill đổi sau khi đã có hoá đơn: tạo việc "Cần xử lý" (hold), không tự gửi
async function hold(env, ok, kind, x, why, buyer) {
  if (await env.DB.prepare("SELECT 1 FROM einvs WHERE of_id = ?1 AND kind = 'cancel' AND st IN ('hold', 'wait', 'err', 'ok')").bind(ok.id).first()) return false;
  const old = await env.DB.prepare("SELECT id FROM einvs WHERE of_id = ?1 AND st = 'hold'").bind(ok.id).first();
  if (old) await env.DB.prepare('UPDATE einvs SET kind = ?2, buyer = ?3, err = ?4, total = ?5 WHERE id = ?1').bind(old.id, kind, buyer ?? null, why, x.o.total).run();
  else await env.DB.prepare("INSERT INTO einvs (id, oid, company, kind, st, at, of_id, total, buyer, mode, err) VALUES (?1, ?2, ?3, ?4, 'hold', ?5, ?6, ?7, ?8, ?9, ?10)").bind(crypto.randomUUID(), ok.oid, ok.company, kind, Date.now(), ok.id, x.o.total, buyer ?? null, ok.mode, why).run();
  return true;
}
export async function einvCancel(env, oid) { // bill huỷ hoặc hoàn tiền: bỏ hoá đơn đang chờ; đã phát hành thì chờ người bấm huỷ
  await env.DB.prepare("UPDATE einvs SET st = 'skip', err = 'Bill đã huỷ' WHERE oid = ?1 AND st IN ('wait', 'err') AND kind <> 'cancel'").bind(oid).run();
  const ok = await lastOk(env, oid), x = ok && (await orderCo(env, oid)); return ok ? hold(env, ok, 'cancel', x, 'Bill đã huỷ hoặc hoàn tiền') : false;
}
export async function einvPay(env, oid) { const ok = await lastOk(env, oid), x = ok && (await orderCo(env, oid)); return ok ? hold(env, ok, 'replace', x, 'Đổi hình thức thanh toán', x.o.buyer) : false; } // hoá đơn có in hình thức thanh toán
// Khách lấy hoá đơn công ty: lưu vào bill; đã xuất rồi thì lập hoá đơn thay thế, đang chờ thì gửi theo thông tin mới
export function parseBuyer(d) { // thông tin công ty của khách trên hoá đơn → chuỗi JSON
  // Công ty: mã số thuế bắt buộc. Hộ kinh doanh: căn cước bắt buộc, mã số thuế nếu có. Cá nhân: căn cước
  const kind = ['co', 'hkd', 'person'].includes(d?.kind) ? d.kind : d?.idno && !d?.tax ? 'person' : 'co';
  const tax = kind === 'person' ? '' : String(d?.tax || '').replace(/[\s.]/g, ''), idno = kind === 'co' ? '' : String(d?.idno || '').replace(/[\s.]/g, ''), legal = String(d?.legal || '').trim().slice(0, 160), address = String(d?.address || '').trim().slice(0, 240), email = String(d?.email || '').trim().toLowerCase().slice(0, 120);
  if ((kind === 'co' || tax) && !/^\d{10}(-\d{3})?$/.test(tax)) throw new EvErr('Mã số thuế gồm 10 số, chi nhánh thêm -3 số');
  if (kind !== 'co' && !/^\d{12}$/.test(idno)) throw new EvErr('Số căn cước gồm 12 số');
  if (legal.length < (kind === 'co' ? 4 : 2)) throw new EvErr(kind === 'co' ? 'Nhập tên công ty trên hoá đơn' : 'Nhập tên trên hoá đơn'); if (address.length < 6) throw new EvErr('Nhập địa chỉ');
  if (email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) throw new EvErr('Email chưa đúng');
  return JSON.stringify({ kind, tax, idno, legal, address, email });
}
// Khách công ty: ghi/ cập nhật theo mã số thuế mỗi lần có hoá đơn công ty; có số điện thoại thì gắn cá nhân đó với công ty
const plainText = (t) => String(t || '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/đ/g, 'd');
export async function upsertBuyer(DB, buyer, now, phone) {
  if (!buyer?.tax) return;
  await DB.prepare("INSERT INTO buyers (tax, legal, address, email, find, created, last) VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?6) ON CONFLICT(tax) DO UPDATE SET legal = ?2, address = ?3, email = CASE WHEN ?4 <> '' THEN ?4 ELSE buyers.email END, find = ?5, last = ?6").bind(buyer.tax, buyer.legal, buyer.address || '', buyer.email || '', plainText(buyer.legal) + ' ' + buyer.tax, now).run();
  if (phone) await DB.prepare('UPDATE clients SET buyer_tax = ?2 WHERE phone = ?1').bind(phone, buyer.tax).run();
}
export async function einvBuyer(env, oid, d) {
  const buyer = parseBuyer(d), x = await orderCo(env, oid); if (!x) throw new EvErr('Không thấy bill');
  if (x.o.refund_at) throw new EvErr('Bill đã huỷ');
  await env.DB.prepare('UPDATE orders SET buyer = ?2 WHERE id = ?1').bind(oid, buyer).run(); await upsertBuyer(env.DB, JSON.parse(buyer), Date.now(), (await env.DB.prepare('SELECT c.phone FROM orders o JOIN clients c ON c.id = o.client WHERE o.id = ?').bind(oid).first())?.phone);
  await env.DB.prepare("UPDATE einvs SET buyer = ?2 WHERE oid = ?1 AND st IN ('wait', 'err') AND kind <> 'cancel'").bind(oid, buyer).run();
  const ok = await lastOk(env, oid);
  if (ok && ok.buyer !== buyer && x.cfg?.on) { await hold(env, ok, 'replace', x, 'Bổ sung thông tin người mua', buyer); return { replace: true }; }
  return { replace: false };
}
export async function einvRetry(env, id) { const r = await env.DB.prepare("UPDATE einvs SET st = 'wait', tries = 0, err = NULL WHERE id = ? AND st IN ('err', 'skip')").bind(id).run(); EINV_DUE = 1; return !!r.meta.changes; }

const READY = "st IN ('wait', 'err') AND tries < ?1 AND at + tries * ?2 <= ?3 AND NOT EXISTS (SELECT 1 FROM orders o WHERE o.id = einvs.oid AND o.wait_at IS NOT NULL AND o.refund_at IS NULL)";
let BUSY = 0;
// Gửi hoá đơn điện tử cho người mua qua email: khách lấy hoá đơn công ty thì tới email trong hồ sơ công ty; khách lẻ có email trên bill (ebill) thì tới đó. Ghi einvs.mailed để không gửi hai lần
const MAIL_OK = /^[^\s@]{1,64}@[^\s@]{1,190}\.[A-Za-z]{2,}$/;
export async function mailEinv(env, h, e, o, co, force) {
  if (!env.EMAIL) return { skip: 'Chưa bật gửi email' };
  const buyer = e.buyer ? JSON.parse(e.buyer) : null, to = String(buyer?.email || (o.client ? (await env.DB.prepare('SELECT email FROM clients WHERE id = ?').bind(o.client).first())?.email : '') || '').trim().toLowerCase(); if (!MAIL_OK.test(to)) return { skip: 'Không có email người mua' };
  if (!force && (await env.DB.prepare('SELECT mailed FROM einvs WHERE id = ?').bind(e.id).first())?.mailed) return { skip: 'Đã gửi rồi' };
  const biz = await env.DB.prepare("SELECT v FROM settings WHERE k = 'shop'").first(), shop = biz?.v || 'GAMPOS', from = env.MAIL_FROM || 'bill@gampos.com', vnd = (n) => Math.round(n).toLocaleString('vi-VN') + 'đ';
  const esc = (t) => String(t ?? '').replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c])), when = new Date(e.done_at || Date.now()).toLocaleString('vi-VN', { timeZone: 'Asia/Ho_Chi_Minh', dateStyle: 'short', timeStyle: 'short' });
  const code = o.no ? '#' + String(o.no).padStart(3, '0') : '', kind = e.kind === 'replace' ? 'Hoá đơn thay thế' : 'Hoá đơn điện tử', no = [e.series, e.no].filter(Boolean).join(' ');
  const lines = [[`${kind} ${no}`.trim(), ''], ['Người bán', `${co.legal || co.name}${co.tax ? ' · MST ' + co.tax : ''}`], ...(buyer?.tax || buyer?.idno ? [['Người mua', `${buyer.legal} · ${buyer.tax ? 'MST ' + buyer.tax : 'CCCD ' + buyer.idno}`], ['Địa chỉ', buyer.address || '']] : []), ['Bill', `${code} · ${o.store_name || ''} · ${when}`], ['Tổng thanh toán', vnd(e.total || o.total)], ...(e.vat ? [['Trong đó thuế GTGT', vnd(e.vat)]] : []), ...(e.code ? [['Mã tra cứu', e.code]] : [])];
  const text = [`${shop} gửi ${kind.toLowerCase()} cho đơn ${code}`, '', ...lines.map((r) => r.filter(Boolean).join(': ')), '', ...(e.link ? ['Xem hoá đơn: ' + e.link] : []), '', 'Cảm ơn quý khách!'].join('\n');
  const tr = (a, b) => `<tr><td style="padding:6px 12px 6px 0;color:#666;white-space:nowrap">${esc(a)}</td><td style="padding:6px 0">${esc(b)}</td></tr>`;
  const html = `<div style="font-family:-apple-system,Segoe UI,Roboto,sans-serif;max-width:520px;margin:0 auto;color:#1c1b1a"><h2 style="margin:0 0 4px">${esc(kind)} ${esc(no)}</h2><p style="margin:0 0 16px;color:#666">${esc(shop)} gửi cho đơn ${esc(code)}</p><table style="border-collapse:collapse">${lines.slice(1).map((r) => tr(r[0], r[1])).join('')}</table>${e.link ? `<p style="margin:18px 0"><a href="${esc(e.link)}" style="display:inline-block;padding:10px 16px;background:#1f4fb5;color:#fff;border-radius:10px;text-decoration:none">Xem hoá đơn</a></p>` : ''}<p style="color:#666">Cảm ơn quý khách!</p></div>`;
  await env.EMAIL.send({ to, from: { email: from, name: shop }, subject: `${kind} ${no} · ${shop} · đơn ${code}`.replace(/\s+/g, ' '), text, html });
  await env.DB.prepare('UPDATE einvs SET mailed = 1 WHERE id = ?').bind(e.id).run();
  return { ok: true, to };
}
export async function einvTick(env, h, max = 5) { // gửi các hoá đơn đã tới giờ, tối đa max tờ mỗi lượt; bill đang chờ hủy thì giữ lại; lỗi thì thử lại sau RETRY, quá MAX_TRY thì nằm ở trạng thái lỗi chờ người xem
  if (BUSY) return; BUSY = 1; EINV_DUE = 0;
  try {
    const now = Date.now(), { results } = await env.DB.prepare(`SELECT * FROM einvs WHERE ${READY} ORDER BY at LIMIT ?4`).bind(MAX_TRY, RETRY, now, max).all();
    if (!results.length) return;
    const cfgAll = h.config(await h.settings(env)), plan = h.planOf(cfgAll), cv = new Map((await env.DB.prepare('SELECT id, vat FROM cats').all()).results.map((c) => [c.id, c.vat])), ic = new Map((await env.DB.prepare('SELECT id, cat FROM items').all()).results.map((c) => [c.id, c.cat]));
    for (const e of results) {
      try {
        const x = await orderCo(env, e.oid); if (!x?.co) throw new EvErr('Bill không còn hoặc cửa hàng chưa gắn công ty');
        const { o, co, cfg } = x, done = { at: Date.now() };
        if (e.kind === 'cancel') {
          const of = await env.DB.prepare('SELECT * FROM einvs WHERE id = ?').bind(e.of_id).first(); if (!of) throw new EvErr('Không thấy hoá đơn gốc');
          if (cfg.mode !== 'sandbox') await misaCall(env, co, cfg, cfg.path_del || PATH_DEL, [{ TransactionID: of.tid || of.code, RefID: of.id, Reason: o.refund_why || (o.refund_how === 'void' ? 'Huỷ bill tại quầy' : 'Hoàn tiền cho khách') }]);
          Object.assign(done, { series: of.series, no: of.no, code: of.code, link: of.link, tid: of.tid });
        } else {
          const buyer = e.buyer ? JSON.parse(e.buyer) : null, lines = invoiceLines(o, cv, ic, plan), vat = lines.reduce((n, l) => n + l.vat, 0);
          const orig = e.kind === 'replace' && e.of_id ? await env.DB.prepare('SELECT series, no, done_at FROM einvs WHERE id = ?').bind(e.of_id).first() : null;
          if (cfg.mode === 'sandbox') {
            const n = (await env.DB.prepare("SELECT COUNT(*) n FROM einvs WHERE company = ?1 AND mode = 'sandbox' AND st = 'ok' AND kind <> 'cancel'").bind(co.id).first()).n + 1, code = 'THU' + crypto.randomUUID().replace(/-/g, '').slice(0, 7).toUpperCase();
            Object.assign(done, { series: cfg.series || 'C26MTT', no: String(n), code, link: LOOKUP + code, tid: code, vat });
          } else {
            if (!co.tax) throw new EvErr('Công ty chưa có mã số thuế'); if (!cfg.series) throw new EvErr('Chưa nhập ký hiệu hoá đơn');
            const d = await misaCall(env, co, cfg, cfg.path || PATH, misaBody(e.id, { ...o, day: o.day }, lines, co, cfg, buyer, orig && { ...orig, day: h.dayOf(orig.done_at) }));
            const r = Array.isArray(d) ? d[0] : d, no = pick(r, 'InvNo', 'InvoiceNo', 'InvoiceNumber'), code = pick(r, 'TransactionID', 'InvCode', 'InvoiceCode'), series = pick(r, 'InvSeries') || cfg.series;
            if (!no && !code) throw new EvErr('MISA không trả số hoá đơn: ' + JSON.stringify(d).slice(0, 160));
            Object.assign(done, { series, no, code, link: LOOKUP + code, tid: code, vat });
          }
        }
        await env.DB.prepare("UPDATE einvs SET st = 'ok', done_at = ?2, err = NULL, series = ?3, no = ?4, code = ?5, link = ?6, tid = ?7, vat = COALESCE(?8, vat), tries = tries + 1 WHERE id = ?1").bind(e.id, done.at, done.series || null, done.no || null, done.code || null, done.link || null, done.tid || null, done.vat ?? null).run();
        if (e.kind !== 'cancel' && e.mode !== 'sandbox') await mailEinv(env, h, { ...e, ...done, st: 'ok' }, o, co).catch((err) => console.error('einv mail', err?.message)); // hoá đơn thật có số → gửi email cho người mua
      } catch (err) {
        const msg = (err?.message || String(err)).slice(0, 300), tries = e.tries + 1;
        await env.DB.prepare("UPDATE einvs SET st = 'err', tries = ?2, err = ?3 WHERE id = ?1").bind(e.id, tries, msg).run();
        if (!(err instanceof EvErr)) console.error('einv', err?.stack || err);
      }
    }
    if ((await env.DB.prepare(`SELECT 1 FROM einvs WHERE ${READY} LIMIT 1`).bind(MAX_TRY, RETRY, Date.now()).first())) EINV_DUE = 1;
  } finally { BUSY = 0; }
}
export const einvOf = async (env, oid) => { const e = await lastOk(env, oid); return e ? { series: e.series, no: e.no, code: e.code, link: e.link, at: e.done_at, mode: e.mode, buyer: e.buyer ? JSON.parse(e.buyer) : null } : null; };

// Admin › Bán hàng › Hoá đơn ĐT, và thao tác trên bill
export async function einvRoute(key, b, c, u, url, h) {
  const { env, body, json, bad, Stop, need, can, boss, dayOf } = h, DB = env.DB;
  if (key === 'GET /einv') {
    need(u, 'orders', 'report', 'money', 'einv');
    const m = url.searchParams.get('month') || dayOf(Date.now()).slice(0, 7); if (!/^\d{4}-\d{2}$/.test(m)) throw bad('Tháng không hợp lệ');
    const { results } = await DB.prepare("SELECT e.*, o.no ono, o.day, o.store, o.total ototal, o.refund_at, o.mode omode FROM einvs e JOIN orders o ON o.id = e.oid WHERE o.day BETWEEN ?1 AND ?2 ORDER BY e.at DESC LIMIT 3000").bind(m + '-01', m + '-31').all();
    const miss = await DB.prepare("SELECT COUNT(*) n FROM orders o JOIN stores s ON s.id = o.store JOIN companies c ON c.id = s.company WHERE o.day BETWEEN ?1 AND ?2 AND o.refund_at IS NULL AND o.total > 0 AND o.day >= s.einv_from AND c.einv LIKE '%\"on\":true%' AND NOT EXISTS (SELECT 1 FROM einvs e WHERE e.oid = o.id AND e.kind <> 'cancel' AND e.st IN ('ok', 'wait', 'err'))").bind(m + '-01', m + '-31').first();
    const cos = (await DB.prepare('SELECT id, name, einv FROM companies').all()).results.map((x) => ({ id: x.id, name: x.name, ...einvPublic(x) }));
    // Đối chiếu từng ngày theo công ty: bill phải xuất so với hoá đơn đã phát hành, chênh lệch phải về 0
    const days = (await DB.prepare(`SELECT o.day, c.id company, COUNT(*) n, SUM(o.total) total, SUM(x.id IS NOT NULL) inv, SUM(COALESCE(x.total, 0)) itotal FROM orders o JOIN stores s ON s.id = o.store JOIN companies c ON c.id = s.company LEFT JOIN einvs x ON x.id = (SELECT e.id FROM einvs e WHERE e.oid = o.id AND e.st = 'ok' AND e.kind <> 'cancel' AND NOT EXISTS (SELECT 1 FROM einvs k WHERE k.of_id = e.id AND k.kind = 'cancel' AND k.st = 'ok') ORDER BY e.done_at DESC LIMIT 1) WHERE o.day BETWEEN ?1 AND ?2 AND o.refund_at IS NULL AND o.total > 0 AND o.day >= s.einv_from AND c.einv LIKE '%"on":true%' GROUP BY 1, 2 ORDER BY 1 DESC`).bind(m + '-01', m + '-31').all()).results;
    return json({ days, now: Date.now(), rows: results.map(({ buyer, ...e }) => ({ ...e, buyer: buyer ? JSON.parse(buyer) : null })), miss: miss.n, cos, due: !!(await DB.prepare(`SELECT 1 FROM einvs WHERE ${READY} LIMIT 1`).bind(MAX_TRY, RETRY, Date.now()).first()) });
  }
  if (key === 'POST /einv') {
    if (b === 'now') { need(u, 'einv'); const r = await DB.prepare("UPDATE einvs SET at = ?1 WHERE st = 'wait' AND at > ?1").bind(Date.now()).run(); EINV_DUE = 1; return json({ ok: true, n: r.meta.changes }); } // gửi luôn, không chờ giờ gom
    if (b === 'tick') { need(u, 'orders', 'report', 'sell'); await einvTick(env, h); return json({ ok: true }); }
    if (b === 'fill') { // tạo hoá đơn cho các bill còn thiếu trong tháng (bật HĐĐT sau khi đã bán)
      need(u, 'einv');
      const m = (await body()).month || dayOf(Date.now()).slice(0, 7); if (!/^\d{4}-\d{2}$/.test(m)) throw bad('Tháng không hợp lệ');
      const { results } = await DB.prepare("SELECT o.id FROM orders o JOIN stores s ON s.id = o.store JOIN companies c ON c.id = s.company WHERE o.day BETWEEN ?1 AND ?2 AND o.refund_at IS NULL AND o.total > 0 AND o.day >= s.einv_from AND c.einv LIKE '%\"on\":true%' AND NOT EXISTS (SELECT 1 FROM einvs e WHERE e.oid = o.id AND e.kind <> 'cancel' AND e.st IN ('ok', 'wait', 'err')) ORDER BY o.at LIMIT 500").bind(m + '-01', m + '-31').all();
      let n = 0; for (const r of results) if (await einvQueue(env, r.id)) n++;
      return json({ ok: true, n });
    }
    if (b === 'test') { need(u, 'settings'); const d = await body(), co = await DB.prepare('SELECT * FROM companies WHERE id = ?').bind(String(d.company || '')).first(); if (!co) throw bad('Chọn công ty'); try { return json(await einvTest(env, co)); } catch (e) { if (e instanceof EvErr) throw new Stop(502, e.message); throw e; } }
    if (c === 'go') { need(u, 'einv'); const r = await DB.prepare("UPDATE einvs SET st = 'wait', at = ?2, tries = 0, err = NULL WHERE id = ?1 AND st = 'hold'").bind(b, Date.now()).run(); if (!r.meta.changes) throw new Stop(409, 'Việc này đã xử lý'); await einvTick(env, h); return json({ ok: true }); } // kế toán bấm huỷ / thay thế hoá đơn đã phát hành
    if (c === 'retry') { need(u, 'einv'); if (!(await einvRetry(env, b))) throw new Stop(409, 'Hoá đơn này không ở trạng thái lỗi'); await einvTick(env, h); return json({ ok: true }); }
    if (c === 'skip') { need(u, 'einv'); await DB.prepare("UPDATE einvs SET st = 'skip', err = 'Bỏ qua bởi ' || ?2 WHERE id = ?1 AND st IN ('wait', 'err', 'hold')").bind(b, u.name).run(); return json({ ok: true }); }
  }
  if (key === 'POST /orders' && c === 'buyer') { // thu ngân / admin nhập thông tin công ty của khách
    need(u, 'sell', 'orders');
    try { const r = await einvBuyer(env, b, await body()); await einvTick(env, h); return json({ ok: true, ...r, einv: await einvOf(env, b) }); } catch (e) { if (e instanceof EvErr) throw bad(e.message); throw e; }
  }
  if (key === 'POST /orders' && c === 'mail') { // gửi (lại) hoá đơn qua email cho người mua
    need(u, 'sell', 'orders'); const e = await lastOk(env, b); if (!e) throw bad('Bill chưa có hoá đơn'); if (e.mode === 'sandbox') throw bad('Hoá đơn thử, không gửi'); const x = await orderCo(env, b); if (!x) throw bad('Không thấy bill');
    const r = await mailEinv(env, h, e, x.o, x.co, true).catch((err) => { throw bad(err?.code === 'E_RATE_LIMIT_EXCEEDED' || err?.code === 'E_DAILY_LIMIT_EXCEEDED' ? 'Gửi email hơi nhiều, thử lại sau ít phút' : 'Chưa gửi được email'); });
    if (r.skip) throw bad(r.skip); return json(r);
  }
  if (key === 'POST /orders' && c === 'einv') { need(u, 'sell', 'orders'); const ok = await einvQueue(env, b, true); if (!ok) throw new Stop(409, 'Cửa hàng này chưa bật hoá đơn điện tử'); await einvTick(env, h); return json({ ok: true, einv: await einvOf(env, b) }); }
  return null;
}
export { EvErr };
