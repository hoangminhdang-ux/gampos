# Print Bridge trong app GAMPOS (Android / iOS): đặc tả cho coding agent

Tài liệu này mô tả việc đưa **đủ tính năng của một Print Bridge** vào app GAMPOS Cashier hiện có (`gam-pos/app`, vỏ Capacitor cho iPad và Android). Đọc kèm [`AGENT_SPEC.md`](AGENT_SPEC.md): tài liệu đó là nguồn chuẩn cho giao thức, cách xử lý job và cách tạo lệnh máy in. Ở đây chỉ ghi phần riêng của app di động và những chỗ khác với bản độc lập.

Khi hai tài liệu mâu thuẫn về giao thức hay bất biến của job, `AGENT_SPEC.md` đúng. Khi mâu thuẫn về kiến trúc trong app Capacitor, tài liệu này đúng.

## 1. Hiện trạng

App là vỏ Capacitor, bên trong mở `https://<mã quán>.gampos.com/#cashier`. Phần in hiện có:

| File | Vai trò hiện tại |
|---|---|
| `gam-pos/public/appbridge.js` | Chạy trong WebView. `setInterval` 3 giây gọi `POST /api/pc/<pkey>`, đổi bitmap sang ESC/POS bằng JavaScript, gọi plugin `NetPrint`, rồi báo `ok`/`bad`. |
| `gam-pos/app/android/.../NetPrintPlugin.java` | Một hàm `send({host, port, data})`: mở TCP, ghi byte, đóng. |
| `gam-pos/app/ios/App/App/NetPrintPlugin.swift` | Tương tự, dùng `NWConnection`. |
| `gam-pos/app/www/index.html` | Trang cài đặt của app: `shop`, `pkey`, `p1` (IP máy in bill), `p2` (IP máy in tem), nút In thử. Lưu bằng plugin `Preferences`. |

### Thiếu gì so với một Print Bridge đủ tính năng

| Vấn đề | Hậu quả thực tế |
|---|---|
| Vòng poll nằm trong JavaScript của WebView | Dừng khi app xuống nền, khi WebView bị thu hồi bộ nhớ, khi trang tải lại. Không in được nếu Cashier không ở trước mặt. |
| Không lưu id job đã in | Báo `ok` bị mất (mất mạng, tắt app) thì máy chủ giao lại sau 90 giây và **in trùng**. |
| Hàng chờ `ok`/`bad` chỉ nằm trong bộ nhớ | Tải lại trang là mất; job đã in bị in lại. |
| Tem cũng gửi bằng ESC/POS | Máy in tem TSPL (APOS, Xprinter, TSC…) in ra mã hex hoặc không in. |
| Không kiểm tra bitmap | Dữ liệu hỏng vẫn gửi tới máy in. |
| Lỗi máy in: báo `bad` rồi nhận lại ngay | Vòng in-lỗi-in-lỗi mỗi 3 giây. |
| Không có nhật ký, danh sách phiếu, in lại | Nhân viên không biết vì sao không in. |
| IP máy in nhập tay, không tự tìm lại | Router cấp IP khác là mất in cho tới khi có người sửa. |
| `pkey` lưu chữ thường trong `Preferences` | Bí mật dài hạn nằm ở dạng đọc được. |
| Không chọn được khổ tem, lề, DPI | Không cấu hình được cho máy in tem cụ thể. |

## 2. Quyết định kiến trúc

**Chuyển toàn bộ lõi bridge xuống native, bọc trong một plugin Capacitor tên `PrintBridge`. WebView chỉ còn làm giao diện.**

Lý do: vòng poll, kho job và socket phải sống độc lập với vòng đời của WebView. JavaScript trong WebView không cho bảo đảm đó trên cả hai nền tảng.

```
┌─────────────────────────── App GAMPOS ───────────────────────────┐
│ WebView                                                          │
│  ├─ www/index.html        trang cài đặt + trạng thái bridge      │
│  └─ <quán>.gampos.com     Cashier; appbridge.js chỉ còn là cầu   │
│                            nối mỏng tới plugin                   │
│            │  Capacitor bridge (gọi hàm + sự kiện)               │
│ Native     ▼                                                     │
│  PrintBridgePlugin ── BridgeRuntime ── PollEngine ── JobStore    │
│                              │             ├─ Encoder (ESC/POS,  │
│                              │             │   TSPL, ZPL)        │
│                              │             ├─ Tcp9100            │
│                              │             └─ Locator / LanScan  │
│                  Android: foreground service                     │
│                  iOS: chạy khi app ở tiền cảnh                   │
└──────────────────────────────────────────────────────────────────┘
```

- `PollEngine` nhận phụ thuộc qua giao diện (HTTP, đầu ra máy in, đồng hồ, bộ tìm máy in) để test không cần mạng hay máy in, đúng như `AGENT_SPEC.md` mục 14.
- Giữ plugin `NetPrint` nguyên trạng để web cũ còn chạy được (xem mục 9).
- Không thêm thư viện ngoài nếu thư viện chuẩn của nền tảng làm được: `HttpURLConnection` hoặc OkHttp có sẵn trên Android, `URLSession` và `Network.framework` trên iOS.

### Mã tham chiếu

Bản Android độc lập trong `print-bridge/android/app/src/main/java/vn/gam/printbridge/` đã cài đủ lõi và có 32 test. Dùng nó làm gốc:

| File tham chiếu | Dùng lại thế nào |
|---|---|
| `core/PollEngine.kt`, `data/JobStore.kt`, `label/Encoder.kt`, `label/Pages.kt`, `core/ConnectionUrl.kt`, `core/Locator.kt`, `core/LanScan.kt`, `transport/Tcp9100.kt`, `model/Models.kt` | **Android:** chép sang package `com.gampos.cashier.bridge`, sửa tối thiểu. **iOS:** dịch từng file sang Swift, giữ tên hàm và hằng số. |
| `service/BridgeService.kt`, `service/BootReceiver.kt`, `BridgeRuntime.kt` | Android: chép và nối vào plugin. iOS: không áp dụng. |
| `ui/*` (Compose) | Không dùng. Giao diện của app này là HTML. |
| `src/test/.../*.kt` | Android: chép nguyên. iOS: dịch sang XCTest. |

Dự án `gam-pos/app/android` hiện chỉ có Java và chưa bật Kotlin. Chọn một trong hai, ghi rõ lựa chọn trong mô tả PR:

1. **Bật Kotlin** (khuyến nghị): thêm plugin `org.jetbrains.kotlin.android` vào Gradle, chép file Kotlin tham chiếu. Ít sửa nhất, giữ được test.
2. **Dịch sang Java:** không đổi cấu hình build, nhưng phải dịch cả lõi lẫn test.

Trước khi sửa Gradle, đọc phiên bản Capacitor và Android Gradle Plugin đang dùng trong `gam-pos/app` và tra tài liệu của đúng phiên bản đó. Đừng dựa vào trí nhớ về API của Capacitor.

## 3. Giới hạn của từng nền tảng (đọc trước khi thiết kế)

### Android

Làm được đầy đủ: foreground service kiểu `connectedDevice`, tự chạy sau khi khởi động máy, in khi app ở nền và khi tắt màn hình. Các yêu cầu ở `AGENT_SPEC.md` mục 10 áp dụng nguyên vẹn, kể cả thẻ cảnh báo cho máy Xiaomi/Redmi (HyperOS).

### iOS và iPadOS

**iOS không cho một app chạy vòng poll liên tục ở nền.** Không có chế độ nền hợp lệ nào cho việc này. Vì vậy:

- Bridge trên iOS **chỉ chạy khi app ở tiền cảnh**. Đây là giới hạn của hệ điều hành, không phải lỗi cần sửa.
- **Không** dùng chế độ nền audio, location, VoIP hay bất kỳ mẹo nào để giữ app sống. App sẽ bị từ chối khi duyệt App Store và có thể bị gỡ.
- Giữ màn hình sáng khi bridge đang bật: `UIApplication.shared.isIdleTimerDisabled = true`.
- Khi app sắp xuống nền (`willResignActive`), xin thêm thời gian bằng `beginBackgroundTask` chỉ để **in xong job đang dở và ghi kho xuống đĩa**. Không poll job mới trong khoảng này.
- Khi app trở lại tiền cảnh, poll ngay lập tức. Job còn trong hạn 30 phút sẽ được máy chủ giao lại.
- Giao diện phải nói thật: nếu app đã ở nền quá 30 phút, hiện cảnh báo "Một số phiếu trong lúc app đóng có thể đã hết hạn và không in".
- Hướng dẫn cho quán: iPad làm trạm in nên bật Guided Access hoặc đặt cố định ở quầy, luôn mở app GAMPOS.

Hệ quả cho người quyết định triển khai: quán cần in **khi không ai mở app** thì dùng thiết bị Android hoặc bản Windows làm trạm in. iPad phù hợp khi nó luôn mở Cashier ở quầy.

## 4. Danh sách tính năng

Cột nền tảng: ✔ làm đủ, ◐ làm một phần (ghi chú), ✘ không làm được.

| # | Tính năng | Android | iOS | Ghi chú |
|---|---|---|---|---|
| 1 | Poll GAMPOS đúng giao thức, chống in trùng theo id job, lưu kho xuống đĩa | ✔ | ✔ | `AGENT_SPEC.md` mục 4, 5 |
| 2 | Hàng chờ `ok`/`bad` bền qua tắt app, ghi nguyên tử | ✔ | ✔ | |
| 3 | Kiểm tra bitmap; job không in được báo `ok` kèm lỗi cho người dùng | ✔ | ✔ | |
| 4 | Lùi dần khi mất mạng và khi máy in lỗi | ✔ | ✔ | Dùng đúng các hằng số của `AGENT_SPEC.md` |
| 5 | ESC/POS cho bill và phiếu bếp, có mở két | ✔ | ✔ | |
| 6 | TSPL và ZPL cho tem: khổ tem, khe hở, DPI, lề trái | ✔ | ✔ | Thay cho việc gửi ESC/POS tới máy in tem |
| 7 | Nhiều máy in theo vai trò (`""` bill, `tem` tem), bật/tắt từng máy | ✔ | ✔ | |
| 8 | In thử từng máy in | ✔ | ✔ | Đi qua cùng khóa với job thật |
| 9 | Danh sách phiếu đã nhận, ảnh xem trước, in lại tại chỗ không mở két | ✔ | ✔ | |
| 10 | Chế độ thử `dry_run` | ✔ | ✔ | |
| 11 | Nhật ký 300 dòng, che mã kết nối | ✔ | ✔ | |
| 12 | Quét máy in trong mạng LAN (cổng 9100) | ✔ | ✔ | iOS cần quyền Local Network, đã khai trong `Info.plist` |
| 13 | Tự tìm lại máy in khi IP đổi | ✔ | ✔ | Nhận diện theo tên máy in tự báo; không đọc được bảng ARP trên cả hai nền tảng |
| 14 | Chạy nền, tự chạy khi khởi động máy | ✔ | ✘ | Xem mục 3 |
| 15 | Giữ CPU và Wi‑Fi thức | ✔ | ◐ | iOS: chỉ giữ màn hình sáng |
| 16 | Phát hiện bị hệ điều hành tạm dừng, đếm và hiện cảnh báo | ✔ | ◐ | iOS: ghi nhận thời gian ở nền thay cho "bị đóng băng" |
| 17 | Thẻ hướng dẫn cài đặt pin/tự khởi chạy theo hãng máy | ✔ | ✘ | |
| 18 | Dọn dẹp: nhật ký, thư mục job cũ, file tạm | ✔ | ✔ | `AGENT_SPEC.md` mục 11 |
| 19 | Mã kết nối mã hóa bằng kho khóa của hệ điều hành | ✔ | ✔ | Android Keystore; iOS Keychain |
| 20 | Chuyển cấu hình cũ (`shop`, `pkey`, `p1`, `p2`) sang cấu hình mới | ✔ | ✔ | Mục 6 |

### Giai đoạn sau, không làm trong đợt này trừ khi được yêu cầu

- Máy in USB trên Android (USB Host API, lớp Printer).
- Máy in Bluetooth: Android dùng SPP được; iOS chỉ nói chuyện được với máy in BLE hoặc máy có chứng nhận MFi, không dùng được SPP thường.

Nếu làm, thêm một `transport` mới cạnh `tcp`, không đổi `PollEngine`.

## 5. Hợp đồng của plugin `PrintBridge`

Tên JavaScript: `PrintBridge`. Mọi hàm trả Promise. Tên trường giống hệt nhau trên Android và iOS.

| Hàm | Tham số | Trả về |
|---|---|---|
| `getState()` | | `State` |
| `setConnection({ url })` | Mã kết nối đầy đủ, hoặc `{ shop, key }` | `{ ok, error? }` sau khi kiểm tra theo `AGENT_SPEC.md` mục 3 |
| `clearConnection()` | | |
| `setEnabled({ enabled })` | Bật/tắt vai trò "máy này làm trạm in" | |
| `setSettings({ printMode, autoStart, keepAwake })` | | |
| `savePrinter({ printer })` | `Printer`; thiếu `id` là thêm mới | `{ printer }` hoặc lỗi kiểm tra bằng tiếng Việt |
| `deletePrinter({ id })` | | |
| `testPrint({ id })` | | Lỗi kèm lý do nếu không gửi được |
| `reprint({ jobId })` | | |
| `scan()` | | `{ found: [{ host, port, name? }] }` |
| `openSystemSettings({ page })` | `battery`, `autostart`, `notifications`, `localNetwork` | Chỉ mở trang cài đặt, không tự đổi gì |

Sự kiện: `addListener('state', cb)` phát mỗi khi `State` đổi, không quá 2 lần mỗi giây.

```ts
type State = {
  version: string
  platform: 'android' | 'ios'
  enabled: boolean
  link: 'no_code' | 'connecting' | 'connected' | 'wrong_code' | 'offline'
  store: string            // tên cửa hàng máy chủ trả về
  connection: string       // luôn ở dạng đã che: https://<host>/api/pc/…
  error: string
  printMode: 'real' | 'dry_run'
  counters: { polls: number, printed: number, failed: number, duplicates: number, unprintable: number }
  pendingAcks: number
  pauses: number, lastPauseAt: number, lastPauseMs: number
  background: { canRun: boolean, reason: string }   // iOS: canRun = false kèm lý do
  printers: Printer[]
  jobs: Job[]              // 200 job gần nhất, mới trước
  logs: { t: number, level: 'info' | 'warn' | 'error', tag: string, msg: string }[]
}

type Printer = {
  id: string, name: string
  role: 'receipt' | 'label', kind: '' | 'tem'   // kind suy ra từ role, như Models.kt
  transport: 'tcp', host: string, port: number
  protocol: 'escpos' | 'tspl' | 'zpl'
  label_size_mm?: { width: number, height: number }
  gap_mm?: number, dpi?: number, left_mm?: number, head_mm?: number
  enabled: boolean
  ident: string            // nhận diện để tìm lại khi IP đổi; '' nếu chưa học được
}
```

`getState()` và sự kiện **không bao giờ** trả mã kết nối đầy đủ.

## 6. Cấu hình, lưu trữ và chuyển đổi

### Chuyển từ cấu hình cũ

Lần đầu bản mới chạy, nếu `Preferences` còn các khóa cũ:

- `shop` + `pkey` → mã kết nối `https://<shop>.gampos.com/api/pc/<pkey>`, lưu vào kho khóa, rồi **xóa `pkey` khỏi `Preferences`**. Giữ `shop` vì trang mở đầu còn dùng nó để mở Cashier.
- `p1` → máy in bill: `role: receipt`, `kind: ''`, `protocol: escpos`, `host`/`port` tách từ `ip[:port]`.
- `p2` → máy in tem: `role: label`, `kind: tem`, `protocol: tspl`, tem 40 × 30 mm, khe hở 2 mm, 203 dpi, lề trái 0. Hiện một thông báo một lần: "Kiểm tra lại loại máy in tem và khổ tem", vì bản cũ gửi ESC/POS.
- `enabled` = `true` nếu có `pkey`, để giữ đúng hành vi hiện tại.

Chuyển đổi phải chạy được nhiều lần mà không tạo máy in trùng.

### Nơi lưu

| Dữ liệu | Android | iOS |
|---|---|---|
| Mã kết nối | Android Keystore (AES‑GCM), bản mã trong file riêng của app | Keychain, `kSecAttrAccessibleAfterFirstUnlockThisDeviceOnly` |
| Cấu hình máy in, cài đặt | File JSON trong `filesDir`, ghi file tạm rồi đổi tên | File JSON trong `Application Support`, ghi `.atomic` |
| Kho job, hàng chờ báo | Như trên | Như trên |
| File của từng job (ảnh xem trước, lệnh thô) | `filesDir/jobs/<id>/` | `Application Support/jobs/<id>/` |
| Nhật ký | `filesDir/logs/` | `Application Support/logs/` |

iOS: đánh dấu các thư mục này `isExcludedFromBackup`. Android: `android:allowBackup` hiện là `true`; loại file của bridge khỏi sao lưu bằng quy tắc `dataExtractionRules`, hoặc tắt sao lưu nếu chủ repo đồng ý.

Kiểm tra hợp lệ của máy in: theo `AGENT_SPEC.md` mục 9, bỏ các phần chỉ dành cho Windows (`transport: windows`, `protocol: driver`).

## 7. Xử lý job, tạo lệnh, gửi tới máy in

Làm đúng `AGENT_SPEC.md` mục 4 đến 8. Những điểm bản `appbridge.js` hiện tại làm khác và **phải sửa**:

1. Chu kỳ poll 2 000 ms khi rảnh, 50 ms sau khi vừa in; không dùng `setInterval` cố định.
2. Job đã có trong kho với trạng thái xong thì báo `ok` và không in lại.
3. Ghi `printing` xuống đĩa trước khi gửi; ghi `printed` cùng lúc với việc xếp id vào `ok`.
4. Chỉ xóa id khỏi hàng chờ sau khi máy chủ trả 200 cho lần poll mang id đó. Mã 400 thì bỏ các id vừa gửi.
5. Job không in được: báo `ok`, không báo `bad`.
6. Máy in lỗi: tạm bỏ `kind` đó khỏi `want` theo công thức lùi dần.
7. Tem: tạo lệnh theo `protocol` của máy in, không mặc định ESC/POS.
8. Một khóa in chung cho job, in thử và in lại.
9. Không tự đi theo chuyển hướng HTTP. Timeout 15 giây.

Gửi TCP: làm đúng như `Tcp9100.kt`: timeout kết nối và ghi 5 giây, ghi hết rồi đóng chiều gửi (`shutdownOutput`) và đọc bỏ dữ liệu máy in trả về trong tối đa 2 giây trước khi đóng. Nhiều máy in tem chỉ nhận **3 kết nối TCP cùng lúc**; không mở kết nối thừa, không giữ kết nối sau khi in.

iOS: dùng `NWConnection`. Trạng thái `.waiting` nghĩa là chưa tới được máy in; coi là lỗi sau timeout thay vì chờ vô hạn. Lần đầu mở kết nối trong mạng nội bộ, iOS hiện hộp thoại xin quyền Local Network; nếu người dùng từ chối, mọi kết nối thất bại mà không có mã lỗi rõ ràng. Phát hiện trường hợp này (mọi địa chỉ đều lỗi ngay) và hiện hướng dẫn bật lại trong Cài đặt.

## 8. Giao diện

Giao diện là HTML, giữ phong cách hiện có của `www/index.html` (cùng biến màu, cùng kiểu nút). Không thêm framework.

### Trang cài đặt của app (`www/index.html`, `#cfg`)

Giữ phần nhập mã quán và nút **Vào Cashier**. Thay ba ô `pkey`, `p1`, `p2` bằng một mục **Máy in** gồm:

1. **Kết nối:** công tắc "Máy này làm trạm in"; chip trạng thái (`Đã kết nối <tên quán>`, `Mã kết nối không đúng`, `Mất mạng`…); ô dán mã kết nối; nút Đổi mã, Xóa mã. Sau khi lưu chỉ hiện dạng đã che.
2. **Máy in:** danh sách; mỗi máy có tên, địa chỉ, ngôn ngữ, bật/tắt, In thử, Sửa, Xóa. Form thêm/sửa có nút **Tìm máy in trong mạng**. Các ô khổ tem, khe hở, DPI, lề trái chỉ hiện khi chọn TSPL hoặc ZPL.
3. **Phiếu:** 200 job gần nhất, ảnh xem trước, trạng thái, số lần thử, nút In lại.
4. **Nhật ký:** 300 dòng gần nhất.
5. **Chế độ thử** và thông tin chẩn đoán: số lần bị tạm dừng, lần gần nhất.
6. **Cảnh báo theo nền tảng:** Android: thẻ pin và tự khởi chạy kèm nút mở đúng trang cài đặt. iOS: thẻ cố định "iPad chỉ in khi app GAMPOS đang mở".

Mọi câu chữ bằng tiếng Việt, cùng giọng với giao diện hiện tại. Repo có kiểm tra ngôn ngữ tự động `gam-pos/tests/lang.mjs`, quét mọi file `.js` trong `gam-pos/public` (gồm cả `appbridge.js`) nhưng không quét `app/www`. Chạy nó sau khi sửa `appbridge.js`.

### Trong Cashier

`appbridge.js` cung cấp cho web:

```js
window.GAM_APP = {
  settings(),              // đã có: mở lại trang cài đặt của app
  bridge: { state(), onState(cb), testPrint(id), reprint(jobId) }   // mới
}
```

Web có thể dùng `bridge.state()` để hiện một chấm trạng thái máy in trong Cashier. Việc vẽ chấm đó thuộc phần web và nằm ngoài phạm vi bắt buộc.

## 9. Tương thích và thứ tự phát hành (quan trọng)

Web (`appbridge.js`) được deploy ngay, còn app phải chờ người dùng cập nhật. Trong một khoảng thời gian có thể có đủ bốn tổ hợp:

> Trước khi làm, đọc `gam-pos/deploy/live-setup.sql` (tìm "appbridge") và hỏi chủ repo: `appbridge.js` đã deploy chưa, app đã phát hành cho quán nào chưa. Nếu chưa có app nào ngoài thực tế, tổ hợp "app cũ" không tồn tại và lớp bảo vệ ở bước 3 dưới đây là đủ; vẫn phải giữ thứ tự deploy web trước.

| App | Web | Phải xảy ra |
|---|---|---|
| Cũ | Cũ | Như hiện tại. |
| Cũ | Mới | `appbridge.js` mới thấy không có plugin `PrintBridge` → chạy vòng poll JavaScript cũ. |
| Mới | Mới | `appbridge.js` thấy có plugin → **không poll**, chỉ làm cầu nối. Native poll. |
| Mới | Cũ | **Nguy hiểm:** JavaScript cũ và native cùng poll → in trùng và tranh job. |

Để tổ hợp cuối không xảy ra:

1. **Deploy web trước.** `appbridge.js` mới kiểm tra `Capacitor.isPluginAvailable('PrintBridge')`; có thì dừng vòng poll JavaScript.
2. Chỉ phát hành app mới **sau khi** web mới đã chạy ở mọi tenant.
3. Lớp bảo vệ thứ hai trong native: engine chỉ bắt đầu poll sau khi nhận lệnh `PrintBridge.attach({ web: <phiên bản> })` từ `appbridge.js` mới, **hoặc** khi app khởi động mà không có WebView nào tải trang Cashier (chạy nền trên Android sau khi bật máy). Ghi quyết định này vào log.

Giữ lại `NetPrintPlugin` trên cả hai nền tảng cho tới khi không còn web cũ.

### Một mã kết nối, một trạm in

Máy chủ giao mỗi job cho thiết bị nào hỏi trước. Nếu hai thiết bị cùng dùng một mã (hai máy tính bảng, hoặc app cùng với GAM Print trên Windows), job vẫn được in nhưng chống in trùng không còn bảo đảm, vì mỗi thiết bị có kho job riêng. Vì vậy:

- Công tắc "Máy này làm trạm in" phải rõ ràng và tắt được.
- Trang cài đặt ghi chú: "Mỗi quán chỉ nên có một thiết bị làm trạm in cho một mã kết nối."
- Không cố phát hiện thiết bị khác qua mạng; máy chủ không cung cấp thông tin đó.

## 10. File cần tạo và sửa

| Đường dẫn | Việc |
|---|---|
| `gam-pos/app/android/app/src/main/java/com/gampos/cashier/bridge/**` | Lõi, service, plugin (mới) |
| `gam-pos/app/android/app/src/main/java/com/gampos/cashier/MainActivity.java` | Đăng ký `PrintBridgePlugin` trước `super.onCreate` |
| `gam-pos/app/android/app/src/main/AndroidManifest.xml` | Quyền và khai báo service, receiver: lấy theo `print-bridge/android/app/src/main/AndroidManifest.xml` |
| `gam-pos/app/android/app/build.gradle`, `android/build.gradle` | Kotlin (nếu chọn), thư viện test |
| `gam-pos/app/android/app/src/test/**` | Test đơn vị |
| `gam-pos/app/ios/App/App/Bridge/**` | Lõi và plugin bằng Swift (mới) |
| `gam-pos/app/ios/App/App/ViewController.swift` | `registerPluginInstance(PrintBridgePlugin())` |
| `gam-pos/app/ios/App/App.xcodeproj/project.pbxproj` | Thêm file Swift mới vào target; nếu không, Xcode không biên dịch chúng |
| `gam-pos/app/ios/App/App/Info.plist` | Cập nhật câu `NSLocalNetworkUsageDescription` cho đúng việc quét mạng |
| `gam-pos/app/www/index.html` | Trang cài đặt mới |
| `gam-pos/public/appbridge.js` | Cầu nối mỏng + giữ đường cũ cho app cũ |
| `gam-pos/app/README.md` | Cập nhật mô tả, hướng dẫn cài đặt |
| `.github/workflows/android.yml` | Thêm bước `./gradlew testDebugUnitTest` trước khi build APK |

Lưu ý về build:

- Workflow Android tự chạy khi có thay đổi trong `gam-pos/app/**`. Workflow iOS chỉ chạy tay và cần 4 secret của Apple.
- `gam-pos/public/appbridge.js` được nạp bằng thẻ `<script>` trong `gam-pos/public/index.html` và đi qua `min.mjs` để vào bundle deploy. `min.mjs` dùng đường dẫn tuyệt đối của máy deploy; đọc nó trước khi thêm file web mới, và đừng chạy nó trên máy khác.
- iOS không có target test. Đặt lõi Swift (không phụ thuộc UIKit) vào một Swift package cục bộ để chạy được `swift test` trên macOS; nếu không khả thi thì thêm target XCTest. Ghi rõ cách chạy test trong README.
- Android 12 trở lên hạn chế khởi động foreground service từ nền, và các phiên bản mới siết thêm theo loại service. Kiểm tra tài liệu Android cho `targetSdkVersion` đang dùng trước khi khởi động service từ `BOOT_COMPLETED`.
- Bản tham chiếu dùng `minSdk 26`; app này đang `minSdkVersion 24`. Kiểm tra từng API khi chép mã, đừng tự nâng `minSdkVersion`.

## 11. Test bắt buộc

### Lõi (cả hai nền tảng)

Đủ 10 kịch bản ở `AGENT_SPEC.md` mục 14 "Test bắt buộc khi viết lại". Android: chép `PollEngineTest.kt`, `EncoderTest.kt`, `ConnectionUrlTest.kt`, `LanScanTest.kt`. iOS: dịch sang XCTest, giữ nguyên dữ liệu vào và byte mong đợi để hai nền tảng cho cùng kết quả.

Thêm một test đối chiếu chéo: cùng một bitmap mẫu, lệnh ESC/POS và TSPL do Android và iOS tạo ra phải **giống nhau từng byte**. Lưu byte mong đợi thành file fixture dùng chung.

### Riêng cho app

1. Chuyển cấu hình cũ: có `shop`/`pkey`/`p1`/`p2` → đúng mã kết nối và hai máy in; `pkey` biến mất khỏi `Preferences`; chạy lần hai không tạo máy in trùng.
2. `getState()` và sự kiện `state` không chứa chuỗi khóa, kể cả trong `error` và `logs`.
3. Tổ hợp tương thích: plugin có mặt thì `appbridge.js` không gọi `/api/pc/`; plugin vắng thì đường cũ còn chạy.
4. Tắt công tắc trạm in: không gọi mạng, không giữ wake lock, service dừng (Android).
5. iOS: app xuống nền giữa lúc in → job đang in hoàn tất và được ghi `printed`; không poll thêm; trở lại tiền cảnh thì poll ngay.
6. iOS: mô phỏng bị từ chối quyền Local Network → hiện hướng dẫn, không báo `bad` liên tục cho máy chủ. Job chưa in được phải để máy chủ giao lại theo hạn.

### Thử với GAMPOS giả

`print-bridge/mock-gampos/server.js` là máy chủ giả đúng giao thức. Bản debug cho phép `http://10.0.2.2` (emulator Android) và `http://localhost`. Bản release chỉ nhận `https://*.gampos.com`. iOS: không nới App Transport Security trong bản release.

### Thử với thiết bị thật

Theo `AGENT_SPEC.md` mục 14: chỉ gửi tới máy in thật khi có người đứng cạnh, mỗi lần một phiếu, chờ họ báo kết quả. Trường hợp cần người thử:

- Android: in khi app ở nền, khi tắt màn hình 10 phút, sau khi khởi động lại máy.
- Android Xiaomi/Redmi: in khi đang mở app khác, trước và sau khi bật Tự khởi chạy nền.
- iPad: in khi app ở tiền cảnh; xuống nền 2 phút rồi quay lại, kiểm tra phiếu in bù và không in trùng.
- Cả hai: rút nguồn máy in giữa lúc có job, cắm lại; đổi IP máy in trên router.

## 12. Tiêu chí hoàn thành

- [ ] Đủ 20 tính năng ở mục 4 theo đúng cột nền tảng.
- [ ] Mọi test ở mục 11 chạy qua; lệnh chạy test ghi trong `gam-pos/app/README.md`.
- [ ] APK debug build được bằng workflow `Android APK`.
- [ ] Dự án iOS biên dịch được (`xcodebuild` trên macOS). Nếu môi trường của agent không có macOS, nói rõ trong PR là **chưa biên dịch iOS** thay vì coi như xong.
- [ ] Không còn `pkey` dạng chữ thường trên thiết bị sau khi chuyển đổi.
- [ ] Bốn tổ hợp tương thích ở mục 9 đã thử, ghi kết quả trong PR.
- [ ] `gam-pos/app/README.md` mô tả đúng hành vi mới, kể cả giới hạn của iOS.
- [ ] PR ghi rõ phần nào đã thử trên thiết bị thật, phần nào chỉ qua test tự động.

## 13. Thứ tự thực hiện đề nghị

1. **Android, lõi:** bật Kotlin, chép lõi và test, chạy test.
2. **Android, plugin và service:** `PrintBridgePlugin`, foreground service, chuyển cấu hình cũ.
3. **Web:** `appbridge.js` mới có đường cũ; trang cài đặt mới trong `www/index.html`. Thử đủ bốn tổ hợp trên Android.
4. **iOS, lõi:** dịch sang Swift, test đối chiếu chéo từng byte.
5. **iOS, plugin:** vòng đời tiền cảnh/nền, Keychain, quyền Local Network.
6. **Tài liệu và phát hành:** README, ghi chú thứ tự deploy web trước app.

Mỗi bước là một PR riêng, xem lại được độc lập. Bước 3 phải được deploy trước khi phát hành app của bước 2 và 5.

## 14. Không được làm

Toàn bộ danh sách ở `AGENT_SPEC.md` mục 14, và thêm:

- Không dùng chế độ nền của iOS sai mục đích (audio, location, VoIP, `BGTaskScheduler` để giả poll liên tục).
- Không để JavaScript và native cùng poll một mã kết nối.
- Không trả mã kết nối đầy đủ qua plugin, sự kiện, log hay `console`.
- Không xóa `NetPrintPlugin` trong đợt này.
- Không nâng `minSdkVersion`, không đổi `applicationId`/bundle id, không đổi cấu hình ký app.
- Không sửa `gam-pos/src/**` (máy chủ). Nếu thấy cần đổi giao thức, dừng lại và nêu trong PR.
- Không commit keystore, provisioning profile, mã kết nối thật hay địa chỉ IP của quán thật.

## 15. Tài liệu liên quan

- [`AGENT_SPEC.md`](AGENT_SPEC.md): giao thức, xử lý job, tạo lệnh máy in, dọn dẹp.
- [`PRINT_BRIDGE_PARTNER_GUIDE.md`](PRINT_BRIDGE_PARTNER_GUIDE.md): hướng dẫn gốc của GAMPOS cho đối tác.
- [`ANDROID.md`](ANDROID.md): chạy nền trên Android, cài đặt cho Xiaomi/Redmi.
- `gam-pos/app/README.md`: build APK và IPA.
- `gam-pos/src/index.js`, hàm `pcPrint`: phía máy chủ của `/api/pc/<pkey>`.
