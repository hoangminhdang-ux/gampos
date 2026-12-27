-- Giờ mở cửa và đóng cửa của từng quán, trống là chưa đặt
ALTER TABLE stores ADD COLUMN open TEXT NOT NULL DEFAULT '';
ALTER TABLE stores ADD COLUMN close TEXT NOT NULL DEFAULT '';
-- Ca làm việc thuộc từng quán. Các ca dùng chung được chép cho mỗi quán, lịch đã xếp chuyển sang ca của quán đó.
ALTER TABLE shifts ADD COLUMN store TEXT NOT NULL DEFAULT '';
INSERT INTO shifts (id, name, t1, t2, gone, store) SELECT s.id || '-' || t.id, s.name, s.t1, s.t2, 0, t.id FROM shifts s CROSS JOIN stores t WHERE s.store = '' AND s.gone = 0;
UPDATE roster SET shift = shift || '-' || store WHERE EXISTS (SELECT 1 FROM shifts s WHERE s.id = roster.shift || '-' || roster.store);
UPDATE shifts SET gone = 1 WHERE store = '';
