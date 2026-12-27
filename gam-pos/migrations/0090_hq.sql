-- Công ty mẹ (headquarter): quản lý toàn hệ thống, thu phí quản lý từ các công ty nhượng quyền. Chỉ một công ty
ALTER TABLE companies ADD COLUMN hq INTEGER NOT NULL DEFAULT 0;
