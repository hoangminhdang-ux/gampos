-- Bill đang treo ở bàn: món gửi bếp dần, cuối mới thanh toán. Thanh toán xong thì thành đơn (orders) với cùng id, dòng này bị xoá
CREATE TABLE tabs (id TEXT PRIMARY KEY, store TEXT NOT NULL, tbl TEXT NOT NULL, opened INTEGER NOT NULL, by TEXT NOT NULL, lines TEXT NOT NULL DEFAULT '[]', note TEXT NOT NULL DEFAULT '', guests INTEGER NOT NULL DEFAULT 0, at INTEGER NOT NULL);
CREATE INDEX tabs_store ON tabs (store);
