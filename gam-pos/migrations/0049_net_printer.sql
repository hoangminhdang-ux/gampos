-- Máy in bill nối qua Internet: cloud gửi thẳng lệnh ESC/POS tới địa chỉ:cổng (router mở cổng tới máy in, cổng 9100). Trống là không dùng
ALTER TABLE stores ADD COLUMN net TEXT NOT NULL DEFAULT '';
