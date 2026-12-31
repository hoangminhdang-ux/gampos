// Ve tem dan ly tu payload -> PNG (preview / WhatsApp) va bitmap 1-bit (in).
// Tem duoc ve bang font he thong nen giu duoc dau tieng Viet; may in chi nhan raster.
import fs from 'node:fs';
import { createCanvas, GlobalFonts } from '@napi-rs/canvas';

const FONT = 'Arial';
for (const f of ['arial.ttf', 'arialbd.ttf', 'ariali.ttf']) {
  const p = `C:\\Windows\\Fonts\\${f}`;
  if (fs.existsSync(p)) GlobalFonts.registerFromPath(p, FONT);
}

const PREVIEW_SCALE = 3;

// Kich thuoc tem theo dot cua may in. Chieu rong lam tron ve boi cua 8 (1 byte = 8 dot).
export function labelDots(printer) {
  const dpi = printer.dpi || 203;
  const { width, height } = printer.label_size_mm;
  return {
    width: Math.max(8, Math.round((width / 25.4) * dpi / 8) * 8),
    height: Math.max(8, Math.round((height / 25.4) * dpi)),
  };
}

function formatTime(iso) {
  const d = iso ? new Date(iso) : new Date();
  if (Number.isNaN(d.getTime())) return String(iso ?? '');
  const parts = Object.fromEntries(new Intl.DateTimeFormat('en-GB', {
    timeZone: 'Asia/Ho_Chi_Minh', hour: '2-digit', minute: '2-digit', day: '2-digit', month: '2-digit', hour12: false,
  }).formatToParts(d).map((p) => [p.type, p.value]));
  return `${parts.hour}:${parts.minute} ${parts.day}/${parts.month}`;
}

function wrap(ctx, text, maxWidth, maxLines) {
  const words = String(text).split(/\s+/).filter(Boolean);
  const lines = [];
  let line = '';
  for (const w of words) {
    const next = line ? `${line} ${w}` : w;
    if (ctx.measureText(next).width <= maxWidth || !line) line = next;
    else { lines.push(line); line = w; }
  }
  if (line) lines.push(line);
  if (lines.length > maxLines) {
    lines.length = maxLines;
    lines[maxLines - 1] = ellipsize(ctx, lines[maxLines - 1] + '…', maxWidth, true);
  }
  return lines.map((l) => ellipsize(ctx, l, maxWidth));
}

function ellipsize(ctx, text, maxWidth, force = false) {
  if (ctx.measureText(text).width <= maxWidth) return text;
  let t = force ? text.replace(/…$/, '') : text;
  while (t.length > 1 && ctx.measureText(t + '…').width > maxWidth) t = t.slice(0, -1);
  return t.trimEnd() + '…';
}

export function optionsLine(p) {
  return [p.size ? `Size ${p.size}` : '', p.service, p.sugar, p.ice].filter(Boolean).join(' · ');
}

// Bo cuc thiet ke tren luoi cao 240 don vi (tem 50x30mm @203dpi = 400x240 dot), co gian theo chieu cao.
function draw(ctx, W, H, p) {
  const u = H / 240;
  const pad = 10 * u;
  const font = (size, style = '') => { ctx.font = `${style} ${Math.round(size * u)}px ${FONT}`.trim(); };
  ctx.fillStyle = '#fff';
  ctx.fillRect(0, 0, W, H);
  ctx.fillStyle = '#000';
  ctx.textBaseline = 'top';

  // Hang 1: ten quan/chi nhanh + o so thu tu tem (nen den chu trang).
  const idx = `${p.label_index ?? 1}/${p.label_total ?? 1}`;
  font(20, 'bold');
  const boxW = ctx.measureText(idx).width + 14 * u;
  const boxH = 26 * u;
  ctx.fillRect(W - pad - boxW, pad - 2 * u, boxW, boxH);
  ctx.fillStyle = '#fff';
  ctx.textAlign = 'center';
  ctx.fillText(idx, W - pad - boxW / 2, pad + 1 * u);
  ctx.fillStyle = '#000';
  ctx.textAlign = 'left';
  font(15, 'bold');
  ctx.fillText(ellipsize(ctx, p.store_name || '', W - 2 * pad - boxW - 6 * u), pad, pad + 3 * u);

  // Hang 2: ma don + gio tao.
  let y = pad + 28 * u;
  font(15);
  const time = formatTime(p.created_at);
  const timeW = ctx.measureText(time).width;
  ctx.fillText(time, W - pad - timeW, y + 2 * u);
  font(18, 'bold');
  ctx.fillText(ellipsize(ctx, p.order_code || '', W - 2 * pad - timeW - 8 * u), pad, y);
  y += 24 * u;
  ctx.fillRect(pad, y, W - 2 * pad, Math.max(1, Math.round(2 * u)));
  y += 6 * u;

  // Ten mon (to nhat, toi da 2 dong).
  font(28, 'bold');
  for (const line of wrap(ctx, p.item_name || '', W - 2 * pad, 2)) { ctx.fillText(line, pad, y); y += 31 * u; }
  y += 2 * u;

  // Size / duong / da.
  const opts = optionsLine(p);
  if (opts) {
    font(18);
    for (const line of wrap(ctx, opts, W - 2 * pad, 2)) { ctx.fillText(line, pad, y); y += 22 * u; }
  }
  // Topping.
  if (p.toppings?.length) {
    font(17);
    for (const line of wrap(ctx, '+ ' + p.toppings.join(', '), W - 2 * pad, 2)) { ctx.fillText(line, pad, y); y += 21 * u; }
  }
  // Ghi chu.
  if (p.note) {
    font(17, 'italic bold');
    for (const line of wrap(ctx, `Ghi chú: ${p.note}`, W - 2 * pad, 2)) {
      if (y + 19 * u > H - 2 * u) break;
      ctx.fillText(line, pad, y); y += 21 * u;
    }
  }
}

function renderCanvas(payload, dots, scale) {
  const canvas = createCanvas(dots.width * scale, dots.height * scale);
  draw(canvas.getContext('2d'), canvas.width, canvas.height, payload);
  return canvas;
}

// PNG sac net (x3 dot may in) dung ty le tem.
export function renderPng(payload, printer) {
  return renderCanvas(payload, labelDots(printer), PREVIEW_SCALE).toBuffer('image/png');
}

// Bitmap 1-bit dung so dot may in. bits: 1 = diem den, MSB truoc, moi dong don theo byte.
export function renderMono(payload, printer) {
  const dots = labelDots(printer);
  const canvas = renderCanvas(payload, dots, 1);
  const { data } = canvas.getContext('2d').getImageData(0, 0, dots.width, dots.height);
  const bytesPerRow = dots.width / 8;
  const bits = Buffer.alloc(bytesPerRow * dots.height);
  for (let y = 0; y < dots.height; y++) {
    for (let x = 0; x < dots.width; x++) {
      const i = (y * dots.width + x) * 4;
      const lum = 0.299 * data[i] + 0.587 * data[i + 1] + 0.114 * data[i + 2];
      if (lum < 140) bits[y * bytesPerRow + (x >> 3)] |= 0x80 >> (x & 7);
    }
  }
  return { width: dots.width, height: dots.height, bytesPerRow, bits };
}
