// Đọc đơn GrabFood từ trang Grab Merchant (merchant.grab.com) — Grab không có API công khai cho quán nhỏ.
// Máy chủ mở trình duyệt ẩn của Cloudflare (Browser Rendering, binding BROWSER), đăng nhập bằng tài khoản Grab của công ty
// (companies.apps.grab, mật khẩu mã hoá), rồi ghi lại những địa chỉ mà trang web Grab tự gọi để lần sau gọi thẳng bằng fetch (rẻ hơn mở trình duyệt).
// Bước 1 (probe): đăng nhập thử, mở trang lịch sử đơn của một quán, lưu nhật ký mạng (đã che token) vào settings grab_probe:<công ty>
// và phiên đăng nhập (cookie, localStorage, mã hoá) vào settings grab_sess:<công ty>. Bước 2 (pull) viết sau khi biết địa chỉ API.
import puppeteer from '@cloudflare/puppeteer';
import { seal, open } from './mepos.js';
import { appsConf, GRAB_AUTH } from './apps.js';

const PORTAL = 'https://merchant.grab.com/portal';
const put = (DB, k, v) => DB.prepare('INSERT INTO settings (k, v) VALUES (?, ?) ON CONFLICT(k) DO UPDATE SET v = excluded.v').bind(k, String(v)).run();
const mask = (s) => String(s || '').replace(/([A-Za-z0-9_\-]{12})[A-Za-z0-9_\-\.=]{8,}/g, '$1…'); // giữ đầu, che phần còn lại của token / cookie
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
const text = async (page) => { try { return (await page.evaluate(() => document.body.innerText)).replace(/\s+/g, ' ').slice(0, 600); } catch { return ''; } };
const fields = async (page) => { try { return await page.evaluate(() => [...document.querySelectorAll('input, button')].filter((e) => e.offsetParent).map((e) => `${e.tagName.toLowerCase()}${e.type ? ':' + e.type : ''}#${e.id || ''}[${e.name || ''}]${e.placeholder ? '{' + e.placeholder + '}' : ''}${e.tagName === 'BUTTON' ? '"' + e.innerText.trim().slice(0, 30) + '"' : ''}${e.disabled ? '(off)' : ''}`)); } catch { return []; } };
async function visible(page, sel) { for (const h of await page.$$(sel)) if (await h.boundingBox()) return h; return null; }
async function clickText(page, re) { // bấm nút có chữ khớp
  const hs = await page.$$('button, a, [role=button]');
  for (const h of hs) { const t = await h.evaluate((e) => e.innerText || e.textContent || ''); if (re.test(t.trim()) && (await h.boundingBox())) { await h.click(); return t.trim(); } }
  return '';
}

export async function probe(env, co, grabId) {
  const g = appsConf(co).grab, pass = await open(env, g.pass);
  if (!g.user || !pass) throw new Error('Chưa nhập tài khoản Grab Merchant của công ty');
  if (!env.BROWSER) throw new Error('Máy chủ chưa gắn trình duyệt (BROWSER)');
  const log = { at: Date.now(), company: co.id, store: grabId, steps: [], net: [] };
  const step = (s, x = {}) => { log.steps.push({ t: Date.now() - log.at, s, ...x }); };
  const browser = await puppeteer.launch(env.BROWSER);
  try {
    const page = await browser.newPage();
    await page.setViewport({ width: 1280, height: 900 });
    await page.setUserAgent('Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36');
    page.on('request', (r) => { const u = r.url(); if (/\.(js|css|png|jpg|svg|woff2?|ico|json)(\?|$)/.test(u) && !/api/.test(u)) return; if (/sentry|onetrust|scribe|track|analytics|guardian|hydra/.test(u)) return; const h = r.headers(); log.net.push({ t: Date.now() - log.at, m: r.method(), u: u.slice(0, 300), h: Object.fromEntries(Object.entries(h).filter(([k]) => /auth|token|cookie|x-|content-type/i.test(k)).map(([k, v]) => [k, mask(v).slice(0, 120)])), b: r.postData() ? mask(r.postData()).slice(0, 600) : undefined }); });
    page.on('response', async (r) => { const u = r.url(); const e = log.net.find((x) => x.u === u.slice(0, 300) && x.st == null); if (!e) return; e.st = r.status(); if (/grabid|login|oauth|token/.test(u)) return; try { const ct = r.headers()['content-type'] || ''; if (/json/.test(ct)) e.r = mask(await r.text()).slice(0, 4000); } catch {} });
    await page.goto(PORTAL, { waitUntil: 'networkidle2', timeout: 45000 });
    step('open', { url: page.url(), text: await text(page), fields: await fields(page) });
    const user = await visible(page, '#Username, input[name=username], input[type=text]'); if (!user) throw new Error('Không thấy ô tài khoản ở trang đăng nhập Grab');
    await user.click({ clickCount: 3 }); await user.type(g.user, { delay: 30 });
    let pw = await visible(page, 'input[type=password]');
    if (!pw) { step('continue', { clicked: await clickText(page, /continue|tiếp tục|next/i) }); for (let i = 0; i < 20 && !pw; i++) { await wait(500); pw = await visible(page, 'input[type=password]'); } }
    step('user', { url: page.url(), text: await text(page), fields: await fields(page), pw: !!pw });
    if (!pw) throw new Error('Grab không hiện ô mật khẩu sau khi nhập tài khoản');
    await pw.click(); await pw.type(pass, { delay: 30 });
    const clicked = await clickText(page, /continue|sign in|log in|đăng nhập|tiếp tục/i); if (!clicked) await page.keyboard.press('Enter');
    step('pass', { clicked });
    for (let i = 0; i < 60 && !/merchant\.grab\.com/.test(page.url()); i++) await wait(1000);
    await wait(3000);
    step('after', { url: page.url(), text: await text(page), fields: await fields(page) });
    if (!/merchant\.grab\.com/.test(page.url())) throw new Error('Grab chưa cho vào sau khi gửi mật khẩu (có thể cần mã xác nhận): ' + (await text(page)).slice(0, 200));
    if (grabId) {
      await page.goto(`https://merchant.grab.com/order/${grabId}/history`, { waitUntil: 'networkidle2', timeout: 45000 }); await wait(6000);
      step('history', { url: page.url(), text: (await page.evaluate(() => document.body.innerText)).replace(/\s+/g, ' ').slice(0, 2500) });
    }
    const cookies = await page.cookies(), ls = await page.evaluate(() => Object.fromEntries(Object.entries(localStorage)));
    await put(env.DB, 'grab_sess:' + co.id, await seal(env, JSON.stringify({ at: Date.now(), cookies, ls })));
    step('saved', { cookies: cookies.map((c) => c.domain + ' ' + c.name), ls: Object.keys(ls) });
    log.ok = true;
  } catch (e) { log.error = e.message; } finally { try { await browser.close(); } catch {} }
  log.net = log.net.slice(0, 400);
  await put(env.DB, 'grab_probe:' + co.id, JSON.stringify(log).slice(0, 400000));
  return { ok: !!log.ok, error: log.error, steps: log.steps.map((s) => s.s + (s.url ? ' ' + s.url : '')), calls: log.net.length };
}

// Kết nối API chính thức: xin token OAuth2 client_credentials của GrabFood Partner API để kiểm tra Client ID / Secret
export async function apiTest(env, co) {
  const a = appsConf(co).grab.api, secret = await open(env, a.secret);
  if (!a.client_id || !secret) throw new Error('Chưa nhập Client ID và Client Secret của Grab');
  const r = await fetch(GRAB_AUTH[a.env] + '/grabid/v1/oauth2/token', { method: 'POST', headers: { 'Content-Type': 'application/json' }, signal: AbortSignal.timeout(20000), body: JSON.stringify({ client_id: a.client_id, client_secret: secret, grant_type: 'client_credentials', scope: 'food.partner_api' }) });
  const t = await r.text(); let d = {}; try { d = JSON.parse(t); } catch {}
  if (!r.ok || !d.access_token) throw new Error(`Grab từ chối (${r.status}): ${(d.error_description || d.message || t).slice(0, 160)}`);
  return { ok: true, expires_in: d.expires_in, token_type: d.token_type };
}

// Webhook: Grab / Shopee đẩy đơn về POST /api/hooks/<app>/<công ty>?k=<khoá>. Không cần đăng nhập; khoá nằm ở query k hoặc Authorization. Gói tin cất vào app_events, xử lý sau khi có tài liệu API.
const J = (d, status = 200) => new Response(JSON.stringify(d), { status, headers: { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' } });
export async function appHook(env, req, app, coId, url) {
  if (!['grab', 'shopee'].includes(app)) return J({ error: 'Không có app này' }, 404);
  const co = await env.DB.prepare('SELECT id, apps FROM companies WHERE id = ?').bind(String(coId || '')).first(); if (!co) return J({ error: 'Không có công ty này' }, 404);
  const hook = appsConf(co)[app].api.hook, got = url.searchParams.get('k') || (req.headers.get('Authorization') || '').replace(/^Bearer\s+/i, '').trim();
  if (!hook || got !== hook) return J({ error: 'Sai khoá webhook' }, 401);
  const body = (await req.text()).slice(0, 200000);
  await env.DB.prepare('INSERT INTO app_events (app, company, at, path, body) VALUES (?1, ?2, ?3, ?4, ?5)').bind(app, co.id, Date.now(), url.pathname.slice(0, 200), body).run();
  await env.DB.prepare('DELETE FROM app_events WHERE st <> ?1 AND at < ?2').bind('new', Date.now() - 30 * 864e5).run();
  return J({ ok: true });
}

// Admin › Thiết lập › Công ty › Grab: POST /grab/probe {company, store}; POST /grab/api {company}: thử xin token. Chỉ chủ quán.
export async function grabRoute(key, b, u, h) {
  const { env, body, bad, Stop, boss, json } = h;
  if (key !== 'POST /grab') return null;
  if (!boss(u)) throw new Stop(403, 'Chỉ chủ quán cấu hình được Grab');
  if (b === 'probe') {
    const d = await body(), co = await env.DB.prepare('SELECT * FROM companies WHERE id = ?').bind(String(d.company || '')).first(); if (!co) throw bad('Chọn công ty');
    const st = d.store ? await env.DB.prepare('SELECT grab_id FROM stores WHERE id = ? AND company = ?').bind(String(d.store), co.id).first() : await env.DB.prepare("SELECT grab_id FROM stores WHERE company = ? AND grab_id <> '' ORDER BY pos LIMIT 1").bind(co.id).first();
    try { return json(await probe(env, co, st?.grab_id || '')); } catch (e) { throw new Stop(502, e.message); }
  }
  if (b === 'api') {
    const d = await body(), co = await env.DB.prepare('SELECT * FROM companies WHERE id = ?').bind(String(d.company || '')).first(); if (!co) throw bad('Chọn công ty');
    try { return json(await apiTest(env, co)); } catch (e) { throw new Stop(502, e.message); }
  }
  throw bad('Không có lệnh này');
}
