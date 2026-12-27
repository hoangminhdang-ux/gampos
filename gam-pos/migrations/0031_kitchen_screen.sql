-- jobs.kind: trống là máy in bill (bill và phiếu bếp ra chung một máy), 'tem' là máy in tem dán ly
ALTER TABLE jobs ADD COLUMN kind TEXT NOT NULL DEFAULT '';
-- Màn hình khách: bill đang làm của mỗi quán, Cashier ghi, màn hình khách đọc
CREATE TABLE screens (store TEXT PRIMARY KEY, data TEXT NOT NULL, at INTEGER NOT NULL);
