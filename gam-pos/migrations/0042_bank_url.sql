-- Trang ngân hàng của công ty (tài khoản chỉ xem), nút Ngân hàng trên Cashier mở trang này để thu ngân kiểm tiền chuyển khoản
ALTER TABLE companies ADD COLUMN bank_url TEXT NOT NULL DEFAULT '';
