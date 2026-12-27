// Test tự động phép nhân công thức (file 04, GĐ1): node tests/kho-fixture.mjs <thư mục du_lieu>
// Dữ liệu mẫu của GAM chỉ dùng trong test, không nạp vào hệ thống thật. Đáp án tính theo cách Excel: không tách nóng/đá, tại chỗ/mang đi, chưa áp quy tắc đóng gói
import fs from 'node:fs';
import { loadBook, lineUse } from '../src/kho.js';
const dir = process.argv[2], R = JSON.parse(fs.readFileSync(dir + '/dinh-luong-dang-dung.json', 'utf8')), F = JSON.parse(fs.readFileSync(dir + '/de-kiem-tra-TQD-02-2026.json', 'utf8'));
// Mỗi món (mã G) và option thành một bộ công thức. Nhiều khối cùng món: cộng tất cả; cùng mã trong khối: cộng dồn. so_luong trống = 0
const sets = new Map(), key = (owner, size) => owner + '|' + size;
const add = (owner, size, parts) => { const k = key(owner, size), s = sets.get(k) || { id: 'rs-' + sets.size, owner, part: 'ing', size, temp: '', otype: '', st: 'active', from_at: 0, to_at: null, empty: 0, lines: new Map() }; for (const t of parts || []) s.lines.set(t.ma, (s.lines.get(t.ma) || 0) + (t.so_luong || 0)); sets.set(k, s); };
const fx = [];
for (const b of R) {
  if (b.loai === 'mon') add(b.ma_mon, b.size || '', b.thanh_phan);
  else if (b.loai === 'option') { add('opt:' + b.option, '', b.thanh_phan); fx.push({ opt: 'opt:' + b.option, fx: 'add', val: '' }); }
  else if (b.loai === 'banh_ban_le_va_ban_kem') { add(b.ma_mon, '', b.thanh_phan); fx.push({ opt: 'opt:' + b.option, fx: 'item', val: b.ma_mon }); }
}
const rsets = [...sets.values()].map(({ lines, ...s }) => s), rlines = [...sets.values()].flatMap((s) => [...s.lines].map(([ing, qty]) => ({ rset: s.id, ing, qty, in_qty: qty, in_unit: '', pos: 0 })));
const codes = [...new Set(rlines.map((l) => l.ing))].map((id) => ({ id, code: id, name: id, kind: 'food', unit: 'cái', pack: 1, priced: 0, gone: 0 }));
const items = [...new Set(R.filter((b) => b.ma_mon).map((b) => b.ma_mon))].map((id) => ({ id, name: id, price: 0, tops: '[]', sizes: JSON.stringify(R.some((b) => b.ma_mon === id && b.size) ? [{ id: 'M', name: 'M' }, { id: 'L', name: 'L' }] : []) }));
const T = { 'FROM rsets': rsets, 'FROM rlines': rlines, 'FROM ings': codes, 'FROM ing_prices': [], 'FROM opt_fx': fx, 'FROM items': items, 'FROM tops': [{ id: 'g', name: 'Option', list: JSON.stringify(fx.map((f) => ({ id: f.opt, name: f.opt.slice(4), price: 0 }))) }], 'FROM channels': [] };
const DB = { prepare: (sql) => ({ sql }), batch: async (l) => l.map((q) => ({ results: T[Object.keys(T).find((k) => q.sql.includes(k + ' ') || q.sql.endsWith(k))] })) };
const B = await loadBook(DB);
let bad = 0;
for (const gd of ['GD1', 'GD2']) {
  const v = F[gd].dau_vao, sum = new Map(), push = (l) => { for (const x of lineUse(B, l, 'dine_in', 1).use) sum.set(x.ing, (sum.get(x.ing) || 0) + x.qty); };
  for (const [g, n] of Object.entries(v.ban_theo_ma)) { if (sets.has(key(g, 'L')) || sets.has(key(g, 'M'))) { const l = v.size_L_theo_ma[g] || 0; if (l) push({ item: g, sid: 'L', qty: l }); if (n - l) push({ item: g, sid: 'M', qty: n - l }); } else push({ item: g, sid: '', qty: n }); }
  for (const [o, n] of Object.entries(v.tong_phan_option)) push({ item: 'khong-co', qty: n, tops: [{ id: 'opt:' + o }] });
  for (const [o, n] of Object.entries(v.banh_ban_kem || {})) push({ item: 'khong-co', qty: n, tops: [{ id: 'opt:' + o }] });
  const ans = F[gd].dap_an_xuat_kho, all = new Set([...Object.keys(ans), ...sum.keys()]), wrong = [...all].filter((c) => Math.abs((sum.get(c) || 0) - (ans[c] || 0)) >= 1e-6);
  console.log(`${gd}: ${Object.keys(ans).length} mã trong đáp án, ${wrong.length} mã lệch`); for (const c of wrong) console.log('  ', c, 'tính', sum.get(c) || 0, 'đáp án', ans[c] || 0);
  bad += wrong.length;
}
process.exit(bad ? 1 : 0);
