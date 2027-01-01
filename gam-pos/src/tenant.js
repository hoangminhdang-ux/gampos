// Mỗi khách hàng của GAMPOS là một Durable Object: máy chủ nhỏ kèm database SQLite riêng. Không có câu lệnh nào đọc được database của khách khác.
// Code bán hàng giữ nguyên, chỉ thấy env.DB giống hệt D1.
import main from './app.js';
import { addTills } from './staff.js';
import { hashPin, einvJob } from './index.js';
import { usage } from './boss.js';
import { BASE, SCHEMA, LATER } from './schema.js';

// Khoác áo D1 cho SQLite của Durable Object: prepare, bind, all, first, run, batch
const fix = (v) => (v === undefined ? null : typeof v === 'boolean' ? +v : v);
export function asD1(storage) {
  const sql = storage.sql;
  const go = (q) => { const results = sql.exec(q.sql, ...q.args).toArray(); return { results, success: true, meta: { changes: q.write ? sql.exec('SELECT changes() n').one().n : 0 } }; };
  const stmt = (s, args = []) => {
    const q = { sql: s, args, write: !/^\s*SELECT/i.test(s), bind: (...a) => stmt(s, a.map(fix)), all: async () => go(q), run: async () => go(q), first: async (k) => { const r = go(q).results[0] ?? null; return r && k ? r[k] : r; } };
    return q;
  };
  return { prepare: (s) => stmt(s), batch: async (l) => storage.transactionSync(() => l.map(go)) };
}

// Mẫu Cooky: tạo sẵn thương hiệu, kênh sàn theo thương hiệu và các bếp (tên tạm, chủ đổi trong Admin). Chạy sau khi LATER đã thêm cột brand, city
function presetCooky(x, st, co, key) {
  const brands = [['br-bento', 'Bento Cooky', '#2f5fd0'], ['br-ganuong', 'Gà Nướng Cooky', '#c0392b'], ['br-comsuon', 'Cơm Sườn Cooky', '#1d7a3e']];
  brands.forEach(([id, name, color], i) => x('INSERT INTO brands (id, name, color, pos) VALUES (?, ?, ?, ?)', id, name, color, i));
  let pos = 2;
  for (const [id, name] of brands) for (const [app, label] of [['grab', 'Grab'], ['shopee', 'ShopeeFood'], ['be', 'Be']]) x("INSERT INTO channels (id, name, kind, pos, brand) VALUES (?, ?, 'app', ?, ?)", `${app}-${id.slice(3)}`, `${label} · ${name}`, pos++, id);
  x("UPDATE stores SET name = ?, city = 'Sài Gòn', channels = (SELECT json_group_array(id) FROM channels WHERE gone = 0) WHERE id = ?", 'Bếp Sài Gòn 1', st);
  const more = [...Array.from({ length: 8 }, (_, i) => ['Sài Gòn', `Bếp Sài Gòn ${i + 2}`]), ...Array.from({ length: 9 }, (_, i) => ['Hà Nội', `Bếp Hà Nội ${i + 1}`])];
  more.forEach(([city, name], i) => { const id = 'store-' + crypto.randomUUID().slice(0, 8); x("INSERT INTO stores (id, name, city, company, pos, channels, pkey, tkey) VALUES (?, ?, ?, ?, ?, (SELECT json_group_array(id) FROM channels WHERE gone = 0), ?, ?)", id, name, city, co, i + 1, key(), key()); x("INSERT INTO shifts (id, name, t1, t2, store, icon) VALUES (?, 'Ca Sáng', '07:00', '14:30', ?, 'sun'), (?, 'Ca Chiều', '14:30', '22:00', ?, 'dusk')", crypto.randomUUID(), id, crypto.randomUUID(), id); });
}
// Thiết lập đẩy từ HUB (tenants.setup): danh sách quán theo mã. Quán có mã trùng thì cập nhật tên/địa chỉ, chưa có thì tạo (kèm 2 ca mẫu), quán không trong danh sách thì tắt
function applySetup(x, d) {
  if (!Array.isArray(d.stores)) return;
  const key = () => crypto.randomUUID().replace(/-/g, ''), co = x('SELECT id FROM companies ORDER BY pos LIMIT 1').toArray()[0]?.id || '', chans = x('SELECT json_group_array(id) c FROM channels WHERE gone = 0').one().c;
  const have = x('SELECT id, name, full FROM stores').toArray(), keep = [];
  d.stores.forEach((s, i) => {
    const code = String(s.code || '').toUpperCase(), name = String(s.name || '').slice(0, 60), addr = String(s.address || '').slice(0, 120), city = String(s.city || 'Sài Gòn'), depot = s.depot ? 1 : 0;
    let st = have.find((h) => h.name === code) || have.find((h) => h.full === name); // name = mã ngắn (NGT), full = tên đầy đủ, như GAM
    if (st) x('UPDATE stores SET name = ?, full = ?, address = ?, city = ?, depot = ?, active = 1, pos = ? WHERE id = ?', code, name, addr, city, depot, i, st.id);
    else { const id = 'store-' + crypto.randomUUID().slice(0, 8); x('INSERT INTO stores (id, name, full, address, city, company, pos, channels, pkey, tkey, depot) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)', id, code, name, addr, city, co, i, chans, key(), key(), depot); x("INSERT INTO shifts (id, name, t1, t2, store, icon) VALUES (?, 'Ca Sáng', '07:00', '14:30', ?, 'sun'), (?, 'Ca Chiều', '14:30', '22:00', ?, 'dusk')", crypto.randomUUID(), id, crypto.randomUUID(), id); st = { id }; }
    keep.push(st.id);
  });
  if (d.others === 'off') for (const h of have) if (!keep.includes(h.id)) x('UPDATE stores SET active = 0 WHERE id = ?', h.id);
}
export class Tenant {
  constructor(ctx, env) {
    this.ctx = ctx; this.outer = env; this.DB = asD1(ctx.storage);
    ctx.blockConcurrencyWhile(async () => {
      const sql = ctx.storage.sql; sql.exec('CREATE TABLE IF NOT EXISTS _me (k TEXT PRIMARY KEY, v TEXT NOT NULL)');
      this.me = Object.fromEntries(sql.exec('SELECT k, v FROM _me').toArray().map((r) => [r.k, r.v]));
      if (this.me.slug) for (const [n, l] of LATER) if (n > +this.me.version) this.move(n, l); // cập nhật cấu trúc khi khách mở app lần đầu sau mỗi bản mới
    });
  }
  move(n, l) { this.ctx.storage.transactionSync(() => { for (const s of l) this.ctx.storage.sql.exec(s); this.set('version', n); }); }
  set(k, v) { this.ctx.storage.sql.exec('INSERT INTO _me (k, v) VALUES (?, ?) ON CONFLICT(k) DO UPDATE SET v = excluded.v', k, String(v)); this.me[k] = String(v); }
  env(plan, sup) { return { DB: this.DB, GAM_SECRET: this.outer.GAM_SECRET && `${this.outer.GAM_SECRET}:${this.me.slug}`, WEB: '', PLAN: plan, CLAIM: this.me.claim || '', EMAIL: this.outer.EMAIL, AI: this.outer.AI, MAIL_FROM: this.outer.MAIL_FROM, SUPPORT: sup || {} }; } // khoá ký khác nhau nên phiên đăng nhập của quán này vô dụng ở quán khác
  async fetch(req) {
    const u = new URL(req.url);
    if (u.hostname === 'tenant.internal' && u.pathname === '/einv') { if (this.me.slug) await einvJob(this.env({}, {})); return Response.json({ ok: true }); }
    if (u.hostname === 'tenant.internal') return u.pathname === '/usage' && this.me.slug ? Response.json(await usage(this.DB)) : u.pathname === '/create' ? Response.json(await this.create(await req.json())) : new Response('', { status: 404 });
    const made = req.headers.get('X-Gampos-New'), plan = JSON.parse(req.headers.get('X-Gampos-Plan') || '{}');
    if (!this.me.slug && made && plan.slug) await this.create({ slug: plan.slug, store: JSON.parse(decodeURIComponent(made)).name.slice(0, 30), ...JSON.parse(decodeURIComponent(made)) });
    // Mẫu dữ liệu (preset) cho khách đã dựng database trước khi có mẫu: chạy một lần, ghi nhớ trong _me
    if (this.me.slug && made && !this.me.preset) { const d = JSON.parse(decodeURIComponent(made)); if (d.preset === 'cooky') { const sql = this.ctx.storage.sql, st = sql.exec('SELECT id, company FROM stores ORDER BY pos LIMIT 1').toArray()[0], has = sql.exec('SELECT COUNT(*) n FROM brands').one().n; if (st && !has) this.ctx.storage.transactionSync(() => presetCooky((q, ...a) => sql.exec(q, ...a), st.id, st.company, () => crypto.randomUUID().replace(/-/g, ''))); this.set('preset', d.preset); } }
    const setup = req.headers.get('X-Gampos-Setup'); if (this.me.slug && setup) { try { const d = JSON.parse(decodeURIComponent(setup)); if (+d.v > +(this.me.setup_v || 0)) this.ctx.storage.transactionSync(() => { applySetup((q, ...a) => this.ctx.storage.sql.exec(q, ...a), d); this.set('setup_v', d.v); }); } catch (e) { console.log('setup', e.message); } }
    if (!this.me.slug) return Response.json({ error: 'Địa chỉ này chưa có quán nào' }, { status: 404 });
    let sup = {}; try { sup = JSON.parse(decodeURIComponent(req.headers.get('X-Gampos-Support') || '') || '{}'); } catch {}
    return main.fetch(req, this.env(plan, sup));
  }
  // Khách mới: cấu trúc trống, một công ty, một quán, hai ca mẫu, tài khoản thu ngân và chủ quán
  async create(d) {
    if (this.me.slug) return { error: 'exists' };
    const uid = crypto.randomUUID(); let pin = ''; if (d.pin) { this.me.slug = d.slug; pin = await hashPin(this.env(), uid, d.pin); delete this.me.slug; }
    const co = 'company-' + crypto.randomUUID().slice(0, 8), st = 'store-' + crypto.randomUUID().slice(0, 8), key = () => crypto.randomUUID().replace(/-/g, '');
    this.ctx.storage.transactionSync(() => {
      const x = (s, ...a) => this.ctx.storage.sql.exec(s, ...a); for (const s of SCHEMA) x(s);
      x('INSERT INTO companies (id, name, pos) VALUES (?, ?, 0)', co, d.name);
      x('INSERT INTO stores (id, name, company, pos, channels, pkey, tkey) VALUES (?, ?, ?, 0, (SELECT json_group_array(id) FROM channels), ?, ?)', st, d.store, co, key(), key());
      x("INSERT INTO shifts (id, name, t1, t2, store, icon) VALUES (?, ?, '07:00', '14:30', ?, 'sun'), (?, ?, '14:30', '22:00', ?, 'dusk')", crypto.randomUUID(), 'Ca Sáng', st, crypto.randomUUID(), 'Ca Chiều', st);
      if (pin) x("INSERT INTO users (id, name, role, pin) VALUES (?, ?, 'owner', ?)", uid, d.owner, pin); else this.set('claim', d.claim);
      if (pin) x(addTills({ prepare: (s) => s }));
      x("INSERT INTO settings (k, v) VALUES ('shop', ?) ON CONFLICT(k) DO UPDATE SET v = excluded.v", d.name);
      this.set('version', LATER.length ? LATER.at(-1)[0] : BASE); for (const [, l] of LATER) for (const s of l) x(s); this.set('slug', d.slug);
      if (d.preset === 'cooky') presetCooky(x, st, co, key); // bếp đám mây nhiều thương hiệu: 3 thương hiệu, gian Grab/Shopee/Be từng thương hiệu, 18 bếp ở 2 thành phố
    });
    return { ok: true };
  }
}
