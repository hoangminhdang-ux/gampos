-- Chỉ thu ngân (và người có quyền khác) đăng nhập. Nhân viên cửa hàng không đăng nhập, chỉ check in trên máy thu ngân.
INSERT INTO roles (id, name, perms) VALUES ('cashier', 'Thu ngân', '["sell"]') ON CONFLICT(id) DO NOTHING;
UPDATE roles SET perms = '[]' WHERE id = 'store';
UPDATE users SET ver = ver + 1 WHERE role = 'store';
