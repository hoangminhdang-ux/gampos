// node preview/build.mjs [thư mục ra]: giao diện thật trong public/ + máy chủ thật trong src/, chạy trong trình duyệt
import fs from 'node:fs'; import { createRequire } from 'node:module';
const dir = new URL('.', import.meta.url).pathname, pub = dir + '../public/', out = (process.argv[2] || dir + 'dist').replace(/\/$/, '') + '/', es = createRequire(dir + '../')('esbuild');
fs.rmSync(out, { recursive: true, force: true }); fs.mkdirSync(out, { recursive: true });
for (const f of ['gam.css', 'lang.js', 'promo.js', 'terms.js', 'help.js', 'gam.js', 'orders.js', 'staff.js', 'report.js', 'biz.js', 'kho.js', 'order.js', 'admin.js', 'order.css', 'admin.css', 'qrcode.js', 'me.js', 'me.css', 'screen.js', 'kitchen.js', 'kitchen.css', 'screen.css', 'icon.png']) fs.copyFileSync(pub + f, out + f);
for (const f of ['sql-asm.js', 'mock.js', 'kho-data.js', 'index.html']) fs.copyFileSync(dir + f, out + f);
// index.html là khung xem thử, trang thật nằm ở app.html
fs.writeFileSync(out + 'app.html', fs.readFileSync(pub + 'index.html', 'utf8').replace(/<link rel="manifest"[^>]*>/, '').replace(', viewport-fit=cover', '').replaceAll("'promo.js', ", '').replace('<body>', '<body><script src="promo.js"></script><script src="sql-asm.js"></script><script src="server.js"></script><script src="kho-data.js"></script><script src="mock.js"></script>'));
for (const f of fs.readdirSync(pub)) if (f.endsWith('.mp3') || /^say-pack\d\.json$/.test(f)) fs.copyFileSync(pub + f, out + f);
// Trang khách tự gọi món (gamcoffee.com/order), chạy chung database mẫu với Cashier
for (const f of ['shop.js', 'shop.css']) fs.copyFileSync(dir + '../shop/' + f, out + f);
fs.cpSync(dir + '../../gam-web/public/img', out + 'img', { recursive: true });
// Ảnh món giống trên live (chụp về, 480px), chỉ dùng cho bản xem thử
fs.mkdirSync(out + 'img/p', { recursive: true }); for (const f of fs.readdirSync(dir + 'photos')) if (f.endsWith('.jpg')) fs.copyFileSync(dir + 'photos/' + f, out + 'img/p/' + f);
fs.writeFileSync(out + 'shop.html', fs.readFileSync(dir + '../shop/index.html', 'utf8').replace(/<link rel="manifest"[^>]*>/, '').replace('<script src="promo.js"></script>', '').replace('<body>', '<body><script src="promo.js"></script><script src="sql-asm.js"></script><script src="server.js"></script><script src="kho-data.js"></script><script src="mock.js"></script>'));
const srv = es.buildSync({ entryPoints: [dir + '../src/main.js'], bundle: true, write: false, format: 'iife', globalName: 'SRV', charset: 'utf8', define: { Response: 'MockResponse' }, alias: { 'cloudflare:sockets': dir + 'sockets-stub.js', '@cloudflare/puppeteer': dir + 'puppeteer-stub.js' } }).outputFiles[0].text;
const mig = fs.readdirSync(dir + '../migrations').sort().map((f) => fs.readFileSync(dir + '../migrations/' + f, 'utf8'));
// Ảnh món đang có sẵn ở gamcoffee.com, cùng dữ liệu sẽ nạp vào database live
for (const p of JSON.parse(fs.readFileSync(new URL('../deploy/photos.json', import.meta.url), 'utf8'))) mig.push(`INSERT OR REPLACE INTO photos (item, data) VALUES ('${p.item}', '${p.data}'); UPDATE items SET pic = 1 WHERE id = '${p.item}';`);
// Thư viện cách đọc cho voice, cùng dữ liệu sẽ nạp vào database live (deploy/voice-says.mjs)
{ const V = JSON.parse(fs.readFileSync(new URL('../deploy/voice-says.json', import.meta.url), 'utf8')), e = (x) => JSON.stringify(x).replace(/'/g, "''"); for (const [n, l] of Object.entries(V.items)) mig.push(`UPDATE items SET says = '${e(l)}' WHERE name = '${n.replace(/'/g, "''")}' AND says = '[]';`); for (const [n, l] of Object.entries(V.tops)) mig.push(`UPDATE tops SET list = (SELECT json_group_array(json(CASE WHEN a.value ->> 'name' = '${n}' THEN json_set(a.value, '$.says', json('${e(l)}')) ELSE a.value END)) FROM json_each(tops.list) a) WHERE EXISTS (SELECT 1 FROM json_each(tops.list) a WHERE a.value ->> 'name' = '${n}');`); }
fs.writeFileSync(out + 'server.js', srv + '\nconst MIGRATIONS = ' + JSON.stringify(mig, null, 1) + ';\n// Nhóm nguyên liệu của GAM, giống file nạp vào database live\nconst GAM_SEED = ' + JSON.stringify(fs.readFileSync(dir + '../deploy/gam-ing-groups.sql', 'utf8')) + ';\nconst GAM_STORES = ' + JSON.stringify(fs.readFileSync(dir + '../deploy/gam-store-full.sql', 'utf8')) + ';\nconst LIVE_PICS = ' + fs.readFileSync(dir + 'photos/pics.json', 'utf8') + ';\nconst LIVE_SOLD = ' + fs.readFileSync(dir + 'sold.json', 'utf8').trim() + ';\n');
