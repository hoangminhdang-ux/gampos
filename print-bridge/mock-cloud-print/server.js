// Mock Cloud Print Server (dev/localhost).
// REST tao job + WebSocket push toi bridge + endpoint nhan ACK + trang lich su job.
import express from 'express';
import http from 'node:http';
import path from 'node:path';
import { randomUUID } from 'node:crypto';
import { WebSocketServer } from 'ws';

try { process.loadEnvFile(path.resolve(import.meta.dirname, '..', '.env')); } catch { /* khong co .env */ }

// Mac dinh chi nghe loopback. Dat CLOUD_HOST=0.0.0.0 khi can cho thiet bi Android trong LAN ket noi vao.
const HOST = process.env.CLOUD_HOST || '127.0.0.1';
const PORT = Number(process.env.CLOUD_PORT || 4000);
const TARGETS = new Set(['printer', 'whatsapp']);
const FINAL = new Set(['printed', 'sent', 'failed']);

const jobs = new Map();   // job_id -> job
const byKey = new Map();  // idempotency_key -> job_id
const bridges = new Set();

const statusField = (job) => (job.target === 'printer' ? 'printer_status' : 'whatsapp_status');
const isPending = (job) => !FINAL.has(job[statusField(job)]);
const log = (...a) => console.log(new Date().toISOString(), '[cloud]', ...a);

function pushJob(job) {
  const msg = JSON.stringify({ type: 'print_job', job: publicJob(job) });
  let sent = 0;
  for (const ws of bridges) {
    if (ws.readyState === ws.OPEN) { ws.send(msg); sent++; }
  }
  if (sent) job.pushed_at = new Date().toISOString();
  return sent;
}

// Ban gui cho bridge: khong kem lich su ACK.
function publicJob(job) {
  const { acks, ...rest } = job;
  return rest;
}

const app = express();
app.use(express.json({ limit: '2mb' }));

app.get('/health', (req, res) => {
  res.json({ ok: true, service: 'mock-cloud-print', bridges: bridges.size, jobs: jobs.size });
});

app.post('/api/jobs', (req, res) => {
  const b = req.body || {};
  const errors = [];
  if (!TARGETS.has(b.target)) errors.push('target phai la "printer" hoac "whatsapp"');
  if (!b.printer_id) errors.push('thieu printer_id');
  if (!b.idempotency_key) errors.push('thieu idempotency_key');
  if ((b.job_type || 'label') !== 'label') errors.push('job_type chi ho tro "label"');
  if (!b.payload || typeof b.payload !== 'object') errors.push('thieu payload');
  if (errors.length) return res.status(400).json({ error: 'invalid_job', details: errors });

  const existingId = byKey.get(b.idempotency_key);
  if (existingId) {
    const existing = jobs.get(existingId);
    existing.duplicate_requests = (existing.duplicate_requests || 0) + 1;
    log('trung idempotency_key', b.idempotency_key, '-> tra lai job', existingId);
    // Day lai neu job chua xong: bridge phai tu dedupe.
    if (req.query.redeliver === '1' || isPending(existing)) pushJob(existing);
    return res.status(200).json({ duplicate: true, job: existing });
  }

  const job = {
    job_id: randomUUID(),
    idempotency_key: String(b.idempotency_key),
    tenant_id: b.tenant_id ?? null,
    branch_id: b.branch_id ?? null,
    printer_id: String(b.printer_id),
    order_id: b.order_id ?? null,
    job_type: 'label',
    target: b.target,
    whatsapp_channel: b.whatsapp_channel ?? null,
    payload: b.payload,
    printer_status: b.target === 'printer' ? 'pending' : null,
    whatsapp_status: b.target === 'whatsapp' ? 'pending' : null,
    created_at: new Date().toISOString(),
    pushed_at: null,
    acks: [],
  };
  jobs.set(job.job_id, job);
  byKey.set(job.idempotency_key, job.job_id);
  const sent = pushJob(job);
  log('job moi', job.job_id, job.target, job.printer_id, sent ? `(push ${sent} bridge)` : '(chua co bridge, cho ket noi)');
  res.status(201).json({ duplicate: false, job });
});

app.get('/api/jobs', (req, res) => {
  let list = [...jobs.values()].reverse();
  if (req.query.target) list = list.filter((j) => j.target === req.query.target);
  if (req.query.order_id) list = list.filter((j) => j.order_id === req.query.order_id);
  res.json({ jobs: list });
});

app.get('/api/jobs/:id', (req, res) => {
  const job = jobs.get(req.params.id);
  if (!job) return res.status(404).json({ error: 'not_found' });
  res.json({ job });
});

// ACK/status tu bridge. printer_status va whatsapp_status la 2 truong doc lap.
app.post('/api/jobs/:id/ack', (req, res) => {
  const job = jobs.get(req.params.id);
  if (!job) return res.status(404).json({ error: 'not_found' });
  const b = req.body || {};
  const ack = { at: new Date().toISOString(), bridge_id: b.bridge_id ?? null };
  if (b.printer_status !== undefined) { job.printer_status = b.printer_status; ack.printer_status = b.printer_status; }
  if (b.whatsapp_status !== undefined) { job.whatsapp_status = b.whatsapp_status; ack.whatsapp_status = b.whatsapp_status; }
  if (b.detail !== undefined) ack.detail = b.detail;
  job.acks.push(ack);
  log('ACK', job.job_id, JSON.stringify({ printer_status: ack.printer_status, whatsapp_status: ack.whatsapp_status }));
  res.json({ ok: true, job });
});

app.delete('/api/jobs', (req, res) => {
  jobs.clear(); byKey.clear();
  res.json({ ok: true });
});

app.get('/', (req, res) => res.type('html').send(HISTORY_PAGE));

const server = http.createServer(app);
const wss = new WebSocketServer({ server, path: '/ws' });
wss.on('connection', (ws, req) => {
  const bridgeId = new URL(req.url, 'http://x').searchParams.get('bridge_id') || 'unknown';
  bridges.add(ws);
  log('bridge ket noi:', bridgeId);
  ws.send(JSON.stringify({ type: 'hello', server: 'mock-cloud-print' }));
  // Gui lai cac job chua co trang thai cuoi (bridge se dedupe).
  for (const job of jobs.values()) {
    if (isPending(job)) ws.send(JSON.stringify({ type: 'print_job', job: publicJob(job), redelivered: true }));
  }
  ws.on('close', () => { bridges.delete(ws); log('bridge ngat ket noi:', bridgeId); });
  ws.on('error', () => bridges.delete(ws));
});

server.listen(PORT, HOST, () => log(`Mock Cloud Print: http://${HOST}:${PORT}  (WS: ws://${HOST}:${PORT}/ws)`));

const HISTORY_PAGE = `<!doctype html>
<html lang="vi"><head><meta charset="utf-8"><title>Mock Cloud Print - Lịch sử job</title>
<style>
body{font:14px/1.4 Segoe UI,Arial,sans-serif;margin:20px;color:#1f2328}
table{border-collapse:collapse;width:100%}th,td{border-bottom:1px solid #d8dee4;padding:6px 8px;text-align:left;vertical-align:top}
th{background:#f6f8fa}.s{display:inline-block;padding:1px 8px;border-radius:10px;font-size:12px;background:#eaeef2}
.printed,.sent{background:#dafbe1;color:#116329}.failed{background:#ffebe9;color:#a40e26}.null{color:#8c959f;background:none}
code{font-size:12px}details{font-size:12px}
</style></head><body>
<h2>Mock Cloud Print — Lịch sử job</h2>
<p>Bridge đang kết nối: <b id="b">?</b> · Tổng job: <b id="n">?</b> · tự làm mới mỗi 2 giây</p>
<table><thead><tr><th>Tạo lúc</th><th>Đơn / Tem</th><th>target</th><th>printer_id</th><th>printer_status</th><th>whatsapp_status</th><th>idempotency_key</th><th>ACK</th></tr></thead><tbody id="t"></tbody></table>
<script>
const esc=s=>String(s??'').replace(/[&<>"]/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c]));
const pill=s=>'<span class="s '+esc(s)+'">'+esc(s===null?'—':s)+'</span>';
async function tick(){
  try{
    const h=await (await fetch('/health')).json();b.textContent=h.bridges;n.textContent=h.jobs;
    const {jobs}=await (await fetch('/api/jobs')).json();
    t.innerHTML=jobs.map(j=>'<tr><td>'+esc(new Date(j.created_at).toLocaleTimeString())+'</td><td>'+esc(j.payload.order_code||j.order_id)+'<br>'+esc(j.payload.item_name||'')+' · '+esc(j.payload.label_index)+'/'+esc(j.payload.label_total)+'</td><td><b>'+esc(j.target)+'</b></td><td>'+esc(j.printer_id)+'</td><td>'+pill(j.printer_status)+'</td><td>'+pill(j.whatsapp_status)+'</td><td><code>'+esc(j.idempotency_key)+'</code>'+(j.duplicate_requests?'<br>gửi trùng: '+j.duplicate_requests+' lần':'')+'</td><td><details><summary>'+j.acks.length+' ACK</summary><pre>'+esc(JSON.stringify(j.acks,null,1))+'</pre></details></td></tr>').join('');
  }catch(e){}
}
tick();setInterval(tick,2000);
</script></body></html>`;
