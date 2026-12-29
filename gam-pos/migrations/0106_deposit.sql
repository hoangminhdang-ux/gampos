-- Đặt cọc cho đặt phòng: khách cọc trước một phần, lúc hoàn tất chỉ thu phần còn lại. Cọc ghi ở đơn đặt (web_orders), bill cuối ghi lại số cọc để kết ca, dòng tiền tính đúng
ALTER TABLE web_orders ADD COLUMN deposit INTEGER NOT NULL DEFAULT 0;
ALTER TABLE web_orders ADD COLUMN dep_mode TEXT NOT NULL DEFAULT ''; -- cash | transfer
ALTER TABLE web_orders ADD COLUMN dep_at INTEGER;
ALTER TABLE web_orders ADD COLUMN dep_by TEXT NOT NULL DEFAULT '';
ALTER TABLE orders ADD COLUMN deposit INTEGER NOT NULL DEFAULT 0; -- phần đã cọc trước trong total (tiền mặt kết ca = total - deposit nếu bill tiền mặt)
ALTER TABLE orders ADD COLUMN dep_mode TEXT NOT NULL DEFAULT '';
ALTER TABLE orders ADD COLUMN dep_at INTEGER;
