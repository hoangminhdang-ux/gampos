-- Đơn từ app giao hàng: type = 'app', tên app và mã đơn bên app nằm ở hai cột này
ALTER TABLE orders ADD COLUMN app TEXT;
ALTER TABLE orders ADD COLUMN app_id TEXT;
