//! Giới hạn vận hành, nằm trong một dòng duy nhất của bảng `settings`.

use domain::watch::Limits;
use sqlx::PgExecutor;

pub struct Settings {
    pub max_radius_meters: i32,
    pub reminder_minutes: i32,
    pub email_max_attempts: i32,
    pub notification_days: i32,
    pub max_active_watches: i32,
    pub max_watch_window_days: i32,
}

impl Settings {
    pub fn watch_limits(&self) -> Limits {
        Limits {
            max_active: self.max_active_watches,
            max_radius_meters: self.max_radius_meters,
            max_window_days: self.max_watch_window_days,
        }
    }
}

pub async fn load(db: impl PgExecutor<'_>) -> Result<Settings, sqlx::Error> {
    sqlx::query_as!(
        Settings,
        "SELECT max_radius_meters, reminder_minutes, email_max_attempts, notification_days,
                max_active_watches, max_watch_window_days
         FROM settings"
    )
    .fetch_one(db)
    .await
}
