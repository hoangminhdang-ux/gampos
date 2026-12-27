-- Bảng lương kế toán đã trả (nhập từ file lương): tháng nào có thì Lương, P&L, Chi tiêu lấy số này thay cho số tính từ chấm công
-- gross = tổng thu nhập, ot = lương tăng ca (nằm trong gross), ins = BHXH/BHYT/BHTN + công đoàn công ty chịu, net = thực lãnh
CREATE TABLE pay_hist (uid TEXT NOT NULL, month TEXT NOT NULL, gross INTEGER NOT NULL DEFAULT 0, ot INTEGER NOT NULL DEFAULT 0, ins INTEGER NOT NULL DEFAULT 0, net INTEGER NOT NULL DEFAULT 0, src TEXT NOT NULL DEFAULT '', PRIMARY KEY (uid, month));
