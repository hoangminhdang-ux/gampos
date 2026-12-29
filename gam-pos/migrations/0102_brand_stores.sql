-- Thương hiệu bán ở quán nào, kênh nào: JSON {store: [kênh]} như items.sold; {} = mọi quán, mọi kênh
ALTER TABLE brands ADD COLUMN sold TEXT NOT NULL DEFAULT '{}';
INSERT OR IGNORE INTO brands (id, name, color, pos, sold) VALUES ('grill-capsule', 'Grill Capsule', '#b4472e', (SELECT COUNT(*) FROM brands), '{"store-ngt":["takeaway","grab","shopee"]}');
