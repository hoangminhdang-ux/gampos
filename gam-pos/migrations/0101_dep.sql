-- Khấu hao tài sản cố định: số tháng khấu hao đều (0 = chưa đặt, không tính); P&L trừ khấu hao hàng tháng từ ngày mua
ALTER TABLE gear ADD COLUMN life INTEGER NOT NULL DEFAULT 0;
