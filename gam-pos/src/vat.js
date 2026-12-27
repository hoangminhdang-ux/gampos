// VAT đã gồm trong giá: chia tổng tiền khách trả theo mức thuế của từng dòng (theo tỷ lệ tiền dòng). Trả { vat, json: { "8": [tiền gồm thuế, tiền thuế] } }
export const vatRate = (plan, day) => { let r = 0; for (const p of plan) if (p.from <= day) r = p.rate; return r; };
export function vatSplit(lines, total, catVat, plan, day) {
  const by = {}, gross = lines.reduce((n, l) => n + (l.sum || 0), 0) || 1;
  for (const l of lines) { const c = catVat.get(l.cat) || '', r = c === 'none' ? 'none' : c ? Number(c) : vatRate(plan, day); by[r] = (by[r] || 0) + (l.sum || 0); }
  const json = {}; let vat = 0, left = total; const keys = Object.keys(by);
  keys.forEach((r, i) => { const g = i === keys.length - 1 ? left : Math.round((total * by[r]) / gross); left -= g; const t = r === 'none' ? 0 : Math.round((g * Number(r)) / (100 + Number(r))); json[r] = [g, t]; vat += t; });
  return { vat, json };
}
