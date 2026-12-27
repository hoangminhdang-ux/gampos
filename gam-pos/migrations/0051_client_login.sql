-- Tài khoản khách trên app đặt món: dùng luôn bảng clients (khách thân thiết, khoá theo số điện thoại). Số điện thoại là tên đăng nhập, mật khẩu băm PBKDF2.
-- Chưa xác minh số (verified = 0): sau này thêm bước xác minh bên trong tài khoản
ALTER TABLE clients ADD COLUMN pass TEXT NOT NULL DEFAULT '';
ALTER TABLE clients ADD COLUMN salt TEXT NOT NULL DEFAULT '';
ALTER TABLE clients ADD COLUMN fails INTEGER NOT NULL DEFAULT 0;
ALTER TABLE clients ADD COLUMN lock_until INTEGER NOT NULL DEFAULT 0;
ALTER TABLE clients ADD COLUMN verified INTEGER NOT NULL DEFAULT 0;
ALTER TABLE clients ADD COLUMN email TEXT NOT NULL DEFAULT '';
