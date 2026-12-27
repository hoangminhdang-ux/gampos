-- Hàng ký gửi bật theo từng cửa hàng (như Đặt phòng); không còn công tắc chung
ALTER TABLE stores ADD COLUMN partner INTEGER NOT NULL DEFAULT 0;
