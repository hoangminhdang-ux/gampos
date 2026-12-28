-- Dòng tiền: mốc số dư thật của từng công ty (bank: tài khoản ngân hàng, cash: tiền mặt / két các quán) và chuyển tiền két → ngân hàng (move, amount âm là rút ngược). sys: số hệ thống tính tới ngày đó lúc chốt, để thấy lệch
CREATE TABLE cash_marks (id TEXT PRIMARY KEY, company TEXT NOT NULL, kind TEXT NOT NULL, day TEXT NOT NULL, amount INTEGER NOT NULL, sys INTEGER NOT NULL DEFAULT 0, note TEXT NOT NULL DEFAULT '', by TEXT NOT NULL, at INTEGER NOT NULL);
CREATE INDEX cash_marks_co ON cash_marks (company, kind, day);
