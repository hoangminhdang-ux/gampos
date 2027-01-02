# Lộ trình đưa Print Bridge lên production

Ngày viết: 24/12/2026. Tài liệu này chỉ là kế hoạch; chưa có thay đổi code nào đi kèm.

## Tóm tắt

Print Bridge hiện là môi trường test chạy được: lõi xử lý job (chống trùng, hàng đợi theo máy in, ACK riêng từng luồng, nhận lại job khi nối lại) đã đúng hướng. Để dùng tại cửa hàng còn thiếu năm mảng, làm theo thứ tự sau:

| Giai đoạn | Mục tiêu | Phụ thuộc bên ngoài |
|---|---|---|
| 0. Chốt nền | Xác nhận máy APOS thật và các quyết định còn mở | Có người ở cạnh máy in; đội Cloud Print |
| 1. Độ tin cậy in | Tem lỗi không bị bỏ sót, không in trùng | Giai đoạn 0 (lệnh trạng thái máy in) |
| 2. Màn hình nhân viên | Nhân viên quầy dùng được mà không cần hướng dẫn kỹ thuật | Không |
| 3. Bảo mật và định tuyến | Nối được với Cloud Print thật | Đặc tả API của Cloud Print thật |
| 4. Quản lý tập trung | Vận hành nhiều cửa hàng từ một nơi | Giai đoạn 3 |
| 5. Đóng gói và triển khai | Cài, cập nhật, thí điểm, mở rộng | Giai đoạn 1 đến 4 |

Giai đoạn 1 và 2 không phụ thuộc nhau, có thể làm song song. Giai đoạn 3 không bắt đầu được nếu chưa có đặc tả Cloud Print thật.

Tài liệu không ghi số ngày công: khối lượng giai đoạn 3 và 4 phụ thuộc vào những câu trả lời ở mục "Quyết định cần chốt".

## Hiện trạng

Đã kiểm:

- Windows: 8 test e2e pass; in qua máy in giả; gửi một tin WhatsApp thật vào nhóm test.
- Android: 13 test đơn vị pass; chạy trên emulator Android 15 cỡ phone và tablet; in qua máy in giả, chống trùng, chạy nền 20 giây, tự bật khi mở app và khi khởi động máy.

Chưa kiểm:

- Tem in ra giấy trên máy APOS thật (`10.10.70.60`): đã gửi một tem, bridge báo `printed`, nhưng chưa ai xem tờ tem.
- Android trên thiết bị thật, in từ Android ra máy thật, chạy nền nhiều giờ.
- WhatsApp với giao diện tiếng Việt, Chrome thu nhỏ, và Channels.

## Giai đoạn 0: Chốt nền

Việc cần làm:

1. In một tem thật ra máy APOS, kiểm khổ, lề, độ đậm, tiếng Việt có dấu.
2. Xác định máy trả lời lệnh hỏi trạng thái nào. Lần thử trước máy không trả lời `~!T`; cần thử `<ESC>!?` và `<ESC>!S` của TSPL, và xem tài liệu của model `4B-2054L`.
3. Cài APK lên một máy Android thật cùng mạng LAN với máy in, in một tem.
4. Trả lời các câu ở mục "Quyết định cần chốt".

Xong khi: có tờ tem thật đúng khổ từ cả Windows và Android, và biết chắc máy in có báo được hết giấy/mở nắp hay không.

## Giai đoạn 1: Độ tin cậy in

Vấn đề: `printed` hiện chỉ có nghĩa là đã gửi hết byte qua TCP. Máy hết giấy vẫn có thể nhận byte. Job lỗi chỉ báo `failed` và chờ người bấm in lại.

Việc cần làm:

1. **Hỏi trạng thái máy in** trước khi gửi và sau khi gửi (nếu giai đoạn 0 xác nhận máy hỗ trợ). Phân biệt các lỗi: không kết nối được, hết giấy, mở nắp, kẹt.
2. **Tự thử lại có giới hạn**, giãn dần thời gian giữa các lần. Chỉ tự thử lại khi chắc chắn chưa gửi byte nào (lỗi lúc kết nối). Nếu đứt giữa chừng sau khi đã gửi, không tự in lại mà chuyển sang trạng thái "cần kiểm tra", vì tem có thể đã ra giấy.
3. **Cảnh báo job lỗi**: thông báo và âm thanh trên Android, thông báo hệ thống trên Windows, lặp lại cho tới khi có người xử lý.
4. **Hạn dùng của job**: tem của đơn quá cũ (ví dụ quá 15 phút, con số do vận hành quyết) không tự in khi nối lại, mà hỏi người dùng.
5. **Thêm trạng thái ACK** để cloud phân biệt `failed` (đã bỏ cuộc) với đang thử lại; cần thống nhất với đội Cloud Print.
6. **Kiểm kê máy in định kỳ**: thăm dò kết nối mỗi vài chục giây để báo đỏ trước khi có đơn, không đợi tới lúc in mới biết.

Xong khi, trên máy thật:

- Rút giấy rồi gửi job: job không báo `printed`, có cảnh báo, lắp giấy xong in được mà không trùng.
- Rút dây mạng máy in 2 phút rồi cắm lại: job tự in, đúng một tem.
- Tắt bridge giữa lúc đang in rồi bật lại: không có tem nào in hai lần mà không hỏi.

## Giai đoạn 2: Màn hình nhân viên

Vấn đề: màn hình chính là công cụ test, dùng thuật ngữ kỹ thuật, ai cũng sửa được cấu hình.

Việc cần làm:

1. **Màn hình vận hành** là màn hình mặc định, chỉ có:
   - trạng thái tổng, to, đọc được từ xa: sẵn sàng / có sự cố;
   - danh sách tem lỗi hoặc cần kiểm tra, mỗi dòng một nút **In lại** to;
   - lý do lỗi bằng lời thường ("Máy in quầy bar không phản hồi", "Máy in hết giấy");
   - tem vừa in gần đây, để in lại khi tem bị rách hoặc dán hỏng.
2. **Khu vực quản lý có PIN**: cấu hình máy in, địa chỉ cloud, chế độ in, công cụ test, log kỹ thuật.
3. **In lại có kiểm soát**: in lại một tem đã `printed` phải xác nhận, và được ghi lại (ai, lúc nào) để đối soát.
4. **Ngôn ngữ**: toàn bộ tiếng Việt ở màn hình vận hành; bỏ ACK, dry_run, TCP, queue khỏi màn hình này.
5. **Sửa các lỗi giao diện đã biết**: bố cục tablet cắt mục chế độ in; danh sách job không cuộn lên khi có job mới; thay emoji ở thanh điều hướng bằng biểu tượng vector.
6. Áp dụng cùng thiết kế cho giao diện web của bản Windows.

Xong khi: một nhân viên chưa được hướng dẫn, nhìn màn hình, nói được máy in có đang ổn không và in lại được một tem lỗi trong vòng một phút.

## Giai đoạn 3: Bảo mật và định tuyến

Vấn đề: không có xác thực, dữ liệu đi qua `ws://` và `http://` không mã hóa, cloud đẩy mọi job cho mọi bridge đang nối.

Việc cần làm:

1. **Đăng ký thiết bị**: quản lý nhập mã ghép nối một lần; bridge nhận token riêng, lưu trong Android Keystore hoặc Windows Credential Manager. Thu hồi được từng thiết bị.
2. **Mã hóa**: chỉ `wss://` và `https://` khi nối cloud thật; bỏ `usesCleartextTraffic` trong bản release (giữ cho bản debug để test với mock).
3. **Định tuyến**: job mang mã cửa hàng và mã máy in; cloud chỉ gửi cho bridge của cửa hàng đó.
4. **Hai bridge cùng cửa hàng**: chốt quy tắc một bridge chính, một dự phòng, để không in hai lần. Chống trùng hiện tại chỉ có tác dụng trong một bridge.
5. **Bản Windows**: giao diện web hiện chỉ nghe `127.0.0.1` và kiểm Origin; giữ nguyên, thêm PIN quản lý như giai đoạn 2.
6. **Cập nhật mock cloud** theo đặc tả thật để test e2e vẫn chạy được không cần mạng.

Xong khi: bridge không có token bị từ chối; hai cửa hàng giả lập không nhận job của nhau; hai bridge cùng cửa hàng chỉ in một tem cho mỗi job.

## Giai đoạn 4: Quản lý tập trung

Việc cần làm:

1. **Cấu hình từ cloud**: danh sách máy in, khổ tem, giao thức do trung tâm đặt và đẩy xuống; thiết bị ở cửa hàng chỉ xem.
2. **Heartbeat**: bridge báo định kỳ phiên bản, trạng thái từng máy in, số job chờ, số job lỗi.
3. **Bảng theo dõi** cho đội vận hành: cửa hàng nào bridge mất kết nối, máy in nào đang lỗi; cảnh báo khi mất kết nối quá ngưỡng trong giờ bán.
4. **Log**: xoay vòng và giới hạn dung lượng trên máy; gửi log lỗi về trung tâm khi được yêu cầu.
5. **Lưu trữ job**: giới hạn số job và số ngày giữ, tránh đầy bộ nhớ sau nhiều tháng.

Xong khi: đội vận hành biết một bridge mất kết nối trong vòng vài phút mà không cần cửa hàng gọi báo, và đổi được IP máy in của một cửa hàng từ xa.

## Giai đoạn 5: Đóng gói và triển khai

Việc cần làm:

1. **Android**: ký bản release bằng khóa do công ty giữ; bật rút gọn mã; phân phối qua MDM hoặc Managed Google Play; hướng dẫn tắt tối ưu pin và bật tự khởi chạy cho từng hãng máy đang dùng.
2. **Windows**: bộ cài chạy bridge như Windows service, tự khởi động, không cần cài Node.js riêng; cơ chế cập nhật.
3. **Thí điểm** ở một đến hai cửa hàng, chạy song song với cách in hiện tại, theo dõi ít nhất hai tuần gồm cả giờ cao điểm.
4. **Tài liệu**: hướng dẫn một trang cho nhân viên; sổ tay xử lý sự cố cho IT cửa hàng; quy trình quay về cách in cũ khi bridge hỏng.
5. **Mở rộng** theo đợt, chỉ khi thí điểm đạt tiêu chí.

Tiêu chí thí điểm (con số do vận hành chốt): tỷ lệ tem in thành công ngay lần đầu, số tem in trùng (mục tiêu bằng 0), thời gian từ lúc có đơn tới lúc tem ra, số lần cửa hàng phải gọi hỗ trợ.

## WhatsApp: cần quyết định riêng

Cách hiện tại điều khiển WhatsApp Web qua Chrome. Nó phù hợp để thử nghiệm, không phù hợp production vì:

- gãy mỗi khi WhatsApp đổi giao diện (đã phải sửa selector ba lần mới gửi được tin đầu tiên);
- cần một cửa sổ Chrome luôn mở và đã đăng nhập trên máy Windows;
- theo hiểu biết của tôi, tự động hóa WhatsApp Web không được điều khoản WhatsApp cho phép và có rủi ro khóa số; cần bộ phận pháp lý xác nhận.

Lựa chọn:

| Lựa chọn | Ưu | Nhược |
|---|---|---|
| WhatsApp Business API, gửi từ cloud | Chính thức, ổn định, không phụ thuộc máy ở cửa hàng | Có phí theo tin, cần đăng ký số và duyệt mẫu tin; không gửi được vào nhóm thường |
| Kênh khác (Zalo OA, thông báo trong app nội bộ) | Có thể hợp với thói quen cửa hàng hơn | Phải tích hợp mới |
| Bỏ luồng này | Đơn giản nhất | Mất bản sao tem qua tin nhắn |

Khuyến nghị: nếu vẫn cần luồng này, chuyển việc gửi lên cloud; bridge ở cửa hàng chỉ lo in. Bản Android đã theo hướng này (chỉ in).

## Quyết định cần chốt

1. **Cloud Print thật**: đã có API chưa, xác thực kiểu gì, ai sở hữu? Giai đoạn 3 chờ câu này.
2. **Thiết bị ở cửa hàng**: bridge chạy trên máy POS Windows, trên tablet Android, hay cả hai? Nếu chỉ một nền tảng thì bỏ được gần nửa khối lượng giai đoạn 2 và 5.
3. **Máy in**: tất cả cửa hàng dùng cùng model và khổ tem 50×30 mm, hay nhiều loại?
4. **WhatsApp**: chọn một trong ba lựa chọn ở trên.
5. **MDM**: công ty đã có hệ thống quản lý thiết bị Android chưa?
6. **Quy mô**: bao nhiêu cửa hàng, bao nhiêu máy in mỗi cửa hàng? Quyết định mức đầu tư cho giai đoạn 4.
7. **Khi bridge hỏng**: cửa hàng in tem bằng cách nào? Cần có đường lui trước khi thí điểm.

## Rủi ro chính

- **Máy in không báo trạng thái**: nếu model này không trả lời lệnh hỏi trạng thái qua mạng, không thể biết chắc tem đã ra giấy. Khi đó giai đoạn 1 chỉ phát hiện được lỗi kết nối, và cần quy trình để nhân viên báo tem thiếu.
- **Android bị hệ thống tắt nền**: máy của một số hãng tắt app chạy nền dù có foreground service. Chỉ biết được khi thử trên đúng model sẽ dùng, để qua đêm.
- **Wi-Fi cửa hàng**: bridge Android và máy in phải cùng mạng LAN; mạng tách khách/nội bộ có thể chặn cổng 9100.
- **In trùng khi tự thử lại**: xem quy tắc ở giai đoạn 1, mục 2. Đây là lỗi nhân viên nhìn thấy ngay và mất lòng tin nhanh nhất.
