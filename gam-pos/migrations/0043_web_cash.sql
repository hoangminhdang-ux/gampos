-- Đơn khách tự gọi trên web: cách trả tiền. cash: trả tiền mặt ở quầy, transfer: chuyển khoản theo mã QR
ALTER TABLE web_orders ADD COLUMN pay TEXT NOT NULL DEFAULT 'transfer';
