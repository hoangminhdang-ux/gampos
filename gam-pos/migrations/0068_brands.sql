-- Thương hiệu: một bếp/quán bán nhiều thương hiệu (cloud kitchen). Không tạo thương hiệu nào thì mọi thứ như cũ.
-- cats.brand: nhóm món thuộc thương hiệu nào ('' = chung). channels.brand: gian hàng sàn của thương hiệu nào. orders.brand: ghi lúc tạo đơn
CREATE TABLE brands (id TEXT PRIMARY KEY, name TEXT NOT NULL, color TEXT NOT NULL DEFAULT '', pic INTEGER NOT NULL DEFAULT 0, pos INTEGER NOT NULL DEFAULT 0, gone INTEGER NOT NULL DEFAULT 0);
ALTER TABLE cats ADD COLUMN brand TEXT NOT NULL DEFAULT '';
ALTER TABLE channels ADD COLUMN brand TEXT NOT NULL DEFAULT '';
ALTER TABLE orders ADD COLUMN brand TEXT NOT NULL DEFAULT '';
-- stores.city: thành phố/khu vực, để gom cửa hàng khi có nhiều (Hà Nội, Sài Gòn)
ALTER TABLE stores ADD COLUMN city TEXT NOT NULL DEFAULT '';
