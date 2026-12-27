-- Quản lý kinh doanh: chốt két, nguyên liệu, công thức, kho, mua hàng, chi phí, thiết bị, nhật ký. Chạy trên mọi khách hàng
-- Mỗi lần chốt két: open tiền đầu ca, sales bán tiền mặt, backs hoàn tiền mặt, outs chi từ két, counted đếm được, keep để lại cho ca sau, diff = counted - phải có
CREATE TABLE tills (id TEXT PRIMARY KEY, store TEXT NOT NULL, day TEXT NOT NULL, from_at INTEGER NOT NULL, at INTEGER NOT NULL, open INTEGER NOT NULL, sales INTEGER NOT NULL, backs INTEGER NOT NULL, outs INTEGER NOT NULL, counted INTEGER NOT NULL, keep INTEGER NOT NULL, diff INTEGER NOT NULL, note TEXT NOT NULL DEFAULT '', by TEXT NOT NULL);
CREATE INDEX tills_store ON tills (store, at);
CREATE TABLE sups (id TEXT PRIMARY KEY, name TEXT NOT NULL, phone TEXT NOT NULL DEFAULT '', note TEXT NOT NULL DEFAULT '', gone INTEGER NOT NULL DEFAULT 0);
-- unit: đơn vị gốc g, ml, cái. pack: một gói mua về có bao nhiêu đơn vị gốc. cost: giá một đơn vị gốc, lấy theo lần nhập gần nhất. low: dưới mức này là sắp hết. kind: food nguyên liệu, pack bao bì
CREATE TABLE ings (id TEXT PRIMARY KEY, name TEXT NOT NULL, kind TEXT NOT NULL DEFAULT 'food', unit TEXT NOT NULL, pack REAL NOT NULL DEFAULT 1, pack_name TEXT NOT NULL DEFAULT '', cost REAL NOT NULL DEFAULT 0, low REAL NOT NULL DEFAULT 0, sup TEXT NOT NULL DEFAULT '', gone INTEGER NOT NULL DEFAULT 0);
-- owner: mã món hoặc mã topping. size: mã size, trống là mọi size
CREATE TABLE recipes (owner TEXT NOT NULL, size TEXT NOT NULL DEFAULT '', ing TEXT NOT NULL, qty REAL NOT NULL, PRIMARY KEY (owner, size, ing));
-- Xuất nhập kho. kind: buy nhập mua, waste hao hụt (qty âm), move chuyển kho (hai dòng, âm và dương), count kiểm kho (qty là số đếm được, book là số trên máy lúc đó). Hàng bán ra không ghi ở đây mà tính từ đơn hàng x công thức kể từ lần kiểm gần nhất
CREATE TABLE moves (id TEXT PRIMARY KEY, store TEXT NOT NULL, ing TEXT NOT NULL, kind TEXT NOT NULL, qty REAL NOT NULL, book REAL, at INTEGER NOT NULL, day TEXT NOT NULL, ref TEXT NOT NULL DEFAULT '', cost INTEGER NOT NULL DEFAULT 0, note TEXT NOT NULL DEFAULT '', by TEXT NOT NULL);
CREATE INDEX moves_ing ON moves (store, ing, at);
CREATE INDEX moves_day ON moves (day);
CREATE INDEX moves_ref ON moves (ref) WHERE ref <> '';
-- Đơn mua hàng. st: ordered đã đặt, done đã nhận hàng. paid_at trống là còn nợ nhà cung cấp. how: till trả từ két, bank chuyển khoản, cash tiền mặt ngoài két
CREATE TABLE buys (id TEXT PRIMARY KEY, store TEXT NOT NULL, sup TEXT NOT NULL, day TEXT NOT NULL, lines TEXT NOT NULL, total INTEGER NOT NULL, st TEXT NOT NULL DEFAULT 'ordered', bill TEXT NOT NULL DEFAULT '', note TEXT NOT NULL DEFAULT '', by TEXT NOT NULL, at INTEGER NOT NULL, done_at INTEGER, done_by TEXT, paid_at INTEGER, paid_by TEXT, how TEXT NOT NULL DEFAULT '');
CREATE INDEX buys_day ON buys (day);
CREATE TABLE expenses (id TEXT PRIMARY KEY, store TEXT NOT NULL DEFAULT '', day TEXT NOT NULL, cat TEXT NOT NULL, amount INTEGER NOT NULL, how TEXT NOT NULL, note TEXT NOT NULL DEFAULT '', by TEXT NOT NULL, at INTEGER NOT NULL);
CREATE INDEX expenses_day ON expenses (day);
CREATE TABLE gear (id TEXT PRIMARY KEY, store TEXT NOT NULL, name TEXT NOT NULL, serial TEXT NOT NULL DEFAULT '', bought TEXT NOT NULL DEFAULT '', price INTEGER NOT NULL DEFAULT 0, next TEXT NOT NULL DEFAULT '', st TEXT NOT NULL DEFAULT 'ok', note TEXT NOT NULL DEFAULT '', gone INTEGER NOT NULL DEFAULT 0);
CREATE TABLE gear_log (id TEXT PRIMARY KEY, gear TEXT NOT NULL, day TEXT NOT NULL, note TEXT NOT NULL, cost INTEGER NOT NULL DEFAULT 0, by TEXT NOT NULL, at INTEGER NOT NULL);
-- Ai đổi gì trong Admin
CREATE TABLE audit (at INTEGER NOT NULL, by TEXT NOT NULL, act TEXT NOT NULL, what TEXT NOT NULL DEFAULT '');
CREATE INDEX audit_at ON audit (at);
-- Phí sàn giao hàng, phần trăm trên tiền đơn
ALTER TABLE channels ADD COLUMN fee REAL NOT NULL DEFAULT 0;
CREATE INDEX orders_received ON orders (received);
-- Quyền mới: stock là kho, mua hàng, công thức. money là chốt két, chi phí, lãi lỗ
UPDATE roles SET perms = json_insert(perms, '$[#]', 'stock') WHERE id = 'purchasing';
UPDATE roles SET perms = json_insert(perms, '$[#]', 'stock', '$[#]', 'money') WHERE id = 'accounting';
UPDATE users SET ver = ver + 1 WHERE role IN ('purchasing', 'accounting');
