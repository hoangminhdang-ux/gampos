ALTER TABLE ings ADD COLUMN batch REAL NOT NULL DEFAULT 0; -- hàng tự làm (own): một mẻ chuẩn ra bao nhiêu đơn vị kho; đồ pha sẵn vẫn dùng pack
ALTER TABLE prods ADD COLUMN std REAL NOT NULL DEFAULT 0; -- sản lượng theo công thức chuẩn, để tính hao hụt; 0 = chưa có công thức
