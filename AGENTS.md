# Hướng dẫn cho coding agent

Đọc [README.md](README.md) để biết cách chạy, và [SKILL.md](SKILL.md) cho nguyên tắc viết code.

## Cấu trúc

- `server/crates/domain`: quy tắc nghiệp vụ thuần. Không I/O, không framework, không tự đọc giờ hệ thống
  (nhận `now` qua tham số). Mọi điều kiện được phép/không được phép nằm ở đây và có unit test.
- `server/crates/api`: HTTP, SQL, email. Chia theo tính năng (`auth/`, `listings/`), không chia theo tầng.
  Handler tải dữ liệu, gọi domain, ghi lại trong một transaction. Không thêm repository trait khi chỉ có
  một cách triển khai.
- `web/src/features`: màn hình theo tính năng. `components/ui` do CLI của shadcn sinh, chỉ sửa khi cần đổi
  kích thước hoặc kiểu dáng chung.

## Quy tắc server

- Người thực hiện lấy từ extractor `AuthUser`, không bao giờ từ body.
- Thao tác thay đổi số chỗ của kèo phải bắt đầu bằng `store::lock` để chạy lần lượt.
- Lỗi trả về là `ApiError`; `code` ổn định cho client, `detail` là tiếng Việt cho người dùng. Lỗi hệ thống chỉ
  vào log.
- Dùng macro `query!` để SQL được kiểm tra lúc biên dịch. Đổi SQL xong chạy
  `cd server/crates/api && cargo sqlx prepare -- --all-targets` và commit `.sqlx`
  (cài bằng `cargo install sqlx-cli --no-default-features --features postgres,rustls`).
- Hạn chót và giờ chơi phải đúng ngay cả khi worker (`worker.rs`) chưa chạy: API tự tính trạng thái hiệu lực.
- Liên hệ chỉ trả về khi kèo confirmed hoặc completed và người xem ở trong trận.
- Migration đã phát hành thì không sửa, chỉ thêm file mới.
- Không log mật khẩu, mã xác minh, token hoặc nội dung email.

## Quy tắc web

- Kiểu dữ liệu API sinh từ server. Đổi API xong chạy
  `cd server && cargo run -- openapi > ../web/openapi.json && cd ../web && npm run gen:api`.
- Dữ liệu từ server nằm trong TanStack Query, bộ lọc nằm trên URL, Zustand chỉ giữ phiên đăng nhập.
- Giờ luôn nhập và hiển thị theo Asia/Ho_Chi_Minh, không theo múi giờ của máy.
- Đổi giao diện hoặc luồng xong chạy `npm run e2e`; bộ này dùng database và cổng riêng.
- Access token chỉ ở trong bộ nhớ, không ghi vào localStorage.
- Server là nơi kiểm tra dữ liệu; form đưa lỗi về đúng ô bằng `showErrors`.

## Thiết kế

- Ý tưởng: biển hiệu kẻ tay Việt Nam. Vàng là mảng màu lớn, coban cho chữ và nút, đỏ là điểm nhấn.
  Màu luôn lấy từ token trong `web/src/index.css`, đã có cả bản sáng và tối.
- Phudu (`display`) chỉ dùng cho tiêu đề và giờ chơi từ 20px trở lên, vì dấu tiếng Việt khó đọc ở cỡ nhỏ.
  Mọi chữ khác dùng Be Vietnam Pro.
- Áo đấu biểu thị người: áo đặc là có người, áo nét đứt là còn trống. Không dùng cho việc khác.
- Vùng chạm tối thiểu 44px, có trạng thái tải, rỗng và lỗi, không tràn ngang ở 360px. Sửa giao diện xong phải
  chụp màn hình để xem ở điện thoại, máy tính và chế độ tối.
