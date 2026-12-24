# Đặc tả nghiệp vụ

Tài liệu cho người viết code và người kiểm thử. Mỗi tiêu chí có một mã (ví dụ `L-03`) để dẫn chiếu trong test và báo lỗi.

- Mã đã cấp không dùng lại cho nội dung khác. Mục mới lấy số tiếp theo nên thứ tự trong bảng có thể không liền nhau.
- Tên trường, đường dẫn và mã lỗi cuối cùng theo `web/openapi.json`. Mã lỗi in nghiêng dưới đây là tên gợi ý; tester
  kiểm tra HTTP status và ý nghĩa của câu báo lỗi.
- Giao diện, thông báo và email dùng tiếng Việt.

## Phạm vi

| Phần | Phạm vi | Tiêu chí |
|---|---|---|
| Quy ước chung | **MVP** | X-01 đến X-08 |
| Bản đồ, tìm theo bán kính | **MVP** | M-01 đến M-22 |
| Vòng đời kèo vãng lai | **MVP** | L-01 đến L-53 |
| Thông báo, email việc gấp | **MVP** | N-01 đến N-16 |
| Theo dõi kèo | **MVP** | W-01 đến W-11 |
| Nút chia sẻ kèo | **MVP** | C-01 đến C-03 |
| Quản trị tối thiểu | **MVP** | A-03, A-05, A-06, A-14, A-17 đến A-20 |
| Đội, kèo của đội | Sau MVP | T, V |
| Hồ sơ môn chơi, đăng nhập Google | Sau MVP | P, G |
| Vai trò, cấu hình, thông báo hàng loạt, quản lý môn | Sau MVP | Các mã A còn lại |

Tester chỉ kiểm thử phần MVP. Trong phần MVP, những chỗ nhắc tới đội chỉ có hiệu lực khi làm giai đoạn 5–6. Phần sau MVP là
tài liệu tham khảo: không dựng sẵn code, bảng hay menu cho nó.

## Quy ước chung

| Khái niệm | Nghĩa |
|---|---|
| Chủ kèo | Người tạo kèo cá nhân. Với kèo của đội: đội trưởng và đội phó hiện tại, trừ khi ghi rõ "chỉ đội trưởng". |
| Hạn nhận người (cutoff) | Sau thời điểm này kèo không nhận yêu cầu hay duyệt thêm. |
| Giờ chơi, giờ kết thúc | `starts_at`; `starts_at + duration_minutes`. |
| Đang mở | Trạng thái hiệu lực là `open`: chưa đủ chỗ và chưa tới cutoff. |

| Mã | Tiêu chí |
|---|---|
| X-01 | Khi thời điểm hiện tại **bằng** mốc thì mốc coi như đã qua: đúng cutoff là hết nhận người, đúng giờ chơi là đã bắt đầu, đúng giờ kết thúc là được hoàn tất. |
| X-02 | Trạng thái theo giờ có hiệu lực ngay, không đợi worker. Qua mốc mà worker chưa chạy, GET vẫn trả `expired` cho kèo và cho yêu cầu liên quan, bộ đếm và bộ lọc cũng tính như vậy, thao tác ghi trả 409. |
| X-03 | Người thực hiện luôn lấy từ phiên đăng nhập. Gửi thêm id người dùng trong body không có tác dụng. |
| X-04 | Chưa đăng nhập mà gọi thao tác ghi: 401. Đã đăng nhập nhưng không có quyền: 403. Trạng thái không cho phép: 409. Dữ liệu sai: 422 với lỗi ở đúng trường. |
| X-05 | Thao tác bị từ chối không làm thay đổi dữ liệu và không sinh thông báo. |
| X-06 | Gửi lại một thao tác đã thành công (bấm đúp, tải lại) không trừ chỗ hai lần và không gửi thông báo hai lần. |
| X-07 | Sau lỗi 409, web hiện câu lỗi của server và tải lại dữ liệu; phần người dùng đang nhập không bị mất. |
| X-08 | Giờ trong email và nội dung thông báo do server viết theo Asia/Ho_Chi_Minh, dạng `19:00, Thứ Bảy 26/12`. |

## Giai đoạn 1: bản đồ và tìm theo bán kính (MVP)

**Vai trò:** mọi người, kể cả khách chưa đăng nhập. Chọn địa điểm khi tạo kèo cần đăng nhập.

### Luồng tìm kèo

1. Mở trang tìm kèo: thấy danh sách kèo đang mở, gần giờ nhất trước. Không tự hỏi quyền vị trí.
2. Bấm "Gần tôi": trình duyệt hỏi quyền. Đồng ý thì tìm quanh vị trí đó, bán kính mặc định 5 km. Từ chối thì giữ danh
   sách cũ và gợi ý chọn điểm trên bản đồ hoặc gõ địa điểm.
3. Đổi bán kính (1, 3, 5, 10, 20, 50 km), môn, thể thức, ngày, trình độ. Bộ lọc nằm trên URL.
4. Xem dạng danh sách hoặc bản đồ. Bấm ghim để xem tóm tắt, rồi mở trang kèo.

### Quy tắc

| Mã | Tiêu chí |
|---|---|
| M-01 | Danh sách chỉ gồm kèo `open`, còn chỗ, trước cutoff. Kèo matched, confirmed, cancelled, expired, completed không xuất hiện. |
| M-02 | `lat`, `lng`, `radius` phải đủ cả ba hoặc không có cả ba. Thiếu một phần, tọa độ ngoài khoảng, bán kính ≤ 0 hoặc > 50 km: 422. |
| M-03 | Có vị trí: chỉ trả kèo trong bán kính (tính cả biên), kèm khoảng cách theo mét, sắp theo khoảng cách, giờ chơi, id. |
| M-04 | Không có vị trí: khoảng cách là null, sắp theo giờ chơi rồi id. |
| M-05 | Các bộ lọc kết hợp bằng "và". `from` lấy từ đúng thời điểm đó, `to` không gồm thời điểm đó. |
| M-06 | Lọc trình độ: kèo khớp khi mức đã chọn nằm trong khoảng `level_min..level_max`, gồm hai đầu. |
| M-07 | Lọc thể thức không thuộc môn đang chọn trả danh sách rỗng. Trên web, đổi môn thì bỏ thể thức cũ. |
| M-08 | `total` khớp với số kèo qua mọi trang; các trang không trùng kèo khi dữ liệu không đổi. |
| M-09 | Đang sắp theo khoảng cách thì không gom nhóm theo ngày; mỗi dòng phải ghi rõ ngày. |
| M-10 | Khoảng cách hiện `850 m` khi dưới 1 km, `2,3 km` khi từ 1 km (dấu phẩy thập phân). |
| M-11 | Mở lại hoặc chia sẻ URL cho cùng kết quả. Vị trí từ "Gần tôi" được làm tròn 3 chữ số thập phân (khoảng 100 m) trước khi ghi lên URL để không lộ chính xác chỗ ở. |
| M-12 | Trang kèo hiện tên sân, địa chỉ, bản đồ nhỏ và nút "Chỉ đường" mở ứng dụng bản đồ theo tọa độ. |
| M-13 | Không tải được bản đồ hoặc thiết bị không hỗ trợ WebGL: danh sách vẫn dùng được, có câu báo và nút thử lại. |

### Chọn địa điểm khi tạo hoặc sửa kèo

Gõ tên sân, chọn một gợi ý, hoặc thả ghim rồi kéo chỉnh. Gợi ý điền sẵn tên, địa chỉ, khu vực, tỉnh/thành; người dùng
sửa được chữ mà không làm mất ghim.

| Mã | Tiêu chí |
|---|---|
| M-14 | Kèo mới bắt buộc có tọa độ nằm trong lãnh thổ phục vụ (vĩ độ 8–23,5; kinh độ 102–110). Thiếu: "Hãy chọn vị trí sân trên bản đồ." |
| M-15 | Không tìm thấy sân thì luôn thả ghim được: "Không thấy sân này. Bạn hãy thả ghim trên bản đồ." |
| M-16 | Dịch vụ địa điểm lỗi hoặc quá hạn mức: báo "Chưa tìm được địa điểm lúc này. Bạn vẫn có thể thả ghim trên bản đồ." Form vẫn gửi được. |
| M-17 | Nhãn là "Khu vực", không phải "Quận/Huyện". Từ 1/7/2025 không còn cấp quận, nhưng người chơi vẫn quen gọi quận cũ, nên cho nhập tự do và gợi ý phường. |
| M-18 | Ô tìm địa điểm chỉ gọi server sau khi người dùng ngừng gõ và có từ 2 ký tự; kết quả cũ về trễ không ghi đè kết quả mới. |
| M-19 | Dùng được bằng bàn phím: mọi thông tin trên ghim đều có trong danh sách; địa điểm chọn được qua ô gợi ý. |

### Chủ quyền trên bản đồ

| Mã | Tiêu chí |
|---|---|
| M-20 | Ở cả bản sáng và tối, mọi mức phóng cho phép: thấy nhãn "Quần đảo Hoàng Sa (Việt Nam)" và "Quần đảo Trường Sa (Việt Nam)" khi khu vực đó trong khung nhìn. |
| M-21 | Không có nhãn chữ Trung Quốc, tên gọi khác của hai quần đảo, đường chín đoạn hay ranh giới tranh chấp trên biển. |

### Lọc theo giới tính cần tìm

| Mã | Tiêu chí |
|---|---|
| M-22 | Lọc "Nam" trả kèo tìm nam và kèo không giới hạn; lọc "Nữ" tương tự. Không lọc thì trả tất cả. Bộ lọc nằm trên URL. |

### Câu rỗng

- Có bộ lọc: "Chưa có kèo nào khớp". Nút: nới bán kính (nếu đang tìm theo vị trí), bỏ bộ lọc, tạo kèo; từ giai đoạn 4
  thêm "Báo tôi khi có kèo".
- Không có bộ lọc: "Chưa có kèo nào đang mở".

## Giai đoạn 2: vòng đời kèo vãng lai (MVP)

### Dữ liệu kèo

| Trường | Quy tắc |
|---|---|
| Môn, thể thức | Đang hoạt động; thể thức thuộc môn. |
| Tiêu đề | 5–80 ký tự sau khi bỏ khoảng trắng thừa ở hai đầu. |
| Ghi chú | Không bắt buộc, tối đa 500 ký tự. |
| Liên hệ | 3–100 ký tự. Chỉ người được phép mới thấy. |
| Tên sân / khu vực / tỉnh thành | 2–100 / 2–60 / 2–60 ký tự. |
| Giờ chơi | Ở tương lai, trong 60 ngày tới. |
| Cutoff | Ở tương lai và ≤ giờ chơi. |
| Thời lượng | 15–480 phút (bản cũ là 30, nay theo 15). |
| Trình độ | 1 Mới chơi, 2 Trung bình yếu, 3 Trung bình, 4 Trung bình khá, 5 Khá trở lên; min ≤ max. |
| Số chỗ cần thêm | 1–30, không tính chủ kèo và người chủ kèo đã có sẵn. |
| Chi phí | 0–5.000.000đ mỗi người. 0 hiện là "Miễn phí". |
| Phí nữ | Không bắt buộc, 0–5.000.000đ. Để trống nghĩa là như phí chung. |
| Kiểu tính phí | `fixed` cố định (mặc định) hoặc `split` chia đều; khi `split`, số tiền là ước tính. |
| Giới tính cần tìm | `any` không giới hạn (mặc định), `male`, `female`. |
| Loại cầu/bóng | Không bắt buộc, tối đa 60 ký tự. |
| Đã đặt sân | Có hoặc chưa, mặc định chưa. |

Trên web, cutoff mặc định bằng giờ chơi, kèm lựa chọn sớm hơn 30 phút, 1 giờ, 3 giờ, 1 ngày.

### Trạng thái kèo

| Từ | Đến | Ai / khi nào |
|---|---|---|
| — | open | Chủ kèo đăng. |
| open | matched | Duyệt đủ chỗ. |
| matched | open | Người đã nhận rút trước cutoff. |
| matched | confirmed | Chủ kèo xác nhận, đủ chỗ, trước giờ chơi. |
| open, matched | confirmed | Chủ kèo chốt với số người hiện có (L-20 đến L-23). |
| open | expired | Tới cutoff. |
| matched | expired | Tới giờ chơi mà chưa xác nhận. |
| open, matched, confirmed | cancelled | Chủ kèo hủy trước giờ chơi, có lý do. |
| confirmed | completed | Chủ kèo bấm hoàn tất, từ giờ kết thúc trở đi. |

`cancelled`, `expired`, `completed` là trạng thái cuối. Hệ thống không tự xác nhận và không tự hoàn tất, chỉ nhắc chủ kèo (N-12, N-13).

### Trạng thái yêu cầu

`pending` → `accepted`, `rejected`, `withdrawn`, `cancelled` (kèo bị hủy), `expired` (kèo hết hạn, hoặc đã xác nhận mà
chưa được duyệt). `accepted` → `withdrawn`, `cancelled`, `expired`.

### Ai thấy gì

| Người xem | Thông tin kèo | Danh sách yêu cầu, lời nhắn | Liên hệ | Lý do hủy |
|---|---|---|---|---|
| Khách, người ngoài | Có | Không | Không | Không |
| Người đang chờ, bị từ chối, đã rút | Có | Chỉ của mình | Không | Có nếu yêu cầu bị đóng do kèo hủy |
| Người đã nhận | Có | Chỉ của mình | Khi confirmed hoặc completed | Có |
| Chủ kèo | Có | Tất cả, trừ yêu cầu đã rút thông thường | Luôn thấy (của chính mình) | Có |

Bảng trên áp dụng cho kèo open, matched, confirmed. Kèo đã đóng (cancelled, expired, completed) chỉ bên liên quan mở được:

| Mã | Tiêu chí |
|---|---|
| L-45 | Bên liên quan là chủ kèo và người từng gửi yêu cầu, kể cả đã rút hay bị từ chối. Khi có đội: thêm thành viên hiện tại của đội chủ nhà và của đội từng gửi yêu cầu. |
| L-46 | Người khác và khách nhận 404: "Không xem được kèo này. Kèo có thể đã kết thúc, bị hủy hoặc không tồn tại." Câu trả lời giống hệt khi id không tồn tại. |
| L-47 | Tính theo trạng thái hiệu lực: kèo vừa qua cutoff mà worker chưa chạy cũng trả 404 cho người ngoài. |

### Tạo và sửa

| Mã | Tiêu chí |
|---|---|
| L-01 | Tạo hợp lệ: kèo ở `open`, xuất hiện ngay trong danh sách, chuyển tới trang kèo và báo "Đã đăng kèo." |
| L-02 | Cutoff sau giờ chơi: "Hạn nhận người phải trước hoặc đúng giờ chơi." Cutoff đã qua: "Hạn nhận người phải ở tương lai." Lỗi ở ô cutoff. |
| L-03 | Thời lượng 15 và 480 hợp lệ; 14 và 481 bị từ chối. Trình độ 0, 6 hoặc min > max bị từ chối. |
| L-04 | Chủ kèo sửa được khi kèo open và không có người đang được nhận. Người đã nhận rồi rút hết thì sửa lại được. |
| L-05 | Không sửa được môn, thể thức, đội, loại kèo; form sửa hiện chúng ở dạng chỉ đọc. |
| L-06 | Đang có người được nhận: 409 "Kèo đã có người được nhận nên không sửa được nữa." Không phải chủ kèo: 403. |
| L-07 | Sửa kiểm tra lại mọi quy tắc như khi tạo. Yêu cầu pending giữ nguyên và người gửi được báo. Lưu mà không đổi gì thì không báo. |
| L-48 | Hiển thị phí: cố định "80.000đ/người"; chia đều "Chia đều, khoảng 80.000đ/người"; có phí nữ khác phí chung thì "Nam 80.000đ, nữ 60.000đ". Phí nữ bằng phí chung thì không hiện riêng. |
| L-49 | Phí nữ bằng 0 khác với để trống: 0 hiện "Nữ miễn phí". |
| L-50 | Giới tính cần tìm hiện ở danh sách và trang kèo ("Tìm nam", "Tìm nữ"; không giới hạn thì không hiện). Server không chặn yêu cầu theo giới tính vì tài khoản không khai giới tính. |
| L-51 | Loại cầu và "Đã đặt sân" / "Chưa đặt sân" hiện ở trang kèo. |
| L-52 | Các trường ở L-48 đến L-51 sửa được cùng điều kiện với L-04. |
| L-53 | Kèo cũ: không có phí nữ, phí cố định, không giới hạn giới tính, không có loại cầu, chưa đặt sân. |

### Xin vào, duyệt, rút

| Mã | Tiêu chí |
|---|---|
| L-08 | Người khác chủ kèo xin được khi kèo đang mở. Lời nhắn tối đa 300 ký tự. Pending không giữ chỗ. |
| L-09 | Chủ kèo xin vào kèo của mình: 409 "Bạn là chủ kèo này rồi." |
| L-10 | Đang có yêu cầu pending hoặc accepted mà xin nữa: 409 `ALREADY_REQUESTED`. Hai lần gửi đồng thời chỉ tạo một yêu cầu. |
| L-11 | Bị từ chối, hoặc đã rút trước cutoff, thì xin lại được khi kèo còn mở; lịch sử cũ được giữ, chủ kèo thấy yêu cầu mới. |
| L-12 | Duyệt: chỉ khi kèo đang mở, yêu cầu pending; số đã nhận tăng 1; đủ chỗ thì kèo thành matched. |
| L-13 | Hai yêu cầu được duyệt đồng thời cho chỗ cuối: đúng một thành công, bên kia 409 "Kèo đã đủ người." |
| L-14 | Từ chối: yêu cầu pending khi kèo open hoặc matched, trước giờ chơi. Không bắt buộc lý do. |
| L-15 | Kèo matched trước cutoff vẫn giữ các pending để thay thế khi có người rút; không nhận yêu cầu mới. |
| L-16 | Người gửi rút pending bất cứ lúc nào kèo còn open hoặc matched. |
| L-17 | Người đã nhận rút trước cutoff khi kèo open hoặc matched: trả một chỗ, kèo matched về open và hiện lại trong danh sách. |
| L-18 | Duyệt, từ chối, rút yêu cầu đã xử lý: 409 "Yêu cầu này đã được xử lý." |

### Xác nhận và chốt thiếu người

| Mã | Tiêu chí |
|---|---|
| L-19 | Xác nhận kèo matched đủ chỗ, trước giờ chơi (kể cả sau cutoff): thành confirmed, pending còn lại thành expired, liên hệ mở cho người đã nhận. |
| L-20 | Kèo open trước cutoff, đã nhận ≥ 1 người: "Chốt với N người" (`close_remaining = true`) đặt số chỗ bằng số đã nhận, xác nhận và đóng pending trong cùng một giao dịch. |
| L-21 | Kèo matched mà có người báo không tới nên thiếu chỗ: chốt được cho tới giờ chơi, miễn còn ≥ 1 người đã nhận. |
| L-22 | Thiếu người mà không gửi `close_remaining`: 409 "Kèo chưa đủ người. Bạn có thể chốt với số người hiện có." Chưa nhận ai: 409 "Chưa có ai được nhận nên chưa chốt được." |
| L-23 | Kèo đủ chỗ mà gửi `close_remaining = true` thì xác nhận bình thường. Kèo tìm đối thủ không dùng được cờ này. |
| L-24 | Trước khi xác nhận hoặc chốt, web hỏi lại: "Xác nhận trận với N người? Người trong trận sẽ thấy cách liên hệ của bạn. Các yêu cầu chưa duyệt sẽ được đóng." |
| L-25 | Trước khi confirmed, phản hồi API cho người đã nhận không chứa liên hệ (không chỉ ẩn trên web). Web ghi "Cách liên hệ sẽ hiện khi chủ kèo xác nhận trận." |

### Báo không tới được

Áp dụng cho người đã nhận trong kèo cá nhân, khi kèo **matched và đã qua cutoff**, hoặc **confirmed** (kể cả trước cutoff),
và chưa tới giờ chơi. Khi không thuộc trường hợp này thì là rút thông thường (L-17).

| Mã | Tiêu chí |
|---|---|
| L-26 | Bắt buộc lý do 3–300 ký tự. Thiếu: 422 "Hãy cho chủ kèo biết lý do." |
| L-27 | Yêu cầu thành withdrawn kèm thời điểm báo muộn; số đã nhận giảm 1; trạng thái kèo giữ nguyên; kèo không hiện lại trong danh sách, không nhận hay duyệt thêm ai. |
| L-28 | Người báo mất quyền xem liên hệ ngay và không xin lại được. |
| L-29 | Chủ kèo được báo ngay kèm lý do, và thấy người này trong danh sách với nhãn "Báo không tới". |
| L-30 | Trận confirmed vẫn hủy và hoàn tất được bình thường dù không còn ai. |
| L-31 | Từ giờ chơi trở đi không báo được nữa: 409 "Kèo đã bắt đầu hoặc đã kết thúc." |

### Hủy, hoàn tất, hết hạn

| Mã | Tiêu chí |
|---|---|
| L-32 | Chủ kèo hủy khi open, matched, confirmed và trước giờ chơi. Lý do bắt buộc 3–300 ký tự: "Hãy ghi lý do hủy kèo." |
| L-33 | Hủy: yêu cầu pending và accepted thành cancelled, những người này được báo kèm lý do. Hủy lần hai: 409, không báo lại. |
| L-34 | Sau khi hủy không ai (trừ chủ kèo) thấy liên hệ, kể cả khi trước đó đã confirmed. |
| L-35 | Hoàn tất: chỉ kèo confirmed, từ giờ kết thúc. Sớm hơn: 409 "Trận chưa kết thúc." Người đã nhận vẫn thấy liên hệ. |
| L-36 | Confirmed đã qua giờ kết thúc hiện "Đã chơi xong", chủ kèo có nút "Hoàn tất trận". Trận ở yên confirmed cho tới khi chủ kèo bấm. |
| L-37 | Kèo open tới cutoff, hoặc matched tới giờ chơi: thành expired cùng mọi yêu cầu pending và accepted, kể cả khi open đã có người được nhận. |
| L-38 | Hủy và duyệt, hoặc rút và xác nhận, xảy ra đồng thời: kết quả giống như làm lần lượt; không có người được nhận trong kèo đã hủy. |

### Kèo của tôi

| Mã | Tiêu chí |
|---|---|
| L-39 | Hai nhóm: kèo mình tạo, kèo mình xin. Sắp tới trước, đã qua sau. Mỗi dòng có trạng thái kèo; kèo mình xin có thêm trạng thái yêu cầu mới nhất. |
| L-40 | Kèo mình tạo hiện số yêu cầu đang chờ duyệt. |
| L-41 | Nhãn trạng thái kèo: open "Đang nhận người", matched "Đủ người, chờ xác nhận", confirmed "Đã xác nhận", completed "Đã hoàn tất", cancelled "Đã hủy", expired "Đã hết hạn". |
| L-42 | Nhãn yêu cầu: pending "Chờ duyệt", accepted "Đã có chỗ", rejected "Bị từ chối", withdrawn "Đã rút" (báo muộn: "Đã báo không tới"), cancelled "Kèo đã hủy", expired "Đã hết hạn". |

### Chuyển dữ liệu cũ

| Mã | Tiêu chí |
|---|---|
| L-43 | Trình độ cũ min 1/2/3 thành 1/3/4, max 1/2/3 thành 2/3/5. Kèo "mọi trình độ" cũ (1–3) thành 1–5. |
| L-44 | Kèo cũ đã hủy thành cancelled. Chưa tới giờ: matched nếu đủ chỗ, không thì open; cutoff bằng giờ chơi. Đã qua giờ: completed nếu đủ chỗ (bản cũ không có bước xác nhận), không thì expired. Không mất kèo hay yêu cầu nào. |

## Giai đoạn 3: thông báo trong ứng dụng (MVP)

**Vai trò:** mọi người đã đăng nhập, chỉ thấy thông báo của mình.
**Luồng:** chuông ở thanh điều hướng hiện số chưa đọc; mở danh sách; bấm một thông báo thì đánh dấu đã đọc và tới trang
liên quan.

| Mã | Tiêu chí |
|---|---|
| N-01 | Thông báo được tạo trong cùng giao dịch với thao tác: thao tác thất bại thì không có thông báo. |
| N-02 | Một người nhận tối đa một thông báo cho một thao tác, kể cả khi thuộc nhiều nhóm nhận. Người thực hiện không tự nhận, trừ khi bảng dưới ghi khác. |
| N-03 | Nội dung chụp tại lúc gửi. Mở ra thì trang đích tải dữ liệu mới nhất; đích không còn thì báo "Nội dung này không còn nữa." |
| N-04 | Danh sách mới nhất trước, có phân trang. Số chưa đọc đúng sau khi đọc một, đọc tất cả, và khi mở ở tab khác (trễ tối đa 60 giây). Trên 99 hiện "99+". |
| N-05 | Đọc lại thông báo đã đọc không lỗi và không đổi thời điểm đọc đầu tiên. Đọc thông báo của người khác: 404. |
| N-06 | "Đọc tất cả" không đánh dấu những thông báo tới sau lúc bấm. |
| N-07 | Rỗng: "Chưa có thông báo nào. Khi có người xin vào kèo hoặc kèo của bạn thay đổi, bạn sẽ thấy ở đây." |
| N-08 | Nội dung không chứa thông tin liên hệ, email hay lời nhắn của người khác. Chữ do người dùng nhập được hiện như văn bản thuần. |
| N-09 | Thông báo giữ 90 ngày rồi tự xóa. |
| N-10 | Nhắc trận: 60 phút trước giờ chơi, chỉ trận confirmed, mỗi trận một lần. Xác nhận muộn hơn 60 phút trước giờ thì nhắc ở lượt worker kế tiếp. Không nhắc sau giờ chơi. |
| N-11 | Email được gửi lại khi lỗi, không gửi tới email chưa xác minh. Lỗi gửi email không làm hỏng thao tác. |
| N-12 | Nhắc chủ kèo xác nhận: mỗi kèo một lần, 2 giờ trước cutoff nếu kèo open và đã nhận ≥ 1 người, hoặc 2 giờ trước giờ chơi nếu kèo matched. Chưa nhận ai thì không nhắc. Đủ điều kiện muộn hơn mốc 2 giờ thì nhắc ở lượt worker kế tiếp, miễn chưa tới cutoff (open) hoặc giờ chơi (matched). |
| N-13 | Nhắc chủ kèo hoàn tất: một lần, từ giờ kết thúc, chỉ khi trận còn confirmed. Đã hoàn tất hoặc đã hủy thì không nhắc. |
| N-14 | Email cho việc gấp: xác nhận trận, hủy kèo (cả khi quản trị hủy), báo không tới, nhắc trận, nhắc chủ kèo xác nhận (N-12). Người nhận và nội dung như thông báo trong ứng dụng, kèm đường dẫn tới kèo. Các thông báo khác không gửi email. |
| N-15 | Mặc định bật; tắt trong trang tài khoản ở "Nhận email về kèo của tôi". Tắt thì không gửi các email ở N-14, thông báo trong ứng dụng vẫn có. Không ảnh hưởng email mã xác minh, đặt lại mật khẩu và email của từng theo dõi (W-09). |
| N-16 | Email không chứa thông tin liên hệ của ai, và có câu chỉ chỗ tắt. Email nhắc trận còn trong hàng đợi thì bỏ, không gửi, khi trận đã hủy hoặc đã tới giờ. |

### Nội dung thông báo kèo

`{kèo}` là tiêu đề, `{giờ}` theo X-08.

| Sự kiện | Người nhận | Nội dung |
|---|---|---|
| Có yêu cầu mới | Chủ kèo | {tên} xin vào kèo "{kèo}". |
| Rút yêu cầu chờ duyệt | Chủ kèo | {tên} đã rút yêu cầu vào kèo "{kèo}". |
| Người đã nhận rút | Chủ kèo | {tên} đã rút khỏi kèo "{kèo}". Kèo đang trống {n} chỗ. |
| Báo không tới | Chủ kèo | {tên} báo không tới được trận "{kèo}" lúc {giờ}. Lý do: {lý do} |
| Được nhận | Người xin | Bạn đã có chỗ trong kèo "{kèo}". Chờ chủ kèo xác nhận trận nhé. |
| Bị từ chối | Người xin | Chủ kèo không nhận yêu cầu của bạn vào kèo "{kèo}". |
| Đủ người | Chủ kèo (kể cả khi chính họ vừa duyệt) | Kèo "{kèo}" đã đủ người. Hãy xác nhận trận trước {giờ}. |
| Sửa kèo | Người đang chờ duyệt | Kèo "{kèo}" vừa thay đổi. Hãy xem lại giờ, sân và chi phí. |
| Xác nhận trận | Người đã nhận | Trận "{kèo}" đã được xác nhận: {giờ}, {sân}. Mở kèo để xem cách liên hệ. |
| Xác nhận, bị đóng | Người còn chờ duyệt | Kèo "{kèo}" đã chốt đủ người nên yêu cầu của bạn được đóng. |
| Hủy kèo | Người chờ duyệt và đã nhận | Kèo "{kèo}" lúc {giờ} đã bị hủy. Lý do: {lý do} |
| Quản trị hủy | Như trên, thêm chủ kèo | Quản trị viên đã hủy kèo "{kèo}". Lý do: {lý do} |
| Hoàn tất | Người đã nhận | Trận "{kèo}" đã hoàn tất. Cảm ơn bạn đã tham gia. |
| Hết hạn | Chủ kèo, người chờ duyệt, người đã nhận | Kèo "{kèo}" đã hết hạn vì chưa được xác nhận. |
| Nhắc trận | Chủ kèo và người đã nhận | Trận "{kèo}" bắt đầu lúc {giờ} tại {sân}. |
| Sắp hết hạn, còn thiếu | Chủ kèo | Kèo "{kèo}" có {n}/{m} người, hết hạn nhận lúc {giờ}. Chốt với {n} người hoặc chờ thêm. |
| Sắp tới giờ, chưa xác nhận | Chủ kèo | Kèo "{kèo}" chưa được xác nhận và sẽ hết hạn lúc {giờ}. Hãy xác nhận trận. |
| Nhắc hoàn tất | Chủ kèo | Trận "{kèo}" đã xong chưa? Bấm hoàn tất. |

"Đủ người" gộp với thao tác duyệt vừa xong; có thể thay bằng thông báo ngay trên màn hình (toast) nếu chủ kèo đang mở trang,
nhưng bản ghi thông báo vẫn phải có để họ không quên xác nhận.

## Giai đoạn 4: theo dõi kèo (MVP)

**Vai trò:** người đã đăng nhập. Theo dõi là riêng tư, quản trị viên cũng không xem hộ.
**Luồng:** từ kết quả tìm rỗng hoặc trang "Theo dõi", bấm "Báo tôi khi có kèo", form lấy sẵn bộ lọc đang dùng. Khi có kèo
khớp, nhận thông báo và mở thẳng trang kèo.

| Mã | Tiêu chí |
|---|---|
| W-01 | Trường: môn (bắt buộc), thể thức (tùy chọn), điểm trung tâm, bán kính, từ ngày, đến ngày, nhận email. Chỉ khớp kèo vãng lai. |
| W-02 | Bán kính > 0 và ≤ 50 km. Ngày cuối ở tương lai, không quá 30 ngày kể từ hiện tại, không trước ngày đầu. Ngày tính theo giờ Việt Nam, gồm trọn ngày cuối. |
| W-03 | Tối đa 20 theo dõi đang bật. Quá số này khi tạo hoặc bật lại: 409 "Bạn đang bật 20 theo dõi. Hãy tạm dừng hoặc xóa bớt." Theo dõi tạm dừng và hết hạn không tính. |
| W-04 | Tạo hoặc bật lại: xét cả kèo đang mở. Sau đó xét kèo mới đăng, kèo được sửa, kèo mở lại chỗ. |
| W-05 | Mỗi người chỉ nhận một thông báo cho một kèo, dù nhiều theo dõi cùng khớp, dù tắt bật lại, sửa hoặc xóa rồi tạo lại theo dõi. |
| W-06 | Bỏ qua: kèo của mình, của đội mình là thành viên, kèo mình đang chờ duyệt hoặc đã được nhận, kèo không còn mở. Kèo mình từng rút hoặc bị từ chối vẫn được báo nếu chưa báo lần nào. |
| W-07 | Tạm dừng, xóa hoặc hết hạn xong thì không có thông báo mới từ theo dõi đó. |
| W-08 | Hết ngày cuối: "Đã hết hạn", áp dụng cả theo dõi đang tạm dừng. Sửa ngày của theo dõi hết hạn thì nó về "Tạm dừng"; phải bật lại. |
| W-09 | Có một theo dõi khớp bật email thì gửi thêm một email; nhiều theo dõi khớp vẫn chỉ một email. |
| W-10 | Đọc, sửa, xóa theo dõi của người khác: 404. |
| W-11 | Nhiều kèo cùng khớp trong một lượt xét: gộp thành một email, mỗi kèo vẫn có thông báo riêng trong ứng dụng. |

Thông báo: "Có kèo {môn} hợp với bạn: "{kèo}", {giờ}, cách {khoảng cách}."
Rỗng: "Bạn chưa theo dõi gì. Lưu môn, khu vực và ngày rảnh, có kèo hợp là chúng tôi báo."

## Chia sẻ kèo (MVP)

Chỉ phía web. Ảnh và tiêu đề xem trước khi dán vào nhóm chat (Open Graph) để sau MVP.

| Mã | Tiêu chí |
|---|---|
| C-01 | Kèo open, matched, confirmed có nút "Chia sẻ": dùng bảng chia sẻ của thiết bị nếu có, không thì chép vào bộ nhớ tạm và báo "Đã chép." Không chép được thì hiện nội dung để chép tay. |
| C-02 | Nội dung gồm môn và thể thức, ngày giờ, sân và khu vực, trình độ, số chỗ còn, phí, giới tính cần tìm (nếu có), đường dẫn. Không có liên hệ, ghi chú, tên người chơi. |
| C-03 | Người nhận đường dẫn mở được mà không cần đăng nhập, khi kèo chưa đóng. |

## Quản trị tối thiểu (MVP)

Một cờ quản trị trên tài khoản, một trang `/admin` gồm người dùng, kèo và nhật ký. Chưa có vai trò.

| Mã | Tiêu chí |
|---|---|
| A-17 | Không phải quản trị viên gọi API quản trị: 403, khách: 401. Web không hiện mục quản trị. Cờ chỉ đặt được bằng CLI, không qua API; gỡ cờ có hiệu lực ở request kế tiếp. |
| A-03 | Khóa tài khoản: lý do bắt buộc; request kế tiếp của người đó trả 401; không đăng nhập hay làm mới phiên được: "Tài khoản đã bị khóa." |
| A-18 | Không tự khóa mình. Mở khóa thì đăng nhập lại được; các phiên cũ không sống lại. Khóa người đã khóa: 409, không ghi nhật ký thêm. |
| A-19 | Tìm người dùng theo tên hoặc email, tìm kèo theo chữ và trạng thái; có phân trang. |
| A-05 | Kèo của người bị khóa không hiện trong danh sách và không nhận yêu cầu mới. Kèo không tự hủy; màn hình khóa liệt kê kèo sắp tới để quản trị viên hủy, nhờ đó người chơi được báo. |
| A-06 | Quản trị hủy kèo open, matched, confirmed, kể cả sau giờ chơi; lý do bắt buộc; ghi nhật ký cùng giao dịch. Quản trị viên mở được kèo đã đóng nhưng không thấy liên hệ. |
| A-20 | Khóa, mở khóa và hủy kèo ghi nhật ký trong cùng giao dịch: ai, lúc nào, làm gì, với ai hoặc kèo nào, lý do. Nhật ký chỉ đọc, không chứa liên hệ, mật khẩu, mã hay token. |
| A-14 | `api grant-admin <email>`: chạy lại không lỗi; email không tồn tại thì báo rõ và trả mã thoát khác 0. |

## Giai đoạn 5: đội (sau MVP)

| Việc | Thành viên | Đội phó | Đội trưởng |
|---|---|---|---|
| Xem thành viên, xem trận của đội | Có | Có | Có |
| Rời đội | Có | Có | Phải chuyển quyền trước |
| Mời, thu hồi lời mời, duyệt/từ chối yêu cầu | | Có | Có |
| Loại thành viên thường | | Có | Có |
| Loại đội phó, phong/bỏ đội phó | | | Có |
| Sửa đội, chuyển quyền, xóa đội | | | Có |
| Tạo, sửa kèo đội; duyệt; xác nhận; hoàn tất | | Có | Có |
| Hủy kèo của đội | | | Có |

Hạn mức mặc định: làm đội trưởng tối đa 3 đội; là thành viên/đội phó tối đa 10 đội (không tính đội mình làm đội trưởng);
mỗi đội tối đa 50 người kể cả đội trưởng, 2 đội phó, 100 lời mời và yêu cầu đang chờ; lời mời hết hạn sau 72 giờ.

| Mã | Tiêu chí |
|---|---|
| T-01 | Tạo đội: tên 3–50 ký tự, một môn, khu vực, giới thiệu tối đa 500 ký tự. Người tạo là đội trưởng. Tên không cần duy nhất. |
| T-02 | Môn của đội không đổi được sau khi tạo. |
| T-03 | Đội có đúng một đội trưởng ở mọi thời điểm. |
| T-04 | Khách xem được tên, môn, khu vực, giới thiệu, số thành viên, tên đội trưởng. Danh sách thành viên đầy đủ chỉ thành viên thấy. Không bao giờ hiện email. |
| T-05 | Mời theo email. Phản hồi như nhau dù email đã có tài khoản hay chưa: "Đã gửi lời mời." Ban quản lý thấy lại đúng email mình đã nhập, không thấy thêm tên cho tới khi người đó nhận lời. |
| T-06 | Lời mời gắn với email. Người có tài khoản và email đã xác minh trùng khớp thấy lời mời, kể cả khi đăng ký sau lúc được mời, nếu lời mời còn hạn. Chưa có tài khoản thì không gửi email (tránh thành công cụ gửi thư rác). |
| T-07 | Mời người đã là thành viên, hoặc đang có lời mời còn hạn: 409. Chỉ người được mời mới nhận hoặc từ chối được. |
| T-08 | Xin gia nhập: lời nhắn tối đa 300 ký tự; mỗi người một yêu cầu đang chờ với mỗi đội; chỉ người gửi rút được. |
| T-09 | Vào đội bằng một đường thì lời mời hoặc yêu cầu đang chờ còn lại với đội đó tự đóng. |
| T-10 | Lời mời quá hạn: hiện "Đã hết hạn", không nhận được, không tính vào hạn mức. |
| T-11 | Hạn mức được kiểm tra khi tạo đội, nhận lời, duyệt yêu cầu, chuyển quyền (cả hai người), phong đội phó. Hai người vào cùng lúc cho chỗ cuối: một người thành công. |
| T-12 | Chuyển quyền chỉ cho thành viên hiện tại. Người cũ thành thành viên thường. Quyền đổi ngay ở thao tác kế tiếp của cả hai. |
| T-13 | Đội trưởng rời đội: 409 "Hãy chuyển quyền đội trưởng trước khi rời đội." |
| T-14 | Rời hoặc bị loại thì mất quyền ngay, kể cả quyền xem trận và liên hệ. Vào lại thì là thành viên thường. |
| T-15 | Xóa đội: chỉ khi còn một mình đội trưởng và đội không có kèo open, matched, confirmed (cả kèo đội mình tạo lẫn kèo đã xin). Lời mời, yêu cầu đang chờ tự đóng. Đội biến mất khỏi danh sách, lịch sử trận vẫn hiện tên đội. |

| Sự kiện | Người nhận | Nội dung |
|---|---|---|
| Lời mời | Người được mời | Đội {đội} mời bạn tham gia. Lời mời có hạn đến {giờ}. |
| Thu hồi lời mời | Người được mời | Đội {đội} đã thu hồi lời mời. |
| Nhận / từ chối lời mời | Ban quản lý | {tên} đã vào đội {đội}. / {tên} đã từ chối lời mời vào đội {đội}. |
| Xin gia nhập, rút | Ban quản lý | {tên} xin gia nhập đội {đội}. / {tên} đã rút yêu cầu gia nhập đội {đội}. |
| Duyệt / từ chối | Người xin | Bạn đã là thành viên đội {đội}. / Đội {đội} chưa nhận yêu cầu của bạn. |
| Phong / bỏ đội phó | Người bị ảnh hưởng | Bạn là đội phó của đội {đội}. / Bạn không còn là đội phó của đội {đội}. |
| Loại khỏi đội | Người bị loại | Bạn không còn là thành viên đội {đội}. |
| Rời đội | Ban quản lý | {tên} đã rời đội {đội}. |
| Chuyển quyền | Mọi thành viên | {tên} là đội trưởng mới của đội {đội}. |
| Sửa đội | Mọi thành viên | Thông tin đội {đội} vừa được cập nhật. |

## Giai đoạn 6: kèo của đội (sau MVP)

Có hai loại: đội gặp đội (`find_opponent`) và đội tìm vãng lai (`find_players` có đội chủ nhà). Mọi quy tắc giai đoạn 2
áp dụng, trừ các điểm sau.

| Mã | Tiêu chí |
|---|---|
| V-01 | Kèo tìm đối thủ bắt buộc có đội chủ nhà, số chỗ luôn là 1, thể thức thuộc môn của đội. Người tạo là đội trưởng/đội phó hiện tại; người khác: 403. |
| V-02 | Chỉ đội trưởng/đội phó của đội khác, cùng môn, đăng ký được và phải chọn đội. Cá nhân đăng ký kèo tìm đối thủ, hoặc đội đăng ký kèo vãng lai: 409. |
| V-03 | Mỗi đội một yêu cầu đang chờ hoặc đã nhận trong một kèo, dù đội trưởng và đội phó cùng gửi. |
| V-04 | Thành viên đội chủ nhà không xin được vào kèo vãng lai của đội mình. |
| V-05 | Một người quản lý cả hai đội không được cho hai đội đó gặp nhau: 409 "Bạn đang quản lý đội chủ nhà." |
| V-06 | Quản lý kèo theo vai trò hiện tại: đội trưởng cũ mất quyền dù là người đăng; đội trưởng mới có quyền ngay. |
| V-07 | Hủy: chỉ đội trưởng đội chủ nhà. Đội phó: 403 "Chỉ đội trưởng hủy được kèo của đội." |
| V-08 | Duyệt đội đối thủ là đủ chỗ, kèo thành matched. Xác nhận kiểm tra lại: hai đội còn hoạt động, còn cùng môn. |
| V-09 | Khi confirmed, ban quản lý hai đội thấy liên hệ của đội trưởng hiện tại đội kia. Thành viên thường xem được trận nhưng không thấy liên hệ. |
| V-10 | Đội khách rút như cá nhân trước cutoff. Khi matched đã qua cutoff hoặc confirmed, và trước giờ chơi, đội trưởng đội khách báo không tới được theo L-26 đến L-31; đội phó: 403. Kèo của đội chủ nhà không tự hủy và không tuyển lại; đội chủ nhà tự quyết hủy hay không. |
| V-11 | Thông báo kèo gửi cho đội trưởng và đội phó; xác nhận, hủy, nhắc trận gửi mọi thành viên của các đội trong trận. |
| V-12 | Trang trận hiện hai đội theo dạng "Đội A gặp Đội B"; khi chưa có đối thủ thì "Đội A tìm đối thủ". |

V-09 cần một trường liên hệ cho phía khách: liên hệ của đội chủ nhà là trường liên hệ của kèo; đội đăng ký phải nhập liên hệ
trong yêu cầu (3–100 ký tự). Không lấy email tài khoản thay thế. Nếu đội trưởng đổi sau đó, người mới sửa được liên hệ
này, và trang ghi tên đội trưởng hiện tại.

## Giai đoạn 7: quản trị đầy đủ, hồ sơ, đăng nhập Google (sau MVP)

### Hồ sơ người chơi

| Mã | Tiêu chí |
|---|---|
| P-01 | Sửa tên hiển thị (2–50 ký tự) và giới thiệu (tối đa 300). Email không sửa được. |
| P-02 | Mỗi môn một hồ sơ: trình độ 1–5, các thể thức ưa thích (thuộc môn, không trùng), ghi chú tối đa 300. Lưu lại thay toàn bộ lựa chọn. |
| P-03 | Trang công khai: tên, giới thiệu, hồ sơ môn, tháng tham gia, số trận đã hoàn tất. Không có email, liên hệ, vị trí. |
| P-04 | Chủ kèo thấy trình độ tự khai của người xin ngay ở danh sách duyệt, kèm chữ "tự đánh giá", và mở được hồ sơ. |
| P-05 | Khai trình độ ngoài khoảng của kèo không bị chặn, chỉ hiện nhắc nhở cho người xin trước khi gửi. |

### Đăng nhập Google

| Mã | Tiêu chí |
|---|---|
| G-01 | Thiếu cấu hình thì không hiện nút, endpoint trả 404 hoặc 503, không lỗi 500. |
| G-02 | Chỉ chấp nhận email Google báo đã xác minh. `state` sai, dùng lại, hoặc quá hạn: quay về trang đăng nhập với "Đăng nhập Google chưa thành công. Vui lòng thử lại." |
| G-03 | Email trùng tài khoản đã xác minh: liên kết, giữ mật khẩu. Trùng tài khoản chưa xác minh: liên kết, xác minh email, xóa mật khẩu cũ và thu hồi mọi phiên. |
| G-04 | Tài khoản bị khóa không vào được bằng Google. Bấm hủy ở Google thì về trang đăng nhập, không báo lỗi. |
| G-05 | Tài khoản chỉ dùng Google đặt được mật khẩu qua "Quên mật khẩu". Sau đăng nhập quay về trang đang xem; chỉ chấp nhận đường dẫn nội bộ. |

### Quản trị

| Quyền | Cho phép |
|---|---|
| users.read | Xem, tìm người dùng (thấy email) |
| users.suspend | Khóa, mở khóa |
| roles.manage | Tạo, sửa, xóa vai trò; gán vai trò |
| listings.cancel_any | Xem và hủy kèo bất kỳ |
| sports.manage | Môn và thể thức |
| settings.manage | Cấu hình |
| campaigns.manage | Thông báo hàng loạt |
| audit.read | Nhật ký |

| Mã | Tiêu chí |
|---|---|
| A-01 | Mỗi mục quản trị cần đúng quyền của nó. Tên vai trò không tự cho quyền. Server trả 403; web ẩn mục không có quyền. |
| A-02 | Quyền bị thu hồi có hiệu lực ở request kế tiếp. |
| A-04 | Không tự khóa mình. Không gỡ người cuối cùng có `roles.manage`. Không cấp quyền mà chính mình không có. |
| A-07 | Tắt môn hoặc thể thức: không tạo kèo, đội, theo dõi mới và kèo mở của môn đó không hiện trong danh sách; trận đã nhận người vẫn chạy tiếp. Không xóa cứng. |
| A-08 | Mã môn duy nhất, không đổi sau khi tạo. Tên môn duy nhất. |
| A-09 | Cấu hình: nhắc trận 1–10080 phút; theo dõi 0–1000; bán kính 1–200 km; cửa sổ theo dõi 1–365 ngày; các hạn mức đội; hạn lời mời 1–8760 giờ; giữ thông báo từ 1 ngày. Có hiệu lực không cần khởi động lại. |
| A-10 | Hạ hạn mức không xóa hay đóng thứ đang có, chỉ chặn việc tạo mới. Hai người cùng sửa cấu hình: người lưu sau nhận 409, không ghi đè âm thầm. |
| A-11 | Thông báo hàng loạt: nháp → đang chạy → xong; hủy được khi chưa xong, hủy thì dừng các lượt sau. Người nhận: chọn người, chọn đội, hoặc tất cả, chốt lại ở từng lượt. Mỗi người một bản mỗi lượt dù thuộc nhiều đội. Bỏ qua tài khoản bị khóa. |
| A-12 | Trước khi gửi: xem trước nội dung và số người nhận, rồi xác nhận. Nội dung là văn bản thuần, liên kết chỉ trong ứng dụng. Worker chạy lại không gửi trùng. |
| A-13 | Nhật ký ghi ai, lúc nào, làm gì, với đối tượng nào, trước/sau và lý do. Chỉ đọc. Không chứa mật khẩu, mã, token. |
| A-15 | Gửi một lần (ngay hoặc hẹn giờ) hoặc định kỳ bằng cron năm trường theo múi giờ IANA, mặc định Asia/Ho_Chi_Minh. Cron hoặc múi giờ sai: 422. |
| A-16 | Worker nghỉ qua nhiều mốc: chạy lại chỉ phát một lượt, mốc kế tiếp tính từ hiện tại. |

## Mâu thuẫn và lỗ hổng

| # | Vấn đề | Cách xử lý trong tài liệu này |
|---|---|---|
| 1 | Bản cũ chỉ cho bên liên quan xem kèo đã đóng; brief ban đầu không nói. | Đã chốt theo bản cũ (L-45 đến L-47). |
| 2 | Bản cũ mời đội bằng id người dùng; brief mời theo email, dễ lộ email nào có tài khoản. | Lời mời gắn với email, phản hồi như nhau (T-05, T-06). |
| 3 | Đăng ký trả `EMAIL_TAKEN`, trong khi quên mật khẩu cố không tiết lộ email tồn tại. | Giữ nguyên vì dễ dùng và có giới hạn tần suất. Chấp nhận có chủ ý. |
| 4 | Đội khách đã được xác nhận mà không đến được thì không có thao tác nào. | Đã chốt: đội trưởng đội khách báo không tới (V-10). Sau MVP. |
| 5 | Kèo open hết hạn ở cutoff dù đã nhận vài người, và chủ kèo không được nhắc. | Đã chốt: nhắc chủ kèo (N-12). |
| 6 | Trận confirmed không tự hoàn tất, nên lịch sử thiếu nếu chủ kèo quên. | Đã chốt: vẫn không tự hoàn tất, chỉ nhắc một lần (N-13). |
| 7 | Tài liệu gốc ghi khoảng giờ gồm hai biên; code và bộ lọc ngày trên web dùng `[from, to)`. | Theo code (M-05), tránh một kèo lúc 0:00 thuộc hai ngày. |
| 8 | Tài liệu gốc ghi chỉ đội trưởng nhận/cho liên hệ, nhưng không có nơi lưu liên hệ của đội khách. | Đội khách nhập liên hệ trong yêu cầu. |
| 9 | Kèo dev cũ được gán tọa độ trung tâm TP.HCM nên khoảng cách sai. | Chỉ là dữ liệu dev; tester không dùng kèo cũ để kiểm tra khoảng cách. |
