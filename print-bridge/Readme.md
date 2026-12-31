# Nhiệm vụ: Mở rộng Agent Windows thành môi trường test Print Bridge dạng Webserver (Cloud Print localhost + APOS qua mạng + 2 nút in/WhatsApp độc lập)

Bạn là coding agent. Hãy đọc code **Agent Windows hiện tại** trong repo trước khi sửa, **giữ lại cấu trúc, convention và phần lõi kết nối/queue nếu đã dùng được**, không đập đi viết lại toàn bộ nếu không cần thiết.

## Mục tiêu test end-to-end
Dựng môi trường test chạy local trên Windows (ưu tiên đóng gói/chạy Print Bridge dưới dạng **webserver cục bộ** — HTTP/WebSocket daemon + trang UI test đơn giản — để dễ start/stop, xem log, quản lý máy in và bắn test nhanh) nhằm kiểm chứng toàn bộ chuỗi:
1. **Localhost Cloud Print Server (mock/dev):** Giả lập dịch vụ Cloud Print (REST API tạo job + WebSocket/SSE push hoặc pull-lease + endpoint nhận ACK/status + giao diện/API xem lịch sử job).
2. **Windows Print Bridge (webserver cục bộ, mở rộng từ agent hiện tại):**
   - Chạy như một webserver lắng nghe loopback (`127.0.0.1`), có giao diện web tối giản để quản lý máy in, xem trạng thái WS/queue/ACK, xem preview ảnh tem, đổi `whatsapp_channel` và trigger test (kèm REST/CLI nếu cần).
   - Kết nối outbound tới localhost Cloud Print Server, nhận `print_job` (ưu tiên `label` dán ly cho máy in tem **APOS** qua mạng LAN/Wi-Fi).
   - Hỗ trợ **2 nút hành động độc lập** (không gộp chung một nút):
     - **In máy in thật (`target: "printer"`):** Chỉ gửi raw payload (TSPL/ZPL hoặc raster bitmap) tới máy in APOS qua **TCP `port 9100`** (hỗ trợ bật/tắt `dry_run` / `mock_tcp_9100` để test khi chưa cắm máy in thật, lưu file `.bin`/`.raw` để soi); **không** mở/gửi WhatsApp.
     - **Gửi message WhatsApp (`target: "whatsapp"`):** Chỉ gửi tin nhắn + đính kèm **ảnh tem (`label.png`)** tới kênh/chat WhatsApp đang mở trên tab Chrome theo `whatsapp_channel` cấu hình được; **không** gửi raw socket tới máy in APOS.
3. Dữ liệu test phải **giả lập thông tin thực tế của tem dán ly** (tên quán/chi nhánh, mã đơn, tên món, size, lượng đá/đường, topping, ghi chú, giờ tạo, số thứ tự tem `1/2`, `2/2`).

## Yêu cầu chức năng cho Print Bridge (Webserver)
- **Giao diện & API cục bộ (bind `127.0.0.1`):** Trang web test/điều khiển nhẹ (Add/Edit/Enable-Disable/Test máy in, cấu hình & ghi đè nhanh `whatsapp_channel`, 2 nút **In máy in thật** và **Gửi WhatsApp** riêng biệt, bắn job mẫu, xem log realtime, xem preview ảnh tem, nút Reprint) + endpoint `/health`, `/printers`, `/jobs`.
- **Quản lý cấu hình máy in:** Lưu cấu hình nhiều máy in (tối thiểu có `id`, `name`, `brand: "apos"`, `transport: "tcp"`, `host`, `port: 9100`, `protocol: "tspl" | "zpl" | "raw"`, `label_size_mm`, `dpi`, `enabled`, `default_whatsapp_channel`), hỗ trợ sửa qua file config + Web UI/API mà không cần restart bridge khi đổi channel.
- **Hàng đợi, trạng thái tách biệt & chống trùng:** Giữ FIFO queue theo từng máy in, dedupe theo `idempotency_key` / `job_id`, lưu và gửi ACK/trạng thái riêng biệt (`printer_status`, `whatsapp_status`) về localhost Cloud Print Server.
- **Render preview ảnh tem (PNG):** Từ payload tem (hoặc canvas/bitmap/TSPL/ZPL metadata), xuất ra file ảnh PNG sắc nét (đúng tỷ lệ tem) để hiển thị trên webserver UI, lưu lịch sử test và gửi lên WhatsApp.

## Yêu cầu tích hợp WhatsApp trên tab Chrome (rõ trade-off)
- Mục tiêu: Khi bấm **Gửi WhatsApp**, bridge tự động gửi message + đính kèm **ảnh tem (`label.png`)** vào đúng **kênh/chat WhatsApp** theo `whatsapp_channel` đang mở sẵn trên tab Chrome.
- Khảo sát và chọn cách khả thi nhất trên Windows (ví dụ: Chrome DevTools Protocol / Playwright hoặc Puppeteer attach vào Chrome đang mở với `user-data-dir` / remote-debugging-port, hoặc extension/native messaging host nếu phù hợp), **nêu rõ rủi ro/hạn chế** (Chrome flag bảo mật, đổi DOM WhatsApp Web, chặn upload file, rate limit) và tách riêng module WhatsApp để **không làm block hoặc làm fail queue in của APOS** nếu WhatsApp lỗi.

## Dữ liệu giả lập thực tế (mẫu tham chiếu)
Tạo bộ script/fixture sinh ít nhất 3–5 đơn mẫu dán ly, ví dụ:
- `GAM COFFEE - Chi nhánh Bình Thạnh` | Đơn `#HD-20261224-108` | `Trà sữa Oolong Rang` (Size L, 70% đường, 50% đá, +Trân châu trắng, Ít ngọt) | Tem `1/2`
- `The Nest Stay / Farm` | Đơn `#ORD-209` | `Cà phê muối` (Mang đi, Không đá) | Tem `1/1`
- Kèm trường `tenant_id`, `branch_id`, `printer_id`, `order_id`, `idempotency_key`, `job_type: "label"`, `target: "printer" | "whatsapp"`, `whatsapp_channel`.

## Yêu cầu đầu ra
1. **Code cập nhật** cho agent Windows hiện tại (chạy dưới dạng webserver cục bộ + UI test) + module `mock-cloud-print` chạy localhost.
2. **File cấu hình mẫu** (`printers.example.json` / `.env.example`) có sẵn cấu hình máy in APOS qua mạng và `default_whatsapp_channel`.
3. **Tài liệu hướng dẫn chạy & test từng bước** trên Windows:
   - Khởi động localhost Cloud Print Server và webserver Print Bridge.
   - Mở giao diện webserver để thêm/cấu hình máy in APOS (test cả `mock_tcp_9100` và TCP `9100` thật) và đặt `whatsapp_channel`.
   - Mở đúng tab Chrome WhatsApp Web & kiểm tra gửi ảnh tem.
   - Bấm từng nút (**In máy in thật** / **Gửi WhatsApp**) độc lập qua UI/curl/script, xác minh 2 luồng không gọi chéo nhau, kiểm tra ACK riêng trên Cloud Print, kiểm tra chống in trùng (gửi lại cùng `idempotency_key`), và test đổi tên channel WhatsApp không cần restart bridge.