# Matching Sports

Tìm kèo thể thao còn chỗ, hoặc tạo kèo và duyệt người xin vào.

| Phần | Công nghệ |
| --- | --- |
| `server/` | Rust, Axum, Tokio, SQLx, PostgreSQL 18 (image có sẵn PostGIS) |
| `web/` | React, TypeScript, Vite, Tailwind CSS, shadcn/ui, React Router, TanStack Query, Zustand |

## Chạy trên máy

Cần Docker, Rust 1.100 trở lên và Node 22.18 trở lên.

```bash
docker compose up -d --wait            # PostgreSQL và hộp thư giả
cd server && cp .env.example .env && cargo run   # API: http://127.0.0.1:8080
cd web && npm install && npm run dev   # Web: http://localhost:5173 (terminal khác)
node scripts/seed-demo.mjs             # Tùy chọn: dữ liệu mẫu
```

Email hệ thống gửi hiện ở http://localhost:8025. Sau khi tạo dữ liệu mẫu, đăng nhập bằng
`demo1@example.com` / `mat-khau-demo`.

## Đã có

- Tìm kèo trên bản đồ và danh sách: vị trí và bán kính, môn, ngày, trình độ, giới tính.
- Kèo vãng lai: tạo, sửa, xin vào, nhận, từ chối, rút, xác nhận (kể cả khi thiếu người), hủy có lý do, báo không tới
  được, hoàn tất, tự hết hạn. Liên hệ chỉ hiện với người trong trận sau khi chủ kèo xác nhận.
- Thông báo trong ứng dụng, email cho việc gấp, theo dõi kèo theo tiêu chí.
- Tài khoản: đăng ký, đăng nhập, quên mật khẩu, đổi tên hiển thị.
- Quản trị: khóa tài khoản, hủy kèo, nhật ký. Cấp quyền: `cd server && cargo run -- grant-admin <email>`.

Đặc tả ở [docs/product/spec.md](docs/product/spec.md), thiết kế ở [docs/design](docs/design).

## Chưa có

Đội và kèo đội gặp đội, hồ sơ môn chơi, đăng nhập Google, phân quyền theo vai trò, thông báo hàng loạt, báo cáo vi phạm,
xóa tài khoản. Thứ tự đề xuất ở [docs/product/backlog.md](docs/product/backlog.md).

## Kiểm tra

```bash
cd server && cargo fmt --check && cargo clippy --all-targets -- -D warnings && cargo test
cd web && npm run lint && npm test && npm run build
cd web && npm run e2e                  # cần Docker và server/target/debug/api đã build
python3 docs/security/pentest.py       # thử tấn công bản chạy riêng trên máy
```

`cargo test` tạo một database riêng cho mỗi test, không chạm dữ liệu đang phát triển.

## Triển khai

`docker build -t matching-sports .` tạo một image phục vụ cả API và web trên cổng 8080. Các biến môi
trường xem [server/.env.example](server/.env.example). Khi chạy thật:

- Đặt sau reverse proxy HTTPS và giữ `COOKIE_SECURE=true`.
- Đặt `PUBLIC_URL` là địa chỉ web công khai, dùng cho đường dẫn trong email. Bắt buộc khi `COOKIE_SECURE=true`.
- `JWT_SECRET` và `CODE_PEPPER` phải là chuỗi ngẫu nhiên riêng, ít nhất 32 byte.
- Chỉ bật `TRUST_PROXY=true` khi proxy **ghi đè** `X-Forwarded-For`; nếu proxy chỉ nối thêm, client có thể
  giả IP để né giới hạn tần suất.
- Server tự chạy migration khi khởi động.

### Trước khi mở công khai

- Đặt `REQUIRE_EMAIL_VERIFICATION=true`. Đang tắt trong `.env.example`, nên ai cũng đăng ký được bằng email của người
  khác. Nếu đã từng chạy khi tắt thì thu hồi phiên của tài khoản chưa xác minh bằng câu SQL ở mục SEC-17 trong
  [docs/security/report.md](docs/security/report.md).
- Dùng SMTP thật, và chỉ cấp quyền quản trị cho tài khoản đã xác minh email.
- Xem các lỗi còn mở trong báo cáo bảo mật. Cân nhắc báo cáo vi phạm, xóa tài khoản và trang chính sách riêng tư.
