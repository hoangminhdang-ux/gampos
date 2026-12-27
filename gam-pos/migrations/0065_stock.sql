-- Thiết bị cho thuê kèm phòng (TV, máy chiếu...): số lượng có sẵn. Dịch vụ có sức chứa là phòng, có số lượng là thiết bị, hết số lượng thì giờ đó báo hết
ALTER TABLE items ADD COLUMN stock INTEGER NOT NULL DEFAULT 0;
