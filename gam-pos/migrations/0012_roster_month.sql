-- Mỗi người thuộc một cửa hàng ('' là văn phòng hoặc mọi cửa hàng) và có thể được xếp ca ở cửa hàng khác
ALTER TABLE users ADD COLUMN store TEXT NOT NULL DEFAULT '';
ALTER TABLE users ADD COLUMN title TEXT NOT NULL DEFAULT '';
ALTER TABLE clock ADD COLUMN store TEXT NOT NULL DEFAULT '';
-- Lịch tháng: mỗi người mỗi ngày một ca chính (n = 0) và một ca hỗ trợ (n = 1). shift = '' là giờ khác, lấy t1 t2 ngay tại đây.
DROP TABLE roster;
CREATE TABLE roster (uid TEXT NOT NULL, day TEXT NOT NULL, n INTEGER NOT NULL, store TEXT NOT NULL, shift TEXT NOT NULL DEFAULT '', t1 TEXT NOT NULL DEFAULT '', t2 TEXT NOT NULL DEFAULT '', PRIMARY KEY (uid, day, n));
CREATE INDEX roster_day ON roster (day);
-- OFF nghỉ tuần, P phép năm có lương, NL nghỉ lễ có lương, K không đến, T2 nửa ngày vì trễ, C2 nửa ngày vì không check in/out
CREATE TABLE marks (uid TEXT NOT NULL, day TEXT NOT NULL, code TEXT NOT NULL, PRIMARY KEY (uid, day));
CREATE TABLE holidays (day TEXT PRIMARY KEY, name TEXT NOT NULL);
INSERT INTO holidays (day, name) VALUES ('2026-11-24', 'Ngày Văn hoá Việt Nam'), ('2027-01-01', 'Tết Dương lịch');
