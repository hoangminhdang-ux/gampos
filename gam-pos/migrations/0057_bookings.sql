-- Đặt dịch vụ theo giờ trên trang đặt món (phòng họp, TV): mỗi dòng là một lần giữ chỗ, để chặn đặt trùng giờ và hiện ở Admin › Bán hàng › Dịch vụ
CREATE TABLE bookings (id TEXT PRIMARY KEY, oid TEXT NOT NULL, store TEXT NOT NULL, item TEXT NOT NULL, name TEXT NOT NULL DEFAULT '', day TEXT NOT NULL, t1 INTEGER NOT NULL, t2 INTEGER NOT NULL, at INTEGER NOT NULL);
CREATE INDEX bookings_item ON bookings (item, t1);
CREATE INDEX bookings_store ON bookings (store, day);
