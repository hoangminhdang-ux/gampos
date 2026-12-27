# GAMPOS Cashier — app iPad / Android

Vỏ app (Capacitor): bên trong chạy trang Cashier trên `https://<mã quán>.gampos.com/#cashier`. Sửa web là app theo, không cần build lại.
Phần native: in bill qua Wi‑Fi (plugin `NetPrint`, TCP cổng 9100), giữ màn hình sáng, toàn màn hình.

## Lần đầu mở app
Nhập **mã quán** (vd `gc`), **mã kết nối máy in** (Admin › Thiết lập › Cửa hàng › Nối máy in — cùng mã dùng cho GAM Print trên Windows), **IP máy in bill** (và máy in tem nếu có). Bấm **In thử** để kiểm tra. Để trống mã kết nối nếu quán in bằng máy khác.
App làm đúng việc của GAM Print: hỏi cloud lệnh in mỗi 3 giây, gửi thẳng tới máy in trong Wi‑Fi quán. Muốn đổi cài đặt: mở app, bấm **Cài đặt app** trong 1 giây đầu.

## Build Android (APK)
- Cách 1: Android Studio → Open `app/android` → Build › Build APK. File ở `android/app/build/outputs/apk/`.
- Cách 2: GitHub Actions `Android APK` (file `.github/workflows/android.yml` ở gốc repo), tải ở Artifacts. Có 4 secret keystore thì ra bản release ký sẵn cho Google Play.

## Build iPad (IPA)
- Cách 1: trên Mac: `npm install && npx cap sync ios && npx cap open ios` → Xcode: chọn Team, Product › Archive → Distribute (TestFlight / App Store).
- Cách 2: GitHub Actions `iOS IPA` với 4 secret Apple (certificate .p12, mật khẩu, provisioning profile, Team ID) — không cần Mac.
Bundle id: `com.gampos.cashier`. Tạo App ID + app trên App Store Connect trước, chọn Bundle ID này.

## Sửa gì thì build lại?
Chỉ khi đổi file trong `app/` (icon, plugin in, quyền). Mọi thứ khác (menu, giỏ, khuyến mãi, bill…) nằm trên web.
