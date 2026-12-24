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
    pub web_dist: Option<PathBuf>,
}

impl Config {
    pub fn from_env() -> anyhow::Result<Self> {
        Ok(Self {
            database_url: required("DATABASE_URL")?,
            jwt_secret: secret("JWT_SECRET")?,
            code_pepper: secret("CODE_PEPPER")?,
            smtp_url: required("SMTP_URL")?,
            mail_from: required("MAIL_FROM")?,
            bind_addr: required("BIND_ADDR")?.parse().context("BIND_ADDR không hợp lệ")?,
            // Mặc định an toàn: quên cấu hình thì cookie vẫn chỉ đi qua HTTPS.
            cookie_secure: flag("COOKIE_SECURE", true)?,
            trust_proxy: flag("TRUST_PROXY", false)?,
            web_dist: env::var("WEB_DIST").ok().filter(|dir| !dir.is_empty()).map(PathBuf::from),
        })
    }
}

fn required(name: &str) -> anyhow::Result<String> {
    env::var(name).with_context(|| format!("thiếu biến môi trường {name}"))
}

fn secret(name: &str) -> anyhow::Result<String> {
    let value = required(name)?;
    ensure!(value.len() >= 32, "{name} cần ít nhất 32 byte");
    Ok(value)
}

fn flag(name: &str, default: bool) -> anyhow::Result<bool> {
    match env::var(name) {
        Ok(value) => value.parse().with_context(|| format!("{name} phải là true hoặc false")),
        Err(_) => Ok(default),
    }
}
