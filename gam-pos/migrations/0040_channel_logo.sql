-- Logo kênh bán, lưu trong bảng photos với khoá 'ch:' + mã kênh. channels.pic là lần đổi logo gần nhất, 0 là chưa có
ALTER TABLE channels ADD COLUMN pic INTEGER NOT NULL DEFAULT 0;
