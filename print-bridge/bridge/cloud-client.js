// Ket noi outbound toi Cloud Print: nhan print_job qua WebSocket, gui ACK qua REST.
import WebSocket from 'ws';
import { logger } from './log.js';

const log = logger('cloud');

export class CloudClient {
  constructor({ cloudUrl, bridgeId, onJob }) {
    this.cloudUrl = cloudUrl;
    this.bridgeId = bridgeId;
    this.onJob = onJob;
    this.connected = false;
    this.lastError = null;
    this.connectedAt = null;
    this.ackQueue = [];
    this.acksSent = 0;
    this._flushing = false;
    this._retry = 0;
    this._closed = false;
  }

  start() { this._connect(); }

  _connect() {
    if (this._closed) return;
    const url = this.cloudUrl.replace(/^http/, 'ws') + `/ws?bridge_id=${encodeURIComponent(this.bridgeId)}`;
    const ws = new WebSocket(url);
    this.ws = ws;
    ws.on('open', () => {
      this.connected = true; this.lastError = null; this._retry = 0;
      this.connectedAt = new Date().toISOString();
      log.info(`Da ket noi Cloud Print ${url}`);
      this._flushAcks();
    });
    ws.on('message', (raw) => {
      let msg;
      try { msg = JSON.parse(raw.toString()); } catch { return log.warn('Bo qua message khong phai JSON'); }
      if (msg.type === 'print_job' && msg.job) {
        Promise.resolve(this.onJob(msg.job, { redelivered: !!msg.redelivered }))
          .catch((err) => log.error(`Loi xu ly job ${msg.job.job_id}: ${err.message}`));
      }
    });
    ws.on('error', (err) => { this.lastError = err.message; });
    ws.on('close', () => {
      if (this.connected) log.warn('Mat ket noi Cloud Print');
      this.connected = false;
      if (this._closed) return;
      const delay = Math.min(10000, 500 * 2 ** this._retry++);
      this._timer = setTimeout(() => this._connect(), delay);
    });
  }

  // ACK khong bao gio lam fail job: loi mang thi xep hang gui lai.
  ack(jobId, body) {
    this.ackQueue.push({ jobId, body: { ...body, bridge_id: this.bridgeId } });
    this._flushAcks();
  }

  async _flushAcks() {
    if (this._flushing) return;
    this._flushing = true;
    try {
      while (this.ackQueue.length) {
        const { jobId, body } = this.ackQueue[0];
        try {
          const res = await fetch(`${this.cloudUrl}/api/jobs/${encodeURIComponent(jobId)}/ack`, {
            method: 'POST',
            headers: { 'content-type': 'application/json' },
            body: JSON.stringify(body),
            signal: AbortSignal.timeout(5000),
          });
          // 404: cloud khong con job nay (vd mock cloud restart) -> bo, khong gui lai mai.
          if (!res.ok && res.status !== 404) throw new Error(`HTTP ${res.status}`);
          if (res.status === 404) log.warn(`Cloud khong biet job ${jobId}, bo ACK`);
          else this.acksSent++;
          this.ackQueue.shift();
        } catch (err) {
          this.lastError = `ACK: ${err.message}`;
          clearTimeout(this._ackTimer);
          if (!this._closed) this._ackTimer = setTimeout(() => this._flushAcks(), 2000);
          return;
        }
      }
    } finally {
      this._flushing = false;
    }
  }

  async createJob(job) {
    const res = await fetch(`${this.cloudUrl}/api/jobs`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify(job),
      signal: AbortSignal.timeout(5000),
    });
    const body = await res.json().catch(() => ({}));
    return { status: res.status, body };
  }

  status() {
    return {
      url: this.cloudUrl, connected: this.connected, connected_at: this.connectedAt,
      last_error: this.lastError, acks_sent: this.acksSent, acks_pending: this.ackQueue.length,
    };
  }

  close() {
    this._closed = true;
    clearTimeout(this._timer); clearTimeout(this._ackTimer);
    this.ws?.close();
  }
}
