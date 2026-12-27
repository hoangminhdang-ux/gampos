-- Đơn đã xoá: giữ nguyên toàn bộ đơn trong data, kèm ai xoá, lúc nào, lý do gì. Không có chỗ nào trong app sửa hay xoá bảng này.
CREATE TABLE trash (id TEXT PRIMARY KEY, day TEXT NOT NULL, store TEXT NOT NULL, no INTEGER NOT NULL, total INTEGER NOT NULL, data TEXT NOT NULL, del_at INTEGER NOT NULL, del_by TEXT NOT NULL, del_uid TEXT NOT NULL, del_why TEXT NOT NULL);
CREATE INDEX trash_at ON trash (del_at);
CREATE INDEX trash_no ON trash (day, store, no);
