use thiserror::Error;
use uuid::Uuid;

use crate::{Checker, Violation, check_line, length_in};

/// Email đã chuẩn hóa; hai cách viết hoa/thường khác nhau là cùng một tài khoản.
#[derive(Debug, Clone, PartialEq, Eq, Hash)]
pub struct Email(String);

impl Email {
    /// Chỉ loại lỗi gõ rõ ràng. Mã xác minh mới là bằng chứng email có thật.
    pub fn parse(raw: &str) -> Option<Self> {
        let email = raw.trim().to_lowercase();
        let (local, host) = email.split_once('@')?;
        // Chỉ nhận ký tự thường gặp: dấu `<`, `>` khiến thư viện gửi thư hiểu thành "tên <địa chỉ khác>".
        let is_local = |c: char| c.is_ascii_alphanumeric() || ".!#$%&'*+/=?^_`{|}~-".contains(c);
        let is_label = |label: &str| {
            !label.is_empty()
                && !label.starts_with('-')
                && !label.ends_with('-')
                && label.chars().all(|c| c.is_ascii_alphanumeric() || c == '-')
        };
        let valid = email.len() <= 254
            && local.len() <= 64
            && local.split('.').all(|part| !part.is_empty())
            && local.chars().all(is_local)
            && host.contains('.')
            && host.split('.').all(is_label);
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
    check_display_name(&mut check, display_name);
    check.finish(())?;
    Ok(Registration { email: parsed.ok_or_else(Vec::new)?, display_name: display_name.to_owned() })
}

pub fn validate_display_name(raw: &str) -> Result<String, Vec<Violation>> {
    let mut check = Checker::default();
    let name = raw.trim();
    check_display_name(&mut check, name);
    check.finish(name.to_owned())
}

fn check_display_name(check: &mut Checker, name: &str) {
    check_line(check, name, 2..=50, "displayName", "Tên hiển thị cần từ 2 đến 50 ký tự.");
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

#[derive(Debug, Clone, Copy, PartialEq, Eq, Error)]
pub enum AccountError {
    #[error("Bạn không thể tự khóa tài khoản của mình.")]
    CannotSuspendSelf,
    #[error("Tài khoản này đang bị khóa rồi.")]
    AlreadySuspended,
    #[error("Tài khoản này không bị khóa.")]
    NotSuspended,
}

impl AccountError {
    pub fn code(self) -> &'static str {
        match self {
            Self::CannotSuspendSelf => "CANNOT_SUSPEND_SELF",
            Self::AlreadySuspended => "ALREADY_SUSPENDED",
            Self::NotSuspended => "NOT_SUSPENDED",
        }
    }
}

pub fn suspend(admin: Uuid, target: Uuid, is_suspended: bool) -> Result<(), AccountError> {
    if admin == target {
        return Err(AccountError::CannotSuspendSelf);
    }
    if is_suspended { Err(AccountError::AlreadySuspended) } else { Ok(()) }
}

pub fn unsuspend(is_suspended: bool) -> Result<(), AccountError> {
    if is_suspended { Ok(()) } else { Err(AccountError::NotSuspended) }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn admins_cannot_suspend_themselves_or_repeat() {
        let (admin, user) = (Uuid::from_u128(1), Uuid::from_u128(2));
        assert_eq!(suspend(admin, admin, false), Err(AccountError::CannotSuspendSelf));
        assert_eq!(suspend(admin, user, true), Err(AccountError::AlreadySuspended));
        assert_eq!(suspend(admin, user, false), Ok(()));
        assert_eq!(unsuspend(false), Err(AccountError::NotSuspended));
    }

    #[test]
    fn email_is_normalized() {
        assert_eq!(Email::parse("  An@Example.COM ").unwrap().as_str(), "an@example.com");
    }

    #[test]
    fn malformed_emails_are_rejected() {
        for raw in [
            "",
            "an",
            "@x.vn",
            "an@",
            "an@localhost",
            "a n@x.vn",
            "a@b@x.vn",
            "a@x.",
            "a1<nan@x.vn>",
            "a..b@x.vn",
            "a@-x.vn",
            "a@x..vn",
        ] {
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
        assert!(!name("Minh\u{202e}Anh"));
        assert!(!name("Minh\nAnh"));
        assert!(name("Lê Ý"));
    }

    #[test]
    fn name_length_counts_characters_not_bytes() {
        assert!(register("an@x.vn", "mat-khau-dai", &"ễ".repeat(50)).is_ok());
    }
}
