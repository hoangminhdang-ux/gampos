// Khuyến mãi: dùng chung cho tablet và máy chủ để hai bên luôn tính ra cùng một số.
// Chương trình: {id, name, on, sources: [mã kênh], kind: 'percent' | 'amount' | 'price' | 'item' | 'itempct', value, cap, min, cats: [id nhóm], items: [id món], hand: thu ngân tự chọn, from, to, t1, t2, stores: [mã quán, trống là mọi quán]}
//   price là đồng giá: value là giá bán mới của món, topping vẫn tính đủ. item là giảm từng món: value là số tiền bớt trên mỗi món, itempct thì value là %.
//   bxgy là mua X tặng Y: mỗi (buy + get) phần trong các món đã chọn thì get phần rẻ nhất được giảm value % (100 là tặng, 50 là "món thứ hai giảm nửa giá").
//   combo là giá trọn bộ: mỗi nhóm / món đã chọn lấy một phần, cả bộ tính value đồng. Topping luôn tính đủ. Món đã có giảm khác thì không tính vào bộ.
//   days: các thứ trong tuần được chạy (0 là Chủ nhật), trống là mọi ngày.
//   hand = false là mặc định, tự áp dụng.
// Đơn: {store, ch: mã kênh, app: đơn trả qua app hay không, at, pick: id chương trình thu ngân chọn, lines: [{item, cat, qty, base: giá món không topping, sum, cut: thu ngân giảm riêng món này {kind: 'pct' | 'amt', v, why}}]}.
// Món thu ngân đã giảm riêng thì không tính thêm chương trình giảm trên món, nhưng vẫn vào giảm trên đơn.
// 1) Giảm trên món (price, item, itempct): mỗi món lấy mức giảm nhiều nhất. 2) Giảm trên đơn (percent, amount): lấy MỘT chương trình, tính trên số còn lại.
// pick trống: các chương trình mặc định. pick là các mã cách nhau bằng dấu phẩy: chỉ tính đúng những chương trình đó. pick = 'none': không giảm gì.
// Món có bán ở quán này, kênh này không. sold là {} thì bán khắp nơi (Master).
const soldIn = (sold, store, ch) => !sold || !Object.keys(sold).length || !!sold[store]?.some((c) => c === '*' || c === ch);
function promoTime(at) { const s = new Date(at + 7 * 3600000).toISOString(); return [s.slice(0, 10), s.slice(11, 16)]; }
// Chương trình có sẵn "Khách tự đặt": giảm % cho đơn khách tự gọi trên app khách, đặt ở Marketing (web_pct, web_cap trong settings). 0 là tắt
const webPromo = (cfg) => { const v = Number(cfg?.web_pct) || 0; return v > 0 && v <= 100 ? { id: 'web', name: 'Khách tự đặt', on: true, sources: ['web'], kind: 'percent', value: v, cap: Number(cfg.web_cap) || 0, min: 0, cats: [], items: [], hand: false, stores: [] } : null; };
const withWeb = (promos, cfg) => { const w = webPromo(cfg); return w ? [...promos, w] : promos; };
// Chương trình có chạy ở quán này, kênh này, lúc này không
function promoRuns(p, o) {
  const [day, hm] = promoTime(o.at);
  if (!p.on || !o.ch || !(p.sources.includes(o.ch) || (o.web && p.sources.includes('web'))) || (p.from && day < p.from) || (p.to && day > p.to)) return false; // 'web': đơn khách tự đặt trên app khách, dù kênh là tại quán hay mang đi
  if (p.stores?.length && !p.stores.includes(o.store)) return false;
  if (p.days?.length && !p.days.includes(new Date(o.at + 7 * 3600000).getUTCDay())) return false;
  return !(p.t1 && p.t2 && !(p.t1 <= p.t2 ? hm >= p.t1 && hm < p.t2 : hm >= p.t1 || hm < p.t2));
}
// Chương trình thuộc một loại sản phẩm (pt: food | space | partner, trống là food). "Cả đơn" chỉ tính các dòng thuộc loại đó; o.ptcats = { loại: [mã nhóm] } do bên gọi đưa, thiếu thì tính mọi dòng như cũ
const promoHits = (p, l, o) => (!p.cats?.length && !p.items?.length ? !o?.ptcats || (o.ptcats[p.pt || 'food'] || []).includes(l.cat) : !!p.cats?.includes(l.cat) || !!p.items?.includes(l.item));
const onSet = (p) => p.kind === 'bxgy' || p.kind === 'combo'; // tính theo bộ nhiều món
const onItem = (p) => ['price', 'item', 'itempct', 'bxgy', 'combo'].includes(p.kind); // giảm trên món, không phải trên đơn
const cutOff = (l) => (l.cut ? Math.min(l.sum, Math.round(l.cut.kind === 'pct' ? (l.sum * l.cut.v) / 100 : l.cut.v * l.qty)) : 0);
// Giảm theo bộ: units là từng phần món còn nguyên giá {i: dòng, item, cat, base}. Trả về các phần được giảm [[phần, số tiền]] và các phần đã dùng vào bộ
function setCuts(p, units, o) {
  const cuts = [], took = [], pool = units.filter((u) => promoHits(p, u, o)).sort((a, b) => b.base - a.base);
  if (p.kind === 'bxgy') {
    const size = p.buy + p.get; if (!(p.buy >= 1 && p.get >= 1)) return { cuts, took };
    for (let k = 0; k + size <= pool.length; k += size) pool.slice(k, k + size).forEach((u, j) => { took.push(u); if (j >= p.buy) cuts.push([u, Math.round((u.base * p.value) / 100)]); });
    return { cuts, took };
  }
  const want = [...(p.items || []).map((x) => (u) => u.item === x), ...(p.cats || []).map((x) => (u) => u.cat === x)];
  for (let left = pool; want.length > 1; ) {
    const set = []; for (const f of want) { const u = left.find((x) => f(x) && !set.includes(x)); if (u) set.push(u); }
    const sum = set.reduce((n, u) => n + u.base, 0), off = sum - p.value; if (set.length < want.length || off <= 0) break;
    let rest = off; set.forEach((u, j) => { const c = j === set.length - 1 ? rest : Math.min(rest, Math.round((off * u.base) / sum)); rest -= c; cuts.push([u, c]); took.push(u); });
    left = left.filter((x) => !set.includes(x));
  }
  return { cuts, took };
}
function bestPromo(promos, o) {
  const able = (promos || []).filter((p) => promoRuns(p, o)), ids = o.pick ? String(o.pick).split(',') : null, run = able.filter((p) => (ids ? ids.includes(p.id) : !p.hand));
  const all = o.lines.reduce((s, l) => s + l.sum, 0), used = new Map();
  const left = o.lines.map((l) => {
    let cut = cutOff(l), by = cut ? { id: 'tay', name: 'Giảm món' } : null;
    if (!by) for (const p of run) if (onItem(p) && !onSet(p) && promoHits(p, l, o) && all >= (p.min || 0)) { const c = Math.round((p.kind === 'item' ? Math.min(p.value, l.base) : p.kind === 'itempct' ? (l.base * p.value) / 100 : l.base - p.value) * l.qty); if (c > cut) { cut = c; by = p; } }
    if (by) used.set(by.id, { name: by.name, off: (used.get(by.id)?.off || 0) + cut });
    return { ...l, sum: l.sum - cut, whole: !cut };
  });
  // Theo bộ: chỉ lấy phần chưa được giảm gì; nhiều chương trình thì cái giảm nhiều nhất trước, một phần chỉ vào một bộ
  let units = run.some(onSet) ? left.flatMap((l, i) => (l.whole && Number.isInteger(l.qty) && l.base > 0 ? Array.from({ length: Math.min(l.qty, 200) }, () => ({ i, item: l.item, cat: l.cat, base: l.base })) : [])) : [];
  for (let sets = run.filter((p) => onSet(p) && all >= (p.min || 0)); sets.length && units.length; ) {
    const top = sets.map((p) => { const r = setCuts(p, units, o); return { p, ...r, off: r.cuts.reduce((n, [, c]) => n + c, 0) }; }).sort((a, b) => b.off - a.off)[0]; if (!top.off) break;
    for (const [u, c] of top.cuts) left[u.i].sum -= c;
    used.set(top.p.id, { name: top.p.name, off: top.off }); units = units.filter((u) => !top.took.includes(u)); sets = sets.filter((p) => p !== top.p);
  }
  const flat = all - left.reduce((s, l) => s + l.sum, 0);
  const offOf = (p) => {
    const base = left.reduce((s, l) => s + (promoHits(p, l, o) ? l.sum : 0), 0);
    if (!base || all < (p.min || 0)) return 0;
    // Giữ đúng từng đồng ở mọi kênh, không làm tròn nghìn
    let off = p.kind === 'percent' ? Math.round((base * p.value) / 100) : p.value;
    if (p.kind === 'percent' && p.cap) off = Math.min(off, p.cap);
    return Math.min(off, base);
  };
  let best = null;
  for (const p of run.filter((x) => !onItem(x))) { const off = offOf(p); if (off > 0 && (!best || off > best.off)) best = { id: p.id, name: p.name, off }; }
  const cuts = [...used.values(), ...(best ? [best] : [])];
  // Giảm theo app: thu ngân gõ số giảm app báo (Grab gộp nhiều chương trình, không tạo sẵn được). Không quá phần còn lại của đơn
  const appoff = o.app && Number.isInteger(o.appoff) && o.appoff > 0 ? Math.min(o.appoff, all - flat - (best?.off || 0)) : 0;
  if (appoff > 0) cuts.push({ name: 'Giảm trên ' + (o.appName || 'app'), off: appoff });
  // Mã giảm giá (voucher) khách đưa: {code, kind: 'amt' | 'pct', v, cap, min}. Tính trên phần còn lại sau các giảm trên, một mã một đơn
  const vc = o.voucher, rest = all - flat - (best?.off || 0) - appoff;
  let vcOff = 0;
  if (vc && rest > 0 && all >= (vc.min || 0)) { vcOff = vc.kind === 'pct' ? Math.round((rest * vc.v) / 100) : vc.v; if (vc.kind === 'pct' && vc.cap) vcOff = Math.min(vcOff, vc.cap); vcOff = Math.min(vcOff, rest); if (vcOff > 0) cuts.push({ name: 'Mã ' + vc.code, off: vcOff }); else vcOff = 0; }
  if (!cuts.length) return null;
  return { id: best?.id || [...used.keys()][0], order: best?.id || '', name: cuts.map((c) => c.name).join(' + '), off: flat + (best?.off || 0) + appoff + vcOff, cuts: cuts.map(({ name, off }) => ({ name, off })) };
}
if (typeof module === 'object') module.exports = { bestPromo, soldIn, cutOff, webPromo, withWeb };
