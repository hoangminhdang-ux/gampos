-- Chạy trên database live cùng lúc deploy lần tới. Mỗi thứ thêm mới trong preview mà cần dữ liệu thì ghi vào đây.
-- Đã lên live 19/12/2026: migrations tới 0019, lương cơ bản, tài khoản Cashier, khuyến mãi, 5 nhân viên (mẫu).
-- Đã lên live 20/12/2026: migrations 0020, 0021.
-- Chờ lên live: migration 0022 (giờ mở cửa và ca theo từng quán). Chạy migration này ngay trước khi deploy.
-- Chờ lên live: migration 0023 (nhân viên đăng ký ca). Chạy ngay trước khi deploy, sau 0022.
-- Chờ lên live: migration 0024 (Ca Sáng, Ca Chiều). Chạy ngay trước khi deploy, sau 0023.
-- Chờ lên live: migration 0025 (số người cần mỗi ca). Chạy ngay trước khi deploy, sau 0024.
-- Đã lên live 20/12/2026: migrations 0020-0029, và bỏ chữ (mẫu), tên đầy đủ TẠM cho 5 nhân viên mẫu, chờ anh Minh gửi tên thật.
-- UPDATE users SET name = CASE id WHEN 'nv-mau-khoa1' THEN 'Trần Minh Khoa' WHEN 'nv-mau-nhi-1' THEN 'Lê Yến Nhi' WHEN 'nv-mau-thu-1' THEN 'Nguyễn Anh Thư' WHEN 'nv-mau-dat-1' THEN 'Phạm Tiến Đạt' WHEN 'nv-mau-ketoan' THEN 'Võ Ngọc Mai' END WHERE id LIKE 'nv-mau-%' AND name LIKE '%(mẫu)'
-- Chờ lên live: migration 0026 (chia đều ca trong tuần). Chạy ngay trước khi deploy, sau 0025.
-- Điểm khôi phục D1 trước khi chạy 0022-0029: 00000016-0000004a-00005147-9a8dd144ed9094f6d707d055605ff808
-- Đã lên live 20/12/2026 15:29: migration 0030. Điểm khôi phục D1 trước đó: 00000016-0000006a-00005147-bce48b8644de2d3831d3ba5725b3d226
-- Đã thêm trên live 20/12/2026: 3 khách Luan, Vu Le, Viet Anh.
-- Đã lên live 20/12/2026 17:20: migration 0031, 0032, build bc47ef74702fbd69. Điểm khôi phục D1 trước đó: 00000016-00000076-00005147-07aff31c1cb4c84a888dbc05fb89f07d
-- Đã lên live 20/12/2026 19:33: migration 0033 đến 0036, build 7813dad66c7aa9ea (pos), aefe45cd8151fda1 (gam-web), 2cb179acdd9ee2ce (gampos-web). Điểm khôi phục D1 trước đó: 00000018-00000004-00005147-dc08e3aae23b0a6d8ee0650cc1675bcf
-- 20/12/2026: gỡ địa chỉ pos.gamcoffee.com, POS chỉ còn gamcoffee.gampos.com
-- Đã lên live 20/12/2026 20:42: hub D1 gampos-hub 22fec97f-9033-4751-ad60-bd0141bcc508 (hub/0001-0004), khách Cooky, build fbae9087d300a651 (pos, có HUB và TENANT), cooky.gampos.com. Điểm khôi phục D1 gam-pos trước đó: 00000023-00000000-00005147-d2fea6c47ba31e725a383fd2c056efa7. gam-web và gampos-web chưa lên bản mới.
-- Đã lên live 20/12/2026 20:47: gampos-web e47f5a235462f1c5 (landing xanh, đăng ký, /admin, /pay, binding POS), DNS *.gampos.com AAAA 100::, route www.gampos.com/* -> gampos-web và *.gampos.com/* -> gam-pos. gam-web chưa lên bản mới (657d109e22a09c94). Chưa có tài khoản ngân hàng, Paddle, Client ID Google.
-- 20/12/2026: luật chuyển hướng www.gampos.com -> gampos.com ở Cloudflare (Redirect Rules).
-- Đã lên live 20/12/2026 20:58: pos 7b8cfe6961d35bd6, gampos-web b585c19820997bfa: dùng thử 90 ngày, chỉ nhắc gói khi còn 30 ngày. Trang pháp lý ở gampos-web/legal chờ company.json.
-- Đã lên live 20/12/2026 21:03: gampos-web b1303f688578a9c0 (terms, privacy, refund). Email Routing gampos.com: hello@ -> Gmail anh Minh.
-- Đã lên live 20/12/2026 21:06: pos a690cb4cd19095f5, gampos-web 6fe1a6cddab540cb (icon ?v=2, favicon.ico).
-- Đã lên live 20/12/2026 21:35: pos c676cef05092cea4 (Admin dạng bảng, rộng hết màn hình, bấm ô ảnh để thêm ảnh món), nạp 7 ảnh món từ deploy/photos.json vào photos. Điểm khôi phục D1 trước đó: 0000002b-00000000-00005147-47cca84031f1c2a4116d8c00bc9d55ac
-- 20/12/2026 22:13: đã chạy migration 0037 trên D1 của GAM. Điểm khôi phục trước đó: 0000002f-00000000-00005147-26159af64ff4d3609f7bfbfc7bc75bc3
-- Đã lên live 20/12/2026 22:15: pos f69224696554b8ca (Admin 11 mục, kho, công thức, mua hàng, tài chính, chốt két).
-- 21/12/2026 06:15: thêm tên miền gc.gampos.com -> gam-pos (Workers custom domain). Bản pos 7743b677ac7d134d: gc là địa chỉ của GAM, gamcoffee.gampos.com tự chuyển sang gc (máy còn đơn chưa gửi thì ở lại tới khi gửi xong). Chờ mở trang GAMPOS deploy.
-- 21/12/2026 08:10: gc.gampos.com đã lên live (pos 7743b677ac7d134d). Thêm kênh grab_offline 'Grab Offline' (tại quầy) vào D1 GAM, gắn cho NGT, C10, TQD. Chờ lên live: số lượng trong popup món, thanh loại đơn chia 2 cột khi nhiều kênh. Sau đó (08:12) đổi Grab Offline thành kênh App, theo yêu cầu.
-- 21/12/2026 08:15: migration 0038 (channels.noid) đã chạy tay trên D1 GAM, grab_offline noid = 1. Chờ lên live: số lượng ở chân popup món, popup món rộng 640px, app không cần mã.
-- 21/12/2026 08:20: migration 0039 (stores.fees) đã chạy tay trên D1 GAM. Chờ lên live: phí sàn từng cửa hàng trong popup kênh.
-- 21/12/2026 08:36: migration 0040 (channels.pic) đã chạy tay trên D1 GAM. Chờ lên live: logo kênh bán (lưu trong photos, khoá 'ch:' + mã kênh).
-- 21/12/2026 08:43: đã lên live pos 545de58a7483b145 (số lượng trong popup món, Grab Offline không cần mã, phí sàn từng cửa hàng, logo kênh, Kênh bán chuyển sang Thiết lập). Cooky tự chạy migration 0038-0040 khi mở.
-- 21/12/2026 09:40: migration 0041 (stores.tables, orders.tbl) đã chạy tay trên D1 GAM, 3 quán đặt 20 bàn. Chờ lên live: Quản lý tạo Quản lý (bản bec7206e2a9b97e3 đã nằm trên trang deploy), chọn bàn, topping áp dụng theo món/nhóm, ô giảm giá món nhập số tiền giảm.
-- 21/12/2026 09:35: đã lên live pos 97719cc51c119589 (Quản lý tạo Quản lý, chọn bàn, topping theo món/nhóm, giảm giá món nhập số tiền giảm). Cooky tự chạy migration 0041.
-- 21/12/2026 09:55: migration 0042 (companies.bank_url) đã chạy tay trên D1 GAM, chưa có link (hai công ty chưa nhập ngân hàng). Chờ lên live: nút Ngân hàng, tìm món thu gọn.
-- 21/12/2026 10:15: migration 0043 (web_orders.pay) chạy tay; Linh Mai thuộc cả hai công ty; điểm khôi phục 00000039-00000344-00005148-bdfbf9758a1517e0b77a88e9bd8a9b66. Đã lên live pos a286a647f9fd1089 và gamcoffee.com 5368ccf2dcfffff0 (nhân viên nhiều công ty, nút Ngân hàng, tìm món thu gọn, khách tự gọi trả tiền mặt). Bật nhận đơn web ở NGT, C10, TQD.
-- 21/12/2026 10:25: migration 0044 (web_orders.note) chạy tay trên D1 GAM. Chờ lên live: ghi chú đơn web, tên GAM Coffee trên trang khách.

-- 2026-12-21 Danh sách nhân viên mới (staff.xlsx + ảnh 3 cửa hàng). Điểm khôi phục trước khi đổi: 00000039-00000418-00005148-842d5c486010052f7ed40cbe429dfb5b
-- Xoá 5 tài khoản mẫu nv-mau-* cùng giờ công/lịch mẫu. Tắt (không xoá) Dương Thị Hồng Nhạn, Nhan Thảo Phương vì có giờ công thật.
-- Linh Mai: HR -> Quản lý. Thêm văn phòng: Hà Phương, Tú Anh (Quản lý), Hương Doãn (HR), Thư, Thương (Kế toán), cả hai công ty.
-- Thêm NGT: Xuân Ngọc, Tường An, Trung Hiếu, Trà My. C10: Mỹ Duyên, Nhật Linh, Thuỳ Trang (giữ Ngọc Thoại, Minh Khuê). TQD: Tường Vy, Khánh Linh, Gia Huy. Tất cả chưa đặt PIN.

-- 2026-12-21 Deploy POS d1da008793f8c355 + gamcoffee.com cef6f3db5284ebb3: mở ca/kết ca/báo cáo ca (0045_till_opens chạy tay trên D1 trước, điểm khôi phục 00000039-0000044a-00005148-1e22b8318fdbe6e66bd32f9a8b762a10), số đơn có #, ghi chú đơn web, tên GAM Coffee.

-- 2026-12-21 Deploy POS 3ea632e2763ac4bc + gamcoffee.com 3093378b0ab52a85: báo cáo ca đầy đủ (món, chi từ két, hoàn, xoá, nhân viên), báo cáo giữa ca, kiểm tra ca trước khi đếm, cài đặt till_peek (mặc định 1, không cần ghi vào DB), chọn người từ danh sách, sửa bàn phím số.

-- 2026-12-21 Nhập recipes.xlsx thẳng vào D1 (điểm khôi phục trước đó: 00000039-0000056a-00005148-ec53bc9310289b934c29792cf5fdd2a4):
-- 123 nguyên liệu (NVL + DONGGOI, giá từ Gia_NVL/Gia_DONGGOI), 19 bán thành phẩm kind='prep' (QuyCach, lượng = tiền thành phần / giá đơn vị), 592 dòng công thức cho 66 món + 19 bán thành phẩm.
-- Bỏ qua: bản Nóng (dùng công thức đá), sheet CAN (lon/chai), WHISKY COFFEE BEAN, món không có trên menu. Script: /home/claude/rcp/*.py
-- 2026-12-21 Thơm trái đổi sang mua theo kg (45đ/g), Nước ép Thơm = 1000 g -> 625 ml = 72đ/ml theo ý anh Minh. Trà Sữa Truyền thống = Hồng Trà Sữa: đã xác nhận.
-- Deploy POS 6dc9920cb4cf2814 + gamcoffee.com ab10557c2dda3eff: bán thành phẩm (kind prep, trừ kho theo nguyên liệu gốc), ô chọn nhân viên có ảnh.
-- 2026-12-21 Deploy POS e2d5db7acb45f2d6 + gamcoffee.com 68090d083cc5cdcb: báo cáo ca hai thẻ Số liệu / Món.

-- 2026-12-21 14:25 Kho tự động GĐ1 + GĐ2. Chạy tay 0046_kho.sql trên D1 (điểm khôi phục trước đó: 0000003a-00000072-00005148-aa52735461feb22930550008d848127f):
-- 236 bộ công thức (592 dòng chuyển từ recipes, 71 ô tại chỗ "không dùng bao bì"), 104 giá, 98 quy đổi, 14 tác dụng option, quyền kho cho kế toán/thu mua/thu ngân/nhân viên.
-- Sổ kho bắt đầu ledger_from = 1797837908000; bill trước đó không trừ lùi. Deploy POS efd69d3c76416f28 + gamcoffee.com 2e32fb487679fc9c.

-- 2026-12-21 15:12: 0047 (cats.vat, orders.vat/vat_json, items.combo, vat_plan) chạy tay trên D1 GAM; bookmark trước: 0000003a-0000024f-00005148-51060415b50839f2e1cc23bd5ef89579. Build cfae7065 / web 2258b21a

-- 2026-12-21 15:58: 0048 (ing_groups, ings.grp) + deploy/gam-ing-groups.sql chạy tay trên D1 GAM (11 nhóm, 123 mã); bookmark trước: 0000003a-00000313-00005148-2f9bc5691b57743e5c95bb8a4effe821. Build da633645 / web 2f72c521

-- 2026-12-21 16:00: mã nguyên liệu tự đặt trên D1 GAM (N0001-73, D0001-31, B0001-19); bookmark trước: 0000003a-00000337-00005148-4df777a619ebac55567a9956a2513357. 16:03 build 206a2539: tự đặt mã khi để trống

-- 2026-12-21 17:35: 0049 (stores.net) chạy tay trên D1 GAM; bookmark trước: 0000003a-00000501-00005148-202eeb067d42687201acfe3686adccc9. Build b01d75c8 / web 04affabe: máy in Wi-Fi qua Internet, Nhân viên quán cho quản lý

-- 2026-12-21 build 2c59f6d1 / web b07f5fb8: migration 0050 (stores.full) chạy tay trên D1 GAM, rồi deploy/gam-store-full.sql (C10 -> DBP, tên đầy đủ). Bookmark trước khi chạy: 0000003a-0000062d-00005148-474cd03415157d8220ca08c1f8a4ca30

-- 2026-12-21 build 7ff46d00 / web b908f283: chạy tay trên D1 GAM: 0051 (clients: pass, salt, fails, lock_until, verified, email) và 0052 (bỏ web_orders.note, 0 đơn có ghi chú). Bookmark trước khi chạy: 0000003a-00000713-00005148-8f473ace6426519164064848fd685dee

-- 2026-12-21 build 88441ccd / web 4dc77761: chạy tay 0053 (stores.pics) trên D1 GAM. Ảnh bìa và bộ ảnh ban đầu của 3 quán nạp từ ảnh có sẵn (img/*.avif đổi sang JPEG) qua trang deploy (seed.json), chỉ khi quán chưa có ảnh. Bookmark trước: 0000003a-0000079b-00005148-6b33f277744a890ba1780e8eb3a1df53

-- 2026-12-21 build 7a42941e / web 63b7badd: không đổi database (khung hỏi tên/số có nền tối, tắt tự điền).

-- 2026-12-21 build 434b5680 / web 58d4769d: không đổi database (lịch sử đơn dạng thẻ, huỷ đơn trong 30 giây).

-- 2026-12-21: 0054_ot_plan.sql chạy tay trên gam-pos (roster.ot, clock.plan_ot, clock.plus). Bookmark trước: 0000003d-00000000-00005148-c385493dad1ff7d3c37493da5bda4232. Bản 2b244068 / web 28c5a216.

-- 2026-12-22: thay 22 đơn ngày 21/12 NGT (21 đơn test + 1 bill MePOS nhập trùng) bằng 85 bill MePOS thật (4.526.850đ), id mepos-ngt-DEC21-26-xxxx; đơn cũ lưu ở bảng trash. Xoá chốt/mở két 21/12 NGT, 3 đơn web Tú Anh. Thêm kênh 'other' (Khác). Bookmark trước: 0000004d-00000000-00005149-cbd157895eb8e1f15f501ef1b1717dd7. Thiếu bill DEC21-26-0001, 0010 (file hỏng).

-- 2026-12-22: bản fb4cbf6e / web ef3c0a0b (thanh lọc cửa hàng, Đổi kênh bán, popup Làm lại, viền ô số). Không đổi database.

-- 2026-12-22: bản 28b45070 (màu menu trái Admin). Không đổi database.

-- 2026-12-22: bản b396a853 / web 1d27a64d (màn hình bếp mới, bỏ + trước topping, Nhóm món trong trang Món, dấu + nút Thêm, bảng Admin giữ cột). Không đổi database.

-- 2026-12-22: bản cee0360e / web 20f67e82 (màn hình bếp mới: tab Tất cả/Đang làm/Xong, khung Tất cả món, lưới Pinterest, nút ▶ ✓, In tem chỉ khi bấm, hiệu ứng bay vào Xong). Không đổi database.
-- 2026-12-22 16:10 deploy debc8d4f/ea9dbf49: ran 0055_notices_asks.sql (bookmark 00000068-00000000-00005149-b50de9c0643384e3770d6b36ad4bd039)
-- 2026-12-23 07:22 deploy 2c0a3852/38cbc474: ran 0056_cat_service.sql (bookmark 0000006f-00000000-0000514a-28bec258ff0e16dbba2c2765062f50e3)
-- 2026-12-23 07:41 deploy d582d618/d6d23822: ran 0057_bookings.sql (bookmark 00000072-00000000-0000514a-514839396fe8440a927e072f37b89773). Room names/prices not changed yet.
-- 2026-12-23 07:50 deploy 1b0e9e95/d89a9019: admin service bookings (no DB change). Earlier 07:42 renamed cat Cho thuê -> Dịch vụ on live.
-- 2026-12-23 09:28 deploy 842a0d02/0ff9d8ec: new dashboard (no DB change). Previous live: 1b0e9e95/d89a9019
-- 2026-12-23 09:46 bản 720905ce9a67f60f / web 69fc770fba5e1e2f: 0058_item_descr (bookmark 0000007c-000000b1-0000514a-479e1a8dd49b1c5a68e66f61b2717b18)
-- 2026-12-23 10:08 bản 79fb8e74d79d43ac / web 0f7a9504141debd2: 0059_hall_service; stores store-c10 close 08:30 -> 20:30 (bookmark 0000007c-0000014b-0000514a-b8610c963d537e4d6e42f6e032d688c5)
-- 2026-12-23 10:26 bản cde9c0bde3a243f6 / web 8ccf452684da2c4c: trang khách (không đổi DB)
-- 2026-12-23 10:41 bản 68458b90c572bb46 / web 0da8a3f85e83e350: trang khách (cột giỏ máy tính), không đổi DB
-- 2026-12-23 10:52 bản aa2caac1c951f817 / web e9536ba4ff403ef0: items sale=1 cho nhóm dịch vụ (bookmark 0000007c-000001d1-0000514a-f9d88247f999d1924d01c5a4214f1ae0)
-- 2026-12-23 11:05 bản ff2375771c7c0927 / web db4de13813cbe018: lịch dịch vụ, trang khách (không đổi DB)
-- 2026-12-23 11:12 bản 5bcff0a201b21e6a / web f661567ad25199a6: báo lại khách, giỏ đặt chỗ (không đổi DB)
-- 2026-12-23 11:21 bản 1fd9589e1b337b1f / web c2208ef27ffb787d: thứ tự dịch vụ, giờ đã đặt hôm nay (không đổi DB)
-- 2026-12-23 11:49 bản 78e48f73006a3fb0 / web 6f2fda62caaad31a: 0060_scores_asks (scores, ask_files, asks.day2/file_*, bỏ quyền void khỏi roles; bookmark 0000007c-000002a7-0000514a-9e836c34127f2b99b379c7a6895c9b32); dịch vụ huỷ/xoá
-- 2026-12-23 14:48 deploy 367acc9057e2c484 / web 6f2fda62caaad31a / site dbdfe73f67ee9269: MePOS reader (0061_mepos, bookmark 00000086-00000000-0000514a-4ce09f4f723c0a5fb2bfb255452c813d), gampos.com/admin setup key.
-- Bản sao đơn tháng 12 trước khi xoá để đọc lại từ MePOS: bak_dec_orders, bak_dec_ledger, bak_dec_sale_costs, bak_dec_web_orders (xoá các bảng này khi không cần nữa)
-- 2026-12-23 17:50 bản cff83c2b / web 81922a4e: chạy tay 0062_tabs (bảng tabs) và 0063_bill (stores.bill DEFAULT 'print'), bookmark trước 00000094-00000000-0000514a-52effd3dc79d792b81c8932f44ef7f6d.
-- Email Sending bật cho zone gampos.com (subdomain id 88b6517caef7464ea93341d5ff4ec10c, DKIM selector cf-bounce, DNS ready); worker gam-pos có binding send_email EMAIL, gửi từ bill@gampos.com (MAIL_FROM nếu muốn đổi).
-- 2026-12-23 18:27 bản 3a70a97e / web 962becc6: chạy tay 0064_people (items.people), bookmark trước 00000096-00000000-0000514a-b2cee4cb7f590a01005d7a19f4035955. Phòng 1 = 40, Phòng 2 = 15 người.
-- Meet at Cafe lần đầu: worker meetatcafe (build_mac 9ae3ff0c), D1 meetatcafe 004f8540-906b-4c8b-baba-cc5c6d3b1b20 (schema migrations/0001_init.sql chạy tay), custom domain meetatcafe.com + www. Deploy page có target 'mac'.
-- 2026-12-23 18:40 bản 1135c252 / web 4f60cfdb / meetatcafe 04b6d361: chạy tay 0065_stock (items.stock), bookmark trước 0000009a-00000000-0000514a-b8a19eee1a7af758ed9e016f1065cd1b. Thuê TV stock = 1. Thêm dịch vụ Room 1 (DBP, 8 người, 250k/giờ) theo yêu cầu.
-- 2026-12-23 19:38 bản 7569ffcd / web 89fa92c1: bộ chọn thời gian dùng chung, đơn hàng theo khoảng ngày, KPI dịch vụ. Không đổi database.
-- 23/12 19:53 build 4ed352b9 / web f1af4de8: migration 0066_booking (stores.booking), NGT + DBP (store-c10) = 1, TQD = 0. Bookmark trước: 000000a7-00000000-0000514a-9db116b5c0e56be3807229493b366789
-- 23/12 20:12 build 123c4d22 / web 78349ffe: huỷ & hoàn tiền đặt phòng đã trả (web_orders -> no khi refund/void), sức chứa trên gamcoffee.com. Không đổi DB.
-- 23/12 20:19 build 97731251 / web d81df08a: đặt phòng khi quán đóng/offline, huỷ đặt phòng khi bill đã hoàn tiền; 4 web_orders test Tú Anh đã set st='no'. Không đổi schema.
-- 23/12 20:25 build a3a40443 + gampos.com 9f123768: Đội ngũ lọc trạng thái (mặc định Đang làm); gampos.com tắt đăng ký dùng thử (SIGNUP=false trong gampos-web/src/index.js, [data-up]{display:none} trong index.html). Trang deploy giờ có cả target site.
-- 23/12 20:28 demo expenses tháng 11+12/2026: 35 dòng (tiền thuê, điện, nước, internet, vật dụng, sửa chữa, quảng cáo) cho NGT/DBP/TQD, by 'Minh Dang', how bank/cash (không có till). Bookmark trước: 000000a9-0000012f-0000514a-02ba5cadc16b83e5567a4c131849d7d1
-- 23/12 20:37 build bd9229df: Tài chính › P&L 12 tháng (GET /pnl). Không đổi schema.
-- 23/12 20:43 build 5ee1877f: trang Đơn hàng bỏ đơn chỉ có đặt phòng (client-side, onlyBook). Không đổi schema.
-- 23/12 21:14 build a125b845: migration 0067_recur (bảng recurring, expenses.recur), chi phí cố định hàng tháng, tách Tiền điện/Tiền nước (12 dòng demo đã đổi cat). Bookmark trước 0067: 000000ad-00000000-0000514a-380224981323958e1873151c914cdd57
-- 23/12 22:18 build d1c3b756 + site 131dec13: migration 0068 (brands; cats/channels/orders.brand; stores.city='Sài Gòn' cho GAM). gampos.com đăng ký chỉ qua link mời (INVITE trong gampos-web/src/index.js), preset=cooky tạo 3 thương hiệu + 9 kênh sàn + 18 bếp. Bookmark trước 0068: 000000b2-00000000-0000514a-3c517bf919cb114490728f17e81a3329
-- 23/12 22:24 build 0967d41e: hub tenants.preset (ALTER trên HUB D1, 0005_preset.sql), cooky preset chạy ở lần mở đầu; tenants cooky: preset='cooky', stores=20, claim có sẵn. Chủ mở cooky.gampos.com/?claim=<mã> để đặt PIN.
-- 23/12 22:29 build 638ef4cd: sửa 0068 (comment sau ';' làm tenant DO lỗi 1101). cooky.gampos.com chạy lại.
-- 24/12 08:31 build 741cf8e2: migrations 0069 (sups.short) + 0070 (prs, grns, invoices, payments, buys.pr; GAM chưa có đơn mua nên không chuyển dữ liệu). Chuỗi mua hàng, menu Chi tiêu, quản lý loại chi phí. Bookmark trước: 000000c3-00000000-0000514b-765b6b8ecc29d066854f90b19a9972d1
-- 24/12: khi deploy 0072, đặt giá bán từ kho tổng GAM cho PlatformY = giá vốn + 3% (Minh chốt qua voice)
-- INSERT INTO settings (k, v) VALUES ('xfer_markup', '3') ON CONFLICT(k) DO UPDATE SET v = '3';
-- 24/12 09:46 build 5c2f9e54: migrations 0071 (companies legal/tax/address/rep/rep_title/email/phone) + 0072 (stores.depot, xfers) chạy tay; settings xfer_markup = 3. Bookmark trước: 000000cc-0000009c-0000514b-abc52e613b71e419fc284ffd2bdbc24b. Kho tổng + chuyển kho/bán nội bộ, Bảng giá ở Mua hàng, Yêu cầu mua từ Tồn kho, mua hàng chỉ NVL/bao bì/hàng bán sẵn, Chi tiêu › Mua hàng theo hoá đơn, chiều cao control.
-- 24/12 10:29 build b0825534: migration 0073 (prs.kind 'buy'|'supply') chạy tay, bookmark trước 000000d0-00000004-0000514b-de8834c050d7dcb6e03642d2b49fa98d. Yêu cầu hai cấp: cửa hàng → kho tổng (Chuyển kho › Xuất kho), kho tổng → Mua hàng.
-- 24/12 11:59 build 88416d82: migrations 0074 (stores.depot_of, markup) + 0075 (ings.stocked, prods) chạy tay, bookmark trước 000000dd-00000000-0000514b-f80c8e493fdd1b864979d2472e24707a. Live: NGT/DBP/TQD depot_of = store-kho, NGT markup = 3. Kho tổng mặc định, Thiết lập › Kho, Sản xuất.
-- 24/12 12:58 build b6a0272a / web 93e13add: migrations 0076 (jobs.ord/what, prints), 0077 (rets), 0078 (cats.ptype/share), 0079 (stores.partner) chạy tay, bookmark trước 000000ea-00000000-0000514b-9472b965a139e6b7890e5b98a8308bf4. Live: nhóm "Thời Trang" gắn nhầm dịch vụ (70f38961…) ẩn, món dời sang nhóm bede008b… đặt ptype partner; NGT/DBP/TQD partner = 1. Web khách có mục Thời trang.
-- 24/12 13:04 web 8b94c24e: trang Thời trang bỏ ảnh bìa/tên quán; màn hình rộng nền trắng full width.
-- 24/12 13:18 build 83764b1e / web df98966c: Sản phẩm chọn quán thấy cả menu, giữ cuộn; Nguyên liệu cuối Kho hàng; web khách thẻ dãn full width.
-- 24/12 13:37 build 38cc95a9: sửa Cho thuê/Hàng ký gửi đổi quán lại hiện đồ ăn uống.
-- 24/12 14:13 build d4d695de: migration 0080 (sups tax/address/contact/email/bank_*) chạy tay, bookmark trước 000000f6-00000000-0000514b-bb1c73ad52b62b11e755deed606df5fb. Giá nguyên liệu (ex Bảng giá) với giá lần trước, % thay đổi.

-- 24/12 build 02e0cb91: Orders list Số món + Tạm tính; cashier app-order "Giảm theo app" (promo "Giảm trên <app>"), no DB change

-- 24/12 Menu Final import (bookmark 00000100-00000000-0000514b-c4bce897c6ac02dc6c8df65569b0a407): +35 items (cats Premium, Honduras Coffee), +12 ings, repack D00010=79/kg D00067=201/kg, 2 renames for MePOS, all item rsets closed at 1798101736310 and 303 new sets / 706 lines by "Menu Final 24/12"

-- 25/12 build 0cc6c0b5: hub tenants.setup (0006_setup.sql on HUB D1) + Tenant.applySetup; cooky setup v1 applied: 10 stores + CK depot, 18 sample kitchens off
-- 25/12 build c82cf6ed / web 96ee46ff: hoá đơn điện tử máy tính tiền — migrations/0081_einv.sql (companies.einv, orders.buyer, bảng einvs). Nhà cung cấp MISA meInvoice, cấu hình ở Thiết lập › Công ty (chủ quán nhập AppID/tài khoản/mật khẩu, mật khẩu mã hoá bằng GAM_SECRET). Chế độ sandbox tự sinh số cho tới khi có key.
-- 25/12 Premium → size L (bookmark 00000124-00000000-0000514c-43bcf507c8467af098facd487042b072): 26 món cat-premium gộp thành size L của món gốc, giá L theo file Menu Final; 14 món gốc chưa có size được thêm M (giá cũ) + L; 78 rsets (ing/pack) copy sang món gốc với size = L (by 'Menu Final 24/12 size L'); món Premium gone=1, cat-premium gone=1
-- 25/12 build c82cf6ed: migration 0081 áp lên GAM D1 bằng tay (bookmark 00000125-00000000-0000514c-b60e21c932e049160e55e5dbe18bd984); Cashier có lại nhóm Đặt phòng/Thời Trang
-- 25/12 build 1dd2f9ee / web ddeced12: bỏ tab Chung (thiết lập dời về từng mục), Marketing: 3 chương trình có sẵn (cut_max/whys, web_pct/web_cap, app_off) + kênh 'web', lý do quản lý từng dòng; không đổi DB
-- 25/12 Tài sản (bookmark 0000012e-00000000-0000514c-02210583964d1ecd1cf87ca3bcbe7552): migration 0082_assets.sql áp bằng tay (gear += company, kind, unit, qty, sup; gear_log += kind); nhập 661 dòng CCDC từ GAM - DONG GOI 12.xlsx (sheet CCDCKHO→store-kho 224, CCDCC10→store-c10 326, CCDTQD→store-tqd 111; >=30tr = fixed, còn lại tool; note 'CCDC 12/2026'). Sheet CCDCMTL (67 dòng) chưa nhập, chờ hỏi MTL là quán nào

-- 25/12 09:05: nhập 67 CCDC sheet MTL vào store-ngt (company-platformy), note "CCDC MTL 12/2026"; 1 fixed (Eureka Olympus 66.025.000), 66 tool. Bookmark trước: 00000130-00000000-0000514c-7e2a9ba7632c9c4f0de074211dfca81d

-- 25/12 09:28: build 08f4768d / web 542eedd2 lên live. Migration 0083_vat_fill chạy tay (51.052 đơn Mepos: vat = round(total*8/108)); bookmark trước: 00000134-00000000-0000514c-d5c115c473d958bbeaa11475e19e6a00. Dashboard một trang + Báo cáo theo filter, VAT tách khỏi Net, Tài sản, Đội ngũ bỏ lương, sửa Tuần này.

-- 25/12 09:58: build 3371b885 lên live (không đổi DB). Tài chính chỉ P&L (1/3/6/12 tháng), VAT qua Bán hàng, Chi tiêu: Administration + Quảng cáo, P&L: VAT trên COGS, Doanh thu thuần, CM1/CM2, Hoa hồng app, Administration.

-- 25/12 10:22: build 4477963e / web b76faad7 lên live (không đổi DB). Hoa hồng app trên từng bill, Net trừ VAT + hoa hồng, Gross/Net ở box chào, MePOS nhận kênh app + sửa bill cũ khi đọc lại, lưu mepos_sample.

-- 25/12 10:36: build 88ac3d61 lên live. MePOS DeliveryPartner là mã số → mepos_partners; log đếm mã theo quán.

-- 25/12 10:43: build faf9dd5b lên live (MePOS list timeout 50s, per-shop failure tolerant).

-- 25/12 11:04: build ed9bac29 lên live (MePOS fix kênh theo lô). mepos_partners = {"1":"shopee","2":"grab","6":"be"} (8 = TikiFood, bỏ).

-- 25/12 11:09: build 6cad79e5 lên live (MePOS: một quán một ngày mỗi lượt).

-- 25/12 11:46: đọc lại MePOS 01→25/12 xong: sửa kênh 1.186 đơn (grab/shopee/be), thêm 168 đơn mới (24–25/12). Đối chiếu C10 1–17/12 khớp báo cáo MePOS (Grab 195, Shopee 43, Be 4, TakeAway 728). TQD 25 đơn TikiFood (mã 8) để Mang đi.

-- 25/12/2026 14:20 tạo tay trên live: cat nhom-tang-cho-thue "Tầng cho thuê" (service, ptype space) + items tang-2a/2b/3/4/5 (NGT, unit month, sale 0, price 0) — bookmark 0000013a-00000bda-0000514c-19d34b7a3338ca3360336f2606503358

-- 25/12/2026 14:35 deploy f156c425 / web 239d8877: migration 0084_leases chạy tay (leases, channel lease, items.area), Tài chính › Thuế, Thuê tháng, shop hiện tầng trống — bookmark 0000013a-00000c12-0000514c-2404fef6e79b2e434b28b245364d33e3

-- 25/12/2026 14:47 deploy ca12ebc5: Sản phẩm › Cho thuê trang riêng (vSpace), nhóm cho thuê không In tem, Tài chính VAT + Thuế TNDN (trống)

-- 25/12/2026 14:50 đổi id 5 tầng (mã tao đặt ngắn <8 ký tự nên form báo Mã không hợp lệ): tang-2a→tang-2-phong-a, tang-2b→tang-2-phong-b, tang-3/4/5→tang-3-ngt/tang-4-ngt/tang-5-ngt

-- 25/12/2026 15:05 deploy 31c6ecee: Cho thuê nhóm theo category + cột Diện tích/Sức chứa/Tình trạng, Đặt phòng tab giờ/tháng, hồ sơ bên thuê (GET /leases/bills/<id>); trả lại people 40/15/20 cho 3 phòng NGT bị form món cũ xoá

-- 25/12/2026 15:10 tạo tay 2 hợp đồng live: lease-cooky-t3a (Cooky Corporation, Tầng 3 - Phòng A = tang-2-phong-a, 5tr/tháng, từ 2026-10-10, thu mùng 10) và lease-xanhlife-t4 (Xanh Life, Tầng 4 = tang-3-ngt, 50tr/tháng, từ 2026-10-10 tạm) — Minh sẽ sửa ngày/MST sau

-- 25/12/2026 15:18 live: stores.fees shopee 14.78 → 12 (hợp đồng) cho store-c10, store-tqd; Grab vẫn 14.7, Be 19 — chờ bảng đối soát để tách VAT hoa hồng/thuế khấu trừ thành tham số riêng

-- 25/12/2026 15:30 deploy 446824ba: lịch tuần Đặt phòng xoay ngang (giờ cột, ngày hàng)

-- 25/12/2026 15:52 deploy e514f71b: lịch tuần nhãn 2 dòng/hàng thấp, Đặt phòng tab Giao dịch

-- 25/12/2026 16:42 deploy 50a1c2be: migration 0085_fee chạy tay (orders.fee backfill 56.599 bill theo % hiện tại, orders.fee_vat, channels.fvat), Kênh bán % hợp đồng + VAT phí + Tính lại hoa hồng, promo fee, VAT phí vào VAT mua vào, lịch theo giờ mở cửa — bookmark 0000013a-00000ed0-0000514c-82da8fe75e43f30ccf6a44cf0cf05c14

-- 25/12/2026 16:45 live: channels.fvat = 8 cho mọi kênh app; stores.fees % hợp đồng: C10/TQD grab 13.63, grab_offline 13.63, shopee 12, be 17.59 (=19/1.08); NGT grab 22.69, grab_offline 5, shopee 23.15, be 17.59 (giữ tỷ lệ thực trừ cũ); tính lại fee/fee_vat bill app từ 2026-12-01 (1110 grab + 184 shopee/be) — bookmark 0000013a-00000efb-0000514c-4ce206c0d233589bfeea21a5b0b20f1d

-- 25/12/2026 17:06 deploy 4593a4c4: migration 0086 chạy tay (channels.askfee — shopee = 1, orders.fee_x); Cashier ô App trừ, tách VAT phí + phí chương trình; Tính lại hoa hồng bỏ qua bill có fee_x — bookmark 0000013a-00000f54-0000514c-77d3e9a93a26e02038505b3749a57cb2

-- 25/12/2026 18:05 NGT: đối chiếu Grab Merchant 1–25/12 (240 đơn Grab) với GAMPOS (262 bill kênh grab): 23 bill không có trên Grab (mẫu giảm 3%: 24.250, 29.100, 28.130…, 67.900, 62.080) chuyển sang grab_offline (5% + VAT 8%); thiếu 1 bill Grab 50.000 ngày 25/12 (chưa nhập MePOS) — bookmark 0000013a-00001006-0000514c-955e751bf08fa4c94e8dba09bd50486a. Danh sách id: /root/grab/extra_ids.json

-- 25/12/2026 18:15 DBP (store-c10): đối chiếu Grab Merchant 1–25/12 (237 đơn) với GAMPOS (272 bill grab): 37 bill không có trên Grab (mẫu giảm 3%: 47.530, 38.800, 48.500…) chuyển sang grab_offline (13,63% + VAT 8%); thiếu 2 đơn Grab 25/12 (37.000, 57.500) chưa nhập — bookmark 0000013a-0000101a-0000514c-405dcfad656b6fb8608a84325f13bbd3. Ids: /root/grab/extra_dbp.json

-- 25/12/2026 18:25 TQD (store-tqd): đối chiếu Grab Merchant 1–25/12 (563 đơn) với GAMPOS (576 bill grab): 20 bill không có trên Grab (mẫu giảm 3%) chuyển sang grab_offline (13,63% + VAT 8%); thiếu 7 đơn Grab 25/12 chưa nhập — bookmark 0000013a-00001024-0000514c-7373b005e81bf34ef377b0f671a156c7. Ids: /root/grab/extra_tqd.json

-- 25/12/2026 18:49: đọc lại MePOS ngày 25/12 (hàng đợi đặt qua D1, tick qua /api/mepos/tick), thêm 96 bill, sửa 2. Bookmark trước: 0000013a-00001070-0000514c-1d510cc042e7df6ba5e8020553f0773d. MePOS vẫn lấy cả đơn Grab (anh Minh: giữ để so với Grab).

-- 25/12/2026 19:08: deploy bản df3fc823 — migration 0087 chạy tay (companies.apps, stores.grab_id/grab_mid/shopee_id, app_events), grab_id điền sẵn NGT 5-C8ATRFJWJCDDAN, DBP 5-C3C2L8N3UGM2HA, TQD 5-C3JCRXNBCGJTR6. Worker thêm binding BROWSER (Browser Rendering) + nodejs_compat. Bookmark trước: 0000013a-00001120-0000514c-8ef67f2833ddd5b80c6937b90d04b95c.

-- 25/12/2026 19:18: deploy bản 2739ba39 — form Công ty chia 4 tab (chỉ giao diện).

-- 25/12/2026 19:40: deploy 38fd6ce7 (MePOS size L từ SubAmount: nâng size L, tính lại giảm giá/VAT cho bill cũ). Queue đọc lại 1–25/12 đặt qua D1, tick qua /api/mepos/tick; bookmark trước 0000013a-000011a6-0000514c-958d6dcf27419444156c9c5e2deae6d1. Tới 19:40 chạy xong 1–6/12, đang 7/12 (TQD): 239 bill sửa; queue tự chạy tiếp khi có người dùng hệ thống (auto mode chặn việc bấm tick thêm).
-- 25/12/2026 20:30: đọc lại 1–25/12 xong: 911 bill sửa (500 bill nâng size L), gross tới 11:52 ngày 25/12 = 406,73 triệu so MePOS GMV 407,48 triệu; 174 bill còn chênh tiền món (option khác size, không ảnh hưởng tổng/giảm giá).
-- 25/12/2026 20:30: deploy 6e4f7d24 — migration 0088 chạy tay (expenses.vat, recurring.vat). Bookmark trước: 0000013d-00000000-0000514c-e69ca1a90bcf09ee537a6715a3369bbb.
-- 25/12/2026 20:33: deploy 5df296b8 — P&L % trên doanh thu gộp (giao diện).
-- 25/12/2026 20:52: deploy 9c6ec482 — MePOS ToppingList (size/topping thật), huỷ theo bill MePOS xoá; queue đọc lại 1–25/12 lần 2. Bookmark trước: 00000145-00000000-0000514c-9ca97eccd54df2e02b2bb3dee8cbaec1.
-- 2026-12-25 ~22:15 VN: MePOS re-read 01..25/12 done on build 9c6ec482 (ToppingList rebuild + delete-follow).
--   mepos_log: redone 5634, fixed 77, voided 3 (gone on MePOS: C10 23/12 #27 101,500; C10 24/12 #48 57,500; TQD 25/12 #35 275,450), added 0.
--   GAMPOS 01..25/12 live bills: 5,634; gross 413,090,400; discount 51,735,921; total 361,354,479; all bills tv=1, no bill with total > line sum.
--   C10 = 1,639 bills / 116,319,311 — matches MePOS report 20:33 exactly.
--   Bookmark before re-read: 00000145-00000000-0000514c-9ca97eccd54df2e02b2bb3dee8cbaec1
-- 2026-12-26 07:18 VN: deploy 1c0fef0a (no DB change): Đặt phòng bỏ nút Quản lý phòng & thiết bị (quản ở Sản phẩm › Cho thuê); Lịch sử đặt phòng = nút riêng mở popup theo tháng; /pnl trả thêm bk (gross bill chỉ đặt phòng/thuê tháng), P&L hiện 2 dòng dưới Doanh thu gộp khi có.
-- 2026-12-27 07:50 VN: migration 0089 applied by hand (roles.menus, companies.mfee), bookmark before: 0000016b-00000000-0000514e-2acf6f62878fa9b6c20c3a331ee1cea7.
--   UPDATE users SET company='company-gam' for nv-huong-doan (Doãn Hương) and 5c57155f… (Thanh Trung) — Minh asked both into GAM Coffee.
--   deploy 7138c4f1: Thiết lập › Phân quyền (roles × admin sections, roles.menus; null = all); payroll rows carry share (office staff in n companies → 1/n when viewing one company; Lương + Chi tiêu);
--   Chi tiêu company filter bug (inCo(s.id)) fixed; companies.mfee config (parent collects management fee per other company: fix/pct × gross|net) — config only, monthly booking not yet.
-- 2026-12-27 08:02 VN: migration 0090 applied by hand (companies.hq), bookmark before: 0000016b-0000000c-0000514e-dc0ce29c793c6fa1aad44f3dc3519196; UPDATE companies SET hq=1 WHERE id='company-gam'.
--   deploy 9a5bcbf9: company type Headquarter/Franchise (select in edit form, column in list), list columns: Loại, MST, quán, nhân viên, phí quản lý, hoá đơn ĐT, ngân hàng (…4 số cuối); tab Phí quản lý only on hq company.
-- 2026-12-27 08:36 VN: migration 0091 applied by hand (partners table, cats.partner), bookmark before: 0000016d-00000000-0000514e-132346e441affd5c972743af05a6a9b6.
--   INSERT partners partner-lp 'LP' share 0, stores ["store-ngt"], key (secret, in DB); UPDATE cats SET partner='partner-lp' for 'Thời Trang' (bede008b…).
--   deploy 436c02e6: Đối tác menu group (partners / pgoods / psales), GET /partner?k= public report + partner.html, GET /partners/sales, PUT/DELETE /partners;
--   promos carry pt (food|space|partner), bestPromo whole-order hits only lines of that type (o.ptcats), 'lease' hidden from promo channels; mfee tier kind + default net;
--   clients list has stores column; companies ordered hq first + store count; EN 'Khách hàng' = Customers. Partner report link verified live: LP · NGT · 0 sales.
-- 2026-12-27 09:39 VN: deploy fe7ad35e (no DB change): Đối tác group moved above Thiết lập; goods & sold pages per partner (PPN segment); EN strings for partners / mfee / company type.
-- 2026-12-27 09:52 VN: deploy ca424b10 (no DB change): Marketing = two sub-tabs promo (food) / promo2 (space); partner promos (promo.partner) live in partner page tab Khuyến mãi; partner page = Hàng / Khuyến mãi / Đã bán + Hồ sơ popup.

-- 2026-12-27 b726d562: đặt phòng giá thực thu/lý do (cut per line), picker chips multi, nút Đặt phòng per room, GET /web gồm đặt phòng hôm nay. Không đổi DB.

-- 2026-12-27 0092_pay_hist: bookmark trước 00000178-00000000-0000514e-6b64bdcc655a54e8d8a9c7d141ad43ac. Nạp bảng lương kế toán T8–T11/2026 (53 dòng, 4 users tắt: nv-vo-thai-thanh, nv-ngo-nhut-hao, nv-nguyen-thi-minh-hieu, nv-nguyen-thi-hoang-yen). companies.mfee GAM: platformy pct 1% net. Code fecde7c4 chưa deploy (chờ Minh).
-- 2026-12-27 fecde7c4 live. pay_hist của Minh Thư chuyển từ nv-thu sang 02392404-… (Thư KT) theo Minh.
-- 2026-12-27 0093_role_icon: bookmark trước 0000017c-00000000-0000514e-a0377adc7ce0a45e56ef99918e0dc859. Build 6d857d67 live: icon vai trò, P&L company= (mfee dưới CM2, văn phòng thuộc HQ), bỏ share lương. Users văn phòng company=company-gam; 8 tên đầy đủ; nv-thu = Nguyễn Phạm Minh Thư (pay_hist), 02392404… tắt.
-- 2026-12-27 cb6b1d40 live (bookmark trước 0000017d-00000000-0000514e-81a784f3daf4f45ce99c084d12d693e9): companies.mfee giờ là rule của chính franchise (platformy: pct 1% net), HQ mfee rỗng; P&L đọc rules từ companies hq=0. Đối tác: bỏ tab, nút Khuyến mãi/Đã bán/Hồ sơ; hàng ký gửi sold = partner.stores.
-- 2026-12-27 0094_partner_cat: bookmark trước 0000017e-00000004-0000514e-aa915b405c889f9055727aa89db0b854. 91b4637c live (nhóm đối tác, nhãn franchise). mfee platformy 2%. Bản 99af7755 (nhãn "franchise · 2%") build xong, chờ deploy.
-- 2026-12-27 3a7522ff live: CIT, "Phí quản lý (franchise · %)". settings partner_cats=Fashion, partner-lp cat=Fashion.
-- 2026-12-27 app/: vỏ Capacitor iPad+Android (NetPrint TCP 9100, bridge in = /api/pc/<pkey>), public/appbridge.js + index.html script tag: chưa deploy.
-- 2026-12-27 0095_fees: bookmark trước 00000182-00000000-0000514e-d07647d41a6e063153031d8f9e9511cf. df256642 live: Tài chính › Phí quản lý (POST/PUT/DELETE /fees), Thuế TNDN (cit_rate), exp_whys thêm "Phí quản lý", appbridge.js.
-- 2026-12-28 0096_buyers: bookmark trước 00000192-0000009c-0000514f-4fa86a25fd36a6a77f53b1d3e6a4144b. f5db534e: Khách hàng Cá nhân/Công ty (buyers, clients.buyer_tax), mail hoá đơn (einvs.mailed, POST /orders/:id/mail), sửa POST /orders/:id/buyer|einv rơi vào createOrder. MePOS 27/12 đã kéo (211 bill).
-- 2026-12-28 bản 379ee21f: Đơn hàng tag số HĐĐT (GET /orders trả einv_no, buyer) + lọc "Có hoá đơn"; Dashboard cột Tỷ trọng mọi bảng + biểu đồ (shareChart) + Món bán tối đa 10 (moreRows/moreBtn). Không đổi DB.
-- 2026-12-28 bản 08b06afe: Dashboard cột theo ngày (spanPts kind=bar), bảng Theo cửa hàng bỏ cột kênh trên dashboard + stackChart cơ cấu Gross, lề chú thích biểu đồ. Không đổi DB.
-- 2026-12-28 bản 1dacc9b3: Dashboard mặc định Tháng này (RPU), cột So kỳ trước, ô báo cáo 2 cột (repList max 5 + below trên dashboard), Món bán/Theo giờ 5 dòng + Xem thêm; .shc.shbars. Không đổi DB.
-- 2026-12-28 bản a7a4327c: Dashboard masonry (.drep .rep columns:2, .cnt display:contents gồm #rv/#rprod/#rhour), Món bán theo nhóm/theo món + Theo giờ/Theo thứ thành ô riêng (bảng sm, 5 dòng), bảng >8 dòng dùng pctBar trong ô thay biểu đồ. Không đổi DB.
-- 2026-12-28 bản 6ad87add: Dashboard bỏ repList Món bán chạy (/report) khi #drep, ô /analytics theo món đặt tên Món bán chạy, 'Theo nhóm' → 'By Groups'. Không đổi DB.
-- 2026-12-28 bản ef11a78d: .xmb kiểu chữ xanh; colChart (admin.js) cho Theo giờ/thứ (hoursHtml) và Theo ngày/tháng (repList time=true); pct2 → mọi % 2 số lẻ. Không đổi DB.
-- 2026-12-28 bản b4057959: Dashboard layoutRep() 2 cột cố định (data-col/data-ord), Tỷ trọng cuối bảng, spanChart bw=s*0.44, QUIET refresh giữ #drep. Không đổi DB.
-- 2026-12-28 bản a7579347: /analytics cost ước tính (okn/est), marginHtml ô Lãi gộp theo món (data-ord 3, Topping 4), Kênh bán ord 1 cột trái, Món bán chạy 10 dòng, moneyTable dashboard gọn (Đơn/Net/Tỷ trọng + pie). Không đổi DB.
-- 2026-12-28 bản f6a10799: Theo cửa hàng render trong #rv (data-col l ord 0, boxClick sau layoutRep), Thu theo/Khuyến mãi data-col r (0.1/0.2), sort ord parse đúng 0. Không đổi DB.
-- 2026-12-28 bản 43dfe6c3: migration 0097 (companies.pay_terms) đã chạy live, bookmark trước đó 0000019d-000000ee-0000514f-96b5fb117862868fe1087f2f845c7aa4; GAM pay_terms = {"kind":"weekly","dow":4}. public/terms.js dùng chung (payTermsOf, dueOf, termsText); PUT /invoices và quick inv tự tính due. Waiter App + phoneFrame() trong index.html. Dashboard bỏ Theo ngày.
-- 2026-12-28 bản 2d3ad92a + gampos.com 71c55c1d: public/help.js (HELP bài hướng dẫn), menu 'help', nút ? (frame head.help → helpPop), vHelp tìm kiếm; GET/POST /support (env.SUPPORT từ HUB conf support_email/support_zalo qua main.js → header X-Gampos-Support cho tenant DO; EMAIL/MAIL_FROM truyền vào DO env); boss conf KEYS + support_*; gampos.com admin.html mục Hỗ trợ; GET /gaps + loadGaps() ô "Cần bổ sung". Không đổi DB. Minh cần điền support_email ở gampos.com admin.
-- 2026-12-28 bản f0243b72: ô Cần bổ sung (.gapb/.gapc) bong bóng vàng viền gạch 2 cột loại | nội dung, không khung. Không đổi DB.
-- 2026-12-28 4c0e232b: Đơn hàng bảng gọn (bỏ Người bán, thanh toán icon). Không đổi DB.
-- 2026-12-28 f95f38b9: migration 0098_cash.sql (cash_marks) đã chạy live; Tài chính › Dòng tiền.
-- 2026-12-28 41520d57: P&L tách Giảm giá, VAT theo ăn uống / đặt phòng. Không đổi DB.
-- 2026-12-28 ac978307: Đơn hàng chỉ bill ăn uống (food=1). Không đổi DB.
-- 2026-12-29 87c0b0ff: migration 0099_chat.sql (msgs, msg_seen) đã chạy live; đặt phòng Hoàn tất (POST /svcdone), cột Tạo, tin nhắn nội bộ.
-- 2026-12-29 2273601b: tin nhắn giao diện mới + chống trùng, phân trang bảng (15/trang), bỏ nút Grab Cashier, kênh bán bỏ chấm, máy in tem chữ riêng. Không đổi DB.
-- 2026-12-29 e8e5decb: tin nhắn tab Tin nhắn / Danh bạ, tên / quán · vai trò. Không đổi DB.
-- 2026-12-29 750ecdef: Cashier chat as till account (as=store), Danh bạ giữ tab, icon tròn. Không đổi DB.
-- 2026-12-29 269c5cbb: gaps thêm bankurl (link e-banking). Không đổi DB.
-- 2026-12-29 eddc27d2: P&L bảng chuẩn, gập dòng con (mặc định gập), nopg; Đơn hàng Tại quán không số bàn. Không đổi DB.
-- 2026-12-29 c3152a23: lịch sử đặt phòng Giảm + Trạng thái; Đặt phòng chỉ giữ đã qua chưa chốt; MePOS bỏ qua bill trong trash; bill #60 28/12 NGT đã xoá hẳn (trash). Không đổi DB schema.
-- 2026-12-29 19b05ed9: tin nhắn hiện dòng tin cuối. Không đổi DB.
-- 2026-12-29 88738647: danh bạ gom theo quán. Không đổi DB.
-- 2026-12-29 bản 7e469717: nút tin nhắn nhấp nháy khi có tin chưa đọc; popup tin nhắn chỉ cuộn nội dung (ô nhập + tab cố định). Không đổi DB.
-- 2026-12-29 bản 5efd3e47: migration 0100_lease.sql (stores.lease; NGT = 1; DBP booking tắt). Đặt phòng một trang: thuê giờ / thuê tháng / lịch sử; thuê giờ, thuê tháng bật riêng từng quán ở Thiết lập › Cửa hàng.
-- 2026-12-29 bản dd8a24d3: migration 0101_dep.sql (gear.life khấu hao). Đặt phòng: hộp gập có số liệu, lọc tháng bên phải tiêu đề, thanh lọc quán chỉ khi 2+ quán cho thuê. Báo cáo bán hàng, Dashboard, phí quản lý chỉ tính đồ ăn uống (bỏ bill đặt phòng/thuê). P&L: gập theo Gross/Net/CM1/CM2/EBITDA, thêm EBIT (khấu hao), LN trước thuế (lãi vay), LN sau thuế (TNDN 20%).
-- 2026-12-29 bản ea15a9ff: P&L mặc định Tháng này với hai cột MoM / YoY (YoY lấy tháng cùng kỳ năm trước), mũi tên gập bên phải cột Khoản; hộp gập Đặt phòng: mũi tên bên phải, kẻ dưới tiêu đề. Không đổi DB.
-- 2026-12-29 bản 40015a0e: P&L mỗi dòng một hàng; xem một tháng có cột % DT gộp riêng; nhiều tháng ghi % và thay đổi cạnh số; mũi tên gập ở cột cuối. Không đổi DB.
-- 2026-12-29 bản 8e84fa85: migration 0102_brand_stores.sql (brands.sold {store:[kênh]}; brand grill-capsule tạo sẵn, chỉ NGT: takeaway, grab, shopee). Thiết lập › Thương hiệu là ma trận quán × kênh, bật/tắt ngay; thương hiệu gốc (tên quán) là dòng đầu, lưu ở settings brand_sold. Cashier và app khách ẩn nhóm của thương hiệu tắt ở quán/kênh đó. P&L bỏ ghi chú, % DT gộp cạnh số.
-- 2026-12-29 bản 41ad8d54: quản lý (quyền hoàn tiền) nhập lại đặt phòng đã qua (3 tháng), Hoàn tất có ô Ngày ghi bill (ngày đặt phòng / hôm nay; createOrder back+at); Lịch sử đặt phòng đủ cột Tạm tính/Giảm/Tổng/VAT/Net. Không đổi DB.
-- 2026-12-29 bản 7b96745e: Đặt phòng ẩn khi công ty đang chọn không có quán cho thuê; Thêm đặt phòng bỏ phòng tính tháng; Thêm hợp đồng ẩn phòng đang có hợp đồng; Lịch sử đặt phòng gom cột (số đơn + ngày/quán, phòng + loại, khách + icon trả). Data: bill #46/#47 tháng 12 sửa về 5,5tr/55tr theo hợp đồng (bookmark 000001ab-00000324…).
-- 2026-12-29 bản fce138f9: Cashier/nhân viên quán có tab Danh bạ chỉ gồm quản lý (role owner), nhắn trước được cho quản lý; P&L cột Khoản chữ thường. Data: cats cho thuê VAT = 10, bill #46/#47/#49 tháng 12 tính lại VAT 10% (bookmark 000001ab-000003ea…).
-- 2026-12-29 bản ef1a381c: Đặt phòng: hộp gập một dòng (tiêu đề + số liệu + mũi tên), Sắp tới / Đã qua chưa chốt nằm trong hộp Lịch tuần, bỏ kẻ trên tiêu đề mục, vạch dọc và chú thích. Không đổi DB.
-- 2026-12-29 bản 796ca628: migration 0103_rd.sql (items.rd try/ok/no, rd_note). Sản phẩm › R&D: món thử ẩn khỏi Cashier/web/Đồ ăn & uống, công thức + giá vốn như món thật, duyệt → Đưa lên menu (rd='').
-- 2026-12-29 bản 706dbcb6: migration 0104_booking_ch.sql (kênh 'booking' Đặt phòng; web_orders/bill đặt phòng cũ chuyển kênh, bill #49). Đặt phòng từ web/Meet at Cafe/Admin → ch 'booking'. Bill đặt phòng/thuê: bỏ nút mang đi, đổi kênh, báo món, in tem. P&L: gập 2 cấp, bấm cả dòng, chữ 15px. Đặt phòng: số liệu một hàng trên tiêu đề, bỏ box lồng, ngăn bằng kẻ.
-- 29/12/2026 bản 5552c5d9: migration 0105 (items.cost, stores.wifi/wifi_pass, users.trial_till, settings super = Minh Dang, bảng vouchers). Góp ý 9 mục: phụ thu, mã giảm giá, tìm/lọc nhân sự, Chủ (super), hết thử việc, món mua sẵn, bên thuê CCCD, tìm nguyên liệu, xuất 6 báo cáo, tem gọn, wifi + VietQR trên bill.
-- 29/12/2026 bản cff9a63f (không đổi DB): Cashier đặt phòng theo giờ bằng form Admin (svcPop ở gam.js) rồi thu tiền, in bill, kênh Đặt phòng; tự tách bill đặt phòng khỏi đồ ăn uống khi thu một lần; P&L bấm cả dòng, mở một gập nhóm cùng cấp, căn dòng, bỏ Biên EBITDA. Xoá 2 bill MePOS thuê #1 (1/12) và #28 (7/12) trùng đặt phòng #138, #104.
-- 29/12/2026 bản 8f80073b: migration 0106 (web_orders.deposit/dep_mode/dep_at/dep_by, orders.deposit/dep_mode/dep_at). Đặt cọc đặt phòng (form chung Cashier + Admin, POST /svcdeposit, bill ghi cọc, còn thu). Kết ca: khối Đồ ăn uống + khối Đặt phòng, cho thuê (bill bán thật trong ca, o.at > từ lúc mở ca) + Tổng cả ca; đặt phòng nhập lùi ngày không vào két. Hàng ký gửi không topping (gỡ tops của 2 món thời trang live).
-- 29/12/2026 bản 53052efd (không đổi DB): form đặt phòng hai cột (big bk2, chung Admin + Cashier; order.css .big → p.big); DELETE /tills/:id (Quản lý xoá kết ca ghi nhầm, xoá luôn till_opens liên quan).
-- 29/12/2026 bản bded397c (không đổi DB): Đặt phòng › nút Thu đủ cho đặt phòng tương lai (bill ghi ngày thu, trạng thái Đã thu đủ / Đã cọc); bảng Sắp tới gộp cột ngày+giờ, khách+SĐT.
-- 29/12/2026 bản 5d97f499 (không đổi DB): Đặt phòng › bảng "Đặt phòng sắp tới" luôn hiện (tên bảng ở cột đầu), nằm trên hộp Lịch tuần; cọc = 100% tổng (lúc đặt hay nhập cọc sau) thì tự ghi bill ngày đó (fullBill trong staff.js).
-- 7fc0459c: Sắp tới: vòng tròn đếm ngược (ngày/giờ) cạnh ngày, số đơn + ngày tạo cột đầu
-- c33414b7: Dashboard ô Bán kèm + Hay mua chung (GET /analytics basket); Tin nhắn cuộc Hệ thống cho quản lý (gaps, bấm nhảy trang)
-- 1c2b77bd: Dashboard trái doanh thu / phải bill và món, bỏ Cần bổ sung (Tin nhắn › Hệ thống); mobile: bảng gọn, P&L, báo cáo vừa khung
-- 22bbd9f4: Admin mobile: bảng thành dòng gọn (mobCols), dòng bung tại chỗ, menu ⋯ dùng chung (popup, đầu trang), nút hình; sửa Tồn kho / Giá nguyên liệu bị ẩn số
-- 2026-12-29 build 6b75b050: phone header, filter popup, standard forms, booking bill, iPhone fixes. No DB change.
-- 2026-12-29 build 9316a3f8: orders paged on the server, 1-minute client cache, parallel start. No DB change.
-- 2026-12-30 build 0c2a8d36: price per purchase unit, production slips, recipe unit fix, supplier search; migration 0107; 418 suppliers imported by the deploy page.
-- 2026-12-30 bản e33638fa / 0108_kho2: Kho theo bộ tài liệu GAM (giá bình quân, chuyển kho hai bước, đếm và nhận hàng ở quán, duyệt từng dòng, phiếu kho, khoá kỳ, xuất bán 3 tầng, HĐĐT gom cuối ngày). Bookmark trước 000001b7-000008de-00005151-135d6e238ccb2f4a34b22030b8bf9dc1. Cron */5 * * * * đặt bằng API schedules. Tên kho: Gam Coffee - Stock HCM
-- 2026-12-30: đọc MePOS 29-30/12 (371 bill); bỏ 74 bill MePOS trùng GAMPOS ở NGT 29/12 vào trash. Bookmark trước 000001b7-000007e6-00005151-dcf4392efb88f798a17f4a459071712f
-- 2026-12-31 bản 34dc93de: nút Màn hình khách dưới tên người dùng ở Cashier và Admin (không đổi database)
-- 2026-12-31 bản b01ff53f: Màn hình khách hiện đủ món (lớp .cb trùng tên), mã QR vừa màn hình thấp (không đổi database)
-- 2026-12-31 bản ad683dca: Màn hình khách trình bày như phiếu thanh toán (không đổi database)
-- 31/12/2026: bản e789535c (web 7b2648ba): rà ngôn ngữ, tin nhắn điện thoại, đơn Mobile, thông tin dưới bill. Không đổi database
-- 31/12/2026: bản 3e8b36d5: gộp dòng thông tin dưới bill. Không đổi database
-- 31/12/2026: đọc MePOS 31/12 tới 14:40 (162 bill); 2 bill trùng GAMPOS ở NGT (DEC31-26-0049, 0050) vào trash. Bookmark trước 000001c3-00000378-00005152-069992730e94b2e21abb20fe7b89915d
-- 31/12/2026 bản 77595703: migration 0109 (users.av), 0110 (stores.geo, clock.geo_in/geo_out). Chấm công trên Staff App (vị trí + ảnh), nhân viên quán vào thẳng Staff App, ảnh đại diện, sửa Staff App trắng trang (trùng tên wide). Bookmark trước 000001c3-0000047a-00005152-08fa2e5d943aca2003b94c24c654a3f7
-- 31/12/2026: nạp bảng lương T12/2026 vào pay_hist (GAM 15 dòng, PlatformY 7 dòng); thêm user tắt nv-thieu-thi-thao-nhi (NGT). Thương và Dương Thị Hồng Nhạn trong GAMPOS thuộc company-gam nhưng file lương ở PlatformY: chờ Minh quyết
-- 31/12/2026 bản fd5b3b36 (không đổi database): bỏ chấm công trên Staff App (chỉ còn máy Cashier; cột stores.geo, clock.geo_* để trống), Thông báo nằm trong Tin nhắn, menu trái có icon, Thu nhập hiện thực lãnh khi đã có bảng lương
-- 31/12/2026 bản 21f26bd7 (không đổi database): Staff App trang Tổng quan (#me/home), icon máy ảnh đổi ảnh đại diện, tên app ở thanh trên và đầu menu trên điện thoại
-- 31/12/2026: bảng lương PlatformY T12 bản sửa: Xuân Ngọc gross 7.777.908 → 7.220.358, net 7.220.358 → 6.662.808. Bookmark trước 000001c3-000005d0-00005152-397dcadcf19fd506ac8a4bc01be073bd
-- 31/12/2026: Dương Thị Hồng Nhạn (đã nghỉ) chuyển sang NGT / PlatformY (bookmark trước 000001c3-000005e2-00005152-5f683df152178d5fd9879c45ad0261cf)
-- Lúc deploy 0111: UPDATE users SET payco='company-platformy' WHERE id='nv-thuong'; pay_hist.ot_min T12: gia-huy 4260, tuong-vy 2520, khanh-linh 4200, thoai 4620, nhan-thao-phuong 1260, khue 1350, nhat-linh 450, trung-hieu 3420, xuan-ngoc 1680, tuong-an 5880, hong-nhan 1680
-- 31/12/2026 bản bb469941: migration 0111 (users.payco, pay_hist.ot_min) + data Thương payco=company-platformy, ot_min T12. Cảnh báo OT > 40h, header Admin mobile = mục lớn. Bookmark trước 000001c3-0000060c-00005152-55d3325bdcc09915ff5ac85f444b3f78
-- 31/12/2026 bản 251e4b56 (không đổi cấu trúc). Bookmark trước 000001c3-000006cc-00005152-01e6d901f83459d66fa086fbe987b351
--   data: phí quản lý PlatformY from 2027-01; Linh Mai, Hà Phương payco=company-gam; vai trò store: perms từ [orders,report,money,count,receive,waste,togo,void_mark] + 12 menus → [count,receive,togo,void_mark,waste], menus NULL
--   code: Nhân sự › Lương (GET /paylog), VAT phí app theo vat_plan, điểm 0..200, quản lý có pay_hist từ 2026-12 vào bảng lương/P&L
-- 31/12/2026 16:20: build 1688e4c3 (Vận hành trong Tin nhắn, header Staff App, Yêu cầu, bỏ dòng Đổi ảnh đại diện). Không đổi database.
-- 31/12/2026 16:35: build 8df15309 (bảng khuyến mãi theo loại, mua X tặng Y, combo, thứ trong tuần). Không đổi database.
-- 31/12/2026 16:55: build 7a9f545f, web fade9539 (User App, F&B, lọc kênh thả xuống, gamcoffee.com tính mua tặng/combo). Không đổi database.
-- 31/12/2026 18:32: build 58e87688, web 32305da8 (Phân tích tháng, Lịch ca theo tuần). Không đổi database.
-- 01/01/2027 11:30: build 11bd3457, web e6c311dc (đăng nhập email). Migration 0112, bookmark trước khi đổi 000001c3-00001af0-00005153-1c8300d6aa75c32d364374da108fbce0. gam-web thêm binding EMAIL.
-- 1/1/2027 17:35: build 2e99b461 / web 04acc84e: dat mon bang giong noi (Cashier, User App). Khong doi database.
-- 1/1/2027 18:07: build cdaaff98: Cashier tren dien thoai gon lai, nut hinh. Khong doi database.
-- 1/1/2027 18:22: build fbf39295 / web a6ac965d: User App noi de order, mon bay vao gio; Cashier hoi lai bang giong. Khong doi database.
-- 1/1/2027 18:31: build ad59eaaa / web 4444ff37: nghe ten mon tieng Anh. Khong doi database.
-- 2027-01-01: build d0805f24 / web ca1c8ac5: bộ nghe riêng (Workers AI, binding AI), lựa chọn món bằng giọng nói. Không đổi database.
-- 2027-01-01: build 44c3a6be / web c28fd3d6: voice tự tắt (5 giây chưa có món, 15 giây đã có món, 20 giây không ra món). Không đổi database.
-- 2027-01-01: build 95f25e42 / web e863207f: tắt AI nghe, về bộ nghe của máy, chống trùng món, tiếng tít. Không đổi database.
-- 2027-01-01: build eb4b9d64 / web 85b16917: migration 0113, Dạy voice, nạp thư viện cách đọc (deploy/says-seed.json, khoá seed_voice_says_1).
-- 2027-01-01: build 7af84eb8 / web e4ef7bc7: popup món 4 tab (ảnh, tên đứng yên), Sửa topping 2 tab, giữ giá vốn khi không gửi. Không đổi database.
-- 2027-01-01 20:33 build 3cc2dad4 / web a8446773: voice Q&A, milk/bean swap (settings voice_swaps), option popup by voice, talk-back clips, kitchen reminders; items.says += Almond Latte 4, Latte 3 phrases
-- 20:36 web 7ddde01e: gamcoffee.com also serves say-lost/menu/none/pick.mp3
-- 2027-01-01 21:03 build ec07886e / web 8de45fde: cashier voice echoes item, asks size/hot-iced/sweetness, confirms; partner+rental items excluded from voice; Xong button moved to Admin voice training; say-pack.json; items.says += Cappuccino 3 phrases (capo, ca pô, cáp pô)
-- 2027-01-01 21:16 build 04fdf22a / web d009ef24: voice popup closes when item complete; VN-EN name table merged into items.says/tops (seed_voice_says_2)
-- 01/01/2027 23:10: đọc MePOS 1/1/2027: 151 bill, 9.751.203đ (C10 46, TQD 41, NGT 64). Bookmark trước 000001c3-00002c18-00005153-bcdffa71e768794cef12bd762db25ff7. Bản 04c60bfd / 76ba108a đã đặt lên trang deploy, chờ trang đó mở để chạy (cập nhật man.json sau khi build đổi).
-- 2027-01-02 06:38 build 9fe47409 / web 0ed60bf1 live: giọng đọc thu lại (say-pack0..7.json), nhãn món trong bill, MePOS bỏ dấu chấm cuối tên món, seed_voice_says_3
-- 2027-01-02 07:50 build f90b2fe6 / web 81a219c6: voice đoán món gần đúng, hỏi lại, khách đồng ý mới vào bill; sửa 'anh một latte' bị hiểu thành Almond Latte; seed_voice_says_4
