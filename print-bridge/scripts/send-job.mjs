// Ban job mau thang len Cloud Print (khong qua UI).
//   node scripts/send-job.mjs --list
//   node scripts/send-job.mjs --target printer  --fixture 0
//   node scripts/send-job.mjs --target whatsapp --fixture 2 --channel "Ten chat"
//   node scripts/send-job.mjs --target printer  --fixture 0 --key demo-key-1     (chay 2 lan de test chong trung)
//   node scripts/send-job.mjs --target printer  --all                             (ban tat ca tem mau)
import path from 'node:path';
import { parseArgs } from 'node:util';
import { labels, buildJob } from '../fixtures/orders.js';

try { process.loadEnvFile(path.resolve(import.meta.dirname, '..', '.env')); } catch { /* khong co .env */ }

const { values: a } = parseArgs({
  options: {
    list: { type: 'boolean' },
    all: { type: 'boolean' },
    target: { type: 'string' },
    fixture: { type: 'string', default: '0' },
    printer: { type: 'string' },
    channel: { type: 'string' },
    key: { type: 'string' },
    'fixed-key': { type: 'boolean' },
    redeliver: { type: 'boolean' },
    cloud: { type: 'string', default: process.env.CLOUD_URL || 'http://127.0.0.1:4000' },
  },
});

if (a.list) {
  labels.forEach((l, i) => console.log(`${i}: ${l.title}`));
  process.exit(0);
}
if (!['printer', 'whatsapp'].includes(a.target)) {
  console.error('Can --target printer | whatsapp (hoac --list de xem tem mau)');
  process.exit(2);
}

const indexes = a.all ? labels.map((_, i) => i) : [Number(a.fixture)];
for (const index of indexes) {
  const job = buildJob(index, {
    target: a.target,
    printer_id: a.printer,
    whatsapp_channel: a.channel,
    idempotency_key: a.key,
    keySuffix: a.key || a['fixed-key'] ? undefined : Date.now().toString(36),
  });
  const res = await fetch(`${a.cloud}/api/jobs${a.redeliver ? '?redeliver=1' : ''}`, {
    method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(job),
  });
  const body = await res.json();
  console.log(`HTTP ${res.status} ${body.duplicate ? 'TRUNG (khong tao job moi)' : 'job moi'}  job_id=${body.job?.job_id}  key=${job.idempotency_key}  target=${job.target}`);
  if (!res.ok) console.log(JSON.stringify(body));
}
