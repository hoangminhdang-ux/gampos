-- Phí sàn app riêng từng cửa hàng: {"mã kênh": phần trăm}. Cửa hàng không ghi thì lấy phí chung của kênh (channels.fee)
ALTER TABLE stores ADD COLUMN fees TEXT NOT NULL DEFAULT '{}';
