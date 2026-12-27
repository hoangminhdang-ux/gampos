-- Tên ngắn nhà cung cấp (hiện trong danh sách đơn mua, ô chọn); trống thì dùng tên đầy đủ
ALTER TABLE sups ADD COLUMN short TEXT NOT NULL DEFAULT '';
