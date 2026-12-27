// Dựng live/ của meetatcafe.com: index.html nén + worker.js
import { createRequire } from 'module'; import fs from 'fs';
const es = createRequire('/root/cf/gam-pos/')('esbuild'), W = '/root/cf/meetatcafe/', O = W + 'live/';
fs.rmSync(O, { recursive: true, force: true }); fs.mkdirSync(O);
const js = (c) => es.transformSync(c, { minify: true, charset: 'utf8', legalComments: 'none' }).code.trim();
for (const f of fs.readdirSync(W + 'public')) { let b = fs.readFileSync(W + 'public/' + f);
  if (f.endsWith('.html')) b = b.toString().replace(/<script>([\s\S]*?)<\/script>/g, (m, c) => '<script>' + js(c) + '</script>').replace(/<style>([\s\S]*?)<\/style>/g, (m, c) => '<style>' + es.transformSync(c, { loader: 'css', minify: true, charset: 'utf8' }).code.trim() + '</style>');
  fs.writeFileSync(O + f, b); }
es.buildSync({ entryPoints: [W + 'src/index.js'], bundle: true, minify: true, charset: 'utf8', format: 'esm', outfile: W + 'worker.js' });
