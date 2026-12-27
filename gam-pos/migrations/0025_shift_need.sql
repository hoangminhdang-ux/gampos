-- Số người cần cho mỗi ca. Đủ số này thì nhân viên khác không đăng ký được nữa.
ALTER TABLE shifts ADD COLUMN need INTEGER NOT NULL DEFAULT 2;
