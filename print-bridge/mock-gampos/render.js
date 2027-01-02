// Ve bill, phieu bep va tem dan ly thanh bitmap 1-bit theo dung dinh dang GAMPOS:
//   page = [widthPx, [[heightPx, base64], ...]]   1 bit/diem, 1 = den, MSB truoc, khong padding.
// Bo cuc chi la gia lap de test bridge; bitmap that do app Cashier cua GAMPOS ve.
import fs from 'node:fs';
import { createCanvas, GlobalFonts } from '@napi-rs/canvas';

const FONT = 'Arial';
for (const f of ['arial.ttf', 'arialbd.ttf']) {
  const p = `C:\\Windows\\Fonts\\${f}`;
  if (fs.existsSync(p)) GlobalFonts.registerFromPath(p, FONT);
}

export const WIDTHS = [280, 384, 576];
export const BAND = 800;
const MAX_H = 6000;

const money = (n) => `${Math.round(n).toLocaleString('vi-VN')}đ`;

function wrap(ctx, text, maxWidth) {
  const out = [];
  let line = '';
  for (const w of String(text).split(/\s+/).filter(Boolean)) {
    const next = line ? `${line} ${w}` : w;
    if (!line || ctx.measureText(next).width <= maxWidth) line = next;
    else { out.push(line); line = w; }
  }
  if (line) out.push(line);
  return out;
}

// Ve mot trang bang danh sach lenh; chieu cao theo noi dung.
function page(width, build, scale) {
  const canvas = createCanvas(width, MAX_H);
  const ctx = canvas.getContext('2d');
  ctx.fillStyle = '#fff';
  ctx.fillRect(0, 0, width, MAX_H);
  ctx.fillStyle = '#000';
  ctx.textBaseline = 'top';
  const k = scale ?? width / 384; // co chu theo kho giay
  const pad = Math.round(6 * k);
  let y = pad;
  const api = {
    width, pad,
    font(size, bold = false) { ctx.font = `${bold ? 'bold ' : ''}${Math.round(size * k)}px ${FONT}`; return Math.round(size * k); },
    text(str, size, { bold = false, align = 'left', gap = 4 } = {}) {
      const px = api.font(size, bold);
      for (const line of wrap(ctx, str, width - 2 * pad)) {
        ctx.textAlign = align;
        ctx.fillText(line, align === 'center' ? width / 2 : align === 'right' ? width - pad : pad, y);
        y += px + Math.round(gap * k);
      }
    },
    pair(left, right, size, bold = false) {
      const px = api.font(size, bold);
      const rw = ctx.measureText(right).width;
      const lines = wrap(ctx, left, width - 2 * pad - rw - 8);
      ctx.textAlign = 'right';
      ctx.fillText(right, width - pad, y);
      ctx.textAlign = 'left';
      for (const line of lines) { ctx.fillText(line, pad, y); y += px + Math.round(4 * k); }
    },
    rule() { y += 2; ctx.fillRect(pad, y, width - 2 * pad, 2); y += 6; },
    space(n) { y += Math.round(n * k); },
    // O vuong gia lap ma QR (khong phai QR that).
    qr(seed) {
      const cells = 21, size = Math.round(6 * k), x0 = Math.round((width - cells * size) / 2);
      let s = [...String(seed)].reduce((a, c) => (a * 31 + c.charCodeAt(0)) >>> 0, 7);
      for (let r = 0; r < cells; r++) for (let c = 0; c < cells; c++) {
        s = (s * 1103515245 + 12345) >>> 0;
        const finder = (r < 7 && c < 7) || (r < 7 && c >= cells - 7) || (r >= cells - 7 && c < 7);
        const on = finder ? (r % 6 === 0 || c % 6 === 0 || (cells - 1 - c) % 6 === 0 || (cells - 1 - r) % 6 === 0 || (r > 1 && r < 5) || (r > cells - 6 && r < cells - 2)) : (s >>> 16) & 1;
        if (on) ctx.fillRect(x0 + c * size, y, size, size);
      }
      y += cells * size + Math.round(6 * k);
    },
  };
  build(api);
  const height = Math.min(MAX_H, y + pad);
  return toPage(ctx.getImageData(0, 0, width, height).data, width, height);
}

function toPage(rgba, width, height) {
  const bpr = width / 8;
  const bits = Buffer.alloc(bpr * height);
  for (let y = 0; y < height; y++) for (let x = 0; x < width; x++) {
    const i = (y * width + x) * 4;
    if (0.299 * rgba[i] + 0.587 * rgba[i + 1] + 0.114 * rgba[i + 2] < 140) bits[y * bpr + (x >> 3)] |= 0x80 >> (x & 7);
  }
  const bands = [];
  for (let y = 0; y < height; y += BAND) {
    const h = Math.min(BAND, height - y);
    bands.push([h, bits.subarray(y * bpr, (y + h) * bpr).toString('base64')]);
  }
  return [width, bands];
}

const hhmm = (iso) => new Intl.DateTimeFormat('en-GB', { timeZone: 'Asia/Ho_Chi_Minh', hour: '2-digit', minute: '2-digit', hour12: false }).format(new Date(iso));
const options = (cup) => [cup.ice, cup.sugar, ...(cup.toppings || [])].filter(Boolean).join(', ');
const itemName = (cup) => (cup.size ? `${cup.item_name} (${cup.size})` : cup.item_name);

const ddmm = (iso) => new Intl.DateTimeFormat('en-GB', { timeZone: 'Asia/Ho_Chi_Minh', day: '2-digit', month: '2-digit' }).format(new Date(iso)).replace('/', '-');

// Tem dan ly: moi ly mot trang. Chu nho nhat 22px (~2,7mm o 203dpi): da in thu tren APOS 420B,
// chu duoi ~16px bi mat net. Tem 280px cao khoang 200px, vua tem 40x30mm (320x240 dot).
export function labelPages(order, width) {
  return order.cups.map((cup, i) => page(width, (p) => {
    p.pair(cup.service || order.channel, `${i + 1}/${order.cups.length}`, 22);
    p.pair([`#${order.number}`, order.tag].filter(Boolean).join(' '), `${ddmm(order.created_at)} ${hhmm(order.created_at)}`, 22);
    p.rule();
    p.text(itemName(cup), 26, { bold: true });
    if (options(cup)) p.text(options(cup), 22);
    if (cup.note) p.text(cup.note, 22, { bold: true });
  }, width <= 280 ? 1 : 1.2));
}

// Bill khach + (tuy chon) phieu bep.
export function receiptPages(order, width, { ticket = true } = {}) {
  const total = order.cups.reduce((s, c) => s + c.price, 0);
  const bill = page(width, (p) => {
    p.text(order.brand, 30, { bold: true, align: 'center' });
    p.text(order.address, 17, { align: 'center' });
    p.rule();
    p.pair(`Đơn #${order.number}`, hhmm(order.created_at), 22, true);
    p.text(`Thu ngân: ${order.cashier}`, 18);
    p.rule();
    for (const cup of order.cups) {
      p.pair(`1 x ${itemName(cup)}`, money(cup.price), 20, true);
      if (options(cup)) p.text(`  ${options(cup)}`, 17);
    }
    p.rule();
    p.pair('Tổng cộng', money(total), 26, true);
    p.pair('Thanh toán', order.cash ? 'Tiền mặt' : 'Chuyển khoản', 19);
    p.pair('Trong đó VAT 8%', money(total * 8 / 108), 17);
    p.space(8);
    p.qr(order.id);
    p.text('Quét mã để xem hóa đơn', 16, { align: 'center' });
    p.space(16);
  });
  if (!ticket) return [bill];
  const kitchen = page(width, (p) => {
    p.text(`#${order.number}`, 54, { bold: true, align: 'center' });
    p.text([order.channel, order.tag].filter(Boolean).join(' · '), 22, { align: 'center' });
    p.rule();
    for (const cup of order.cups) {
      p.text(`1 x ${itemName(cup)}`, 26, { bold: true });
      if (options(cup)) p.text(options(cup), 20);
      if (cup.note) p.text(`"${cup.note}"`, 20, { bold: true });
      p.space(4);
    }
    p.space(16);
  });
  return [bill, kitchen];
}

// Giai ma mot trang ve {width, height, bits} de test.
export function decodePage([width, bands]) {
  const bits = Buffer.concat(bands.map(([, b64]) => Buffer.from(b64, 'base64')));
  return { width, height: bands.reduce((s, [h]) => s + h, 0), bits };
}
