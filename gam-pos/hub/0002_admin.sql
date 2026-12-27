-- Trang quản trị GAMPOS: mật khẩu của chủ (chỉ lưu dạng băm) và nhật ký đổi gói của từng khách
CREATE TABLE boss (id INTEGER PRIMARY KEY CHECK (id = 1), salt TEXT NOT NULL, hash TEXT NOT NULL, ver INTEGER NOT NULL DEFAULT 1, at INTEGER NOT NULL,
  client TEXT NOT NULL DEFAULT '', -- mã Client ID của nút Đăng nhập Google, không phải bí mật
  email TEXT NOT NULL DEFAULT '');  -- Gmail đã nối. Nối rồi thì hết dùng mật khẩu
CREATE TABLE log (slug TEXT NOT NULL, at INTEGER NOT NULL, what TEXT NOT NULL);
CREATE INDEX log_slug ON log (slug, at);
