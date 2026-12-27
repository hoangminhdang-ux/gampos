-- Nhân viên tự đăng ký ca cho những ngày tới. shift là mã ca của quán, hoặc 'OFF' là không làm được. Xếp lịch xong vẫn giữ lại để đối chiếu.
CREATE TABLE wishes (uid TEXT NOT NULL, day TEXT NOT NULL, shift TEXT NOT NULL, at INTEGER NOT NULL, PRIMARY KEY (uid, day, shift));
CREATE INDEX wishes_day ON wishes (day);
