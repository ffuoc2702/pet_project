//! Quy tắc nghiệp vụ thuần: không I/O, không framework, không đọc đồng hồ hệ thống.

pub mod account;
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
