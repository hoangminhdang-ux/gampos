-- Ảnh quán cho app khách: ảnh bìa và bộ ảnh. Ảnh nằm ở bảng photos (khoá sc:<quán> và sg:<quán>:<mã>), cột này giữ danh sách và số phiên bản để đổi ảnh thì link đổi theo
ALTER TABLE stores ADD COLUMN pics TEXT NOT NULL DEFAULT '{}';
