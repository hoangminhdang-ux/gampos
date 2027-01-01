import {createRequire} from 'module';import fs from 'fs';
// Trước khi đóng gói: thiếu bản dịch hoặc trùng tên giữa các file thì dừng
{ const { execFileSync } = await import('child_process'); for (const t of ['names', 'lang', 'promo', 'voice']) execFileSync('node', ['/root/cf/gam-pos/tests/' + t + '.mjs'], { stdio: 'inherit' }); }
const r=createRequire('/root/cf/gam-pos/');const es=r('esbuild');
const P='/root/cf/gam-pos/public/',O='/root/cf/live/';
const js=(c)=>es.transformSync(c,{minify:true,charset:'utf8',legalComments:'none'}).code.trim();
for(const f of fs.readdirSync(P)){let b=fs.readFileSync(P+f);
 if(/\.js$/.test(f))b=js(b.toString());
 else if(/\.css$/.test(f))b=es.transformSync(b.toString(),{loader:'css',minify:true,charset:'utf8'}).code.trim();
 else if(/\.html$/.test(f))b=b.toString().replace(/<script>([\s\S]*?)<\/script>/g,(m,c)=>'<script>'+js(c)+'</script>').replace(/<style>([\s\S]*?)<\/style>/g,(m,c)=>'<style>'+es.transformSync(c,{loader:'css',minify:true,charset:'utf8'}).code.trim()+'</style>').replace(/>\n\s+</g,'>\n<');
 else if(/manifest$/.test(f))b=JSON.stringify(JSON.parse(b));
 fs.writeFileSync(O+f,b)}
es.buildSync({entryPoints:['/root/cf/gam-pos/src/main.js'],bundle:true,minify:true,charset:'utf8',format:'esm',external:['cloudflare:*','node:*'],outfile:O+'worker.js'});
// gamcoffee.com dùng chung promo.js, lang.js, gam.js: luôn dựng lại cùng lúc để hai bên không lệch cách tính tiền
await import("/root/cf/gam-web/build.mjs");
