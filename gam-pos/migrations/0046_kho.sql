-- Kho tự động theo bộ tài liệu GAM 20/12/2026. Sổ kho chỉ ghi thêm: tồn = tổng các dòng, sai thì ghi dòng đảo

-- Mã hàng (chuỗi, giữ số 0) và cờ đã có giá. Loại: food (N), own (P, GAM tự làm, có tồn riêng), resale (H), pack (D), prep (đồ pha sẵn, bung về nguyên liệu gốc)
ALTER TABLE ings ADD COLUMN code TEXT NOT NULL DEFAULT '';
ALTER TABLE ings ADD COLUMN priced INTEGER NOT NULL DEFAULT 0;
CREATE UNIQUE INDEX ings_code ON ings (code) WHERE code <> '';
UPDATE ings SET priced = 1 WHERE cost > 0 AND kind <> 'prep';

-- Quy đổi: 1 unit = factor đơn vị kho. Đơn vị kho của mã nằm ở ings.unit
CREATE TABLE ing_units (ing TEXT NOT NULL, unit TEXT NOT NULL, factor REAL NOT NULL, PRIMARY KEY (ing, unit));
INSERT INTO ing_units (ing, unit, factor) SELECT id, pack_name, pack FROM ings WHERE pack_name <> '' AND pack_name <> unit AND pack > 0;

-- Giá theo đơn vị kho, mỗi lần đổi là một dòng mới có giờ hiệu lực. ings.cost giữ giá đang hiệu lực để màn hình đọc nhanh
CREATE TABLE ing_prices (id INTEGER PRIMARY KEY AUTOINCREMENT, ing TEXT NOT NULL, price REAL NOT NULL, from_at INTEGER NOT NULL, in_price REAL, in_unit TEXT NOT NULL DEFAULT '', by TEXT NOT NULL DEFAULT '', at INTEGER NOT NULL, note TEXT NOT NULL DEFAULT '');
CREATE INDEX ing_prices_ing ON ing_prices (ing, from_at);
INSERT INTO ing_prices (ing, price, from_at, in_price, in_unit, by, at) SELECT id, cost, 0, cost * pack, pack_name, 'nhập ban đầu', 0 FROM ings WHERE priced = 1;

-- Công thức có phiên bản. part: ing (nguyên liệu) | pack (bao bì). size: id size, '' = mọi size. temp: hot | iced | '' = mọi loại. otype: dine_in | takeaway | delivery | '' (chỉ cho bao bì)
-- st: draft | active. Bản active có hiệu lực [from_at, to_at). empty = 1: đã xác nhận không dùng gì
CREATE TABLE rsets (id TEXT PRIMARY KEY, owner TEXT NOT NULL, part TEXT NOT NULL, size TEXT NOT NULL DEFAULT '', temp TEXT NOT NULL DEFAULT '', otype TEXT NOT NULL DEFAULT '', st TEXT NOT NULL DEFAULT 'draft', from_at INTEGER, to_at INTEGER, empty INTEGER NOT NULL DEFAULT 0, by TEXT NOT NULL DEFAULT '', at INTEGER NOT NULL DEFAULT 0, ok_by TEXT NOT NULL DEFAULT '');
CREATE INDEX rsets_owner ON rsets (owner, part, st);
-- qty theo đơn vị kho (để nguyên số lẻ); in_qty + in_unit là số người nhập gõ
CREATE TABLE rlines (rset TEXT NOT NULL, ing TEXT NOT NULL, qty REAL NOT NULL, in_qty REAL NOT NULL, in_unit TEXT NOT NULL, pos INTEGER NOT NULL DEFAULT 0, PRIMARY KEY (rset, ing));

-- Chuyển công thức đang có: tách nguyên liệu và bao bì. Bao bì cũ tính cho mọi ly nên đặt cho mang đi (giao hàng dùng theo mang đi); tại chỗ xác nhận không dùng bao bì (GAM chốt #4)
INSERT INTO rsets (id, owner, part, size, temp, otype, st, from_at, by, at)
  SELECT lower(hex(randomblob(10))), r.owner, CASE WHEN i.kind = 'pack' THEN 'pack' ELSE 'ing' END p, r.size, '', CASE WHEN i.kind = 'pack' THEN 'takeaway' ELSE '' END, 'active', 0, 'nhập ban đầu', 0
  FROM recipes r JOIN ings i ON i.id = r.ing GROUP BY r.owner, p, r.size;
INSERT INTO rlines (rset, ing, qty, in_qty, in_unit, pos)
  SELECT s.id, r.ing, r.qty, r.qty, i.unit, 0 FROM recipes r JOIN ings i ON i.id = r.ing JOIN rsets s ON s.owner = r.owner AND s.size = r.size AND s.part = CASE WHEN i.kind = 'pack' THEN 'pack' ELSE 'ing' END;
INSERT INTO rsets (id, owner, part, size, temp, otype, st, from_at, empty, by, at)
  SELECT lower(hex(randomblob(10))), owner, 'pack', size, '', 'dine_in', 'active', 0, 1, 'nhập ban đầu', 0 FROM rsets WHERE part = 'pack' AND otype = 'takeaway';

-- Tác dụng của từng option: none (không ảnh hưởng kho) | add (cộng công thức của option) | temp (val = hot/iced) | item (val = id món bán kèm)
-- Option chưa có dòng ở đây = chưa khai báo: bán vẫn được, nhưng hiện cảnh báo
CREATE TABLE opt_fx (opt TEXT PRIMARY KEY, fx TEXT NOT NULL, val TEXT NOT NULL DEFAULT '', by TEXT NOT NULL DEFAULT '', at INTEGER NOT NULL DEFAULT 0);
INSERT OR IGNORE INTO opt_fx (opt, fx) SELECT DISTINCT owner, 'add' FROM recipes WHERE owner IN (SELECT json_extract(l.value, '$.id') FROM tops t, json_each(t.list) l);
INSERT OR IGNORE INTO opt_fx (opt, fx, val) SELECT json_extract(l.value, '$.id'), 'temp', 'hot' FROM tops t, json_each(t.list) l WHERE lower(json_extract(l.value, '$.name')) = 'nóng';
INSERT OR IGNORE INTO opt_fx (opt, fx, val) SELECT json_extract(l.value, '$.id'), 'item', i.id FROM tops t, json_each(t.list) l JOIN items i ON lower(i.name) = lower(json_extract(l.value, '$.name'));
INSERT OR IGNORE INTO opt_fx (opt, fx) SELECT json_extract(l.value, '$.id'), 'none' FROM tops t, json_each(t.list) l WHERE t.name IN ('Nóng/Đá', 'Độ ngọt', 'Khác');

-- Sổ kho. k duy nhất để chạy lại không trừ hai lần. at = giờ thật (bán, nhận, đếm); made = giờ hệ thống ghi
-- kind: SALE PURCHASE TRANSFER_IN TRANSFER_OUT PRODUCE_IN PRODUCE_OUT WASTE TEST INTERNAL COUNT_ADJUST OPENING
-- cost = giá một đơn vị kho có hiệu lực tại at, trống nếu chưa có giá. src: order | switch | void | buy | move | count | waste
CREATE TABLE ledger (id INTEGER PRIMARY KEY AUTOINCREMENT, k TEXT NOT NULL UNIQUE, at INTEGER NOT NULL, made INTEGER NOT NULL, store TEXT NOT NULL, ing TEXT NOT NULL, qty REAL NOT NULL, cost REAL, kind TEXT NOT NULL, src TEXT NOT NULL DEFAULT '', src_id TEXT NOT NULL DEFAULT '', line INTEGER, rset TEXT NOT NULL DEFAULT '', rev TEXT NOT NULL DEFAULT '', by TEXT NOT NULL DEFAULT '', note TEXT NOT NULL DEFAULT '');
CREATE INDEX ledger_bal ON ledger (store, ing, at);
CREATE INDEX ledger_src ON ledger (src_id);
CREATE INDEX ledger_at ON ledger (at);

-- Giá vốn từng dòng món, chép lúc bán. st: ok | missing_recipe | missing_price. miss: danh sách thứ còn thiếu
CREATE TABLE sale_costs (oid TEXT NOT NULL, line INTEGER NOT NULL, ing_cost REAL NOT NULL DEFAULT 0, pack_cost REAL NOT NULL DEFAULT 0, st TEXT NOT NULL, miss TEXT NOT NULL DEFAULT '', PRIMARY KEY (oid, line));

-- Bill: đã ghi kho chưa; hủy có lý do; thu ngân đánh dấu chờ hủy; nhật ký sửa hình thức thanh toán
ALTER TABLE orders ADD COLUMN stocked INTEGER;
ALTER TABLE orders ADD COLUMN void_kind TEXT;
ALTER TABLE orders ADD COLUMN void_for TEXT;
ALTER TABLE orders ADD COLUMN wait_at INTEGER;
ALTER TABLE orders ADD COLUMN wait_by TEXT;
ALTER TABLE orders ADD COLUMN wait_for TEXT;
CREATE INDEX orders_stock ON orders (received) WHERE stocked IS NULL;
CREATE INDEX orders_wait ON orders (wait_at) WHERE wait_at IS NOT NULL AND refund_at IS NULL;
CREATE TABLE pay_log (id INTEGER PRIMARY KEY AUTOINCREMENT, oid TEXT NOT NULL, day TEXT NOT NULL, from_mode TEXT NOT NULL, to_mode TEXT NOT NULL, by TEXT NOT NULL, at INTEGER NOT NULL, note TEXT NOT NULL DEFAULT '');
CREATE INDEX pay_log_oid ON pay_log (oid);

-- Kiểm kê: một phiếu đếm, nhiều dòng. raw = chuỗi gốc ("20 + 0,5"), qty = đã quy đổi (trống = chưa đếm), book = sổ tại counted_at. Duyệt mới ghi COUNT_ADJUST
CREATE TABLE counts (id TEXT PRIMARY KEY, store TEXT NOT NULL, at INTEGER NOT NULL, scope TEXT NOT NULL DEFAULT 'daily', st TEXT NOT NULL DEFAULT 'open', by TEXT NOT NULL, made INTEGER NOT NULL, note TEXT NOT NULL DEFAULT '');
CREATE INDEX counts_store ON counts (store, at);
CREATE TABLE count_lines (cid TEXT NOT NULL, ing TEXT NOT NULL, raw TEXT NOT NULL DEFAULT '', qty REAL, book REAL, ok INTEGER NOT NULL DEFAULT 0, ok_by TEXT NOT NULL DEFAULT '', PRIMARY KEY (cid, ing));

-- Sổ kho bắt đầu từ lúc chạy bản này: bill trước đó không trừ lùi
INSERT OR IGNORE INTO settings (k, v) VALUES ('ledger_from', CAST(CAST(strftime('%s', 'now') AS INTEGER) * 1000 AS TEXT));

-- Quyền kho ban đầu (đề xuất trong file 05 mục 9, GAM tự tick lại trên admin). Kế toán = quản lý kho cao nhất
UPDATE roles SET perms = (SELECT json_group_array(value) FROM (SELECT value FROM json_each(roles.perms) UNION SELECT value FROM json_each('["stock","cost","price","recipe","catalog","count","count_book","loss","adjust","purchase","receive","transfer_fix","waste","togo","void_mark","pay_fix","void","period"]'))) WHERE id = 'accounting';
UPDATE roles SET perms = (SELECT json_group_array(value) FROM (SELECT value FROM json_each(roles.perms) UNION SELECT value FROM json_each('["stock","purchase"]'))) WHERE id = 'purchasing';
UPDATE roles SET perms = (SELECT json_group_array(value) FROM (SELECT value FROM json_each(roles.perms) UNION SELECT value FROM json_each('["count","receive","waste","togo","void_mark"]'))) WHERE id IN ('cashier', 'store');
