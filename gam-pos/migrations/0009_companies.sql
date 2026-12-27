-- Tài khoản ngân hàng thuộc về công ty, mỗi quán thuộc một công ty. Số tài khoản do chủ quán tự nhập ở Admin.
CREATE TABLE companies (id TEXT PRIMARY KEY, name TEXT NOT NULL, bank_bin TEXT NOT NULL DEFAULT '', bank_acc TEXT NOT NULL DEFAULT '', bank_name TEXT NOT NULL DEFAULT '', pos INTEGER NOT NULL DEFAULT 0);
INSERT INTO companies (id, name, pos) VALUES ('company-platformy', 'PlatformY', 0), ('company-gam', 'GAM Coffee', 1);
ALTER TABLE stores ADD COLUMN company TEXT NOT NULL DEFAULT '';
UPDATE stores SET company = 'company-platformy' WHERE id = 'store-ngt';
UPDATE stores SET company = 'company-gam' WHERE id IN ('store-c10', 'store-tqd');
UPDATE stores SET address = 'Trương Quốc Dung' WHERE id = 'store-tqd' AND address = '';
-- Mỗi quán một máy in. pkey nằm trong URL dán vào máy in; seen, perr là lần cuối máy in hỏi bill và lỗi của nó.
ALTER TABLE stores ADD COLUMN printer INTEGER NOT NULL DEFAULT 0;
ALTER TABLE stores ADD COLUMN paper TEXT NOT NULL DEFAULT '80';
ALTER TABLE stores ADD COLUMN ticket INTEGER NOT NULL DEFAULT 1;
ALTER TABLE stores ADD COLUMN drawer INTEGER NOT NULL DEFAULT 0;
ALTER TABLE stores ADD COLUMN pkey TEXT NOT NULL DEFAULT '';
ALTER TABLE stores ADD COLUMN seen INTEGER NOT NULL DEFAULT 0;
ALTER TABLE stores ADD COLUMN perr TEXT NOT NULL DEFAULT '';
UPDATE stores SET pkey = lower(hex(randomblob(18)));
ALTER TABLE jobs ADD COLUMN store TEXT NOT NULL DEFAULT '';
DELETE FROM settings WHERE k IN ('printer', 'paper', 'ticket', 'drawer', 'printer_key', 'printer_seen', 'printer_error');
