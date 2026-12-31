-- Công ty trả lương cho nhân viên văn phòng, trống là theo công ty của người đó. Chỉ dùng để tính chi phí lương, không đổi quyền xem
ALTER TABLE users ADD COLUMN payco TEXT NOT NULL DEFAULT '';
-- Số phút tăng ca trong bảng lương kế toán, để cảnh báo khi vượt 40 giờ một tháng
ALTER TABLE pay_hist ADD COLUMN ot_min INTEGER NOT NULL DEFAULT 0;
