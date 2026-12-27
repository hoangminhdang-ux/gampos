-- Đổi tên ca: Ca 1 thành Ca Sáng, Ca 2 thành Ca Chiều, cả trong công đã chấm
UPDATE shifts SET name = 'Ca Sáng' WHERE name = 'Ca 1';
UPDATE shifts SET name = 'Ca Chiều' WHERE name = 'Ca 2';
UPDATE clock SET shift = REPLACE(REPLACE(shift, 'Ca 1', 'Ca Sáng'), 'Ca 2', 'Ca Chiều') WHERE shift LIKE '%Ca 1%' OR shift LIKE '%Ca 2%';
