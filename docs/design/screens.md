# Bố cục màn hình

Hướng dẫn cho người làm `web/src/features`. Component nằm ở `web/src/components`; xem trước mọi trạng thái ở
`/dev/components` (chỉ có trong môi trường dev). Nền tảng màu, chữ và chuyển động ở [system.md](system.md).

## Quy tắc chung

- **Mốc bố cục.** Dưới 1024px (`lg`) là một cột có thanh điều hướng dưới; từ 1024px trở lên mới chia cột.
- **Đầu trang.** Trang chính dùng `PageHeader`. Mảng vàng lớn (`field`) chỉ dành cho trang tìm kèo và đầu trang chi
  tiết. Trang làm việc (của tôi, theo dõi, quản trị) nền trắng, để mắt tập trung vào dữ liệu.
- **Chữ biển hiệu.** Tiêu đề trên mảng vàng dùng `sign-title` (chữ có bóng sơn đỏ), từ 40px. Tiêu đề trên nền trắng dùng
  `display`, không có bóng.
- **Một nút chính mỗi màn hình.** Các nút còn lại dùng `outline` hoặc `ghost`. Hành động mất dữ liệu nằm cuối và dùng
  `ConfirmAction`.
- **Thao tác chính trên điện thoại** nằm trong `ActionDock`: nó tự tránh thanh điều hướng dưới và vùng an toàn của máy.
- **Danh sách là hàng, không phải lưới thẻ.** Kèo so với nhau theo giờ, nên giờ luôn thẳng một cột. Thẻ có viền chỉ dùng
  cho thứ đứng riêng (khung hành động, bản xem trước).
- **Trạng thái không chỉ bằng màu.** `ListingStatus` và `RequestStatus` luôn có chữ và ký hiệu.
- **Nội dung chính không quá 72rem** (`gutter`), đoạn văn không quá `max-w-prose`.

## 1. Tìm kèo `/`

Thứ tự ưu tiên: giờ → sân và khoảng cách → còn chỗ → trình độ, chi phí. Người quay lại hằng ngày cần thấy kèo ngay, nên
phần giới thiệu phải thấp.

### Điện thoại

```
┌───────────────────────────┐
│ [áo] MATCHING SPORTS     ◯│  Shell
├───────────────────────────┤
│ TÌM KÈO CÒN CHỖ           │  mảng vàng, thấp (tối đa ~210px), không có hình sân
│ [ Sân, quận, thành phố  🔍]│
├───────────────────────────┤
│ [Lọc ②] Hôm nay Ngày mai →│  dính trên khi cuộn: FilterDrawer + chip ngày
├───────────────────────────┤
│ 12 kèo gần bạn · 5 km     │
│ HÔM NAY, THỨ NĂM 24/12    │
│ 18:00  Thiếu 2 người…     │  ListingRow
│ 90 ph  Sân Tao Đàn · 1,2km│
│        👕👕◌◌ Còn 2/4 chỗ  │
│        ( ▤ Danh sách │ ◫ Bản đồ )│  ViewSwitch nổi, giữa, trên thanh điều hướng
└───────────────────────────┘
```

- `FilterDrawer` chứa: môn, thể thức, ngày, trình độ, giới tính cần tìm, bán kính. Nút cuối ghi số kết quả:
  "Xem 12 kèo". Hàng chip bên ngoài chỉ giữ ngày, vì đó là lựa chọn đổi nhiều nhất.
- Chế độ bản đồ: bản đồ chiếm toàn bộ phần dưới thanh lọc (`h-[calc(100dvh-…)]`). Chạm ghim thì `MapPin` chuyển sang
  `selected` và một `ListingRow` hiện trong khung ở đáy, vuốt ngang để sang kèo kế tiếp. Không mở trang ngay.
- `view=map` nằm trên URL, cùng bộ lọc. Đổi chế độ xem không được làm mất bộ lọc.
- Chưa cho phép vị trí: vẫn hiện toàn bộ kèo, kèm nút "Gần tôi". Chỉ xin quyền khi người dùng bấm nút này.
- Bị từ chối quyền: một dòng chữ tại chỗ, "Trình duyệt đang chặn vị trí. Hãy gõ tên khu vực." Không dùng hộp thoại.

### Máy tính

```
┌──────────────────────────────────────────────────────────────┐
│ MATCHING SPORTS  Tìm kèo  Kèo của tôi  Theo dõi  [+Tạo] 🔔 ◯  │
├──────────────────────────────────────────────────────────────┤
│ TÌM KÈO CÒN CHỖ   [ Sân, quận, thành phố        ] [Tìm]       │  vàng, một hàng, ~150px
├──────────────────────────────────────────────────────────────┤
│ Môn ▾  Ngày ▾  Trình độ ▾  Giới tính ▾  5 km ▾    Bỏ bộ lọc   │  dính trên
├────────────────────────────────────┬─────────────────────────┤
│ 12 kèo gần bạn                     │                         │
│ HÔM NAY, THỨ NĂM 24/12             │      bản đồ dính        │
│ 18:00  Thiếu 2 người…   Còn 2/4 chỗ│   (sticky, cao hết      │
│ 19:30  …                           │    phần còn lại)        │
└────────────────────────────────────┴─────────────────────────┘
```

- Lưới `lg:grid-cols-[minmax(0,1fr)_minmax(0,26rem)] xl:grid-cols-[minmax(0,1fr)_minmax(0,34rem)]`. Danh sách và bản đồ
  hiện cùng lúc theo mặc định: khi bản đồ bị giấu sau một nút, nhiều người không tìm ra nó
  ([Baymard](https://baymard.com/blog/accommodations-split-view)).
- Rê chuột hoặc focus vào hàng thì ghim tương ứng sang `selected`, và ngược lại. Bản đồ không tự di chuyển khi rê chuột.
- Kéo bản đồ xong hiện nút "Tìm ở khu vực này"; không tự tải lại.
- Đang tìm theo khoảng cách thì danh sách không gom theo ngày; mỗi hàng ghi ngày cạnh giờ.
- Hình `Court` chỉ dùng khi khách chưa đăng nhập và chưa có bộ lọc nào, từ `lg` trở lên.

### Trạng thái

| Trường hợp | Hiển thị |
| --- | --- |
| Đang tải lần đầu | `ListSkeleton`; bản đồ có nền `muted`, không có vòng xoay riêng |
| Đổi bộ lọc | Giữ danh sách cũ ở độ mờ 60% cho tới khi có dữ liệu mới |
| Không có kết quả | `EmptyState`: "Chưa có kèo nào khớp", nút chính "Theo dõi bộ lọc này" (sang `/watches` với dữ liệu điền sẵn), nút phụ "Bỏ bộ lọc" |
| Bản đồ lỗi | Danh sách vẫn dùng được; vùng bản đồ ghi "Không tải được bản đồ" và nút thử lại |

## 2. Tạo và sửa kèo `/listings/new`, `/listings/:id/edit`

Một trang chia ba mục, đủ ngắn để không cần chia bước. Thứ tự theo cách người ta rủ nhau: chơi gì, lúc nào → ở đâu → cần ai.

| Mục | Ô bắt buộc | Ghi chú |
| --- | --- | --- |
| Buổi chơi | Môn và thể thức, tiêu đề, ngày, giờ bắt đầu, thời lượng | Ngày và giờ cùng một hàng ở điện thoại. Hạn nhận người là một câu, "Nhận người đến 17:00, thứ Bảy", cùng nút "Đổi" mở ô nhập; mặc định 2 giờ trước giờ chơi |
| Địa điểm | Ô tìm sân, bản đồ có `DropPin` kéo được, tên sân, khu vực, tỉnh/thành | Chọn gợi ý thì điền sẵn các ô chữ; sửa chữ không làm mất ghim. Luôn thả ghim được khi không thấy sân |
| Người chơi | Cần thêm mấy người, trình độ từ/đến (kèm `LevelRange`), chi phí, liên hệ | Dưới ô liên hệ: "Chỉ người đã có chỗ thấy, sau khi bạn xác nhận trận." |

**Ô không bắt buộc** nằm trong một `MoreFields` duy nhất ở cuối mục Người chơi, gập sẵn:

- Tiêu đề "Chi tiết thêm". Dòng tóm tắt khi chưa nhập: "Phí nữ, giới tính, loại cầu, đã đặt sân". Đã nhập thì tóm tắt chính
  giá trị: "Nữ 40.000đ · Chỉ nam · Hải Yến S70 · Đã đặt sân".
- Bên trong, theo thứ tự: cách tính phí (`ChoiceGroup`: "Mức cố định", "Chia đều"), phí cho nữ (để trống là như nhau), giới tính cần
  tìm (`ChoiceGroup`: "Nam", "Nữ"; không chọn là ai cũng được), loại cầu hoặc bóng, "Đã đặt sân" (`Switch`), ghi chú.
- Chọn "Chia đều" thì nhãn ô phí bên ngoài đổi thành "Mỗi người khoảng".
- Có lỗi ở ô bên trong thì truyền `open`.

Bố cục:

- Điện thoại: `ActionDock` chứa nút "Đăng kèo" rộng hết hàng. Thanh điều hướng dưới tự ẩn ở trang này.
- Máy tính: `lg:grid-cols-[minmax(0,1fr)_24rem]`; cột phải là bản xem trước dính trên, trên nền `sign`, cập nhật theo lúc gõ.
- Trang sửa: môn và thể thức hiện dạng chữ, không phải ô mờ. Nút chính là "Lưu thay đổi". Có người đang chờ duyệt thì
  `Notice` ở đầu: "2 người đang chờ duyệt sẽ được báo về thay đổi."

## 3. Chi tiết kèo `/listings/:id`

Trang này trả lời ba câu: khi nào và ở đâu, còn chỗ không, tôi phải làm gì tiếp.

### Điện thoại

```
┌───────────────────────────┐
│ mảng vàng                 │
│ Bóng đá sân 5  [Đang nhận]│  ListingStatus
│ THIẾU 3 NGƯỜI ĐÁ SÂN 5    │  sign-title
│ 19:30  thứ Bảy, 26/12     │  giờ dùng `display`, cỡ lớn
├───────────────────────────┤
│ Việc cần làm của tôi      │  chỉ khi có: "Đang chờ chủ kèo duyệt"
│ 👕👕◌  Còn 1/3 chỗ         │  Slots
│ Sân, địa chỉ, bản đồ tĩnh │  nút "Chỉ đường"
│ Trình độ, chi phí, hạn    │
│ Ghi chú                   │
│ Liên hệ                   │
│ Diễn biến kèo             │  StatusTimeline
├───────────────────────────┤
│ [ Xin vào kèo           ] │  ActionDock
└───────────────────────────┘
```

Bấm "Xin vào kèo" mở `Sheet` có ô lời nhắn, để người dùng không phải cuộn xuống tìm form.

### Máy tính

Hai cột `lg:grid-cols-[minmax(0,1fr)_22rem]`. Trái: yêu cầu xin vào (chủ kèo, đặt trên cùng khi
đang có người chờ), bảng thông tin kẻ dòng (trình độ và chi phí đứng đầu, ghi chú ở cuối), sân kèm bản đồ.
Phải, dính trên: `Slots`, khung hành động, liên hệ, `StatusTimeline`. Bỏ `ActionDock` từ `lg`.

### Khung hành động theo vai trò

| Trạng thái | Khách, người chưa xin | Người đã xin | Chủ kèo |
| --- | --- | --- | --- |
| `open` | "Xin vào kèo" (khách: "Đăng nhập để xin vào kèo") | Chờ duyệt: "Rút yêu cầu". Đã nhận: "Rút khỏi kèo" | "Xác nhận với 3 người hiện có" khi đã nhận ≥ 1; "Sửa kèo" khi chưa nhận ai; "Hủy kèo" |
| `matched` | "Kèo đã đủ người" | Trước hạn: "Rút khỏi kèo". Sau hạn: "Báo không tới được" | **"Xác nhận trận"** là nút chính, kèm "Người chơi sẽ thấy liên hệ của bạn"; "Hủy kèo" |
| `confirmed` | "Trận đã được xác nhận" | Liên hệ, "Chỉ đường", "Báo không tới được" | "Hủy kèo"; sau giờ kết thúc: "Hoàn tất trận" là nút chính |
| `completed` | Không xem được | "Trận đã hoàn tất" | "Trận đã hoàn tất" |
| `cancelled` | Không xem được | Lý do hủy trong `StatusTimeline` | như bên trái |
| `expired` | Không xem được | "Kèo hết hạn vì chưa được xác nhận" | như bên trái, nút "Tạo kèo mới" |

- **Người ngoài mở kèo đã kết thúc** nhận 404. Dùng `EmptyState`, không dùng `ErrorState` vì đây không phải sự cố: tiêu đề "Không xem
  được kèo này", nội dung "Kèo có thể đã kết thúc, bị hủy, hoặc đường dẫn không đúng.", nút chính "Xem các kèo đang mở". Khách chưa
  đăng nhập có thêm nút phụ "Đăng nhập", vì họ có thể là người trong trận.
- **Xác nhận với số người hiện có:** `ConfirmAction` không có lý do, không màu đỏ. Tiêu đề "Xác nhận với 3 người?". Mô tả: "Kèo ngừng
  nhận người. 2 yêu cầu đang chờ sẽ được đóng." Nút: "Xác nhận trận".
- **Báo không tới được:** `ConfirmAction` có `reason` và `destructive`. Mô tả: "Chủ kèo được báo ngay. Bạn sẽ không còn xem được liên
  hệ và không lấy lại được chỗ này."
- **Có người báo không tới:** chủ kèo thấy `Notice tone="warning"` ở đầu trang: "An báo không tới được", kèm lý do.
- **`Slots` khi đã xác nhận hoặc hoàn tất** truyền `closed`: ghi "3 người chơi", không vẽ áo trống như đang mời gọi.
- **Chia sẻ:** `ShareButton` cạnh nút chính khi kèo `open`. Nội dung chép: môn, giờ, sân, trình độ, số chỗ, phí. Không có liên hệ.
- **Liên hệ:** người đã có chỗ luôn thấy `ContactPanel`. Chưa có `contact` thì khung tự giải thích khi nào sẽ mở; có rồi thì gọi hoặc
  sao chép được. Người chưa có chỗ không thấy khung này. Chủ kèo thấy liên hệ của chính mình ở phần thông tin.
- Danh sách yêu cầu của chủ kèo: `PlayerCard` với `RequestStatus`, lời nhắn và hai nút "Từ chối", "Nhận". Yêu cầu chờ nằm trên cùng.
- Thông tin tùy chọn (phí nữ, giới tính, loại cầu, đã đặt sân) chỉ hiện khi chủ kèo có nhập.

## 4. Kèo của tôi `/my-listings`

Trả lời "tôi phải làm gì, và trận tới là trận nào".

- `PageHeader`, nút chính "Tạo kèo" (ẩn ở điện thoại vì đã có trên thanh dưới).
- `Tabs`: "Tham gia" và "Tôi tổ chức". Tab chọn nằm trên URL (`?tab=hosting`). Mở lần đầu vào tab đang có việc cần làm.
- Trong mỗi tab: "Sắp tới" rồi "Đã qua", tiêu đề nhóm có gạch dày bên dưới. Nhóm "Đã qua" gập sẵn khi quá 5 dòng.
- Mỗi hàng là `ListingRow` kèm ngày. Nhãn ở cột phải: tab Tham gia dùng `RequestStatus`; khi đã có chỗ thì thay bằng
  `ListingStatus`, vì lúc đó điều cần biết là trận đã được xác nhận chưa. Tab Tôi tổ chức dùng `ListingStatus`.
- Kèo có người chờ duyệt: "3 người đang chờ duyệt", chữ đậm màu `primary`, và xếp lên đầu nhóm Sắp tới.
- Máy tính giữ một cột; không thêm cột phụ chỉ để lấp chỗ.
- Rỗng: tab Tham gia dẫn tới "Tìm kèo", tab Tôi tổ chức dẫn tới "Tạo kèo".

## 5. Thông báo `/notifications`

- `PageHeader`, bên phải là nút `outline` "Đọc tất cả", ẩn khi không có gì chưa đọc.
- `NotificationItem`, gom theo "Hôm nay", "Hôm qua", "Trước đó". Máy tính dùng `SidePage`: tiêu đề ở cột trái, danh sách ở cột phải.
- `urgent` chỉ dùng cho: kèo bị hủy, có người báo không tới, kèo hết hạn. Dùng nhiều hơn thì màu đỏ mất nghĩa.
- Icon theo loại việc: xin vào `UserPlus`, được nhận `Check`, xác nhận trận `CalendarCheck`, nhắc trận `Clock`, hủy `Ban`, theo dõi có
  kèo mới `BellRing`.
- Đánh dấu đã đọc ngay khi bấm, không chờ server; thất bại thì trả lại trạng thái cũ.
- Cuối danh sách: nút "Xem cũ hơn". Tải: `ListSkeleton`. Rỗng: `EmptyState` theo câu ở đặc tả N-07.

## 6. Theo dõi `/watches`

- Hàng: tên môn và thể thức (đậm), "Trong 5 km quanh Quận 7", khoảng ngày; bên phải là `Switch` bật/tắt và menu "Sửa", "Xóa".
- Theo dõi hết hạn chuyển xuống nhóm "Đã hết hạn", không có `Switch`, có nút "Đặt lại ngày".
- Tạo và sửa trong `Sheet` từ đáy ở điện thoại, `Dialog` ở máy tính: môn, thể thức, bản đồ nhỏ với vòng bán kính, khoảng ngày, "Gửi
  cả email" (`Checkbox`). Mở từ kết quả tìm rỗng thì điền sẵn bộ lọc đang dùng.
- Vòng bán kính: nét `primary` 2px, nền `primary` 12%. Đổi bán kính thì bản đồ tự thu phóng cho vừa vòng.
- Xóa dùng `ConfirmAction` không có lý do. Tạm dừng thì không hỏi lại.
- Gần hạn mức (từ 18): dòng chữ nhỏ "Đang bật 18/20 theo dõi" dưới tiêu đề.

## 7. Tài khoản `/account`

`SidePage` với nội dung `max-w-2xl`, các mục cách nhau bằng tiêu đề có gạch, không đóng khung từng mục.

1. `PlayerJersey` cỡ lớn (`size-20`), tên hiển thị, email chỉ đọc.
2. Sửa tên hiển thị. Nút "Lưu" chỉ sáng khi có thay đổi.
3. "Email cho việc gấp" (`Switch`), kèm mô tả: xác nhận trận, hủy kèo, báo không tới, nhắc trận.
4. "Đăng xuất", nút `outline`.

## 8. Quản trị `/admin`

- Chỉ hiện trong menu tài khoản khi `GET /api/me` báo là quản trị viên. Vào thẳng mà không có quyền thì thấy trang "Không có trang này".
- `PageHeader` và `Tabs`: "Người dùng", "Kèo". Ô tìm kiếm ở đầu mỗi tab, giá trị nằm trên URL.
- `DataTable`. Người dùng: tên (`primary`), email, ngày tham gia, trạng thái, nút. Kèo: tiêu đề (`primary`), chủ kèo, giờ chơi, `ListingStatus`, nút.
- "Khóa tài khoản" và "Hủy kèo" dùng `ConfirmAction` với `destructive` và `reason`; mô tả nói rõ ai được báo. "Mở khóa" không cần lý do.
- Tài khoản đang khóa hiện lý do ngay dưới tên, màu `muted-foreground`.
- Điện thoại: `DataTable` tự xếp dọc, không cuộn ngang.

## 9. Đăng nhập, đăng ký

Giữ bố cục hiện tại: máy tính chia đôi với hình sân, điện thoại chỉ có form. Không thêm nội dung quảng cáo.
