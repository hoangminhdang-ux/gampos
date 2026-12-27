-- Thông tin pháp lý công ty: tên đầy đủ, mã số thuế, địa chỉ, người đại diện, email, điện thoại (in trên đơn đặt hàng, hoá đơn)
ALTER TABLE companies ADD COLUMN legal TEXT NOT NULL DEFAULT '';
ALTER TABLE companies ADD COLUMN tax TEXT NOT NULL DEFAULT '';
ALTER TABLE companies ADD COLUMN address TEXT NOT NULL DEFAULT '';
ALTER TABLE companies ADD COLUMN rep TEXT NOT NULL DEFAULT '';
ALTER TABLE companies ADD COLUMN rep_title TEXT NOT NULL DEFAULT '';
ALTER TABLE companies ADD COLUMN email TEXT NOT NULL DEFAULT '';
ALTER TABLE companies ADD COLUMN phone TEXT NOT NULL DEFAULT '';
