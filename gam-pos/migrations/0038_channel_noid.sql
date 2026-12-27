-- Kênh app không cần mã đơn (ví dụ Grab Offline: khách đưa mã khuyến mãi Grab tại quầy). 1 là được bỏ trống mã đơn
ALTER TABLE channels ADD COLUMN noid INTEGER NOT NULL DEFAULT 0;
