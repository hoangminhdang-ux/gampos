-- Yêu cầu hai cấp: cửa hàng xin hàng kho tổng (kind 'supply', xong bằng phiếu chuyển kho), kho tổng xin mua (kind 'buy', xong bằng đơn đặt)
ALTER TABLE prs ADD COLUMN kind TEXT NOT NULL DEFAULT 'buy';
