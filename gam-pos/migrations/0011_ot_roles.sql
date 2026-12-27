-- Ba vai trò đúng như quán đang dùng. Người giữ vai trò cũ được chuyển sang nhân viên cửa hàng.
INSERT INTO roles (id, name, perms) VALUES ('store', 'Nhân viên cửa hàng', '["sell"]'), ('office', 'Nhân viên văn phòng', '["orders","report"]');
UPDATE users SET role = 'store', ver = ver + 1 WHERE role IN ('cashier', 'barista');
DELETE FROM roles WHERE id IN ('cashier', 'barista');
-- OT: một mức tiền mỗi giờ chung cho mọi người (settings.ot_pay) thay cho hệ số phần trăm.
DELETE FROM settings WHERE k = 'ot_rate';
-- claim: số phút OT nhân viên tự nhập lúc ra ca. ot: số phút được tính tiền, NULL khi claim nhiều hơn giờ làm thật và đang chờ quản lý.
ALTER TABLE clock ADD COLUMN claim INTEGER;
-- Hai ca mặc định, sửa được ở Admin
INSERT INTO shifts (id, name, t1, t2) VALUES ('ca-sang-01', 'Ca 1', '06:30', '14:00'), ('ca-chieu-01', 'Ca 2', '13:30', '21:00');
