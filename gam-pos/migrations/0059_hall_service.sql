-- Thuê sảnh chuyển từ nhóm Khác sang nhóm Dịch vụ. Giá theo lần, chưa chọn ngày được trên web nên khách gọi quán để đặt
UPDATE items SET cat = 'nhom-cho-thue', sale = 0 WHERE id = '09ff65df-646a-51b9-afd4-6dfb5f0f49c6' AND EXISTS (SELECT 1 FROM cats WHERE id = 'nhom-cho-thue' AND gone = 0);
-- Khách đặt online được mọi dịch vụ (theo giờ hay theo lần đều chọn ngày giờ trên web)
UPDATE items SET sale = 1 WHERE gone = 0 AND cat IN (SELECT id FROM cats WHERE service = 1);
