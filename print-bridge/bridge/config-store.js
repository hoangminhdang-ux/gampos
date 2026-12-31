// Cau hinh dong: danh sach may in + settings. Luu trong printers.json,
// sua qua Web UI/API hoac sua tay file; ca hai deu co hieu luc ma khong can restart.
import fs from 'node:fs';
import { EventEmitter } from 'node:events';
import { logger } from './log.js';

const log = logger('config');

export const PROTOCOLS = ['tspl', 'zpl', 'raw'];
export const PRINT_MODES = ['real', 'mock_tcp_9100', 'dry_run'];
export const WHATSAPP_MODES = ['real', 'dry_run'];

const DEFAULT_SETTINGS = {
  print_mode: 'mock_tcp_9100',
  whatsapp_mode: 'real',
  whatsapp_channel_override: '',
};

export function validatePrinter(input) {
  const errors = [];
  const p = {
    id: String(input.id ?? '').trim(),
    name: String(input.name ?? '').trim(),
    brand: String(input.brand ?? 'apos').trim() || 'apos',
    transport: 'tcp',
    host: String(input.host ?? '').trim(),
    port: Number(input.port ?? 9100),
    protocol: String(input.protocol ?? 'tspl').toLowerCase(),
    label_size_mm: {
      width: Number(input.label_size_mm?.width ?? 50),
      height: Number(input.label_size_mm?.height ?? 30),
    },
    gap_mm: Number(input.gap_mm ?? 2),
    dpi: Number(input.dpi ?? 203),
    enabled: input.enabled !== false,
    default_whatsapp_channel: String(input.default_whatsapp_channel ?? '').trim(),
  };
  if (!/^[a-zA-Z0-9_-]{1,64}$/.test(p.id)) errors.push('id chi gom chu, so, "-", "_" (toi da 64 ky tu)');
  if (!p.name) errors.push('thieu name');
  if (input.transport && input.transport !== 'tcp') errors.push('transport chi ho tro "tcp"');
  if (!p.host) errors.push('thieu host');
  if (!Number.isInteger(p.port) || p.port < 1 || p.port > 65535) errors.push('port khong hop le');
  if (!PROTOCOLS.includes(p.protocol)) errors.push(`protocol phai thuoc ${PROTOCOLS.join(' | ')}`);
  const { width, height } = p.label_size_mm;
  if (!(width >= 10 && width <= 200) || !(height >= 10 && height <= 300)) errors.push('label_size_mm khong hop le');
  if (!(p.dpi >= 100 && p.dpi <= 600)) errors.push('dpi khong hop le');
  if (!(p.gap_mm >= 0 && p.gap_mm <= 20)) errors.push('gap_mm khong hop le');
  return { printer: p, errors };
}

function validateSettings(input, base = DEFAULT_SETTINGS) {
  const s = { ...base };
  const errors = [];
  if (input.print_mode !== undefined) {
    if (PRINT_MODES.includes(input.print_mode)) s.print_mode = input.print_mode;
    else errors.push(`print_mode phai thuoc ${PRINT_MODES.join(' | ')}`);
  }
  if (input.whatsapp_mode !== undefined) {
    if (WHATSAPP_MODES.includes(input.whatsapp_mode)) s.whatsapp_mode = input.whatsapp_mode;
    else errors.push(`whatsapp_mode phai thuoc ${WHATSAPP_MODES.join(' | ')}`);
  }
  if (input.whatsapp_channel_override !== undefined) {
    s.whatsapp_channel_override = String(input.whatsapp_channel_override ?? '').trim();
  }
  return { settings: s, errors };
}

export class ConfigStore extends EventEmitter {
  constructor(file, exampleFile) {
    super();
    this.file = file;
    this.settings = { ...DEFAULT_SETTINGS };
    this.printers = [];
    this.lastError = null;
    this.loadedAt = null;
    if (!fs.existsSync(file) && exampleFile && fs.existsSync(exampleFile)) {
      fs.copyFileSync(exampleFile, file);
      log.info('Tao printers.json tu printers.example.json');
    }
    this.reload('khoi dong');
    // watchFile (polling) on dinh hon fs.watch tren Windows khi editor ghi de file.
    fs.watchFile(file, { interval: 1000 }, (cur, prev) => {
      if (cur.mtimeMs !== prev.mtimeMs && cur.mtimeMs !== this._ownMtime) this.reload('file thay doi');
    });
  }

  reload(reason) {
    try {
      const raw = fs.existsSync(this.file) ? JSON.parse(fs.readFileSync(this.file, 'utf8').replace(/^\uFEFF/, '')) : {};
      const printers = [];
      const seen = new Set();
      for (const item of raw.printers || []) {
        const { printer, errors } = validatePrinter(item);
        if (errors.length) throw new Error(`May in "${item.id}": ${errors.join('; ')}`);
        if (seen.has(printer.id)) throw new Error(`Trung id may in "${printer.id}"`);
        seen.add(printer.id);
        printers.push(printer);
      }
      const { settings, errors } = validateSettings(raw.settings || {});
      if (errors.length) throw new Error(`settings: ${errors.join('; ')}`);
      this.printers = printers;
      this.settings = settings;
      this.lastError = null;
      this.loadedAt = new Date().toISOString();
      log.info(`Nap cau hinh (${reason}): ${printers.length} may in, print_mode=${settings.print_mode}, whatsapp_mode=${settings.whatsapp_mode}, override="${settings.whatsapp_channel_override}"`);
      this.emit('change');
    } catch (err) {
      // Giu nguyen cau hinh cu neu file loi.
      this.lastError = err.message;
      log.error(`Khong nap duoc ${this.file}, giu cau hinh cu: ${err.message}`);
    }
  }

  _save() {
    const tmp = this.file + '.tmp';
    fs.writeFileSync(tmp, JSON.stringify({ settings: this.settings, printers: this.printers }, null, 2) + '\n', 'utf8');
    fs.renameSync(tmp, this.file);
    this._ownMtime = fs.statSync(this.file).mtimeMs;
    this.loadedAt = new Date().toISOString();
    this.emit('change');
  }

  getPrinter(id) { return this.printers.find((p) => p.id === id) || null; }

  upsertPrinter(input, { mustExist = false, mustBeNew = false } = {}) {
    const { printer, errors } = validatePrinter(input);
    if (errors.length) return { errors };
    const idx = this.printers.findIndex((p) => p.id === printer.id);
    if (mustExist && idx < 0) return { errors: ['khong tim thay may in'], notFound: true };
    if (mustBeNew && idx >= 0) return { errors: [`id "${printer.id}" da ton tai`] };
    if (idx >= 0) this.printers[idx] = printer; else this.printers.push(printer);
    this._save();
    log.info(`${idx >= 0 ? 'Cap nhat' : 'Them'} may in ${printer.id}`, printer);
    return { printer };
  }

  removePrinter(id) {
    const idx = this.printers.findIndex((p) => p.id === id);
    if (idx < 0) return false;
    this.printers.splice(idx, 1);
    this._save();
    log.info(`Xoa may in ${id}`);
    return true;
  }

  updateSettings(input) {
    const { settings, errors } = validateSettings(input, this.settings);
    if (errors.length) return { errors };
    this.settings = settings;
    this._save();
    log.info('Cap nhat settings', settings);
    return { settings };
  }

  // Thu tu uu tien: override tren UI > whatsapp_channel cua job > default cua may in.
  resolveChannel(job) {
    const printer = this.getPrinter(job.printer_id);
    if (this.settings.whatsapp_channel_override) return { channel: this.settings.whatsapp_channel_override, source: 'override' };
    if (job.whatsapp_channel) return { channel: String(job.whatsapp_channel), source: 'job' };
    if (printer?.default_whatsapp_channel) return { channel: printer.default_whatsapp_channel, source: 'printer_default' };
    return { channel: '', source: 'none' };
  }

  close() { fs.unwatchFile(this.file); }
}
