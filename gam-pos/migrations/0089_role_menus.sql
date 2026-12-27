-- Vai trò: các mục Admin được thấy (JSON danh sách mã mục; NULL = thấy mọi mục mà quyền cho phép)
ALTER TABLE roles ADD COLUMN menus TEXT;
-- Công ty mẹ thu phí quản lý từ công ty khác: JSON { "<company id>": { kind: 'fix' | 'pct', value, base: 'gross' | 'net' } }
ALTER TABLE companies ADD COLUMN mfee TEXT NOT NULL DEFAULT '';
