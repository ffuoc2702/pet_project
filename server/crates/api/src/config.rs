use std::{env, net::SocketAddr, path::PathBuf};

use anyhow::{Context, ensure};

pub struct Config {
    pub database_url: String,
    pub jwt_secret: String,
    pub code_pepper: String,
    pub smtp_url: String,
    pub mail_from: String,
    pub bind_addr: SocketAddr,
    pub cookie_secure: bool,
    pub trust_proxy: bool,
    /// Tắt thì đăng ký xong đăng nhập được ngay, nhưng email vẫn được ghi là chưa xác minh.
    pub require_email_verification: bool,
    pub photon_url: String,
    /// Địa chỉ web người dùng mở, để dựng đường dẫn trong email.
    pub public_url: String,
    pub web_dist: Option<PathBuf>,
}

impl Config {
    pub fn from_env() -> anyhow::Result<Self> {
        let cookie_secure = flag("COOKIE_SECURE", true)?;
        Ok(Self {
            database_url: required("DATABASE_URL")?,
            jwt_secret: secret("JWT_SECRET", cookie_secure)?,
            code_pepper: secret("CODE_PEPPER", cookie_secure)?,
            smtp_url: required("SMTP_URL")?,
            mail_from: required("MAIL_FROM")?,
            bind_addr: required("BIND_ADDR")?.parse().context("BIND_ADDR không hợp lệ")?,
            // Mặc định an toàn: quên cấu hình thì cookie vẫn chỉ đi qua HTTPS.
            cookie_secure,
            require_email_verification: flag("REQUIRE_EMAIL_VERIFICATION", true)?,
            trust_proxy: flag("TRUST_PROXY", false)?,
            public_url: public_url(cookie_secure)?,
            photon_url: env::var("PHOTON_URL")
                .unwrap_or_else(|_| "https://photon.komoot.io".to_owned()),
            web_dist: env::var("WEB_DIST").ok().filter(|dir| !dir.is_empty()).map(PathBuf::from),
        })
    }
}

/// Chỉ máy phát triển mới có mặc định; khi chạy thật mà quên thì email sẽ dẫn sai chỗ.
fn public_url(is_production: bool) -> anyhow::Result<String> {
    let url = match env::var("PUBLIC_URL") {
        Err(_) if !is_production => "http://localhost:5173".to_owned(),
        _ => required("PUBLIC_URL")?,
    };
    Ok(url.trim_end_matches('/').to_owned())
}

fn required(name: &str) -> anyhow::Result<String> {
    env::var(name).with_context(|| format!("thiếu biến môi trường {name}"))
}

fn secret(name: &str, is_production: bool) -> anyhow::Result<String> {
    let value = required(name)?;
    ensure!(
        !(is_production && value.starts_with("dev-only-")),
        "{name} đang dùng giá trị mẫu công khai; hãy tạo chuỗi ngẫu nhiên riêng"
    );
    ensure!(value.len() >= 32, "{name} cần ít nhất 32 byte");
    Ok(value)
}

fn flag(name: &str, default: bool) -> anyhow::Result<bool> {
    match env::var(name) {
        Ok(value) => value.parse().with_context(|| format!("{name} phải là true hoặc false")),
        Err(_) => Ok(default),
    }
}
