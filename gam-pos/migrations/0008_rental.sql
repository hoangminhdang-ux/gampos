-- Món tính theo giờ: unit = 'hour', số lượng được lẻ nửa giờ (0.5, 1, 1.5…)
ALTER TABLE items ADD COLUMN unit TEXT NOT NULL DEFAULT '';
-- Cho thuê chỉ có ở NGT, tại quán. Chưa có giá thật nên để tắt; nhập giá rồi bật ở Admin.
INSERT INTO cats (id, name, pos) VALUES ('nhom-cho-thue', 'Cho thuê', 20);
INSERT INTO items (id, cat, name, price, pos, sale, unit, sold) VALUES
  ('thue-meeting-room', 'nhom-cho-thue', 'Meeting Room', 0, 100, 0, 'hour', '{"store-ngt":["dine_in"]}'),
  ('thue-tv-01', 'nhom-cho-thue', 'Thuê TV', 0, 101, 0, 'hour', '{"store-ngt":["dine_in"]}');
