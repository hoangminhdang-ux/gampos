-- Hoá đơn điện tử khởi tạo từ máy tính tiền (NĐ 254/2026): mỗi bill thanh toán xong gửi nhà cung cấp HĐĐT của công ty bán (MISA meInvoice)
ALTER TABLE companies ADD COLUMN einv TEXT NOT NULL DEFAULT ''; -- JSON {on, mode, appid, user, pass (mã hoá), series, base, path, path_del}
ALTER TABLE orders ADD COLUMN buyer TEXT; -- JSON {tax, legal, address, email} khi khách lấy hoá đơn công ty
CREATE TABLE einvs (
  id TEXT PRIMARY KEY, -- RefID gửi nhà cung cấp
  oid TEXT NOT NULL, company TEXT NOT NULL,
  kind TEXT NOT NULL DEFAULT 'new', -- new: hoá đơn cho bill, replace: hoá đơn thay thế (sửa thông tin), cancel: huỷ hoá đơn (bill huỷ/hoàn)
  st TEXT NOT NULL DEFAULT 'wait', -- wait: chờ gửi, ok: đã có số, err: lỗi (tự gửi lại), skip: bỏ
  tries INTEGER NOT NULL DEFAULT 0, at INTEGER NOT NULL, done_at INTEGER, err TEXT,
  series TEXT, no TEXT, code TEXT, link TEXT, tid TEXT, -- ký hiệu, số hoá đơn, mã tra cứu, link xem, mã giao dịch bên nhà cung cấp
  of_id TEXT, -- hoá đơn gốc khi thay thế / huỷ
  total INTEGER NOT NULL DEFAULT 0, vat INTEGER NOT NULL DEFAULT 0, buyer TEXT, mode TEXT NOT NULL DEFAULT '' -- sandbox | test | live
);
CREATE INDEX einvs_oid ON einvs (oid);
CREATE INDEX einvs_st ON einvs (st, at);
