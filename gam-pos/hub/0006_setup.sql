-- Thiết lập do GAMPOS đẩy xuống cho khách chưa có chủ (JSON {v, stores: [...]}): quán tự áp dụng một lần ở lần mở sau
ALTER TABLE tenants ADD COLUMN setup TEXT NOT NULL DEFAULT '';
