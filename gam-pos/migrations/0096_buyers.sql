-- Khách công ty (lấy hoá đơn VAT): một dòng mỗi mã số thuế, tự ghi khi thu ngân nhập hoá đơn công ty; thu ngân gõ MST là tự điền. Cá nhân (clients) có thể gắn với công ty qua buyer_tax
CREATE TABLE buyers (tax TEXT PRIMARY KEY, legal TEXT NOT NULL, address TEXT NOT NULL DEFAULT '', email TEXT NOT NULL DEFAULT '', phone TEXT NOT NULL DEFAULT '', note TEXT NOT NULL DEFAULT '', find TEXT NOT NULL DEFAULT '', created INTEGER NOT NULL, last INTEGER NOT NULL DEFAULT 0);
ALTER TABLE clients ADD COLUMN buyer_tax TEXT NOT NULL DEFAULT '';
INSERT OR IGNORE INTO buyers (tax, legal, address, email, find, created, last)
  SELECT json_extract(buyer, '$.tax'), json_extract(buyer, '$.legal'), COALESCE(json_extract(buyer, '$.address'), ''), COALESCE(json_extract(buyer, '$.email'), ''), lower(json_extract(buyer, '$.legal')) || ' ' || json_extract(buyer, '$.tax'), MIN(at), MAX(at)
  FROM orders WHERE buyer IS NOT NULL AND json_extract(buyer, '$.tax') <> '' GROUP BY json_extract(buyer, '$.tax');
-- Hoá đơn đã gửi email cho người mua (0/1), gửi tự động khi hoá đơn có số và khách có email
ALTER TABLE einvs ADD COLUMN mailed INTEGER NOT NULL DEFAULT 0;
