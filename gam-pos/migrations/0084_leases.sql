-- Cho thuê phòng/tầng theo tháng (toà nhà của công ty): hợp đồng thuê, mỗi tháng ghi nhận một bill qua kênh 'lease'
CREATE TABLE leases (
  id TEXT PRIMARY KEY, store TEXT NOT NULL, item TEXT NOT NULL, tenant TEXT NOT NULL, phone TEXT NOT NULL DEFAULT '',
  buyer TEXT, -- JSON {tax, legal, address, email} để xuất hoá đơn điện tử
  price INTEGER NOT NULL, since TEXT NOT NULL, till TEXT NOT NULL DEFAULT '', bill_day INTEGER NOT NULL DEFAULT 1, note TEXT NOT NULL DEFAULT '',
  last TEXT NOT NULL DEFAULT '', -- tháng đã ghi nhận tiền gần nhất, YYYY-MM
  gone INTEGER NOT NULL DEFAULT 0, by TEXT NOT NULL, at INTEGER NOT NULL
);
CREATE INDEX leases_store ON leases (store, gone);
INSERT OR IGNORE INTO channels (id, name, kind, pos, gone, fee, noid, pic, brand) VALUES ('lease', 'Cho thuê tháng', 'counter', 99, 0, 0, 1, 0, '');

ALTER TABLE items ADD COLUMN area REAL NOT NULL DEFAULT 0; -- diện tích m² (phòng/tầng cho thuê)
