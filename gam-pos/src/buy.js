// Chuỗi mua hàng: Yêu cầu (prs) → Đơn đặt (buys) → Phiếu nhập (grns) → Hoá đơn NCC (invoices) → Thanh toán (payments)
// - Kho chỉ nhập theo phiếu nhập (grns): nhận một phần được, đơn đặt tự chuyển part/done theo số đã nhận
// - Công nợ = hoá đơn chưa trả hết (invoices.total - invoices.paid). Một thanh toán chia cho nhiều hoá đơn (alloc)
// - Lối tắt quán nhỏ: PUT /buys với quick = { got, inv, paid, how } tạo cả phiếu nhập, hoá đơn, thanh toán trong một lần
import { buyIn } from './kho.js';
import { payTermsOf, dueOf } from '../public/terms.js';

const R = Math.round;
// Mua hàng chỉ mua nguyên liệu, bao bì, hàng bán sẵn. Bán thành phẩm pha ở quán, đồ GAM tự làm không mua; dịch vụ ghi ở Chi tiêu › Chi phí
export async function buyRoute(key, b, u, h, ctx) {
  const { env, body, json, bad, Stop, id, str, opt, vnd, list, need, DAY } = h, DB = env.DB, now = Date.now(), { all, shop, onlyMine, num, date, range, how, costOK, today, q, done } = ctx;
  const ids = async () => JSON.stringify((await all()).map((s) => s.id));
  const buyable = async (lines) => { const { results } = await DB.prepare("SELECT name FROM ings WHERE id IN (SELECT value FROM json_each(?1)) AND kind NOT IN ('food', 'pack', 'resale')").bind(JSON.stringify(lines.map((l) => l.ing))).all(); if (results.length) throw bad(`${results[0].name}: không mua được, chỉ mua nguyên liệu, bao bì, hàng bán sẵn`); };
  const supOk = async (s) => { if (!(await DB.prepare('SELECT 1 FROM sups WHERE id = ? AND gone = 0').bind(id(s)).first())) throw bad('Chọn nhà cung cấp'); return s; };
  const parse = (r) => ({ ...r, lines: JSON.parse(r.lines) });
  // Số đã nhận theo từng nguyên liệu của một đơn đặt, và trạng thái đơn suy ra
  const received = async (po) => { const { results } = await DB.prepare('SELECT lines FROM grns WHERE po = ?').bind(po).all(); const got = {}; for (const g of results) for (const l of JSON.parse(g.lines)) got[l.ing] = (got[l.ing] || 0) + l.qty; return got; };
  const refresh = async (po) => {
    const r = await DB.prepare('SELECT * FROM buys WHERE id = ?').bind(po).first(); if (!r || r.st === 'closed' || r.st === 'draft') return;
    const got = await received(po), lines = JSON.parse(r.lines), any = Object.values(got).some((n) => n > 0), full = lines.every((l) => (got[l.ing] || 0) >= l.qty - 1e-9);
    await DB.prepare('UPDATE buys SET st = ?2, done_at = ?3 WHERE id = ?1').bind(po, full ? 'done' : any ? 'part' : 'ordered', full ? r.done_at || now : null).run();
  };
  switch (key) {
    // ---- Yêu cầu mua (PR) ----
    case 'GET /prs': { need(u, 'stock'); const [f, t] = range(), kind = q('kind') === 'supply' ? 'supply' : 'buy'; return json({ rows: (await DB.prepare("SELECT * FROM prs WHERE kind = ?4 AND (day BETWEEN ?1 AND ?2 OR st = 'open') AND store IN (SELECT value FROM json_each(?3)) ORDER BY day DESC, at DESC").bind(f, t, await ids(), kind).all()).results.map(parse) }); }
    case 'PUT /prs': {
      need(u, 'stock'); const d = await body(), old = await onlyMine('prs', b); if (old && old.st !== 'open') throw new Stop(409, 'Yêu cầu đã duyệt hoặc đã đóng');
      const s = await shop(d.store), lines = list(d.lines, 200, (l) => ({ ing: id(l.ing), qty: num(l.qty, 'Số lượng', false), note: opt(l.note, 80) })); if (!lines.length) throw bad('Thêm ít nhất một nguyên liệu'); await buyable(lines);
      // Cửa hàng thường xin hàng kho tổng (supply); kho tổng, hoặc khi chưa có kho tổng, xin mua (buy)
      const st = await DB.prepare('SELECT depot, depot_of FROM stores WHERE id = ?').bind(s).first(), depots = (await DB.prepare('SELECT id FROM stores WHERE depot = 1 AND active = 1').all()).results.map((r) => r.id), mine = st.depot_of && depots.includes(st.depot_of) ? st.depot_of : depots.length === 1 ? depots[0] : '', kind = !st.depot && mine ? 'supply' : 'buy';
      await DB.prepare("INSERT INTO prs (id, store, day, need, lines, note, st, by, at, kind) VALUES (?1, ?2, ?3, ?4, ?5, ?6, 'open', ?7, ?8, ?9) ON CONFLICT(id) DO UPDATE SET store = ?2, day = ?3, need = ?4, lines = ?5, note = ?6, kind = ?9 WHERE st = 'open'").bind(b, s, date(d.day || today), d.need && DAY.test(d.need) ? d.need : '', JSON.stringify(lines), opt(d.note, 200), u.name, now, kind).run(); return json({ ok: true, kind });
    }
    case 'POST /prs': { // duyệt (ok) / từ chối (no) / đóng lại (reopen)
      const d = await body(), r = await onlyMine('prs', b); if (!r) throw new Stop(409, 'Không có yêu cầu này'); need(u, r.kind === 'supply' ? 'stock' : 'purchase');
      const st = d.act === 'ok' ? 'approved' : d.act === 'no' ? 'rejected' : d.act === 'reopen' ? 'open' : null; if (!st) throw bad('Hành động không hợp lệ'); if (r.po && st !== 'approved') throw new Stop(409, 'Yêu cầu đã lên đơn đặt');
      await DB.prepare('UPDATE prs SET st = ?2, ok_by = ?3, ok_at = ?4 WHERE id = ?1').bind(b, st, st === 'open' ? null : u.name, st === 'open' ? null : now).run(); return done();
    }
    case 'DELETE /prs': { need(u, 'stock'); const r = await onlyMine('prs', b); if (r?.po) throw new Stop(409, 'Yêu cầu đã lên đơn đặt'); await DB.prepare('DELETE FROM prs WHERE id = ?').bind(b).run(); return done(); }
    // ---- Đơn đặt hàng (PO) ----
    case 'GET /buys': {
      need(u, 'stock', 'money'); const [f, t] = range(), ok = await ids();
      const [buys, grns, invs, pays] = await DB.batch([
        DB.prepare("SELECT * FROM buys WHERE (day BETWEEN ?1 AND ?2 OR st IN ('draft', 'ordered', 'part')) AND store IN (SELECT value FROM json_each(?3)) ORDER BY day DESC, at DESC").bind(f, t, ok),
        DB.prepare("SELECT g.* FROM grns g WHERE g.store IN (SELECT value FROM json_each(?1)) AND (g.day BETWEEN ?2 AND ?3 OR g.po IN (SELECT id FROM buys WHERE st IN ('ordered', 'part')) OR g.inv = '') ORDER BY g.day DESC, g.at DESC").bind(ok, f, t),
        DB.prepare("SELECT * FROM invoices WHERE (store = '' OR store IN (SELECT value FROM json_each(?1))) AND (day BETWEEN ?2 AND ?3 OR paid < total) ORDER BY day DESC, at DESC").bind(ok, f, t),
        DB.prepare("SELECT * FROM payments WHERE (store = '' OR store IN (SELECT value FROM json_each(?1))) AND day BETWEEN ?2 AND ?3 ORDER BY day DESC, at DESC").bind(ok, f, t)]);
      const got = {}; for (const g of grns.results) for (const l of JSON.parse(g.lines)) { got[g.po] ||= {}; got[g.po][l.ing] = (got[g.po][l.ing] || 0) + l.qty; }
      return json({ rows: buys.results.map((r) => ({ ...parse(r), got: got[r.id] || {} })), grns: grns.results.map(parse), invoices: invs.results, payments: pays.results.map((p) => ({ ...p, alloc: JSON.parse(p.alloc) })) });
    }
    case 'PUT /buys': {
      need(u, 'stock', 'purchase'); const d = await body(), old = await onlyMine('buys', b), s = await shop(d.store), lines = list(d.lines, 200, (l) => ({ ing: id(l.ing), qty: num(l.qty, 'Số lượng', false), price: vnd(l.price, 'Thành tiền') })), total = lines.reduce((n, l) => n + l.price, 0);
      if (old && !['draft', 'ordered'].includes(old.st)) throw new Stop(409, 'Đơn đã nhận hàng nên không sửa được');
      // Hàng luôn đi nhà cung cấp → kho tổng → quán: có kho tổng thì quán không đặt mua thẳng
      if (!old && !(await DB.prepare('SELECT depot FROM stores WHERE id = ?').bind(s).first())?.depot && (await DB.prepare('SELECT 1 FROM stores WHERE depot = 1 AND active = 1').first())) throw bad('Hàng mua về kho tổng trước, rồi chuyển xuống quán. Chọn nơi nhận là kho tổng');
      if (!lines.length) throw bad('Thêm ít nhất một nguyên liệu'); if (new Set(lines.map((l) => l.ing)).size !== lines.length) throw bad('Mỗi nguyên liệu chỉ ghi một dòng'); await buyable(lines);
      await supOk(d.sup); const day = date(d.day), st = d.draft ? 'draft' : 'ordered', pr = old?.pr || (d.pr ? id(d.pr) : '');
      await DB.prepare("INSERT INTO buys (id, store, sup, day, lines, total, st, bill, note, by, at, pr) VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?9, ?10, ?11, ?12) ON CONFLICT(id) DO UPDATE SET store = ?2, sup = ?3, day = ?4, lines = ?5, total = ?6, st = ?7, bill = ?8, note = ?9 WHERE st IN ('draft', 'ordered')").bind(b, s, d.sup, day, JSON.stringify(lines), total, st, opt(d.bill, 40), opt(d.note, 200), u.name, now, pr).run();
      if (pr && !old) await DB.prepare("UPDATE prs SET po = ?2, st = 'approved', ok_by = COALESCE(ok_by, ?3), ok_at = COALESCE(ok_at, ?4) WHERE id = ?1 AND po = ''").bind(pr, b, u.name, now).run();
      // Lối tắt: nhận ngay (+ hoá đơn + trả tiền)
      let warn = [];
      if (d.quick?.got) {
        const gid = 'g-' + b; await DB.prepare("INSERT INTO grns (id, po, store, sup, day, lines, total, note, by, at) VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, '', ?8, ?9)").bind(gid, b, s, d.sup, day, JSON.stringify(lines), total, u.name, now).run();
        warn = await buyIn(DB, { id: gid, store: s }, lines, u.name, now); await refresh(b);
        if (d.quick.inv) { const iid = 'i-' + b, vat = R(vnd(d.quick.vat || 0, 'VAT')), due = dueOf(payTermsOf(await DB.prepare('SELECT c.pay_terms FROM stores st JOIN companies c ON c.id = st.company WHERE st.id = ?').bind(s).first()), day); await DB.prepare("INSERT INTO invoices (id, sup, store, no, day, due, net, vat, total, paid, by, at) VALUES (?1, ?2, ?3, ?4, ?5, ?11, ?6, ?7, ?8, 0, ?9, ?10)").bind(iid, d.sup, s, opt(d.bill, 40), day, total, vat, total + vat, u.name, now, due).run(); await DB.prepare('UPDATE grns SET inv = ?2 WHERE id = ?1').bind(gid, iid).run();
          if (d.quick.paid) { const hw = how(d.quick.how); await DB.batch([DB.prepare("INSERT INTO payments (id, sup, store, day, amount, how, ref, alloc, by, at) VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?9, ?10)").bind('p-' + b, d.sup, s, day, total + vat, hw, opt(d.bill, 40), JSON.stringify([{ inv: iid, amount: total + vat }]), u.name, now), DB.prepare('UPDATE invoices SET paid = total WHERE id = ?').bind(iid), ...(hw === 'till' ? [tillOut(DB, h, 'p-' + b, s, total + vat, 'Trả NCC ' + (d.bill || ''), u.name, now)] : [])]); } }
      }
      return json({ ok: true, warn: costOK ? warn : [] });
    }
    case 'POST /buys': { // đóng đơn (không chờ phần còn lại) / mở lại
      need(u, 'stock'); const d = await body(), r = await onlyMine('buys', b); if (!r) throw new Stop(409, 'Đơn không tồn tại');
      if (d.close) await DB.prepare("UPDATE buys SET st = 'closed' WHERE id = ? AND st IN ('ordered', 'part', 'done')").bind(b).run(); else if (d.reopen) { await DB.prepare("UPDATE buys SET st = 'ordered' WHERE id = ? AND st = 'closed'").bind(b).run(); await refresh(b); } else if (d.send) await DB.prepare("UPDATE buys SET st = 'ordered' WHERE id = ? AND st = 'draft'").bind(b).run();
      return done();
    }
    case 'DELETE /buys': { need(u, 'stock'); const r = await onlyMine('buys', b); if (!r) return done(); if (await DB.prepare('SELECT 1 FROM grns WHERE po = ?').bind(b).first()) throw new Stop(409, 'Đơn đã có phiếu nhập, xoá phiếu nhập trước'); await DB.batch([DB.prepare('DELETE FROM buys WHERE id = ?').bind(b), DB.prepare("UPDATE prs SET po = '' WHERE po = ?").bind(b)]); return done(); }
    // ---- Phiếu nhập (GRN) ----
    case 'PUT /grns': {
      need(u, 'stock', 'receive'); const d = await body(); if (await DB.prepare('SELECT 1 FROM grns WHERE id = ?').bind(id(b)).first()) throw new Stop(409, 'Phiếu nhập không sửa được. Nhận sai thì làm phiếu trả hàng');
      const po = await onlyMine('buys', id(d.po)); if (!po || ['draft', 'closed'].includes(po.st)) throw bad('Đơn đặt không nhận hàng được');
      const want = new Map(JSON.parse(po.lines).map((l) => [l.ing, l])), got = await received(po.id);
      const lines = list(d.lines, 200, (l) => ({ ing: id(l.ing), qty: num(l.qty, 'Số lượng', false), price: vnd(l.price, 'Thành tiền') })).filter((l) => l.qty > 0); if (!lines.length) throw bad('Chưa có số lượng nhận');
      for (const l of lines) { if (!want.has(l.ing)) throw bad('Nguyên liệu không có trong đơn đặt'); if ((got[l.ing] || 0) + l.qty > want.get(l.ing).qty * 1.1 + 1e-9) throw bad('Nhận nhiều hơn đơn đặt quá 10%'); }
      const total = lines.reduce((n, l) => n + l.price, 0), day = date(d.day || today);
      await DB.prepare("INSERT INTO grns (id, po, store, sup, day, lines, total, note, by, at) VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?9, ?10)").bind(b, po.id, po.store, po.sup, day, JSON.stringify(lines), total, opt(d.note, 200), u.name, now).run();
      const warn = await buyIn(DB, { id: b, store: po.store }, lines, u.name, now); await refresh(po.id);
      return json({ ok: true, warn: costOK ? warn : [] });
    }
    case 'DELETE /grns': throw new Stop(409, 'Phiếu đã nhập kho không xoá được. Nhận sai thì làm phiếu trả hàng, hoặc điều chỉnh khi kiểm kê');
    // ---- Hoá đơn NCC (INV) ----
    case 'PUT /invoices': {
      need(u, 'money'); const d = await body(), old = await DB.prepare('SELECT * FROM invoices WHERE id = ?').bind(id(b)).first(); if (old?.paid) throw new Stop(409, 'Hoá đơn đã có thanh toán, không sửa được');
      await supOk(d.sup); const grns = list(d.grns || [], 50, (g) => id(g)), net = R(vnd(d.net, 'Tiền hàng')), vat = R(vnd(d.vat || 0, 'VAT')), day = date(d.day), due = d.due && DAY.test(d.due) ? d.due : '';
      if (grns.length) { const { results } = await DB.prepare(`SELECT id, sup, store, inv FROM grns WHERE id IN (${grns.map(() => '?').join(',')})`).bind(...grns).all(); if (results.length !== grns.length) throw bad('Phiếu nhập không tồn tại'); for (const g of results) { if (g.sup !== d.sup) throw bad('Phiếu nhập của nhà cung cấp khác'); if (g.inv && g.inv !== b) throw bad('Phiếu nhập đã thuộc hoá đơn khác'); } }
      const store = grns.length ? (await DB.prepare('SELECT store FROM grns WHERE id = ?').bind(grns[0]).first()).store : d.store ? await shop(d.store) : '';
      // Không ghi hạn trả thì tự tính theo lịch thanh toán của công ty sở hữu cửa hàng (hoá đơn văn phòng: công ty mẹ)
      const due2 = due || dueOf(payTermsOf(store ? await DB.prepare('SELECT c.pay_terms FROM stores s JOIN companies c ON c.id = s.company WHERE s.id = ?').bind(store).first() : await DB.prepare('SELECT pay_terms FROM companies ORDER BY hq DESC, pos LIMIT 1').first()), day);
      await DB.batch([DB.prepare("INSERT INTO invoices (id, sup, store, no, day, due, net, vat, total, paid, note, by, at) VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?9, 0, ?10, ?11, ?12) ON CONFLICT(id) DO UPDATE SET sup = ?2, store = ?3, no = ?4, day = ?5, due = ?6, net = ?7, vat = ?8, total = ?9, note = ?10 WHERE paid = 0").bind(b, d.sup, store, opt(d.no, 40), day, due2, net, vat, net + vat, opt(d.note, 200), u.name, now), DB.prepare("UPDATE grns SET inv = '' WHERE inv = ?").bind(b), ...(grns.length ? [DB.prepare(`UPDATE grns SET inv = ?1 WHERE id IN (${grns.map(() => '?').join(',')})`).bind(b, ...grns)] : [])]);
      return done();
    }
    case 'DELETE /invoices': { need(u, 'money'); const r = await DB.prepare('SELECT paid FROM invoices WHERE id = ?').bind(id(b)).first(); if (!r) return done(); if (r.paid) throw new Stop(409, 'Hoá đơn đã có thanh toán'); await DB.batch([DB.prepare("UPDATE grns SET inv = '' WHERE inv = ?").bind(b), DB.prepare('DELETE FROM invoices WHERE id = ?').bind(b)]); return done(); }
    // ---- Thanh toán (PAY) ----
    case 'PUT /payments': {
      need(u, 'money'); const d = await body(); if (await DB.prepare('SELECT 1 FROM payments WHERE id = ?').bind(id(b)).first()) throw new Stop(409, 'Thanh toán không sửa được, xoá rồi ghi lại');
      await supOk(d.sup); const alloc = list(d.alloc, 50, (a) => ({ inv: id(a.inv), amount: R(vnd(a.amount, 'Số tiền')) })).filter((a) => a.amount > 0); if (!alloc.length) throw bad('Chọn hoá đơn để trả');
      const { results } = await DB.prepare(`SELECT id, sup, store, total, paid FROM invoices WHERE id IN (${alloc.map(() => '?').join(',')})`).bind(...alloc.map((a) => a.inv)).all(); const by = new Map(results.map((r) => [r.id, r]));
      for (const a of alloc) { const r = by.get(a.inv); if (!r) throw bad('Hoá đơn không tồn tại'); if (r.sup !== d.sup) throw bad('Hoá đơn của nhà cung cấp khác'); if (a.amount > r.total - r.paid + 1e-9) throw bad('Trả nhiều hơn số còn nợ'); }
      const amount = alloc.reduce((n, a) => n + a.amount, 0), hw = how(d.how), day = date(d.day || today), store = d.store ? await shop(d.store) : results[0].store || '';
      if (hw === 'till' && !store) throw bad('Trả từ két thì chọn cửa hàng');
      await DB.batch([DB.prepare("INSERT INTO payments (id, sup, store, day, amount, how, ref, alloc, note, by, at) VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?9, ?10, ?11)").bind(b, d.sup, store, day, amount, hw, opt(d.ref, 40), JSON.stringify(alloc), opt(d.note, 200), u.name, now), ...alloc.map((a) => DB.prepare('UPDATE invoices SET paid = paid + ?2 WHERE id = ?1').bind(a.inv, a.amount)), ...(hw === 'till' ? [tillOut(DB, h, b, store, amount, 'Trả NCC ' + (d.ref || ''), u.name, now)] : [])]);
      return done();
    }
    case 'DELETE /payments': { need(u, 'money'); const p = await DB.prepare('SELECT * FROM payments WHERE id = ?').bind(id(b)).first(); if (!p) return done(); const alloc = JSON.parse(p.alloc); await DB.batch([...alloc.map((a) => DB.prepare('UPDATE invoices SET paid = MAX(0, paid - ?2) WHERE id = ?1').bind(a.inv, a.amount)), DB.prepare('DELETE FROM payments WHERE id = ?').bind(b), DB.prepare("DELETE FROM expenses WHERE id = ?").bind('pay-' + b)]); return done(); }
    // ---- Công nợ theo nhà cung cấp ----
    // ---- Trả hàng NCC: chọn phiếu nhập, số lượng trả từng dòng (không quá đã nhận trừ đã trả); trừ kho theo giá nhập, giảm tiền phiếu nhập và hoá đơn nếu chưa trả hết ----
    case 'GET /rets': { need(u, 'stock', 'money'); const [f, t] = range(); return json({ rows: (await DB.prepare('SELECT * FROM rets WHERE day BETWEEN ?1 AND ?2 AND store IN (SELECT value FROM json_each(?3)) ORDER BY day DESC, at DESC').bind(f, t, await ids()).all()).results.map(parse) }); }
    case 'PUT /rets': {
      need(u, 'stock'); const d = await body(), g = await onlyMine('grns', id(d.grn)); if (!g) throw bad('Chọn phiếu nhập'); const got = JSON.parse(g.lines);
      const back = new Map(); for (const r of (await DB.prepare('SELECT lines FROM rets WHERE grn = ?').bind(g.id).all()).results) for (const x of JSON.parse(r.lines)) back.set(x.ing, (back.get(x.ing) || 0) + x.qty);
      const lines = list(d.lines, 200, (l) => ({ ing: id(l.ing), qty: num(l.qty, 'Số lượng', false) })).filter((l) => l.qty > 0); if (!lines.length) throw bad('Nhập số lượng trả');
      let total = 0; const out = lines.map((l) => { const o = got.find((x) => x.ing === l.ing); if (!o) throw bad('Mã không có trong phiếu nhập'); const left = o.qty - (back.get(l.ing) || 0); if (l.qty > left + 1e-9) throw bad('Trả nhiều hơn đã nhận'); const price = o.qty ? (o.price / o.qty) * l.qty : 0; total += price; return { ing: l.ing, qty: l.qty, price: Math.round(price) }; });
      total = Math.round(total); const rid = id(b), day = date(d.day || today), note = opt(d.note, 200);
      const inv = g.inv ? await DB.prepare('SELECT id, total, paid FROM invoices WHERE id = ?').bind(g.inv).first() : null;
      await DB.batch([DB.prepare('INSERT INTO rets (id, grn, sup, store, day, lines, total, note, by, at) VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?9, ?10)').bind(rid, g.id, g.sup, g.store, day, JSON.stringify(out), total, note, u.name, now),
        ...out.map((x, i) => DB.prepare('INSERT OR IGNORE INTO ledger (k, at, made, store, ing, qty, cost, kind, src, src_id, line, by, note) VALUES (?1, ?2, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?9, ?10, ?11, ?12)').bind(`ret:${rid}:${i}`, now, g.store, x.ing, -x.qty, x.qty ? x.price / x.qty : null, 'RETURN', 'ret', rid, i, u.name, note || 'Trả NCC')),
        DB.prepare('UPDATE grns SET total = MAX(0, total - ?2) WHERE id = ?1').bind(g.id, total),
        ...(inv && inv.paid < inv.total ? [DB.prepare('UPDATE invoices SET total = MAX(paid, total - ?2), net = MAX(0, net - ?2) WHERE id = ?1').bind(inv.id, Math.min(total, inv.total - inv.paid))] : [])]);
      return json({ ok: true, total, credit: inv && inv.paid >= inv.total ? total : 0 });
    }
    case 'DELETE /rets': {
      need(u, 'stock'); const r = await onlyMine('rets', b); if (!r) return done();
      const { results } = await DB.prepare("SELECT * FROM ledger WHERE src_id = ? AND kind = 'RETURN' AND rev = ''").bind(r.id).all();
      await DB.batch([...results.map((x) => DB.prepare('INSERT OR IGNORE INTO ledger (k, at, made, store, ing, qty, cost, kind, src, src_id, line, rev, by, note) VALUES (?1, ?2, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?9, ?10, ?11, ?12, ?13)').bind('rev:' + x.k + ':' + now, now, x.store, x.ing, -x.qty, x.cost, x.kind, x.src, x.src_id, x.line, x.k, u.name, 'Xoá phiếu trả')),
        DB.prepare('UPDATE grns SET total = total + ?2 WHERE id = ?1').bind(r.grn, r.total), DB.prepare('UPDATE invoices SET total = total + ?2, net = net + ?2 WHERE id = (SELECT inv FROM grns WHERE id = ?1) AND id <> \'\'').bind(r.grn, r.total), DB.prepare('DELETE FROM rets WHERE id = ?').bind(r.id)]);
      return done();
    }
    case 'GET /owe': { need(u, 'stock', 'money'); const ok = await ids(); const { results } = await DB.prepare("SELECT i.*, (SELECT COUNT(*) FROM grns g WHERE g.inv = i.id) ngrn FROM invoices i WHERE i.paid < i.total AND (i.store = '' OR i.store IN (SELECT value FROM json_each(?1))) ORDER BY i.sup, i.day").bind(ok).all(); return json({ rows: results }); }
  }
  return null;
}
// Trả nhà cung cấp bằng tiền trong két: ghi một dòng chi phí how='till' để chốt ca khớp két (id pay-<thanh toán>)
const tillOut = (DB, h, pid, store, amount, note, by, now) => DB.prepare("INSERT OR IGNORE INTO expenses (id, store, day, cat, amount, how, note, by, at) VALUES (?1, ?2, ?3, 'Mua hàng', ?4, 'till', ?5, ?6, ?7)").bind('pay-' + pid, store, h.dayOf(now), amount, note, by, now);
