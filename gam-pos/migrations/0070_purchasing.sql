-- Chuỗi mua hàng: Yêu cầu (prs) → Đơn đặt (buys) → Phiếu nhập (grns) → Hoá đơn NCC (invoices) → Thanh toán (payments)
-- buys giữ vai Đơn đặt hàng: st = draft | ordered | part | done | closed. lines giữ số đặt; nhận hàng ghi ở grns
CREATE TABLE prs (id TEXT PRIMARY KEY, store TEXT NOT NULL, day TEXT NOT NULL, need TEXT NOT NULL DEFAULT '', lines TEXT NOT NULL, note TEXT NOT NULL DEFAULT '', st TEXT NOT NULL DEFAULT 'open', by TEXT NOT NULL, at INTEGER NOT NULL, ok_by TEXT, ok_at INTEGER, po TEXT NOT NULL DEFAULT '');
CREATE TABLE grns (id TEXT PRIMARY KEY, po TEXT NOT NULL, store TEXT NOT NULL, sup TEXT NOT NULL, day TEXT NOT NULL, lines TEXT NOT NULL, total INTEGER NOT NULL, note TEXT NOT NULL DEFAULT '', by TEXT NOT NULL, at INTEGER NOT NULL, inv TEXT NOT NULL DEFAULT '');
CREATE INDEX grns_po ON grns (po);
CREATE TABLE invoices (id TEXT PRIMARY KEY, sup TEXT NOT NULL, store TEXT NOT NULL DEFAULT '', no TEXT NOT NULL DEFAULT '', day TEXT NOT NULL, due TEXT NOT NULL DEFAULT '', net INTEGER NOT NULL, vat INTEGER NOT NULL DEFAULT 0, total INTEGER NOT NULL, paid INTEGER NOT NULL DEFAULT 0, note TEXT NOT NULL DEFAULT '', by TEXT NOT NULL, at INTEGER NOT NULL);
CREATE INDEX invoices_sup ON invoices (sup, paid);
CREATE TABLE payments (id TEXT PRIMARY KEY, sup TEXT NOT NULL, store TEXT NOT NULL DEFAULT '', day TEXT NOT NULL, amount INTEGER NOT NULL, how TEXT NOT NULL, ref TEXT NOT NULL DEFAULT '', alloc TEXT NOT NULL DEFAULT '[]', note TEXT NOT NULL DEFAULT '', by TEXT NOT NULL, at INTEGER NOT NULL);
CREATE INDEX payments_sup ON payments (sup, day);
ALTER TABLE buys ADD COLUMN pr TEXT NOT NULL DEFAULT '';
-- Đơn cũ đã nhận: tạo phiếu nhập, hoá đơn và thanh toán tương ứng để sổ sách liền mạch
INSERT INTO grns (id, po, store, sup, day, lines, total, note, by, at) SELECT 'g-' || id, id, store, sup, day, lines, total, 'Chuyển từ đơn mua cũ', COALESCE(done_by, by), COALESCE(done_at, at) FROM buys WHERE st = 'done';
INSERT INTO invoices (id, sup, store, no, day, net, vat, total, paid, by, at) SELECT 'i-' || id, sup, store, bill, day, total, 0, total, CASE WHEN paid_at IS NULL THEN 0 ELSE total END, COALESCE(done_by, by), COALESCE(done_at, at) FROM buys WHERE st = 'done';
UPDATE grns SET inv = 'i-' || po;
INSERT INTO payments (id, sup, store, day, amount, how, ref, alloc, by, at) SELECT 'p-' || id, sup, store, COALESCE(strftime('%Y-%m-%d', paid_at / 1000, 'unixepoch', '+7 hours'), day), total, CASE WHEN how = '' THEN 'bank' ELSE how END, bill, json_array(json_object('inv', 'i-' || id, 'amount', total)), COALESCE(paid_by, by), paid_at FROM buys WHERE st = 'done' AND paid_at IS NOT NULL;
