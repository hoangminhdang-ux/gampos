# GAM POS trên Cloudflare

Workers (máy chủ, `src/main.js` và `src/index.js`) + D1 (dữ liệu) + giao diện tĩnh (`public/`). Không cần server, không cần Docker.

## Đang chạy ở đâu
https://gc.gampos.com (địa chỉ cũ gamcoffee.gampos.com tự chuyển sang), app Workers `gam-pos`, database D1 `gam-pos`, tài khoản Cloudflare chứa `gamcoffee.com`. Database đã có bảng và menu (migration 0001 đến 0012 đã chạy), `wrangler.jsonc` đã trỏ đúng.

Một mã bí mật đặt trong Cloudflare, mục Settings của app `gam-pos`, phần Variables and Secrets, loại Secret:
- `GAM_SECRET`: từ 32 ký tự, không ai phải nhập lại.

Cất mã này vào nơi quản lý mật khẩu. **Mất hoặc đổi `GAM_SECRET` thì mọi PIN đều hỏng.**

## Cập nhật
Cần Node.js 22 trở lên. Lần đầu chạy `npm install` và `npx wrangler login`. Sửa code rồi `npm run deploy`. Có file mới trong `migrations/` thì chạy `npm run db` trước.

## Backup
- D1 Time Travel khôi phục về một thời điểm cũ: 7 ngày với gói Free, 30 ngày với gói Paid. Lệnh: `npx wrangler d1 time-travel restore gam-pos --timestamp=<thời điểm>`
- Mỗi tuần nên chạy `npm run backup` và cất file ra ngoài Cloudflare.
- Report có nút tải đơn ra CSV.

## Giới hạn gói Free
100.000 request mỗi ngày. Máy in hỏi cloud 5 giây một lần là khoảng 17.000, tablet khoảng 6.000. **Đừng đặt chu kỳ máy in 1 giây** (hơn 86.000). Vượt giới hạn thì đơn vẫn lưu trên tablet và gửi sau, nhưng nên lên gói trả phí khi chạy thật nhiều quán.

## Xử lý sự cố
- Mất tablet: đổi PIN của tài khoản Cashier đang dùng trên đó (Admin › Nhân viên › Mã PIN). Đổi PIN là máy cũ bị đăng xuất.
- Chủ quán quên PIN: `npx wrangler d1 execute gam-pos --remote --command "DELETE FROM users"` rồi mở Admin tạo lại chủ quán và nhân viên. Đơn cũ không mất, nhưng lịch và chấm công cũ sẽ không còn gắn với nhân viên mới, nên tải bảng lương ra trước. Trước đó phải chắc tablet không còn đơn chờ gửi.

Thử trên máy: chép `dev.vars.example` thành `.dev.vars`, `npm run dev`, mở http://localhost:8787
