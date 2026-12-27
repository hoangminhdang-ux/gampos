-- Mô tả của dịch vụ (phòng họp, TV...): khách đọc trên trang đặt món. Sửa ở Admin › Bán hàng › Dịch vụ
ALTER TABLE items ADD COLUMN descr TEXT NOT NULL DEFAULT '';
