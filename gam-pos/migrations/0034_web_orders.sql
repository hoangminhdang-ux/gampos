-- Khách tự gọi món ở gamcoffee.com, trả bằng chuyển khoản. Đơn nằm ở đây chờ thu ngân nhận tiền. Nhận xong thì thành đơn thường trong bảng orders, cùng mã id
CREATE TABLE web_orders (
  id TEXT PRIMARY KEY, store TEXT NOT NULL, day TEXT NOT NULL, no INTEGER NOT NULL, at INTEGER NOT NULL, ch TEXT NOT NULL,
  name TEXT NOT NULL, phone TEXT NOT NULL DEFAULT '', lines TEXT NOT NULL, discount INTEGER NOT NULL DEFAULT 0, cuts TEXT NOT NULL DEFAULT '[]',
  total INTEGER NOT NULL, memo TEXT NOT NULL, said INTEGER, st TEXT NOT NULL DEFAULT 'wait', why TEXT NOT NULL DEFAULT '', by TEXT NOT NULL DEFAULT '',
  push TEXT -- địa chỉ để gửi thông báo tới điện thoại khách
);
CREATE INDEX web_wait ON web_orders (store, st, at);
-- web: quán có nhận đơn từ website. wseen: lần gần nhất máy thu ngân hỏi đơn web, quá 2 phút thì website báo quán tạm chưa nhận đơn
ALTER TABLE stores ADD COLUMN web INTEGER NOT NULL DEFAULT 0;
ALTER TABLE stores ADD COLUMN wseen INTEGER NOT NULL DEFAULT 0;
-- tag: tên khách của đơn web, hiện ở bếp, trên tem và bill
ALTER TABLE orders ADD COLUMN tag TEXT NOT NULL DEFAULT '';
