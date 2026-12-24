# Kế hoạch kiểm thử MVP

Kết quả mong đợi lấy từ [spec](../product/spec.md) và quyết định D1–D9 của điều phối, không lấy từ code. Lỗi ghi ở
[bugs.md](bugs.md). Agent bảo mật lo pentest (phiên, injection, vượt giới hạn tần suất, phụ thuộc); tài liệu này lo chức năng,
quyền theo nghiệp vụ và khả năng tiếp cận.

Tầng kiểm: **D** unit test trong domain (Backend viết), **A** gọi API thật, **W** trình duyệt, **M** xem bằng mắt.

## Chạy

```bash
docker compose up -d --wait
cd server && cargo build        # nếu chưa có server/target/debug/api
cd web && npm run e2e           # hoặc: npm run e2e -- listings.api
```

Lệnh này tạo lại database `matching_qa`, bật API ở 18080, Photon giả ở 18081 và Vite ở 15173, rồi tự tắt. Không chạm database
`matching`, cổng 8080 và 5173. Email đi vào Mailpit chung, mỗi tài khoản một địa chỉ riêng.

| Biến | Dùng để |
|---|---|
| `E2E_API_BIN` | Kiểm một binary khác, ví dụ bản sao đã chốt |
| `E2E_API_PORT`, `E2E_WEB_PORT` | Đổi cổng; Photon giả dùng cổng API + 1 |
| `E2E_DATABASE` | Đổi database; tên phải bắt đầu bằng `matching_qa` vì bị xóa mỗi lần chạy |

Mặc định tắt xác minh email khi đăng ký. Chạy với xác minh: `REQUIRE_EMAIL_VERIFICATION=true npm run e2e -- session`.
Nền bản đồ và dịch vụ địa điểm là bản giả nên test không gọi mạng ngoài.
Trạng thái theo giờ được dựng bằng cách sửa mốc giờ trong `matching_qa`, không chờ thật.

## Ưu tiên

1. Liên hệ và dữ liệu riêng không ra ngoài đúng phạm vi.
2. Số chỗ đúng khi có tranh chấp.
3. Trạng thái theo giờ đúng khi worker chưa chạy.
4. Luồng chính trên điện thoại: tìm, xin, nhận, xác nhận, chơi, hoàn tất.

## Quyền xem (A)

Mỗi ô kiểm trên nội dung phản hồi API, không chỉ trên màn hình. "404" gồm cả việc không lộ tiêu đề.

| Người xem | open, matched | confirmed | completed | cancelled, expired |
|---|---|---|---|---|
| Khách, người lạ | Xem, không liên hệ | Xem, không liên hệ | 404 | 404 |
| Đang chờ, bị từ chối, đã rút | Xem, không liên hệ | Xem, không liên hệ | Xem, không liên hệ | Xem, không liên hệ |
| Đã nhận | Xem, **không liên hệ** | Có liên hệ | Có liên hệ | Không liên hệ |
| Đã báo không tới | Không liên hệ | Không liên hệ | Không liên hệ | Không liên hệ |
| Chủ kèo | Có | Có | Có | Có |
| Quản trị viên | Không liên hệ | Không liên hệ | Xem, không liên hệ | Xem, không liên hệ |

Kiểm thêm ở danh sách, "Kèo của tôi", tìm bằng `q`, nội dung chia sẻ, thông báo, email và nhật ký: không nơi nào có liên hệ
hay email người khác (C-02, N-08, N-16, A-20). Lý do hủy chỉ tới bên liên quan.

## Quy ước chung

| Ca | Tiêu chí | Tầng |
|---|---|---|
| Ngay trước, đúng, ngay sau cutoff, giờ chơi, giờ kết thúc | X-01 | D |
| Tắt hoặc chưa tới lượt worker: GET kèo, GET yêu cầu, danh sách, bộ đếm đều trả `expired`; mọi thao tác ghi 409 | X-02 | A |
| Gửi kèm `hostId`, `playerId`, `accepted`, `status` trong body: không tác dụng | X-03 | A |
| Mỗi thao tác ghi: khách 401, người lạ 403, sai trạng thái 409, dữ liệu sai 422 | X-04 | A |
| Thao tác bị từ chối: so dữ liệu và số thông báo trước, sau | X-05 | A |
| Gửi lặp từng thao tác, tuần tự và đồng thời | X-06 | A |
| 409 khi đang nhập: chữ còn nguyên, dữ liệu được tải lại | X-07 | W |
| Email gửi lúc 23:30 UTC ghi đúng ngày hôm sau theo giờ Việt Nam | X-08 | A |

## Giai đoạn 1: bản đồ và tìm kiếm

Dùng kèo tự tạo với tọa độ biết trước. Không dùng kèo dev cũ, vì tọa độ của chúng là giả.

| Ca | Tiêu chí | Tầng |
|---|---|---|
| Một kèo cho mỗi trạng thái: chỉ kèo open còn chỗ hiện ra | M-01 | A |
| Thiếu từng tham số trong ba; vĩ độ 91; bán kính 0, âm, 50000, 50001; NaN | M-02 | A |
| Kèo ngay trong và ngay ngoài bán kính; hai kèo cùng khoảng cách | M-03 | A |
| Không vị trí: khoảng cách null, theo giờ rồi id | M-04 | A |
| `from` và `to` trùng đúng giờ chơi; mức 1 và 5 ở hai biên; nhiều bộ lọc cùng lúc; thể thức khác môn | M-05 đến M-07 | A |
| 30 kèo cùng giờ, đi hết các trang: không trùng, không sót, khớp `total` | M-08 | A |
| Sắp theo khoảng cách có ghi ngày; `999 m`, `1,0 km`, `2,3 km` | M-09, M-10 | W |
| Từ chối quyền vị trí; URL chỉ có 3 số lẻ | M-11 | W |
| Chặn WebGL hoặc tile: danh sách vẫn dùng được | M-13 | W |
| Tạo kèo thiếu ghim, ghim ngoài Việt Nam, không tìm thấy sân, dịch vụ địa điểm lỗi | M-14 đến M-16 | A, W |
| Gõ nhanh, kết quả cũ về sau kết quả mới | M-18 | W |
| Chọn sân và đọc mọi kèo chỉ bằng bàn phím | M-19 | W |
| Hoàng Sa và Trường Sa ở mọi mức phóng, sáng và tối: đúng nhãn, không chữ Trung Quốc, không đường tranh chấp | M-20, M-21 | M |
| Lọc nam, nữ có cả kèo không giới hạn | M-22 | A |

## Giai đoạn 2: vòng đời kèo

### Chuyển trạng thái

Với mỗi trạng thái, thử **mọi** thao tác. Ô không ghi là phải trả 409 và không đổi gì.

| | open | matched trước cutoff | matched sau cutoff | confirmed | completed, cancelled, expired |
|---|---|---|---|---|---|
| Sửa | Khi chưa nhận ai | | | | |
| Xin vào | Được | | | | |
| Duyệt | Được | | | | |
| Từ chối | Được | Được | Được | | |
| Rút khi đang chờ | Được | Được | Được | | |
| Rút khi đã nhận | Trả chỗ | Trả chỗ, về open | Báo không tới, cần lý do | Báo không tới, cần lý do | |
| Xác nhận | Cần cờ chốt, đã nhận ≥ 1 | Được | Được; thiếu người thì cần cờ | | |
| Hủy, cần lý do | Được | Được | Được | Trước giờ chơi | |
| Hoàn tất | | | | Từ giờ kết thúc | |

| Ca | Tiêu chí | Tầng |
|---|---|---|
| Thời lượng 14, 15, 480, 481; trình độ 0, 1, 5, 6, ngược; cutoff bằng và sau giờ chơi | L-02, L-03 | A |
| Lỗi giờ, cutoff, tọa độ hiện đúng ô (hồi quy QA-02) | L-02, X-04 | W |
| Sửa khi đã có người, sau khi người đó rút, gửi kèm môn hoặc thể thức khác | L-04 đến L-07 | A |
| Bị từ chối rồi xin lại; đã rút rồi xin lại; báo không tới rồi xin lại (không được) | L-11, L-28 | A |
| Người đã nhận rút khi kèo matched: kèo về open và hiện lại trong danh sách | L-17 | A, W |
| Phí nữ, chia đều, giới tính, loại cầu, đã đặt sân: biên và cách hiển thị | Dữ liệu kèo | A, W |
| Hủy: thiếu lý do, 2, 3, 300, 301 ký tự; hủy hai lần không báo lại | L-32, L-33 | A |
| Quá giờ kết thúc nhiều ngày vẫn confirmed, không tự hoàn tất | L-36, D7 | A |
| Nhãn trạng thái, số chờ duyệt, thứ tự trong "Kèo của tôi" | L-39 đến L-42 | W |

### Chốt thiếu người và báo không tới

| Ca | Tiêu chí |
|---|---|
| Kèo 3 chỗ, nhận 1, chốt: còn 1 chỗ, confirmed, người chờ thành expired, liên hệ mở, tất cả cùng lúc | L-20 |
| Chốt khi chưa nhận ai; thiếu người mà không gửi cờ; đủ người mà gửi cờ | L-22, L-23 |
| Kèo open đúng cutoff thì không chốt được nữa | L-20, X-01 |
| matched, qua cutoff, một người báo không tới, chủ kèo chốt với phần còn lại; người cuối cùng báo thì không chốt được | L-21 |
| Báo không tới: thiếu lý do 422; số đã nhận giảm 1, trạng thái giữ nguyên, không tuyển lại | L-26, L-27 |
| Người báo gọi lại GET ngay sau đó: không còn liên hệ | L-28 |
| confirmed không còn ai: vẫn hủy và hoàn tất được | L-30 |

### Tranh chấp

Mỗi ca chạy nhiều vòng. Sau đó số đã nhận phải bằng số yêu cầu `accepted`, không vượt số chỗ và không có lỗi 500.

- Hai yêu cầu được duyệt cho chỗ cuối (L-13). Một người gửi 8 yêu cầu cùng lúc (L-10).
- Hủy và duyệt; rút và xác nhận; rút và duyệt cùng một yêu cầu (L-38).
- Chốt thiếu người và duyệt thêm; hai người cùng báo không tới; sửa kèo và duyệt.
- Xác nhận hai lần cùng lúc: một lần thành công, mỗi người một thông báo.

### Chuyển dữ liệu cũ

Đã diễn tập một lần trên bản nháp `0002` (72 kèo, 216 yêu cầu): không mất dòng nào, đúng L-43 và L-44. Phải lặp lại với bản
cuối cùng, vì file còn có thể đổi.

## Giai đoạn 3: thông báo và email

| Ca | Tiêu chí |
|---|---|
| Đi qua từng sự kiện trong bảng của spec: đúng người nhận, đúng câu, người làm không tự nhận | N-01, N-02 |
| Đọc của người khác 404; đọc lại không đổi giờ; "Đọc tất cả" không ăn thông báo tới sau | N-05, N-06 |
| Số chưa đọc 0, 99, 100; tab thứ hai cập nhật trong 60 giây | N-04 |
| Tên và tiêu đề chứa thẻ HTML hiện như chữ, cả trong email; tiêu đề có xuống dòng không chèn được header | N-08 |
| Nhắc trận, nhắc xác nhận, nhắc hoàn tất: đúng một lần, kể cả khi khởi động lại hoặc chạy hai worker | N-10, N-12, N-13 |
| Kèo đăng sát giờ, xác nhận muộn, hủy trước giờ nhắc | N-10, N-12, N-16 |
| SMTP tắt rồi bật: thao tác vẫn thành công, email tới sau, không gửi tới email chưa xác minh | N-11 |
| Tắt nhận email: không có email gấp, thông báo trong ứng dụng vẫn có, mã xác minh vẫn gửi | N-15 |
| Đổi tài khoản trên cùng tab: chuông và danh sách là của người mới (hồi quy QA-01) | N-04 |

## Giai đoạn 4: theo dõi kèo

| Ca | Tiêu chí |
|---|---|
| Bán kính 0, 50, 50,1 km; ngày cuối hôm nay, 30 và 31 ngày; kèo 23:30 ngày cuối giờ Việt Nam vẫn khớp | W-02 |
| Cái thứ 21; bật lại khi đã đủ 20; hai lần tạo đồng thời khi còn một suất | W-03 |
| Kèo có sẵn, kèo mới, kèo được sửa cho khớp, kèo mở lại chỗ | W-04 |
| Ba theo dõi trùng nhau; tắt bật; xóa tạo lại: vẫn một thông báo | W-05 |
| Kèo của mình, kèo đang xin, kèo đã đóng trước khi worker chạy | W-06 |
| Tạm dừng, xóa, hết hạn, sửa ngày sau khi hết hạn | W-07, W-08 |
| Đọc, sửa, xóa, bật theo dõi của người khác: 404 | W-10 |
| Nhiều kèo khớp một lượt: một email, nhiều thông báo | W-09, W-11 |

## Chia sẻ và quản trị tối thiểu

| Ca | Tiêu chí |
|---|---|
| Có và không có bảng chia sẻ của thiết bị; bộ nhớ tạm bị chặn; nội dung không có liên hệ, ghi chú, tên người | C-01, C-02 |
| Khách mở link kèo đang mở; mở lại sau khi kèo đóng thì nhận lời giải thích trung tính | C-03, D6 |
| Mọi endpoint quản trị: khách 401, người thường 403; gửi cờ quản trị qua API không có tác dụng | A-17 |
| Khóa: access token còn hạn bị 401 ở request kế tiếp; không đăng nhập, làm mới phiên, đặt lại mật khẩu để vào được | A-03 |
| Tự khóa mình, khóa hai lần, mở khóa rồi dùng phiên cũ | A-18 |
| Kèo của người bị khóa rời danh sách, không nhận yêu cầu | A-05 |
| Quản trị hủy ở từng trạng thái, sau giờ chơi, thiếu lý do; lỗi giữa chừng thì không có cả hủy lẫn nhật ký | A-06, A-20 |
| `grant-admin` chạy hai lần, email không tồn tại, email khác hoa thường | A-14 |

## Giao diện, áp dụng cho mọi trang

- 360, 768 và 1280px, sáng và tối: không tràn ngang, kể cả với chữ dài liền và link.
- axe không có lỗi WCAG A, AA. Vùng chạm từ 44px. Phóng chữ 200% vẫn dùng được.
- Đi hết luồng chính bằng bàn phím: thấy focus, focus không mất sau thao tác, hộp thoại giữ và trả focus.
- Đủ trạng thái tải, rỗng, lỗi mạng, 429, 500; "Thử lại" có tác dụng.
- Bấm đúp mọi nút gửi. Hết phiên giữa chừng không mất nội dung (QA-06).

## Sau MVP

Đội, kèo của đội, phân quyền theo vai trò, cấu hình, thông báo hàng loạt và lịch cron (D8), Google, hồ sơ môn chơi, báo cáo vi
phạm, xóa tài khoản, D11. Trong MVP chỉ kiểm rằng giao diện không có menu hay nút dẫn tới các phần này.

## Đã tự động hóa

| File | Nội dung |
|---|---|
| `main-flow.spec.ts` | Tạo kèo có ghim, tìm trên danh sách và bản đồ, xin, nhận, xác nhận, liên hệ, hoàn tất; chốt thiếu người; báo không tới; hủy; hết hạn |
| `listing-pages.spec.ts` | Lỗi form, giờ Việt Nam, chọn sân, dịch vụ địa điểm hỏng, khôi phục nháp, sửa kèo, 360px, bàn phím |
| `session.spec.ts` | Đăng ký rồi quay lại trang cũ, quên mật khẩu, đổi tài khoản cùng tab, đăng xuất khi mất mạng |
| `search.spec.ts` | "Gần tôi" khi được phép, bị từ chối, ở nước ngoài; chia sẻ; nền bản đồ lỗi; đường dẫn kèo sai |
| `watches.spec.ts` | Theo dõi từ trang tìm, báo kèo khớp, tạm dừng, bật lại, đặt lại ngày, sửa, xóa |
| `admin.spec.ts` | Khóa, mở khóa, hủy kèo, nhật ký, quyền vào trang, lệnh `grant-admin` |
| `account.spec.ts` | Đọc thông báo, đổi tên, tắt email, đăng xuất, phân trang "Kèo của tôi" |
| `accessibility.spec.ts` | axe và tràn ngang ở các trang chính, 360px và 1280px, sáng và tối |
| `listings.api.spec.ts` | Quyền, truy cập chéo, liên hệ, biên dữ liệu |
| `auth.api.spec.ts`, `errors.api.spec.ts` | Token giả, cookie, dữ liệu hỏng, định dạng lỗi |

Tranh chấp, giới hạn số kèo và yêu cầu, nội dung thông báo, nhắc hẹn và worker do test của server lo, không lặp lại ở e2e.
Phần chủ quyền trên bản đồ (M-20, M-21) phải xem bằng mắt với nền bản đồ thật. Kết quả nghiệm thu: [acceptance.md](acceptance.md).

## Đề xuất cho CI

`ci.yml` vẫn chạy được, nhưng bước "Chạy server" bật thêm một API ở 8080 mà e2e không còn dùng. Nên rút còn
`SQLX_OFFLINE=true cargo build --locked`. Node cần từ 22.18 để chạy file `.ts` trực tiếp (CI đang dùng 26), nên `engines`
trong `web/package.json` cần nâng từ `>=22.12`.
