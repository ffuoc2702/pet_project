# Nghiệm thu MVP

Kiểm đêm 24/12/2026 trên thư mục làm việc sau `78bdf0a`, gồm bản giao diện cuối của Designer. Tiêu chí lấy từ
[spec](../product/spec.md), lỗi còn mở ở [bugs.md](bugs.md).

Trong 121 mã: **109 đạt, 7 đạt một phần, 5 chưa kiểm**. Không có lỗi chặn luồng chính.

Sau lượt này, QA-15, QA-16 và QA-17 đã được sửa; bộ e2e có 63 ca. Ca đăng xuất từng hỏng lúc có lúc không đạt 25/25 khi chạy lặp.
Các ca đánh dấu **S** nằm trong 95 test server, điều phối đã tự chạy lại và đều đạt.

Nguồn bằng chứng:

- **E**: ca trong `web/e2e`, tester đã chạy và đạt.
- **T**: tester chạy thử một lần bằng script hoặc xem ảnh chụp, không có ca hồi quy.
- **S**: test của server hoặc domain. Tester chỉ đọc nội dung, không tự chạy; kết quả chạy do Backend báo.
- **U**: unit test của web, tester đã chạy.

## Chưa đạt, đạt một phần, chưa kiểm

| Mã | Kết quả | Lý do |
|---|---|---|
| M-20 | Một phần | Có đủ nhãn khi nhìn xa; phóng gần ở Trường Sa có khung chỉ có tên đảo hoặc không có nhãn (QA-14) |
| A-05 | Một phần | Kèo rời danh sách và không nhận yêu cầu (S). Hộp thoại khóa không liệt kê kèo sắp tới mà chỉ dẫn sang nút "Xem kèo" |
| X-07 | Một phần | Câu lỗi hiện và dữ liệu tải lại (E). Chưa thử việc giữ chữ đang nhập khi gặp 409; mới thử khi hết phiên |
| M-19 | Một phần | Chọn sân bằng bàn phím đạt (E). Chưa đối chiếu ghim với danh sách bằng trình đọc màn hình |
| L-05 | Một phần | API từ chối đổi thể thức (S). Chưa xem phần chỉ đọc trên form sửa |
| L-45 | Một phần | Đúng với chủ kèo, người đã nhận, người đang chờ (E, S). Chưa thử người đã rút hoặc bị từ chối |
| L-52 | Một phần | Sửa và xóa phí nữ đạt (S). Chưa thử sửa giới tính, loại cầu, đã đặt sân |
| L-30 | Chưa kiểm | Hủy và hoàn tất trận đã xác nhận khi không còn ai |
| L-43, L-44, L-53 | Chưa kiểm | Mới diễn tập trên bản nháp của migration 0002, chưa lặp lại với bản đã commit |
| N-06 | Chưa kiểm | Thông báo tới ngay sau lúc bấm "Đọc tất cả" |

## Quy ước chung

| Mã | Kết quả | Bằng chứng |
|---|---|---|
| X-01 | Đạt | S `open_expires_at_cutoff_and_matched_at_start`, `completion_waits_for_the_match_to_end` |
| X-02 | Đạt | S `deadlines_apply_without_the_worker` |
| X-03 | Đạt | E `listings.api` (danh tính trong body bị bỏ qua) |
| X-04 | Đạt | E `listings.api` |
| X-05 | Đạt | S `each_step_notifies_…`, `cancelling_and_editing_…`: thao tác lỗi không sinh thông báo |
| X-06 | Đạt | E bấm đúp nút đăng; S `double_clicked_request_is_stored_once` |
| X-07 | Một phần | Xem bảng trên |
| X-08 | Đạt | T nội dung thông báo; S `clock_uses_vietnam_time_and_weekday` |

## Bản đồ và tìm kiếm

| Mã | Kết quả | Bằng chứng |
|---|---|---|
| M-01 | Đạt | S `search_filters_and_hides_closed_listings`, `withdrawing_reopens_the_slot` |
| M-02, M-03, M-04 | Đạt | S `search_by_radius_sorts_by_distance` |
| M-05, M-06 | Đạt | T thử đúng mốc giờ, hai đầu khoảng trình độ |
| M-07 | Đạt | S (danh sách rỗng); U `filters.test` (đổi môn thì bỏ thể thức) |
| M-08 | Đạt | T 36 kèo cùng giờ, đi hết các trang: không trùng, không sót, khớp `total` |
| M-09 | Đạt | T xem trang tìm theo vị trí |
| M-10 | Đạt | U `format.test`; S `distance_switches_to_kilometres` |
| M-11 | Đạt | E `search` (cho phép, từ chối, ở nước ngoài, mở lại URL) |
| M-12 | Đạt | T tên sân, địa chỉ, bản đồ, đường dẫn "Chỉ đường" đúng tọa độ |
| M-13 | Đạt | E `search` (nền bản đồ lỗi); T tắt WebGL |
| M-14 | Đạt | E `main-flow`; S `draft_rejects_bad_times_levels_and_position` |
| M-15 | Đạt | E thả ghim; T câu hướng dẫn. Chữ khác spec, cùng ý |
| M-16 | Đạt | E `listing-pages`; T câu báo |
| M-17 | Đạt | E nhãn "Khu vực" nhập tự do, gợi ý phường |
| M-18 | Đạt | T gõ 1 ký tự không gọi server, gõ nhanh chỉ gọi một lần. Kết quả về trễ: chỉ đọc code |
| M-19, M-20 | Một phần | Xem bảng trên |
| M-21 | Đạt | T 72 ảnh bản đồ thật, từ xa tới gần ở hai quần đảo, sáng và tối; U `style.test` |
| M-22 | Đạt | S `search_by_radius_sorts_by_distance` (kèo tìm nữ bị loại khi lọc nam); U `filters.test` |

## Vòng đời kèo

| Mã | Kết quả | Bằng chứng |
|---|---|---|
| L-01 | Đạt | E `main-flow` |
| L-02 | Đạt | T đúng câu, đúng ô `cutoff` |
| L-03 | Đạt | E, T: 14, 15, 480, 481 phút; trình độ 0, 6, ngược |
| L-04, L-06 | Đạt | T, S `editing_is_partial_and_stops_once_someone_is_accepted` |
| L-05 | Một phần | Xem bảng trên |
| L-07 | Đạt | S `cancelling_and_editing_reach_everyone_involved` |
| L-08 | Đạt | T 300 và 301 ký tự; S yêu cầu đang chờ không giữ chỗ |
| L-09 | Đạt | T, S `only_host_decides_and_host_cannot_join` |
| L-10 | Đạt | S `double_clicked_request_is_stored_once` |
| L-11 | Đạt | S `rejected_player_can_ask_again`, `withdrawing_reopens_the_slot` |
| L-12 | Đạt | E `main-flow` |
| L-13 | Đạt | S `concurrent_accepts_never_overfill` |
| L-14, L-15 | Đạt | T kèo đủ người: không nhận thêm, vẫn từ chối được người đang chờ |
| L-16 | Đạt | S `reading_is_private_…` (kèo open) |
| L-17 | Đạt | S `withdrawing_reopens_the_slot` |
| L-18 | Đạt | S `rejected_player_can_ask_again` |
| L-19 | Đạt | E `main-flow` |
| L-20 | Đạt | E `main-flow` (chốt thiếu người) |
| L-21 | Đạt | S `host_can_close_a_matched_listing_after_a_late_withdrawal` |
| L-22 | Đạt | S `confirming_with_fewer_players_closes_the_rest` |
| L-23 | Đạt | T |
| L-24 | Đạt | E bấm qua hộp thoại; câu chữ đối chiếu trong code |
| L-25 | Đạt | E, S `contact_is_hidden_until_confirmed` |
| L-26, L-27, L-28 | Đạt | E `main-flow` (báo không tới); S `late_withdrawal_needs_a_reason_and_hides_contact` |
| L-29 | Đạt | E `main-flow` |
| L-30 | Chưa kiểm | |
| L-31 | Đạt | T |
| L-32 | Đạt | T 2, 3, 300, 301 ký tự và sau giờ chơi |
| L-33, L-34 | Đạt | E `main-flow` (hủy kèo); S `cancelling_closes_requests_…` |
| L-35 | Đạt | E `main-flow`; S `completion_waits_for_the_end_and_keeps_contact` |
| L-36 | Đạt | E nút "Hoàn tất trận"; S trận đã xác nhận không tự hết hạn |
| L-37 | Đạt | S `expiry_happens_once_even_with_two_workers`, `open_expires_at_cutoff_and_matched_at_start` |
| L-38 | Đạt | S `confirm_racing_with_withdraw_…`, `cancel_racing_with_accept_…` |
| L-39, L-40, L-41, L-42 | Đạt | T mỗi trạng thái một kèo, xem ở cả hai nhóm; E phân trang 61 kèo |
| L-43, L-44 | Chưa kiểm | Xem bảng trên |
| L-45 | Một phần | Xem bảng trên |
| L-46 | Đạt | E `main-flow`, `search`. Chữ khác spec, cùng ý |
| L-47 | Đạt | E kèo hết hạn trong lúc đang xem |
| L-48, L-49, L-50, L-51 | Đạt | T năm tổ hợp phí, giới tính, cầu, sân; U `format.test` |
| L-52 | Một phần | Xem bảng trên |
| L-53 | Chưa kiểm | Cùng migration với L-43 |

## Thông báo và email

| Mã | Kết quả | Bằng chứng |
|---|---|---|
| N-01, N-02 | Đạt | S `each_step_notifies_the_other_side_once_without_contact` |
| N-03 | Đạt | E bấm thông báo mở đúng kèo; kèo không xem được có trang riêng |
| N-04 | Đạt | E đọc một, đọc tất cả; T 120 thông báo: "99+", tải hết các trang. Tab khác cập nhật sau 30 giây: chỉ đọc code |
| N-05 | Đạt | S `reading_is_private_and_keeps_the_first_time` |
| N-06 | Chưa kiểm | |
| N-07 | Đạt | Đối chiếu trong code |
| N-08 | Đạt | E, S: không có liên hệ, email, lời nhắn |
| N-09 | Đạt | S `old_notifications_are_cleaned_up` |
| N-10, N-12, N-13 | Đạt | S `reminders_are_sent_once_at_the_right_time`, `host_is_reminded_only_with_someone_to_confirm` |
| N-11 | Đạt | S `failed_email_is_retried_until_the_limit`; điều kiện email đã xác minh đối chiếu trong code |
| N-14, N-15, N-16 | Đạt | S `each_step_…`, `stale_reminders_and_opted_out_people_get_no_email`; E công tắc ở `/account` |

## Theo dõi kèo

| Mã | Kết quả | Bằng chứng |
|---|---|---|
| W-01 | Đạt | E tạo từ trang tìm, điền sẵn bộ lọc; S `only_fitting_listings_are_announced` |
| W-02 | Đạt | S `watches_are_private_and_validated`, `dates_follow_the_vietnam_calendar` |
| W-03 | Đạt | S `active_watches_are_limited_even_in_parallel` |
| W-04 | Đạt | E kèo có sẵn và kèo mới; S `reopened_slot_is_announced_…` |
| W-05, W-09, W-11 | Đạt | S `one_listing_is_announced_once_whatever_happens_to_watches` |
| W-06 | Đạt | S `only_fitting_listings_are_announced`. Người từng rút hoặc bị từ chối: chỉ đọc SQL |
| W-07 | Đạt | E tạm dừng thì im, bật lại thì báo |
| W-08 | Đạt | E đặt lại ngày; S `expired_watch_returns_paused_after_editing` |
| W-10 | Đạt | S `watches_are_private_and_validated` |

## Chia sẻ và quản trị

| Mã | Kết quả | Bằng chứng |
|---|---|---|
| C-01 | Đạt | E `search`. Khay chia sẻ của thiết bị thật chưa thử |
| C-02 | Đạt | E `search` |
| C-03 | Đạt | E khách mở kèo đang nhận người |
| A-03 | Đạt | E `admin`; S `suspension_ends_sessions_at_once_and_pauses_listings` |
| A-05 | Một phần | Xem bảng trên |
| A-06 | Đạt | E `admin`; S `admin_cancels_even_a_running_match_without_seeing_contact` |
| A-14 | Đạt | E chạy lệnh thật: chạy lại không lỗi, email lạ thì thoát với mã lỗi |
| A-17 | Đạt | E 401, 403, gửi `isAdmin` không có tác dụng, menu không hiện; S gỡ cờ |
| A-18 | Đạt | E không có nút khóa chính mình, mở khóa rồi đăng nhập lại; S khóa hai lần |
| A-19 | Đạt | E tìm người và kèo; S `admin_finds_users_by_name_or_email` |
| A-20 | Đạt | E nhật ký có người, lý do, đối tượng; S không chứa liên hệ |

## Giao diện

- axe (WCAG A, AA) không báo lỗi ở 6 trang của khách và 11 trang của chủ kèo, quản trị; 360px và 1280px, sáng và tối
  (E `accessibility`). Bỏ qua một cảnh báo: chữ cái trang trí trên áo ở nút tài khoản.
- Không trang nào trong số đó tràn ngang. Còn một chỗ cắt chữ ở 360px: QA-15.
- Chưa thử: trình duyệt ngoài Chromium, máy điện thoại thật, trình đọc màn hình, phóng chữ 200%, chạy trên CI.
