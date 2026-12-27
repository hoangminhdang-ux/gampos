-- Ảnh món, mỗi món một ảnh JPEG vuông 600px. items.pic là lần đổi ảnh gần nhất, 0 là chưa có ảnh
ALTER TABLE items ADD COLUMN pic INTEGER NOT NULL DEFAULT 0;
CREATE TABLE photos (item TEXT PRIMARY KEY, data TEXT NOT NULL);
