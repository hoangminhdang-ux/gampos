-- Tăng ca: nhân viên tự đăng ký (claim), Quản lý duyệt. ot trống là chờ duyệt, ot = 0 mà claim > 0 là không duyệt, ot > 0 là số phút được duyệt.
ALTER TABLE clock ADD COLUMN ot_why TEXT;
ALTER TABLE clock ADD COLUMN ot_by TEXT;
INSERT OR IGNORE INTO settings (k, v) VALUES ('ot_whys', 'Đông khách, Thay người nghỉ, Đóng cửa trễ, Chuẩn bị hàng');
