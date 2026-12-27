-- Nhóm món là dịch vụ (thuê phòng họp, thuê TV...): trang đặt món đưa vào mục Dịch vụ ở menu trái, không nằm chung danh sách đồ uống
ALTER TABLE cats ADD COLUMN service INTEGER NOT NULL DEFAULT 0;
UPDATE cats SET service = 1 WHERE name = 'Cho thuê';
