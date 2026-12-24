# Báo cáo bảo mật

Ngày 24/12/2026. Kiểm trên binary API đang viết dở (có migration 0003), database và cổng riêng, chỉ trên loopback.
Mã trong ngoặc là ca trong [pentest.py](pentest.py). Lỗi chức năng ở [../qa/bugs.md](../qa/bugs.md).

**Kết luận:** không có lỗi nghiêm trọng hay cao trong phần đã thử. Có 6 lỗi vừa, 8 lỗi thấp. Quản trị, khóa tài khoản, thông báo và
theo dõi kèo chưa có nên chưa được kiểm; phải chạy lại trước khi mở cho người dùng thật.

| Mã | Mức | Lỗi | Khi nào |
|---|---|---|---|
| SEC-01 | Vừa | Người lạ khóa được tài khoản người khác; dò song song vượt ngưỡng 5 lần; mã khóa lộ email có thật | MVP |
| SEC-02 | Vừa | Không có hạn mức tạo kèo và xin lại sau khi bị từ chối | MVP |
| SEC-03 | Vừa | Né giới hạn theo IP bằng IPv6, hoặc bằng X-Forwarded-For khi proxy nối thêm | MVP |
| SEC-04 | Vừa | Dội thư vào một hộp thư bằng email dạng `a1<nan-nhan@x.vn>` | MVP |
| SEC-05 | Vừa | Thiếu CSP và các header bảo mật | MVP |
| SEC-06 | Vừa | Mật khẩu kẻ gian đặt trước vẫn dùng được sau khi chủ email xác minh | MVP |
| SEC-07 | Thấp | Email người nhận bị ghi vào log khi SMTP từ chối | MVP, sửa một dòng |
| SEC-08 | Thấp | Server chạy được với secret mẫu công khai | MVP, sửa nhỏ |
| SEC-09 | Thấp | Tên hiển thị nhận ký tự đảo chiều, vô hình, xuống dòng | MVP, chung với QA-12 |
| SEC-10 | Thấp | Phản hồi riêng tư thiếu `Cache-Control: no-store` | MVP, chung với SEC-05 |
| SEC-11 | Thấp | Người lạ đốt được mã đặt lại mật khẩu của nạn nhân | Để sau |
| SEC-12 | Thấp | Access token còn sống tối đa 15 phút sau khi đặt lại mật khẩu | Cùng tính năng khóa tài khoản |
| SEC-13 | Thấp | Client Photon đi theo chuyển hướng tới địa chỉ nội bộ | Để sau, sửa một dòng |
| SEC-14 | Thấp | CI chưa quét phụ thuộc, action và image chưa ghim theo mã băm | Để sau |

QA-04 (ký tự NUL và ngày cực trị gây 500) cũng tái hiện (I03). Phản hồi không lộ chi tiết; mức thấp về bảo mật.

## Trả lời bốn điểm Tester chuyển

1. **Khóa tài khoản người khác:** vừa, sửa trong MVP (SEC-01).
2. **`ACCOUNT_LOCKED` lộ email:** thấp nếu đứng riêng, vì đăng ký đã trả `EMAIL_TAKEN` và spec chấp nhận điều đó. Cách sửa
   SEC-01 xử lý luôn.
3. **Tạo 60 kèo liên tiếp:** vừa, sửa trong MVP (SEC-02). Khi có email và thông báo thì đây thành công cụ quấy rối.
4. **Thiếu header:** vừa, sửa trong MVP (SEC-05). Chưa có XSS nào để khai thác; đây là lớp chặn dự phòng.

## Lỗi vừa

### SEC-01: khóa đăng nhập theo tài khoản (A11, A12, A14)

- **Bằng chứng:** 5 lần sai từ người lạ, sau đó mật khẩu đúng nhận 403. Gửi 30 lần sai cùng lúc từ 30 IP thì cả 30 được thử,
  vì `login` đọc `locked_until` trước khi băm mật khẩu và chỉ đếm sau đó. Email không tồn tại luôn nhận 401, không bao giờ 403.
- **Ảnh hưởng:** 5 request mỗi 15 phút đủ giữ nạn nhân ngoài cửa. Phiên đang mở không bị ảnh hưởng. Đặt lại mật khẩu mở khóa
  được, nhưng xem SEC-11.
- **Sửa:** bỏ khóa theo tài khoản. Giới hạn theo cặp (email đã chuẩn hóa, IP): 5 lượt, hồi một lượt mỗi 3 phút, tính **trước** khi
  băm, trả 429 như nhau cho email có thật và không. `tower_governor` đang dùng có sẵn bộ đếm theo khóa. Người dò từ nhiều IP
  còn bị chặn bởi mật khẩu tối thiểu 10 ký tự.

### SEC-02: không có hạn mức theo tài khoản (R06, R07)

- **Bằng chứng:** 60/60 kèo tạo thành công từ một tài khoản, một IP. 25/25 vòng xin, bị từ chối, xin lại.
- **Ảnh hưởng:** một tài khoản làm ngập trang tìm kèo, hoặc quấy một chủ kèo; mỗi lượt sau này có thể thành thông báo và email.
- **Sửa:** quy tắc trong `domain`, đếm trong cùng transaction: tối đa 10 kèo chưa kết thúc mỗi người, tối đa 3 yêu cầu của một
  người trong một kèo (tính cả đã rút, bị từ chối). Hạn mức kèo cần khóa dòng `users` để hai lượt tạo song song không cùng lọt.
  Các con số do BA chốt.

### SEC-03: né giới hạn theo IP (R03, R04)

- **Bằng chứng:** với `TRUST_PROXY=true`, 30/30 request lọt khi đổi địa chỉ trong cùng một dải IPv6 /64, và khi client tự đặt phần
  đầu của `X-Forwarded-For` mà proxy chỉ nối thêm. Khi proxy ghi đè header thì chặn đúng (R02). Với `TRUST_PROXY=false`, header
  giả vô tác dụng (R01).
- **Ảnh hưởng:** mất giới hạn cho đăng nhập, gửi mã và tìm địa điểm. Một thuê bao IPv6 thường có cả dải /64. README đã cảnh báo
  chuyện nối thêm, nhưng nối thêm là cách nhiều proxy hoạt động nên dễ cấu hình nhầm.
- **Sửa:** trong `ClientIp`, lấy phần tử **cuối** của `X-Forwarded-For` và rút IPv6 về /64 (trả IPv4 ánh xạ về IPv4).
  Cách này giả định đúng một proxy đứng trước; ghi điều đó vào README.

### SEC-04: dội thư (A18)

- **Bằng chứng:** đăng ký 12 email dạng `a0<nan-nhan@...>` tới `a11<nan-nhan@...>`: 12 thư vào cùng một hộp. `Email::parse` nhận dấu
  `<`, `>`, còn `lettre` hiểu đó là "tên <địa chỉ>".
- **Ảnh hưởng:** vượt giới hạn 5 mã mỗi giờ, chỉ còn giới hạn IP (khoảng 1.200 thư mỗi giờ mỗi IP), làm hại uy tín tên miền gửi thư.
  Một hộp thư cũng mở được vô số tài khoản, kể cả sau khi bị khóa. Nội dung thư cố định nên không dùng để lừa đảo được.
- **Sửa:** `Email::parse` chỉ nhận chữ, số và ``.!#$%&'*+/=?^_`{|}~-`` ở phần trước `@`; chữ, số, `.` và `-` ở tên miền. `mail.rs` dựng
  `Mailbox::new(None, address)` thay vì phân tích chuỗi.

### SEC-05: thiếu header bảo mật (H01, H02)

- **Bằng chứng:** phản hồi không có CSP, `X-Content-Type-Options`, `Referrer-Policy`, HSTS, chống nhúng khung hay `no-store`.
- **Ảnh hưởng:** nếu sau này lọt một lỗi XSS thì không có lớp chặn nào. Nhúng khung ít nguy hiểm vì cookie là SameSite=Strict.
- **Sửa:** thêm lớp `SetResponseHeader` (feature `set-header` của `tower-http`) trong `http.rs`:
  - `Content-Security-Policy: default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data: blob:; connect-src 'self' https://tiles.openfreemap.org; worker-src 'self' blob:; object-src 'none'; base-uri 'none'; form-action 'self'; frame-ancestors 'none'`
  - `X-Content-Type-Options: nosniff`, `Referrer-Policy: strict-origin-when-cross-origin`
  - `Strict-Transport-Security: max-age=31536000` khi `COOKIE_SECURE=true`
  - `Cache-Control: no-store` cho `/api/*` trừ `/api/sports`
- Chính sách CSP này **chưa chạy thử**: phải mở bản đồ sáng và tối trên bản build rồi xem console trước khi chốt.

### SEC-06: chiếm tài khoản đặt trước (A19)

- **Bằng chứng:** kẻ gian đăng ký email của nạn nhân với mật khẩu của mình; nạn nhân nhập mã trong thư; kẻ gian đăng nhập được (200).
- **Ảnh hưởng:** kẻ gian đọc được kèo và liên hệ của nạn nhân. Cần nạn nhân nhập mã cho lần đăng ký không phải của mình. Giao diện
  thường dẫn họ sang quên mật khẩu, và đường đó an toàn vì thay mật khẩu.
- **Sửa:** `verify-email` nhận thêm mật khẩu và kiểm trước khi xác minh. Web đang có mật khẩu từ bước đăng ký hoặc đăng nhập, giữ trong
  bộ nhớ là đủ.

## Lỗi thấp

- **SEC-07 (H05):** `mail.rs` ghi `%error`, trong đó có câu trả lời của SMTP kèm địa chỉ người nhận. Chỉ ghi mã trạng thái
  (`error.status()`). Không thấy mật khẩu, mã, JWT, liên hệ hay nội dung tìm trong log mặc định.
- **SEC-08 (H04):** server khởi động với `JWT_SECRET` chép từ `.env.example` dù `COOKIE_SECURE=true`. Ai đọc repo cũng tự ký được JWT cho
  người dùng bất kỳ nếu bản thật mắc lỗi này. `Config` nên từ chối giá trị bắt đầu bằng `dev-only-` khi `COOKIE_SECURE=true`.
- **SEC-09 (I05):** tên nhận `U+202E`, `U+200B` và xuống dòng, giúp giả tên người khác. Từ chối ký tự điều khiển và ký tự định dạng cho
  mọi trường một dòng (tên, tiêu đề, sân, khu vực, liên hệ). Tiêu đề hiện cũng nhận xuống dòng; cần chặn trước khi đưa vào tiêu đề email.
- **SEC-11 (A10):** 5 lần đoán sai làm hỏng mã thật; 5 lượt "quên mật khẩu" mỗi giờ dùng hết hạn mức của nạn nhân. Dò mã thì
  không khả thi: 25 lượt song song vẫn dừng ở 5 (A09). Bớt nghiêm trọng sau khi sửa SEC-01.
- **SEC-12 (A08):** khóa tài khoản đòi `AuthUser` kiểm database mỗi request. Khi đó thêm mốc `sessions_valid_from` và so với `iat` của JWT.
- **SEC-13 (I10):** chỉ khai thác được khi Photon bị chiếm. Đặt `.redirect(reqwest::redirect::Policy::none())`.
- **SEC-14:** thêm `npm audit` và `cargo audit` vào CI, ghim `actions/*`, `Swatinem/rust-cache` và image gốc theo mã băm.

## Nghi vấn từ đọc code, chưa khai thác

- Bộ đếm của `tower_governor` không được dọn định kỳ nên bộ nhớ có thể tăng theo số IP. Không thử vì gần với DoS.
- `GET /api/listings` không giới hạn tần suất. Nên đặt giới hạn ở proxy.
- `email_codes` và `refresh_tokens` không được dọn; phiên trượt thêm 30 ngày mỗi lần refresh, không có hạn tuyệt đối.
- `RUST_LOG` mức debug có thể ghi URL kèm từ khóa và tọa độ tìm kiếm. Không bật ở production.

## Đã thử, không tìm thấy lỗi

- **Phiên:** JWT `alg none`, sai secret, hết hạn, thiếu `exp`, HS512, sửa payload; cookie; dùng lại và refresh song song; đăng xuất;
  đặt lại mật khẩu thu hồi refresh token; mã dùng một lần, đúng mục đích.
- **Quyền:** mọi endpoint riêng tư trong OpenAPI đòi đăng nhập; sửa, xác nhận, hủy, hoàn tất, duyệt, rút trên kèo người khác; duyệt chéo
  kèo; gán trường nội bộ khi đăng ký, tạo, sửa kèo.
- **Dữ liệu cá nhân:** liên hệ chỉ hiện với chủ kèo và người trong trận đã xác nhận; không trả email người khác; kèo đã đóng trả 404 cho
  người ngoài. Tọa độ sân công khai theo thiết kế.
- **Injection:** SQL qua bộ lọc; SSRF qua ô tìm địa điểm; đọc file ngoài thư mục web; CSRF đăng nhập; CORS; body trên 64 KB.
- **XSS:** 5 lượt mở trang bằng Chromium với mã độc trong tiêu đề, sân, ghi chú, liên hệ, tên và lời nhắn, không chạy.
- **Đồng thời:** nhận vượt chỗ, xin trùng, rút cùng lúc với xác nhận và hủy.
- **Phụ thuộc:** `npm audit` 0 lỗi trên 417 gói. `cargo audit` báo RUSTSEC-2026-0310 là **báo nhầm**: crate nội bộ `domain` trùng tên một crate
  DNS trên crates.io. Cảnh báo thật duy nhất: `chrono` ngừng bảo trì, không phải lỗ hổng.
- **Image và git:** image dựng lúc 16:10 chạy bằng user thường, không có `.env`, source map hay secret. Quét theo mẫu không thấy khóa dịch vụ hay
  private key. `backend/src/MatchingSports.Api/appsettings.Development.json` (commit `b95288f`) có `SigningKey` và `Pepper`, trông như
  giá trị dev; chủ dự án cần chắc chúng chưa từng dùng ở nơi thật.

## Mô hình đe dọa

| Tài sản | Người muốn lấy | Bảo vệ chính |
|---|---|---|
| Liên hệ của chủ kèo | Người lạ, người bị từ chối, bot gom số | Chỉ mở sau xác nhận, kiểm ở `detail` |
| Lịch và nơi chơi của một người | Kẻ theo dõi, quấy rối | Kèo đã đóng bị ẩn; tên công khai, email thì không |
| Tài khoản và phiên | Kẻ dò mật khẩu | Argon2, refresh xoay vòng, cookie HttpOnly |
| Tính đúng của số chỗ | Người dùng gửi song song | `store::lock` |
| Uy tín gửi thư, hạn mức Photon | Bot | Giới hạn tần suất, cache |

Vai trò: khách, người chơi, chủ kèo, quản trị (chưa có). Bề mặt: API công khai, file tĩnh, email gửi đi, lời gọi tới Photon và
OpenFreeMap, proxy đứng trước, database và log của người vận hành.

## Chưa thử

- `/admin`, `grant-admin`, khóa tài khoản, lưu vết, thông báo, theo dõi kèo, nút tắt email: chưa có.
- Nội dung người dùng trong email: hiện email chỉ có mã. Ca M01 tự chạy khi có thư khác.
- Nhãn trên bản đồ với dữ liệu độc: chỉ đọc code (React và nhãn tĩnh, không `setHTML`). Trong lần chạy, bản đồ nền bị chặn mạng nên
  không vẽ. Web đang viết dở, một số trang chưa khớp API mới.
- DoS, proxy HTTPS thật, dịch vụ bên ngoài, lỗ hổng gói hệ điều hành trong image, và Dockerfile bản mới nhất (chưa build).

## Chạy lại

```bash
docker compose up -d --wait
python3 docs/security/pentest.py              # khoảng 15 giây khi chưa có bảng thông báo
python3 docs/security/pentest.py --browser    # thêm XSS bằng Chromium, cần web/node_modules
python3 docs/security/pentest.py --only A,R   # một vài nhóm
```

Lần cuối (có `--browser`): PASS: 32, VULN: 18, NOTE: 2, SKIP: 5. `VULN` là chưa sửa, `NOTE` là rủi ro đã chấp nhận, `SKIP` là chưa có tính năng. Script tự nhận ra cột khóa
tài khoản, bảng thông báo và endpoint `/api/admin`. Riêng quyền trên `/api/watches` và lưu vết (Z11) phải viết thêm khi có hợp đồng.
