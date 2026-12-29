-- R&D: món bếp đang thử. rd = '' món thật; 'try' đang thử, 'ok' đã duyệt, 'no' bỏ. Món thử không bán ở Cashier, web; dùng chung công thức, giá nguyên liệu
ALTER TABLE items ADD COLUMN rd TEXT NOT NULL DEFAULT '';
ALTER TABLE items ADD COLUMN rd_note TEXT NOT NULL DEFAULT '';
