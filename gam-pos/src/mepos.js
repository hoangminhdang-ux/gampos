// Đọc đơn từ MePOS (merchant.mepos.vn) về làm đơn tạm trong GAM, tới khi chuyển hẳn sang GAMPOS.
// MePOS không có API công khai: máy chủ đăng nhập web MePOS bằng tài khoản chủ quán nhập ở Admin › Thiết lập › MePOS (mật khẩu lưu mã hoá bằng GAM_SECRET),
// rồi gọi đúng những địa chỉ mà trang web MePOS tự gọi. MePOS đổi trang web thì phần này phải sửa theo.
// Cấu hình nằm ở bảng settings: mepos_user, mepos_pass (mã hoá), mepos_map {mã quán MePOS: mã cửa hàng GAM}, mepos_on, mepos_until, mepos_at, mepos_log, mepos_cookie.
const SITE = 'https://merchant.mepos.vn';
const UA = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0 Safari/537.36';
// Web MePOS gửi X-Foody-Access-Key theo trang đang mở ('/' ở trang chủ, 'pos-sale' ở danh sách bill). Thử lần lượt vài giá trị khi MePOS báo lỗi
const KEYS = ['pos-sale', '/', ''];
const head = (key) => ({ 'X-Foody-Access-Key': key, 'X-Foody-Client-Name': 'foodyposbusiness', 'X-Foody-Client-Type': 'webapp', Accept: 'application/json, text/plain, */*', 'X-Requested-With': 'XMLHttpRequest', Referer: SITE + '/' });
const enc = new TextEncoder(), dec = new TextDecoder();
const DONE = new Set([4, 5]), CANCEL = 2; // OrderStatus của MePOS: 4, 5 đã thanh toán xong; 2 đã huỷ; 0, 1, 3 đang mở
const plain = (t) => String(t || '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/đ/g, 'd').replace(/\s+/g, ' ').trim();
const b64 = (buf) => btoa(String.fromCharCode(...new Uint8Array(buf))), unb64 = (s) => Uint8Array.from(atob(s), (c) => c.charCodeAt(0));

async function aesKey(env) {
  const raw = await crypto.subtle.digest('SHA-256', enc.encode(env.GAM_SECRET + ':mepos'));
  return crypto.subtle.importKey('raw', raw, 'AES-GCM', false, ['encrypt', 'decrypt']);
}
export async function seal(env, text) {
  const iv = crypto.getRandomValues(new Uint8Array(12)), ct = await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, await aesKey(env), enc.encode(text));
  return b64(iv) + '.' + b64(ct);
}
export async function open(env, s) {
  const [iv, ct] = String(s || '').split('.'); if (!ct) return '';
  return dec.decode(await crypto.subtle.decrypt({ name: 'AES-GCM', iv: unb64(iv) }, await aesKey(env), unb64(ct)));
}

const get = async (DB, k) => (await DB.prepare('SELECT v FROM settings WHERE k = ?').bind(k).first())?.v ?? '';
const put = (DB, k, v) => DB.prepare('INSERT INTO settings (k, v) VALUES (?, ?) ON CONFLICT(k) DO UPDATE SET v = excluded.v').bind(k, String(v)).run();
export async function conf(env) {
  const { results } = await env.DB.prepare("SELECT k, v FROM settings WHERE k LIKE 'mepos_%'").all();
  const s = Object.fromEntries(results.map((r) => [r.k.slice(6), r.v]));
  let map = {}; try { map = JSON.parse(s.map || '{}'); } catch {}
  let log = null; try { log = s.log ? JSON.parse(s.log) : null; } catch {}
  let queue = null; try { queue = s.queue ? JSON.parse(s.queue) : null; } catch {}
  let partners = {}; try { partners = JSON.parse(s.partners || '{}'); } catch {} // mã đối tác giao hàng của MePOS (DeliveryPartner, số) → mã kênh GAM, ví dụ {"2":"grab"}
  return { user: s.user || '', pass: s.pass || '', map, partners, on: s.on === '1', from: s.from || '', until: s.until || '2026-12-31', at: Number(s.at || 0), log, cookie: s.cookie || '', shops: s.shops ? JSON.parse(s.shops) : [], queue };
}

// ---- Gọi MePOS ----
class MpErr extends Error { constructor(m, relogin) { super(m); this.relogin = relogin; } }
async function login(env, c) {
  const pass = await open(env, c.pass); if (!c.user || !pass) throw new MpErr('Chưa nhập tài khoản MePOS');
  const r = await fetch(SITE + '/Home/About', { method: 'POST', redirect: 'manual', signal: AbortSignal.timeout(20000), headers: { 'Content-Type': 'application/x-www-form-urlencoded', 'User-Agent': UA, Referer: SITE + '/Home/About' }, body: new URLSearchParams({ Email: c.user, Password: pass, RememberMe: 'true' }) });
  const jar = (r.headers.getSetCookie?.() || []).map((x) => x.split(';')[0]).filter((x) => !x.endsWith('=')).join('; ');
  if (r.status !== 302 || !jar) throw new MpErr('MePOS không nhận tài khoản hoặc mật khẩu'); // đăng nhập đúng thì MePOS chuyển trang về /
  await put(env.DB, 'mepos_cookie', jar);
  return jar;
}
async function call(env, c, path, params) {
  const url = SITE + path + '?' + new URLSearchParams(params); let last = '';
  for (const key of c.key ? [c.key, ...KEYS.filter((k) => k !== c.key)] : KEYS) {
    const r = await fetch(url, { headers: { ...head(key), Cookie: c.cookie, 'User-Agent': UA }, redirect: 'manual', signal: AbortSignal.timeout(path.includes('GetListOrder') ? 50000 : 20000) }); // MePOS treo thì bỏ sau 20 giây (danh sách bill chậm hơn, chờ tới 50 giây), lượt sau đọc tiếp
    if (r.status === 302 || r.status === 401 || r.status === 403) throw new MpErr('Phiên MePOS hết hạn', true);
    const t = await r.text();
    if (r.ok) { c.key = key; try { return JSON.parse(t); } catch { throw new MpErr(`MePOS trả về không phải JSON ở ${path}: ${t.slice(0, 80)}`); } }
    last = `${r.status} (key ${JSON.stringify(key)}): ${t.slice(0, 100)}`;
  }
  throw new MpErr(`MePOS trả lỗi ở ${path}: ${last}`);
}
// Gọi, hết phiên thì đăng nhập lại một lần
async function api(env, c, path, params) {
  if (!c.cookie) c.cookie = await login(env, c);
  try { return await call(env, c, path, params); } catch (e) { if (!e.relogin) throw e; c.cookie = await login(env, c); return call(env, c, path, params); }
}
const shopsOf = async (env, c) => {
  const d = await api(env, c, '/api/common/GetMyRestaurantsToManage/', {});
  const l = Array.isArray(d) ? d : d?.Items || d?.items || d?.Data || [];
  return l.map((x) => ({ id: String(x.Id ?? x.RestaurantId ?? x.id ?? ''), name: String(x.Name ?? x.RestaurantName ?? x.name ?? ''), head: !!(x.IsHead ?? x.IsBrand ?? /\(HEAD\)/i.test(x.Name || '')) })).filter((x) => x.id);
};

// Giờ MePOS: ISO không múi giờ là giờ Việt Nam; /Date(ms)/ là mili giây
const ms = (v) => {
  if (v == null || v === '') return null;
  if (typeof v === 'number') return v;
  const m = /\/Date\((-?\d+)/.exec(v); if (m) return Number(m[1]);
  const s = String(v); const t = Date.parse(/[zZ]|[+-]\d\d:?\d\d$/.test(s) ? s : s + '+07:00');
  return Number.isFinite(t) ? t : null;
};
const mon = (d) => `${d.getUTCDate()} ${['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'][d.getUTCMonth()]} ${d.getUTCFullYear()}`; // dd MMM yyyy mà trang MePOS gửi
const fmt = (day) => mon(new Date(day + 'T00:00:00Z'));
const n = (v) => Math.round(Number(v) || 0);

// Khớp món MePOS với món GAM theo tên không dấu. "Trà Sữa Sen (Ly)" cũng khớp "Trà Sữa Sen"; "(Size L)" khớp size.
function matcher(items) {
  const by = new Map(); const dot = (s) => plain(s).replace(/[.\s]+$/, ''); for (const it of items) by.set(dot(it.name), it); // tên MePOS hay dư dấu chấm cuối
  const strip = (s) => s.replace(/\s*\([^)]*\)\s*$/, '');
  return (dish) => {
    const p = dot(dish); let it = by.get(p), size = '';
    if (!it) { const m = /^(.*?)\s*\(([^)]*)\)\s*$/.exec(p); if (m) { it = by.get(m[1].trim()); if (it) { const sz = JSON.parse(it.sizes || '[]').find((x) => plain(x.name) === m[2].trim()); if (sz) size = sz; } } }
    if (!it) it = by.get(strip(p));
    return { it, size };
  };
}

// MePOS không trả dòng tiền size trong chi tiết bill (size L là option), nên tiền món cộng lại thiếu phần chênh size; tổng gộp thật nằm ở SubAmount của bill.
// Tìm những dòng có size L mà nâng lên L thì vừa khớp phần thiếu (thử mọi tổ hợp, bill ít dòng). Trả về lines mới hoặc null nếu không khớp.
function sizeFix(lines, gap, byItem) {
  if (!(gap > 0)) return null;
  const cand = lines.map((l, i) => { const it = l.item && byItem.get(l.item); if (!it || l.size) return null; const sz = JSON.parse(it.sizes || '[]'), m = sz.find((x) => plain(x.name) === 'm') || sz[0], big = sz.find((x) => plain(x.name) === 'l'); if (!m || !big || big.price <= m.price) return null; return { i, up: (big.price - m.price) * (l.qty || 1), big }; }).filter(Boolean).slice(0, 12);
  for (let mask = 1; mask < 1 << cand.length; mask++) {
    let sum = 0; for (let k = 0; k < cand.length; k++) if (mask & (1 << k)) sum += cand[k].up;
    if (sum !== gap) continue;
    const out = lines.map((l) => ({ ...l }));
    for (let k = 0; k < cand.length; k++) if (mask & (1 << k)) { const l = out[cand[k].i]; l.size = cand[k].big.name; l.sid = cand[k].big.id; l.sum = cand[k].big.price * (l.qty || 1); }
    return out;
  }
  return null;
}

// Dựng một đơn GAM từ một bill MePOS kèm các dòng món
// Kênh app của một bill MePOS: tên đối tác giao hàng nằm ở một trong nhiều ô tuỳ bản MePOS; không thấy thì quét mọi ô chữ của bill tìm tên app (Grab, Shopee, Be…)
function appOf(o, chans, partners = {}) {
  const code = o.DeliveryPartner; // bản MePOS hiện nay: số mã đối tác, bảng mã lưu ở mepos_partners
  if (code !== null && code !== undefined && code !== 0 && code !== '' && typeof code !== 'string') { const id = partners[String(code)]; return (id && chans.find((c) => c.id === id && c.kind === 'app')) || null; }
  const partner = plain(o.DeliveryPartner || o.DeliveryPartnerName || o.PartnerName || o.PartnerCode || o.partner_code || o.Platform || o.PlatformName || o.SourceName || o.OrderSource || o.ChannelName || (o.OrderType === 2 || o.OrderType === 4 ? o.TableName : '') || '');
  const apps = chans.filter((c) => c.kind === 'app');
  let app = partner && apps.find((c) => plain(c.name) === partner || plain(c.id) === partner || partner.includes(plain(c.id)));
  if (!app) { const text = ' ' + Object.values(o).filter((v) => typeof v === 'string').map(plain).join(' ') + ' '; app = apps.find((c) => { const k = plain(c.id).replace(/_offline$/, ''); return k.length >= 3 && new RegExp('\\b' + k.replace(/[^a-z0-9]/g, '') + '\\b').test(text); }); }
  return app || null;
}
// Một dòng món MePOS → dòng GAM. MePOS ghi size và topping trong ToppingList của dòng (Name, Qty, UnitPrice, TotalAmount): "Size L" / "L" → size L của món,
// topping có tiền → tops (ghép id với topping GAM theo tên nếu có), option 0đ (Đá riêng, Ít ngọt…) → ghi chú. Tiền dòng = giá size × SL + tiền topping, khớp SubAmount của bill.
function lineOf(l, match, byTop = new Map()) {
  const { it, size: s0 } = match(l.DishName); let size = s0; const qty = Number(l.Qty) || 1; let unit = n(l.UnitPrice); const tops = [], notes = [];
  for (const t of l.ToppingList || []) {
    if (t.IsDelete) continue; const nm = String(t.Name || '').trim(), pn = plain(nm), amt = n(t.TotalAmount) || n(t.UnitPrice) * (Number(t.Qty) || 1);
    const sz = /^(size\s*)?([lm])$/.exec(pn) || /^size\s+([lm])\b/.exec(pn);
    if (sz && it) { const k = (sz[2] || sz[1]).toUpperCase(), x = JSON.parse(it.sizes || '[]').find((y) => plain(y.name) === k.toLowerCase()); if (x) { size = x; unit = x.price; continue; } }
    if (amt > 0) { const g = byTop.get(pn); tops.push({ id: g?.id || '', name: g?.name || nm.slice(0, 60), price: Math.round(amt / qty) }); } else if (nm) notes.push(nm);
  }
  const note = [String(l.KitchenNote || '').trim(), ...notes].filter(Boolean).join(', ').slice(0, 80);
  return { item: it?.id || '', name: it?.name || String(l.DishName || '').trim(), size: size ? size.name : '', ...(size ? { sid: size.id } : {}), tops, note, qty, sum: Math.round(unit * qty + tops.reduce((a, t) => a + t.price * qty, 0)), tv: 1, ...(it ? { cat: it.cat } : {}) };
}
function build(o, lines, { store, match, chans, dayOf, partners, byItem, byTop }) {
  const at = ms(o.OutDate) || ms(o.InDate) || ms(o.CreatedOn) || Date.now();
  const app = appOf(o, chans, partners);
  const ch = app || (o.OrderType === 0 ? chans.find((c) => c.id === 'dine_in') : chans.find((c) => c.id === 'takeaway')) || chans[0];
  const tblN = Number(String(o.TableName || '').replace(/\D/g, '')), tbl = ch.id === 'dine_in' && tblN >= 1 && tblN <= 999 ? String(tblN) : '';
  const mode = app ? 'app' : n(o.ReceivedCard) > 0 && n(o.ReceivedCard) >= n(o.ReceivedCash) ? 'transfer' : 'cash';
  const ls = lines.filter((l) => !l.Status).map((l) => lineOf(l, match, byTop));
  let gross = ls.reduce((s, l) => s + l.sum, 0); const total = n(o.TotalAmount), sub = n(o.SubAmount) || gross;
  const fixed = sub > gross ? sizeFix(ls, sub - gross, byItem) : null; if (fixed) { ls.splice(0, ls.length, ...fixed); gross = sub; } // nâng size L cho khớp tổng gộp MePOS
  const discount = Math.max(0, Math.max(sub, gross) - total);
  return { at, day: dayOf(at), store, ch: ch.id, chName: tbl ? `${ch.name} · Bàn ${tbl}` : ch.name, type: app ? 'app' : ch.id, app: app ? app.name : null, mode, tbl, total, given: total, discount, lines: ls, seller: String(o.CashierName || o.EmployeeName || 'MePOS').slice(0, 60), code: String(o.OrderNumber || o.Code || ''), miss: ls.filter((l) => !l.item).map((l) => l.name) };
}

// Đọc đơn một khoảng ngày của mọi quán đã ghép. Trả về tóm tắt để hiện ở Admin.
export async function pull(env, h, { from, to, dry = false, max = 600, only = null } = {}) {
  const { dayOf, reverseOrder, vatSplit, planOf, config, feeCalc } = h, DB = env.DB, c = await conf(env), now = Date.now(), fee = await feeCalc(DB);
  const all = Object.entries(c.map).filter(([, s]) => s); if (!all.length) throw new MpErr('Chưa ghép quán MePOS với cửa hàng GAM');
  const pairs = only === null ? all : all.slice(only, only + 1); // only: chỉ đọc một quán (thứ tự trong bảng ghép), để mỗi lượt ngắn
  const [items, chans, stores, cats, s, tps] = await Promise.all([DB.prepare('SELECT id, cat, name, sizes FROM items WHERE gone = 0').all(), DB.prepare('SELECT id, name, kind FROM channels WHERE gone = 0').all(), DB.prepare('SELECT id FROM stores').all(), DB.prepare('SELECT id, vat FROM cats').all(), DB.prepare('SELECT k, v FROM settings').all(), DB.prepare('SELECT list FROM tops WHERE gone = 0').all()]);
  const byTop = new Map(tps.results.flatMap((t) => { try { return JSON.parse(t.list); } catch { return []; } }).map((t) => [plain(t.name), t]));
  const match = matcher(items.results), byItem = new Map(items.results.map((x) => [x.id, x])), cv = new Map(cats.results.map((x) => [x.id, x.vat])), cfg = config(Object.fromEntries(s.results.map((r) => [r.k, r.v]))), plan = planOf(cfg);
  const out = { from, to, at: now, got: 0, added: 0, voided: 0, skipped: 0, miss: {}, shops: {}, codes: {}, more: false }; let fetched = 0; // codes: đếm mã đối tác giao hàng theo quán, để dò bảng mã
  for (const [rid, store] of pairs) {
    if (!stores.results.some((x) => x.id === store)) continue;
    const seen = []; let page = 0;
    for (;;) {
      let d; try { d = await api(env, c, '/api/sale/GetListOrderByRestaurant/', { pageIndex: page, pageSize: 200, restaurantId: rid, sort: 'o.CreatedOn desc', fromdate: fmt(from), todate: fmt(to), fromtime: -1, totime: -1, paytype: '', ordertype: '', platform: '', employee: '', keys: '', Draft: '' }); } catch (e) { if (e instanceof MpErr && e.relogin) throw e; out.failed = { ...(out.failed || {}), [rid]: e.message }; break; } // một quán MePOS treo thì ghi lại, đọc quán khác, lượt sau đọc lại ngày này
      const rows = d?.Items?.Items || d?.Items || []; if (!rows.length) break;
      seen.push(...rows); if (rows.length < 200 || seen.length >= (d?.Items?.TotalResult || 0)) break;
      page++; if (page > 50) break;
    }
    if (out.failed?.[rid]) continue;
    out.got += seen.length; out.shops[rid] = seen.length;
    if (!dry) await put(DB, 'mepos_stage', JSON.stringify({ at: Date.now(), day: from, shop: rid, got: seen.length }));
    if (!dry && seen.length && !out.sampled) { out.sampled = true; await put(DB, 'mepos_sample', JSON.stringify(seen[0]).slice(0, 4000)); } // một bill mẫu để dò tên ô
    const ids = seen.map((o) => String(o.Id)), have = new Map((await DB.prepare('SELECT mepos, id, refund_at, ch, total, discount, lines, day FROM orders WHERE mepos IN (SELECT value FROM json_each(?))').bind(JSON.stringify(ids)).all()).results.map((r) => [r.mepos, r]));
    // Bill quản lý đã xoá hẳn trên GAMPOS (bảng trash, ví dụ trùng với đặt phòng) thì không nhập lại
    const gone = new Set((await DB.prepare("SELECT json_extract(data, '$.mepos') m FROM trash WHERE json_extract(data, '$.mepos') IN (SELECT value FROM json_each(?))").bind(JSON.stringify(ids)).all()).results.map((r) => String(r.m)));
    const todo = [], fixes = [], redo = [];
    for (const o of seen) {
      const mid = String(o.Id), old = have.get(mid), st = Number(o.OrderStatus);
      if (!old && gone.has(mid)) continue;
      if (Number(o.OrderType) === 2 && DONE.has(st)) { const k = String(o.DeliveryPartner ?? 'null'); out.codes[store] ||= {}; out.codes[store][k] = (out.codes[store][k] || 0) + 1; }
      if (old) {
        if (st === CANCEL && !old.refund_at && !dry) { await DB.prepare("UPDATE orders SET refund_at = ?, refund_how = 'void', refund_why = 'Huỷ trên MePOS', refund_by = 'MePOS' WHERE id = ? AND refund_at IS NULL").bind(now, old.id).run(); await reverseOrder(DB, old.id, false, 'MePOS'); out.voided++; }
        // Bill đã đọc trước đây nhưng lúc đó chưa nhận ra kênh app: sửa lại kênh, không đụng món hay tiền
        const app = appOf(o, chans.results, c.partners); if (app && old.ch !== app.id && !dry) { fixes.push(DB.prepare("UPDATE orders SET ch = ?2, ch_name = ?3, type = 'app', app = ?3, mode = 'app', tbl = '' WHERE id = ?1").bind(old.id, app.id, app.name)); out.fixed = (out.fixed || 0) + 1; }
        // Bill đọc trước khi biết ToppingList: đọc lại chi tiết để dựng đúng size, topping (mỗi lượt một ít, kẻo MePOS treo)
        if (!old.refund_at && old.total === n(o.TotalAmount) && !JSON.parse(old.lines).every((l) => l.tv) && redo.length < 40 && !dry) { redo.push({ o, old }); continue; }
        // Bill đọc trước đây thiếu tiền size L (MePOS không trả dòng size): nâng size theo SubAmount của MePOS, tính lại giảm giá và VAT. Không đụng tổng bill.
        const sub = n(o.SubAmount); if (sub > 0 && !old.refund_at && old.total === n(o.TotalAmount)) {
          const ls = JSON.parse(old.lines), gross = ls.reduce((s, l) => s + n(l.sum), 0), want = Math.max(0, sub - old.total);
          const nl = sub > gross ? sizeFix(ls, sub - gross, byItem) : null;
          if (nl || old.discount !== want) {
            out.sized = (out.sized || 0) + (nl ? 1 : 0); out.fixed = (out.fixed || 0) + 1;
            if (!dry) { const L = nl || ls, tax = vatSplit(L.map((l) => ({ cat: byItem.get(l.item)?.cat, sum: n(l.sum) })), old.total, cv, plan, old.day); fixes.push(DB.prepare("UPDATE orders SET lines = ?2, discount = ?3, promo = CASE WHEN ?3 > 0 THEN COALESCE(promo, 'Giảm trên MePOS') ELSE promo END, vat = ?4, vat_json = ?5 WHERE id = ?1").bind(old.id, JSON.stringify(L), want, tax.vat, JSON.stringify(tax.json))); }
          }
        }
        continue;
      }
      if (!DONE.has(st)) { out.skipped++; continue; }
      if (fetched >= max) { out.more = true; continue; } fetched++; // mỗi lần gọi chỉ đọc chừng này bill, lần sau đọc tiếp (bill đã có thì bỏ qua)
      todo.push(o);
    }
    for (let i = 0; i < fixes.length; i += 50) await DB.batch(fixes.slice(i, i + 50)); // sửa kênh theo lô, một lượt ghi cho cả ngày
    for (let i = 0; i < redo.length; i += 4) { // dựng lại dòng món từ chi tiết MePOS (size, topping thật), giữ tổng bill
      const part = redo.slice(i, i + 4), dets = await Promise.all(part.map(({ o }) => api(env, c, '/api/sale/Pos_GetSaleOrderDetail/', { orderId: String(o.Id) })));
      const w = [];
      part.forEach(({ o, old }, j) => { const det = dets[j], b = build(o, Array.isArray(det) ? det : det?.Items || [], { store, match, chans: chans.results, dayOf, partners: c.partners, byItem, byTop }); if (!b.lines.length) return; const tax = vatSplit(b.lines.map((l) => ({ cat: l.cat, sum: l.sum })), old.total, cv, plan, old.day); w.push(DB.prepare("UPDATE orders SET lines = ?2, discount = ?3, promo = CASE WHEN ?3 > 0 THEN COALESCE(promo, 'Giảm trên MePOS') ELSE promo END, vat = ?4, vat_json = ?5 WHERE id = ?1").bind(old.id, JSON.stringify(b.lines.map(({ cat, ...l }) => l)), b.discount, tax.vat, JSON.stringify(tax.json))); out.redone = (out.redone || 0) + 1; });
      if (w.length) await DB.batch(w);
    }
    if (redo.length >= 40) out.more = true; // còn bill chưa dựng lại, lượt sau đọc tiếp ngày này
    // Bill bên GAM đọc từ MePOS nhưng không còn trong danh sách MePOS của ngày đó (bị xoá hẳn bên MePOS): huỷ theo (anh Minh 25/12), ghi lý do để Admin thấy
    if (from === to && seen.length && !dry) { const gone = (await DB.prepare("SELECT id, no, total, mepos FROM orders WHERE store = ?1 AND day = ?2 AND refund_at IS NULL AND mepos IS NOT NULL AND mepos NOT IN (SELECT value FROM json_each(?3))").bind(store, from, JSON.stringify(ids)).all()).results;
      if (gone.length) { out.gone ||= {}; out.gone[store] = gone.map((g) => ({ no: g.no, total: g.total, mepos: g.mepos })); for (const g of gone) { await DB.prepare("UPDATE orders SET refund_at = ?, refund_how = 'void', refund_why = 'Đã xoá trên MePOS', refund_by = 'MePOS' WHERE id = ? AND refund_at IS NULL").bind(now, g.id).run(); await reverseOrder(DB, g.id, false, 'MePOS'); out.voided++; } } }
    // Đọc chi tiết 4 bill một lượt cho nhanh (nhiều hơn MePOS treo), rồi ghi từng đợt 20 đơn
    for (let i = 0; i < todo.length; i += 4) {
      const part = todo.slice(i, i + 4);
      const dets = await Promise.all(part.map((o) => api(env, c, '/api/sale/Pos_GetSaleOrderDetail/', { orderId: String(o.Id) })));
      if (!dry && !out.dsampled) { const k = dets.findIndex((d) => JSON.stringify(d).length > 900); if (k >= 0) { out.dsampled = true; await put(DB, 'mepos_detail_sample', JSON.stringify({ order: String(part[k].Id), total: n(part[k].TotalAmount), detail: dets[k] }).slice(0, 6000)); } } // một chi tiết mẫu (bill nhiều dòng) để dò ô size / option
      const w = [];
      part.forEach((o, j) => {
        const det = dets[j], b = build(o, Array.isArray(det) ? det : det?.Items || [], { store, match, chans: chans.results, dayOf, partners: c.partners, byItem, byTop });
        for (const m of b.miss) out.miss[m] = (out.miss[m] || 0) + 1;
        out.added++; if (dry) return;
        const oid = crypto.randomUUID(), tax = vatSplit(b.lines.map((l) => ({ cat: l.cat, sum: l.sum })), b.total, cv, plan, b.day);
        w.push(DB.prepare(`INSERT INTO orders (id, day, no, at, received, uid, seller, type, mode, given, total, memo, label, lines, fixed, app, app_id, discount, promo, store, ch, ch_name, tag, tbl, vat, vat_json, mepos, fee, fee_vat)
          SELECT ?1, ?2, (SELECT COALESCE(MAX(no), 0) + 1 FROM (SELECT no FROM orders WHERE day = ?2 AND store = ?10 UNION ALL SELECT no FROM trash WHERE day = ?2 AND store = ?10)), ?3, ?4, 'mepos', ?5, ?6, ?7, ?8, ?8, ?9, NULL, ?11, 0, ?12, NULL, ?13, ?14, ?10, ?15, ?16, '', ?17, ?18, ?19, ?20, ?21, ?22 WHERE NOT EXISTS (SELECT 1 FROM orders WHERE mepos = ?20)`)
          .bind(oid, b.day, b.at, now, b.seller, b.type, b.mode, b.total, b.code ? 'MePOS ' + b.code : 'MePOS', b.store, JSON.stringify(b.lines.map(({ cat, ...l }) => l)), b.app, b.discount, b.discount ? 'Giảm trên MePOS' : null, b.ch, b.chName, b.tbl, tax.vat, JSON.stringify(tax.json), String(o.Id), fee.of(b.ch, b.store, b.day, b.total).fee, fee.of(b.ch, b.store, b.day, b.total).fvat));
      });
      if (w.length) await DB.batch(w); // trong một batch, số đơn (no) tự tăng theo thứ tự nhờ subquery chạy từng câu
    }
  }
  if (!dry) { await put(DB, 'mepos_log', JSON.stringify(out)); await put(DB, 'mepos_at', Date.now()); }
  return out;
}

// Tự đọc: có hàng đợi (đọc lại nhiều ngày) thì làm tiếp một phần mỗi 20 giây; không thì đọc hôm nay và hôm qua mỗi 2 phút khi có người dùng, tới hết ngày mepos_until
export async function tick(env, ctx, h, sync = false) {
  const DB = env.DB, now = Date.now();
  const r = await DB.prepare("UPDATE settings SET v = ?1 WHERE k = 'mepos_at' AND CAST(v AS INTEGER) < ?1 - CASE WHEN EXISTS (SELECT 1 FROM settings WHERE k = 'mepos_queue') THEN ?3 ELSE 120000 END AND (?4 = 1 OR NOT EXISTS (SELECT 1 FROM settings WHERE k = 'mepos_queue')) AND (EXISTS (SELECT 1 FROM settings WHERE k = 'mepos_queue') OR (EXISTS (SELECT 1 FROM settings WHERE k = 'mepos_on' AND v = '1') AND ?2 <= COALESCE((SELECT v FROM settings WHERE k = 'mepos_until'), '2026-12-31')))").bind(now, h.dayOf(now), sync ? 3000 : 20000, sync ? 1 : 0).run(); // đọc lại nhiều ngày chỉ chạy qua lệnh tick (chờ xong mới trả lời), không chạy nền vì Workers cắt sau 30 giây
  if (!r.meta.changes) return null;
  const job = (async () => {
    const c = await conf(env), q = c.queue;
    const today = h.dayOf(now), y = h.dayOf(now - 864e5); if (!q) { if (c.from > today) return; return pull(env, h, { from: c.from > y ? c.from : y, to: today }); } // tự đọc không đụng những ngày trước mepos_from (ngày đó trở về trước đã có đơn nhập tay)
    try {
      const nShops = Object.values(c.map).filter(Boolean).length, si = Math.min(q.si || 0, nShops - 1);
      const r = await pull(env, h, { from: q.day, to: q.day, max: sync ? 120 : 40, only: si }); // mỗi lượt một quán một ngày, MePOS chậm nên giữ mỗi lượt dưới 50 giây
      q.added += r.added; q.voided += r.voided; q.fixed = (q.fixed || 0) + (r.fixed || 0); q.redone = (q.redone || 0) + (r.redone || 0); for (const [k, v] of Object.entries(r.miss)) q.miss[k] = (q.miss[k] || 0) + v;
      if (r.gone) { q.gone ||= {}; for (const [st, l] of Object.entries(r.gone)) q.gone[st] = [...(q.gone[st] || []), ...l.map((g) => ({ ...g, day: q.day }))]; }
      q.codes ||= {}; for (const [st, m] of Object.entries(r.codes)) { q.codes[st] ||= {}; for (const [k, v] of Object.entries(m)) q.codes[st][k] = (q.codes[st][k] || 0) + v; }
      if (r.failed) { q.error = Object.values(r.failed).join('; '); q.errors = (q.errors || 0) + 1; } else { delete q.error; q.errors = 0; }
      if (!r.more && !r.failed) { if (si + 1 < nShops) q.si = si + 1; else { q.si = 0; q.day = h.dayOf(Date.parse(q.day + 'T00:00:00Z') + 864e5); } }
      if (q.day > q.to) { await DB.prepare("DELETE FROM settings WHERE k = 'mepos_queue'").run(); await put(DB, 'mepos_log', JSON.stringify({ from: q.from, to: q.to, at: Date.now(), added: q.added, voided: q.voided, fixed: q.fixed || 0, skipped: 0, miss: q.miss, codes: q.codes, gone: q.gone, redone: q.redone || 0 })); }
      else await put(DB, 'mepos_queue', JSON.stringify(q));
    } catch (e) { q.error = e.message; q.errors = (q.errors || 0) + 1; if (q.errors > 20) await DB.prepare("DELETE FROM settings WHERE k = 'mepos_queue'").run(); else await put(DB, 'mepos_queue', JSON.stringify(q)); await put(DB, 'mepos_log', JSON.stringify({ at: now, error: e.message })); }
  })().catch(async (e) => { await put(DB, 'mepos_log', JSON.stringify({ at: now, error: e.message })); });
  if (sync || !ctx?.waitUntil) { await job; const c = await conf(env); return { ok: true, day: c.queue?.day || null, done: !c.queue }; } // lệnh không cần đăng nhập nên chỉ trả về tiến độ, không trả dữ liệu
  ctx.waitUntil(job); return null;
}

// Admin › Thiết lập › MePOS. Chỉ chủ quán.
export async function meposRoute(key, b, c, u, url, h) {
  const { env, body, json, bad, Stop, boss, DAY, dayOf } = h, DB = env.DB;
  if (!['GET /mepos', 'PUT /mepos', 'POST /mepos'].includes(key)) return null;
  if (!boss(u)) throw new Stop(403, 'Chỉ chủ quán cấu hình được MePOS');
  const view = async () => { const x = await conf(env); return json({ user: x.user, has_pass: !!x.pass, map: x.map, on: x.on, from: x.from, until: x.until, at: x.at, log: x.log, shops: x.shops, queue: x.queue }); };
  if (key === 'GET /mepos') return view();
  if (key === 'PUT /mepos') {
    const d = await body();
    const user = String(d.user || '').trim().slice(0, 120); if (!user) throw bad('Nhập tài khoản MePOS');
    const w = [put(DB, 'mepos_user', user), put(DB, 'mepos_on', d.on ? '1' : '0'), DB.prepare("INSERT OR IGNORE INTO settings (k, v) VALUES ('mepos_at', '0')").run()];
    if (typeof d.pass === 'string' && d.pass) { w.push(put(DB, 'mepos_pass', await seal(env, d.pass.slice(0, 200))), put(DB, 'mepos_cookie', '')); }
    if (d.until) { if (!DAY.test(d.until)) throw bad('Ngày dừng không hợp lệ'); w.push(put(DB, 'mepos_until', d.until)); }
    if (typeof d.from === 'string') { if (d.from && !DAY.test(d.from)) throw bad('Ngày bắt đầu không hợp lệ'); w.push(put(DB, 'mepos_from', d.from)); }
    if (d.map && typeof d.map === 'object') w.push(put(DB, 'mepos_map', JSON.stringify(Object.fromEntries(Object.entries(d.map).filter(([k, v]) => /^\d{1,12}$/.test(k) && typeof v === 'string').map(([k, v]) => [k, v.slice(0, 60)])))));
    await Promise.all(w);
    return view();
  }
  // POST /mepos/test: đăng nhập thử, lấy danh sách quán. POST /mepos/sync {from, to, dry}: đọc một khoảng ngày
  if (b === 'test') {
    const x = await conf(env); x.cookie = '';
    try { const shops = await shopsOf(env, x); await put(DB, 'mepos_shops', JSON.stringify(shops)); return json({ ok: true, shops }); } catch (e) { if (e instanceof MpErr) throw new Stop(502, e.message); throw e; }
  }
  if (b === 'sync') {
    const d = await body(), today = dayOf(Date.now()), from = d.from || today, to = d.to || today;
    if (!DAY.test(from) || !DAY.test(to) || from > to) throw bad('Khoảng ngày không hợp lệ');
    if (to > today) throw bad('Chưa đọc được ngày tương lai');
    if (d.stop) { await DB.prepare("DELETE FROM settings WHERE k = 'mepos_queue'").run(); return view(); }
    if (!Object.values((await conf(env)).map).some(Boolean)) throw bad('Chưa ghép quán MePOS với cửa hàng GAM');
    // Xếp hàng đợi, máy chủ đọc dần từng ngày (mỗi 20 giây một phần) khi có bất kỳ ai dùng hệ thống; Admin theo dõi tiến độ ở GET /mepos
    await Promise.all([put(DB, 'mepos_queue', JSON.stringify({ from, to, day: from, added: 0, voided: 0, miss: {}, at: Date.now() })), put(DB, 'mepos_at', '0')]);
    return view();
  }
  throw bad('Không có lệnh này');
}
