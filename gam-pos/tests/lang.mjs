// Kiểm tra ngôn ngữ: mọi chữ trong L('...') phải có bản tiếng Anh trong EN, và khoá trùng không được dịch hai kiểu. Chạy: node tests/lang.mjs
import fs from 'fs'; import vm from 'vm';
const root = new URL('..', import.meta.url).pathname, req = (await import('module')).createRequire(root), acorn = (() => { for (const p of ['acorn', '/root/cf/i18n/node_modules/acorn']) try { return req(p); } catch {} throw new Error('npm i acorn'); })();
const files = [...fs.readdirSync(root + 'public').filter((f) => /\.js$/.test(f)).map((f) => 'public/' + f), 'shop/shop.js'];
const VI = /[ăâđêôơưàảãáạằẳẵắặầẩẫấậèẻẽéẹềểễếệìỉĩíịòỏõóọồổỗốộờởỡớợùủũúụừửữứựỳỷỹýỵ]/i, EN = new Map(), used = new Map(), dup = [], raw = [];
// Object.fromEntries([[việt, anh], …])
const pairs = (n, out = []) => { if (n?.type === 'ArrayExpression' && n.elements.length === 2 && n.elements.every((e) => str(e) != null)) out.push({ key: n.elements[0], value: n.elements[1] }); else for (const k in n) { const c = n[k]; if (Array.isArray(c)) c.forEach((x) => x?.type && pairs(x, out)); else if (c?.type) pairs(c, out); } return out; };
const str = (n) => (n?.type === 'Literal' && typeof n.value === 'string' ? n.value : n?.type === 'TemplateLiteral' && !n.expressions.length ? n.quasis[0].value.cooked : null);
for (const f of files) {
  const src = fs.readFileSync(root + f, 'utf8'); let ast; try { ast = acorn.parse(src, { ecmaVersion: 'latest', sourceType: 'script', locations: true }); } catch { try { ast = acorn.parse(src, { ecmaVersion: 'latest', sourceType: 'module', locations: true }); } catch (e) { console.log('không đọc được', f, e.message); continue; } }
  const put = (o) => { for (const p of o.properties) { const k = p.key && (p.key.name ?? str(p.key)), v = str(p.value); if (k == null || v == null) continue; if (EN.has(k) && EN.get(k).v !== v) dup.push([k, EN.get(k).v, EN.get(k).f, v, f]); EN.set(k, { v, f }); } };
  const walk = (n, inL, inEN) => { if (!n || typeof n.type !== 'string') return;
    if (n.type === 'VariableDeclarator' && n.id.name === 'EN' && n.init?.type === 'ObjectExpression') { put(n.init); return; }
    if (f.endsWith('lang.js') && n.type === 'CallExpression' && n.callee.type === 'MemberExpression' && n.callee.property.name === 'entries' && n.arguments[0]?.type === 'ObjectExpression') { put({ properties: n.arguments[0].properties.filter((p) => !EN.has(p.key.name ?? str(p.key))) }); return; } // EN[k] ??= v
    if (n.type === 'CallExpression' && n.callee.type === 'MemberExpression' && n.callee.property.name === 'assign' && n.arguments[0]?.name === 'EN') { n.arguments.slice(1).forEach((o) => (o.type === 'ObjectExpression' ? put(o) : put({ properties: pairs(o) }))); return; }
    if (n.type === 'CallExpression' && (n.callee.name === 'L' || n.callee.name === 'LE' || n.callee.name === 'nm')) { inL = true; const keys = (a) => { if (!a) return; const s = str(a); if (s != null) { if (!used.has(s)) used.set(s, f + ':' + a.loc.start.line); } else if (a.type === 'ConditionalExpression') { keys(a.consequent); keys(a.alternate); } else if (a.type === 'LogicalExpression') { keys(a.left); keys(a.right); } }; if (n.callee.name !== 'nm') keys(n.arguments[0]); }
    if (!inL && VI.test(n.type === 'Literal' && typeof n.value === 'string' ? n.value : n.type === 'TemplateElement' ? n.value.cooked : '')) raw.push([f + ':' + n.loc.start.line, (n.value.cooked ?? n.value).replace(/\s+/g, ' ').trim().slice(0, 140)]);
    for (const k in n) { const c = n[k]; if (Array.isArray(c)) c.forEach((x) => x && walk(x, inL)); else if (c && typeof c === 'object' && c.type) walk(c, inL); } };
  walk(ast, false);
}
const miss = [...used].filter(([k]) => !EN.has(k) && VI.test(k)), rawMiss = raw.filter(([, t]) => !EN.has(t));
if (process.argv.includes('-v')) { console.log('--- THIẾU BẢN DỊCH'); miss.forEach(([k, f]) => console.log(f, '|', k)); console.log('--- DỊCH HAI KIỂU'); dup.forEach((d) => console.log(d.join(' | '))); console.log('--- CHỮ VIỆT NGOÀI L()'); rawMiss.forEach((r) => console.log(r.join(' | '))); }
console.log(`${used.size} chữ dùng, ${EN.size} chữ đã dịch. Thiếu ${miss.length}, dịch hai kiểu ${dup.length}, chữ Việt ngoài L() ${rawMiss.length}`);
process.exitCode = miss.length ? 1 : 0;
export { EN, used, files };
