use crate::{Checker, Violation, length_in, text_in};

/// Email đã chuẩn hóa; hai cách viết hoa/thường khác nhau là cùng một tài khoản.
#[derive(Debug, Clone, PartialEq, Eq)]
pub struct Email(String);

impl Email {
    /// Chỉ loại lỗi gõ rõ ràng. Mã xác minh mới là bằng chứng email có thật.
    pub fn parse(raw: &str) -> Option<Self> {
        let email = raw.trim().to_lowercase();
        let (local, host) = email.split_once('@')?;
        let valid = email.len() <= 254
            && !local.is_empty()
            && !host.contains('@')
            && host.contains('.')
            && !host.starts_with('.')
            && !host.ends_with('.')
            && !email.chars().any(|c| c.is_whitespace() || c.is_control());
        valid.then_some(Self(email))
    }

    pub fn as_str(&self) -> &str {
        &self.0
    }
}

#[derive(Debug)]
pub struct Registration {
    pub email: Email,
    pub display_name: String,
}

pub fn register(
    email: &str,
    password: &str,
    display_name: &str,
) -> Result<Registration, Vec<Violation>> {
    let mut check = Checker::default();
    let parsed = Email::parse(email);
    let display_name = display_name.trim();
    check.require(parsed.is_some(), "email", "Email chưa đúng định dạng.");
    check_password(&mut check, password);
    check.require(
        text_in(display_name, 2..=50),
        "displayName",
        "Tên hiển thị cần từ 2 đến 50 ký tự.",
    );
    check.finish(())?;
    Ok(Registration { email: parsed.ok_or_else(Vec::new)?, display_name: display_name.to_owned() })
}

pub fn validate_new_password(password: &str) -> Result<(), Vec<Violation>> {
    let mut check = Checker::default();
    check_password(&mut check, password);
    check.finish(())
}

/// Độ dài hiệu quả hơn việc bắt buộc ký tự đặc biệt; trần 128 chặn payload hash quá lớn.
fn check_password(check: &mut Checker, password: &str) {
    check.require(length_in(password, 10..=128), "password", "Mật khẩu cần từ 10 đến 128 ký tự.");
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn email_is_normalized() {
        assert_eq!(Email::parse("  An@Example.COM ").unwrap().as_str(), "an@example.com");
    }

    #[test]
    fn malformed_emails_are_rejected() {
        for raw in ["", "an", "@x.vn", "an@", "an@localhost", "a n@x.vn", "a@b@x.vn", "a@x."] {
            assert!(Email::parse(raw).is_none(), "{raw}");
        }
    }

    #[test]
    fn registration_reports_every_invalid_field() {
        let fields: Vec<_> =
            register("sai", "ngan", " ").unwrap_err().iter().map(|v| v.field).collect();
        assert_eq!(fields, ["email", "password", "displayName"]);
    }

    #[test]
    fn invisible_names_are_rejected() {
        let name = |name: &str| register("an@x.vn", "mat-khau-dai", name).is_ok();
        assert!(!name("\u{200b}\u{200b}\u{200b}"));
        assert!(!name("A\u{2060}"));
        assert!(name("Lê Ý"));
    }

    #[test]
    fn name_length_counts_characters_not_bytes() {
        assert!(register("an@x.vn", "mat-khau-dai", &"ễ".repeat(50)).is_ok());
    }
}
