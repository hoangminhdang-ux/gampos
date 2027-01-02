// Print Bridge: webserver cuc bo (chi bind 127.0.0.1) + UI test + ket noi outbound toi Cloud Print.
import express from 'express';
import fs from 'node:fs';
import path from 'node:path';
import { env, ROOT } from './env.js';
import { logger, logBus, recentLogs } from './log.js';
import { ConfigStore, PRINT_MODES, WHATSAPP_MODES, PROTOCOLS } from './config-store.js';
import { JobStore, statusField } from './job-store.js';
import { KeyedQueue } from './queue.js';
import { CloudClient } from './cloud-client.js';
import { MockPrinter } from './transport/mock-printer.js';
import { probe } from './transport/tcp9100.js';
import { WhatsAppSender } from './whatsapp/sender.js';
import { createDispatcher } from './dispatcher.js';
import { renderPng } from './label/render.js';
import { labels, buildJob } from '../fixtures/orders.js';

const log = logger('bridge');
fs.mkdirSync(env.dataDir, { recursive: true });

const config = new ConfigStore(env.printersFile, env.printersExample);
const store = new JobStore(env.dataDir);
const queue = new KeyedQueue();
const mockPrinter = new MockPrinter({ port: env.mockTcpPort, outDir: path.join(env.dataDir, 'mock-printer') });
const whatsapp = new WhatsAppSender({ cdpUrl: env.chromeCdpUrl, minIntervalMs: env.whatsappMinIntervalMs, timeoutMs: env.whatsappTimeoutMs });
const cloud = new CloudClient({ cloudUrl: env.cloudUrl, bridgeId: env.bridgeId, onJob: (job, meta) => dispatcher.handle(job, meta) });
const dispatcher = createDispatcher({ env, config, store, cloud, queue, whatsapp });

// Job dang do tu lan chay truoc: bao failed, khong tu in lai.
for (const rec of store.failInterrupted()) {
  log.warn(`Job ${rec.job_id} dang do tu lan chay truoc -> failed`);
  cloud.ack(rec.job_id, { [statusField(rec.target)]: 'failed', detail: rec.detail });
}

const app = express();
app.use(express.json({ limit: '2mb' }));

// Chi nhan request tu chinh trang UI cua bridge: chan trang web khac goi vao 127.0.0.1.
const allowedOrigins = new Set([`http://127.0.0.1:${env.port}`, `http://localhost:${env.port}`]);
app.use((req, res, next) => {
  const origin = req.headers.origin;
  if (origin && !allowedOrigins.has(origin)) return res.status(403).json({ error: 'origin_not_allowed' });
  if (!['GET', 'HEAD'].includes(req.method) && req.headers['content-length'] > 0 && !req.is('application/json')) {
    return res.status(415).json({ error: 'content_type_must_be_json' });
  }
  next();
});

const viewJob = (rec) => ({
  job_id: rec.job_id,
  idempotency_key: rec.idempotency_key,
  target: rec.target,
  printer_id: rec.printer_id,
  order_id: rec.order_id,
  printer_status: rec.printer_status,
  whatsapp_status: rec.whatsapp_status,
  detail: rec.detail,
  duplicates: rec.duplicates,
  received_at: rec.received_at,
  updated_at: rec.updated_at,
  whatsapp_channel: rec.job.whatsapp_channel ?? null,
  payload: rec.job.payload,
  label_url: `/jobs/${encodeURIComponent(rec.job_id)}/label.png`,
});

app.get('/health', (req, res) => {
  res.json({
    ok: true,
    service: 'print-bridge',
    bridge_id: env.bridgeId,
    listen: `${env.host}:${env.port}`,
    cloud: cloud.status(),
    settings: config.settings,
    config: { file: env.printersFile, loaded_at: config.loadedAt, error: config.lastError },
    queues: queue.stats(),
    counters: dispatcher.counters,
    mock_printer: mockPrinter.status(),
    whatsapp: whatsapp.status(),
    jobs: store.jobs.size,
  });
});

app.get('/meta', (req, res) => res.json({ print_modes: PRINT_MODES, whatsapp_modes: WHATSAPP_MODES, protocols: PROTOCOLS }));

// --- May in ---
app.get('/printers', (req, res) => res.json({ printers: config.printers }));

app.post('/printers', (req, res) => {
  const r = config.upsertPrinter(req.body || {}, { mustBeNew: true });
  if (r.errors) return res.status(400).json({ error: 'invalid_printer', details: r.errors });
  res.status(201).json(r);
});

app.put('/printers/:id', (req, res) => {
  const current = config.getPrinter(req.params.id);
  if (!current) return res.status(404).json({ error: 'not_found' });
  // PUT nhan ca cap nhat tung phan (vd chi { enabled: false }).
  const body = req.body || {};
  const merged = { ...current, ...body, id: current.id, label_size_mm: { ...current.label_size_mm, ...(body.label_size_mm || {}) } };
  const r = config.upsertPrinter(merged, { mustExist: true });
  if (r.errors) return res.status(400).json({ error: 'invalid_printer', details: r.errors });
  res.json(r);
});

app.delete('/printers/:id', (req, res) => {
  if (!config.removePrinter(req.params.id)) return res.status(404).json({ error: 'not_found' });
  res.json({ ok: true });
});

// Thu ket noi TCP toi may in (khong in gi). Theo print_mode hien tai.
app.post('/printers/:id/test', async (req, res) => {
  const printer = config.getPrinter(req.params.id);
  if (!printer) return res.status(404).json({ error: 'not_found' });
  const mode = config.settings.print_mode;
  if (mode === 'dry_run') return res.json({ ok: true, mode, note: 'dry_run: khong mo socket' });
  const dest = mode === 'mock_tcp_9100' ? { host: '127.0.0.1', port: env.mockTcpPort } : { host: printer.host, port: printer.port };
  const result = await probe(dest);
  log.info(`Test ket noi may in ${printer.id} (${mode}): ${result.ok ? 'OK' : 'LOI ' + result.error}`, result);
  res.json({ mode, ...result });
});

// Xem truoc tem mau theo kich thuoc may in.
app.get('/printers/:id/preview.png', (req, res) => {
  const printer = config.getPrinter(req.params.id);
  if (!printer) return res.status(404).json({ error: 'not_found' });
  const label = labels[Number(req.query.fixture) || 0] || labels[0];
  res.type('png').send(renderPng(label.payload, printer));
});

// --- Settings (print_mode, whatsapp_mode, whatsapp_channel_override) ---
app.get('/settings', (req, res) => res.json({ settings: config.settings }));
app.put('/settings', (req, res) => {
  const r = config.updateSettings(req.body || {});
  if (r.errors) return res.status(400).json({ error: 'invalid_settings', details: r.errors });
  res.json(r);
});

// --- Job ---
app.get('/jobs', (req, res) => {
  let list = store.list();
  if (req.query.target) list = list.filter((r) => r.target === req.query.target);
  res.json({ jobs: list.slice(0, Number(req.query.limit) || 100).map(viewJob) });
});

app.get('/jobs/:id', (req, res) => {
  const rec = store.get(req.params.id);
  if (!rec) return res.status(404).json({ error: 'not_found' });
  res.json({ job: viewJob(rec) });
});

app.get('/jobs/:id/label.png', (req, res) => {
  const rec = store.get(req.params.id);
  if (!rec) return res.status(404).json({ error: 'not_found' });
  const file = path.join(dispatcher.jobDir(rec), 'label.png');
  if (!fs.existsSync(file)) return res.status(404).json({ error: 'label_not_rendered' });
  res.type('png').send(fs.readFileSync(file));
});

// Reprint: tao job MOI tren cloud (idempotency_key moi) voi cung payload va cung target.
app.post('/jobs/:id/reprint', async (req, res) => {
  const rec = store.get(req.params.id);
  if (!rec) return res.status(404).json({ error: 'not_found' });
  const { job_id, printer_status, whatsapp_status, created_at, pushed_at, ...base } = rec.job;
  const job = { ...base, idempotency_key: `${rec.idempotency_key || rec.job_id}:reprint:${Date.now()}` };
  try {
    const r = await cloud.createJob(job);
    log.info(`Reprint job ${rec.job_id} -> ${r.body.job?.job_id}`);
    res.status(r.status).json(r.body);
  } catch (err) {
    res.status(502).json({ error: 'cloud_unreachable', message: err.message });
  }
});

// --- Test: ban job mau len Cloud Print (cloud se push nguoc ve bridge) ---
app.get('/fixtures', (req, res) => res.json({ fixtures: labels.map((l, index) => ({ index, title: l.title, payload: l.payload, whatsapp_channel: l.order.whatsapp_channel })) }));

app.post('/test/send', async (req, res) => {
  const b = req.body || {};
  if (!['printer', 'whatsapp'].includes(b.target)) return res.status(400).json({ error: 'target phai la "printer" hoac "whatsapp"' });
  let job;
  try {
    job = buildJob(Number(b.fixture) || 0, {
      target: b.target,
      printer_id: b.printer_id,
      whatsapp_channel: b.whatsapp_channel,
      idempotency_key: b.idempotency_key,
      // Mac dinh moi lan bam la mot job moi; fixed_key=true de test chong trung.
      keySuffix: b.fixed_key || b.idempotency_key ? undefined : Date.now().toString(36),
    });
  } catch (err) {
    return res.status(400).json({ error: err.message });
  }
  try {
    const url = `${env.cloudUrl}/api/jobs${b.redeliver ? '?redeliver=1' : ''}`;
    const r = await fetch(url, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(job), signal: AbortSignal.timeout(5000) });
    const body = await r.json();
    log.info(`Ban job mau target=${b.target} key=${job.idempotency_key} -> cloud ${r.status}${body.duplicate ? ' (cloud bao trung)' : ''}`);
    res.status(r.status).json(body);
  } catch (err) {
    res.status(502).json({ error: 'cloud_unreachable', message: `Khong goi duoc ${env.cloudUrl}: ${err.message}` });
  }
});

// --- WhatsApp: kiem tra Chrome/tab ---
app.get('/whatsapp/status', async (req, res) => {
  res.json({ ...whatsapp.status(), ...(await whatsapp.check()), mode: config.settings.whatsapp_mode, channel_override: config.settings.whatsapp_channel_override });
});

// --- Log realtime (SSE) ---
app.get('/events', (req, res) => {
  res.set({ 'content-type': 'text/event-stream', 'cache-control': 'no-cache', connection: 'keep-alive' });
  res.flushHeaders();
  const send = (entry) => res.write(`data: ${JSON.stringify(entry)}\n\n`);
  recentLogs(200).forEach(send);
  logBus.on('entry', send);
  const ping = setInterval(() => res.write(': ping\n\n'), 20000);
  req.on('close', () => { logBus.off('entry', send); clearInterval(ping); });
});

app.use(express.static(path.join(ROOT, 'bridge', 'public')));

app.use((err, req, res, next) => {
  if (err.type === 'entity.parse.failed') return res.status(400).json({ error: 'invalid_json' });
  log.error(`Loi API ${req.method} ${req.path}: ${err.message}`);
  res.status(500).json({ error: 'internal', message: err.message });
});

const server = app.listen(env.port, env.host, () => {
  log.info(`Print Bridge UI: http://${env.host}:${env.port}  (bridge_id=${env.bridgeId})`);
  mockPrinter.start();
  cloud.start();
});
server.on('error', (err) => {
  log.error(`Khong mo duoc ${env.host}:${env.port}: ${err.message}`);
  process.exit(1);
});

function shutdown() {
  log.info('Dang tat bridge...');
  store.flush();
  cloud.close(); config.close(); mockPrinter.close();
  whatsapp.close().finally(() => process.exit(0));
  setTimeout(() => process.exit(0), 1500).unref();
}
process.on('SIGINT', shutdown);
process.on('SIGTERM', shutdown);
