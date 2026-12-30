// Tự sinh bởi hub/schema.py, đừng sửa tay
export const BASE = 36;
export const SCHEMA = [
"CREATE TABLE settings (k TEXT PRIMARY KEY, v TEXT NOT NULL)",
"CREATE TABLE users (id TEXT PRIMARY KEY, name TEXT NOT NULL, role TEXT NOT NULL, pin TEXT NOT NULL, active INTEGER NOT NULL DEFAULT 1, ver INTEGER NOT NULL DEFAULT 1, pay_type TEXT NOT NULL DEFAULT 'hour', pay INTEGER NOT NULL DEFAULT 0, store TEXT NOT NULL DEFAULT '', title TEXT NOT NULL DEFAULT '', since TEXT NOT NULL DEFAULT '', company TEXT NOT NULL DEFAULT '')",
"CREATE TABLE cats (id TEXT PRIMARY KEY, name TEXT NOT NULL, pos INTEGER NOT NULL DEFAULT 0, gone INTEGER NOT NULL DEFAULT 0, tem INTEGER NOT NULL DEFAULT 1)",
"CREATE TABLE items (id TEXT PRIMARY KEY, cat TEXT NOT NULL, name TEXT NOT NULL, price INTEGER NOT NULL, sizes TEXT NOT NULL DEFAULT '[]', tops TEXT NOT NULL DEFAULT '[]', sale INTEGER NOT NULL DEFAULT 1, pos INTEGER NOT NULL DEFAULT 0, gone INTEGER NOT NULL DEFAULT 0, sold TEXT NOT NULL DEFAULT '{}', unit TEXT NOT NULL DEFAULT '', pic INTEGER NOT NULL DEFAULT 0)",
"CREATE TABLE tops (id TEXT PRIMARY KEY, name TEXT NOT NULL, one INTEGER NOT NULL DEFAULT 0, list TEXT NOT NULL, gone INTEGER NOT NULL DEFAULT 0)",
"CREATE TABLE jobs (id TEXT PRIMARY KEY, created INTEGER NOT NULL, sent INTEGER NOT NULL DEFAULT 0, body TEXT NOT NULL, store TEXT NOT NULL DEFAULT '', kind TEXT NOT NULL DEFAULT '')",
"CREATE TABLE tries (k TEXT PRIMARY KEY, n INTEGER NOT NULL, until INTEGER NOT NULL)",
"CREATE TABLE promos (id TEXT PRIMARY KEY, name TEXT NOT NULL, data TEXT NOT NULL, gone INTEGER NOT NULL DEFAULT 0)",
"CREATE TABLE roles (id TEXT PRIMARY KEY, name TEXT NOT NULL, perms TEXT NOT NULL, pay_type TEXT NOT NULL DEFAULT 'hour', pay_trial INTEGER NOT NULL DEFAULT 0, pay_official INTEGER NOT NULL DEFAULT 0)",
"CREATE TABLE shifts (id TEXT PRIMARY KEY, name TEXT NOT NULL, t1 TEXT NOT NULL, t2 TEXT NOT NULL, gone INTEGER NOT NULL DEFAULT 0, store TEXT NOT NULL DEFAULT '', need INTEGER NOT NULL DEFAULT 2, icon TEXT NOT NULL DEFAULT 'sun')",
"CREATE TABLE clock (id TEXT PRIMARY KEY, uid TEXT NOT NULL, day TEXT NOT NULL, t_in INTEGER NOT NULL, t_out INTEGER, shift TEXT, t1 TEXT, t2 TEXT, ot INTEGER, rate INTEGER NOT NULL DEFAULT 100, note TEXT, edited TEXT, claim INTEGER, store TEXT NOT NULL DEFAULT '', photo_in INTEGER, photo_out INTEGER, ot_why TEXT, ot_by TEXT)",
"CREATE TABLE adj (id TEXT PRIMARY KEY, uid TEXT NOT NULL, month TEXT NOT NULL, amount INTEGER NOT NULL, why TEXT NOT NULL, by TEXT NOT NULL)",
"CREATE TABLE stores (id TEXT PRIMARY KEY, name TEXT NOT NULL, address TEXT NOT NULL DEFAULT '', phone TEXT NOT NULL DEFAULT '', active INTEGER NOT NULL DEFAULT 1, pos INTEGER NOT NULL DEFAULT 0, company TEXT NOT NULL DEFAULT '', printer INTEGER NOT NULL DEFAULT 0, paper TEXT NOT NULL DEFAULT '80', ticket INTEGER NOT NULL DEFAULT 1, drawer INTEGER NOT NULL DEFAULT 0, pkey TEXT NOT NULL DEFAULT '', seen INTEGER NOT NULL DEFAULT 0, perr TEXT NOT NULL DEFAULT '', channels TEXT NOT NULL DEFAULT '[]', open TEXT NOT NULL DEFAULT '', close TEXT NOT NULL DEFAULT '', same_max INTEGER NOT NULL DEFAULT 3, tprinter INTEGER NOT NULL DEFAULT 0, tpaper TEXT NOT NULL DEFAULT '58', tkey TEXT NOT NULL DEFAULT '', tseen INTEGER NOT NULL DEFAULT 0, tperr TEXT NOT NULL DEFAULT '', web INTEGER NOT NULL DEFAULT 0, wseen INTEGER NOT NULL DEFAULT 0, tlate INTEGER NOT NULL DEFAULT 1)",
"CREATE TABLE \"orders\" (\n  id TEXT PRIMARY KEY, day TEXT NOT NULL, no INTEGER NOT NULL, at INTEGER NOT NULL, received INTEGER NOT NULL,\n  uid TEXT NOT NULL, seller TEXT NOT NULL, type TEXT NOT NULL, mode TEXT NOT NULL, given INTEGER NOT NULL, total INTEGER NOT NULL,\n  memo TEXT, label TEXT, lines TEXT NOT NULL, fixed INTEGER NOT NULL DEFAULT 0,\n  refund_at INTEGER, refund_how TEXT, refund_why TEXT, refund_by TEXT,\n  app TEXT, app_id TEXT, discount INTEGER NOT NULL DEFAULT 0, promo TEXT, store TEXT NOT NULL DEFAULT '', ch TEXT NOT NULL DEFAULT '', ch_name TEXT NOT NULL DEFAULT '', client TEXT, tag TEXT NOT NULL DEFAULT '',\n  UNIQUE (day, store, no)\n)",
"CREATE TABLE companies (id TEXT PRIMARY KEY, name TEXT NOT NULL, bank_bin TEXT NOT NULL DEFAULT '', bank_acc TEXT NOT NULL DEFAULT '', bank_name TEXT NOT NULL DEFAULT '', pos INTEGER NOT NULL DEFAULT 0)",
"CREATE TABLE channels (id TEXT PRIMARY KEY, name TEXT NOT NULL, kind TEXT NOT NULL DEFAULT 'counter', pos INTEGER NOT NULL DEFAULT 0, gone INTEGER NOT NULL DEFAULT 0)",
"CREATE TABLE clients (id TEXT PRIMARY KEY, phone TEXT NOT NULL UNIQUE, name TEXT NOT NULL DEFAULT '', note TEXT NOT NULL DEFAULT '', find TEXT NOT NULL DEFAULT '', created INTEGER NOT NULL)",
"CREATE TABLE roster (uid TEXT NOT NULL, day TEXT NOT NULL, n INTEGER NOT NULL, store TEXT NOT NULL, shift TEXT NOT NULL DEFAULT '', t1 TEXT NOT NULL DEFAULT '', t2 TEXT NOT NULL DEFAULT '', PRIMARY KEY (uid, day, n))",
"CREATE TABLE marks (uid TEXT NOT NULL, day TEXT NOT NULL, code TEXT NOT NULL, PRIMARY KEY (uid, day))",
"CREATE TABLE holidays (day TEXT PRIMARY KEY, name TEXT NOT NULL)",
"CREATE TABLE old_items (store TEXT NOT NULL, day TEXT NOT NULL, till TEXT NOT NULL, kind TEXT NOT NULL, cat TEXT NOT NULL DEFAULT '', name TEXT NOT NULL, qty REAL NOT NULL, total INTEGER NOT NULL, off INTEGER NOT NULL DEFAULT 0, PRIMARY KEY (store, day, kind, cat, name))",
"CREATE TABLE shots (clock TEXT NOT NULL, kind TEXT NOT NULL, at INTEGER NOT NULL, img TEXT NOT NULL, small TEXT NOT NULL, PRIMARY KEY (clock, kind))",
"CREATE TABLE trash (id TEXT PRIMARY KEY, day TEXT NOT NULL, store TEXT NOT NULL, no INTEGER NOT NULL, total INTEGER NOT NULL, data TEXT NOT NULL, del_at INTEGER NOT NULL, del_by TEXT NOT NULL, del_uid TEXT NOT NULL, del_why TEXT NOT NULL)",
"CREATE TABLE wishes (uid TEXT NOT NULL, day TEXT NOT NULL, shift TEXT NOT NULL, at INTEGER NOT NULL, PRIMARY KEY (uid, day, shift))",
"CREATE TABLE leaves (uid TEXT NOT NULL, day TEXT NOT NULL, why TEXT NOT NULL, at INTEGER NOT NULL, status TEXT NOT NULL DEFAULT 'wait', code TEXT, by TEXT, done INTEGER, PRIMARY KEY (uid, day))",
"CREATE TABLE screens (store TEXT PRIMARY KEY, data TEXT NOT NULL, at INTEGER NOT NULL)",
"CREATE TABLE kitchen (id TEXT PRIMARY KEY, store TEXT NOT NULL, ticks TEXT NOT NULL DEFAULT '[]', done INTEGER, at INTEGER NOT NULL)",
"CREATE TABLE web_orders (\n  id TEXT PRIMARY KEY, store TEXT NOT NULL, day TEXT NOT NULL, no INTEGER NOT NULL, at INTEGER NOT NULL, ch TEXT NOT NULL,\n  name TEXT NOT NULL, phone TEXT NOT NULL DEFAULT '', lines TEXT NOT NULL, discount INTEGER NOT NULL DEFAULT 0, cuts TEXT NOT NULL DEFAULT '[]',\n  total INTEGER NOT NULL, memo TEXT NOT NULL, said INTEGER, st TEXT NOT NULL DEFAULT 'wait', why TEXT NOT NULL DEFAULT '', by TEXT NOT NULL DEFAULT '',\n  push TEXT -- địa chỉ để gửi thông báo tới điện thoại khách\n)",
"CREATE TABLE photos (item TEXT PRIMARY KEY, data TEXT NOT NULL)",
"CREATE TABLE made (id TEXT NOT NULL, line INTEGER NOT NULL, at INTEGER NOT NULL, PRIMARY KEY (id, line))",
"CREATE INDEX clock_day ON clock (day, uid)",
"CREATE INDEX orders_client ON orders (client) WHERE client IS NOT NULL",
"CREATE INDEX roster_day ON roster (day)",
"CREATE INDEX shots_at ON shots (at)",
"CREATE INDEX trash_at ON trash (del_at)",
"CREATE INDEX trash_no ON trash (day, store, no)",
"CREATE INDEX wishes_day ON wishes (day)",
"CREATE INDEX leaves_wait ON leaves (status, day)",
"CREATE INDEX web_wait ON web_orders (store, st, at)",
"INSERT INTO roles (id, name, perms, pay_type, pay_trial, pay_official) VALUES ('store', 'Nhân viên', '[]', 'hour', 0, 0)",
"INSERT INTO roles (id, name, perms, pay_type, pay_trial, pay_official) VALUES ('cashier', 'Thu ngân', '[\"sell\"]', 'hour', 0, 0)",
"INSERT INTO roles (id, name, perms, pay_type, pay_trial, pay_official) VALUES ('hr', 'HR', '[\"staff\",\"pay\"]', 'month', 0, 0)",
"INSERT INTO roles (id, name, perms, pay_type, pay_trial, pay_official) VALUES ('purchasing', 'Thu mua', '[]', 'month', 0, 0)",
"INSERT INTO roles (id, name, perms, pay_type, pay_trial, pay_official) VALUES ('accounting', 'Kế toán', '[\"orders\",\"report\"]', 'month', 0, 0)",
"INSERT INTO channels (id, name, kind, pos, gone) VALUES ('dine_in', 'Tại quán', 'counter', 0, 0)",
"INSERT INTO channels (id, name, kind, pos, gone) VALUES ('takeaway', 'Mang đi', 'counter', 1, 0)",
"INSERT INTO channels (id, name, kind, pos, gone) VALUES ('shopee', 'Shopee', 'app', 2, 0)",
"INSERT INTO channels (id, name, kind, pos, gone) VALUES ('grab', 'Grab', 'app', 3, 0)",
"INSERT INTO channels (id, name, kind, pos, gone) VALUES ('be', 'Be', 'app', 4, 0)",
"INSERT INTO holidays (day, name) VALUES ('2026-11-24', 'Ngày Văn hoá Việt Nam')",
"INSERT INTO holidays (day, name) VALUES ('2027-01-01', 'Tết Dương lịch')",
"INSERT INTO settings (k, v) VALUES ('hello', 'Chúc bạn một ca làm thật vui! Chấm công, xem lịch ca và phục vụ khách, tất cả ở đây.')",
"INSERT INTO settings (k, v) VALUES ('off_whys', 'Bị ốm, Việc gia đình, Lịch học, Việc cá nhân')",
"INSERT INTO settings (k, v) VALUES ('ot_whys', 'Đông khách, Thay người nghỉ, Đóng cửa trễ, Chuẩn bị hàng')"
];
export const LATER = [
[
37,
[
"CREATE TABLE tills (id TEXT PRIMARY KEY, store TEXT NOT NULL, day TEXT NOT NULL, from_at INTEGER NOT NULL, at INTEGER NOT NULL, open INTEGER NOT NULL, sales INTEGER NOT NULL, backs INTEGER NOT NULL, outs INTEGER NOT NULL, counted INTEGER NOT NULL, keep INTEGER NOT NULL, diff INTEGER NOT NULL, note TEXT NOT NULL DEFAULT '', by TEXT NOT NULL)",
"CREATE INDEX tills_store ON tills (store, at)",
"CREATE TABLE sups (id TEXT PRIMARY KEY, name TEXT NOT NULL, phone TEXT NOT NULL DEFAULT '', note TEXT NOT NULL DEFAULT '', gone INTEGER NOT NULL DEFAULT 0)",
"CREATE TABLE ings (id TEXT PRIMARY KEY, name TEXT NOT NULL, kind TEXT NOT NULL DEFAULT 'food', unit TEXT NOT NULL, pack REAL NOT NULL DEFAULT 1, pack_name TEXT NOT NULL DEFAULT '', cost REAL NOT NULL DEFAULT 0, low REAL NOT NULL DEFAULT 0, sup TEXT NOT NULL DEFAULT '', gone INTEGER NOT NULL DEFAULT 0)",
"CREATE TABLE recipes (owner TEXT NOT NULL, size TEXT NOT NULL DEFAULT '', ing TEXT NOT NULL, qty REAL NOT NULL, PRIMARY KEY (owner, size, ing))",
"CREATE TABLE moves (id TEXT PRIMARY KEY, store TEXT NOT NULL, ing TEXT NOT NULL, kind TEXT NOT NULL, qty REAL NOT NULL, book REAL, at INTEGER NOT NULL, day TEXT NOT NULL, ref TEXT NOT NULL DEFAULT '', cost INTEGER NOT NULL DEFAULT 0, note TEXT NOT NULL DEFAULT '', by TEXT NOT NULL)",
"CREATE INDEX moves_ing ON moves (store, ing, at)",
"CREATE INDEX moves_day ON moves (day)",
"CREATE INDEX moves_ref ON moves (ref) WHERE ref <> ''",
"CREATE TABLE buys (id TEXT PRIMARY KEY, store TEXT NOT NULL, sup TEXT NOT NULL, day TEXT NOT NULL, lines TEXT NOT NULL, total INTEGER NOT NULL, st TEXT NOT NULL DEFAULT 'ordered', bill TEXT NOT NULL DEFAULT '', note TEXT NOT NULL DEFAULT '', by TEXT NOT NULL, at INTEGER NOT NULL, done_at INTEGER, done_by TEXT, paid_at INTEGER, paid_by TEXT, how TEXT NOT NULL DEFAULT '')",
"CREATE INDEX buys_day ON buys (day)",
"CREATE TABLE expenses (id TEXT PRIMARY KEY, store TEXT NOT NULL DEFAULT '', day TEXT NOT NULL, cat TEXT NOT NULL, amount INTEGER NOT NULL, how TEXT NOT NULL, note TEXT NOT NULL DEFAULT '', by TEXT NOT NULL, at INTEGER NOT NULL)",
"CREATE INDEX expenses_day ON expenses (day)",
"CREATE TABLE gear (id TEXT PRIMARY KEY, store TEXT NOT NULL, name TEXT NOT NULL, serial TEXT NOT NULL DEFAULT '', bought TEXT NOT NULL DEFAULT '', price INTEGER NOT NULL DEFAULT 0, next TEXT NOT NULL DEFAULT '', st TEXT NOT NULL DEFAULT 'ok', note TEXT NOT NULL DEFAULT '', gone INTEGER NOT NULL DEFAULT 0)",
"CREATE TABLE gear_log (id TEXT PRIMARY KEY, gear TEXT NOT NULL, day TEXT NOT NULL, note TEXT NOT NULL, cost INTEGER NOT NULL DEFAULT 0, by TEXT NOT NULL, at INTEGER NOT NULL)",
"CREATE TABLE audit (at INTEGER NOT NULL, by TEXT NOT NULL, act TEXT NOT NULL, what TEXT NOT NULL DEFAULT '')",
"CREATE INDEX audit_at ON audit (at)",
"ALTER TABLE channels ADD COLUMN fee REAL NOT NULL DEFAULT 0",
"CREATE INDEX orders_received ON orders (received)",
"UPDATE roles SET perms = json_insert(perms, '$[#]', 'stock') WHERE id = 'purchasing'",
"UPDATE roles SET perms = json_insert(perms, '$[#]', 'stock', '$[#]', 'money') WHERE id = 'accounting'",
"UPDATE users SET ver = ver + 1 WHERE role IN ('purchasing', 'accounting')"
]
],
[
38,
[
"ALTER TABLE channels ADD COLUMN noid INTEGER NOT NULL DEFAULT 0"
]
],
[
39,
[
"ALTER TABLE stores ADD COLUMN fees TEXT NOT NULL DEFAULT '{}'"
]
],
[
40,
[
"ALTER TABLE channels ADD COLUMN pic INTEGER NOT NULL DEFAULT 0"
]
],
[
41,
[
"ALTER TABLE stores ADD COLUMN tables INTEGER NOT NULL DEFAULT 0",
"ALTER TABLE orders ADD COLUMN tbl TEXT NOT NULL DEFAULT ''"
]
],
[
42,
[
"ALTER TABLE companies ADD COLUMN bank_url TEXT NOT NULL DEFAULT ''"
]
],
[
43,
[
"ALTER TABLE web_orders ADD COLUMN pay TEXT NOT NULL DEFAULT 'transfer'"
]
],
[
44,
[
"ALTER TABLE web_orders ADD COLUMN note TEXT NOT NULL DEFAULT ''"
]
],
[
45,
[
"CREATE TABLE till_opens (id TEXT PRIMARY KEY, store TEXT NOT NULL, day TEXT NOT NULL, at INTEGER NOT NULL, by TEXT NOT NULL, open INTEGER NOT NULL, want INTEGER, diff INTEGER NOT NULL DEFAULT 0, note TEXT NOT NULL DEFAULT '', till TEXT)",
"CREATE INDEX till_opens_store ON till_opens (store, at)",
"ALTER TABLE tills ADD COLUMN shift TEXT",
"ALTER TABLE tills ADD COLUMN open_by TEXT NOT NULL DEFAULT ''",
"ALTER TABLE tills ADD COLUMN open_diff INTEGER NOT NULL DEFAULT 0",
"ALTER TABLE tills ADD COLUMN sum TEXT NOT NULL DEFAULT '{}'"
]
],
[
46,
[
"ALTER TABLE ings ADD COLUMN code TEXT NOT NULL DEFAULT ''",
"ALTER TABLE ings ADD COLUMN priced INTEGER NOT NULL DEFAULT 0",
"CREATE UNIQUE INDEX ings_code ON ings (code) WHERE code <> ''",
"UPDATE ings SET priced = 1 WHERE cost > 0 AND kind <> 'prep'",
"CREATE TABLE ing_units (ing TEXT NOT NULL, unit TEXT NOT NULL, factor REAL NOT NULL, PRIMARY KEY (ing, unit))",
"INSERT INTO ing_units (ing, unit, factor) SELECT id, pack_name, pack FROM ings WHERE pack_name <> '' AND pack_name <> unit AND pack > 0",
"CREATE TABLE ing_prices (id INTEGER PRIMARY KEY AUTOINCREMENT, ing TEXT NOT NULL, price REAL NOT NULL, from_at INTEGER NOT NULL, in_price REAL, in_unit TEXT NOT NULL DEFAULT '', by TEXT NOT NULL DEFAULT '', at INTEGER NOT NULL, note TEXT NOT NULL DEFAULT '')",
"CREATE INDEX ing_prices_ing ON ing_prices (ing, from_at)",
"INSERT INTO ing_prices (ing, price, from_at, in_price, in_unit, by, at) SELECT id, cost, 0, cost * pack, pack_name, 'nhập ban đầu', 0 FROM ings WHERE priced = 1",
"CREATE TABLE rsets (id TEXT PRIMARY KEY, owner TEXT NOT NULL, part TEXT NOT NULL, size TEXT NOT NULL DEFAULT '', temp TEXT NOT NULL DEFAULT '', otype TEXT NOT NULL DEFAULT '', st TEXT NOT NULL DEFAULT 'draft', from_at INTEGER, to_at INTEGER, empty INTEGER NOT NULL DEFAULT 0, by TEXT NOT NULL DEFAULT '', at INTEGER NOT NULL DEFAULT 0, ok_by TEXT NOT NULL DEFAULT '')",
"CREATE INDEX rsets_owner ON rsets (owner, part, st)",
"CREATE TABLE rlines (rset TEXT NOT NULL, ing TEXT NOT NULL, qty REAL NOT NULL, in_qty REAL NOT NULL, in_unit TEXT NOT NULL, pos INTEGER NOT NULL DEFAULT 0, PRIMARY KEY (rset, ing))",
"INSERT INTO rsets (id, owner, part, size, temp, otype, st, from_at, by, at)\n  SELECT lower(hex(randomblob(10))), r.owner, CASE WHEN i.kind = 'pack' THEN 'pack' ELSE 'ing' END p, r.size, '', CASE WHEN i.kind = 'pack' THEN 'takeaway' ELSE '' END, 'active', 0, 'nhập ban đầu', 0\n  FROM recipes r JOIN ings i ON i.id = r.ing GROUP BY r.owner, p, r.size",
"INSERT INTO rlines (rset, ing, qty, in_qty, in_unit, pos)\n  SELECT s.id, r.ing, r.qty, r.qty, i.unit, 0 FROM recipes r JOIN ings i ON i.id = r.ing JOIN rsets s ON s.owner = r.owner AND s.size = r.size AND s.part = CASE WHEN i.kind = 'pack' THEN 'pack' ELSE 'ing' END",
"INSERT INTO rsets (id, owner, part, size, temp, otype, st, from_at, empty, by, at)\n  SELECT lower(hex(randomblob(10))), owner, 'pack', size, '', 'dine_in', 'active', 0, 1, 'nhập ban đầu', 0 FROM rsets WHERE part = 'pack' AND otype = 'takeaway'",
"CREATE TABLE opt_fx (opt TEXT PRIMARY KEY, fx TEXT NOT NULL, val TEXT NOT NULL DEFAULT '', by TEXT NOT NULL DEFAULT '', at INTEGER NOT NULL DEFAULT 0)",
"INSERT OR IGNORE INTO opt_fx (opt, fx) SELECT DISTINCT owner, 'add' FROM recipes WHERE owner IN (SELECT json_extract(l.value, '$.id') FROM tops t, json_each(t.list) l)",
"INSERT OR IGNORE INTO opt_fx (opt, fx, val) SELECT json_extract(l.value, '$.id'), 'temp', 'hot' FROM tops t, json_each(t.list) l WHERE lower(json_extract(l.value, '$.name')) = 'nóng'",
"INSERT OR IGNORE INTO opt_fx (opt, fx, val) SELECT json_extract(l.value, '$.id'), 'item', i.id FROM tops t, json_each(t.list) l JOIN items i ON lower(i.name) = lower(json_extract(l.value, '$.name'))",
"INSERT OR IGNORE INTO opt_fx (opt, fx) SELECT json_extract(l.value, '$.id'), 'none' FROM tops t, json_each(t.list) l WHERE t.name IN ('Nóng/Đá', 'Độ ngọt', 'Khác')",
"CREATE TABLE ledger (id INTEGER PRIMARY KEY AUTOINCREMENT, k TEXT NOT NULL UNIQUE, at INTEGER NOT NULL, made INTEGER NOT NULL, store TEXT NOT NULL, ing TEXT NOT NULL, qty REAL NOT NULL, cost REAL, kind TEXT NOT NULL, src TEXT NOT NULL DEFAULT '', src_id TEXT NOT NULL DEFAULT '', line INTEGER, rset TEXT NOT NULL DEFAULT '', rev TEXT NOT NULL DEFAULT '', by TEXT NOT NULL DEFAULT '', note TEXT NOT NULL DEFAULT '')",
"CREATE INDEX ledger_bal ON ledger (store, ing, at)",
"CREATE INDEX ledger_src ON ledger (src_id)",
"CREATE INDEX ledger_at ON ledger (at)",
"CREATE TABLE sale_costs (oid TEXT NOT NULL, line INTEGER NOT NULL, ing_cost REAL NOT NULL DEFAULT 0, pack_cost REAL NOT NULL DEFAULT 0, st TEXT NOT NULL, miss TEXT NOT NULL DEFAULT '', PRIMARY KEY (oid, line))",
"ALTER TABLE orders ADD COLUMN stocked INTEGER",
"ALTER TABLE orders ADD COLUMN void_kind TEXT",
"ALTER TABLE orders ADD COLUMN void_for TEXT",
"ALTER TABLE orders ADD COLUMN wait_at INTEGER",
"ALTER TABLE orders ADD COLUMN wait_by TEXT",
"ALTER TABLE orders ADD COLUMN wait_for TEXT",
"CREATE INDEX orders_stock ON orders (received) WHERE stocked IS NULL",
"CREATE INDEX orders_wait ON orders (wait_at) WHERE wait_at IS NOT NULL AND refund_at IS NULL",
"CREATE TABLE pay_log (id INTEGER PRIMARY KEY AUTOINCREMENT, oid TEXT NOT NULL, day TEXT NOT NULL, from_mode TEXT NOT NULL, to_mode TEXT NOT NULL, by TEXT NOT NULL, at INTEGER NOT NULL, note TEXT NOT NULL DEFAULT '')",
"CREATE INDEX pay_log_oid ON pay_log (oid)",
"CREATE TABLE counts (id TEXT PRIMARY KEY, store TEXT NOT NULL, at INTEGER NOT NULL, scope TEXT NOT NULL DEFAULT 'daily', st TEXT NOT NULL DEFAULT 'open', by TEXT NOT NULL, made INTEGER NOT NULL, note TEXT NOT NULL DEFAULT '')",
"CREATE INDEX counts_store ON counts (store, at)",
"CREATE TABLE count_lines (cid TEXT NOT NULL, ing TEXT NOT NULL, raw TEXT NOT NULL DEFAULT '', qty REAL, book REAL, ok INTEGER NOT NULL DEFAULT 0, ok_by TEXT NOT NULL DEFAULT '', PRIMARY KEY (cid, ing))",
"INSERT OR IGNORE INTO settings (k, v) VALUES ('ledger_from', CAST(CAST(strftime('%s', 'now') AS INTEGER) * 1000 AS TEXT))",
"UPDATE roles SET perms = (SELECT json_group_array(value) FROM (SELECT value FROM json_each(roles.perms) UNION SELECT value FROM json_each('[\"stock\",\"cost\",\"price\",\"recipe\",\"catalog\",\"count\",\"count_book\",\"loss\",\"adjust\",\"purchase\",\"receive\",\"transfer_fix\",\"waste\",\"togo\",\"void_mark\",\"pay_fix\",\"void\",\"period\"]'))) WHERE id = 'accounting'",
"UPDATE roles SET perms = (SELECT json_group_array(value) FROM (SELECT value FROM json_each(roles.perms) UNION SELECT value FROM json_each('[\"stock\",\"purchase\"]'))) WHERE id = 'purchasing'",
"UPDATE roles SET perms = (SELECT json_group_array(value) FROM (SELECT value FROM json_each(roles.perms) UNION SELECT value FROM json_each('[\"count\",\"receive\",\"waste\",\"togo\",\"void_mark\"]'))) WHERE id IN ('cashier', 'store')"
]
],
[
47,
[
"ALTER TABLE cats ADD COLUMN vat TEXT NOT NULL DEFAULT ''",
"INSERT OR IGNORE INTO settings (k, v) VALUES ('vat_plan', '[{\"from\":\"2025-07-01\",\"rate\":8},{\"from\":\"2027-01-01\",\"rate\":10}]')",
"ALTER TABLE orders ADD COLUMN vat INTEGER",
"ALTER TABLE orders ADD COLUMN vat_json TEXT",
"ALTER TABLE items ADD COLUMN combo TEXT NOT NULL DEFAULT '[]'"
]
],
[
48,
[
"CREATE TABLE IF NOT EXISTS ing_groups (id TEXT PRIMARY KEY, name TEXT NOT NULL, pos INTEGER NOT NULL DEFAULT 0, gone INTEGER NOT NULL DEFAULT 0)",
"ALTER TABLE ings ADD COLUMN grp TEXT NOT NULL DEFAULT ''"
]
],
[
49,
[
"ALTER TABLE stores ADD COLUMN net TEXT NOT NULL DEFAULT ''"
]
],
[
50,
[
"ALTER TABLE stores ADD COLUMN full TEXT NOT NULL DEFAULT ''"
]
],
[
51,
[
"ALTER TABLE clients ADD COLUMN pass TEXT NOT NULL DEFAULT ''",
"ALTER TABLE clients ADD COLUMN salt TEXT NOT NULL DEFAULT ''",
"ALTER TABLE clients ADD COLUMN fails INTEGER NOT NULL DEFAULT 0",
"ALTER TABLE clients ADD COLUMN lock_until INTEGER NOT NULL DEFAULT 0",
"ALTER TABLE clients ADD COLUMN verified INTEGER NOT NULL DEFAULT 0",
"ALTER TABLE clients ADD COLUMN email TEXT NOT NULL DEFAULT ''"
]
],
[
52,
[
"ALTER TABLE web_orders DROP COLUMN note"
]
],
[
53,
[
"ALTER TABLE stores ADD COLUMN pics TEXT NOT NULL DEFAULT '{}'"
]
],
[
54,
[
"ALTER TABLE roster ADD COLUMN ot INTEGER NOT NULL DEFAULT 0",
"ALTER TABLE clock ADD COLUMN plan_ot INTEGER NOT NULL DEFAULT 0",
"ALTER TABLE clock ADD COLUMN plus INTEGER NOT NULL DEFAULT 0"
]
],
[
55,
[
"CREATE TABLE notices (id TEXT PRIMARY KEY, title TEXT NOT NULL, body TEXT NOT NULL DEFAULT '', store TEXT NOT NULL DEFAULT '', at INTEGER NOT NULL, by TEXT, gone INTEGER NOT NULL DEFAULT 0, file_name TEXT, file_type TEXT, file_size INTEGER)",
"CREATE TABLE notice_files (id TEXT PRIMARY KEY, data TEXT NOT NULL)",
"CREATE TABLE notice_reads (nid TEXT NOT NULL, uid TEXT NOT NULL, at INTEGER NOT NULL, PRIMARY KEY (nid, uid))",
"CREATE TABLE staff_push (endpoint TEXT PRIMARY KEY, uid TEXT NOT NULL, at INTEGER NOT NULL)",
"CREATE INDEX staff_push_uid ON staff_push (uid)",
"CREATE TABLE asks (id TEXT PRIMARY KEY, uid TEXT NOT NULL, kind TEXT NOT NULL, day TEXT NOT NULL, t TEXT, t2 TEXT, why TEXT NOT NULL DEFAULT '', at INTEGER NOT NULL, status TEXT NOT NULL DEFAULT 'wait', by TEXT, done INTEGER, note TEXT)",
"CREATE INDEX asks_uid ON asks (uid, day)",
"CREATE INDEX asks_wait ON asks (status, day)",
"CREATE TABLE track_push (id TEXT PRIMARY KEY, push TEXT NOT NULL, at INTEGER NOT NULL)",
"ALTER TABLE users ADD COLUMN leave_days REAL"
]
],
[
56,
[
"ALTER TABLE cats ADD COLUMN service INTEGER NOT NULL DEFAULT 0",
"UPDATE cats SET service = 1 WHERE name = 'Cho thuê'"
]
],
[
57,
[
"CREATE TABLE bookings (id TEXT PRIMARY KEY, oid TEXT NOT NULL, store TEXT NOT NULL, item TEXT NOT NULL, name TEXT NOT NULL DEFAULT '', day TEXT NOT NULL, t1 INTEGER NOT NULL, t2 INTEGER NOT NULL, at INTEGER NOT NULL)",
"CREATE INDEX bookings_item ON bookings (item, t1)",
"CREATE INDEX bookings_store ON bookings (store, day)"
]
],
[
58,
[
"ALTER TABLE items ADD COLUMN descr TEXT NOT NULL DEFAULT ''"
]
],
[
59,
[
"UPDATE items SET cat = 'nhom-cho-thue', sale = 0 WHERE id = '09ff65df-646a-51b9-afd4-6dfb5f0f49c6' AND EXISTS (SELECT 1 FROM cats WHERE id = 'nhom-cho-thue' AND gone = 0)",
"UPDATE items SET sale = 1 WHERE gone = 0 AND cat IN (SELECT id FROM cats WHERE service = 1)"
]
],
[
60,
[
"CREATE TABLE scores (id TEXT PRIMARY KEY, uid TEXT NOT NULL, month TEXT NOT NULL, kind TEXT NOT NULL, pts INTEGER NOT NULL, note TEXT NOT NULL DEFAULT '', by TEXT, at INTEGER NOT NULL, st TEXT NOT NULL DEFAULT 'new', appeal TEXT, appeal_at INTEGER, verdict_by TEXT, verdict_at INTEGER, verdict_note TEXT)",
"CREATE INDEX scores_uid ON scores (uid, month)",
"ALTER TABLE asks ADD COLUMN day2 TEXT",
"ALTER TABLE asks ADD COLUMN file_name TEXT",
"ALTER TABLE asks ADD COLUMN file_type TEXT",
"ALTER TABLE asks ADD COLUMN file_size INTEGER",
"CREATE TABLE ask_files (id TEXT PRIMARY KEY, data TEXT NOT NULL)",
"UPDATE roles SET perms = (SELECT COALESCE(json_group_array(value), '[]') FROM json_each(roles.perms) WHERE value <> 'void')"
]
],
[
61,
[
"ALTER TABLE orders ADD COLUMN mepos TEXT",
"CREATE UNIQUE INDEX orders_mepos ON orders (mepos) WHERE mepos IS NOT NULL",
"INSERT OR IGNORE INTO settings (k, v) VALUES ('mepos_at', '0')"
]
],
[
62,
[
"CREATE TABLE tabs (id TEXT PRIMARY KEY, store TEXT NOT NULL, tbl TEXT NOT NULL, opened INTEGER NOT NULL, by TEXT NOT NULL, lines TEXT NOT NULL DEFAULT '[]', note TEXT NOT NULL DEFAULT '', guests INTEGER NOT NULL DEFAULT 0, at INTEGER NOT NULL)",
"CREATE INDEX tabs_store ON tabs (store)"
]
],
[
63,
[
"ALTER TABLE stores ADD COLUMN bill TEXT NOT NULL DEFAULT 'print'"
]
],
[
64,
[
"ALTER TABLE items ADD COLUMN people INTEGER NOT NULL DEFAULT 0"
]
],
[
65,
[
"ALTER TABLE items ADD COLUMN stock INTEGER NOT NULL DEFAULT 0"
]
],
[
66,
[
"ALTER TABLE stores ADD COLUMN booking INTEGER NOT NULL DEFAULT 0"
]
],
[
67,
[
"CREATE TABLE recurring (id TEXT PRIMARY KEY, store TEXT NOT NULL DEFAULT '', cat TEXT NOT NULL, amount INTEGER NOT NULL, how TEXT NOT NULL, note TEXT NOT NULL DEFAULT '', dom INTEGER NOT NULL DEFAULT 1, since TEXT NOT NULL, until TEXT NOT NULL DEFAULT '', active INTEGER NOT NULL DEFAULT 1, skip TEXT NOT NULL DEFAULT '[]', by TEXT NOT NULL, at INTEGER NOT NULL)",
"ALTER TABLE expenses ADD COLUMN recur TEXT NOT NULL DEFAULT ''"
]
],
[
68,
[
"CREATE TABLE brands (id TEXT PRIMARY KEY, name TEXT NOT NULL, color TEXT NOT NULL DEFAULT '', pic INTEGER NOT NULL DEFAULT 0, pos INTEGER NOT NULL DEFAULT 0, gone INTEGER NOT NULL DEFAULT 0)",
"ALTER TABLE cats ADD COLUMN brand TEXT NOT NULL DEFAULT ''",
"ALTER TABLE channels ADD COLUMN brand TEXT NOT NULL DEFAULT ''",
"ALTER TABLE orders ADD COLUMN brand TEXT NOT NULL DEFAULT ''",
"ALTER TABLE stores ADD COLUMN city TEXT NOT NULL DEFAULT ''"
]
],
[
69,
[
"ALTER TABLE sups ADD COLUMN short TEXT NOT NULL DEFAULT ''"
]
],
[
70,
[
"CREATE TABLE prs (id TEXT PRIMARY KEY, store TEXT NOT NULL, day TEXT NOT NULL, need TEXT NOT NULL DEFAULT '', lines TEXT NOT NULL, note TEXT NOT NULL DEFAULT '', st TEXT NOT NULL DEFAULT 'open', by TEXT NOT NULL, at INTEGER NOT NULL, ok_by TEXT, ok_at INTEGER, po TEXT NOT NULL DEFAULT '')",
"CREATE TABLE grns (id TEXT PRIMARY KEY, po TEXT NOT NULL, store TEXT NOT NULL, sup TEXT NOT NULL, day TEXT NOT NULL, lines TEXT NOT NULL, total INTEGER NOT NULL, note TEXT NOT NULL DEFAULT '', by TEXT NOT NULL, at INTEGER NOT NULL, inv TEXT NOT NULL DEFAULT '')",
"CREATE INDEX grns_po ON grns (po)",
"CREATE TABLE invoices (id TEXT PRIMARY KEY, sup TEXT NOT NULL, store TEXT NOT NULL DEFAULT '', no TEXT NOT NULL DEFAULT '', day TEXT NOT NULL, due TEXT NOT NULL DEFAULT '', net INTEGER NOT NULL, vat INTEGER NOT NULL DEFAULT 0, total INTEGER NOT NULL, paid INTEGER NOT NULL DEFAULT 0, note TEXT NOT NULL DEFAULT '', by TEXT NOT NULL, at INTEGER NOT NULL)",
"CREATE INDEX invoices_sup ON invoices (sup, paid)",
"CREATE TABLE payments (id TEXT PRIMARY KEY, sup TEXT NOT NULL, store TEXT NOT NULL DEFAULT '', day TEXT NOT NULL, amount INTEGER NOT NULL, how TEXT NOT NULL, ref TEXT NOT NULL DEFAULT '', alloc TEXT NOT NULL DEFAULT '[]', note TEXT NOT NULL DEFAULT '', by TEXT NOT NULL, at INTEGER NOT NULL)",
"CREATE INDEX payments_sup ON payments (sup, day)",
"ALTER TABLE buys ADD COLUMN pr TEXT NOT NULL DEFAULT ''",
"INSERT INTO grns (id, po, store, sup, day, lines, total, note, by, at) SELECT 'g-' || id, id, store, sup, day, lines, total, 'Chuyển từ đơn mua cũ', COALESCE(done_by, by), COALESCE(done_at, at) FROM buys WHERE st = 'done'",
"INSERT INTO invoices (id, sup, store, no, day, net, vat, total, paid, by, at) SELECT 'i-' || id, sup, store, bill, day, total, 0, total, CASE WHEN paid_at IS NULL THEN 0 ELSE total END, COALESCE(done_by, by), COALESCE(done_at, at) FROM buys WHERE st = 'done'",
"UPDATE grns SET inv = 'i-' || po",
"INSERT INTO payments (id, sup, store, day, amount, how, ref, alloc, by, at) SELECT 'p-' || id, sup, store, COALESCE(strftime('%Y-%m-%d', paid_at / 1000, 'unixepoch', '+7 hours'), day), total, CASE WHEN how = '' THEN 'bank' ELSE how END, bill, json_array(json_object('inv', 'i-' || id, 'amount', total)), COALESCE(paid_by, by), paid_at FROM buys WHERE st = 'done' AND paid_at IS NOT NULL"
]
],
[
71,
[
"ALTER TABLE companies ADD COLUMN legal TEXT NOT NULL DEFAULT ''",
"ALTER TABLE companies ADD COLUMN tax TEXT NOT NULL DEFAULT ''",
"ALTER TABLE companies ADD COLUMN address TEXT NOT NULL DEFAULT ''",
"ALTER TABLE companies ADD COLUMN rep TEXT NOT NULL DEFAULT ''",
"ALTER TABLE companies ADD COLUMN rep_title TEXT NOT NULL DEFAULT ''",
"ALTER TABLE companies ADD COLUMN email TEXT NOT NULL DEFAULT ''",
"ALTER TABLE companies ADD COLUMN phone TEXT NOT NULL DEFAULT ''"
]
],
[
72,
[
"ALTER TABLE stores ADD COLUMN depot INTEGER NOT NULL DEFAULT 0",
"CREATE TABLE xfers (id TEXT PRIMARY KEY, day TEXT NOT NULL, src TEXT NOT NULL, dst TEXT NOT NULL, kind TEXT NOT NULL DEFAULT 'move', lines TEXT NOT NULL, cost INTEGER NOT NULL DEFAULT 0, total INTEGER NOT NULL DEFAULT 0, markup REAL NOT NULL DEFAULT 0, inv TEXT NOT NULL DEFAULT '', note TEXT NOT NULL DEFAULT '', by TEXT NOT NULL, at INTEGER NOT NULL)",
"CREATE INDEX xfers_day ON xfers (day)"
]
],
[
73,
[
"ALTER TABLE prs ADD COLUMN kind TEXT NOT NULL DEFAULT 'buy'"
]
],
[
74,
[
"ALTER TABLE stores ADD COLUMN depot_of TEXT NOT NULL DEFAULT ''",
"ALTER TABLE stores ADD COLUMN markup REAL"
]
],
[
75,
[
"ALTER TABLE ings ADD COLUMN stocked INTEGER NOT NULL DEFAULT 0",
"CREATE TABLE prods (id TEXT PRIMARY KEY, day TEXT NOT NULL, store TEXT NOT NULL, ing TEXT NOT NULL, batches REAL NOT NULL, qty REAL NOT NULL, cost INTEGER NOT NULL DEFAULT 0, lines TEXT NOT NULL, note TEXT NOT NULL DEFAULT '', by TEXT NOT NULL, at INTEGER NOT NULL)",
"CREATE INDEX prods_day ON prods (day)"
]
],
[
76,
[
"ALTER TABLE jobs ADD COLUMN ord TEXT NOT NULL DEFAULT ''",
"ALTER TABLE jobs ADD COLUMN what TEXT NOT NULL DEFAULT ''",
"CREATE TABLE prints (ord TEXT NOT NULL, what TEXT NOT NULL, job TEXT NOT NULL DEFAULT '', st TEXT NOT NULL DEFAULT 'wait', at INTEGER NOT NULL, err TEXT NOT NULL DEFAULT '', PRIMARY KEY (ord, what))",
"CREATE INDEX prints_job ON prints (job)"
]
],
[
77,
[
"CREATE TABLE rets (id TEXT PRIMARY KEY, grn TEXT NOT NULL, sup TEXT NOT NULL, store TEXT NOT NULL, day TEXT NOT NULL, lines TEXT NOT NULL, total INTEGER NOT NULL, note TEXT NOT NULL DEFAULT '', by TEXT NOT NULL, at INTEGER NOT NULL)",
"CREATE INDEX rets_day ON rets (day)"
]
],
[
78,
[
"ALTER TABLE cats ADD COLUMN ptype TEXT NOT NULL DEFAULT 'food'",
"ALTER TABLE cats ADD COLUMN share REAL NOT NULL DEFAULT 0",
"UPDATE cats SET ptype = 'space' WHERE service = 1"
]
],
[
79,
[
"ALTER TABLE stores ADD COLUMN partner INTEGER NOT NULL DEFAULT 0"
]
],
[
80,
[
"ALTER TABLE sups ADD COLUMN tax TEXT NOT NULL DEFAULT ''",
"ALTER TABLE sups ADD COLUMN address TEXT NOT NULL DEFAULT ''",
"ALTER TABLE sups ADD COLUMN contact TEXT NOT NULL DEFAULT ''",
"ALTER TABLE sups ADD COLUMN email TEXT NOT NULL DEFAULT ''",
"ALTER TABLE sups ADD COLUMN bank_bin TEXT NOT NULL DEFAULT ''",
"ALTER TABLE sups ADD COLUMN bank_acc TEXT NOT NULL DEFAULT ''",
"ALTER TABLE sups ADD COLUMN bank_name TEXT NOT NULL DEFAULT ''"
]
],
[
81,
[
"ALTER TABLE companies ADD COLUMN einv TEXT NOT NULL DEFAULT ''; -- JSON {on, mode, appid, user, pass (mã hoá), series, base, path, path_del}",
"ALTER TABLE orders ADD COLUMN buyer TEXT; -- JSON {tax, legal, address, email} khi khách lấy hoá đơn công ty",
"CREATE TABLE einvs (\n  id TEXT PRIMARY KEY, -- RefID gửi nhà cung cấp\n  oid TEXT NOT NULL, company TEXT NOT NULL,\n  kind TEXT NOT NULL DEFAULT 'new', -- new: hoá đơn cho bill, replace: hoá đơn thay thế (sửa thông tin), cancel: huỷ hoá đơn (bill huỷ/hoàn)\n  st TEXT NOT NULL DEFAULT 'wait', -- wait: chờ gửi, ok: đã có số, err: lỗi (tự gửi lại), skip: bỏ\n  tries INTEGER NOT NULL DEFAULT 0, at INTEGER NOT NULL, done_at INTEGER, err TEXT,\n  series TEXT, no TEXT, code TEXT, link TEXT, tid TEXT, -- ký hiệu, số hoá đơn, mã tra cứu, link xem, mã giao dịch bên nhà cung cấp\n  of_id TEXT, -- hoá đơn gốc khi thay thế / huỷ\n  total INTEGER NOT NULL DEFAULT 0, vat INTEGER NOT NULL DEFAULT 0, buyer TEXT, mode TEXT NOT NULL DEFAULT '' -- sandbox | test | live\n)",
"CREATE INDEX einvs_oid ON einvs (oid)",
"CREATE INDEX einvs_st ON einvs (st, at)"
]
],
[
82,
[
"ALTER TABLE gear ADD COLUMN company TEXT NOT NULL DEFAULT ''",
"ALTER TABLE gear ADD COLUMN kind TEXT NOT NULL DEFAULT 'tool'; -- fixed: tài sản cố định, tool: công cụ dụng cụ",
"ALTER TABLE gear ADD COLUMN unit TEXT NOT NULL DEFAULT 'cái'",
"ALTER TABLE gear ADD COLUMN qty REAL NOT NULL DEFAULT 1",
"ALTER TABLE gear ADD COLUMN sup TEXT NOT NULL DEFAULT ''; -- nhà cung cấp (tên)",
"ALTER TABLE gear_log ADD COLUMN kind TEXT NOT NULL DEFAULT 'fix'; -- fix: bảo trì sửa chữa, move: chuyển cửa hàng",
"UPDATE gear SET company = COALESCE((SELECT company FROM stores WHERE stores.id = gear.store), '')"
]
],
[
83,
[
"UPDATE orders SET vat = ROUND(total * 8.0 / 108) WHERE vat IS NULL"
]
],
[
84,
[
"CREATE TABLE leases (\n  id TEXT PRIMARY KEY, store TEXT NOT NULL, item TEXT NOT NULL, tenant TEXT NOT NULL, phone TEXT NOT NULL DEFAULT '',\n  buyer TEXT, -- JSON {tax, legal, address, email} để xuất hoá đơn điện tử\n  price INTEGER NOT NULL, since TEXT NOT NULL, till TEXT NOT NULL DEFAULT '', bill_day INTEGER NOT NULL DEFAULT 1, note TEXT NOT NULL DEFAULT '',\n  last TEXT NOT NULL DEFAULT '', -- tháng đã ghi nhận tiền gần nhất, YYYY-MM\n  gone INTEGER NOT NULL DEFAULT 0, by TEXT NOT NULL, at INTEGER NOT NULL\n)",
"CREATE INDEX leases_store ON leases (store, gone)",
"INSERT OR IGNORE INTO channels (id, name, kind, pos, gone, fee, noid, pic, brand) VALUES ('lease', 'Cho thuê tháng', 'counter', 99, 0, 0, 1, 0, '')",
"ALTER TABLE items ADD COLUMN area REAL NOT NULL DEFAULT 0; -- diện tích m² (phòng/tầng cho thuê)"
]
],
[
85,
[
"ALTER TABLE orders ADD COLUMN fee INTEGER NOT NULL DEFAULT 0",
"UPDATE orders SET fee = ROUND(total * COALESCE((SELECT json_extract(fees, '$.\"' || orders.ch || '\"') FROM stores WHERE id = orders.store), (SELECT fee FROM channels WHERE id = orders.ch), 0) / 100.0) WHERE ch IS NOT NULL AND ch <> ''",
"ALTER TABLE orders ADD COLUMN fee_vat INTEGER NOT NULL DEFAULT 0",
"ALTER TABLE channels ADD COLUMN fvat REAL NOT NULL DEFAULT 0"
]
],
[
86,
[
"ALTER TABLE channels ADD COLUMN askfee INTEGER NOT NULL DEFAULT 0",
"ALTER TABLE orders ADD COLUMN fee_x INTEGER NOT NULL DEFAULT 0"
]
],
[
87,
[
"ALTER TABLE companies ADD COLUMN apps TEXT NOT NULL DEFAULT ''; -- JSON {grab: {user, pass (mã hoá), on}, shopee: {user, pass (mã hoá)}}",
"ALTER TABLE stores ADD COLUMN grab_id TEXT NOT NULL DEFAULT ''; -- mã quán trên Grab Merchant (5-XXXX), để máy chủ đọc đơn Grab của quán",
"ALTER TABLE stores ADD COLUMN grab_mid TEXT NOT NULL DEFAULT ''; -- merchantID của quán trong GrabFood Partner API (1-XXXX), khác mã trên trang Merchant",
"ALTER TABLE stores ADD COLUMN shopee_id TEXT NOT NULL DEFAULT ''; -- store id của quán trong ShopeeFood Partner API",
"CREATE TABLE app_events (\n  id INTEGER PRIMARY KEY AUTOINCREMENT,\n  app TEXT NOT NULL, company TEXT NOT NULL, at INTEGER NOT NULL,\n  path TEXT NOT NULL DEFAULT '', body TEXT NOT NULL DEFAULT '',\n  st TEXT NOT NULL DEFAULT 'new' -- new: chưa xử lý, done: đã thành đơn, skip: bỏ\n)",
"CREATE INDEX app_events_st ON app_events (st, at)"
]
],
[
88,
[
"ALTER TABLE expenses ADD COLUMN vat INTEGER NOT NULL DEFAULT 0; -- phần VAT nằm trong amount (0 là không có hoá đơn)",
"ALTER TABLE recurring ADD COLUMN vat INTEGER NOT NULL DEFAULT 0"
]
],
[
89,
[
"ALTER TABLE roles ADD COLUMN menus TEXT",
"ALTER TABLE companies ADD COLUMN mfee TEXT NOT NULL DEFAULT ''"
]
],
[
90,
[
"ALTER TABLE companies ADD COLUMN hq INTEGER NOT NULL DEFAULT 0"
]
],
[
91,
[
"CREATE TABLE IF NOT EXISTS partners (id TEXT PRIMARY KEY, name TEXT NOT NULL, contact TEXT NOT NULL DEFAULT '', phone TEXT NOT NULL DEFAULT '', email TEXT NOT NULL DEFAULT '', legal TEXT NOT NULL DEFAULT '', tax TEXT NOT NULL DEFAULT '', address TEXT NOT NULL DEFAULT '', bank_bin TEXT NOT NULL DEFAULT '', bank_acc TEXT NOT NULL DEFAULT '', bank_name TEXT NOT NULL DEFAULT '', share REAL NOT NULL DEFAULT 0, note TEXT NOT NULL DEFAULT '', active INTEGER NOT NULL DEFAULT 1, created INTEGER NOT NULL, stores TEXT NOT NULL DEFAULT '[]', key TEXT NOT NULL DEFAULT '')",
"ALTER TABLE cats ADD COLUMN partner TEXT NOT NULL DEFAULT ''"
]
],
[
92,
[
"CREATE TABLE pay_hist (uid TEXT NOT NULL, month TEXT NOT NULL, gross INTEGER NOT NULL DEFAULT 0, ot INTEGER NOT NULL DEFAULT 0, ins INTEGER NOT NULL DEFAULT 0, net INTEGER NOT NULL DEFAULT 0, src TEXT NOT NULL DEFAULT '', PRIMARY KEY (uid, month))"
]
],
[
93,
[
"ALTER TABLE roles ADD COLUMN icon TEXT NOT NULL DEFAULT ''"
]
],
[
94,
[
"ALTER TABLE partners ADD COLUMN cat TEXT NOT NULL DEFAULT ''"
]
],
[
95,
[
"CREATE TABLE fees (id TEXT PRIMARY KEY, month TEXT NOT NULL, payer TEXT NOT NULL, payee TEXT NOT NULL, base INTEGER NOT NULL, rule TEXT NOT NULL, fee INTEGER NOT NULL, vat INTEGER NOT NULL DEFAULT 0, inv TEXT NOT NULL DEFAULT '', exp TEXT NOT NULL DEFAULT '[]', by TEXT NOT NULL, at INTEGER NOT NULL, UNIQUE (month, payer))"
]
],
[
96,
[
"CREATE TABLE buyers (tax TEXT PRIMARY KEY, legal TEXT NOT NULL, address TEXT NOT NULL DEFAULT '', email TEXT NOT NULL DEFAULT '', phone TEXT NOT NULL DEFAULT '', note TEXT NOT NULL DEFAULT '', find TEXT NOT NULL DEFAULT '', created INTEGER NOT NULL, last INTEGER NOT NULL DEFAULT 0)",
"ALTER TABLE clients ADD COLUMN buyer_tax TEXT NOT NULL DEFAULT ''",
"INSERT OR IGNORE INTO buyers (tax, legal, address, email, find, created, last)\n  SELECT json_extract(buyer, '$.tax'), json_extract(buyer, '$.legal'), COALESCE(json_extract(buyer, '$.address'), ''), COALESCE(json_extract(buyer, '$.email'), ''), lower(json_extract(buyer, '$.legal')) || ' ' || json_extract(buyer, '$.tax'), MIN(at), MAX(at)\n  FROM orders WHERE buyer IS NOT NULL AND json_extract(buyer, '$.tax') <> '' GROUP BY json_extract(buyer, '$.tax')",
"ALTER TABLE einvs ADD COLUMN mailed INTEGER NOT NULL DEFAULT 0"
]
],
[
97,
[
"ALTER TABLE companies ADD COLUMN pay_terms TEXT NOT NULL DEFAULT ''"
]
],
[
98,
[
"CREATE TABLE cash_marks (id TEXT PRIMARY KEY, company TEXT NOT NULL, kind TEXT NOT NULL, day TEXT NOT NULL, amount INTEGER NOT NULL, sys INTEGER NOT NULL DEFAULT 0, note TEXT NOT NULL DEFAULT '', by TEXT NOT NULL, at INTEGER NOT NULL)",
"CREATE INDEX cash_marks_co ON cash_marks (company, kind, day)"
]
],
[
99,
[
"CREATE TABLE msgs (id TEXT PRIMARY KEY, th TEXT NOT NULL, uid TEXT NOT NULL, name TEXT NOT NULL, text TEXT NOT NULL, ref TEXT NOT NULL DEFAULT '', at INTEGER NOT NULL)",
"CREATE INDEX msgs_th ON msgs (th, at)",
"CREATE TABLE msg_seen (uid TEXT NOT NULL, th TEXT NOT NULL, at INTEGER NOT NULL, PRIMARY KEY (uid, th))"
]
],
[
100,
[
"ALTER TABLE stores ADD COLUMN lease INTEGER NOT NULL DEFAULT 0",
"UPDATE stores SET lease = 1 WHERE id = 'store-ngt'"
]
],
[
101,
[
"ALTER TABLE gear ADD COLUMN life INTEGER NOT NULL DEFAULT 0"
]
],
[
102,
[
"ALTER TABLE brands ADD COLUMN sold TEXT NOT NULL DEFAULT '{}'",
"INSERT OR IGNORE INTO brands (id, name, color, pos, sold) VALUES ('grill-capsule', 'Grill Capsule', '#b4472e', (SELECT COUNT(*) FROM brands), '{\"store-ngt\":[\"takeaway\",\"grab\",\"shopee\"]}')"
]
],
[
103,
[
"ALTER TABLE items ADD COLUMN rd TEXT NOT NULL DEFAULT ''",
"ALTER TABLE items ADD COLUMN rd_note TEXT NOT NULL DEFAULT ''"
]
],
[
104,
[
"INSERT OR IGNORE INTO channels (id, name, kind, pos, gone, fee, noid, pic, brand) VALUES ('booking', 'Đặt phòng', 'counter', 98, 0, 0, 1, 0, '')",
"UPDATE web_orders SET ch = 'booking' WHERE id IN (SELECT DISTINCT oid FROM bookings)",
"UPDATE orders SET ch = 'booking', ch_name = 'Đặt phòng', tbl = '' WHERE ch <> 'lease' AND json_array_length(lines) > 0 AND NOT EXISTS (SELECT 1 FROM json_each(lines) l WHERE l.value ->> 'book' IS NULL AND (l.value ->> 'item' IS NULL OR l.value ->> 'item' NOT IN (SELECT id FROM items WHERE cat IN (SELECT id FROM cats WHERE service = 1))))"
]
],
[
105,
[
"ALTER TABLE items ADD COLUMN cost INTEGER; -- null: giá vốn theo công thức; có số: món mua sẵn, giá vốn mỗi phần",
"ALTER TABLE stores ADD COLUMN wifi TEXT NOT NULL DEFAULT ''; -- tên wifi in cuối bill",
"ALTER TABLE stores ADD COLUMN wifi_pass TEXT NOT NULL DEFAULT ''; -- mật khẩu wifi cho khách (in trên bill, không phải bí mật)",
"ALTER TABLE users ADD COLUMN trial_till TEXT NOT NULL DEFAULT ''; -- ngày hết thử việc, quá ngày thì nhắc xác nhận chính thức",
"INSERT OR IGNORE INTO settings (k, v) SELECT 'super', id FROM users WHERE role = 'owner' AND active = 1 ORDER BY rowid LIMIT 1",
"CREATE TABLE IF NOT EXISTS vouchers (\n  code TEXT PRIMARY KEY, batch TEXT NOT NULL, src TEXT NOT NULL DEFAULT 'care', who TEXT NOT NULL DEFAULT '', -- who: id nhân viên được phát (src staff) hoặc tên đối tác\n  kind TEXT NOT NULL DEFAULT 'amt', v INTEGER NOT NULL, cap INTEGER NOT NULL DEFAULT 0, min INTEGER NOT NULL DEFAULT 0, -- amt: giảm đ, pct: giảm % (cap: tối đa đ)\n  stores TEXT NOT NULL DEFAULT '[]', from_day TEXT NOT NULL DEFAULT '', till TEXT NOT NULL DEFAULT '', note TEXT NOT NULL DEFAULT '',\n  used_at INTEGER, used_oid TEXT, used_store TEXT NOT NULL DEFAULT '', gone INTEGER NOT NULL DEFAULT 0, by TEXT NOT NULL DEFAULT '', at INTEGER NOT NULL\n)",
"CREATE INDEX IF NOT EXISTS vouchers_batch ON vouchers (batch, at)",
"CREATE INDEX IF NOT EXISTS vouchers_who ON vouchers (who, used_at)"
]
],
[
106,
[
"ALTER TABLE web_orders ADD COLUMN deposit INTEGER NOT NULL DEFAULT 0",
"ALTER TABLE web_orders ADD COLUMN dep_mode TEXT NOT NULL DEFAULT ''; -- cash | transfer",
"ALTER TABLE web_orders ADD COLUMN dep_at INTEGER",
"ALTER TABLE web_orders ADD COLUMN dep_by TEXT NOT NULL DEFAULT ''",
"ALTER TABLE orders ADD COLUMN deposit INTEGER NOT NULL DEFAULT 0; -- phần đã cọc trước trong total (tiền mặt kết ca = total - deposit nếu bill tiền mặt)",
"ALTER TABLE orders ADD COLUMN dep_mode TEXT NOT NULL DEFAULT ''",
"ALTER TABLE orders ADD COLUMN dep_at INTEGER"
]
],
[
107,
[
"ALTER TABLE ings ADD COLUMN batch REAL NOT NULL DEFAULT 0; -- hàng tự làm (own): một mẻ chuẩn ra bao nhiêu đơn vị kho; đồ pha sẵn vẫn dùng pack",
"ALTER TABLE prods ADD COLUMN std REAL NOT NULL DEFAULT 0; -- sản lượng theo công thức chuẩn, để tính hao hụt; 0 = chưa có công thức"
]
],
[
108,
[
"ALTER TABLE ing_prices ADD COLUMN store TEXT NOT NULL DEFAULT ''; -- '' = giá chung; có mã cửa hàng/kho = giá bình quân riêng của nơi đó",
"ALTER TABLE ing_prices ADD COLUMN auto INTEGER NOT NULL DEFAULT 0; -- 1 = máy tự tính bình quân sau mỗi lần nhập, 0 = người nhập tay (áp cho mọi nơi)",
"ALTER TABLE ledger ADD COLUMN via TEXT NOT NULL DEFAULT ''; -- dòng trừ này đến từ đồ pha sẵn nào",
"ALTER TABLE ledger ADD COLUMN via_qty REAL; -- lượng đồ pha sẵn đã dùng trong dòng bill đó",
"ALTER TABLE xfers ADD COLUMN st TEXT NOT NULL DEFAULT 'done'; -- sent: đang giao, diff: quán nhận lệch chờ kho xác nhận, done: xong",
"ALTER TABLE xfers ADD COLUMN got_at INTEGER",
"ALTER TABLE xfers ADD COLUMN got_by TEXT NOT NULL DEFAULT ''",
"ALTER TABLE xfers ADD COLUMN fix_at INTEGER",
"ALTER TABLE xfers ADD COLUMN fix_by TEXT NOT NULL DEFAULT ''",
"CREATE TABLE xfer_fixes (id INTEGER PRIMARY KEY AUTOINCREMENT, xfer TEXT NOT NULL, src TEXT NOT NULL, dst TEXT NOT NULL, ing TEXT NOT NULL, sent REAL NOT NULL, got REAL NOT NULL, diff REAL NOT NULL, why TEXT NOT NULL DEFAULT '', note TEXT NOT NULL DEFAULT '', by TEXT NOT NULL, at INTEGER NOT NULL); -- nhật ký kho tổng điều chỉnh theo số quán thực nhận, chỉ ghi thêm",
"ALTER TABLE prods ADD COLUMN rev_at INTEGER; -- phiếu đã đảo: vẫn giữ để tra",
"ALTER TABLE prods ADD COLUMN rev_by TEXT NOT NULL DEFAULT ''",
"ALTER TABLE count_lines ADD COLUMN why TEXT NOT NULL DEFAULT ''",
"ALTER TABLE count_lines ADD COLUMN price REAL; -- đơn giá tồn đầu (theo đơn vị kho), chỉ phiếu tồn đầu kỳ",
"ALTER TABLE count_lines ADD COLUMN cost REAL; -- đơn giá lúc duyệt",
"ALTER TABLE count_lines ADD COLUMN ok_at INTEGER",
"CREATE TABLE count_tpls (store TEXT NOT NULL, scope TEXT NOT NULL, ings TEXT NOT NULL, by TEXT NOT NULL DEFAULT '', at INTEGER NOT NULL DEFAULT 0, PRIMARY KEY (store, scope)); -- danh sách mã cần đếm của từng quán",
"ALTER TABLE stores ADD COLUMN einv_from TEXT NOT NULL DEFAULT ''; -- chỉ phát hành hoá đơn điện tử cho bill từ ngày này",
"UPDATE roles SET perms = json_insert(perms, '$[#]', 'einv') WHERE id = 'accounting' AND perms NOT LIKE '%\"einv\"%'"
]
]
];
