// Nhan print_job, dedupe, roi dua vao DUNG MOT trong hai luong:
//   target "printer"  -> hang doi rieng cua may in -> TCP 9100 (khong dung WhatsApp)
//   target "whatsapp" -> hang doi WhatsApp         -> Chrome  (khong mo socket may in)
import fs from 'node:fs';
import path from 'node:path';
import { logger } from './log.js';
import { statusField } from './job-store.js';
import { renderPng, renderMono, optionsLine } from './label/render.js';
import { encodeForPrinter } from './label/encode.js';
import { sendRaw } from './transport/tcp9100.js';

const log = logger('dispatch');
const safe = (s) => String(s).replace(/[^a-zA-Z0-9_-]/g, '_');

export function buildCaption(job) {
  const p = job.payload || {};
  const opts = optionsLine(p);
  return [
    `🏷️ ${p.store_name || ''}`.trim(),
    `Đơn ${p.order_code || job.order_id || ''} · Tem ${p.label_index ?? 1}/${p.label_total ?? 1}`,
    `${p.item_name || ''}${opts ? ` (${opts})` : ''}`,
    p.toppings?.length ? `+ ${p.toppings.join(', ')}` : '',
    p.note ? `Ghi chú: ${p.note}` : '',
  ].filter(Boolean).join('\n');
}

export function createDispatcher({ env, config, store, cloud, queue, whatsapp }) {
  const counters = { printer_jobs: 0, whatsapp_jobs: 0, tcp_sends: 0, dry_run_files: 0, whatsapp_sends: 0, whatsapp_dry_runs: 0, duplicates_dropped: 0 };
  const jobDir = (rec) => path.join(env.dataDir, 'jobs', safe(rec.job_id));
  const ack = (jobId, rec, detail) => cloud.ack(jobId, { [statusField(rec.target)]: rec[statusField(rec.target)], ...(detail ? { detail } : {}) });

  function setStatus(rec, status, detail) {
    store.setStatus(rec, status, detail);
    ack(rec.job_id, rec, detail);
  }

  // Preview PNG dung cho ca 2 luong (UI, lich su, dinh kem WhatsApp).
  function writeLabelPng(rec, printer) {
    const dir = jobDir(rec);
    fs.mkdirSync(dir, { recursive: true });
    const file = path.join(dir, 'label.png');
    fs.writeFileSync(file, renderPng(rec.job.payload, printer));
    return file;
  }

  // Luong 1: may in. Khong tham chieu toi `whatsapp`.
  async function runPrinter(rec) {
    const job = rec.job;
    try {
      const printer = config.getPrinter(job.printer_id);
      if (!printer) throw new Error(`Khong co may in "${job.printer_id}" trong cau hinh`);
      if (!printer.enabled) throw new Error(`May in "${printer.id}" dang bi tat (enabled=false)`);
      setStatus(rec, 'printing');
      writeLabelPng(rec, printer);
      const { data, format } = encodeForPrinter(renderMono(job.payload, printer), printer, job.payload);
      const binFile = path.join(jobDir(rec), `payload.${format}.bin`);
      fs.writeFileSync(binFile, data);

      const mode = config.settings.print_mode;
      const detail = { mode, protocol: format, bytes: data.length, file: binFile };
      if (mode === 'dry_run') {
        counters.dry_run_files++;
        log.info(`[dry_run] Khong mo socket; da luu ${data.length} byte -> ${binFile}`);
      } else {
        const dest = mode === 'mock_tcp_9100'
          ? { host: '127.0.0.1', port: env.mockTcpPort }
          : { host: printer.host, port: printer.port };
        const res = await sendRaw({ ...dest, data, timeoutMs: env.tcpTimeoutMs });
        counters.tcp_sends++;
        Object.assign(detail, dest, { duration_ms: res.duration_ms });
        log.info(`Da gui ${data.length} byte ${format.toUpperCase()} toi ${dest.host}:${dest.port} (${mode})`);
      }
      setStatus(rec, 'printed', detail);
    } catch (err) {
      log.error(`In that bai job ${rec.job_id}: ${err.message}`);
      setStatus(rec, 'failed', { error: err.message });
    }
  }

  // Luong 2: WhatsApp. Khong import/goi transport TCP.
  async function runWhatsapp(rec) {
    const job = rec.job;
    try {
      setStatus(rec, 'sending');
      // Anh tem ve theo kich thuoc may in cua job (neu co), khong thi tem 50x30mm mac dinh.
      const printer = config.getPrinter(job.printer_id) || { label_size_mm: { width: 50, height: 30 }, dpi: 203 };
      const imagePath = writeLabelPng(rec, printer);
      // Doc channel tai thoi diem gui -> doi channel co hieu luc ngay, khong can restart.
      const { channel, source } = config.resolveChannel(job);
      if (!channel) throw new Error('Chua co whatsapp_channel (override, job va default cua may in deu trong)');
      const caption = buildCaption(job);
      const mode = config.settings.whatsapp_mode;
      const detail = { mode, channel, channel_source: source, image: imagePath };
      if (mode === 'dry_run') {
        counters.whatsapp_dry_runs++;
        log.info(`[dry_run] Se gui anh tem vao "${channel}" (nguon: ${source}), khong dung toi Chrome`);
      } else {
        await whatsapp.send({ channel, imagePath, caption });
        counters.whatsapp_sends++;
      }
      setStatus(rec, 'sent', detail);
    } catch (err) {
      log.error(`Gui WhatsApp that bai job ${rec.job_id}: ${err.message}`);
      setStatus(rec, 'failed', { error: err.message });
    }
  }

  function handle(job, meta = {}) {
    if (!job?.job_id || !['printer', 'whatsapp'].includes(job.target)) {
      log.error('Bo qua job khong hop le', { job_id: job?.job_id, target: job?.target });
      return { accepted: false };
    }
    const dup = store.find(job);
    if (dup) {
      dup.duplicates++;
      store.save();
      counters.duplicates_dropped++;
      log.warn(`Bo qua job trung (key=${job.idempotency_key}, job_id=${job.job_id}${meta.redelivered ? ', cloud gui lai' : ''}); trang thai hien tai: ${dup[statusField(dup.target)]}`);
      // Bao lai trang thai cu cho cloud, KHONG thuc hien lai.
      ack(job.job_id, dup, { duplicate: true, original_job_id: dup.job_id });
      return { accepted: false, duplicate: true };
    }
    const rec = store.add(job);
    setStatus(rec, 'received');
    if (job.target === 'printer') {
      counters.printer_jobs++;
      queue.enqueue(`printer:${job.printer_id}`, () => runPrinter(rec));
    } else {
      counters.whatsapp_jobs++;
      queue.enqueue('whatsapp', () => runWhatsapp(rec));
    }
    return { accepted: true };
  }

  return { handle, counters, jobDir };
}
