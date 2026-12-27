-- Bỏ ghi chú cả đơn của khách đặt trên app (Minh không cần). Ghi chú từng món (ít đá, ít ngọt…) vẫn giữ trong lines
ALTER TABLE web_orders DROP COLUMN note;
