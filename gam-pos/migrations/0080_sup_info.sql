-- Nhà cung cấp: mã số thuế, địa chỉ, người liên hệ, email, tài khoản ngân hàng (hiện khi trả tiền, in trên đơn đặt)
ALTER TABLE sups ADD COLUMN tax TEXT NOT NULL DEFAULT '';
ALTER TABLE sups ADD COLUMN address TEXT NOT NULL DEFAULT '';
ALTER TABLE sups ADD COLUMN contact TEXT NOT NULL DEFAULT '';
ALTER TABLE sups ADD COLUMN email TEXT NOT NULL DEFAULT '';
ALTER TABLE sups ADD COLUMN bank_bin TEXT NOT NULL DEFAULT '';
ALTER TABLE sups ADD COLUMN bank_acc TEXT NOT NULL DEFAULT '';
ALTER TABLE sups ADD COLUMN bank_name TEXT NOT NULL DEFAULT '';
