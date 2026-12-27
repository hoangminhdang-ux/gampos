-- Trạng thái in theo đơn: mỗi lệnh in biết thuộc đơn nào, in gì (bill, phiếu bếp, tem); bảng prints giữ kết quả cuối (chờ, đã in, lỗi) để trang Đơn hàng hiện và cho in lại
ALTER TABLE jobs ADD COLUMN ord TEXT NOT NULL DEFAULT '';
ALTER TABLE jobs ADD COLUMN what TEXT NOT NULL DEFAULT '';
CREATE TABLE prints (ord TEXT NOT NULL, what TEXT NOT NULL, job TEXT NOT NULL DEFAULT '', st TEXT NOT NULL DEFAULT 'wait', at INTEGER NOT NULL, err TEXT NOT NULL DEFAULT '', PRIMARY KEY (ord, what));
CREATE INDEX prints_job ON prints (job);
