-- Tên đầy đủ các quán GAM (chỉ chạy trên dữ liệu GAM), kèm đổi C10 thành DBP
UPDATE stores SET name = 'DBP' WHERE id = 'store-c10' AND name = 'C10';
UPDATE users SET name = 'Cashier DBP' WHERE name = 'Cashier C10';
UPDATE stores SET full = 'GAM Coffee - Nguyễn Gia Trí' WHERE id = 'store-ngt' AND full = '';
UPDATE stores SET full = 'GAM Coffee - Điện Biên Phủ' WHERE id = 'store-c10' AND full = '';
UPDATE stores SET full = 'GAM Coffee - Trương Quốc Dung' WHERE id = 'store-tqd' AND full = '';
