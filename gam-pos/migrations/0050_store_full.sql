-- Tên đầy đủ của cửa hàng (vd. "GAM Coffee - Nguyễn Gia Trí"), hiện cho khách. Cột name là tên ngắn (NGT), dùng trong Cashier, Admin, báo cáo
ALTER TABLE stores ADD COLUMN full TEXT NOT NULL DEFAULT '';
