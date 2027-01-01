-- Khách đăng nhập User App bằng email và mã 6 số. email_ok = 1: email đã xác minh bằng mã, là tên đăng nhập của tài khoản
ALTER TABLE clients ADD COLUMN email_ok INTEGER NOT NULL DEFAULT 0;
CREATE UNIQUE INDEX clients_email ON clients (email) WHERE email_ok = 1;
-- k: 'm:<email>' mã đang chờ nhập, 'ip:', 'all:' đếm số lần gửi, 'key' khoá ký phiên đăng nhập của khách (máy chủ tự tạo)
CREATE TABLE otps (k TEXT PRIMARY KEY, code TEXT NOT NULL DEFAULT '', exp INTEGER NOT NULL DEFAULT 0, tries INTEGER NOT NULL DEFAULT 0, at INTEGER NOT NULL DEFAULT 0, n INTEGER NOT NULL DEFAULT 0);
