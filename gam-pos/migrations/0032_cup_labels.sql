-- Máy in thứ hai: tem dán ly, mỗi ly một tem. jobs.kind = 'tem'
ALTER TABLE stores ADD COLUMN tprinter INTEGER NOT NULL DEFAULT 0;
ALTER TABLE stores ADD COLUMN tpaper TEXT NOT NULL DEFAULT '58';
ALTER TABLE stores ADD COLUMN tkey TEXT NOT NULL DEFAULT '';
ALTER TABLE stores ADD COLUMN tseen INTEGER NOT NULL DEFAULT 0;
ALTER TABLE stores ADD COLUMN tperr TEXT NOT NULL DEFAULT '';
UPDATE stores SET tkey = lower(hex(randomblob(18)));
-- Nhóm nào có tem dán ly. Bánh, cà phê hạt, cho thuê và nhóm Khác thì không
ALTER TABLE cats ADD COLUMN tem INTEGER NOT NULL DEFAULT 1;
UPDATE cats SET tem = 0 WHERE id = 'nhom-cho-thue' OR name IN ('Bánh', 'Cà phê hạt', 'Khác', 'Cho thuê');
