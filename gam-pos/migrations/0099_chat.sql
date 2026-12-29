-- Tin nhắn nội bộ 1-1 giữa người dùng GAMPOS. th: mã cuộc = hai uid sắp xếp nối bằng '|'. ref: ngữ cảnh (đơn, phiếu) dạng chữ ngắn. msg_seen: lần đọc cuối của mỗi người trong mỗi cuộc, để đếm chưa đọc
CREATE TABLE msgs (id TEXT PRIMARY KEY, th TEXT NOT NULL, uid TEXT NOT NULL, name TEXT NOT NULL, text TEXT NOT NULL, ref TEXT NOT NULL DEFAULT '', at INTEGER NOT NULL);
CREATE INDEX msgs_th ON msgs (th, at);
CREATE TABLE msg_seen (uid TEXT NOT NULL, th TEXT NOT NULL, at INTEGER NOT NULL, PRIMARY KEY (uid, th));
