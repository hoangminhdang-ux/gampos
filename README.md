# GAMPOS

Cloud POS cho quán cà phê — gampos.com. Chạy trên Cloudflare Workers + D1.

| Thư mục | Là gì | Chạy ở |
|---|---|---|
| `gam-pos/` | App chính: Cashier, Kitchen, Admin, API, migrations D1, app iPad/Android (`app/`), GAM Print Windows (`windows/`) | `<quán>.gampos.com` |
| `gam-web/` | Trang khách của GAM Coffee | gamcoffee.com |
| `gampos-web/` | Landing + đăng ký tenant | gampos.com |
| `meetatcafe/` | Đặt phòng họp tại quán | meetatcafe.com |
| `print-bridge/` | Print Bridge: nhận job in từ GAMPOS và gửi tới máy in tem/bill. Bản Windows (`windows/`, C#), Android (`android/`, Kotlin), bản thử Node.js (`bridge/`) và GAMPOS giả để test (`mock-gampos/`). Xem `print-bridge/docs/` | Máy tại quán |
| `min.mjs` | Gom `gam-pos/public` → bundle + `src/main.js` → `worker.js` để deploy | |

Deploy: xem `gam-pos/deploy/live-setup.sql` (nhật ký từng bản, migration đã chạy). Schema D1 sinh từ `gam-pos/migrations` bằng `python3 hub/schema.py` — không sửa tay `src/schema.js`.
Bí mật (GAM_SECRET, PIN, API key…) không nằm trong repo: đặt bằng `wrangler secret` hoặc trong Admin.
