-- Màn hình bếp: đơn nào đã làm xong, món nào đã chạm. Đơn chưa có dòng ở đây là đơn đang chờ. ticks: vị trí các món đã làm trong đơn
CREATE TABLE kitchen (id TEXT PRIMARY KEY, store TEXT NOT NULL, ticks TEXT NOT NULL DEFAULT '[]', done INTEGER, at INTEGER NOT NULL);
