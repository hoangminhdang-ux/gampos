-- Nhân viên xin nghỉ một ngày đã được xếp ca. status: wait chờ duyệt, ok đã duyệt (code: OFF không lương, P phép năm), no không duyệt. Duyệt thì ca được gỡ khỏi lịch để người khác đăng ký.
CREATE TABLE leaves (uid TEXT NOT NULL, day TEXT NOT NULL, why TEXT NOT NULL, at INTEGER NOT NULL, status TEXT NOT NULL DEFAULT 'wait', code TEXT, by TEXT, done INTEGER, PRIMARY KEY (uid, day));
CREATE INDEX leaves_wait ON leaves (status, day);
INSERT OR IGNORE INTO settings (k, v) VALUES ('off_whys', 'Bị ốm, Việc gia đình, Lịch học, Việc cá nhân');
