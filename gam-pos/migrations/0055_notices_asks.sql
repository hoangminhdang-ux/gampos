-- Thông báo của Quản lý tới nhân viên (kèm một file), ai đã đọc, máy nhận thông báo đẩy của nhân viên
CREATE TABLE notices (id TEXT PRIMARY KEY, title TEXT NOT NULL, body TEXT NOT NULL DEFAULT '', store TEXT NOT NULL DEFAULT '', at INTEGER NOT NULL, by TEXT, gone INTEGER NOT NULL DEFAULT 0, file_name TEXT, file_type TEXT, file_size INTEGER);
CREATE TABLE notice_files (id TEXT PRIMARY KEY, data TEXT NOT NULL);
CREATE TABLE notice_reads (nid TEXT NOT NULL, uid TEXT NOT NULL, at INTEGER NOT NULL, PRIMARY KEY (nid, uid));
CREATE TABLE staff_push (endpoint TEXT PRIMARY KEY, uid TEXT NOT NULL, at INTEGER NOT NULL);
CREATE INDEX staff_push_uid ON staff_push (uid);
-- Đơn từ: đi trễ, về sớm, quên chấm công. t, t2: giờ (HH:MM)
CREATE TABLE asks (id TEXT PRIMARY KEY, uid TEXT NOT NULL, kind TEXT NOT NULL, day TEXT NOT NULL, t TEXT, t2 TEXT, why TEXT NOT NULL DEFAULT '', at INTEGER NOT NULL, status TEXT NOT NULL DEFAULT 'wait', by TEXT, done INTEGER, note TEXT);
CREATE INDEX asks_uid ON asks (uid, day);
CREATE INDEX asks_wait ON asks (status, day);
-- Khách tại quầy quét mã QR trên bill để theo dõi món: máy nhận thông báo của đơn đó
CREATE TABLE track_push (id TEXT PRIMARY KEY, push TEXT NOT NULL, at INTEGER NOT NULL);
-- Số ngày phép năm của từng người, trống là 12
ALTER TABLE users ADD COLUMN leave_days REAL;
