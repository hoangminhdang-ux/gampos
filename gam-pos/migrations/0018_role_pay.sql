-- Lương cơ bản đặt theo vai trò, mỗi vai trò một mức thử việc và một mức chính thức. pay_type: hour theo giờ, month theo tháng.
-- users.pay_type chép theo vai trò, users.pay không dùng nữa.
ALTER TABLE roles ADD COLUMN pay_type TEXT NOT NULL DEFAULT 'hour';
ALTER TABLE roles ADD COLUMN pay_trial INTEGER NOT NULL DEFAULT 0;
ALTER TABLE roles ADD COLUMN pay_official INTEGER NOT NULL DEFAULT 0;
UPDATE roles SET pay_type = 'month' WHERE id IN ('hr', 'purchasing', 'manager', 'office');
UPDATE users SET pay_type = (SELECT pay_type FROM roles WHERE roles.id = users.role) WHERE role IN (SELECT id FROM roles);
