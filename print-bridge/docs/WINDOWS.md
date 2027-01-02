# GAM Print Bridge cho Windows

Một file `PrintBridge.exe` (khoảng 85 KB) chạy như Windows Service: tự bật cùng Windows, hỏi GAMPOS có gì cần in rồi in ra máy in LAN hoặc máy in đã cài trong Windows. Cấu hình qua trang web nội bộ `http://127.0.0.1:4170/`.

Viết bằng C# trên .NET Framework 4, là thứ có sẵn trong Windows 10 và 11. Không cần cài runtime, không dùng thư viện ngoài, không cần Visual Studio.

> **Trạng thái (25/12/2026):** 21 test đơn vị qua. Exe chạy ở chế độ console đã qua 26 bước kiểm với mock GAMPOS và máy in giả TCP. Đã cài thành service trên máy phát triển và in thử qua service ra máy in giả. **Chưa thử:** khởi động lại máy, in qua máy in Windows thật (USB), in ra APOS 420B, nối GAMPOS thật. Xem [Đã thử và chưa thử](#đã-thử-và-chưa-thử).

## Cài đặt

1. Build (hoặc lấy sẵn `windows\dist\PrintBridge.exe`):

   ```powershell
   powershell -ExecutionPolicy Bypass -File windows\build.ps1
   ```

2. Chép `PrintBridge.exe` sang máy của quán rồi **bấm đúp**. Windows hỏi quyền quản trị (UAC), bấm Yes. Trình cài đặt sẽ:
   - chép exe vào `C:\Program Files\GamPrintBridge\`;
   - tạo service `GamPrintBridge`, khởi động tự động (trễ), tự chạy lại khi lỗi, chạy bằng tài khoản quyền thấp `LocalService`;
   - tạo thư mục dữ liệu `C:\ProgramData\GamPrintBridge\` chỉ quản trị viên và service đọc được;
   - thêm lối tắt **GAM Print Bridge** vào Start Menu và mở trang cấu hình.

3. Trên trang cấu hình: thêm máy in, bấm **In thử**, rồi dán mã kết nối.

Cập nhật bản mới: chạy `PrintBridge.exe install` bằng exe mới (bấm đúp khi đã cài chỉ mở trang cấu hình). Cấu hình và mã kết nối được giữ nguyên.

| Lệnh | Tác dụng |
|---|---|
| `PrintBridge.exe` (bấm đúp) | Chưa cài thì cài; đã cài thì mở trang cấu hình |
| `PrintBridge.exe install` | Cài hoặc cập nhật service |
| `PrintBridge.exe uninstall` | Gỡ service, giữ cấu hình. Thêm `--purge` để xoá cả dữ liệu |
| `PrintBridge.exe open` | Mở trang cấu hình |
| `PrintBridge.exe run --data <thư mục> [--port <cổng>] [--dev]` | Chạy trong console để thử, không cần cài |

## Bản Windows Forms (PrintBridgeApp.exe)

`windows\dist\PrintBridgeApp.exe` (khoảng 137 KB) là một app độc lập, không cần và không đụng tới `PrintBridge.exe`. Nó dùng lại lõi in trong `windows\src\` (không sửa file nào ở đó) và thêm cửa sổ Windows Forms, khay hệ thống, trình cài đặt trong `windows\tray\`.

| | PrintBridge.exe (bản cũ) | PrintBridgeApp.exe (bản Windows Forms) |
|---|---|---|
| Service | `GamPrintBridge` | `GamPrintBridgeApp` |
| Chương trình | `C:\Program Files\GamPrintBridge` | `C:\Program Files\GamPrintBridgeApp` |
| Dữ liệu | `C:\ProgramData\GamPrintBridge` | `C:\ProgramData\GamPrintBridgeApp` |
| Cổng nội bộ | 4170 | 4180 |

Hai bản cài song song được, nhưng mỗi mã kết nối chỉ dán vào một bản: hai bản cùng mã sẽ tranh job của nhau.

- **Cài:** bấm đúp file, chọn Yes, rồi Yes ở hộp thoại quyền quản trị (UAC). Trình cài đặt chép exe vào Program Files, tạo service tự chạy cùng Windows (tài khoản LocalService), đặt biểu tượng khay tự mở khi đăng nhập (`HKLM\...\Run`), thêm lối tắt Start Menu và mục gỡ trong Settings › Apps.
- **Dùng:** cửa sổ có bốn thẻ: Kết nối GAMPOS, Máy in (thêm, sửa, xóa, in thử, tìm máy in trong mạng, chế độ in), Job gần đây (xem ảnh, in lại), Nhật ký. Đóng hoặc thu nhỏ thì app về khay; bấm biểu tượng máy in để mở lại. Thoát app không làm ngừng in vì service mới là bên in.
- **Chấm màu trên biểu tượng:** xanh là đã kết nối, vàng là chưa có mã hoặc đang kết nối, đỏ là mất kết nối, sai mã hoặc service không phản hồi. App hiện thông báo khi chuyển sang đỏ và khi có job in lỗi.
- **Cập nhật:** bấm đúp bản mới, chọn Yes khi được hỏi cài đè. Cấu hình và mã kết nối được giữ.
- **Gỡ:** Settings › Apps › GAM Print Bridge › Uninstall, hoặc chạy `"C:\Program Files\GamPrintBridgeApp\PrintBridgeApp.exe" uninstall`. App hỏi có xoá cấu hình và mã kết nối không.

Đã thử: build, 22 test của lõi in, ảnh chụp bốn thẻ và hộp thoại máy in, gọi API đọc và lưu cấu hình. Chưa thử: cài đặt, service mới chạy và in, tự mở khi đăng nhập, cập nhật, gỡ, các nút bấm trong cửa sổ, biểu tượng khay và thông báo.

## Cấu hình máy in

GAMPOS chỉ phân biệt hai loại phiếu: **bill** (kèm phiếu bếp và két tiền) và **tem dán ly**. Mỗi loại dùng máy in đang bật đầu tiên trong danh sách. Loại nào không có máy in bật thì bridge không xin job loại đó.

Mỗi máy in chọn một kiểu kết nối:

| Kết nối | Dùng khi | Ngôn ngữ chọn được |
|---|---|---|
| **Mạng LAN** | Máy in có cổng mạng, nhận lệnh ở cổng 9100 | TSPL, ZPL, ESC/POS |
| **Máy in Windows** | Máy in USB, LPT hoặc chia sẻ, đã cài trong Windows | TSPL, ZPL, ESC/POS (gửi lệnh thẳng qua hàng đợi in, bỏ qua driver), hoặc **Driver Windows** |

**Tìm máy in trong mạng:** trong form máy in LAN, nút này thử mở cổng đang nhập (mặc định 9100) trên 254 địa chỉ cùng dải với máy tính, mất khoảng 4 giây, rồi liệt kê IP và địa chỉ MAC của thiết bị trả lời. Bridge chỉ kết nối rồi đóng, không gửi dữ liệu nên máy in không in gì. Nó không biết thiết bị nào là máy in bill hay tem: chọn một IP rồi bấm **In thử** để biết đúng máy. Chỉ quét dải riêng tư mà máy đang nối trực tiếp, bỏ qua mạng ảo; máy in ở dải khác phải nhập IP bằng tay. Đã thử trên mạng 10.10.70.x: thấy APOS 420B tại 10.10.70.60 cùng hai thiết bị khác.

**Driver Windows** là cách GAM Print của GAMPOS đang in: bridge đưa ảnh cho driver vẽ. Dùng khi không rõ máy in nói ngôn ngữ gì, hoặc máy in không nhận lệnh trực tiếp. Khổ giấy khi đó đặt trong driver của máy in. Chọn TSPL / ESC/POS thì nét hơn và nhanh hơn vì in đúng từng chấm.

Cấu hình cho APOS 420B với cuộn tem 40×30 mm đã kiểm chứng ở bản Android: LAN `10.10.70.60:9100`, TSPL, tem 40×30 mm, khe hở 2, DPI 203, **lề trái 10 mm**. Lề trái giải thích ở [ANDROID.md](ANDROID.md).

**Chế độ in** "Chạy thử" nhận job, tạo lệnh và báo ok cho GAMPOS nhưng không gửi gì tới máy in. Chỉ dùng khi kiểm tra kết nối, vì job coi như đã in.

## Mã kết nối

- Chép từ GAMPOS Admin › Thiết lập › Cửa hàng › Máy in, dán vào trang cấu hình. Chỉ nhận `https://…gampos.com/api/pc/…`.
- **Một mã, một bridge.** Nếu máy này đang chạy GAM Print của GAMPOS, hoặc app Android còn giữ cùng mã, hai bên sẽ tranh job. Xoá mã ở nơi cũ trước.
- Mã được mã hoá bằng DPAPI của Windows trước khi ghi xuống `connection.bin`. Giao diện, API và nhật ký chỉ hiện `https://<quán>.gampos.com/api/pc/…`.

## Vận hành

- **Nhật ký:** `C:\ProgramData\GamPrintBridge\logs\bridge-YYYYMMDD.log`, giữ 14 ngày. Trang cấu hình hiện 100 dòng gần nhất.
- **Job:** 200 job gần nhất, kèm ảnh xem trước và lệnh đã gửi (`jobs\<id>\`). Nút **In lại** gửi lại đúng lệnh đã lưu mà không hỏi GAMPOS và không mở két lần nữa.
- **Chống in trùng:** job in xong được ghi xuống đĩa cùng lúc với ACK. Máy chủ gửi lại job đã in (do ACK bị mất, hoặc máy vừa khởi động lại) thì bridge báo ok và không in.
- **Máy in lỗi:** báo `bad` cho GAMPOS, tạm ngừng xin loại phiếu đó 2 → 30 giây rồi thử lại. GAMPOS giữ job tới 30 phút.
- **Tắt giữa lúc in:** không biết giấy đã ra chưa nên bridge không báo gì; GAMPOS gửi lại sau 90 giây và job được in lại. Thà trùng một tem còn hơn mất tem.
- **Xem service:** `services.msc` › GAM Print Bridge, hoặc `sc query GamPrintBridge`.

## Bảo mật

- Trang cấu hình chỉ nghe trên `127.0.0.1`, máy khác trong mạng không vào được.
- Yêu cầu có `Host` lạ bị từ chối (chặn DNS rebinding). Yêu cầu thay đổi phải cùng nguồn và có header riêng (chặn trang web khác gọi lén).
- Trang không có đăng nhập: **ai ngồi trước máy này cũng mở được** và đổi được máy in, xoá được mã. Họ không đọc lại được mã.
- Mã hoá DPAPI ở phạm vi máy: quản trị viên của máy giải mã được. Người dùng thường bị chặn ở quyền thư mục.
- Bridge chỉ gọi ra GAMPOS qua HTTPS, không mở cổng nào ra mạng và không giữ token nhân viên.

## Giới hạn đã biết

- **Service không thấy máy in của riêng một tài khoản.** Máy in mạng thêm bằng "Add printer" cho một người dùng sẽ không có trong danh sách. Máy in USB cài cho cả máy thì có.
- **Driver kiểu mới (v4) có thể từ chối lệnh thô.** Khi đó in thử báo lỗi "máy in không nhận dữ liệu RAW"; chuyển sang ngôn ngữ "Driver Windows" hoặc cài driver "Generic / Text Only".
- **In qua driver từ service** dùng GDI, thứ Microsoft không cam kết hỗ trợ trong service. Thường vẫn chạy với máy in nhiệt; cần thử trên máy thật.
- Máy in không báo hết giấy hay kẹt giấy qua cổng 9100, nên job vẫn tính là đã in nếu máy in nhận đủ dữ liệu.
- Chỉ có hai máy in logic (bill, tem). Không chia bill và phiếu bếp ra hai máy.
- Chưa có cảnh báo chủ động khi job lỗi (chỉ hiện trên trang cấu hình và nhật ký).

## Đã thử và chưa thử

**Đã thử trên máy phát triển (Windows 11, không có quyền quản trị):**

- `build.ps1 -Test`: 21 test đơn vị, gồm so byte TSPL với bản Android (`SIZE 104 mm,30 mm … BITMAP 100,0,35,240,0,`), thu ảnh 384 → 320 px, ESC/POS, mã hoá mã kết nối, chống in trùng qua lần chạy lại, máy in lỗi, mất mạng, mã sai.
- Exe chạy `run --dev` với mock GAMPOS (`mock-gampos`, cổng 4200) và hai máy in giả TCP:
  - trang cấu hình từ chối `Host` lạ, POST thiếu header, POST từ nguồn khác, mã không phải gampos.com;
  - lưu máy in, in thử tem và bill;
  - bán đơn tiền mặt: in 1 tem + 1 bill có lệnh mở két, mock nhận ok;
  - in lại tại chỗ; ảnh xem trước;
  - máy in tem tắt: job lỗi, mock nhận `bad` và giữ job; bật lại thì in đúng 1 tem;
  - mã sai báo rõ; dán lại mã đúng thì nối lại;
  - mất ACK 90 giây: máy chủ gửi lại, bridge không in trùng.
- Trang cấu hình mở trong trình duyệt, form máy in liệt kê được máy in Windows của máy này.
- `PrintBridge.exe install` trên chính máy này: service `GamPrintBridge` chạy, khởi động tự động (trễ), tài khoản `NT AUTHORITY\LocalService`, ba lần tự chạy lại khi lỗi; người dùng thường bị từ chối khi đọc `C:\ProgramData\GamPrintBridge`; service ghi được cấu hình và nhật ký, liệt kê được máy in Windows, in thử TSPL ra máy in giả TCP.

**Chưa thử:**

- Sau khi cài service: tự bật sau khi khởi động lại máy, tự chạy lại khi lỗi, lưu mã kết nối (DPAPI) dưới tài khoản `LocalService`, `uninstall`, cập nhật đè bản cũ.
- In qua máy in Windows thật, cả lệnh thô lẫn driver. Máy phát triển chỉ có "Microsoft Print to PDF".
- In ra APOS 420B và nối GAMPOS thật từ bản Windows (bản Android đã làm cả hai).
- Windows 10, và máy có proxy.

## Mã nguồn

```
windows/
  build.ps1          build bằng csc.exe có sẵn; -Test để chạy test
  src/Program.cs     lệnh cài đặt, service, ghép các phần
  src/PollEngine.cs  giao thức GAM Print, chống trùng, lùi khi lỗi
  src/JobStore.cs    job và ACK lưu xuống đĩa
  src/Encoder.cs     TSPL, ESC/POS, ZPL, ảnh xem trước BMP
  src/Output.cs      TCP 9100, hàng đợi in Windows (winspool), in qua driver (GDI)
  src/Config.cs      cấu hình máy in, mã kết nối (DPAPI)
  src/WebUi.cs       máy chủ HTTP nội bộ và API
  src/ui.html        giao diện, nhúng trong exe
  test/Tests.cs      bộ test tự chạy
```

Mã viết theo C# 5 vì đó là bản mà `csc.exe` đi kèm Windows hiểu được.

## Máy in đổi IP (DHCP) và máy in từ chối kết nối

**Tự tìm lại máy in khi IP đổi.** Sau lần gửi lệnh thành công đầu tiên tới một máy in LAN, bridge ghi lại nhận diện của máy in vào `config.json` (trường `ident`): địa chỉ MAC, hoặc tên máy in trên trang cấu hình web của nó nếu không hỏi được MAC. Danh sách máy in hiện thêm "tự tìm lại khi IP đổi".

Khi không kết nối được máy in đó, bridge kiểm tra địa chỉ cũ còn đúng là máy in ấy không. Còn đúng thì máy in chỉ đang bận, bridge không đổi gì. Không còn thì bridge quét cổng in trên các dải /24 của máy (khoảng 4 giây), tìm đúng máy in theo nhận diện, cập nhật `host` rồi gửi lại lệnh. Mỗi máy in quét nhiều nhất một lần mỗi phút. Người dùng tự sửa host thì nhận diện bị xoá và được ghi lại ở lần in kế.

Giới hạn: chỉ tìm trong cùng dải /24 với máy chạy bridge; máy in cài qua Windows (USB) không cần tính năng này. Cách chắc chắn nhất vẫn là đặt IP tĩnh trên máy in hoặc giữ chỗ IP theo MAC trên router.

**Máy in từ chối kết nối.** Máy 4BARCODE 4B-2054L (APOS 420B) chỉ nhận 3 kết nối cùng lúc ở cổng 9100 và không tự ngắt kết nối treo; đủ 3 kết nối treo thì mọi lệnh in bị từ chối (`ConnectionRefused`) dù đèn vẫn xanh, cho tới khi khởi động lại máy in. Bridge vì vậy:

- thử kết nối lại 2 lần, cách nhau 0,7 giây, khi bị từ chối;
- sau khi gửi xong thì báo hết dữ liệu và chờ máy in đóng phía nó (tối đa 2 giây) trước khi buông kết nối;
- ghi cảnh báo vào nhật ký nếu một máy in trước đây vẫn xác nhận đóng mà lần này không xác nhận.

## Máy tính ngủ

Máy tính vào Sleep thì service dừng theo và phiếu không in cho tới khi máy thức lại. Khi đã có mã kết nối và ít nhất một máy in đang bật, bridge yêu cầu Windows không tự ngủ (màn hình vẫn tắt như thường). Tắt hành vi này bằng `"keep_awake": false` trong `config.json` rồi khởi động lại service. Người dùng tự bấm Sleep hoặc gập máy thì máy vẫn ngủ.

Nếu vòng poll nghỉ quá hạn hơn 10 giây (máy vừa ngủ hoặc treo), bridge ghi cảnh báo "Bridge bị tạm dừng N giây" vào nhật ký, và trang cấu hình hiện số lần bị tạm dừng ở đầu trang.


## Dọn dẹp dữ liệu khi chạy lâu ngày

Bridge tự giới hạn dung lượng thư mục dữ liệu; không cần dọn tay. Việc dọn chạy lúc khởi động và mỗi 24 giờ, kết quả ghi một dòng "Dọn dẹp: ..." trong nhật ký khi có thứ bị xoá.

| Dữ liệu | Giới hạn |
|---|---|
| Nhật ký `logs\bridge-YYYYMMDD.log` | giữ 14 ngày; cả thư mục tối đa 50 MB (xoá từ cũ nhất, luôn giữ file mới nhất); mỗi ngày tối đa 2 file × 5 MB (file đầy đổi tên thành `.log.1`) |
| Danh sách job `jobs.json` | 200 job gần nhất |
| Thư mục `jobs\<id>` (lệnh in, ảnh xem trước) | xoá khi job ra khỏi danh sách, khi quá 30 ngày, hoặc khi không thuộc job nào |
| File tạm `*.tmp` | xoá nếu cũ hơn 1 giờ |

Job quá 30 ngày vẫn hiện trong danh sách nhưng không in lại tại chỗ được nữa. Các hằng số nằm ở `Log` (`src/Util.cs`) và `PollEngine.JOB_FILES_DAYS`.