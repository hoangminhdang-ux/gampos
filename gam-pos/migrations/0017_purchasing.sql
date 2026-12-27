-- Thu mua: chưa có màn hình mua hàng nên chưa có quyền nào, bật thêm ở Phân quyền
INSERT INTO roles (id, name, perms) VALUES ('purchasing', 'Thu mua', '[]') ON CONFLICT(id) DO NOTHING;
