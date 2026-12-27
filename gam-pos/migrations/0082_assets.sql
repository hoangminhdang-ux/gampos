-- Tài sản (menu riêng, thay Thiết lập › Thiết bị): thuộc công ty, gán về cửa hàng đang giữ; hai loại: tài sản cố định (khấu hao) và công cụ dụng cụ
ALTER TABLE gear ADD COLUMN company TEXT NOT NULL DEFAULT '';
ALTER TABLE gear ADD COLUMN kind TEXT NOT NULL DEFAULT 'tool'; -- fixed: tài sản cố định, tool: công cụ dụng cụ
ALTER TABLE gear ADD COLUMN unit TEXT NOT NULL DEFAULT 'cái';
ALTER TABLE gear ADD COLUMN qty REAL NOT NULL DEFAULT 1;
ALTER TABLE gear ADD COLUMN sup TEXT NOT NULL DEFAULT ''; -- nhà cung cấp (tên)
ALTER TABLE gear_log ADD COLUMN kind TEXT NOT NULL DEFAULT 'fix'; -- fix: bảo trì sửa chữa, move: chuyển cửa hàng
UPDATE gear SET company = COALESCE((SELECT company FROM stores WHERE stores.id = gear.store), '');
