-- Tem in khi bếp bấm bắt đầu làm. made: món nào đã bắt đầu, lúc nào; cùng at là cùng một mẻ. Khoá chính chặn hai iPad in trùng tem
CREATE TABLE made (id TEXT NOT NULL, line INTEGER NOT NULL, at INTEGER NOT NULL, PRIMARY KEY (id, line));
-- tlate 1: in tem khi bếp bắt đầu làm. 0: in ngay khi thu tiền
ALTER TABLE stores ADD COLUMN tlate INTEGER NOT NULL DEFAULT 1;
