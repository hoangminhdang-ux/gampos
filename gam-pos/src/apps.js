// Đăng nhập app giao hàng của từng công ty (companies.apps): Grab Merchant, Shopee Partner. Chủ quán nhập ở Thiết lập › Công ty,
// mật khẩu lưu mã hoá bằng GAM_SECRET (seal trong mepos.js), Admin không bao giờ đọc lại được. Máy chủ dùng để tự đọc đơn (grab.js).
// Kết nối API chính thức (khi Grab / ShopeeFood cấp): Grab theo GrabFood Partner API — OAuth2 client_credentials (client_id, client_secret, scope food.partner_api,
// token ở https://api.grab.com/grabid/v1/oauth2/token), quán nhận diện bằng merchantID; Grab đẩy đơn về webhook của mình. Shopee: partner_id + partner_key, store_id từng quán,
// đẩy đơn về webhook. Tên ô theo tài liệu hai bên gửi sau, đây là bộ cơ bản.
import { seal } from './mepos.js';

export const APPS = ['grab', 'shopee'];
export const GRAB_AUTH = { sandbox: 'https://api.grab.com', live: 'https://api.grab.com' }, GRAB_API = { sandbox: 'https://partner-api.grab.com/grabfood-sandbox', live: 'https://partner-api.grab.com/grabfood' };
const API_KEYS = { grab: ['client_id', 'env'], shopee: ['partner_id'] }; // ô nhập thường; ô bí mật: grab.secret, shopee.key (mã hoá)
const hookKey = () => { const a = crypto.getRandomValues(new Uint8Array(18)); return [...a].map((x) => x.toString(36).padStart(2, '0')).join('').slice(0, 24); };
export function appsConf(c) {
  let x = {}; try { x = JSON.parse(c?.apps || '{}'); } catch {}
  return Object.fromEntries(APPS.map((a) => { const v = x[a] || {}, api = v.api || {}; return [a, { user: v.user || '', pass: v.pass || '', on: !!v.on, api: { ...Object.fromEntries(API_KEYS[a].map((k) => [k, api[k] || ''])), secret: api.secret || '', hook: api.hook || '', on: !!api.on } }]; }));
}
export const appsPublic = (c) => Object.fromEntries(Object.entries(appsConf(c)).map(([a, { pass, api: { secret, ...api }, ...v }]) => [a, { ...v, has_pass: !!pass, api: { ...api, has_secret: !!secret } }])); // cho Admin, không trả mật khẩu / khoá bí mật
export async function appsSave(env, c, d) {
  const old = appsConf(c), x = {}, s = (v, n) => String(v ?? '').trim().slice(0, n);
  for (const a of APPS) {
    const i = d[a] || {}, user = s(i.user ?? old[a].user, 120), ia = i.api || {};
    x[a] = { user, pass: user ? old[a].pass : '', on: !!i.on && !!user, api: { ...Object.fromEntries(API_KEYS[a].map((k) => [k, s(ia[k] ?? old[a].api[k], 120)])), secret: old[a].api.secret, hook: old[a].api.hook || hookKey(), on: !!ia.on } };
    if (typeof i.pass === 'string' && i.pass && user) x[a].pass = await seal(env, i.pass.slice(0, 200));
    if (typeof ia.secret === 'string' && ia.secret) x[a].api.secret = await seal(env, ia.secret.slice(0, 300));
    if (a === 'grab') x[a].api.env = x[a].api.env === 'live' ? 'live' : 'sandbox';
    if (x[a].on && !x[a].pass) throw new Error(`Nhập mật khẩu ${a === 'grab' ? 'Grab Merchant' : 'Shopee Partner'} trước khi bật tự đọc đơn`);
    if (x[a].api.on && !(x[a].api[API_KEYS[a][0]] && x[a].api.secret)) throw new Error(`Nhập ${a === 'grab' ? 'Client ID và Client Secret của Grab' : 'Partner ID và Partner Key của Shopee'} trước khi bật API`);
  }
  return JSON.stringify(x);
}
