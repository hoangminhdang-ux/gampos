-- Chấm công trên điện thoại (Staff App): chỉ nhận khi đứng ở quán. geo: vị trí quán "vĩ độ,kinh độ", trống là quán chưa cho chấm bằng điện thoại
ALTER TABLE stores ADD COLUMN geo TEXT NOT NULL DEFAULT '';
-- Cách quán bao nhiêu mét lúc chấm bằng điện thoại, NULL là chấm trên máy thu ngân hoặc công nhập tay
ALTER TABLE clock ADD COLUMN geo_in INTEGER;
ALTER TABLE clock ADD COLUMN geo_out INTEGER;
