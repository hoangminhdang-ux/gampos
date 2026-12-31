// Luu job da nhan (de dedupe qua restart) + trang thai rieng printer_status / whatsapp_status.
import fs from 'node:fs';
import path from 'node:path';
import { logger } from './log.js';

const log = logger('jobs');
const MAX_JOBS = 1000;
export const FINAL = new Set(['printed', 'sent', 'failed']);

export const statusField = (target) => (target === 'printer' ? 'printer_status' : 'whatsapp_status');

export class JobStore {
  constructor(dataDir) {
    this.file = path.join(dataDir, 'jobs.json');
    this.jobs = new Map(); // job_id -> record
    this.keys = new Map(); // idempotency_key -> job_id
    this._timer = null;
    fs.mkdirSync(dataDir, { recursive: true });
    if (fs.existsSync(this.file)) {
      try {
        for (const rec of JSON.parse(fs.readFileSync(this.file, 'utf8'))) this._index(rec);
      } catch (err) {
        log.error(`Khong doc duoc ${this.file}: ${err.message}`);
      }
    }
  }

  _index(rec) {
    this.jobs.set(rec.job_id, rec);
    if (rec.idempotency_key) this.keys.set(rec.idempotency_key, rec.job_id);
  }

  // Tim ban ghi trung theo idempotency_key truoc, roi job_id.
  find(job) {
    const byKey = job.idempotency_key ? this.keys.get(job.idempotency_key) : null;
    return this.jobs.get(byKey) || this.jobs.get(job.job_id) || null;
  }

  add(job) {
    const now = new Date().toISOString();
    const rec = {
      job_id: job.job_id,
      idempotency_key: job.idempotency_key || null,
      target: job.target,
      printer_id: job.printer_id,
      order_id: job.order_id ?? null,
      printer_status: null,
      whatsapp_status: null,
      detail: null,
      duplicates: 0,
      received_at: now,
      updated_at: now,
      job,
    };
    this._index(rec);
    if (this.jobs.size > MAX_JOBS) {
      const oldest = this.jobs.values().next().value;
      this.jobs.delete(oldest.job_id);
      if (this.keys.get(oldest.idempotency_key) === oldest.job_id) this.keys.delete(oldest.idempotency_key);
    }
    this.save();
    return rec;
  }

  setStatus(rec, status, detail) {
    rec[statusField(rec.target)] = status;
    if (detail !== undefined) rec.detail = detail;
    rec.updated_at = new Date().toISOString();
    this.save();
  }

  // Job dang do khi bridge tat: danh dau failed thay vi tu in lai (tranh in trung).
  failInterrupted() {
    const hit = [];
    for (const rec of this.jobs.values()) {
      const s = rec[statusField(rec.target)];
      if (s && !FINAL.has(s)) {
        this.setStatus(rec, 'failed', { error: 'Bridge khoi dong lai khi job dang xu ly; bam Reprint neu can in lai' });
        hit.push(rec);
      }
    }
    return hit;
  }

  list() { return [...this.jobs.values()].reverse(); }
  get(id) { return this.jobs.get(id) || null; }

  save() {
    clearTimeout(this._timer);
    this._timer = setTimeout(() => this.flush(), 200);
  }

  flush() {
    clearTimeout(this._timer);
    try {
      const tmp = this.file + '.tmp';
      fs.writeFileSync(tmp, JSON.stringify([...this.jobs.values()]), 'utf8');
      fs.renameSync(tmp, this.file);
    } catch (err) {
      log.error(`Khong ghi duoc ${this.file}: ${err.message}`);
    }
  }
}
