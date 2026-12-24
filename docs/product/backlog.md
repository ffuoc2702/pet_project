# Tính năng đề xuất ngoài bảy giai đoạn

Giá trị và công sức là ước lượng tương đối của BA: công sức S là vài trường hoặc một
màn hình nhỏ, M là một tính năng có bảng và quy tắc riêng, L là một mảng mới. Lý do dựa trên [market.md](market.md).

## Đã vào MVP

Quy tắc chính thức nằm trong [spec.md](spec.md).

| Mã | Tính năng | Tiêu chí |
|---|---|---|
| B-01 | Nhắc chủ kèo trước cutoff | N-12 |
| B-03 (một phần) | Nút chia sẻ kèo | C-01 đến C-03 |
| B-04 | Phí nữ và kiểu tính phí | L-48, L-49, L-52, L-53 |
| B-05 | Giới tính cần tìm | L-50, L-52, L-53, M-22 |
| B-06 | Loại cầu, đã đặt sân | L-51 đến L-53 |
| B-10 | Email cho việc gấp | N-14 đến N-16 |

## Đã bỏ hoặc thay thế

| Mã | Đề xuất ban đầu | Kết quả |
|---|---|---|
| B-02 | Tự hoàn tất trận sau 24 giờ | Bỏ. Thay bằng nhắc chủ kèo hoàn tất (N-13) |
| B-13 | Đội trưởng đội khách hủy trận đã xác nhận | Bỏ. Thay bằng đội khách báo không tới (V-10), sau MVP |

## Ưu tiên ngay sau MVP

Trang mở công khai thì nên có B-08 và B-09 trước.

| Mã | Tính năng | Giá trị | Công sức | Cần thêm |
|---|---|---|---|---|
| B-03 | Ảnh và tiêu đề xem trước khi dán đường dẫn vào Zalo/Facebook | Cao | S | Thẻ Open Graph do server trả cho `/listings/{id}` |
| B-07 | Đánh dấu vắng mặt và số liệu đi đúng hẹn | Cao | M | `join_requests.no_show_at`, `no_show_disputed_at`; `POST .../requests/{id}/no-show`, `.../dispute` |
| B-08 | Báo cáo kèo và người dùng | Cao | M | Bảng `reports`; `POST /api/reports`; `/api/admin/reports`; quyền `reports.manage` |
| B-09 | Xóa tài khoản, chính sách riêng tư, điều khoản | Cao | M | `DELETE /api/me`; `users.deleted_at`, `terms_accepted_at` |

### Quy tắc đề nghị

- **B-03:** server trả sẵn thẻ trong HTML, chữ người dùng nhập được escape. Kèo đã đóng trả thẻ chung, không lộ tiêu đề.
- **B-07:** chủ kèo đánh dấu từ giờ chơi tới 24 giờ sau giờ kết thúc, chỉ với người còn trong trận confirmed/completed.
  Người bị đánh dấu được báo và có 24 giờ phản đối. Có phản đối thì không tính, quản trị viên xem được. Hồ sơ hiện "Đã chơi
  12 trận, vắng 1", chỉ khi có từ 3 trận. Báo không tới đúng cách tính riêng, không gọi là vắng.
- **B-08:** lý do chọn sẵn: lừa đảo, thông tin sai, quấy rối, spam, khác. Mỗi người một báo cáo cho một đối tượng. Người
  bị báo cáo không biết ai báo.
- **B-09:** hủy kèo sắp tới, rút khỏi trận, chuyển quyền đội trước khi xóa. Lịch sử trận giữ lại với tên "Người chơi đã xóa".
  Lời văn chính sách cần người có chuyên môn pháp lý duyệt.

## Để xem xét sau

| Mã | Tính năng | Giá trị | Công sức | Ghi chú |
|---|---|---|---|---|
| B-11 | Đăng lại kèo cũ, điền sẵn form | Cao | S | Giải quyết phần lớn nhu cầu kèo lặp |
| B-12 | Mô tả từng mức trình độ theo môn | Cao | S | Cần người chơi giỏi từng môn viết |
| B-14 | Người trong trận thấy tên nhau | Vừa | S | Sau khi confirmed |
| B-15 | Nhắc khi tiêu đề, ghi chú có số điện thoại | Vừa | S | Chỉ nhắc, không chặn; nếu không, số bị lộ cho khách |
| B-16 | Rủ thêm bạn: một yêu cầu nhiều chỗ | Cao | M | `party_size` 1–4; ảnh hưởng mọi quy tắc đếm chỗ |
| B-17 | Danh sách chờ tự đẩy lên khi có người rút | Vừa | M | Hiện chủ kèo duyệt pending bằng tay là đủ |
| B-18 | Thêm vào lịch (.ics) | Vừa | S | |
| B-19 | Người chơi quen, mời lại | Vừa | M | |
| B-20 | Kèo cố định hằng tuần | Cao | L | Xem dữ liệu dùng B-11 trước |
| B-21 | Đánh giá sau trận | Vừa | M | Dễ bị trả đũa; đợi có đủ trận và B-07 chạy ổn |
| B-22 | Danh bạ sân tự xây từ kèo đã đăng | Vừa | L | Bù phần thiếu của dữ liệu bản đồ mở |

## Cần tài khoản ngoài, chi phí hoặc quyết định của chủ dự án

| Mã | Tính năng | Cần gì |
|---|---|---|
| B-23 | Thông báo đẩy trên web | Không mất phí dịch vụ, chỉ cần khóa VAPID. Trên iPhone người dùng phải thêm trang vào màn hình chính. Ứng viên tốt nhất để đưa vào lại trong nhóm này |
| B-24 | Thông báo và đăng nhập Zalo | Tài khoản Zalo doanh nghiệp, mẫu tin được duyệt, phí theo tin |
| B-25 | Xác thực số điện thoại (đã chốt chưa làm) | Nhà cung cấp SMS, phí theo tin. Có thể bắt buộc theo Nghị định 147/2024, tùy ý kiến luật sư |
| B-26 | Đặt cọc, thanh toán | Pháp nhân, cổng thanh toán, quy trình hoàn tiền và khiếu nại. Không nên làm sớm |
| B-27 | Đặt sân | Thỏa thuận với từng chủ sân |
| B-28 | Chat trong trận | Không mất phí, nhưng cần kiểm duyệt. Người chơi đã có Zalo; liên hệ mở sau xác nhận là đủ cho bản đầu |

## Trong nhóm "để ngoài" trước đây

Đề nghị đưa lại: thông báo đẩy web (B-23, sau bản đầu). Giữ ngoài: chat, thanh toán, SMS, đánh giá, kèo lặp tự động. Thay cho
đánh giá là số liệu đi đúng hẹn (B-07, đang hoãn), thay cho kèo lặp là đăng lại kèo cũ (B-11).
