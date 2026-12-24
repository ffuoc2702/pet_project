//! Việc chạy theo giờ: hết hạn kèo, nhắc, báo kèo khớp, gửi email, dọn dữ liệu cũ.
//!
//! Nhiều tiến trình chạy cùng lúc vẫn an toàn: khóa advisory để chỉ một tiến trình làm, còn
//! khóa dòng và dấu "đã nhắc" bảo đảm mỗi việc xảy ra đúng một lần kể cả khi khóa đó không có.

use std::{pin::Pin, time::Duration};

use sqlx::PgPool;

use crate::{emails, http::AppState, listings, settings, watches};

const INTERVAL: Duration = Duration::from_secs(10);

/// Email chạy riêng để máy chủ SMTP chậm không làm trễ việc hết hạn và nhắc trận.
#[derive(Clone, Copy)]
enum Job {
    Listings = 7_301,
    Emails = 7_302,
    Cleanup = 7_303,
    Watches = 7_304,
}

pub fn spawn(state: &AppState) {
    for (job, interval) in [
        (Job::Listings, INTERVAL),
        (Job::Emails, INTERVAL),
        (Job::Cleanup, INTERVAL * 360),
        (Job::Watches, INTERVAL),
    ] {
        let state = state.clone();
        tokio::spawn(async move {
            let mut ticks = tokio::time::interval(interval);
            ticks.set_missed_tick_behavior(tokio::time::MissedTickBehavior::Delay);
            loop {
                ticks.tick().await;
                if let Err(error) = run(&state, job).await {
                    tracing::error!(?error, job = job as i64, "worker lỗi, sẽ thử lại lượt sau");
                }
            }
        });
    }
}

async fn run(state: &AppState, job: Job) -> anyhow::Result<()> {
    let work: Pin<Box<dyn Future<Output = anyhow::Result<()>> + Send>> = match job {
        Job::Listings => Box::pin(listings::deadlines::settle_due(state)),
        Job::Watches => Box::pin(watches::matching::notify_watchers(state)),
        Job::Emails => Box::pin(emails::deliver_due(state)),
        Job::Cleanup => Box::pin(clean_up(&state.db)),
    };
    // Khóa gắn với transaction nên tự nhả khi tiến trình chết giữa chừng.
    let mut lock = state.db.begin().await?;
    let is_leader =
        sqlx::query_scalar!(r#"SELECT pg_try_advisory_xact_lock($1) AS "locked!""#, job as i64)
            .fetch_one(&mut *lock)
            .await?;
    if is_leader {
        work.await?;
    }
    lock.commit().await?;
    Ok(())
}

async fn clean_up(db: &PgPool) -> anyhow::Result<()> {
    let days = settings::load(db).await?.notification_days;
    sqlx::query!(
        "DELETE FROM notifications WHERE created_at < now() - make_interval(days => $1)",
        days
    )
    .execute(db)
    .await?;
    sqlx::query!(
        "DELETE FROM emails WHERE state <> 'queued' AND created_at < now() - interval '30 days'"
    )
    .execute(db)
    .await?;
    Ok(())
}

/// Một lượt đầy đủ, để test không phải đợi đồng hồ.
#[cfg(test)]
pub async fn run_all(state: &AppState) {
    for job in [Job::Listings, Job::Watches, Job::Emails, Job::Cleanup] {
        run(state, job).await.unwrap();
    }
}
