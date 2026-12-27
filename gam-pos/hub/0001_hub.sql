-- Database của riêng công ty GAMPOS: danh sách khách hàng và gói đang dùng. Đơn hàng, nhân viên của từng khách nằm ở database riêng của họ.
CREATE TABLE tenants (
  slug TEXT PRIMARY KEY, -- cooky trong cooky.gampos.com
  name TEXT NOT NULL, owner TEXT NOT NULL, phone TEXT NOT NULL,
  plan TEXT NOT NULL DEFAULT 'trial', -- trial, one, chain, free
  stores INTEGER NOT NULL DEFAULT 3,  -- số quán đang mở tối đa
  until INTEGER,                      -- hết hạn lúc nào, trống là không hết hạn
  off INTEGER NOT NULL DEFAULT 0,     -- 1 là khoá
  alias TEXT NOT NULL DEFAULT '',     -- tên khác hay gõ ở Client Zone, cách nhau bằng dấu cách
  lang TEXT NOT NULL DEFAULT 'en', note TEXT NOT NULL DEFAULT '', at INTEGER NOT NULL
);
CREATE TABLE tries (k TEXT PRIMARY KEY, n INTEGER NOT NULL, until INTEGER NOT NULL);
-- Khách hàng số một, dùng database D1 có sẵn
INSERT INTO tenants (slug, name, owner, phone, plan, stores, until, alias, lang, at) VALUES ('gamcoffee', 'GAM Coffee', 'Minh', '', 'free', 99, NULL, 'gam gamcafe', 'vi', unixepoch() * 1000);
