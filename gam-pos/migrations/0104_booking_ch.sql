-- Đặt phòng là kênh riêng ('booking'), tách khỏi Tại quán / Mang đi như kênh 'lease' của thuê tháng; bill cũ chuyển sang kênh này
INSERT OR IGNORE INTO channels (id, name, kind, pos, gone, fee, noid, pic, brand) VALUES ('booking', 'Đặt phòng', 'counter', 98, 0, 0, 1, 0, '');
UPDATE web_orders SET ch = 'booking' WHERE id IN (SELECT DISTINCT oid FROM bookings);
UPDATE orders SET ch = 'booking', ch_name = 'Đặt phòng', tbl = '' WHERE ch <> 'lease' AND json_array_length(lines) > 0 AND NOT EXISTS (SELECT 1 FROM json_each(lines) l WHERE l.value ->> 'book' IS NULL AND (l.value ->> 'item' IS NULL OR l.value ->> 'item' NOT IN (SELECT id FROM items WHERE cat IN (SELECT id FROM cats WHERE service = 1))));
