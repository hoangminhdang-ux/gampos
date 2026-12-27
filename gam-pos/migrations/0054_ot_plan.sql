-- Tăng ca và ngày off (yêu cầu của quản lý):
-- roster.ot = 1: ca tăng ca Quản lý xếp trước; làm ca này thì giờ trong ca tự tính tăng ca, không cần duyệt
-- clock.plan_ot = 1: lần vào ca này thuộc ca tăng ca đã xếp
-- clock.plus: phút làm dư Quản lý duyệt tính lương giờ thường (không phải tăng ca)
ALTER TABLE roster ADD COLUMN ot INTEGER NOT NULL DEFAULT 0;
ALTER TABLE clock ADD COLUMN plan_ot INTEGER NOT NULL DEFAULT 0;
ALTER TABLE clock ADD COLUMN plus INTEGER NOT NULL DEFAULT 0;
