# Matching Sports

Tìm kèo thể thao còn chỗ, hoặc tạo kèo và duyệt người xin vào.

| Phần | Công nghệ |
| --- | --- |
| `server/` | Rust, Axum, Tokio, SQLx, PostgreSQL 18 (image có sẵn PostGIS) |
| `web/` | React, TypeScript, Vite, Tailwind CSS, shadcn/ui, React Router, TanStack Query, Zustand |

## Chạy trên máy

Cần Docker, Rust 1.100 trở lên và Node 22.12 trở lên.

```bash
docker compose up -d --wait            # PostgreSQL và hộp thư giả
cd server && cp .env.example .env && cargo run   # API: http://127.0.0.1:8080
cd web && npm install && npm run dev   # Web: http://localhost:5173 (terminal khác)
node scripts/seed-demo.mjs             # Tùy chọn: dữ liệu mẫu
```

Email hệ thống gửi hiện ở http://localhost:8025. Sau khi tạo dữ liệu mẫu, đăng nhập bằng
`demo1@example.com` / `mat-khau-demo`.

## Đã có

- Tài khoản: đăng ký, xác minh email bằng mã, đăng nhập, quên mật khẩu, đăng xuất.
- Kèo: tìm theo môn, ngày, trình độ, địa điểm; tạo, hủy; xin vào, duyệt, từ chối, rút.
- Thông tin liên hệ chỉ hiện với người đã được nhận.

## Chưa có

Đội và kèo đội gặp đội, tìm theo bán kính, thông báo, theo dõi kèo, hồ sơ cá nhân, đăng nhập Google,
quản trị và phân quyền. Bản .NET trước đây có các phần này; quy tắc nghiệp vụ của nó vẫn đọc được
trong lịch sử git tại commit `bddf299`, thư mục `docs/`.

## Kiểm tra

```bash
cd server && cargo fmt --check && cargo clippy --all-targets -- -D warnings && cargo test
cd web && npm run lint && npm test && npm run build
cd web && npm run e2e                  # cần Docker và server đang chạy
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
