// Máy in bill nối qua Internet (không cần máy tính): router ở quán mở một cổng tới máy in (cổng 9100),
// cloud mở kết nối TCP tới địa chỉ:cổng đó và gửi lệnh ESC/POS. Bill lỗi vẫn nằm trong hàng chờ, lần in sau gửi lại.
import { connect } from 'cloudflare:sockets';

// Địa chỉ hợp lệ: tên miền (vd. DDNS) hoặc IPv4 công khai, kèm cổng. Không nhận địa chỉ trong mạng nội bộ
export function netTarget(v) {
  const m = /^([a-z0-9.-]{3,100}):(\d{1,5})$/i.exec(String(v || '').trim());
  if (!m || +m[2] < 1 || +m[2] > 65535) return null;
  const h = m[1].toLowerCase(), ip = /^(\d+)\.(\d+)\.(\d+)\.(\d+)$/.exec(h);
  if (ip) { const [a, b] = [+ip[1], +ip[2]]; if (ip.slice(1).some((x) => +x > 255) || a === 10 || a === 127 || a === 0 || (a === 172 && b >= 16 && b < 32) || (a === 192 && b === 168) || (a === 169 && b === 254) || (a === 100 && b >= 64 && b < 128)) return null; }
  else if (!/^[a-z0-9-]+(\.[a-z0-9-]+)+$/.test(h) || h.endsWith('.local')) return null;
  return { hostname: h, port: +m[2] };
}

// Một lệnh in trong hàng chờ (dạng ảnh 1-bit, giống máy Epson) đổi sang byte ESC/POS: ảnh raster GS v 0, cắt giấy GS V 66, mở két ESC p
export function escpos(body) {
  const out = [Uint8Array.of(0x1b, 0x40)];
  if (body.startsWith('<pulse')) out.push(Uint8Array.of(0x1b, 0x70, 0, 25, 250));
  for (const page of body.split('<cut type="feed"/>')) {
    const imgs = [...page.matchAll(/<image width="(\d+)" height="(\d+)"[^>]*>([^<]*)</g)];
    if (!imgs.length) continue;
    for (const [, w, h, b64] of imgs) {
      const bpr = +w / 8, raw = atob(b64), data = new Uint8Array(raw.length);
      for (let i = 0; i < raw.length; i++) data[i] = raw.charCodeAt(i);
      out.push(Uint8Array.of(0x1d, 0x76, 0x30, 0, bpr & 255, bpr >> 8, +h & 255, +h >> 8), data);
    }
    out.push(Uint8Array.of(0x1d, 0x56, 66, 0));
  }
  const n = out.reduce((s, x) => s + x.length, 0), all = new Uint8Array(n);
  let o = 0; for (const x of out) { all.set(x, o); o += x.length; }
  return all;
}

// Gửi byte tới máy in, quá 8 giây thì báo lỗi
export async function sendNet(target, bytes) {
  const s = connect(target), w = s.writable.getWriter();
  const t = new Promise((_, no) => setTimeout(() => no(new Error('Không kết nối được tới máy in (quá 8 giây)')), 8000));
  try { await Promise.race([s.opened, t]); await Promise.race([w.write(bytes), t]); await Promise.race([w.close(), t]); }
  catch (e) { throw new Error(/quá 8 giây/.test(e.message) ? e.message : 'Không kết nối được tới máy in: ' + (e.message || 'lỗi mạng')); }
  finally { try { s.close(); } catch {} }
}

// Gửi các bill đang chờ của quán (cũ trước), tối đa 10 bill mỗi lần. Trả về lỗi ('' là in được hết)
export async function flushNet(DB, s, expire, lease) {
  const target = netTarget(s.net); if (!target) return 'Địa chỉ máy in Wi‑Fi không hợp lệ';
  const now = Date.now(), { results } = await DB.prepare("SELECT id, body FROM jobs WHERE store = ? AND kind = '' AND created > ? AND sent < ? ORDER BY created LIMIT 10").bind(s.id, now - expire, now - lease).all();
  if (!results.length) return '';
  await DB.batch(results.map((j) => DB.prepare('UPDATE jobs SET sent = ? WHERE id = ?').bind(now, j.id)));
  for (const j of results) {
    try { await sendNet(target, escpos(j.body)); await DB.batch([DB.prepare('DELETE FROM jobs WHERE id = ?').bind(j.id), DB.prepare("UPDATE prints SET st = 'ok', at = ?2, err = '' WHERE job = ?1").bind(j.id, Date.now())]); }
    catch (e) { await DB.batch([DB.prepare('UPDATE jobs SET sent = 0 WHERE store = ? AND sent = ?').bind(s.id, now), DB.prepare("UPDATE prints SET st = 'fail', at = ?2, err = ?3 WHERE job = ?1").bind(j.id, Date.now(), String(e.message || 'ERROR').slice(0, 80)), DB.prepare('UPDATE stores SET perr = ? WHERE id = ?').bind(e.message, s.id)]); return e.message; }
  }
  await DB.prepare("UPDATE stores SET seen = ?, perr = '' WHERE id = ?").bind(Date.now(), s.id).run();
  return '';
}
