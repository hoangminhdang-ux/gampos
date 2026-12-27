-- Kho tổng (cửa hàng chỉ nhập, xuất kho, không bán) và sổ chuyển kho: nội bộ cùng công ty, hoặc bán cho công ty khác (sinh hoá đơn mua bên nhận)
ALTER TABLE stores ADD COLUMN depot INTEGER NOT NULL DEFAULT 0;
CREATE TABLE xfers (id TEXT PRIMARY KEY, day TEXT NOT NULL, src TEXT NOT NULL, dst TEXT NOT NULL, kind TEXT NOT NULL DEFAULT 'move', lines TEXT NOT NULL, cost INTEGER NOT NULL DEFAULT 0, total INTEGER NOT NULL DEFAULT 0, markup REAL NOT NULL DEFAULT 0, inv TEXT NOT NULL DEFAULT '', note TEXT NOT NULL DEFAULT '', by TEXT NOT NULL, at INTEGER NOT NULL);
CREATE INDEX xfers_day ON xfers (day);
