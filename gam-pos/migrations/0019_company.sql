-- Mỗi người thuộc một công ty. Người ở cửa hàng thì theo công ty của cửa hàng, văn phòng thì chọn; '' là mọi công ty.
ALTER TABLE users ADD COLUMN company TEXT NOT NULL DEFAULT '';
UPDATE users SET company = COALESCE((SELECT company FROM stores WHERE stores.id = users.store), '') WHERE store <> '';
INSERT INTO roles (id, name, perms, pay_type) VALUES ('accounting', 'Kế toán', '["orders","report"]', 'month') ON CONFLICT(id) DO NOTHING;
