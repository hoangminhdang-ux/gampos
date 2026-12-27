-- Hai vị trí: Thử việc và Chính thức. since: ngày bắt đầu chính thức, '' là còn thử việc.
ALTER TABLE users ADD COLUMN since TEXT NOT NULL DEFAULT '';
