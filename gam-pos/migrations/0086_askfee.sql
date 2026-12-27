-- Kênh app mà thu ngân thấy ngay số app trừ trên đơn (Shopee): bật để Cashier hỏi thêm ô "App trừ" trên từng bill; để trống thì tính theo % như Grab
ALTER TABLE channels ADD COLUMN askfee INTEGER NOT NULL DEFAULT 0;
-- Phần app trừ vượt hợp đồng (+VAT): phí chương trình/khuyến mãi app mà quán góp, tách ra để biết góp bao nhiêu
ALTER TABLE orders ADD COLUMN fee_x INTEGER NOT NULL DEFAULT 0;
