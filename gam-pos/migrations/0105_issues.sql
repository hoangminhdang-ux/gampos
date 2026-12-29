-- Góp ý 29/12: món mua sẵn (giá vốn nhập tay, không công thức), wifi in trên bill, ngày hết thử việc
ALTER TABLE items ADD COLUMN cost INTEGER; -- null: giá vốn theo công thức; có số: món mua sẵn, giá vốn mỗi phần
ALTER TABLE stores ADD COLUMN wifi TEXT NOT NULL DEFAULT ''; -- tên wifi in cuối bill
ALTER TABLE stores ADD COLUMN wifi_pass TEXT NOT NULL DEFAULT ''; -- mật khẩu wifi cho khách (in trên bill, không phải bí mật)
ALTER TABLE users ADD COLUMN trial_till TEXT NOT NULL DEFAULT ''; -- ngày hết thử việc, quá ngày thì nhắc xác nhận chính thức
-- Chủ (super): Quản lý đầu tiên (người cài đặt quán). Chỉ Chủ sửa Quản lý khác và Phân quyền
INSERT OR IGNORE INTO settings (k, v) SELECT 'super', id FROM users WHERE role = 'owner' AND active = 1 ORDER BY rowid LIMIT 1;
-- Mã giảm giá (voucher): mỗi mã dùng một lần. Lô mã: cùng tên, mức giảm, hạn; src: partner (bán/đổi cho đối tác), staff (quyền lợi nhân viên), care (chăm sóc khách)
CREATE TABLE IF NOT EXISTS vouchers (
  code TEXT PRIMARY KEY, batch TEXT NOT NULL, src TEXT NOT NULL DEFAULT 'care', who TEXT NOT NULL DEFAULT '', -- who: id nhân viên được phát (src staff) hoặc tên đối tác
  kind TEXT NOT NULL DEFAULT 'amt', v INTEGER NOT NULL, cap INTEGER NOT NULL DEFAULT 0, min INTEGER NOT NULL DEFAULT 0, -- amt: giảm đ, pct: giảm % (cap: tối đa đ)
  stores TEXT NOT NULL DEFAULT '[]', from_day TEXT NOT NULL DEFAULT '', till TEXT NOT NULL DEFAULT '', note TEXT NOT NULL DEFAULT '',
  used_at INTEGER, used_oid TEXT, used_store TEXT NOT NULL DEFAULT '', gone INTEGER NOT NULL DEFAULT 0, by TEXT NOT NULL DEFAULT '', at INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS vouchers_batch ON vouchers (batch, at);
CREATE INDEX IF NOT EXISTS vouchers_who ON vouchers (who, used_at);
