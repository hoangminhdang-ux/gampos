-- Chương trình khuyến mãi (data là JSON, xem public/promo.js). Đơn lưu tên chương trình và số tiền đã giảm; total là số sau giảm.
CREATE TABLE promos (id TEXT PRIMARY KEY, name TEXT NOT NULL, data TEXT NOT NULL, gone INTEGER NOT NULL DEFAULT 0);
ALTER TABLE orders ADD COLUMN discount INTEGER NOT NULL DEFAULT 0;
ALTER TABLE orders ADD COLUMN promo TEXT;
