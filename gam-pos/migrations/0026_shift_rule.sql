-- Quy định chia đều ca: trong một tuần (thứ hai tới chủ nhật) mỗi người làm cùng một ca tối đa bấy nhiêu ngày. 0 là không giới hạn.
ALTER TABLE stores ADD COLUMN same_max INTEGER NOT NULL DEFAULT 3;
