//! Quy tắc nghiệp vụ thuần: không I/O, không framework, không đọc đồng hồ hệ thống.

pub mod account;
pub mod geo;
pub mod listing;
pub mod watch;

/// Việt Nam dùng một múi giờ quanh năm, không có giờ mùa hè.
pub const VIETNAM: chrono::FixedOffset =
    chrono::FixedOffset::east_opt(7 * 3600).expect("độ lệch hợp lệ");

/// Một trường nhập liệu không hợp lệ. `field` trùng tên trường trong JSON của API.
#[derive(Debug, Clone, PartialEq, Eq)]
pub struct Violation {
    pub field: &'static str,
    pub message: &'static str,
}

/// Gom mọi lỗi nhập liệu để người dùng sửa một lượt thay vì từng lỗi một.
#[derive(Default)]
pub(crate) struct Checker(Vec<Violation>);

impl Checker {
    pub fn require(&mut self, valid: bool, field: &'static str, message: &'static str) {
        if !valid {
            self.0.push(Violation { field, message });
        }
    }

    pub fn finish<T>(self, value: T) -> Result<T, Vec<Violation>> {
        if self.0.is_empty() { Ok(value) } else { Err(self.0) }
    }
}

pub(crate) fn length_in(text: &str, range: std::ops::RangeInclusive<usize>) -> bool {
    range.contains(&text.chars().count())
}

/// Kiểm tra một trường chỉ có một dòng: đủ dài và không có ký tự điều khiển hay ký tự ẩn, thứ dùng
/// để giả tên người khác hoặc chèn thêm dòng vào email.
pub(crate) fn check_line(
    check: &mut Checker,
    text: &str,
    range: std::ops::RangeInclusive<usize>,
    field: &'static str,
    message: &'static str,
) {
    if text_in(text, range) {
        check.require(!has_hidden_char(text), field, "Có ký tự ẩn không dùng được, hãy gõ lại.");
    } else {
        check.require(false, field, message);
    }
}

fn has_hidden_char(text: &str) -> bool {
    let mut chars = text.chars().peekable();
    while let Some(c) = chars.next() {
        // Ký tự nối U+200D hợp lệ khi ghép emoji, ví dụ người chơi bóng nữ.
        let joins_emoji = c == '\u{200d}'
            && chars.peek().is_some_and(|&next| next > '\u{2000}' && !next.is_alphanumeric());
        if is_invisible(c) && !matches!(c, ' ' | '\u{a0}') && !joins_emoji {
            return true;
        }
    }
    false
}

/// Như `length_in` nhưng độ dài tối thiểu chỉ tính ký tự nhìn thấy được, để tên hay tiêu đề
/// không thể trông như bỏ trống.
pub(crate) fn text_in(text: &str, range: std::ops::RangeInclusive<usize>) -> bool {
    let visible = text.chars().filter(|&c| !is_invisible(c)).count();
    length_in(text, range.clone()) && visible >= *range.start()
}

fn is_invisible(c: char) -> bool {
    c.is_whitespace()
        || c.is_control()
        || matches!(c,
            '\u{ad}' | '\u{34f}' | '\u{61c}' | '\u{115f}'..='\u{1160}' | '\u{180b}'..='\u{180f}'
            | '\u{200b}'..='\u{200f}' | '\u{202a}'..='\u{202e}' | '\u{2060}'..='\u{206f}'
            | '\u{2800}' | '\u{3164}' | '\u{feff}' | '\u{ffa0}' | '\u{e0000}'..='\u{e0fff}')
}
