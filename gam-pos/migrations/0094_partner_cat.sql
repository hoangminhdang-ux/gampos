-- Nhóm đối tác (thời trang, phụ kiện, quà…): danh sách trong thiết lập partner_cats, mỗi đối tác thuộc một nhóm
ALTER TABLE partners ADD COLUMN cat TEXT NOT NULL DEFAULT '';
