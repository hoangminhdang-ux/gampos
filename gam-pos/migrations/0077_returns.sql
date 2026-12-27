-- Trả hàng nhà cung cấp: theo phiếu nhập, trừ kho (RETURN), giảm tiền phiếu nhập và hoá đơn chưa trả
CREATE TABLE rets (id TEXT PRIMARY KEY, grn TEXT NOT NULL, sup TEXT NOT NULL, store TEXT NOT NULL, day TEXT NOT NULL, lines TEXT NOT NULL, total INTEGER NOT NULL, note TEXT NOT NULL DEFAULT '', by TEXT NOT NULL, at INTEGER NOT NULL);
CREATE INDEX rets_day ON rets (day);
