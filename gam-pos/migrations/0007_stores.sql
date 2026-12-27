-- Nhiều quán dùng chung một menu, một giá. items.sold là '{}' thì món thuộc Master (mọi quán, mọi kênh).
-- Còn không thì là bảng quán -> kênh được bán, ví dụ {"store-ngt":["dine_in"]}; ["*"] là mọi kênh. stores.off: các kênh quán đó không bán.
CREATE TABLE stores (id TEXT PRIMARY KEY, name TEXT NOT NULL, address TEXT NOT NULL DEFAULT '', phone TEXT NOT NULL DEFAULT '', active INTEGER NOT NULL DEFAULT 1, off TEXT NOT NULL DEFAULT '[]', pos INTEGER NOT NULL DEFAULT 0);
INSERT INTO stores (id, name, address, pos) VALUES
  ('store-ngt', 'NGT', '36/12 Nguyễn Gia Trí, Bình Thạnh', 0),
  ('store-c10', 'C10', 'C10 Điện Biên Phủ, Bình Thạnh', 1),
  ('store-tqd', 'TQD', '', 2);
-- Địa chỉ và số điện thoại trên bill giờ nằm ở từng quán
UPDATE stores SET address = COALESCE((SELECT v FROM settings WHERE k = 'address' AND v <> ''), address), phone = COALESCE((SELECT v FROM settings WHERE k = 'phone'), phone) WHERE id = 'store-ngt';
ALTER TABLE items ADD COLUMN sold TEXT NOT NULL DEFAULT '{}';
UPDATE items SET sold = '{"store-ngt":["dine_in"]}' WHERE id IN ('f445f618-53f7-5605-9976-87957905e962', '1cd72e10-da19-5da3-88ee-bd1d063e6da7');
-- Mỗi quán đếm số đơn riêng nên phải dựng lại bảng orders để đổi khoá UNIQUE. Đơn cũ chưa có quán thì store là ''.
CREATE TABLE orders_new (
  id TEXT PRIMARY KEY, day TEXT NOT NULL, no INTEGER NOT NULL, at INTEGER NOT NULL, received INTEGER NOT NULL,
  uid TEXT NOT NULL, seller TEXT NOT NULL, type TEXT NOT NULL, mode TEXT NOT NULL, given INTEGER NOT NULL, total INTEGER NOT NULL,
  memo TEXT, label TEXT, lines TEXT NOT NULL, fixed INTEGER NOT NULL DEFAULT 0,
  refund_at INTEGER, refund_how TEXT, refund_why TEXT, refund_by TEXT,
  app TEXT, app_id TEXT, discount INTEGER NOT NULL DEFAULT 0, promo TEXT, store TEXT NOT NULL DEFAULT '',
  UNIQUE (day, store, no)
);
INSERT INTO orders_new (id, day, no, at, received, uid, seller, type, mode, given, total, memo, label, lines, fixed, refund_at, refund_how, refund_why, refund_by, app, app_id, discount, promo)
  SELECT id, day, no, at, received, uid, seller, type, mode, given, total, memo, label, lines, fixed, refund_at, refund_how, refund_why, refund_by, app, app_id, discount, promo FROM orders;
DROP TABLE orders;
ALTER TABLE orders_new RENAME TO orders;
