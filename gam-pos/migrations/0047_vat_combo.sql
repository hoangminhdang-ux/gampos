-- Thuế VAT: giá bán đã gồm VAT. Mức chung theo ngày (8% tới hết 2026 theo NĐ 174/2025, 10% từ 2027 nếu không gia hạn); nhóm món có thể đặt mức riêng
-- cats.vat: '' = theo mức chung, '0' '5' '8' '10' = mức riêng, 'none' = không chịu thuế
ALTER TABLE cats ADD COLUMN vat TEXT NOT NULL DEFAULT '';
INSERT OR IGNORE INTO settings (k, v) VALUES ('vat_plan', '[{"from":"2025-07-01","rate":8},{"from":"2027-01-01","rate":10}]');
-- VAT của từng bill tính lúc bán: vat = tổng tiền thuế đã gồm trong giá, vat_json = { "8": [tiền gồm thuế, tiền thuế] }
ALTER TABLE orders ADD COLUMN vat INTEGER;
ALTER TABLE orders ADD COLUMN vat_json TEXT;
-- Combo: món gồm các món con [{ item, size, qty }]. Bán combo thì trừ kho theo từng món con
ALTER TABLE items ADD COLUMN combo TEXT NOT NULL DEFAULT '[]';
