# Print Bridge: đặc tả cho coding agent

Tài liệu này mô tả ứng dụng **GAM Print Bridge** đủ chi tiết để một coding agent viết lại từ đầu trên một nền tảng mới, hoặc sửa bản đang có mà không phá hành vi. Mọi con số và quy tắc ở đây lấy từ mã nguồn trong repo này (bản Windows C# và bản Android Kotlin) và từ `docs/PRINT_BRIDGE_PARTNER_GUIDE.md`.

Khi tài liệu này và mã nguồn khác nhau, mã nguồn và test là chuẩn. Khi mã nguồn và `PRINT_BRIDGE_PARTNER_GUIDE.md` khác nhau về giao thức, guide là chuẩn.

## 1. Bridge làm gì

GAMPOS là hệ thống bán hàng chạy trên web. Khi nhân viên bán một đơn, máy chủ GAMPOS vẽ bill, phiếu bếp và tem dán ly thành **ảnh bitmap 1-bit** rồi xếp vào hàng đợi của cửa hàng. Máy chủ không nói chuyện được với máy in trong mạng nội bộ của quán.

Bridge là chương trình chạy trong mạng của quán, làm đúng ba việc:

1. Hỏi máy chủ GAMPOS mỗi 2 giây: "có phiếu nào cần in không?"
2. Chuyển ảnh bitmap thành lệnh máy in (ESC/POS, TSPL hoặc ZPL) và gửi tới máy in.
3. Báo lại cho máy chủ phiếu nào in xong, phiếu nào lỗi.

Bridge **không** vẽ nội dung phiếu, không biết giá, món hay khách hàng. Bố cục phiếu do GAMPOS quyết định.

### Ngoài phạm vi

- Không gửi WhatsApp, không có tính năng nào ngoài in.
- Không đăng nhập bằng tài khoản nhân viên và không bao giờ giữ token nhân viên. Thông tin xác thực duy nhất là mã kết nối của cửa hàng.
- Không đồng bộ cấu hình máy in lên máy chủ. Host, giao thức và khổ tem chỉ nằm trên máy chạy bridge.
- Chưa hỗ trợ máy in Bluetooth.

## 2. Mô hình vận hành

- **Một cửa hàng = một mã kết nối = một bridge.** Không chạy hai bridge chung một mã: mỗi job sẽ rơi vào bridge nào hỏi trước.
- Mỗi bridge phục vụ tối đa **hai máy in logic**:

| `kind` trong giao thức | Vai trò (`role`) | In gì |
|---|---|---|
| `""` (chuỗi rỗng) | `receipt` | Bill, phiếu bếp, mở két tiền |
| `"tem"` | `label` | Tem dán ly |

- Với mỗi `kind`, bridge dùng **máy in đang bật đầu tiên** có vai trò tương ứng.
- Bridge phải chạy nền liên tục, tự khởi động cùng thiết bị, và không cần ai mở giao diện.

## 3. Mã kết nối

Dạng: `https://<quán>.gampos.com/api/pc/<khóa>`. Đây là bí mật dài hạn, không thu hồi được từ xa.

### Kiểm tra khi người dùng dán vào

- Cắt khoảng trắng hai đầu. Rỗng thì báo: "Dán mã kết nối chép từ Admin › Thiết lập › Cửa hàng › Máy in".
- Phải là URL tuyệt đối, scheme `http` hoặc `https`, không có userinfo, query hay fragment.
- Đường dẫn phải khớp `^/api/pc/[A-Za-z0-9_-]{8,128}$`.
- Host phải là `gampos.com` hoặc kết thúc bằng `.gampos.com`, scheme `https`, cổng 443. Chuẩn hóa thành `https://<host viết thường><path>`.
- Chế độ phát triển (cờ `--dev` trên Windows, bản debug trên Android) cho thêm `http://localhost` và `http://127.0.0.1` để nối với mock GAMPOS. Android cho thêm `10.0.2.2` (địa chỉ máy tính nhìn từ emulator).
- Mọi trường hợp khác bị từ chối kèm lý do bằng tiếng Việt.

### Bảo mật (bắt buộc)

- Lưu mã ở dạng **đã mã hóa** bằng kho khóa của hệ điều hành: DPAPI phạm vi máy trên Windows, Android Keystore trên Android. Không lưu dạng chữ thường.
- **Không bao giờ ghi khóa ra log, thông báo lỗi hay giao diện.** Khi cần hiện, che thành `https://<host>/api/pc/…`. Mọi thông báo lỗi mạng phải được lọc: thay cả URL, cả đường dẫn và cả chuỗi khóa trước khi ghi log.
- API nội bộ và giao diện không trả lại mã đầy đủ sau khi đã lưu.
- Không đưa mã thật vào repo, test hay tài liệu. Test dùng mã giả.
- Không tự đi theo chuyển hướng HTTP khi poll.

## 4. Giao thức poll

Một lệnh duy nhất: `POST <mã kết nối>`, `Content-Type: application/json`, timeout 15 giây. Không có endpoint heartbeat riêng: lần poll chính là tín hiệu "máy in đang online" (máy chủ coi là online nếu poll trong 90 giây gần nhất).

### Yêu cầu

```json
{ "want": ["", "tem"], "ok": ["<id đã in xong>"], "bad": ["<id in lỗi>"] }
```

| Trường | Ý nghĩa |
|---|---|
| `want` | Các `kind` đang có máy in bật. Danh sách rỗng = chỉ báo online, không nhận job. |
| `ok` | Id các job in xong từ lần poll trước, tối đa 50. |
| `bad` | Id các job in lỗi, tối đa 50. Máy chủ không nhận thông báo lỗi kèm theo. |

### Phản hồi 200

```json
{
  "store": "NGT",
  "jobs": [
    { "id": "gam...", "kind": "", "drawer": true,
      "pages": [[576, [[800, "<base64>"], [214, "<base64>"]]], [576, [[420, "<base64>"]]]] },
    { "id": "gam...", "kind": "tem", "drawer": false,
      "pages": [[384, [[300, "<base64>"]]]] }
  ]
}
```

- Tối đa 5 job mỗi lần poll. Id khớp `^[A-Za-z0-9]{1,40}$`.
- `pages` là mảng **trang**; mỗi trang là một lần cắt giấy (bill, phiếu bếp) hoặc một con tem.
- Mỗi trang là `[widthPx, bands]`; mỗi dải là `[heightPx, base64]`. Ghép các dải theo chiều dọc để được ảnh của trang.
- `drawer: true` nghĩa là mở két tiền **trước** khi in, chỉ có với `kind` `""`.

### Định dạng bitmap

- 1 bit mỗi điểm, **1 = đen**, bit cao trước, dòng từ trên xuống, `widthPx / 8` byte mỗi dòng, không đệm.
- `widthPx` chỉ là **280, 384 hoặc 576**. Thiết kế cho 203 dpi: 576 px = 72 mm (giấy 80 mm), 384 px = 48 mm (giấy 58 mm), 280 px = 35 mm (tem 40 mm).
- Mỗi dải cao tối đa 800 px; một trang có thể cao vài nghìn px.

### Job không hợp lệ

Coi là **không in được** khi: không có trang, `widthPx` khác ba giá trị trên, base64 hỏng, chiều cao dải ≤ 0, số byte của dải khác `heightPx × widthPx / 8`, hoặc trang rỗng.

Với job không in được: ghi lỗi cho người dùng thấy, đánh dấu `unprintable`, và **vẫn báo `ok`**. Nếu báo `bad`, máy chủ sẽ gửi lại job đó ở mọi lần poll cho tới khi hết hạn.

### Xử lý mã HTTP

| Kết quả | Hành động | Chờ trước lần poll kế |
|---|---|---|
| 200 + JSON hợp lệ | Xóa các id vừa gửi khỏi hàng chờ báo, trạng thái `connected`, lưu tên cửa hàng, xử lý job | 2 000 ms khi rảnh; 50 ms nếu vừa in được job hoặc còn hơn 50 id chờ báo |
| 404 | Trạng thái `wrong_code`, thông báo "Mã kết nối không đúng, chép lại từ Admin" | 10 000 ms |
| 400 | **Bỏ** các id vừa gửi (để không kẹt mãi), coi như lỗi mạng | theo lỗi mạng |
| Mã khác, lỗi mạng, JSON hỏng | Trạng thái `offline`, **giữ nguyên** các id chờ báo | `min(10 000, 4 000 + 2 000 × số lần lỗi liên tiếp)` ms |
| Chưa có mã kết nối | Trạng thái `no_code`, không gọi mạng | 1 000 ms |

Trạng thái kết nối: `no_code`, `connecting`, `connected`, `wrong_code`, `offline`.

### Vòng đời job phía máy chủ (để hiểu vì sao bridge phải làm như dưới)

- Job đã giao cho bridge sẽ không được giao lại trong **90 giây** (lease). Hết 90 giây mà chưa có `ok` thì máy chủ giao lại đúng id đó.
- `bad` làm máy chủ giao lại ngay ở lần poll kế.
- Job bị bỏ sau **30 phút** kể từ lúc tạo.

## 5. Xử lý một job (phần quan trọng nhất)

**Id job là khóa chống in trùng.** Thứ tự xử lý cho từng job nhận được:

1. Id rỗng: bỏ qua.
2. Id đã có trong kho với trạng thái xong (`printed` hoặc `unprintable`): tăng bộ đếm trùng, xếp id vào `ok`, **không in lại**. Đây là trường hợp lần báo `ok` trước bị mất.
3. Phân tích job. Không hợp lệ: xử lý như mục "Job không hợp lệ".
4. Ghi trạng thái `printing` xuống đĩa, tăng số lần thử.
5. Tìm máy in cho `kind`. Không có: lỗi "Chưa bật máy in cho …".
6. Lưu ảnh xem trước của trang đầu (lỗi ở bước này được bỏ qua).
7. Tạo lệnh in, lưu lệnh thô vào file `payload` của job, rồi gửi tới máy in.
8. Thành công: ghi `printed` **và** xếp id vào `ok` trong **cùng một lần ghi đĩa**.
9. Thất bại: ghi `failed` và xếp id vào `bad` trong cùng một lần ghi đĩa.

### Bất biến phải giữ

- Kết quả in và hàng chờ báo (`ok`/`bad`) được ghi nguyên tử (ghi file tạm rồi đổi tên). Tắt máy ngay sau khi in xong thì lần chạy lại vẫn không in trùng và vẫn báo `ok` ở lần poll đầu tiên.
- Tắt máy **giữa lúc** đang in: job nằm ở trạng thái `printing`, không được báo gì. Máy chủ giao lại sau 90 giây và bridge in lại. Chấp nhận khả năng in hai lần ở đúng trường hợp này; không được để mất phiếu.
- Chỉ xóa id khỏi hàng chờ báo sau khi máy chủ trả 200 cho lần poll mang id đó.
- Một máy in không nhận hai lệnh cùng lúc: in job, in thử và in lại đều đi qua cùng một khóa.
- Kho giữ **200 job gần nhất**. Job cũ hơn bị đẩy ra kèm thư mục file của nó.

### Máy in lỗi liên tiếp

Sau mỗi lần in thất bại của một `kind`, bridge tạm **không xin** `kind` đó trong `want` suốt `min(30 000, 2 000 × 2^min(n−1, 4))` ms, với `n` là số lần lỗi liên tiếp. Việc này tránh vòng in-lỗi-in-lỗi mỗi 2 giây. In thành công thì đặt lại.

### Chế độ in

- `real`: gửi tới máy in.
- `dry_run`: tạo lệnh, lưu file, đánh dấu `printed` và báo `ok`, nhưng không gửi tới máy in. Dùng để thử mà không tốn giấy.

### In lại tại chỗ

Người dùng có thể in lại một job từ lệnh thô đã lưu, không hỏi GAMPOS. Khi in lại job có mở két, bỏ 7 byte đầu (`ESC @` + lệnh mở két) để **không mở két lần nữa**. Không in lại được khi đang ở `dry_run`, khi không còn file lệnh, hoặc với giao thức `driver`.

## 6. Tạo lệnh máy in

Bridge tự tạo lệnh từ bitmap. In 1:1 (một điểm ảnh = một dot của máy in) khi vừa khổ.

### ESC/POS (máy in bill)

```
ESC @                                   1B 40
cho mỗi trang:
  lặp từng khối tối đa 800 dòng:
    GS v 0 m xL xH yL yH + dữ liệu      1D 76 30 00, x = byte mỗi dòng, y = số dòng
  GS V 66 0                             1D 56 42 00   (đẩy giấy và cắt)
```

Mở két: `ESC p 0 25 250` (`1B 70 00 19 FA`). Khi job có `drawer` và máy in là ESC/POS, lệnh gửi đi là `ESC @` + mở két + toàn bộ lệnh in. Két mở **trước** khi in.

### TSPL (máy in tem)

Mỗi trang là một con tem:

```
SIZE <rộng> mm,<cao> mm
GAP <gap> mm,0 mm
DIRECTION 1
CLS
BITMAP <x>,<y>,<byte mỗi dòng>,<số dòng>,0,<dữ liệu>
PRINT 1,1
```

- Xuống dòng bằng `\r\n`. Số thập phân dùng dấu chấm, không phụ thuộc ngôn ngữ của máy.
- Trong `BITMAP` của TSPL, **bit 0 = đen**, nên phải đảo từng byte của bitmap GAMPOS.
- Khổ tem tính ra dot: rộng `round(mm / 25.4 × dpi / 8) × 8`, cao `round(mm / 25.4 × dpi)`, tối thiểu 8.
- Ảnh được thu cho vừa tem rồi canh giữa cả hai chiều.
- **Lề trái (`left_mm`) > 0:** khai báo `SIZE` rộng bằng cả đầu in (`head_mm`) để gốc tọa độ là mép đầu in, rồi cộng `round(left_mm / 25.4 × dpi)` vào `x`. Cần cho máy in có đầu in rộng hơn cuộn tem và tem không nằm sát mép trái.

### ZPL

```
^XA^PW<rộng>^LL<cao>^LH0,0^FO<x>,<y>^GFA,<tổng byte>,<tổng byte>,<byte mỗi dòng>,<hex>^FS^PQ1^XZ
```

Bit 1 = đen, không đảo. Hex viết hoa.

### Thu nhỏ ảnh

- Không bao giờ phóng to. Ảnh đã vừa thì giữ nguyên.
- Giữ tỷ lệ; chiều rộng đích làm tròn xuống bội của 8.
- Một điểm đích là đen khi **ít nhất 35%** vùng nguồn tương ứng là đen. Ngưỡng này giữ cho nét chữ mảnh không biến mất.

### Giao thức `driver` (chỉ Windows)

Đưa ảnh cho driver máy in Windows vẽ, dùng cho máy in USB không nhận lệnh thô. Không lưu lệnh nên không in lại tại chỗ được.

## 7. Gửi tới máy in

### TCP (máy in LAN, mặc định cổng 9100)

- Mỗi lần in mở một kết nối mới, gửi hết, rồi đóng. Không giữ kết nối.
- Timeout gửi 15 giây, bật `NoDelay`.
- **Bị từ chối kết nối:** thử lại tối đa 3 lần, cách nhau 700 ms. Vẫn lỗi thì báo "máy in từ chối kết nối: đang bận hoặc hết chỗ nhận kết nối".
- **Đóng kết nối cho sạch:** sau khi gửi xong, đóng chiều gửi rồi chờ máy in đóng chiều của nó (tối đa 2 000 ms; 300 ms với máy in đã biết là không tự đóng). Lý do: một số máy in tem chỉ nhận tối đa 3 kết nối cùng lúc và không tự giải phóng kết nối treo. Đóng không sạch sẽ làm máy in từ chối mọi kết nối mới cho tới khi khởi động lại.

### Windows spooler (chỉ Windows)

Gửi lệnh thô qua một máy in đã cài trong Windows (USB, LPT, máy in chia sẻ).

## 8. Tự tìm lại máy in khi IP đổi

Máy in nhận IP qua DHCP có thể đổi địa chỉ. Bridge tự xử lý mà không cần người dùng cấu hình lại.

- **Nhận diện (`ident`)** của máy in LAN được bridge tự ghi sau lần gửi thành công đầu tiên:
  - Windows: địa chỉ MAC lấy qua ARP, dạng `mac:00:1B:82:FF:80:68`.
  - Android (không đọc được MAC) và khi không có MAC: tên máy in đọc từ trang cấu hình web của nó (`GET /cgi-bin/network.cgi`, ô nhập có `name=name`), dạng `name:4B-FF8068`.
- Hỏi nhận diện thất bại thì 10 phút sau mới hỏi lại.
- **Khi gửi thất bại** tới máy in TCP đã có nhận diện:
  1. Kiểm tra nhận diện tại địa chỉ cũ. Còn khớp nghĩa là máy in chỉ đang bận: không đổi gì.
  2. Không khớp: quét các dải `/24` riêng tư mà thiết bị đang nối (tối đa 4 dải), tìm host mở cổng của máy in và có nhận diện khớp.
  3. Tìm thấy: cập nhật `host` trong cấu hình đã lưu rồi gửi lại lệnh.
- Mỗi máy in chỉ được quét lại nhiều nhất một lần mỗi 60 giây.
- Người dùng sửa `host` bằng tay thì xóa nhận diện cũ.
- **Quy tắc an toàn: không có nhận diện thì không bao giờ tự đổi địa chỉ.** Đoán sai có thể gửi lệnh tem tới máy in bill.

## 9. Cấu hình

Lưu cục bộ dạng JSON, ghi nguyên tử.

```json
{
  "print_mode": "real",
  "ui_port": 4170,
  "keep_awake": true,
  "printers": [
    {
      "id": "tem-quay", "name": "Máy in tem quầy", "role": "label",
      "transport": "tcp", "host": "192.168.1.50", "port": 9100, "queue": "",
      "protocol": "tspl",
      "label_size_mm": { "width": 40, "height": 30 },
      "gap_mm": 2, "dpi": 203, "left_mm": 0, "head_mm": 104,
      "enabled": true, "ident": ""
    }
  ]
}
```

### Kiểm tra hợp lệ

| Trường | Quy tắc |
|---|---|
| `id` | `^[a-zA-Z0-9_-]{1,64}$` |
| `name` | không rỗng |
| `role` | `receipt` hoặc `label` |
| `transport` | `tcp` hoặc `windows` (Android chỉ có `tcp`) |
| `host` | `^[A-Za-z0-9.:_-]{1,253}$` |
| `port` | 1–65535 |
| `protocol` | `escpos`, `tspl`, `zpl`, `driver`; `driver` chỉ có trên Windows và chỉ đi với `transport: windows` |
| Khổ tem | rộng 10–200 mm, cao 10–300 mm |
| `dpi` | 100–600 |
| `gap_mm` | 0–20 |
| `head_mm` | 20–220 |
| `left_mm` | ≥ 0; nếu > 0 thì `left_mm + rộng tem ≤ head_mm` |

Giao thức mặc định khi thiếu: `tspl` cho `label`, `escpos` cho `receipt`.

Cấu hình là bất biến trong bộ nhớ: mỗi lần đổi tạo một bản mới, luồng in đọc bản hiện có mà không cần khóa. Luồng in tự sửa cấu hình (IP mới, nhận diện) phải dùng đọc-sửa-ghi trong một khóa để không đè lên thay đổi của người dùng.

## 10. Chạy nền và độ bền

Bridge phải in được khi không ai mở giao diện. Đây là phần khác nhau nhiều nhất giữa các nền tảng.

### Windows

- Chạy thành **Windows Service**, tự khởi động cùng máy.
- Khi đã có mã kết nối và ít nhất một máy in bật, yêu cầu Windows không tự ngủ (`SetThreadExecutionState`, tắt được bằng `keep_awake`). Màn hình vẫn tắt bình thường.

### Android

- Chạy trong **foreground service** kiểu `connectedDevice` với thông báo thường trực; tự khởi động sau khi thiết bị bật lại.
- Giữ `PARTIAL_WAKE_LOCK` và `WifiLock` chế độ hiệu năng cao trong lúc service chạy.
- Xin miễn tối ưu pin (`REQUEST_IGNORE_BATTERY_OPTIMIZATIONS`).
- **Bấy nhiêu vẫn chưa đủ trên Xiaomi/Redmi (HyperOS):** hệ điều hành đóng băng tiến trình khoảng 3 giây sau khi app khác mở lên, kể cả khi có foreground service và wake lock. Chỉ hết khi người dùng bật **Tự khởi chạy nền** cho app. App không tự bật được mục này, nên giao diện phải có thẻ cảnh báo kèm nút mở thẳng trang cài đặt đó. Chi tiết ở `docs/ANDROID.md`.

### Phát hiện bị tạm dừng (cả hai nền tảng)

Vòng poll đo độ trễ thực tế. Nếu lần poll kế đến muộn hơn dự kiến **quá 10 giây**, bridge đã bị hệ điều hành tạm dừng (máy ngủ hoặc tiến trình bị đóng băng): tăng bộ đếm `pauses`, ghi thời điểm và độ dài, ghi cảnh báo vào log, và hiện trên giao diện. Đây là dấu hiệu chẩn đoán chính khi người dùng báo "phải mở app mới in".

## 11. Dọn dẹp dữ liệu

Chạy lúc khởi động và mỗi 24 giờ, để bridge chạy nhiều tháng không làm đầy đĩa.

| Dữ liệu | Giới hạn |
|---|---|
| Danh sách job | 200 job gần nhất |
| Thư mục file của từng job (lệnh in, ảnh xem trước) | Xóa khi job ra khỏi danh sách, khi quá 30 ngày, hoặc khi không thuộc job nào |
| Log file (Windows) | Giữ 14 ngày; cả thư mục tối đa 50 MB (xóa từ cũ nhất, luôn giữ file mới nhất); mỗi ngày tối đa 2 file × 5 MB |
| Log (Android) | Chỉ trong bộ nhớ, không ghi file |
| Log hiện trên giao diện | 300 dòng gần nhất (cả hai nền tảng) |
| File tạm `*.tmp` (Windows) | Xóa nếu cũ hơn 1 giờ |
| File của máy in giả (Android) | Giữ 50 file mới nhất |

Tên thư mục của job là id đã thay mọi ký tự ngoài `[a-zA-Z0-9_-]` bằng `_`, để id không bao giờ thoát ra ngoài thư mục dữ liệu.

## 12. Giao diện

Ba bản có cùng nội dung và cùng phong cách với gampos.com (không sao chép logo GAMPOS). Toàn bộ chữ trên giao diện, thông báo lỗi và log là **tiếng Việt có dấu**.

Các phần bắt buộc:

- **Kết nối:** ô dán mã kết nối, trạng thái (`Đã kết nối <tên quán>`, sai mã, mất mạng), lần in gần nhất, số lần bị tạm dừng nếu có.
- **Máy in:** danh sách, thêm/sửa/xóa, bật/tắt, in thử, và nút **quét mạng** tìm thiết bị mở cổng 9100 trong các dải `/24` đang nối. Máy in đã có nhận diện hiện dòng "tự tìm lại khi IP đổi".
- **Phiếu đã nhận:** danh sách job mới nhất trước, trạng thái, lỗi, ảnh xem trước, nút in lại tại chỗ.
- **Nhật ký:** các dòng log gần nhất.
- **Chế độ in:** chuyển giữa in thật và chạy thử.

Riêng Windows:

- Trang cấu hình là web cục bộ, **chỉ nghe trên loopback** (`127.0.0.1`), cổng mặc định 4170 (bản WinForms độc lập dùng 4180). Phản hồi kèm `Cache-Control: no-store`, `X-Content-Type-Options: nosniff`, `X-Frame-Options: DENY`, `Referrer-Policy: no-referrer`.
- Bản WinForms có biểu tượng ở khay hệ thống và tự cài chính nó thành service (cần quyền quản trị, người dùng tự bấm đồng ý ở UAC).

## 13. Mã nguồn hiện có

| Phần | Vị trí | Ghi chú |
|---|---|---|
| Lõi Windows | `windows/src/` | C# 5 / .NET Framework 4, biên dịch bằng `csc.exe` có sẵn trong Windows, **không dùng thư viện ngoài** |
| Bản WinForms + cài đặt | `windows/tray/` | Dùng chung mã trong `windows/src/` |
| Test Windows | `windows/test/Tests.cs` | Tự viết khung test, không cần NUnit |
| Android | `android/app/src/main/java/vn/gam/printbridge/` | Kotlin, Jetpack Compose |
| Test Android | `android/app/src/test/` | JUnit, chạy trên JVM |
| Mock GAMPOS | `mock-gampos/` | Node.js, đúng giao thức poll, dùng khi phát triển |
| Bridge Node.js đời đầu | `bridge/` | Bản thử nghiệm ban đầu, không phải chuẩn tham chiếu |

File nên đọc trước, theo thứ tự: `windows/src/PollEngine.cs` (giao thức và xử lý job), `windows/src/Encoder.cs` (lệnh máy in), `windows/src/JobStore.cs` (chống trùng), `windows/src/Config.cs` (cấu hình). Bản Android có các lớp cùng tên với cùng hành vi.

### Build và test

Windows:

```powershell
powershell -ExecutionPolicy Bypass -File windows\build.ps1 -Test
```

Android (cần JDK 17 và Android SDK; đặt `JAVA_HOME` và `ANDROID_HOME` trước):

```powershell
android\gradlew.bat -p android testDebugUnitTest assembleDebug
```

## 14. Quy tắc cho agent

### Kiến trúc

- Tách lõi khỏi nền tảng: vòng poll nhận các phụ thuộc qua giao diện (HTTP, đầu ra máy in, đồng hồ, bộ tìm máy in) để test được mà không cần mạng hay máy in.
- Giữ ít phụ thuộc. Bản Windows cố ý không dùng framework hay gói ngoài để chép một file `.exe` là chạy.
- Một thay đổi hành vi ở lõi phải được làm ở **cả** Windows và Android, kèm test ở cả hai.

### Test bắt buộc khi viết lại

Các kịch bản dưới đây đều có sẵn trong `windows/test/Tests.cs` và `PollEngineTest.kt`; bản viết lại phải qua đủ:

1. Báo `ok` bị mất, máy chủ gửi lại: không in trùng, kể cả sau khi khởi động lại.
2. Mất mạng: giữ nguyên hàng chờ báo, thời gian chờ tăng dần, khóa không xuất hiện trong log.
3. Job không in được: báo `ok` đúng một lần, không gửi gì tới máy in.
4. Bill tiền mặt mở két trước khi in; in lại thì không mở két.
5. Chạy thử không gửi tới máy in.
6. Tắt giữa lúc in: không báo gì; máy chủ gửi lại thì in lại.
7. Máy in lỗi: tạm bỏ `kind` đó khỏi `want`, thời gian chờ tăng dần.
8. IP đổi: tìm lại và cập nhật cấu hình; máy in còn ở địa chỉ cũ hoặc không tìm thấy thì không đổi.
9. TSPL: khổ tem, canh giữa, lề trái, đảo bit.
10. Dọn dẹp: xóa đúng thứ cần xóa, giữ job còn hạn và file log mới nhất.

### Thử với thiết bị thật

- Chỉ gửi dữ liệu in tới máy in thật khi có người đứng cạnh máy. Mỗi lần gửi một phiếu, rồi chờ người đó báo kết quả.
- Dùng `dry_run` hoặc máy in giả (một cổng TCP ghi dữ liệu nhận được ra file) cho mọi việc thử khác.
- Máy in tem khi nhận lệnh nó không hiểu có thể rơi vào chế độ in mã hex; cần tắt bật lại máy in để thoát.

### Không được làm

- Không ghi, in, chép hay commit mã kết nối thật.
- Không thêm đăng nhập bằng tài khoản nhân viên.
- Không báo `bad` cho job không thể in được.
- Không xóa id khỏi hàng chờ báo trước khi máy chủ xác nhận.
- Không tự đổi địa chỉ máy in khi chưa có nhận diện.
- Không mở trang cấu hình ra ngoài loopback.
- Không sao chép logo hay tài sản thương hiệu của GAMPOS.

## 15. Tài liệu liên quan

| File | Nội dung |
|---|---|
| `docs/PRINT_BRIDGE_PARTNER_GUIDE.md` | Giao thức chính thức của GAMPOS, giới hạn, kịch bản nghiệm thu |
| `docs/WINDOWS.md` | Cài đặt, vận hành và xử lý sự cố bản Windows |
| `docs/ANDROID.md` | Cài đặt, chạy nền trên Xiaomi/Redmi, xử lý sự cố bản Android |
| `docs/TESTING.md` | Cách thử với mock GAMPOS và máy in giả |
| `docs/ROADMAP.md` | Những việc còn thiếu để lên production |
