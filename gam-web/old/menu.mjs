// Chỉ trả những gì khách được xem: tên, giá, size, nơi bán. Không có doanh thu, khuyến mãi nội bộ hay tài khoản.
const HIDE = /\((?:[^)]*\b(?:grab|spf)\b[^)]*)\)|^Dịch vụ thuê/i;
export const SQL = [
  'SELECT id, name FROM cats WHERE gone = 0 ORDER BY pos, name',
  "SELECT cat, name, price, sizes, sold FROM items WHERE gone = 0 AND price > 0 AND unit = '' ORDER BY pos, name",
  'SELECT id, name FROM stores WHERE active = 1 ORDER BY pos',
];
export function shape(cats, items, stores) {
  const st = Object.fromEntries(stores.map((s) => [s.id, s.name]));
  return cats.map((c) => ({
    n: c.name,
    i: items.filter((i) => i.cat === c.id && !HIDE.test(i.name)).map((i) => {
      const sold = JSON.parse(i.sold || '{}'), at = Object.keys(sold).map((k) => st[k]).filter(Boolean);
      const o = { n: i.name.replace(/\s*\(Ro\)$/, '').replace(/"/g, '').replace(' - Latte', ' Latte'), p: JSON.parse(i.sizes || '[]').map((s) => [s.name, s.price]) };
      if (o.p.length < 2) o.p = [['', i.price]];
      if (at.length && at.length < stores.length) o.at = at;
      if (at.length && Object.values(sold).every((v) => v.length === 1 && v[0] === 'dine_in')) o.here = 1;
      return o;
    }),
  })).filter((c) => c.i.length);
}
