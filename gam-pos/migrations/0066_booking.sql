-- Quán nào nhận đặt phòng, thuê thiết bị (Bookings). Tắt thì Admin, Cashier, trang khách và Meet at Cafe đều ẩn phần đặt phòng của quán đó
ALTER TABLE stores ADD COLUMN booking INTEGER NOT NULL DEFAULT 0;
