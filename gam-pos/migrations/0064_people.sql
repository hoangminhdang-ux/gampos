-- Sức chứa của dịch vụ phòng: số người tối đa (0 = chưa ghi). Trang Dịch vụ và Meet at Cafe lọc phòng theo số người
ALTER TABLE items ADD COLUMN people INTEGER NOT NULL DEFAULT 0;
