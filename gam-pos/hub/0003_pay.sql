-- Trả tiền cho GAMPOS. Thẻ quốc tế qua Paddle dùng chung mọi nước; mỗi nước thêm cách riêng (way), hiện có vn_bank là chuyển khoản ở Việt Nam
CREATE TABLE conf (k TEXT PRIMARY KEY, v TEXT NOT NULL);
CREATE TABLE pays (
  id TEXT PRIMARY KEY, slug TEXT NOT NULL, way TEXT NOT NULL, plan TEXT NOT NULL, stores INTEGER NOT NULL,
  amount INTEGER NOT NULL, cur TEXT NOT NULL, memo TEXT NOT NULL DEFAULT '', said INTEGER, st TEXT NOT NULL DEFAULT 'new', at INTEGER NOT NULL
);
CREATE INDEX pays_slug ON pays (slug, at);
ALTER TABLE tenants ADD COLUMN sub TEXT NOT NULL DEFAULT '';      -- mã gói tự gia hạn ở Paddle
ALTER TABLE tenants ADD COLUMN sub_st TEXT NOT NULL DEFAULT '';   -- active, past_due, canceled...
ALTER TABLE tenants ADD COLUMN sub_at TEXT NOT NULL DEFAULT '';   -- lúc xảy ra sự kiện mới nhất, để sự kiện tới trễ không ghi đè
