-- Khách tạo sẵn kèm mẫu dữ liệu ban đầu (cooky: 3 thương hiệu, kênh sàn, 18 bếp)
ALTER TABLE tenants ADD COLUMN preset TEXT NOT NULL DEFAULT '';
