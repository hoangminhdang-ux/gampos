-- Đơn cũ nhập từ Mepos chưa có VAT: mọi nhóm đều dùng mức chung 8% (giá đã gồm thuế) nên thuế = tổng × 8/108
UPDATE orders SET vat = ROUND(total * 8.0 / 108) WHERE vat IS NULL;
