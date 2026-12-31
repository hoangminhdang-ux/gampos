// Test end-to-end: tu dung mock cloud + bridge tren port rieng va thu muc data tam,
// khong dung toi printers.json / data that, khong can may in hay Chrome.
//   npm test
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { buildJob } from '../fixtures/orders.js';

const root = path.resolve(import.meta.dirname, '..');
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'print-bridge-test-'));
const CLOUD = 'http://127.0.0.1:4900';
const BRIDGE = 'http://127.0.0.1:4910';
const printersFile = path.join(tmp, 'printers.json');
const childEnv = {
  ...process.env,
  CLOUD_PORT: '4900', BRIDGE_PORT: '4910', CLOUD_URL: CLOUD, BRIDGE_ID: 'bridge-test',
  DATA_DIR: tmp, PRINTERS_FILE: printersFile, MOCK_TCP_PORT: '9910',
  CHROME_CDP_URL: 'http://127.0.0.1:9', // khong co Chrome o day -> WhatsApp "real" chac chan loi
  WHATSAPP_MIN_INTERVAL_MS: '0', TCP_TIMEOUT_MS: '2000',
};
const children = [];

const json = async (method, url, body) => {
  const res = await fetch(url, { method, headers: body ? { 'content-type': 'application/json' } : {}, body: body ? JSON.stringify(body) : undefined });
  return { status: res.status, body: await res.json() };
};
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
async function until(fn, what, timeoutMs = 8000) {
  const end = Date.now() + timeoutMs;
  for (;;) {
    const v = await fn().catch(() => null);
    if (v) return v;
    if (Date.now() > end) throw new Error(`Het thoi gian cho: ${what}`);
    await sleep(100);
  }
}
let seq = 0;
const send = (target, opts = {}, query = '') =>
  json('POST', `${CLOUD}/api/jobs${query}`, buildJob(opts.fixture ?? 0, { target, keySuffix: `t${++seq}`, ...opts }));
const cloudJob = async (id) => (await json('GET', `${CLOUD}/api/jobs/${id}`)).body.job;
const finalJob = (id, field) => until(async () => {
  const j = await cloudJob(id);
  return ['printed', 'sent', 'failed'].includes(j[field]) ? j : null;
}, `${field} cuoi cua job ${id}`);
const health = async () => (await json('GET', `${BRIDGE}/health`)).body;
const settings = (patch) => json('PUT', `${BRIDGE}/settings`, patch);

before(async () => {
  fs.copyFileSync(path.join(root, 'printers.example.json'), printersFile);
  for (const script of ['mock-cloud-print/server.js', 'bridge/server.js']) {
    children.push(spawn(process.execPath, [path.join(root, script)], { cwd: root, env: childEnv, stdio: 'ignore' }));
  }
  await until(async () => (await health()).cloud.connected && (await health()).mock_printer.listening, 'bridge ket noi cloud');
  await settings({ print_mode: 'mock_tcp_9100', whatsapp_mode: 'dry_run', whatsapp_channel_override: '' });
});

after(() => {
  for (const c of children) c.kill();
  setTimeout(() => fs.rmSync(tmp, { recursive: true, force: true }), 300).unref();
});

test('target printer: chi gui TCP 9100, khong dung WhatsApp', async () => {
  const h0 = await health();
  const { status, body } = await send('printer');
  assert.equal(status, 201);
  const job = await finalJob(body.job.job_id, 'printer_status');
  assert.equal(job.printer_status, 'printed');
  assert.equal(job.whatsapp_status, null, 'whatsapp_status phai de trong');
  assert.deepEqual(job.acks.map((a) => a.printer_status), ['received', 'printing', 'printed']);
  assert.ok(job.acks.every((a) => a.whatsapp_status === undefined), 'khong ACK nao mang whatsapp_status');
  const h1 = await until(async () => { const h = await health(); return h.mock_printer.received > h0.mock_printer.received ? h : null; }, 'may in gia nhan du lieu');
  assert.equal(h1.counters.tcp_sends, h0.counters.tcp_sends + 1);
  assert.equal(h1.counters.whatsapp_jobs, h0.counters.whatsapp_jobs);
  assert.equal(h1.counters.whatsapp_sends + h1.counters.whatsapp_dry_runs, h0.counters.whatsapp_sends + h0.counters.whatsapp_dry_runs);
  // May in gia nhan dung payload TSPL.
  const raw = fs.readFileSync(h1.mock_printer.last_file);
  assert.ok(raw.subarray(0, 40).toString('ascii').startsWith('SIZE 50 mm,30 mm\r\nGAP 2 mm,0 mm'));
  assert.ok(raw.includes(Buffer.from('BITMAP 0,0,50,240,0,')));
  assert.ok(raw.subarray(-12).toString('ascii').endsWith('PRINT 1,1\r\n'));
});

test('target whatsapp: chi tao anh tem + ACK whatsapp, khong mo socket may in', async () => {
  const h0 = await health();
  const { body } = await send('whatsapp', { fixture: 2 });
  const job = await finalJob(body.job.job_id, 'whatsapp_status');
  assert.equal(job.whatsapp_status, 'sent');
  assert.equal(job.printer_status, null, 'printer_status phai de trong');
  assert.ok(job.acks.every((a) => a.printer_status === undefined), 'khong ACK nao mang printer_status');
  const h1 = await health();
  assert.equal(h1.counters.tcp_sends, h0.counters.tcp_sends, 'khong duoc gui TCP');
  assert.equal(h1.mock_printer.received, h0.mock_printer.received);
  assert.equal(h1.counters.whatsapp_dry_runs, h0.counters.whatsapp_dry_runs + 1);
  // Anh tem la PNG, dung ty le 50x30mm (400x240 dot x3).
  const png = Buffer.from(await (await fetch(`${BRIDGE}/jobs/${job.job_id}/label.png`)).arrayBuffer());
  assert.equal(png.subarray(1, 4).toString('ascii'), 'PNG');
  assert.equal(png.readUInt32BE(16), 1200);
  assert.equal(png.readUInt32BE(20), 720);
});

test('chong trung: gui lai cung idempotency_key khong in lan hai', async () => {
  const key = `dedupe-${Date.now()}`;
  const first = await send('printer', { idempotency_key: key });
  assert.equal(first.status, 201);
  await finalJob(first.body.job.job_id, 'printer_status');
  const h0 = await health();

  // Lan 2: cloud tu nhan ra trung.
  const second = await send('printer', { idempotency_key: key });
  assert.equal(second.status, 200);
  assert.equal(second.body.duplicate, true);
  assert.equal(second.body.job.job_id, first.body.job.job_id);

  // Lan 3: ep cloud day lai xuong bridge -> bridge phai tu bo qua.
  await send('printer', { idempotency_key: key }, '?redeliver=1');
  const h1 = await until(async () => { const h = await health(); return h.counters.duplicates_dropped > h0.counters.duplicates_dropped ? h : null; }, 'bridge bo qua job trung');
  assert.equal(h1.counters.tcp_sends, h0.counters.tcp_sends, 'khong duoc in lai');
  assert.equal(h1.mock_printer.received, h0.mock_printer.received);
  const job = await until(async () => { const j = await cloudJob(first.body.job.job_id); return j.acks.some((a) => a.detail?.duplicate) ? j : null; }, 'ACK duplicate');
  assert.equal(job.printer_status, 'printed');
});

test('doi whatsapp_channel co hieu luc ngay, khong restart', async () => {
  const startedAt = (await health()).cloud.connected_at;
  const channelOf = async (opts) => {
    const { body } = await send('whatsapp', opts);
    return (await finalJob(body.job.job_id, 'whatsapp_status')).acks.at(-1).detail;
  };
  // 1) channel cua job
  assert.deepEqual(pick(await channelOf({ whatsapp_channel: 'Kenh cua job' })), { channel: 'Kenh cua job', channel_source: 'job' });
  // 2) ghi de qua API/UI
  await settings({ whatsapp_channel_override: 'Kenh override A' });
  assert.deepEqual(pick(await channelOf({ whatsapp_channel: 'Kenh cua job' })), { channel: 'Kenh override A', channel_source: 'override' });
  await settings({ whatsapp_channel_override: 'Kenh override B' });
  assert.equal((await channelOf({})).channel, 'Kenh override B');
  // 3) bo override, job khong co channel -> default cua may in; sua tay file config
  await settings({ whatsapp_channel_override: '' });
  const cfg = JSON.parse(fs.readFileSync(printersFile, 'utf8'));
  cfg.printers[0].default_whatsapp_channel = 'Kenh sua tay trong file';
  await sleep(1100); // de mtime khac lan ghi truoc
  fs.writeFileSync(printersFile, JSON.stringify(cfg, null, 2));
  await until(async () => (await json('GET', `${BRIDGE}/printers`)).body.printers[0].default_whatsapp_channel === 'Kenh sua tay trong file', 'bridge nap lai file config', 5000);
  assert.deepEqual(pick(await channelOf({ whatsapp_channel: '' })), { channel: 'Kenh sua tay trong file', channel_source: 'printer_default' });
  assert.equal((await health()).cloud.connected_at, startedAt, 'bridge khong restart/khong ket noi lai');
});
const pick = (d) => ({ channel: d.channel, channel_source: d.channel_source });

test('WhatsApp loi khong chan va khong lam fail hang doi may in', async () => {
  await settings({ whatsapp_mode: 'real' }); // khong co Chrome -> loi
  const wa = await send('whatsapp');
  const pr = await send('printer');
  const printed = await finalJob(pr.body.job.job_id, 'printer_status');
  assert.equal(printed.printer_status, 'printed');
  const failed = await finalJob(wa.body.job.job_id, 'whatsapp_status');
  assert.equal(failed.whatsapp_status, 'failed');
  assert.match(failed.acks.at(-1).detail.error, /Chrome/);
  assert.equal(failed.printer_status, null);
  await settings({ whatsapp_mode: 'dry_run' });
});

test('dry_run: luu file .bin, khong mo socket; may in tat thi job failed', async () => {
  await settings({ print_mode: 'dry_run' });
  const h0 = await health();
  const { body } = await send('printer', { fixture: 5 });
  const job = await finalJob(body.job.job_id, 'printer_status');
  const detail = job.acks.at(-1).detail;
  assert.equal(detail.mode, 'dry_run');
  assert.equal(fs.statSync(detail.file).size, detail.bytes);
  assert.equal((await health()).counters.tcp_sends, h0.counters.tcp_sends);

  await json('PUT', `${BRIDGE}/printers/apos-bar-01`, { enabled: false });
  const off = await send('printer');
  assert.equal((await finalJob(off.body.job.job_id, 'printer_status')).printer_status, 'failed');
  await json('PUT', `${BRIDGE}/printers/apos-bar-01`, { enabled: true });
  await settings({ print_mode: 'mock_tcp_9100' });
});

test('FIFO theo may in + print_mode real toi host khong ton tai thi failed', async () => {
  const ids = [];
  for (let i = 0; i < 5; i++) ids.push((await send('printer', { fixture: i })).body.job.job_id);
  const done = await Promise.all(ids.map((id) => finalJob(id, 'printer_status')));
  assert.ok(done.every((j) => j.printer_status === 'printed'));
  const printedAt = done.map((j) => j.acks.find((a) => a.printer_status === 'printed').at);
  assert.deepEqual(printedAt, [...printedAt].sort(), 'in dung thu tu nhan');

  await json('PUT', `${BRIDGE}/printers/apos-bar-01`, { host: '127.0.0.1', port: 9 });
  await settings({ print_mode: 'real' });
  const bad = await send('printer');
  const failed = await finalJob(bad.body.job.job_id, 'printer_status');
  assert.equal(failed.printer_status, 'failed');
  assert.match(failed.acks.at(-1).detail.error, /127\.0\.0\.1:9/);
  await settings({ print_mode: 'mock_tcp_9100' });
});

test('ZPL: payload dung khung ^XA ... ^GFA ... ^XZ', async () => {
  await json('PUT', `${BRIDGE}/printers/apos-bar-02`, { enabled: true });
  const h0 = await health();
  const { body } = await send('printer', { printer_id: 'apos-bar-02' });
  assert.equal((await finalJob(body.job.job_id, 'printer_status')).printer_status, 'printed');
  const h1 = await until(async () => { const h = await health(); return h.mock_printer.received > h0.mock_printer.received ? h : null; }, 'may in gia nhan ZPL');
  const zpl = fs.readFileSync(h1.mock_printer.last_file, 'ascii');
  // Tem 40x30mm @203dpi = 320x240 dot = 40 byte/dong x 240 dong = 9600 byte.
  assert.ok(zpl.startsWith('^XA^PW320^LL240^LH0,0^FO0,0^GFA,9600,9600,40,'));
  assert.ok(zpl.trimEnd().endsWith('^FS^PQ1^XZ'));
});
