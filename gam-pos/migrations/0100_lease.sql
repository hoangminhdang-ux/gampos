-- Thiết lập từng quán: cho thuê theo giờ (booking, đã có) và cho thuê theo tháng (lease) bật riêng
ALTER TABLE stores ADD COLUMN lease INTEGER NOT NULL DEFAULT 0;
UPDATE stores SET lease = 1 WHERE id = 'store-ngt';
