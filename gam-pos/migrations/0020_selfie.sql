-- Ảnh selfie lúc vào ca và ra ca, tự xoá sau 15 ngày. img: ảnh lớn, small: ảnh nhỏ hiện trong danh sách chấm công.
CREATE TABLE shots (clock TEXT NOT NULL, kind TEXT NOT NULL, at INTEGER NOT NULL, img TEXT NOT NULL, small TEXT NOT NULL, PRIMARY KEY (clock, kind));
CREATE INDEX shots_at ON shots (at);
-- 1 có chụp, 0 không chụp được, NULL là công cũ hoặc công nhập tay. Giữ lại sau khi ảnh đã xoá.
ALTER TABLE clock ADD COLUMN photo_in INTEGER;
ALTER TABLE clock ADD COLUMN photo_out INTEGER;
