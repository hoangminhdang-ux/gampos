-- Đăng nhập app giao hàng theo công ty (Grab Merchant, Shopee Partner): tài khoản + mật khẩu mã hoá, chủ quán nhập ở Thiết lập › Công ty
ALTER TABLE companies ADD COLUMN apps TEXT NOT NULL DEFAULT ''; -- JSON {grab: {user, pass (mã hoá), on}, shopee: {user, pass (mã hoá)}}
ALTER TABLE stores ADD COLUMN grab_id TEXT NOT NULL DEFAULT ''; -- mã quán trên Grab Merchant (5-XXXX), để máy chủ đọc đơn Grab của quán
ALTER TABLE stores ADD COLUMN grab_mid TEXT NOT NULL DEFAULT ''; -- merchantID của quán trong GrabFood Partner API (1-XXXX), khác mã trên trang Merchant
ALTER TABLE stores ADD COLUMN shopee_id TEXT NOT NULL DEFAULT ''; -- store id của quán trong ShopeeFood Partner API
-- Hộp thư đơn app đẩy về qua webhook (Grab, Shopee gọi /api/hooks/<app>/<công ty>): giữ nguyên gói tin, xử lý sau khi có tài liệu API
CREATE TABLE app_events (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  app TEXT NOT NULL, company TEXT NOT NULL, at INTEGER NOT NULL,
  path TEXT NOT NULL DEFAULT '', body TEXT NOT NULL DEFAULT '',
  st TEXT NOT NULL DEFAULT 'new' -- new: chưa xử lý, done: đã thành đơn, skip: bỏ
);
CREATE INDEX app_events_st ON app_events (st, at);
