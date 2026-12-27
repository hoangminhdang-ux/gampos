-- Số bàn: cửa hàng có bao nhiêu bàn (0 là không chọn bàn). Đơn tại quán ghi số bàn khách ngồi
ALTER TABLE stores ADD COLUMN tables INTEGER NOT NULL DEFAULT 0;
ALTER TABLE orders ADD COLUMN tbl TEXT NOT NULL DEFAULT '';
