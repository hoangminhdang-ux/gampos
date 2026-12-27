-- Ghi chú của khách cho cả đơn web (ví dụ: lấy thêm ống hút, mang ra bàn ngoài)
ALTER TABLE web_orders ADD COLUMN note TEXT NOT NULL DEFAULT '';
