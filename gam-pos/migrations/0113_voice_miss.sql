-- Câu voice không hiểu: chỉ lưu chữ bộ nghe viết ra (không lưu tiếng, không lưu người nói), để dạy thêm cách đọc tên món
CREATE TABLE voice_miss (t TEXT PRIMARY KEY, n INTEGER NOT NULL DEFAULT 1, at INTEGER NOT NULL DEFAULT 0, src TEXT NOT NULL DEFAULT '', got TEXT NOT NULL DEFAULT '');
-- Cách gọi món khi đọc bằng giọng: các chữ bộ nghe hay viết ra cho món này (JSON mảng chữ), quản lý dạy ở Sản phẩm › Sửa món
ALTER TABLE items ADD COLUMN says TEXT NOT NULL DEFAULT '[]';
