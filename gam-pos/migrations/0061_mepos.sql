-- Đơn đọc từ MePOS: mã bill bên MePOS, mỗi bill chỉ nhận một lần
ALTER TABLE orders ADD COLUMN mepos TEXT;
CREATE UNIQUE INDEX orders_mepos ON orders (mepos) WHERE mepos IS NOT NULL;
INSERT OR IGNORE INTO settings (k, v) VALUES ('mepos_at', '0');
