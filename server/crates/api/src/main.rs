mod admin;
mod auth;
mod config;
mod emails;
mod error;
mod http;
mod listings;
mod mail;
mod notifications;
mod places;
mod settings;
mod sports;
#[cfg(test)]
mod tests;
mod watches;
mod worker;

use std::net::SocketAddr;

use anyhow::Context;
use sqlx::postgres::PgPoolOptions;
use tracing_subscriber::EnvFilter;

use crate::{config::Config, http::AppState, mail::Mailer, places::Places};

#[tokio::main]
async fn main() -> anyhow::Result<()> {
    // `api openapi` in hợp đồng API ra stdout để web sinh kiểu TypeScript.
    if std::env::args().nth(1).as_deref() == Some("openapi") {
        println!("{}", http::openapi().to_pretty_json()?);
        return Ok(());
    }

    dotenvy::dotenv().ok();
    if let [_, command, rest @ ..] = std::env::args().collect::<Vec<_>>().as_slice() {
        return run_command(command, rest).await;
    }
    let config = Config::from_env()?;
    init_tracing();

    let db = PgPoolOptions::new()
        .max_connections(20)
        .connect(&config.database_url)
        .await
        .context("không kết nối được PostgreSQL")?;
    sqlx::migrate!().run(&db).await.context("chạy migration thất bại")?;

    let mailer = Mailer::smtp(&config.smtp_url, &config.mail_from)?;
    let places = Places::new(&config.photon_url)?;
    let addr = config.bind_addr;
    let state = AppState::new(db, mailer, places, config);
    worker::spawn(&state);
    let app = http::app(state);

    let listener = tokio::net::TcpListener::bind(addr).await?;
    tracing::info!(%addr, "server sẵn sàng");
    axum::serve(listener, app.into_make_service_with_connect_info::<SocketAddr>())
        .with_graceful_shutdown(shutdown_signal())
        .await?;
    Ok(())
}

/// Lệnh quản trị chạy trên máy chủ, chỉ cần `DATABASE_URL`.
async fn run_command(command: &str, args: &[String]) -> anyhow::Result<()> {
    let (is_admin, email) = match (command, args) {
        ("grant-admin", [email]) => (true, email),
        ("revoke-admin", [email]) => (false, email),
        _ => anyhow::bail!("Cách dùng: api [openapi | grant-admin <email> | revoke-admin <email>]"),
    };
    let url = std::env::var("DATABASE_URL").context("thiếu biến môi trường DATABASE_URL")?;
    let db = sqlx::PgPool::connect(&url).await.context("không kết nối được PostgreSQL")?;
    admin::set_admin(&db, email, is_admin).await?;
    println!(
        "{}",
        if is_admin {
            "Đã cấp quyền quản trị."
        } else {
            "Đã gỡ quyền quản trị."
        }
    );
    Ok(())
}

fn init_tracing() {
    let filter = EnvFilter::try_from_default_env()
        .unwrap_or_else(|_| EnvFilter::new("info,tower_http=info"));
    let log = tracing_subscriber::fmt().with_env_filter(filter);
    if std::env::var("LOG_FORMAT").as_deref() == Ok("json") {
        log.json().init();
    } else {
        log.init();
    }
}

async fn shutdown_signal() {
    use tokio::signal::unix::{SignalKind, signal};
    let Ok(mut terminate) = signal(SignalKind::terminate()) else {
        return;
    };
    tokio::select! {
        _ = tokio::signal::ctrl_c() => {}
        _ = terminate.recv() => {}
    }
}
