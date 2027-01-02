# Print Bridge cho Android (giao thức GAMPOS)

App Android nhận bill, phiếu bếp và tem dán ly từ GAMPOS Cloud Print rồi in ra máy in trong mạng LAN qua TCP 9100. Giao thức theo [PRINT_BRIDGE_PARTNER_GUIDE.md](PRINT_BRIDGE_PARTNER_GUIDE.md). Mã nguồn nằm trong thư mục `android/`.

> Trạng thái (25/12/2026): build được, 27 test đơn vị pass, và đã chạy 6 kịch bản bắt buộc của Partner Guide trên emulator Android 15 với **mock GAMPOS** và **máy in giả**. Lệnh TSPL cùng dạng đã in đúng trên máy APOS 420B thật, nhưng gửi bằng script từ máy tính. App trên emulator cũng đã nối GAMPOS thật và in 19 job tem ra APOS 420B. **Chưa chạy trên thiết bị Android thật, chưa in bill ra máy thật.**

Ảnh chụp: [danh sách phiếu](screenshots/android-gampos-jobs.png), [màn hình kết nối](screenshots/android-gampos-connection.png).

## App làm gì

- **Poll** `POST <mã kết nối>` với `{want, ok, bad}`: 2 giây khi rảnh, 50 ms ngay sau khi in, 4 đến 10 giây khi lỗi mạng. Không có WebSocket, không mở cổng nào.
- **Nhận bitmap vẽ sẵn** (rộng 280, 384 hoặc 576 px) và chỉ chuyển thành lệnh máy in. App không vẽ chữ.
- **Hai loại phiếu:** `""` ra máy in bill (bill, phiếu bếp, mở két), `"tem"` ra máy in tem. `want` chỉ gồm loại đang có máy in bật.
- **Lệnh máy in:** ESC/POS (in ảnh, cắt sau mỗi trang, mở két trước khi in), TSPL và ZPL (mỗi trang một con tem, canh giữa, thu nhỏ nếu ảnh lớn hơn tem; không bao giờ phóng to).
- **Chống in trùng:** id job là khóa. Job đã in mà máy chủ gửi lại (ACK bị mất) thì báo `ok`, không in. Danh sách này lưu xuống đĩa nên còn hiệu lực sau khi tắt app.
- **Chạy nền** bằng foreground service; tự bật khi mở app và khi khởi động máy.

## Khi in lỗi

| Tình huống | App làm gì |
|---|---|
| Máy in không kết nối được | Báo `bad`. Tạm không xin loại phiếu đó trong 2, 4, 8… tối đa 30 giây, rồi thử lại khi máy chủ gửi lại. Loại phiếu kia vẫn in bình thường. |
| Job sai định dạng hoặc sai khổ | Không in, hiện lỗi, báo `ok` để máy chủ không gửi lại mỗi lần poll cho tới khi hết hạn. |
| Mất mạng tới GAMPOS | Giữ kết quả chưa báo, gửi ở lần poll thành công kế tiếp. |
| Sai mã kết nối (HTTP 404) | Hiện "Mã kết nối không đúng", poll chậm lại. |
| App bị tắt giữa lúc đang gửi lệnh in | Không biết tem đã ra giấy chưa. App **in lại** nếu máy chủ gửi lại job đó: chấp nhận có thể trùng một tem thay vì mất tem. |

## Mã kết nối

- Chép **Mã kết nối** từ Admin › Thiết lập › Cửa hàng › Máy in, dán vào tab Kết nối.
- Chỉ nhận `https://<quán>.gampos.com/api/pc/<khóa>`. Bản debug nhận thêm `http://` tới `10.0.2.2`, `localhost`, `127.0.0.1` để nối mock.
- Lưu bằng AES-GCM, khóa nằm trong Android Keystore. Màn hình và nhật ký chỉ hiện tên máy chủ, không hiện khóa.
- Bản release tắt hẳn HTTP không mã hóa.
- Một mã chỉ chạy trên **một** bridge: hai bridge chung mã sẽ chia job ngẫu nhiên.

## Cấu hình máy in

Chỉ lưu trên thiết bị (GAMPOS không biết IP hay giao thức). Mỗi loại phiếu dùng máy in đang bật đầu tiên của loại đó.

| Trường | Ý nghĩa |
|---|---|
| In | Bill và phiếu bếp, hoặc Tem dán ly |
| Host, Port | Địa chỉ máy in trong LAN, thường cổng 9100 |
| Giao thức | ESC/POS, TSPL hoặc ZPL |
| Khổ tem, gap, dpi | Chỉ cho TSPL/ZPL: kích thước một con tem |

Nút **Test** thử mở kết nối; **In thử** in một trang vẽ tại chỗ, không qua GAMPOS.

Tem GAMPOS rộng 384 px (48 mm). Với tem 50×30 mm (400×240 chấm), ảnh cao hơn 240 px sẽ bị thu nhỏ. Tem mẫu của mock cao khoảng 150 px; chiều cao tem thật của GAMPOS chưa được kiểm.

### Tìm máy in trong mạng

Trong form máy in, nút **Tìm máy in trong mạng** thử mở cổng đang nhập (mặc định 9100) trên 254 địa chỉ cùng dải với thiết bị (Wi-Fi hoặc mạng dây), rồi liệt kê các IP trả lời; chạm một IP để điền vào ô Host. App chỉ kết nối rồi đóng, không gửi dữ liệu nên máy in không in gì. App không biết thiết bị nào là máy in bill hay tem: chọn một IP, lưu, rồi bấm **In thử**. Máy in ở dải khác phải nhập IP bằng tay. Khác bản Windows, Android không cho đọc địa chỉ MAC nên chỉ hiện IP.

Phần quét (`core/LanScan.kt`) có 2 test đơn vị. Đã bấm thử trên emulator với một máy in giả ở cổng 9100 của máy tính: app báo "Thấy 1 thiết bị trong 10.0.2.x", chạm vào thì IP được điền vào ô Host, và máy in giả chỉ nhận một kết nối 0 byte ([ảnh](screenshots/android-scan.png)). **Chưa thử trên thiết bị thật nối Wi-Fi**, nên chưa biết app có tìm ra APOS 420B không; bản Windows dùng cùng cách quét đã tìm thấy nó trên mạng 10.10.70.x.

Lưu ý khi cần xoá dữ liệu app trong emulator: `pm clear` chạy lúc máy ảo chưa khởi động xong báo Success nhưng không xoá được mã kết nối. Phải chờ `sys.boot_completed = 1` rồi `am force-stop` và `pm clear`.

### Lề trái (TSPL)

Để 0 nếu tem in đúng vị trí. Một số máy 4 inch (đã gặp trên APOS 420B) đặt vùng in vào **giữa** đầu in; cuộn tem hẹp nằm sát một bên thì ảnh bị lệch sang phải và mất phần bên phải. Có hai cách sửa:

- Kẹp hai thanh dẫn giấy để cuộn tem nằm giữa, giữ lề trái = 0.
- Hoặc nhập **Lề trái mm** = khoảng cách từ mép đầu in tới mép trái con tem. App khi đó khai báo `SIZE` rộng bằng cả đầu in (104 mm, trường `head_mm`) và dịch ảnh sang phải chừng đó.

## Đã thử trên máy thật: APOS 420B

Thử ngày 25/12/2026 bằng script gửi thẳng TCP 9100 từ máy tính (chưa qua app Android), tem 40×30 mm, 203 dpi:

- Máy hiểu TSPL; `BITMAP` in rõ, tiếng Việt đúng dấu. Chữ cỡ 7 px của tem mẫu bị đứt nét.
- Máy không trả lời lệnh hỏi trạng thái `ESC ! ?` qua mạng.
- Cuộn tem nằm từ vạch 10 tới 50 mm của đầu in. Với `SIZE 104 mm,30 mm` và ảnh đặt tại x = 80 chấm (lề trái 10 mm), tem in đủ khung bốn cạnh. Với `SIZE 40 mm`, ảnh lệch phải 22 mm.
- **Chế độ dump:** nếu máy in ra các cặp số hex (`0D 0A 53 49 5A 45…`) thay vì tem, nó đang ở chế độ dump. Tắt nguồn, chờ 5 giây, bật lại và không giữ nút nào.
- **Độ đậm:** so cùng một tem ở `DENSITY 8, SPEED 4` và `DENSITY 15, SPEED 2`. Mức 15 chỉ đậm hơn chút, chữ 7 px vẫn mất nét (số "1" trong giờ, chữ "n"), và tem bị thêm một vệt đen ngang ở phần dưới. Kết luận: giữ mức 8/4; nét mất là do chữ quá nhỏ trong ảnh mẫu, không sửa được bằng độ đậm. App không gửi `DENSITY`/`SPEED`, máy dùng mức đang cài.
- **Cỡ chữ:** tem mẫu vẽ lại với chữ nhỏ nhất 22 px (2,7 mm), tên món 26 px đậm, nội dung cao 210/240 chấm thì mọi dòng đều đọc rõ ở mức 8/4 ([ảnh xem trước](screenshots/label-40x30-preview.png)). Chữ khoảng 13 px của bản cũ bị mất nét. Nét in vẫn hơi nhạt hơn tem của hệ thống POS đang dùng.
- **Từ app Android:** app trên emulator (khổ 40×30, lề trái 10 mm, chế độ máy in thật) nhận một job tem một ly từ mock GAMPOS và gửi tới máy này: `SIZE 104 mm,30 mm … BITMAP 100,56,35,128,0,` (4.568 byte), mock báo Tem đã in. Tem ra giấy đúng vị trí, chữ rõ (xác nhận bằng ảnh chụp).
- Trên mọi tem có một sọc trắng dọc rất mảnh cắt qua các đường kẻ ngang ở cùng một vị trí: nhiều khả năng một điểm trên đầu in bị bẩn hoặc hỏng.
- Decal bong ra có thể dính vào trục cuốn và gây kẹt giấy (đã xảy ra một lần trong lúc thử).
- Gửi một tem khai báo khổ 104 mm xong, đèn có lúc nhấp nháy đỏ rồi tự về xanh dương; chưa rõ nguyên nhân. Các tem sau in bình thường.

## Đã thử với GAMPOS thật

Ngày 25/12/2026, app trên emulator (bản debug) nối với một cửa hàng thử trên `gc.gampos.com`, mã do người dùng tự dán vào app:

- Ghép nối: hiện "Đã kết nối" kèm tên cửa hàng ngay sau khi lưu mã.
- Trong 18 phút nhận 19 job tem (24 trang), tất cả in ra APOS 420B ở lần thử đầu, không lỗi, không job nào bị gửi lại.
- Tem thật của GAMPOS: 384 px rộng thì cao khoảng 185 px (số đơn + "1/4", đường kẻ, tên món đậm, tùy chọn, kênh bán + giờ). Trên tem 40×30 mm app thu còn 320×154 chấm (83%). Đặt khổ tem 40 mm trong Admin thì GAMPOS gửi ảnh 280 px, in 1:1 không phải thu nhỏ.
- Chưa thử với GAMPOS thật: bill, phiếu bếp, mở két; mất ACK; máy in lỗi rồi in lại; đổi khổ khi đang chạy.

## Chế độ thử

| Chế độ | Hành vi |
|---|---|
| Máy in thật | Gửi tới IP của máy in |
| Máy in giả trong app | Gửi tới `127.0.0.1:9100` trong app, lưu file `.raw` |
| Không gửi | Chỉ lưu file lệnh |

Ở hai chế độ thử, máy chủ **vẫn được báo là đã in**. Đừng dùng chế độ thử với mã kết nối của cửa hàng thật.

## In lại

- Cách chính thức: bấm *In lại bill* / *In lại tem* trong Admin. GAMPOS tạo job mới.
- Nút **In lại** trong tab Phiếu gửi lại lệnh đã lưu trên máy, không mở két, và GAMPOS không ghi nhận. App giữ 200 phiếu gần nhất.

## Thử với mock GAMPOS

1. Trên máy tính: `npm run gampos` (cổng 4200), mở `http://127.0.0.1:4200`.
2. Cài APK debug lên emulator, dán `http://10.0.2.2:4200/api/pc/devTESTpkey0000000000000000000000`.
3. Trên trang mock bấm **Bán đơn**; xem cột Bill / Phiếu bếp / Tem chuyển sang "Đã in".

Mock có thêm `POST /mock/drop-acks {"on":true}` để giả lập ACK bị mất, và ô chọn khổ giấy. Bitmap của mock chỉ là bố cục giả lập; bitmap thật do app Cashier của GAMPOS vẽ.

## Kết quả 6 kịch bản trên emulator

| # | Kịch bản | Kết quả |
|---|---|---|
| 1 | Ghép nối | Mã sai: "Mã kết nối không đúng". Mã đúng: "Đã kết nối TEST", server thấy hai máy in online. |
| 2 | Tem | Đơn 2 ly: job `tem` 2 trang, lệnh TSPL có 2 `PRINT`, server báo Tem đã in. |
| 3 | Chống trùng | Server bỏ ACK, sau 90 giây gửi lại đúng id: app báo `ok`, máy in giả không nhận thêm. Tắt app rồi mở lại: kiểm bằng test đơn vị, chưa làm trên emulator. |
| 4 | Máy in lỗi | Bill báo Lỗi, server báo "Máy in báo lỗi"; máy in trở lại thì job tự in ở lần thử thứ 3; *In lại bill* tạo job mới và in được. Hết hạn 30 phút: chỉ kiểm ở mock. |
| 5 | Bill | Đơn tiền mặt: lệnh bắt đầu bằng `1B 40 1B 70 00 19 FA` (mở két) rồi mới tới ảnh; 2 lần cắt. Mã QR trên bill của mock là hình giả. |
| 6 | Đổi khổ | Bill 58 mm đến ở 384 px, lệnh raster 48 byte mỗi dòng, in 1:1. |

## Build

```powershell
cd android
.\gradlew.bat testDebugUnitTest assembleDebug
```

APK: `android\app\build\outputs\apk\debug\app-debug.apk`. Bộ công cụ (JDK 17, Android SDK, Gradle) nằm ở `C:\Users\Cuser\android-dev`.

## Chưa làm

- Bluetooth, USB, máy POS Sunmi/iMin có máy in gắn sẵn.
- Hỏi trạng thái máy in (hết giấy, mở nắp): `ok` hiện nghĩa là đã gửi hết byte qua TCP.
- Máy in dự phòng cho cùng một loại phiếu.
- Cảnh báo bằng âm thanh khi có phiếu lỗi; khóa phần cấu hình bằng PIN.
- Bản release đã ký; kiểm trên máy của các hãng có cơ chế tắt app nền riêng.
- Bridge Windows trong repo này vẫn dùng giao thức thử nghiệm cũ; GAMPOS đã có GAM Print cho Windows.

## Máy in đổi IP (DHCP) và máy in từ chối kết nối

Giống bản Windows (xem `WINDOWS.md`), với một khác biệt: Android không cho app đọc địa chỉ MAC của thiết bị khác, nên app nhận diện máy in bằng tên trên trang cấu hình web của nó (cổng 80, `/cgi-bin/network.cgi`, ví dụ `4B-FF8068`). Trang này có ở máy in dùng firmware họ TSC (TSC, 4BARCODE, APOS). Máy in không có trang này thì app không tự tìm lại được, phải sửa IP tay hoặc đặt IP tĩnh.

Sau lần in thành công đầu tiên, dòng máy in hiện "Tự tìm lại khi IP đổi". Tính năng chỉ chạy ở chế độ in `real`.

## Chạy nền trên máy Xiaomi / Redmi (HyperOS)

HyperOS đóng băng tiến trình của app khoảng 3 giây sau khi app khác mở lên, kể cả khi app có foreground service và wake lock. Lúc đó bridge không hỏi được GAMPOS; mở lại app thì nó rã băng và in bù. Đã xác nhận trên REDMI Pad 2 9.7 (HyperOS 3, Android 16) bằng `adb shell dumpsys greezer`: tiến trình nằm trong `Frozen processes`.

Cần bật cho GAM Print Bridge, và bật lại sau mỗi lần gỡ rồi cài lại app:

App hiện trong danh sách ứng dụng của máy với tên **Print Bridge**. Trang thông tin ứng dụng: giữ vào biểu tượng app → Thông tin ứng dụng.

1. **Tự khởi chạy nền**: mục quyết định. Trên HyperOS 3 nó KHÔNG nằm trong trang thông tin ứng dụng mà là một trang riêng liệt kê mọi app; mở bằng nút "Bật Tự khởi chạy" trong app (tab Kết nối), hoặc tìm "Tự khởi chạy" trong ô tìm kiếm của Cài đặt, rồi bật công tắc của Print Bridge. Bật xong app nằm trong danh sách `AutoStart` của Greeze và không bị đóng băng nữa.
2. **Miễn tối ưu pin**: nút "Cho phép chạy nền" trong app, hoặc Thông tin ứng dụng → Nguồn → Tiết kiệm pin → Không hạn chế.
3. **Thông báo**: Thông tin ứng dụng → Thông báo → cho phép, để thông báo thường trực "Print Bridge đang chạy" hiện ra.

Bật Tự khởi chạy bằng `adb shell appops set vn.gam.printbridge 10008 allow` có tác dụng ngay nhưng công tắc trong trang "Tự khởi chạy nền" vẫn hiện tắt; nên bật cả công tắc đó để cài đặt không bị đặt lại.
4. Khóa app trong màn hình đa nhiệm (giữ vào thẻ app → ổ khóa).

App tự phát hiện khi bị tạm dừng: vòng poll ngủ quá hạn hơn 10 giây thì ghi cảnh báo vào Nhật ký và hiện dòng đỏ trên tab Kết nối. Service cũng giữ `PARTIAL_WAKE_LOCK` và khóa Wi-Fi suốt lúc bridge chạy để máy không ngủ khi tắt màn hình.


## Dọn dẹp dữ liệu khi chạy lâu ngày

App tự giới hạn dung lượng; việc dọn chạy lúc mở bridge và mỗi 24 giờ.

| Dữ liệu | Giới hạn |
|---|---|
| Nhật ký | chỉ nằm trong bộ nhớ, không ghi ra file |
| Danh sách job `jobs.json` | 200 job gần nhất |
| Thư mục `jobs/<id>` (lệnh in, ảnh xem trước) | xoá khi job ra khỏi danh sách, khi quá 30 ngày, hoặc khi không thuộc job nào |
| File `mock-printer/*.raw` của máy in giả | giữ 50 file mới nhất |