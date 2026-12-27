-- Bill cho khách theo từng quán: in giấy, mã QR trên màn hình khách (khách quét là có bill trên điện thoại), hoặc cả hai
ALTER TABLE stores ADD COLUMN bill TEXT NOT NULL DEFAULT 'print';
