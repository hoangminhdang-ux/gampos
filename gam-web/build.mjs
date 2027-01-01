// Dựng thư mục live/ của gamcoffee.com: trang gọi món là trang chủ (nguồn ở gam-pos/shop, dùng chung file với POS) và worker.js
import { createRequire } from 'module'; import fs from 'fs';
const es = createRequire('/root/cf/gam-pos/')('esbuild'), W = '/root/cf/gam-web/', P = '/root/cf/gam-pos/', O = W + 'live/';
fs.rmSync(O, { recursive: true, force: true }); fs.cpSync(W + 'public', O, { recursive: true });
const min = (f, loader) => es.transformSync(fs.readFileSync(f, 'utf8'), { minify: true, charset: 'utf8', loader, legalComments: 'none' }).code.trim();
for (const f of ['lang.js', 'promo.js', 'qrcode.js', 'gam.js']) fs.writeFileSync(O + f, min(P + 'public/' + f, 'js'));
fs.writeFileSync(O + 'gam.css', min(P + 'public/gam.css', 'css')); fs.writeFileSync(O + 'shop.js', min(P + 'shop/shop.js', 'js')); fs.writeFileSync(O + 'shop.css', min(P + 'shop/shop.css', 'css'));
for (const f of ['sw.js', 'app.webmanifest']) fs.copyFileSync(P + 'shop/' + f, O + f);
for (const f of ['lost', 'menu', 'none', 'pick']) fs.copyFileSync(P + 'public/say-' + f + '.mp3', O + 'say-' + f + '.mp3'); // câu máy trả lời khi gọi món bằng giọng
for (const f of ['index.html', 'order.html']) fs.copyFileSync(P + 'shop/index.html', O + f);
es.buildSync({ entryPoints: [W + 'src/index.js'], bundle: true, minify: true, charset: 'utf8', format: 'esm', outfile: W + 'worker.js' });
