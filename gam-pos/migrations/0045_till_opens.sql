-- Ca làm của thu ngân. Mở ca: đếm két và so với số ca trước để lại. till là lần kết ca đóng ca này, trống là ca đang mở. want trống là chưa có ca trước để so
CREATE TABLE till_opens (id TEXT PRIMARY KEY, store TEXT NOT NULL, day TEXT NOT NULL, at INTEGER NOT NULL, by TEXT NOT NULL, open INTEGER NOT NULL, want INTEGER, diff INTEGER NOT NULL DEFAULT 0, note TEXT NOT NULL DEFAULT '', till TEXT);
CREATE INDEX till_opens_store ON till_opens (store, at);
-- Kết ca lưu thêm: ca nào, ai mở, lệch lúc mở ca, và bảng tổng của ca (số đơn, doanh thu theo cách trả, theo kênh) để in lại
ALTER TABLE tills ADD COLUMN shift TEXT;
ALTER TABLE tills ADD COLUMN open_by TEXT NOT NULL DEFAULT '';
ALTER TABLE tills ADD COLUMN open_diff INTEGER NOT NULL DEFAULT 0;
ALTER TABLE tills ADD COLUMN sum TEXT NOT NULL DEFAULT '{}';
