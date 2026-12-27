-- Icon cho vai trò (emoji), hiện trước tên vai trò trong Nhân sự
ALTER TABLE roles ADD COLUMN icon TEXT NOT NULL DEFAULT '';
