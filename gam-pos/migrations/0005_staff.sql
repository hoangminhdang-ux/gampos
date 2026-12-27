-- Vai trò và quyền. Chủ quán (owner) luôn có đủ quyền nên không nằm trong bảng.
CREATE TABLE roles (id TEXT PRIMARY KEY, name TEXT NOT NULL, perms TEXT NOT NULL);
INSERT INTO roles (id, name, perms) VALUES
  ('manager', 'Quản lý', '["sell","orders","menu","promo","staff","settings"]'),
  ('cashier', 'Thu ngân', '["sell"]'),
  ('barista', 'Pha chế', '[]');
-- Lương: 'hour' là lương theo giờ, 'month' là lương tháng
ALTER TABLE users ADD COLUMN pay_type TEXT NOT NULL DEFAULT 'hour';
ALTER TABLE users ADD COLUMN pay INTEGER NOT NULL DEFAULT 0;
CREATE TABLE shifts (id TEXT PRIMARY KEY, name TEXT NOT NULL, t1 TEXT NOT NULL, t2 TEXT NOT NULL, gone INTEGER NOT NULL DEFAULT 0);
CREATE TABLE roster (day TEXT NOT NULL, shift TEXT NOT NULL, uid TEXT NOT NULL, PRIMARY KEY (day, shift, uid));
-- Chấm công. Giờ ca được chép lại lúc vào ca nên sửa ca sau này không làm đổi công cũ.
-- ot: số phút tăng ca đã duyệt, NULL là chưa duyệt. rate: 100 ngày thường, 200 ngày nghỉ tuần, 300 ngày lễ.
CREATE TABLE clock (id TEXT PRIMARY KEY, uid TEXT NOT NULL, day TEXT NOT NULL, t_in INTEGER NOT NULL, t_out INTEGER, shift TEXT, t1 TEXT, t2 TEXT, ot INTEGER, rate INTEGER NOT NULL DEFAULT 100, note TEXT, edited TEXT);
CREATE INDEX clock_day ON clock (day, uid);
CREATE TABLE adj (id TEXT PRIMARY KEY, uid TEXT NOT NULL, month TEXT NOT NULL, amount INTEGER NOT NULL, why TEXT NOT NULL, by TEXT NOT NULL);
