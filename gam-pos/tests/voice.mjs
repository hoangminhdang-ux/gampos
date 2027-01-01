// Kiểm tra đọc món: câu đọc → món, size, số lượng. Chạy: node tests/voice.mjs
import fs from 'fs'; import assert from 'assert';
const src = fs.readFileSync(new URL('../public/gam.js', import.meta.url), 'utf8').match(/\/\* voice-parse \*\/([\s\S]*?)\/\* voice-end \*\//)[1], parse = new Function(src + 'return [voiceParse, voiceMerge, voiceAnswer]')(), [vParse, vMerge, vAnswer] = parse;
const ML = [{ id: 'm', name: 'M', price: 1 }, { id: 'l', name: 'L', price: 2 }], names = `Cà phê Sữa*|Cà phê sữa Dừa*|Cà phê Sữa Lắc*|Cà phê đá|Cà phê Muối|Cà phê Choco Bạc hà*|Bạc Xỉu|"Almondica"|"Almondica" - Latte|Almond Latte|Almond Latte (Ro)|Cafe Sữa (Ro)*|Cafe Đá (Ro)|Cafe Muối (Ro)|Bạc Xỉu (Ro)|Cà phê sữa Premium|Bạc Xỉu Premium|Cappuccino|Americano|Espresso|Latte|Oat Milk - Latte|Oat Milk - Cafe Sữa hạt|Coldbrew Y*|Coldbrew Y Chai|Cold Brew Tắc|Cold Brew Chanh Vàng|Cold Brew Ổi hồng|Hồng Trà Tắc|Hồng Trà Chanh Vàng|Hồng Trà Kem Muối|Ổi Hồng Chanh Vàng|Trà Oolong Ổi Hồng.|Trà Oolong Nhãn|Trà Oolong Táo|Trà Sen Nhãn|Trà Sen Vàng|Trà Lài Nhãn|Trà sữa Lài|Trà Sữa Lài - Nóng|Trà Sữa Truyền thống|Trà sữa Oolong gạo rang|Trà Sữa Sen|Matcha Latte|Matcha Latte (Sữa hạt)|Matcha Macchiato|Coco Matcha|Ép Thơm Hạt Đác|Lài Đác Thơm|Nước Cam Mật Ong|Chanh Vàng Mật ong|Bánh Wasan Chocolate|Bánh Wasan Cheese|Pateso Thịt|Cơm Gà Sốt Tiêu Đen|Nước Suối|Cà phê hạt rang GAM (250gr)`.split('|');
const items = names.map((n, i) => ({ id: n, name: n.replace('*', ''), price: 1, sizes: n.endsWith('*') ? ML : [], rank: i, tops: [{ id: 't', name: 'Thêm shot', price: 1 }, { id: 'c', name: 'Kem muối', price: 1 }] }));
const say = (t) => { const r = vParse(t, items); return r.rows.map((x) => `${x.qty} ${x.item.name}${x.size ? ':' + x.size.name : ''}${x.tops.length ? ' +' + x.tops.map((y) => y.name) : ''}${x.note ? ' [' + x.note + ']' : ''}`).join('; ') + (r.miss.length ? ' ?' + r.miss.join(',') : ''); };
const T = [
  ['hai cà phê sữa một bạc xỉu', '2 Cà phê Sữa:M; 1 Bạc Xỉu'], ['Cho anh 2 ly cà phê sữa, 1 bạc xỉu ít đá nha', '2 Cà phê Sữa:M; 1 Bạc Xỉu [Ít đá]'],
  ['cà phê sữa 2 ly bạc xỉu 1 ly', '2 Cà phê Sữa:M; 1 Bạc Xỉu'], ['mười cà phê muối', '10 Cà phê Muối'], ['mười hai cà phê sữa đá', '12 Cà phê Sữa:M'],
  ['một cà phê sữa size L ít đường', '1 Cà phê Sữa:L [Ít ngọt]'], ['2 ly lớn cà phê sữa dừa', '2 Cà phê sữa Dừa:L'], ['hai cà phê đen ba cà phê đen đá', '2 Cà phê đá; 3 Cà phê đá'],
  ['một trà ô long nhãn hai hồng trà tắc', '1 Trà Oolong Nhãn; 2 Hồng Trà Tắc'], ['1 cold brew chanh vàng 1 ổi hồng chanh vàng', '1 Cold Brew Chanh Vàng; 1 Ổi Hồng Chanh Vàng'],
  ['3 latte 1 mát cha latte', '3 Latte; 1 Matcha Latte'], ['một cà phê sữa robusta', '1 Cafe Sữa (Ro):M'], ['dạ một trà sữa lài nóng', '1 Trà Sữa Lài - Nóng'], ['bạc xỉu nóng', '1 Bạc Xỉu [Nóng]'],
  ['cho em trà đào', ' ?trà đào'], ['1 matcha machiato và 2 nước suối', '1 Matcha Macchiato; 2 Nước Suối'], ['cà phê sữa, hai bạc xỉu', '1 Cà phê Sữa:M; 2 Bạc Xỉu'], ['năm bánh wasan sô cô la', '5 Bánh Wasan Chocolate'],
  ['hai hồng trà chanh vàng thêm kem muối', '2 Hồng Trà Chanh Vàng +Kem muối'], ['two latte one salt coffee no sugar', '2 Latte; 1 Cà phê Muối [Không đường]'], ['một cà phê sữa không đường hai cà phê sữa', '1 Cà phê Sữa:M [Không đường]; 2 Cà phê Sữa:M'], ['ba nước cam', '3 Nước Cam Mật Ong'], ['ba trà sen', '3 Trà Sen Nhãn'], ['', ''],
];
let bad = 0; for (const [t, want] of T) { const g = say(t); if (g !== want) { bad++; console.log('SAI', t, '\n  ra  ', g, '\n  cần ', want); } }
assert.equal(bad, 0); console.log(`Đọc món: ${T.length} câu đúng`);

// Nghe khách nói từng câu: nhắc lại không cộng dồn, đổi ý thì sửa, số đọc dở chờ câu sau
const talk = (...l) => { const got = []; let carry = null; const odd = []; for (const t of l) { const r = vParse((carry ? carry + ' ' : '') + t, items, got.at(-1)?.item), m = vMerge(got, r); carry = m.carry; odd.push(...r.odd); } return got.map((x) => `${x.qty} ${x.item.name}${x.size ? ':' + x.size.name : ''}${x.tops.length ? ' +' + x.tops.map((y) => y.name) : ''}${x.note ? ' [' + x.note + ']' : ''}`).join('; ') + (odd.length ? ' ?' + odd.join(',') : ''); };
const C = [
  [['chị ơi cho em hai ly cà phê sữa', 'dạ hai cà phê sữa', 'với một bạc xỉu'], '2 Cà phê Sữa:M; 1 Bạc Xỉu'], [['một cà phê sữa', 'size lớn nha', 'ít đá'], '1 Cà phê Sữa:L [Ít đá]'],
  [['hai', 'cà phê muối'], '2 Cà phê Muối'], [['cà phê muối', 'mấy ly ạ', 'hai ly'], '2 Cà phê Muối'], [['hai bạc xỉu một latte', 'à thôi bỏ latte'], '2 Bạc Xỉu'], [['hai bạc xỉu', 'đổi bạc xỉu thành latte'], '2 Latte'],
  [['một latte', 'anh có lấy bánh wasan cheese không ạ', 'không em'], '1 Latte'], [['hai latte', 'của mình một trăm nghìn ạ', '110 nghìn nha'], '2 Latte'], [['một latte', 'thêm một latte nữa'], '1 Latte; 1 Latte'],
  [['một cà phê sữa', 'à hai cà phê sữa'], '2 Cà phê Sữa:M'], [['một cà phê sữa không đường một cà phê sữa'], '1 Cà phê Sữa:M [Không đường]; 1 Cà phê Sữa:M'], [['một trà đào', 'hôm nay trời nóng quá'], ' ?trà đào'], [['anh muốn uống gì', 'dạ cho anh coi menu'], ''],
  [['một ly espresso, một ly espresso, một ly espresso'], '1 Espresso'], [['một ly espresso', 'một ly espresso', 'một espresso nha'], '1 Espresso'], [['một latte thêm một latte nữa'], '1 Latte; 1 Latte'],
  [['một almond latte', 'roll'], '1 Almond Latte (Ro)'],
  [['một bạc xỉu ba', 'nước cam'], '1 Bạc Xỉu; 3 Nước Cam Mật Ong'], [['hai cà phê sữa', 'một ly size lớn'], '1 Cà phê Sữa:M; 1 Cà phê Sữa:L'],
];
bad = 0; for (const [l, want] of C) { const g = talk(...l); if (g !== want) { bad++; console.log('SAI', l.join(' / '), '\n  ra  ', g, '\n  cần ', want); } }
assert.equal(bad, 0); console.log(`Nghe khách: ${C.length} đoạn đúng`);

// User App: lệnh, tên, số điện thoại
const shp = fs.readFileSync(new URL('../shop/shop.js', import.meta.url), 'utf8').match(/\/\* say-parse \*\/([\s\S]*?)\/\* say-end \*\//)[1], [sayParse, sayPhone] = new Function(shp + 'return [sayParse, sayPhone]')();
const S = [
  ['order đi', 0, 'go'], ['cho tôi 2 cà phê sữa rồi order luôn nha', 0, 'go | cho tôi 2 cà phê sữa rồi'], ['order 2 cà phê sữa', 0, '| order 2 cà phê sữa'], ['đặt món', 1, 'go'], ['Đúng rồi', 1, 'ok'],
  ['mình tên là Minh số điện thoại 0901 234 567', 1, 'name=Minh digits=0901234567'], ['anh là minh đặng', 0, 'name=Minh Đặng'], ['Minh', 1, 'name=Minh'], ['không chín không một hai ba bốn năm sáu bảy', 1, 'digits=0901234567'], ['không chín không', 1, 'digits=090'],
  ['trả bằng chuyển khoản', 0, 'transfer'], ['thanh toán tiền mặt mang đi nha', 0, 'takeaway cash | nha'], ['2 latte mang đi', 0, 'takeaway | 2 latte'], ['uống tại quán', 1, 'dine_in'], ['my name is John', 1, 'name=John'], ['hai bạc xỉu ba latte', 0, '| hai bạc xỉu ba latte'], ['tôi tên Lan, 0912345678, chuyển khoản, order đi', 0, 'transfer go name=Lan digits=0912345678'], ['đúng chưa', 1, '| đúng chưa'],
];
bad = 0; for (const [t, ask, want] of S) { const o = sayParse(t, !!ask), g = ([o.way, o.pay, o.go && 'go', o.ok && 'ok', o.name && 'name=' + o.name, o.digits && 'digits=' + o.digits].filter(Boolean).join(' ') + (o.rest ? ' | ' + o.rest : '')).trim(); if (g !== want) { bad++; console.log('SAI', t, '\n  ra  ', g, '\n  cần ', want); } }
assert.equal([['', '090'], ['090', '123'], ['090123', '4567']].reduce((h, [, d]) => sayPhone(h, d), ''), '0901234567'); assert.equal(sayPhone('0901234567', '0912345678'), '0912345678'); assert.equal(bad, 0); console.log(`Lệnh nói: ${S.length} câu đúng`);

// Hỏi lại: chỉ hỏi khi có món khác khớp ngang nhau; khách trả lời chữ riêng của món
const op = ['Trà Sen Nhãn', 'Trà Sen Vàng', 'Trà Sữa Sen'].map((n) => items.find((i) => i.name === n)), A = [['trà sen vàng', 'Trà Sen Vàng'], ['vàng', 'Trà Sen Vàng'], ['dạ lấy nhãn nha', 'Trà Sen Nhãn'], ['đúng rồi', 'Trà Sen Nhãn'], ['cái thứ hai', 'Trà Sen Vàng'], ['trà sen', null], ['hai bạc xỉu', null], ['vàng thêm một latte', 'Trà Sen Vàng|thêm một latte'], ['trà sữa sen', 'Trà Sữa Sen'], ['không phải', null]];
for (const [t, want] of A) { const a = vAnswer(t, op); assert.equal(a ? a.item.name + (a.rest ? '|' + a.rest : '') : null, want, t); }
assert.equal(vParse('ba nước cam', items).rows[0].sure, true); assert.equal(vParse('một bạc xỉu', items).rows[0].sure, true); assert.equal(vParse('ba trà sen', items).rows[0].sure, false); console.log(`Hỏi lại: ${A.length} câu trả lời đúng`);

// Tên tiếng Anh nghe thành chữ Việt
items.push({ id: 'rom', name: 'Romandica (Ro)', price: 1, sizes: [], rank: 90, tops: [] }, { id: 'oc', name: 'Oat Milk - Cappuccino', price: 1, sizes: [], rank: 91, tops: [] });
const E = [
  ['một ca phu chi nô', '1 Cappuccino'], ['hai cáp pu chi nô', '2 Cappuccino'], ['1 cà phê chi nô', '1 Cappuccino'], ['một capuchino', '1 Cappuccino'], ['hai ca bu chi nô', '2 Cappuccino'], ['một cắp bu chi nô', '1 Cappuccino'],
  ['một an mần lát tê', '1 Almond Latte'], ['một ao mon la tê', '1 Almond Latte'], ['hai almond latte', '2 Almond Latte'], ['một amon latte', '1 Almond Latte'], ['một ăn món latte', '1 Almond Latte'], ['một ormond latte', '1 Almond Latte'], ['2 an mơn lát te', '2 Almond Latte'], ['một anh mon latte', '1 Almond Latte'],
  ['một lát tê', '1 Latte'], ['ba la tê', '3 Latte'], ['một mát cha lát tê', '1 Matcha Latte'], ['một mát tra latte', '1 Matcha Latte'], ['một cô cô mát cha', '1 Coco Matcha'], ['một mát cha ma ki a tô', '1 Matcha Macchiato'],
  ['hai a mê ri ca nô', '2 Americano'], ['một ét prét sô', '1 Espresso'], ['một expresso', '1 Espresso'], ['một côn bờ ru tắc', '1 Cold Brew Tắc'], ['một con blue chanh vàng', '1 Cold Brew Chanh Vàng'], ['một cold blue ổi hồng', '1 Cold Brew Ổi hồng'],
  ['một ốt miu lát tê', '1 Oat Milk - Latte'], ['một oat milk ca pu chi nô', '1 Oat Milk - Cappuccino'], ['một cà phê sô cô la bạc hà', '1 Cà phê Choco Bạc hà:M'], ['một a mon đi ca', '1 "Almondica"'], ['một rô man đi ca', '1 Romandica (Ro)'], ['một bánh oa san phô mai', '1 Bánh Wasan Cheese'],
  ['một almond latte roll', '1 Almond Latte (Ro)'], ['hai bạc xỉu rose ít đá', '2 Bạc Xỉu (Ro) [Ít đá]'], ['cà phê sữa rô bu sta', '1 Cafe Sữa (Ro):M'], ['một bạc xỉu row một latte', '1 Bạc Xỉu (Ro); 1 Latte'], ['một bạc xỉu rồi một latte', '1 Bạc Xỉu; 1 Latte'],
  ['Một Kap nóng', '1 Cappuccino [Nóng]'], ['cho một ta pochino', '1 Cappuccino'], ['Cho một Cappuc nắm.', '1 Cappuccino [Nóng]'], ['Trong một Cappu nắm,', '1 Cappuccino [Nóng]'],
  // câu tiếng Việt thường không được nhận nhầm
  ['cho cô hai cà phê sữa', '2 Cà phê Sữa:M'], ['cho chị một trà lài nhãn', '1 Trà Lài Nhãn'], ['lấy cho em một bạc xỉu', '1 Bạc Xỉu'], ['hai cà phê muối một cà phê đá', '2 Cà phê Muối; 1 Cà phê đá'], ['mình uống tại quán', ''], ['anh muốn coi menu chút', ''], ['một cà phê sữa lắc', '1 Cà phê Sữa Lắc:M'],
];
bad = 0; for (const [t, want] of E) { const g = say(t); if (g !== want) { bad++; console.log('SAI', t, '\n  ra  ', g, '\n  cần ', want); } } assert.equal(bad, 0); console.log(`Tên tiếng Anh: ${E.length} câu đúng`);

// Lựa chọn của món theo menu GAM: nóng, đá, ngọt, topping, sữa hạt
{
  const G = (g, ...l) => l.map((n) => ({ id: n, name: n, price: 0, g })), cf = [...G('', 'Extra Cafe', 'Ít Cà Phê', 'Nhiều sữa', 'Không kem', 'Bánh Wasan Cheese'), ...G('ng', 'Không đường', 'Ít Ngọt', 'Ngọt nhiều'), ...G('nd', 'Nóng', 'Ít Đá', 'Không Đá', 'Đá riêng')], tr = [...G('', 'Hạt Đác', 'Trân Châu Trắng'), ...cf.slice(5)], mt = [...G('', 'Extra Matcha Latte'), ...tr];
  const M = (n, tops, sizes = []) => ({ id: n, name: n, price: 1, sizes, rank: 0, tops }), menu = [M('Cappuccino', cf), M('Oat Milk - Cappuccino', cf), M('Latte', cf), M('Oat Milk - Latte', cf), M('Cà phê Sữa', cf, ML), M('Oat Milk - Cafe Sữa hạt', cf), M('Cafe Sữa (Ro)', cf, ML), M('Bạc Xỉu', cf), M('Bạc Xỉu (Ro)', cf), M('Americano', cf), M('Cà phê đá', cf), M('Cà phê Muối', cf), M('Matcha Latte', mt), M('Matcha Latte (Sữa hạt)', mt), M('Trà Sen Nhãn', tr), M('Hồng Trà Tắc', tr), M('Ép Thơm Hạt Đác', tr), M('Lài Đác Thơm', tr), M('Cà phê hạt rang GAM (250gr)', []), M('Bánh Wasan Cheese', []), M('Coldbrew Y', cf)];
  const go = (...l) => { const got = [], odd = []; let carry = null; for (const t of l) { const r = vParse((carry ? carry + ' ' : '') + t, menu, got.at(-1)?.item); carry = vMerge(got, r).carry; odd.push(...r.odd); } return got.map((x) => `${x.qty} ${x.item.name}${x.size ? ':' + x.size.name : ''}${x.tops.length ? ' +' + x.tops.map((y) => y.name) : ''}${x.note ? ' [' + x.note + ']' : ''}`).join('; ') + (odd.length ? ' ?' + odd : ''); };
  const O = [
    [['một capu nóng'], '1 Cappuccino +Nóng'], [['một capu nóng đổi sữa hạt'], '1 Oat Milk - Cappuccino +Nóng'], [['một capu nóng oatmeal'], '1 Oat Milk - Cappuccino +Nóng'], [['hai cáp pu', 'nóng nha', 'đổi sữa yến mạch'], '2 Oat Milk - Cappuccino +Nóng'], [['một ca pu sữa yến mạch ít ngọt'], '1 Oat Milk - Cappuccino +Ít Ngọt'],
    [['một latte ốt miu'], '1 Oat Milk - Latte'], [['một cà phê sữa hạt'], '1 Oat Milk - Cafe Sữa hạt'], [['một cà phê sữa size L đổi qua sữa hạt'], '1 Oat Milk - Cafe Sữa hạt'], [['một matcha latte sữa hạt'], '1 Matcha Latte (Sữa hạt)'], [['một matcha latte nóng đổi sữa hạt'], '1 Matcha Latte (Sữa hạt) +Nóng'], [['một sữa hạt capu'], '1 Oat Milk - Cappuccino'],
    [['một bạc xỉu nóng robusta'], '1 Bạc Xỉu (Ro) +Nóng'], [['một bạc xỉu sữa hạt'], '1 Bạc Xỉu ?Bạc Xỉu sữa hạt'], [['hai trà sen nhãn ít đá thêm hạt đác thêm trân châu'], '2 Trà Sen Nhãn +Ít Đá,Hạt Đác,Trân Châu Trắng'], [['một latte thêm shot không đường'], '1 Latte +Extra Cafe,Không đường'], [['một matcha latte thêm matcha'], '1 Matcha Latte +Extra Matcha Latte'],
    [['một latte nóng', 'à ít đá'], '1 Latte +Ít Đá'], [['một cà phê sữa nhiều sữa ít cà phê'], '1 Cà phê Sữa:M +Nhiều sữa,Ít Cà Phê'], [['một cà phê muối không kem đậm'], '1 Cà phê Muối +Không kem [Đậm]'], [['một latte', 'thêm cà phê sữa'], '1 Latte; 1 Cà phê Sữa:M'], [['một nóng latte'], '1 Latte +Nóng'], [['một ép thơm hạt đác'], '1 Ép Thơm Hạt Đác'], [['hai latte một bánh wasan cheese'], '2 Latte; 1 Bánh Wasan Cheese'], [['một ame đá riêng'], '1 Americano +Đá riêng'], [['một capu trân châu'], '1 Cappuccino ?Cappuccino trân châu trắng'], [['một cà phê đá', 'không đường'], '1 Cà phê đá +Không đường'], [['một cà phê sữa đá ít ngọt'], '1 Cà phê Sữa:M +Ít Ngọt'],
  ];
  bad = 0; for (const [l, want] of O) { const g = go(...l); if (g !== want) { bad++; console.log('SAI', l.join(' / '), '\n  ra  ', g, '\n  cần ', want); } } assert.equal(bad, 0); console.log(`Lựa chọn của món: ${O.length} câu đúng`);
}

// Cách gọi dạy trong Admin
{ const alias = new Function(src + 'return voiceAlias')(), it = items.map((i) => ({ ...i, says: i.name === 'Cappuccino' ? ['ngày', 'cáp bông'] : i.name === 'Almond Latte' ? ['hôm nay lát tê'] : [] })), g = (t) => vParse(t, it).rows.map((r) => `${r.qty} ${r.item.name}`).join('; ');
  const Y = [['cho 1 ngày', '1 Cappuccino'], ['hai cap bong nóng một bạc xỉu', '2 Cappuccino; 1 Bạc Xỉu'], ['ba hôm nay lát tê, một ngày', '3 Almond Latte; 1 Cappuccino'], ['hai latte', '2 Latte']]; for (const [t, w] of Y) assert.equal(g(t), w, t);
  const Z = [['một ly ô môn lát tê ít đá nha', 'ô môn lát tê'], ['Cho 1 ngày', 'ngày'], ['cho anh hai cáp bông nắm', 'cáp bông'], ['cà phê sữa size L không đường', 'cà phê sữa']]; for (const [t, w] of Z) assert.equal(alias(t), w, t); console.log(`Dạy cách gọi: ${Y.length + Z.length} câu đúng`);
  const tp = it.map((i) => ({ ...i, tops: [...(i.tops || []), { id: 'zs', name: 'Pateso', price: 34000, says: ['bánh sừng bò', 'croissant'] }, { id: 'zn', name: 'Ngọt đậm', price: 0, says: ['ngọt khé'] }] })), q = (...l) => { const got = []; let c = null; for (const t of l) { const r = vParse((c ? c + ' ' : '') + t, tp, got.at(-1)?.item); c = vMerge(got, r).carry; } return got.map((r) => `${r.qty} ${r.item.name}${r.tops.map((x) => ' +' + x.name).join('')}`).join('; '); };
  assert.equal(q('một ly cà phê đá ngọt khé thêm cái bánh sừng bò một latte'), '1 Cà phê đá +Ngọt đậm +Pateso; 1 Latte'); assert.equal(q('một latte', 'thêm croissant nha'), '1 Latte +Pateso'); console.log('Dạy topping: đúng'); }
