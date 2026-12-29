// Thông báo tới điện thoại khách (Web Push), dùng chuẩn VAPID và không cần dịch vụ ngoài. Gửi tin rỗng, điện thoại nhận được thì tự hỏi lại trạng thái đơn rồi hiện chữ,
// nên không có nội dung đơn nào đi qua máy chủ của Google hay Apple. Khoá tự tạo một lần, cất trong bảng settings.
const enc = new TextEncoder(), b64 = (b) => btoa(String.fromCharCode(...new Uint8Array(b))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
const EC = { name: 'ECDSA', namedCurve: 'P-256' };
// Chỉ gửi tới máy chủ thông báo của trình duyệt, không gửi tới địa chỉ lạ
export const okPush = (u) => { try { const x = new URL(u); return x.protocol === 'https:' && !x.port && u.length < 1000 && /(^|\.)(fcm\.googleapis\.com|push\.apple\.com|push\.services\.mozilla\.com|notify\.windows\.com)$/.test(x.hostname); } catch { return false; } };
async function keys(env) {
  const read = async () => JSON.parse((await env.DB.prepare("SELECT v FROM settings WHERE k = 'vapid'").first())?.v || 'null');
  const had = await read(); if (had) return had;
  const p = await crypto.subtle.generateKey(EC, true, ['sign', 'verify']);
  await env.DB.prepare("INSERT INTO settings (k, v) VALUES ('vapid', ?) ON CONFLICT(k) DO NOTHING").bind(JSON.stringify({ pub: b64(await crypto.subtle.exportKey('raw', p.publicKey)), jwk: await crypto.subtle.exportKey('jwk', p.privateKey) })).run();
  return read();
}
export const pushKey = async (env) => (await keys(env)).pub;
export async function signPush(env, endpoint) {
  const k = await keys(env), key = await crypto.subtle.importKey('jwk', k.jwk, EC, false, ['sign']);
  const body = b64(enc.encode('{"typ":"JWT","alg":"ES256"}')) + '.' + b64(enc.encode(JSON.stringify({ aud: new URL(endpoint).origin, exp: Math.floor(Date.now() / 1000) + 12 * 3600, sub: 'https://gamcoffee.com' })));
  return `vapid t=${body}.${b64(await crypto.subtle.sign({ name: 'ECDSA', hash: 'SHA-256' }, key, enc.encode(body)))}, k=${k.pub}`;
}
// Báo cho khách của một đơn web. Không gửi được thì thôi, không làm hỏng việc của bếp
export async function tellGuest(env, id) {
  try {
    const w = await env.DB.prepare('SELECT push FROM web_orders WHERE id = ?1 AND push IS NOT NULL UNION ALL SELECT push FROM track_push WHERE id = ?1').bind(id).first(); if (!w?.push || !okPush(w.push)) return 'none';
    const r = await fetch(w.push, { method: 'POST', headers: { Authorization: await signPush(env, w.push), TTL: '3600', Urgency: 'high' }, signal: AbortSignal.timeout(4000) });
    if (r.status === 404 || r.status === 410) await env.DB.batch([env.DB.prepare('UPDATE web_orders SET push = NULL WHERE id = ?').bind(id), env.DB.prepare('DELETE FROM track_push WHERE id = ?').bind(id)]);
    else if (!r.ok) console.error('push', r.status, (await r.text()).slice(0, 200));
    return r.ok ? 'sent' : 'fail';
  } catch (e) { console.error('push', e); return 'fail'; }
}
// Báo cho nhân viên có thông báo mới. Tin rỗng, máy nhân viên tự hỏi lại tiêu đề. store: chỉ nhân viên của quán đó, trống là tất cả
export async function tellStaff(env, store) {
  try {
    const { results } = await env.DB.prepare("SELECT p.endpoint FROM staff_push p JOIN users u ON u.id = p.uid WHERE u.active = 1 AND (?1 = '' OR u.store = ?1 OR u.store IS NULL OR u.store = '') LIMIT 500").bind(store || '').all();
    const gone = [];
    await Promise.allSettled(results.filter((r) => okPush(r.endpoint)).map(async (r) => {
      const x = await fetch(r.endpoint, { method: 'POST', headers: { Authorization: await signPush(env, r.endpoint), TTL: '86400', Urgency: 'normal' }, signal: AbortSignal.timeout(4000) });
      if (x.status === 404 || x.status === 410) gone.push(r.endpoint);
    }));
    if (gone.length) await env.DB.batch(gone.map((e) => env.DB.prepare('DELETE FROM staff_push WHERE endpoint = ?').bind(e)));
  } catch (e) { console.error('push', e); }
}

// Báo cho một người có tin nhắn mới (tin rỗng, máy tự hỏi lại /chat). Dùng cho tin nhắn nội bộ
export async function tellUser(env, uid) {
  try {
    const { results } = await env.DB.prepare('SELECT endpoint FROM staff_push WHERE uid = ?1 LIMIT 20').bind(uid).all(), gone = [];
    await Promise.allSettled(results.filter((r) => okPush(r.endpoint)).map(async (r) => { const x = await fetch(r.endpoint, { method: 'POST', headers: { Authorization: await signPush(env, r.endpoint), TTL: '86400', Urgency: 'normal' }, signal: AbortSignal.timeout(4000) }); if (x.status === 404 || x.status === 410) gone.push(r.endpoint); }));
    if (gone.length) await env.DB.batch(gone.map((e) => env.DB.prepare('DELETE FROM staff_push WHERE endpoint = ?').bind(e)));
  } catch (e) { console.error('push', e); }
}
