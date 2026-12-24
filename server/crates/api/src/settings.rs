//! Giới hạn vận hành, nằm trong một dòng duy nhất của bảng `settings`.

use sqlx::PgExecutor;

pub struct Settings {
    pub max_radius_meters: i32,
    pub reminder_minutes: i32,
    pub email_max_attempts: i32,
    pub notification_days: i32,
}

pub async fn load(db: impl PgExecutor<'_>) -> Result<Settings, sqlx::Error> {
    sqlx::query_as!(
        Settings,
        "SELECT max_radius_meters, reminder_minutes, email_max_attempts, notification_days
         FROM settings"
    )
    .fetch_one(db)
    .await
}
