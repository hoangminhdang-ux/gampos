-- Cấu trúc kho: mỗi cửa hàng thuộc một kho tổng (depot_of, trống = kho tổng duy nhất nếu có); markup riêng khi kho tổng khác công ty bán cho cửa hàng (NULL = dùng mức chung xfer_markup)
ALTER TABLE stores ADD COLUMN depot_of TEXT NOT NULL DEFAULT '';
ALTER TABLE stores ADD COLUMN markup REAL;
