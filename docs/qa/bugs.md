# Lỗi đã xác nhận

Bản kiểm tra: commit `2352554`, chạy trên bản chụp riêng (`git archive`), không lẫn file đang sửa. Mức độ: **cao** là lộ
thông tin, mất dữ liệu, vượt quyền; **vừa** là chặn hoặc gây hiểu sai một việc chính; **thấp** là còn lại.
Mỗi lỗi có ca hồi quy trong `web/e2e` được đánh dấu `test.fail(..., 'QA-xx')`, trừ khi ghi khác.

Không ghi ở đây vì đã biết và đang sửa: liên hệ mở ngay khi được nhận, không xin lại được sau khi bị từ chối.

| Mã | Mức | Tóm tắt | Phụ trách | Trạng thái |
|---|---|---|---|---|
| QA-01 | Cao | Người đăng nhập sau thấy "Kèo của tôi" của người trước | Frontend | Đã giao |
| QA-02 | Vừa | Chọn giờ đã qua: không báo sai ở đâu | Frontend | Mở |
| QA-03 | Vừa | Đăng xuất lúc mất mạng: báo như đã thoát nhưng phiên còn sống | Frontend | Mở |
| QA-04 | Vừa | Ký tự NUL và ngày cực trị làm API trả 500 | Backend | Mở |
| QA-05 | Vừa | Link dài trong ghi chú làm trang kèo tràn ngang ở 360px | Frontend | Mở |
| QA-06 | Vừa | Hết phiên khi đang nhập kèo thì mất hết nội dung | Frontend | Mở |
| QA-07 | Thấp | Giờ chơi đổi theo múi giờ của máy | Frontend, BA chốt | Mở |
| QA-08 | Thấp | Duyệt bằng bàn phím thì mất focus | Frontend | Mở |
| QA-09 | Thấp | Lỗi 405 và 413 không đúng định dạng Problem | Backend | Mở |
| QA-10 | Thấp | Trang ngoài phạm vi báo "Chưa có kèo nào đang mở" | Frontend | Mở |
| QA-11 | Thấp | "Kèo của tôi" cắt ở 50 kèo mà không báo | Backend | Mở |
| QA-12 | Thấp | Tên hiển thị toàn ký tự vô hình được chấp nhận | Backend | Mở |
| QA-13 | Thấp | Trang 404 không có tiêu đề cấp 1; logo cao 28px | Designer | Mở |

## QA-01 (cao): lộ dữ liệu giữa hai tài khoản trên cùng tab

1. A đăng nhập, mở "Kèo của tôi".
2. Phiên của A chấm dứt mà không bấm Đăng xuất (đổi mật khẩu ở máy khác, phiên bị thu hồi). Thao tác kế tiếp nhận 401,
   web về trạng thái khách.
3. B đăng nhập ở tab đó rồi mở "Kèo của tôi".

- **Mong đợi:** chỉ thấy dữ liệu của B.
- **Thực tế:** thấy kèo của A dưới tên B. Dữ liệu dưới 30 giây tuổi còn nguyên sau 3 giây; cũ hơn thì hiện tới khi tải xong.
- **Nguyên nhân:** `clearSession()` không xóa cache, khóa `['listings','mine']` không gồm người dùng. Liên hệ không bị lộ
  qua đường này vì khóa trang chi tiết có id người xem.

## QA-02 (vừa): lỗi giờ chơi bị nuốt

Tạo kèo, điền đủ, chọn ngày 01/01/2020, bấm "Đăng kèo".

- **Mong đợi:** lỗi hiện ở ô ngày hoặc giờ và ô đó được focus.
- **Thực tế:** chỉ có "Vui lòng kiểm tra lại thông tin đã nhập." Nếu có thêm ô khác sai thì lỗi giờ không hiện gì cả.
- **Nguyên nhân:** server trả lỗi ở `startsAt`, form có ô `date` và `time`; `showErrors` bỏ qua tên lạ. `levelMin` cũng vậy,
  và `cutoff`, tọa độ sẽ gặp lại nếu tên ô khác tên trường.

## QA-03 (vừa): đăng xuất giả khi mất mạng

Đăng nhập, chặn `POST /api/auth/logout`, bấm Đăng xuất.

- **Mong đợi:** báo chưa đăng xuất được để thử lại.
- **Thực tế:** giao diện thành khách, không có thông báo. Cookie còn nguyên và `POST /api/auth/refresh` vẫn trả 200.
  Phiên còn hiệu lực tới 30 ngày trên máy dùng chung.

## QA-04 (vừa): dữ liệu lạ gây lỗi 500

- `GET /api/listings?q=%00`, `?sport=%00`: 500.
- `\u0000` trong tiêu đề kèo, tên hiển thị, lời nhắn: 500.
- `GET /api/listings?to=-100000-01-01T00:00:00Z`: 500 (`timestamp out of range`).
- **Mong đợi:** 400 hoặc 422. Khách chưa đăng nhập cũng gọi được, mỗi lần ghi một dòng lỗi hệ thống.

Lỗi còn trong binary API đang viết lúc 22:53 ngày 24/12.

## QA-05 (vừa): tràn ngang ở 360px

Ghi chú chứa link Google Maps dài, mở trang kèo ở 360px: trang rộng hơn màn hình 371px. Chữ dài liền trong các ô khác (sân,
liên hệ) cũng vậy. `break-words` không thu được độ rộng tối thiểu của cột lưới; cần cột `minmax(0, 1fr)`.

## QA-06 (vừa): mất nội dung đang nhập

Đang nhập kèo thì phiên hết hạn; bấm "Đăng kèo" thì bị đưa về trang đăng nhập và form mất hết. Trái X-07.
Chưa có ca tự động.

## QA-07 (thấp): múi giờ

Kèo 12:00 UTC (19:00 ở Việt Nam) hiện 04:00 trên máy đặt giờ Los Angeles, không ghi múi giờ; form tạo kèo cũng hiểu giờ theo
máy. Spec chỉ quy định giờ do server viết (X-08), nên BA cần chốt. Đề nghị luôn dùng giờ Việt Nam vì sân ở Việt Nam.

## QA-08 (thấp): mất focus sau khi duyệt

Focus nút "Nhận", nhấn Enter: nút biến mất, focus rơi về `body`, người dùng bàn phím phải đi lại từ đầu trang. Nên đưa focus
tới dòng vừa duyệt hoặc yêu cầu kế tiếp.

## QA-09 (thấp): lỗi không theo Problem

`PUT /api/listings` trả 405 thân rỗng. Body trên 64KB trả 413 `text/plain`. Các lỗi khác đều là `application/problem+json`.

## QA-10 đến QA-13 (thấp), chưa có ca tự động

- **QA-10:** `/?page=999` báo "Chưa có kèo nào đang mở" dù có kèo. `/?page=1.5`, `/?level=1.5` và `/listings/abc` hiện "Dữ liệu
  gửi lên không đúng định dạng" kèm nút "Thử lại" không giúp được gì.
- **QA-11:** tạo 60 kèo, `GET /api/me/listings` trả 50, không có tổng số hay phân trang.
- **QA-12:** đăng ký với tên gồm ba ký tự `U+200B` trả 204; tên hiện ra trống.
- **QA-13:** axe báo thiếu `h1` ở trang không tìm thấy. Vùng chạm logo cao 28px, dưới mức 44px của dự án.

## Quan sát chuyển cho agent bảo mật

Không tự xếp là lỗi, cần đánh giá:

- 5 lần gõ sai mật khẩu khóa tài khoản 15 phút cả với mật khẩu đúng, nên người ngoài khóa được tài khoản người khác.
  Mã `ACCOUNT_LOCKED` chỉ xuất hiện với email có thật.
- Tạo 60 kèo liên tiếp từ một tài khoản đều thành công: ngoài `/api/auth` chưa có giới hạn tần suất.
- Phản hồi API không có `X-Content-Type-Options`, CSP hay `X-Frame-Options`.
