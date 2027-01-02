# Hướng dẫn chạy & test Print Bridge trên Windows

Môi trường test gồm hai tiến trình chạy trên `127.0.0.1`:

| Thành phần | Địa chỉ | Vai trò |
|---|---|---|
| Mock Cloud Print | http://127.0.0.1:4000 | Tạo job (REST), đẩy job xuống bridge (WebSocket), nhận ACK, xem lịch sử job |
| Print Bridge | http://127.0.0.1:4100 | UI test, quản lý máy in, hàng đợi, in TCP 9100, gửi WhatsApp |
| Máy in giả | 127.0.0.1:9100 | Do bridge tự mở, lưu dữ liệu nhận được thành file `.raw` |

Luồng dữ liệu: nút trên UI (hoặc script/curl) → `POST /api/jobs` trên cloud → cloud đẩy `print_job` qua WebSocket → bridge xử lý → bridge gửi ACK `POST /api/jobs/:id/ack`.

## 0. Chuẩn bị

Cần Node.js 22 trở lên.

```powershell
npm install
```

Tùy chọn: chép `.env.example` thành `.env` để đổi port. Lần chạy đầu bridge tự chép `printers.example.json` thành `printers.json`.

## 1. Khởi động

```powershell
npm start
```

Lệnh này chạy cả cloud và bridge trong một cửa sổ. Muốn tách hai cửa sổ thì dùng `npm run cloud` và `npm run bridge`.

Mở http://127.0.0.1:4100. Thanh trên cùng phải báo **Cloud WS: đã kết nối** và **Máy in giả 9100: nghe :9100**.

Kiểm tra nhanh bằng dòng lệnh:

```powershell
curl.exe http://127.0.0.1:4100/health
```

## 2. Cấu hình máy in APOS và `whatsapp_channel`

Có hai cách, cả hai đều có hiệu lực ngay, không cần restart:

- **Web UI**, mục *3. Máy in*: thêm, sửa, bật/tắt, xóa, **Test kết nối**.
- **Sửa tay `printers.json`**: bridge tự nạp lại trong khoảng 1 giây. Nếu file sai cú pháp, bridge giữ cấu hình cũ và báo lỗi trên UI.

Mỗi máy in có: `id`, `name`, `brand`, `transport: "tcp"`, `host`, `port`, `protocol` (`tspl` | `zpl` | `raw`), `label_size_mm`, `gap_mm`, `dpi`, `enabled`, `default_whatsapp_channel`.

Tem được vẽ thành ảnh rồi gửi dạng raster (`BITMAP` của TSPL hoặc `^GF` của ZPL), nên dấu tiếng Việt không phụ thuộc font trong máy in. Với `protocol: "raw"`, bridge gửi nguyên `payload.raw_base64` nếu job có trường này, không có thì dùng TSPL.

### Ba chế độ in (`print_mode`, mục *1. Chế độ test*)

| Chế độ | Hành vi | Dùng khi |
|---|---|---|
| `mock_tcp_9100` (mặc định) | Gửi TCP thật tới máy in giả `127.0.0.1:9100`, lưu `data/mock-printer/*.raw` | Chưa có máy in |
| `dry_run` | Không mở socket, chỉ lưu `data/jobs/<job_id>/payload.*.bin` | Chỉ muốn soi payload |
| `real` | Gửi TCP tới `host:port` của máy in | Đã cắm máy APOS vào LAN/Wi-Fi |

### Test với máy APOS thật

1. In trang self-test trên máy APOS để lấy IP, hoặc xem IP trong router.
2. Kiểm tra máy tính thấy máy in: `Test-NetConnection 192.168.1.50 -Port 9100`.
3. Trên UI: **Sửa** máy in, điền `host`, chọn đúng `protocol` và khổ tem.
4. Chọn `print_mode = real`, bấm **Test kết nối**, rồi bấm **In máy in thật**.

Nếu tem in lệch hoặc trắng: kiểm tra lại `label_size_mm`, `gap_mm`, `dpi`, và thử đổi `protocol` giữa `tspl` và `zpl`.

### Thứ tự chọn `whatsapp_channel`

1. Ô **Ghi đè nhanh `whatsapp_channel`** trên UI (nếu có giá trị).
2. `whatsapp_channel` trong job.
3. `default_whatsapp_channel` của máy in.

Channel được đọc tại thời điểm gửi, nên đổi xong là job kế tiếp dùng ngay tên mới.

## 3. Mở tab Chrome WhatsApp Web

```powershell
powershell -ExecutionPolicy Bypass -File scripts\start-chrome-whatsapp.ps1
```

Script mở Chrome với `--remote-debugging-port=9222` và một profile riêng tại `data\chrome-profile`. Quét QR đăng nhập ở lần đầu; các lần sau profile giữ phiên.

Trên UI bấm **Kiểm tra tab Chrome**. Kết quả phải là "Thấy tab WhatsApp Web".

Đặt tên channel **khớp chính xác** tên chat hoặc nhóm hiển thị trong WhatsApp (phân biệt hoa thường và dấu). Bridge không gửi nếu không tìm được tên khớp chính xác.

Muốn thử luồng WhatsApp mà chưa cần Chrome: chọn `whatsapp_mode = dry_run`. Bridge vẫn tạo `label.png` và gửi ACK, nhưng không đụng tới Chrome.

### Rủi ro và hạn chế của cách tích hợp này

- **Chrome 136 trở lên** bỏ qua `--remote-debugging-port` trên profile mặc định, nên bắt buộc dùng profile riêng. Hệ quả: phải đăng nhập WhatsApp lại trong profile đó.
- **Cổng debug 9222** cho phép điều khiển toàn bộ trình duyệt đó. Chỉ dùng profile này cho WhatsApp test, không mở cổng ra LAN.
- **WhatsApp Web đổi DOM** không báo trước. Toàn bộ selector nằm trong `bridge/whatsapp/selectors.js`; khi gửi lỗi vì không tìm thấy nút, sửa ở đó.
- **Tự động hóa WhatsApp Web trái điều khoản dịch vụ** và có thể khiến số bị giới hạn hoặc khóa. Chỉ dùng số test. Bridge giãn cách tối thiểu 3 giây giữa hai lần gửi (`WHATSAPP_MIN_INTERVAL_MS`).
- **Kênh (Channels) dạng broadcast** nằm ở tab riêng của WhatsApp; bridge tìm trong danh sách chat và nhóm.
- **Cửa sổ Chrome phải đang mở** và không bị thu nhỏ quá lâu, nếu không thao tác có thể chậm hoặc timeout (mặc định 30 giây).

- **Selector dựa trên nhãn tiếng Anh** của WhatsApp Web (`Attach`, `Photos & videos`, `Send 1 selected`, `Add a caption`). Nhãn tiếng Việt trong `selectors.js` là phỏng đoán, chưa kiểm chứng; nếu WhatsApp Web đang hiển thị tiếng Việt mà gửi lỗi, đổi ngôn ngữ WhatsApp sang English hoặc sửa nhãn trong file đó.
- **Màn hình xem trước ảnh đôi khi bị đơ** sau một lần gửi lỗi (không nhận Close hay Escape). Bridge tự tải lại tab WhatsApp Web trước lần gửi kế tiếp, mất khoảng 4 giây.

Luồng này đã gửi thành công một tem vào một nhóm test (WhatsApp Web giao diện tiếng Anh, cửa sổ Chrome đang hiển thị), mất khoảng 4 giây. Chưa thử khi cửa sổ Chrome bị thu nhỏ, và chưa thử với Channels.

Khi gửi lỗi, chạy lệnh sau để biết selector nào không còn khớp. Lệnh chỉ đếm phần tử, không gửi gì và không đọc nội dung chat:

```powershell
node scripts/check-whatsapp-selectors.mjs
```

## 4. Bấm từng nút và xác minh hai luồng không gọi chéo

Mục *2. Bắn job mẫu* có hai nút riêng:

- **In máy in thật** tạo job `target: "printer"`.
- **Gửi WhatsApp** tạo job `target: "whatsapp"`.

Tương đương bằng script:

```powershell
node scripts/send-job.mjs --list
```

```powershell
node scripts/send-job.mjs --target printer --fixture 0
```

```powershell
node scripts/send-job.mjs --target whatsapp --fixture 2
```

Tương đương bằng curl, gọi API của bridge:

```powershell
curl.exe -X POST http://127.0.0.1:4100/test/send -H "content-type: application/json" -d '{\"target\":\"printer\",\"fixture\":0}'
```

### Cách xác minh

Sau khi bấm **In máy in thật**:

| Kiểm tra ở đâu | Kết quả mong đợi |
|---|---|
| Thanh trên cùng | `TCP gửi` tăng 1, `WhatsApp gửi` không đổi |
| Bảng *Job bridge đã nhận* | `printer_status = printed`, `whatsapp_status` để trống |
| Cloud http://127.0.0.1:4000 | ACK lần lượt `received`, `printing`, `printed`; không ACK nào có `whatsapp_status` |
| `data/mock-printer/` | Có file `.raw` mới |

Sau khi bấm **Gửi WhatsApp**:

| Kiểm tra ở đâu | Kết quả mong đợi |
|---|---|
| Thanh trên cùng | `WhatsApp gửi` tăng 1, `TCP gửi` và số file máy in giả nhận không đổi |
| Bảng job | `whatsapp_status = sent`, `printer_status` để trống |
| Cloud | ACK `received`, `sending`, `sent`; không ACK nào có `printer_status` |
| Chat WhatsApp | Có ảnh tem kèm chú thích đơn hàng |

Khi WhatsApp lỗi (chưa mở Chrome, sai tên channel), job WhatsApp báo `failed` kèm lý do, còn job máy in gửi cùng lúc vẫn `printed`. Hai luồng dùng hai hàng đợi riêng.

## 5. Test chống in trùng

1. Tích **Dùng `idempotency_key` cố định**.
2. Bấm **In máy in thật**: job được in, `TCP gửi` tăng 1.
3. Bấm lần nữa: UI báo cloud phát hiện trùng, không có job mới, `TCP gửi` không đổi.
4. Tích thêm **Ép cloud đẩy lại job trùng xuống bridge** rồi bấm lần nữa: lần này job trùng xuống tới bridge, bridge bỏ qua. `trùng bỏ qua` tăng 1, cột *Trùng* của job ghi `1× bỏ qua`, `TCP gửi` vẫn không đổi.

Bằng script:

```powershell
node scripts/send-job.mjs --target printer --fixture 0 --key demo-key-1
```

```powershell
node scripts/send-job.mjs --target printer --fixture 0 --key demo-key-1 --redeliver
```

Lần đầu trả `HTTP 201 job moi`, lần sau trả `HTTP 200 TRUNG`.

Bridge lưu các key đã xử lý trong `data/jobs.json`, nên tắt mở lại bridge vẫn không in trùng. Nếu bridge bị tắt khi job đang in dở, lần khởi động sau job đó được đánh dấu `failed` thay vì tự in lại; bấm **Reprint** nếu cần.

Nút **Reprint** tạo một job mới có `idempotency_key` mới, cùng `target` với job gốc.

## 6. Test đổi channel WhatsApp không restart

1. Chọn `whatsapp_mode = dry_run` nếu chưa muốn gửi thật.
2. Bấm **Gửi WhatsApp**. Cột *Chi tiết* ghi channel và nguồn, ví dụ `"GAM Bình Thạnh - Bar" (job)`.
3. Điền tên mới vào ô **Ghi đè nhanh**, bấm **Lưu channel**.
4. Bấm **Gửi WhatsApp** lần nữa. Cột *Chi tiết* ghi tên mới và nguồn `(override)`.
5. Xóa ô ghi đè, lưu, rồi sửa `default_whatsapp_channel` trong `printers.json` bằng Notepad. Log báo `Nap cau hinh (file thay doi)`.

Trong suốt các bước này, `connected_at` trong `/health` không đổi, tức bridge không khởi động lại.

## 7. Test tự động

```powershell
npm test
```

Bộ test tự dựng cloud và bridge trên port 4900/4910 với thư mục dữ liệu tạm, không đụng tới `printers.json` hay `data/` thật, không cần máy in hay Chrome. Nó kiểm tra: hai luồng không gọi chéo, ACK riêng, chống trùng ở cả cloud và bridge, đổi channel qua API và qua file, WhatsApp lỗi không chặn máy in, `dry_run`, FIFO theo máy in, payload TSPL và ZPL.

## API tham khảo

### Print Bridge (`127.0.0.1:4100`)

| Method | Đường dẫn | Mô tả |
|---|---|---|
| GET | `/health` | Trạng thái WS, queue, bộ đếm, máy in giả, ACK chờ gửi |
| GET, POST | `/printers` | Liệt kê, thêm máy in |
| PUT, DELETE | `/printers/:id` | Sửa (nhận cả cập nhật từng phần như `{"enabled":false}`), xóa |
| POST | `/printers/:id/test` | Thử mở kết nối TCP, không in |
| GET, PUT | `/settings` | `print_mode`, `whatsapp_mode`, `whatsapp_channel_override` |
| GET | `/jobs`, `/jobs/:id` | Job đã nhận và trạng thái |
| GET | `/jobs/:id/label.png` | Ảnh tem |
| POST | `/jobs/:id/reprint` | Tạo job mới từ job cũ |
| POST | `/test/send` | Bắn job mẫu lên cloud: `{target, fixture, printer_id, fixed_key, redeliver, idempotency_key, whatsapp_channel}` |
| GET | `/whatsapp/status` | Chrome có mở cổng debug và có tab WhatsApp không |
| GET | `/events` | Log realtime (SSE) |

Bridge chỉ bind `127.0.0.1` và từ chối request có `Origin` khác chính nó.

### Mock Cloud Print (`127.0.0.1:4000`)

| Method | Đường dẫn | Mô tả |
|---|---|---|
| POST | `/api/jobs` | Tạo job. Trùng `idempotency_key` thì trả `200` kèm `duplicate: true`. Thêm `?redeliver=1` để ép đẩy lại |
| GET | `/api/jobs`, `/api/jobs/:id` | Lịch sử job kèm toàn bộ ACK |
| POST | `/api/jobs/:id/ack` | Bridge báo `printer_status` hoặc `whatsapp_status` |
| DELETE | `/api/jobs` | Xóa lịch sử |
| WS | `/ws?bridge_id=...` | Đẩy `print_job`; khi bridge kết nối lại, gửi lại các job chưa có trạng thái cuối |

Mock cloud giữ job trong bộ nhớ, tắt đi là mất lịch sử.

## Cấu trúc thư mục

```
mock-cloud-print/server.js    Cloud Print giả lập
bridge/server.js              Webserver + REST của bridge
bridge/dispatcher.js          Dedupe và tách hai luồng printer / whatsapp
bridge/config-store.js        printers.json + settings, tự nạp lại
bridge/queue.js               FIFO theo từng máy in
bridge/job-store.js           Lưu job và trạng thái (data/jobs.json)
bridge/cloud-client.js        WebSocket tới cloud, gửi ACK có retry
bridge/label/                 Vẽ tem PNG, mã hóa TSPL / ZPL
bridge/transport/             TCP 9100 và máy in giả
bridge/whatsapp/              Gửi qua Chrome DevTools Protocol, selector tách riêng
bridge/public/index.html      UI test
fixtures/orders.js            5 đơn mẫu, 9 tem
scripts/                      send-job.mjs, start-chrome-whatsapp.ps1, dev.mjs
test/e2e.test.mjs             Test end-to-end
```
