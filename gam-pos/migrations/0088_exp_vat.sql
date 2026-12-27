-- Chi phí có hoá đơn VAT: ghi phần thuế để P&L tính chi phí chưa thuế (như hoa hồng app, giá vốn) và trang VAT kê vào thuế đầu vào
ALTER TABLE expenses ADD COLUMN vat INTEGER NOT NULL DEFAULT 0; -- phần VAT nằm trong amount (0 là không có hoá đơn)
ALTER TABLE recurring ADD COLUMN vat INTEGER NOT NULL DEFAULT 0;
