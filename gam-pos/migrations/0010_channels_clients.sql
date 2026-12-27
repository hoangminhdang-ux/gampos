-- Kênh bán do quán tự quản lý. kind: 'counter' khách trả tại quán, 'app' khách trả qua app và đơn có mã riêng.
CREATE TABLE channels (id TEXT PRIMARY KEY, name TEXT NOT NULL, kind TEXT NOT NULL DEFAULT 'counter', pos INTEGER NOT NULL DEFAULT 0, gone INTEGER NOT NULL DEFAULT 0);
INSERT INTO channels (id, name, kind, pos) VALUES ('dine_in', 'Tại quán', 'counter', 0), ('takeaway', 'Mang đi', 'counter', 1), ('shopee', 'Shopee', 'app', 2), ('grab', 'Grab', 'app', 3), ('be', 'Be', 'app', 4);
-- Quán bán những kênh nào. Kênh mới tạo chưa bán ở đâu cho tới khi được chọn trong cửa hàng. Cột off cũ không dùng nữa.
ALTER TABLE stores ADD COLUMN channels TEXT NOT NULL DEFAULT '[]';
UPDATE stores SET channels = '["dine_in","takeaway","shopee","grab","be"]';
ALTER TABLE stores DROP COLUMN off;
-- Đơn giữ mã kênh và tên kênh lúc bán
ALTER TABLE orders ADD COLUMN ch TEXT NOT NULL DEFAULT '';
ALTER TABLE orders ADD COLUMN ch_name TEXT NOT NULL DEFAULT '';
UPDATE orders SET ch = CASE type WHEN 'app' THEN lower(COALESCE(app, '')) ELSE type END, ch_name = CASE type WHEN 'app' THEN COALESCE(app, '') WHEN 'takeaway' THEN 'Mang đi' ELSE 'Tại quán' END;
DELETE FROM settings WHERE k = 'apps';
-- Khách hàng, nhận ra nhau bằng số điện thoại. find là tên bỏ dấu + số điện thoại để tìm.
CREATE TABLE clients (id TEXT PRIMARY KEY, phone TEXT NOT NULL UNIQUE, name TEXT NOT NULL DEFAULT '', note TEXT NOT NULL DEFAULT '', find TEXT NOT NULL DEFAULT '', created INTEGER NOT NULL);
ALTER TABLE orders ADD COLUMN client TEXT;
CREATE INDEX orders_client ON orders (client) WHERE client IS NOT NULL;
UPDATE roles SET perms = json_insert(perms, '$[#]', 'clients') WHERE id = 'manager';
