-- Nhóm nguyên liệu (Cà phê, Trà, Bao bì…): chỉ để sắp xếp, lọc, kiểm kê theo kệ. Loại (nguyên liệu/bao bì/pha sẵn) vẫn giữ để tính giá vốn
CREATE TABLE IF NOT EXISTS ing_groups (id TEXT PRIMARY KEY, name TEXT NOT NULL, pos INTEGER NOT NULL DEFAULT 0, gone INTEGER NOT NULL DEFAULT 0);
ALTER TABLE ings ADD COLUMN grp TEXT NOT NULL DEFAULT '';
