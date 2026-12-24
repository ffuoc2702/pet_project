# Hệ thống thiết kế

Bản sắc: biển hiệu kẻ tay Việt Nam. Ba đặc điểm lấy từ biển thật: mảng sơn phẳng, đường chỉ kẻ lùi vào trong mép biển, và bóng
sơn lệch của chữ. Tham khảo: [Phudu của Dương Trần](https://github.com/duongtrtype/DTPhudu),
[Lost Type, Saigoneer](https://saigoneer.com/saigon-arts-culture/13948-lost-type-capturing-the-essence-of-vietnam-s-street-signage-through-modern-typeface).

Nguồn chuẩn là `web/src/index.css`. Không ghi mã màu trong màn hình; thiếu token thì thêm vào đó.

## Màu

| Token | Dùng cho |
| --- | --- |
| `sun` | Sơn vàng, giống nhau ở cả hai chế độ: nút "Tạo kèo", trạng thái đang chờ |
| `signal` | Sơn đỏ: số chưa đọc, ghim đang chọn. Luôn đi với chữ trắng |
| `field`, `field-title` | Mảng lớn đầu trang. Sáng: vàng, chữ coban. Tối: coban, chữ vàng |
| `bar`, `bar-foreground`, `bar-muted` | Thanh điều hướng và chân trang |
| `primary` | Nút chính, đường dẫn, mục đang chọn |
| `success`, `success-soft` | Đã có chỗ, đã xác nhận |
| `destructive`, `destructive-soft` | Hủy, từ chối, lỗi. Chữ trên nền đặc dùng `destructive-foreground` |
| `input` | Viền ô nhập và thứ bấm được. `border` chỉ để ngăn cách, không đủ tương phản cho viền điều khiển |

Tỉ lệ tương phản đo theo WCAG 2 (chữ cần 4,5; viền điều khiển và hình cần 3):

| Chữ hoặc nét / nền | Sáng | Tối |
| --- | --- | --- |
| `foreground` / `background` | 15,73 | 16,17 |
| `muted-foreground` / `background` | 6,41 | 8,88 |
| `muted-foreground` / `secondary` | 5,68 | 6,84 |
| `primary-foreground` / `primary` | 8,37 | 10,01 |
| `primary` / `background` | 8,37 | 11,67 |
| `primary` / `secondary` | 7,41 | 8,99 |
| `destructive` / `background` | 5,66 | 7,22 |
| `destructive` / `destructive-soft` | 4,95 | 5,92 |
| `destructive-foreground` / `destructive` | 5,66 | 6,19 |
| `success` / `success-soft` | 5,29 | 7,48 |
| `field-title` / `field` | 5,32 | 7,19 |
| `field-foreground` / `field` | 10,01 | 9,96 |
| `bar-muted` / `bar` | 6,24 | 9,59 |
| `sun-foreground` / `sun` | 10,01 | 10,01 |
| trắng / `signal` | 5,66 | 5,66 |
| trắng / `pin-full` | 6,41 | 6,41 |
| trắng / `court` | 8,37 | 7,47 |
| `input` / `background` | 3,37 | 4,45 |
| `input` / `card` | 3,37 | 3,98 |
| `sun` / `bar` | 5,32 | 10,63 |

## Chữ

- `sign-title`: Phudu có bóng sơn, chỉ trên nền `field`, từ 40px.
- `display`: Phudu, tiêu đề và giờ chơi, từ 20px.
- Còn lại: Be Vietnam Pro 400, 500, 600, 700. Nhỏ nhất 14px, trừ nhãn thanh điều hướng dưới 12px và số trên huy hiệu.
- Số trong cột và giờ thêm `tabular-nums`.

## Hình khối

- Bo góc: 4,8px cho nhãn, 6,4px cho nút và ô, 8px cho khung, 11,2px cho mép trên ngăn kéo. Hình tròn chỉ dùng cho cụm ghim bản đồ, công tắc và chấm chưa đọc.
- `sign`: khung có đường chỉ bên trong, cho trạng thái rỗng và bản xem trước. Mỗi màn hình tối đa một khung.
- `board-edge`: mép dưới sẫm của nút đặc; nhấn xuống thì mất.
- `shadow-float`: chỉ cho thứ nổi thật trên nội dung (menu, hộp thoại, ghim, nút chuyển bản đồ). Khung trong trang không đổ bóng.
- Khoảng cách theo bước 4px. Giữa các mục trong trang 40px; trong một mục 20px; giữa nhãn và ô 8px.

## Chuyển động

Đổi màu 150ms; nút xoay và vạch chọn 200ms `ease-out`; ngăn kéo mở 300ms, đóng 200ms. Không có hoạt ảnh khi cuộn hay khi tải trang.
`prefers-reduced-motion` rút mọi hoạt ảnh còn 1ms.

## Điều hướng

`web/src/app/shell.tsx`, danh sách `destinations`. Dưới 1024px dùng thanh dưới; `--dock` là chiều cao của nó, thứ dính đáy phải đặt
`bottom-(--dock)` (`ActionDock` đã làm sẵn). Trang nhập liệu trong `focusedPages` ẩn thanh này.

## Áo đấu

Áo đặc là có người, áo nét đứt là còn trống. `PlayerJersey` là một người nên thay cho ảnh đại diện. Không dùng áo để trang trí việc khác.
