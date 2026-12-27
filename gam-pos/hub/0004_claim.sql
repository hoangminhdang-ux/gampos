-- Khách do GAMPOS tạo sẵn: chưa có chủ quán. claim là mã trong đường link mời, ai có link mới đặt được PIN chủ quán, dùng một lần
ALTER TABLE tenants ADD COLUMN claim TEXT NOT NULL DEFAULT '';
