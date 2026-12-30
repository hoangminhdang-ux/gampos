ALTER TABLE ing_prices ADD COLUMN store TEXT NOT NULL DEFAULT ''; -- '' = giá chung; có mã cửa hàng/kho = giá bình quân riêng của nơi đó
ALTER TABLE ing_prices ADD COLUMN auto INTEGER NOT NULL DEFAULT 0; -- 1 = máy tự tính bình quân sau mỗi lần nhập, 0 = người nhập tay (áp cho mọi nơi)
ALTER TABLE ledger ADD COLUMN via TEXT NOT NULL DEFAULT ''; -- dòng trừ này đến từ đồ pha sẵn nào
ALTER TABLE ledger ADD COLUMN via_qty REAL; -- lượng đồ pha sẵn đã dùng trong dòng bill đó
ALTER TABLE xfers ADD COLUMN st TEXT NOT NULL DEFAULT 'done'; -- sent: đang giao, diff: quán nhận lệch chờ kho xác nhận, done: xong
ALTER TABLE xfers ADD COLUMN got_at INTEGER;
ALTER TABLE xfers ADD COLUMN got_by TEXT NOT NULL DEFAULT '';
ALTER TABLE xfers ADD COLUMN fix_at INTEGER;
ALTER TABLE xfers ADD COLUMN fix_by TEXT NOT NULL DEFAULT '';
CREATE TABLE xfer_fixes (id INTEGER PRIMARY KEY AUTOINCREMENT, xfer TEXT NOT NULL, src TEXT NOT NULL, dst TEXT NOT NULL, ing TEXT NOT NULL, sent REAL NOT NULL, got REAL NOT NULL, diff REAL NOT NULL, why TEXT NOT NULL DEFAULT '', note TEXT NOT NULL DEFAULT '', by TEXT NOT NULL, at INTEGER NOT NULL); -- nhật ký kho tổng điều chỉnh theo số quán thực nhận, chỉ ghi thêm
ALTER TABLE prods ADD COLUMN rev_at INTEGER; -- phiếu đã đảo: vẫn giữ để tra
ALTER TABLE prods ADD COLUMN rev_by TEXT NOT NULL DEFAULT '';
ALTER TABLE count_lines ADD COLUMN why TEXT NOT NULL DEFAULT '';
ALTER TABLE count_lines ADD COLUMN price REAL; -- đơn giá tồn đầu (theo đơn vị kho), chỉ phiếu tồn đầu kỳ
ALTER TABLE count_lines ADD COLUMN cost REAL; -- đơn giá lúc duyệt
ALTER TABLE count_lines ADD COLUMN ok_at INTEGER;
CREATE TABLE count_tpls (store TEXT NOT NULL, scope TEXT NOT NULL, ings TEXT NOT NULL, by TEXT NOT NULL DEFAULT '', at INTEGER NOT NULL DEFAULT 0, PRIMARY KEY (store, scope)); -- danh sách mã cần đếm của từng quán
ALTER TABLE stores ADD COLUMN einv_from TEXT NOT NULL DEFAULT ''; -- chỉ phát hành hoá đơn điện tử cho bill từ ngày này
UPDATE roles SET perms = json_insert(perms, '$[#]', 'einv') WHERE id = 'accounting' AND perms NOT LIKE '%"einv"%';
