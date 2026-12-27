// Dựng gampos.com: lấy bộ vẽ mã QR và danh sách ngân hàng từ POS để khỏi viết hai lần, rồi gói worker.js
import { createRequire } from 'module'; import fs from 'fs';
const es = createRequire('/root/cf/gam-pos/')('esbuild'), W = '/root/cf/gampos-web/', P = '/root/cf/gam-pos/public/', rd = (f) => fs.readFileSync(P + f, 'utf8');
const g = rd('gam.js'), i = g.indexOf('function vietqr('), fn = g.slice(i, g.indexOf('\n}\n', i) + 3), banks = rd('admin.js').match(/^const BANKS = .*$/m)[0];
fs.writeFileSync(W + 'public/qr.js', es.transformSync(rd('qrcode.js') + '\n' + fn + banks, { minify: false, minifyWhitespace: true, charset: 'utf8', legalComments: 'none' }).code);
es.buildSync({ entryPoints: [W + 'src/index.js'], minify: true, charset: 'utf8', format: 'esm', outfile: W + 'worker.js' });
await import('/root/cf/gampos-web/legal/build.mjs'); // ba trang điều khoản, bảo mật, hoàn tiền
