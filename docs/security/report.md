# Báo cáo bảo mật

Cập nhật lượt 2, đêm 24/12/2026, trên binary API build lúc 23:20 và bản build web cùng lúc. Database và cổng riêng, chỉ trên loopback.
Mã trong ngoặc là ca trong [pentest.py](pentest.py). Lỗi chức năng ở [../qa/bugs.md](../qa/bugs.md).

**Kết luận:** không có lỗi nghiêm trọng hay cao. 12 lỗi của lượt 1 và SEC-15 đã sửa và được thử lại. Còn mở 5 lỗi thấp.
Chạy nội bộ được; muốn mở công khai thì làm danh sách ngay dưới đây trước.

## Phải làm trước khi mở công khai

1. **Bật lại xác thực email** (`REQUIRE_EMAIL_VERIFICATION=true`). Đang tắt có chủ ý theo yêu cầu chủ dự án. Khi tắt, ai cũng đăng ký được
   bằng email của người khác và tạo tài khoản không giới hạn, nên các hạn mức theo tài khoản mất nhiều tác dụng.
2. **Khi bật lại, thu hồi phiên của tài khoản chưa xác minh** (SEC-17). Câu lệnh ở mục đó.
3. ~~Sửa SEC-15~~: đã xong, thử lại lúc 23:36 (R09, W05, M03, M05 đạt).
4. **Kiểm tài khoản trước khi `grant-admin`** (SEC-16): chủ tài khoản phải tự đăng nhập được và email đã xác minh.
5. **Cấu hình thật:** HTTPS, `COOKIE_SECURE=true`, hai secret ngẫu nhiên, `PUBLIC_URL` đúng. `TRUST_PROXY=true` chỉ khi có **đúng một** proxy đứng
   trước và cổng 8080 không mở ra ngoài. Đặt thêm giới hạn tần suất ở proxy cho `GET /api/listings`.
6. **Xác nhận** `SigningKey`, `Pepper` cũ trong lịch sử git chưa từng dùng ở nơi thật (xem "Image và git").

## Trạng thái

| Mã | Mức | Lỗi | Trạng thái |
|---|---|---|---|
| SEC-15 | Vừa | Tạo rồi hủy kèo liên tục để dội thông báo, email kèm đường dẫn tới người theo dõi | Đã sửa (R09, W05, M03, M05) |
| SEC-16 | Thấp | `grant-admin` nhận tài khoản chưa xác minh email | **Mở**, trước khi công khai |
| SEC-17 | Thấp | Bật lại OTP không chấm dứt phiên của tài khoản chưa xác minh | **Mở**, trước khi công khai |
| SEC-18 | Thấp | Sửa kèo liên tục dội thông báo tới người đang chờ | **Mở**, để sau |
| SEC-11 | Thấp | Người lạ đốt được mã đặt lại mật khẩu của nạn nhân | Hoãn |
| SEC-14 | Thấp | CI chưa quét phụ thuộc, action và image chưa ghim theo mã băm | Hoãn |
| SEC-01 | Vừa | Khóa tài khoản người khác, dò song song | Đã sửa (A11, A12, A14, A21, A22) |
| SEC-02 | Vừa | Không có hạn mức tạo kèo và xin lại | Đã sửa (R06, R07, R08); phần tạo rồi hủy chuyển sang SEC-15 |
| SEC-03 | Vừa | Né giới hạn bằng IPv6 hoặc X-Forwarded-For | Đã sửa (R01–R04) |
| SEC-04 | Vừa | Dội thư bằng email biến thể | Đã sửa (A18) |
| SEC-05 | Vừa | Thiếu header bảo mật | Đã sửa (H01, X02, X03) |
| SEC-06 | Vừa | Chiếm tài khoản đặt trước | Đã sửa khi OTP bật (A19) |
| SEC-07 | Thấp | Email người nhận trong log | Đã sửa (H05) |
| SEC-08 | Thấp | Chạy được với secret mẫu | Đã sửa (H04) |
| SEC-09 | Thấp | Ký tự ẩn trong tên và tiêu đề | Đã sửa (I05, M01) |
| SEC-10 | Thấp | Thiếu `no-store` | Đã sửa (H02) |
| SEC-12 | Thấp | Access token sống sau khi đặt lại mật khẩu | Đã sửa (A08) |
| SEC-13 | Thấp | Client Photon đi theo chuyển hướng | Đã sửa (I10) |

QA-04 (ký tự NUL gây 500) cũng đã sửa (I03).

## Lỗi còn mở

### SEC-15 (vừa): dội thông báo tới người theo dõi (W05, M03, M05, R09)

- **Bằng chứng:** hạn mức chỉ đếm kèo đang mở, nên 40/40 vòng tạo rồi hủy đều được. Một tài khoản, 3 vòng mỗi vòng 10 kèo: nạn nhân nhận
  30 thông báo và 3 email sau khoảng 35 giây. Tiêu đề chứa `https://...` nằm nguyên trong email gửi tới người lạ.
- **Ảnh hưởng:** quấy rối và gửi đường dẫn lừa đảo bằng tên miền của mình tới mọi người theo dõi trong khu vực. Khi OTP tắt, tài khoản chưa
  xác minh không nhận email, nhưng vẫn nhận thông báo.
- **Sửa (đã giao Backend):** tối đa 20 kèo tạo trong 24 giờ, kể cả đã hủy; từ chối `://` và `www.` trong tiêu đề và tên sân, cả khi tạo lẫn khi sửa.
- **Đóng khi:** R09, W05, M03 và M05 đều PASS. Bản sửa chưa có trong lần chạy dưới đây.

### SEC-16 (thấp): cấp quyền nhầm người (B04)

- **Bằng chứng:** `api grant-admin` thành công với tài khoản chưa xác minh email.
- **Ảnh hưởng:** nếu ai đó đã đăng ký trước bằng email của người sắp làm quản trị thì họ nhận quyền. Cần người vận hành sơ ý, nhưng hậu quả lớn.
- **Sửa:** từ chối khi `email_verified = false`. Lúc OTP còn tắt, đi qua "Quên mật khẩu" sẽ xác minh email.

### SEC-17 (thấp): phiên cũ khi bật lại OTP (B03)

- **Bằng chứng:** đăng nhập lúc OTP tắt, sau đó server có OTP bật vẫn cho refresh (200). Phiên trượt 30 ngày nên có thể sống mãi.
- **Sửa:** chạy một lần khi bật lại:

```sql
BEGIN;
UPDATE users SET sessions_valid_from = now() WHERE NOT email_verified;
UPDATE refresh_tokens SET revoked_at = now() WHERE revoked_at IS NULL
  AND user_id IN (SELECT id FROM users WHERE NOT email_verified);
COMMIT;
```

### SEC-18 (thấp): dội thông báo bằng cách sửa kèo (R10)

40 lần đổi tiêu đề tạo 40 thông báo cho người đang chờ. Chỉ trong ứng dụng, chỉ tới người đã xin vào. Sửa: bỏ qua khi người đó còn thông báo
"Kèo vừa thay đổi" chưa đọc của cùng kèo.

## Rủi ro đã chấp nhận hoặc cần biết

- Đăng ký trả `EMAIL_TAKEN` (spec giữ nguyên); "quên mật khẩu" nhanh chậm khác nhau vài mili giây (A15, A17).
- Dò mật khẩu phân tán: 30 IP được thử 30 lần (A20). Đổi lại, người lạ không khóa được tài khoản. Nên chặn mật khẩu phổ biến khi có thời gian;
  hiện chỉ đòi 10 ký tự.
- Quản trị viên khóa được quản trị viên khác; CLI không có lệnh mở khóa, khi cần phải sửa trong database.
- Nhật ký không có API để sửa hay xóa, nhưng ai có quyền database thì sửa được.

## Chi tiết lượt 1

Bằng chứng dưới đây là của lượt 1, trước khi sửa; giữ lại để đối chiếu. Trạng thái xem bảng trên.

### Lỗi vừa

#### SEC-01: khóa đăng nhập theo tài khoản (A11, A12, A14)

- **Bằng chứng:** 5 lần sai từ người lạ, sau đó mật khẩu đúng nhận 403. Gửi 30 lần sai cùng lúc từ 30 IP thì cả 30 được thử,
  vì `login` đọc `locked_until` trước khi băm mật khẩu và chỉ đếm sau đó. Email không tồn tại luôn nhận 401, không bao giờ 403.
- **Ảnh hưởng:** 5 request mỗi 15 phút đủ giữ nạn nhân ngoài cửa. Phiên đang mở không bị ảnh hưởng. Đặt lại mật khẩu mở khóa
  được, nhưng xem SEC-11.
- **Sửa:** bỏ khóa theo tài khoản. Giới hạn theo cặp (email đã chuẩn hóa, IP): 5 lượt, hồi một lượt mỗi 3 phút, tính **trước** khi
  băm, trả 429 như nhau cho email có thật và không. `tower_governor` đang dùng có sẵn bộ đếm theo khóa. Người dò từ nhiều IP
  còn bị chặn bởi mật khẩu tối thiểu 10 ký tự.

#### SEC-02: không có hạn mức theo tài khoản (R06, R07)

- **Bằng chứng:** 60/60 kèo tạo thành công từ một tài khoản, một IP. 25/25 vòng xin, bị từ chối, xin lại.
- **Ảnh hưởng:** một tài khoản làm ngập trang tìm kèo, hoặc quấy một chủ kèo; mỗi lượt sau này có thể thành thông báo và email.
- **Sửa:** quy tắc trong `domain`, đếm trong cùng transaction: tối đa 10 kèo chưa kết thúc mỗi người, tối đa 3 yêu cầu của một
  người trong một kèo (tính cả đã rút, bị từ chối). Hạn mức kèo cần khóa dòng `users` để hai lượt tạo song song không cùng lọt.
  Các con số do BA chốt.

#### SEC-03: né giới hạn theo IP (R03, R04)

- **Bằng chứng:** với `TRUST_PROXY=true`, 30/30 request lọt khi đổi địa chỉ trong cùng một dải IPv6 /64, và khi client tự đặt phần
  đầu của `X-Forwarded-For` mà proxy chỉ nối thêm. Khi proxy ghi đè header thì chặn đúng (R02). Với `TRUST_PROXY=false`, header
  giả vô tác dụng (R01).
- **Ảnh hưởng:** mất giới hạn cho đăng nhập, gửi mã và tìm địa điểm. Một thuê bao IPv6 thường có cả dải /64. README đã cảnh báo
  chuyện nối thêm, nhưng nối thêm là cách nhiều proxy hoạt động nên dễ cấu hình nhầm.
- **Sửa:** trong `ClientIp`, lấy phần tử **cuối** của `X-Forwarded-For` và rút IPv6 về /64 (trả IPv4 ánh xạ về IPv4).
  Cách này giả định đúng một proxy đứng trước; ghi điều đó vào README.

#### SEC-04: dội thư (A18)

- **Bằng chứng:** đăng ký 12 email dạng `a0<nan-nhan@...>` tới `a11<nan-nhan@...>`: 12 thư vào cùng một hộp. `Email::parse` nhận dấu
  `<`, `>`, còn `lettre` hiểu đó là "tên <địa chỉ>".
- **Ảnh hưởng:** vượt giới hạn 5 mã mỗi giờ, chỉ còn giới hạn IP (khoảng 1.200 thư mỗi giờ mỗi IP), làm hại uy tín tên miền gửi thư.
  Một hộp thư cũng mở được vô số tài khoản, kể cả sau khi bị khóa. Nội dung thư cố định nên không dùng để lừa đảo được.
- **Sửa:** `Email::parse` chỉ nhận chữ, số và ``.!#$%&'*+/=?^_`{|}~-`` ở phần trước `@`; chữ, số, `.` và `-` ở tên miền. `mail.rs` dựng
  `Mailbox::new(None, address)` thay vì phân tích chuỗi.

#### SEC-05: thiếu header bảo mật (H01, H02)

- **Bằng chứng:** phản hồi không có CSP, `X-Content-Type-Options`, `Referrer-Policy`, HSTS, chống nhúng khung hay `no-store`.
- **Ảnh hưởng:** nếu sau này lọt một lỗi XSS thì không có lớp chặn nào. Nhúng khung ít nguy hiểm vì cookie là SameSite=Strict.
- **Sửa:** thêm lớp `SetResponseHeader` (feature `set-header` của `tower-http`) trong `http.rs`:
  - `Content-Security-Policy: default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data: blob:; connect-src 'self' https://tiles.openfreemap.org; worker-src 'self' blob:; object-src 'none'; base-uri 'none'; form-action 'self'; frame-ancestors 'none'`
  - `X-Content-Type-Options: nosniff`, `Referrer-Policy: strict-origin-when-cross-origin`
  - `Strict-Transport-Security: max-age=31536000` khi `COOKIE_SECURE=true`
  - `Cache-Control: no-store` cho `/api/*` trừ `/api/sports`
- Lượt 2 đã chạy CSP trên bản build: không trang nào bị chặn nhầm (X02).

#### SEC-06: chiếm tài khoản đặt trước (A19)

- **Bằng chứng:** kẻ gian đăng ký email của nạn nhân với mật khẩu của mình; nạn nhân nhập mã trong thư; kẻ gian đăng nhập được (200).
- **Ảnh hưởng:** kẻ gian đọc được kèo và liên hệ của nạn nhân. Cần nạn nhân nhập mã cho lần đăng ký không phải của mình. Giao diện
  thường dẫn họ sang quên mật khẩu, và đường đó an toàn vì thay mật khẩu.
- **Sửa:** `verify-email` nhận thêm mật khẩu và kiểm trước khi xác minh. Web đang có mật khẩu từ bước đăng ký hoặc đăng nhập, giữ trong
  bộ nhớ là đủ.

### Lỗi thấp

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

- **Quản trị (P01–P10, Z02, Z09):** người thường nhận 403 ở mọi endpoint; `PATCH /api/me` bỏ qua `isAdmin`, email, id; gỡ quyền có hiệu lực ngay;
  quản trị viên không thấy liên hệ; mỗi thao tác đúng một dòng nhật ký, kể cả khi bấm song song.
- **Khóa tài khoản:** hiệu lực ngay với me, refresh, đăng nhập, tạo kèo. Phiên cấp cùng lúc với lệnh khóa đều chết; mở khóa không làm phiên cũ sống lại.
- **Thông báo và theo dõi (Z10, P11, W01–W04):** không đọc, sửa, xóa được của người khác; chủ kèo không thấy ai theo dõi hay tọa độ của họ; 40 lượt
  tạo và 10 lượt bật lại song song vẫn dừng ở 20.
- **Email (M01, M02, M04):** văn bản thuần, không chèn được header hay thư mới; tắt email có tác dụng.
- **Phiên:** JWT `alg none`, sai secret, hết hạn, thiếu `exp`, HS512, sửa payload; cookie; dùng lại và refresh song song; đăng xuất;
  đặt lại mật khẩu thu hồi refresh token; mã dùng một lần, đúng mục đích.
- **Quyền:** mọi endpoint riêng tư trong OpenAPI đòi đăng nhập; sửa, xác nhận, hủy, hoàn tất, duyệt, rút trên kèo người khác; duyệt chéo
  kèo; gán trường nội bộ khi đăng ký, tạo, sửa kèo.
- **Dữ liệu cá nhân:** liên hệ chỉ hiện với chủ kèo và người trong trận đã xác nhận; không trả email người khác; kèo đã đóng trả 404 cho
  người ngoài. Tọa độ sân công khai theo thiết kế.
- **Injection:** SQL qua bộ lọc; SSRF qua ô tìm địa điểm; đọc file ngoài thư mục web; CSRF đăng nhập; CORS; body trên 64 KB.
- **XSS:** 8 trang của bản build mở bằng Chromium, gồm thông báo và quản trị, với mã độc trong mọi trường chữ (X01).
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

Vai trò: khách, người chơi, chủ kèo, quản trị. Bề mặt: API công khai, file tĩnh, email gửi đi, lời gọi tới Photon và
OpenFreeMap, proxy đứng trước, database và log của người vận hành.

## Chưa thử

- Bản đồ với dữ liệu OpenFreeMap thật: script thay bằng một style tối thiểu để không gọi ra ngoài.
- DoS, proxy HTTPS thật, dịch vụ bên ngoài, lỗ hổng gói hệ điều hành, và image mới nhất (chưa build; image đã xem là bản 16:10).

## Chạy lại

```bash
docker compose up -d --wait
python3 docs/security/pentest.py              # khoảng 3 phút, vì phải đợi worker
python3 docs/security/pentest.py --browser    # thêm XSS và CSP trên bản build, cần web/node_modules
python3 docs/security/pentest.py --only A,R   # một vài nhóm
```

Lần cuối (có `--browser`): PASS: 77, VULN: 7, NOTE: 4, SKIP: 0. `VULN` là chưa sửa, `NOTE` là rủi ro đã chấp nhận hoặc hoãn. Server thử đặt rõ
`REQUIRE_EMAIL_VERIFICATION=true`; nhóm B dùng server thứ hai với OTP tắt.
