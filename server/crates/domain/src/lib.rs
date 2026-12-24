//! Quy tắc nghiệp vụ thuần: không I/O, không framework, không đọc đồng hồ hệ thống.

pub mod account;
pub mod geo;
pub mod listing;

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
