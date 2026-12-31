// Mock GAMPOS Cloud Print (dev/localhost), theo docs/PRINT_BRIDGE_PARTNER_GUIDE.md:
//   POST /api/pc/<pkey>  body {want, ok, bad}  ->  {store, jobs:[{id, kind, drawer, pages}]}
// Polling, khong co WebSocket. Job giu (lease) 90 giay, het han sau 30 phut, toi da 5 job moi lan poll.
// Cac duong /mock/* chi co o ban gia lap: tao don, in lai, doi kho giay, xem trang thai.
import express from 'express';
import path from 'node:path';
import { randomBytes } from 'node:crypto';
import { pathToFileURL } from 'node:url';
import { orders as FIXTURES } from '../fixtures/orders.js';
import { labelPages, receiptPages } from './render.js';

const ID = /^[A-Za-z0-9]{1,40}$/;
const KINDS = new Set(['', 'tem']);
const ONLINE_MS = 90_000;

export function createGampos({
  pkey = 'devTESTpkey0000000000000000000000',
  storeName = 'TEST',
  lease = 90_000,
  expire = 30 * 60_000,
  now = () => Date.now(),
  log = () => {},
} = {}) {
  const store = { name: storeName, pkey, paper: '80', ticket: 1, drawer: 1, tpaper: '58', seen: 0, perr: '', tseen: 0, tperr: '' };
  const jobs = [];            // {id, kind, drawer, pages, created, sent, order, what}
  const orders = new Map();   // order id -> {..., prints: {bill, kit, tem}}
  let counter = 41;
  const flags = { dropAcks: false };

  const newId = () => 'gam' + now().toString(36) + randomBytes(6).toString('base64url').replace(/[^A-Za-z0-9]/g, 'x').slice(0, 8);
  const whats = (job) => (job.kind === 'tem' ? ['tem'] : job.pages.length > 1 ? ['bill', 'kit'] : ['bill']);
  function mark(job, st, err = '') {
    const o = orders.get(job.order);
    if (o) for (const w of whats(job)) o.prints[w] = { st, err };
  }
  function sweep() {
    const t = now();
    for (let i = jobs.length - 1; i >= 0; i--) {
      if (t - jobs[i].created > expire) { mark(jobs[i], 'fail', 'EXPIRED'); log('het han', jobs[i].id); jobs.splice(i, 1); }
    }
  }
  function addJob(order, kind) {
    const width = kind === 'tem' ? (store.tpaper === '40' ? 280 : 384) : (store.paper === '58' ? 384 : 576);
    const pages = kind === 'tem' ? labelPages(order, width) : receiptPages(order, width, { ticket: !!store.ticket });
    const job = { id: newId(), kind, drawer: kind === '' && !!order.cash && !!store.drawer, pages, created: now(), sent: 0, order: order.id };
    jobs.push(job);
    mark(job, 'wait');
    log('job moi', job.id, kind || 'bill', `${pages.length} trang`, `${width}px`);
    return job;
  }
  function sell(fixture = 0, { cash = true, receipt = true, label = true } = {}) {
    const f = FIXTURES[fixture];
    if (!f) throw new Error(`Khong co don mau so ${fixture} (0..${FIXTURES.length - 1})`);
    const number = String(++counter).padStart(3, '0');
    const order = {
      id: 'o' + now().toString(36) + number, number, cash,
      brand: 'GAM Coffee', address: '36/12 Nguyễn Gia Trí, Bình Thạnh · 028 0000 0000', cashier: 'Thu ngân thử',
      channel: 'Tại quán', tag: `Bàn ${1 + (counter % 9)}`, created_at: new Date(now()).toISOString(),
      cups: f.cups.map((c, i) => ({ ...c, price: 39000 + 6000 * ((fixture + i) % 4) })),
      prints: {},
    };
    orders.set(order.id, order);
    const out = [];
    if (receipt) out.push(addJob(order, ''));
    if (label) out.push(addJob(order, 'tem'));
    return { order, jobs: out };
  }
  function reprint(orderId, what) {
    const order = orders.get(orderId);
    if (!order) throw new Error('Khong co don nay');
    return addJob(order, what === 'tem' ? 'tem' : '');
  }

  // Dung logic cua POST /api/pc/<pkey>. Tra ve {status, body}.
  function poll(key, body) {
    if (key !== store.pkey) return { status: 404, body: { error: 'Mã kết nối không đúng' } };
    const b = body && typeof body === 'object' ? body : {};
    const want = b.want ?? [], ok = b.ok ?? [], bad = b.bad ?? [];
    const idList = (l) => Array.isArray(l) && l.length <= 50 && l.every((x) => typeof x === 'string' && ID.test(x));
    if (!Array.isArray(want) || want.length > 5 || !want.every((k) => KINDS.has(k)) || !idList(ok) || !idList(bad)) {
      return { status: 400, body: { error: 'Yêu cầu không hợp lệ' } };
    }
    const t = now();
    sweep();
    // Gia lap ACK bi mat tren duong truyen: bo qua ok/bad, job se duoc dua lai sau lease.
    for (const id of flags.dropAcks ? [] : ok) {
      const i = jobs.findIndex((j) => j.id === id);
      if (i < 0) continue; // ACK lap lai: khong sao
      mark(jobs[i], 'ok');
      if (jobs[i].kind === 'tem') store.tperr = ''; else store.perr = '';
      log('ok', id);
      jobs.splice(i, 1);
    }
    for (const id of flags.dropAcks ? [] : bad) {
      const j = jobs.find((x) => x.id === id);
      if (!j) continue;
      j.sent = 0;
      mark(j, 'fail', 'ERROR');
      if (j.kind === 'tem') store.tperr = 'ERROR'; else store.perr = 'ERROR';
      log('bad', id);
    }
    if (want.includes('')) store.seen = t;
    if (want.includes('tem')) store.tseen = t;
    const offer = jobs
      .filter((j) => want.includes(j.kind) && (j.sent === 0 || t - j.sent > lease))
      .sort((a, b2) => a.created - b2.created)
      .slice(0, 5);
    for (const j of offer) j.sent = t;
    return { status: 200, body: { store: store.name, jobs: offer.map(({ id, kind, drawer, pages }) => ({ id, kind, drawer, pages })) } };
  }

  function state() {
    sweep();
    const t = now();
    const online = (seen, err) => (t - seen < ONLINE_MS ? (err ? 'Máy in báo lỗi' : 'online') : 'Máy in mất kết nối');
    return {
      store: { name: store.name, paper: store.paper, tpaper: store.tpaper, ticket: store.ticket, drawer: store.drawer, receipt: online(store.seen, store.perr), label: online(store.tseen, store.tperr) },
      queue: jobs.map((j) => ({ id: j.id, kind: j.kind, drawer: j.drawer, pages: j.pages.length, width: j.pages[0][0], age_s: Math.round((t - j.created) / 1000), leased: j.sent > 0 && t - j.sent <= lease, order: j.order })),
      orders: [...orders.values()].reverse().map((o) => ({ id: o.id, number: o.number, cash: o.cash, items: o.cups.map((c) => c.item_name), prints: o.prints })),
    };
  }

  const app = express();
  app.use(express.json({ limit: '1mb' }));
  app.use((err, req, res, next) => (err ? res.status(400).json({ error: 'JSON không hợp lệ' }) : next()));
  app.post('/api/pc/:pkey', (req, res) => { const r = poll(req.params.pkey, req.body); res.status(r.status).json(r.body); });
  const guard = (fn) => (req, res) => { try { res.json(fn(req)); } catch (e) { res.status(400).json({ error: e.message }); } };
  app.get('/mock/state', guard(() => state()));
  app.post('/mock/sell', guard((req) => {
    const { order, jobs: made } = sell(Number(req.body?.fixture ?? 0), req.body ?? {});
    return { order: order.id, number: order.number, jobs: made.map((j) => ({ id: j.id, kind: j.kind })) };
  }));
  app.post('/mock/reprint', guard((req) => { const j = reprint(req.body?.order, req.body?.what); return { id: j.id, kind: j.kind }; }));
  app.post('/mock/store', guard((req) => {
    for (const k of ['paper', 'tpaper', 'ticket', 'drawer']) if (req.body?.[k] !== undefined) store[k] = ['ticket', 'drawer'].includes(k) ? (req.body[k] ? 1 : 0) : String(req.body[k]);
    return state().store;
  }));
  app.post('/mock/drop-acks', guard((req) => { flags.dropAcks = !!req.body?.on; return { dropAcks: flags.dropAcks }; }));
  app.delete('/mock/jobs',guard(() => { jobs.length = 0; orders.clear(); return { ok: true }; }));
  app.get('/', (req, res) => res.type('html').send(PAGE.replaceAll('__CODE__', `/api/pc/${store.pkey}`).replace('__N__', String(FIXTURES.length))));

  return { app, poll, sell, reprint, state, store, jobs, flags };
}

const PAGE = `<!doctype html><html lang="vi"><head><meta charset="utf-8"><title>Mock GAMPOS</title>
<style>body{font:14px/1.45 Segoe UI,Arial,sans-serif;margin:20px;color:#1f2328;max-width:980px}
table{border-collapse:collapse;width:100%;margin:8px 0}th,td{border-bottom:1px solid #d8dee4;padding:5px 8px;text-align:left}
th{background:#f6f8fa}button,select{font:inherit;padding:4px 10px;margin-right:6px}code{background:#f6f8fa;padding:2px 6px}
.ok{color:#116329}.fail{color:#a40e26}.wait{color:#7d4e00}</style></head><body>
<h2>Mock GAMPOS — cửa hàng <span id="name"></span></h2>
<p>Mã kết nối (đường dẫn, ghép với địa chỉ máy này): <code>__CODE__</code><br>
Từ emulator Android: <code>http://10.0.2.2:<span id="port"></span>__CODE__</code></p>
<p>Máy in bill: <b id="r"></b> · Máy in tem: <b id="l"></b></p>
<p>Đơn mẫu <select id="fx"></select>
<label><input type="checkbox" id="cash" checked> Tiền mặt (mở két)</label>
<button onclick="sell()">Bán đơn</button>
Khổ bill <select id="paper" onchange="cfg()"><option>80</option><option>58</option></select>
Khổ tem <select id="tpaper" onchange="cfg()"><option>58</option><option>40</option></select></p>
<h3>Đơn hàng</h3><table><thead><tr><th>Đơn</th><th>Món</th><th>Bill</th><th>Phiếu bếp</th><th>Tem</th><th></th></tr></thead><tbody id="o"></tbody></table>
<h3>Hàng đợi</h3><table><thead><tr><th>Job</th><th>Loại</th><th>Trang</th><th>Rộng</th><th>Tuổi</th><th>Đang giữ</th></tr></thead><tbody id="q"></tbody></table>
<script>
const $=id=>document.getElementById(id),esc=s=>String(s??'').replace(/[&<>"]/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c]));
const post=(u,b)=>fetch(u,{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify(b)}).then(tick);
const st=p=>p?'<span class="'+p.st+'">'+({wait:'Đang chờ',ok:'Đã in',fail:'Lỗi'}[p.st])+(p.err?' ('+esc(p.err)+')':'')+'</span>':'—';
for(let i=0;i<__N__;i++)$('fx').add(new Option('Đơn mẫu '+(i+1),i));$('port').textContent=location.port;
function sell(){post('/mock/sell',{fixture:+$('fx').value,cash:$('cash').checked})}
function cfg(){post('/mock/store',{paper:$('paper').value,tpaper:$('tpaper').value})}
function re(o,w){post('/mock/reprint',{order:o,what:w})}
async function tick(){try{const s=await(await fetch('/mock/state')).json();$('name').textContent=s.store.name;$('r').textContent=s.store.receipt;$('l').textContent=s.store.label;
$('paper').value=s.store.paper;$('tpaper').value=s.store.tpaper;
$('o').innerHTML=s.orders.map(o=>'<tr><td>#'+esc(o.number)+'</td><td>'+esc(o.items.join(', '))+'</td><td>'+st(o.prints.bill)+'</td><td>'+st(o.prints.kit)+'</td><td>'+st(o.prints.tem)+'</td><td><button onclick="re(\\''+o.id+'\\',\\'bill\\')">In lại bill</button><button onclick="re(\\''+o.id+'\\',\\'tem\\')">In lại tem</button></td></tr>').join('');
$('q').innerHTML=s.queue.map(j=>'<tr><td><code>'+esc(j.id)+'</code></td><td>'+(j.kind||'bill')+(j.drawer?' + két':'')+'</td><td>'+j.pages+'</td><td>'+j.width+'px</td><td>'+j.age_s+'s</td><td>'+(j.leased?'có':'')+'</td></tr>').join('');}catch(e){}}
tick();setInterval(tick,2000);
</script></body></html>`;

if (import.meta.url === pathToFileURL(process.argv[1] ?? '').href) {
  try { process.loadEnvFile(path.resolve(import.meta.dirname, '..', '.env')); } catch { /* khong co .env */ }
  const HOST = process.env.GAMPOS_HOST || '127.0.0.1';
  const PORT = Number(process.env.GAMPOS_PORT || 4200);
  const log = (...a) => console.log(new Date().toISOString(), '[gampos]', ...a);
  const g = createGampos({
    pkey: process.env.GAMPOS_PKEY || undefined,
    storeName: process.env.GAMPOS_STORE || undefined,
    lease: Number(process.env.GAMPOS_LEASE_MS || 90_000),
    expire: Number(process.env.GAMPOS_EXPIRE_MS || 30 * 60_000),
    log,
  });
  g.app.listen(PORT, HOST, () => log(`Mock GAMPOS: http://${HOST}:${PORT}  ma ket noi: http://${HOST}:${PORT}/api/pc/${g.store.pkey}`));
}
