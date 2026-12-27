-- Sản xuất ở kho tổng (bếp tổng): đồ pha sẵn đánh dấu "nhập kho thành phẩm" thì không bung công thức khi bán mà trừ chính nó; phiếu sản xuất trừ nguyên liệu theo công thức, cộng thành phẩm theo giá vốn
ALTER TABLE ings ADD COLUMN stocked INTEGER NOT NULL DEFAULT 0;
CREATE TABLE prods (id TEXT PRIMARY KEY, day TEXT NOT NULL, store TEXT NOT NULL, ing TEXT NOT NULL, batches REAL NOT NULL, qty REAL NOT NULL, cost INTEGER NOT NULL DEFAULT 0, lines TEXT NOT NULL, note TEXT NOT NULL DEFAULT '', by TEXT NOT NULL, at INTEGER NOT NULL);
CREATE INDEX prods_day ON prods (day);
