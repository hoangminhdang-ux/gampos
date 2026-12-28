-- Lịch thanh toán mua hàng của công ty: JSON {kind: now|weekly|monthly|days, dow 1-7 (1=Thứ 2), dom 1-31, days}. Hoá đơn mua không ghi hạn thì tự tính từ đây
ALTER TABLE companies ADD COLUMN pay_terms TEXT NOT NULL DEFAULT '';
