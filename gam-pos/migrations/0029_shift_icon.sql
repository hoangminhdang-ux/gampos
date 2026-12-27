-- Biểu tượng và màu của ca: sun (sáng), dusk (chiều), moon (tối). Đoán theo giờ bắt đầu, sửa được ở Admin › Ca làm › Ca của quán
ALTER TABLE shifts ADD COLUMN icon TEXT NOT NULL DEFAULT 'sun';
UPDATE shifts SET icon = CASE WHEN t1 >= '17:00' OR t1 < '04:00' THEN 'moon' WHEN t1 >= '11:00' THEN 'dusk' ELSE 'sun' END;
