-- Đánh giá nhân viên theo tháng: 100 điểm đầu tháng, khen +10, nhắc nhở -20, tối đa 200, tối thiểu 100.
-- st: new (nhân viên chưa phản hồi), ok (chấp nhận), appeal (khiếu nại, chờ Quản lý), kept (Quản lý giữ nguyên), void (Quản lý duyệt khiếu nại, bỏ điểm)
CREATE TABLE scores (id TEXT PRIMARY KEY, uid TEXT NOT NULL, month TEXT NOT NULL, kind TEXT NOT NULL, pts INTEGER NOT NULL, note TEXT NOT NULL DEFAULT '', by TEXT, at INTEGER NOT NULL, st TEXT NOT NULL DEFAULT 'new', appeal TEXT, appeal_at INTEGER, verdict_by TEXT, verdict_at INTEGER, verdict_note TEXT);
CREATE INDEX scores_uid ON scores (uid, month);
-- Đơn từ: xin nghỉ phép nhiều ngày (day..day2) và file đính kèm (ảnh, PDF)
ALTER TABLE asks ADD COLUMN day2 TEXT;
ALTER TABLE asks ADD COLUMN file_name TEXT;
ALTER TABLE asks ADD COLUMN file_type TEXT;
ALTER TABLE asks ADD COLUMN file_size INTEGER;
CREATE TABLE ask_files (id TEXT PRIMARY KEY, data TEXT NOT NULL);
-- Chỉ Quản lý (owner) mới hủy bill được: bỏ quyền void khỏi mọi vai trò
UPDATE roles SET perms = (SELECT COALESCE(json_group_array(value), '[]') FROM json_each(roles.perms) WHERE value <> 'void');
