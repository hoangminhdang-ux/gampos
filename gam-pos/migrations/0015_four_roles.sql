-- Bốn vai trò: Quản lý (tài khoản owner, đủ mọi quyền), HR, Thu ngân, Nhân viên. Thêm vai trò khác ở Admin › Nhân viên › Phân quyền.
INSERT INTO roles (id, name, perms) VALUES ('hr', 'HR', '["staff","pay"]') ON CONFLICT(id) DO NOTHING;
UPDATE roles SET name = 'Nhân viên' WHERE id = 'store';
DELETE FROM roles WHERE id IN ('manager', 'office') AND NOT EXISTS (SELECT 1 FROM users WHERE users.role = roles.id);
