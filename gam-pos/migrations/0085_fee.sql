-- Hoa hồng app ghi vào từng bill lúc tạo (theo thiết lập kênh + % thêm của chương trình khuyến mãi app đang chạy). Đổi thiết lập không tự sửa bill cũ; muốn áp lại thì bấm Tính lại hoa hồng.
ALTER TABLE orders ADD COLUMN fee INTEGER NOT NULL DEFAULT 0;
UPDATE orders SET fee = ROUND(total * COALESCE((SELECT json_extract(fees, '$."' || orders.ch || '"') FROM stores WHERE id = orders.store), (SELECT fee FROM channels WHERE id = orders.ch), 0) / 100.0) WHERE ch IS NOT NULL AND ch <> '';
-- VAT app thu trên phí hoa hồng (Grab: 8% của phí). Ghi riêng vào bill để kê VAT đầu vào; fee = hoa hồng + VAT của phí (số app thực trừ)
ALTER TABLE orders ADD COLUMN fee_vat INTEGER NOT NULL DEFAULT 0;
ALTER TABLE channels ADD COLUMN fvat REAL NOT NULL DEFAULT 0;
