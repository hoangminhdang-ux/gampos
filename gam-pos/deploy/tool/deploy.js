// Builds the code the Cloudflare connector runs: check hashes, upload the files, replace one Worker (gam-pos, gam-web or gampos-web), then note its build in settings.
const DB_PATH = '/d1/database/ef550abc-5101-4e4d-880a-e5e238f2326c/query';
async function pack(value) {
  const buf = new Uint8Array(await new Response(new Blob([JSON.stringify(value)]).stream().pipeThrough(new CompressionStream('gzip'))).arrayBuffer());
  let s = '';
  for (let i = 0; i < buf.length; i += 8192) s += String.fromCharCode(...buf.subarray(i, i + 8192));
  return btoa(s);
}
const head = `const q = async (sql) => (await cloudflare.request({ method: 'POST', path: '/accounts/' + accountId + '${DB_PATH}', body: { sql } })).result[0];`;
const stateCode = () => `async () => { ${head} const b = {}; for (const r of (await q("SELECT k, v FROM settings WHERE k IN ('build', 'build_web', 'build_site')")).results) b[r.k] = r.v; return { b, ready: (await q("SELECT COUNT(*) n FROM pragma_table_info('stores') WHERE name IN ('web', 'tlate')")).results[0].n === 2 }; }`;
const deployCode = async (data) => `async () => { ${head}
const un = (b) => Uint8Array.from(atob(b), (c) => c.charCodeAt(0)), hex = async (b) => [...new Uint8Array(await crypto.subtle.digest('SHA-256', b))].map((x) => x.toString(16).padStart(2, '0')).join('');
const D = JSON.parse(await new Response(new Blob([un("${await pack(data)}")]).stream().pipeThrough(new DecompressionStream('gzip'))).text());
const S = '/accounts/' + accountId + '/workers/scripts/' + D.script, byHash = {}, manifest = {};
for (const [path, f] of Object.entries(D.files)) { if (f.b64 && (await hex(un(f.b64))).slice(0, 32) !== f.hash) throw new Error('hash ' + path); byHash[f.hash] = f; manifest[path] = { hash: f.hash, size: f.size }; }
const code = un(D.worker.b64); if (await hex(code) !== D.worker.hash) throw new Error('hash worker');
let headers = D.headers;
if (!headers) { const list = await cloudflare.request({ method: 'GET', path: S + '/versions' }), live = await cloudflare.request({ method: 'GET', path: S + '/versions/' + list.result.items[0].id }) ; headers = live.result.resources.script_runtime.assets.raw_headers; }
if (!headers) throw new Error('no headers');
const up = (await cloudflare.request({ method: 'POST', path: S + '/assets-upload-session', body: { manifest } })).result; let jwt = up.jwt, sent = 0;
for (const bucket of up.buckets || []) {
  const form = new FormData(); for (const h of bucket) { if (!byHash[h].b64) throw new Error('missing file ' + Object.keys(manifest).find((k) => manifest[k].hash === h)); form.append(h, new Blob([byHash[h].b64], { type: byHash[h].type }), h); sent++; }
  const r = await cloudflare.request({ method: 'POST', path: '/accounts/' + accountId + '/workers/assets/upload', query: { base64: true }, headers: { Authorization: 'Bearer ' + up.jwt }, body: form }); if (r.result?.jwt) jwt = r.result.jwt;
}
const form = new FormData();
form.append('metadata', new Blob([JSON.stringify({ main_module: 'worker.js', compatibility_date: '2026-12-01', keep_bindings: D.keep, bindings: D.bindings, assets: { jwt, config: { html_handling: 'auto-trailing-slash', _headers: headers } } })], { type: 'application/json' }));
form.append('worker.js', new Blob([code], { type: 'application/javascript+module' }), 'worker.js');
await cloudflare.request({ method: 'PUT', path: S, body: form });
const bound = (await cloudflare.request({ method: 'GET', path: S + '/settings' })).result.bindings.map((b) => b.name).sort().join();
if (bound !== D.expect) throw new Error('bindings ' + bound);
await q("INSERT INTO settings (k, v) VALUES ('" + D.key + "', '" + D.build + "') ON CONFLICT(k) DO UPDATE SET v = excluded.v");
return { ok: true, sent, build: D.build }; }`;
