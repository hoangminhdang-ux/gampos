-- Loại sản phẩm theo nhóm: food (đồ ăn uống), space (cho thuê không gian, thiết bị), partner (hàng ký gửi đối tác, có % chia); cột service cũ giữ đồng bộ với space
ALTER TABLE cats ADD COLUMN ptype TEXT NOT NULL DEFAULT 'food';
ALTER TABLE cats ADD COLUMN share REAL NOT NULL DEFAULT 0;
UPDATE cats SET ptype = 'space' WHERE service = 1;
