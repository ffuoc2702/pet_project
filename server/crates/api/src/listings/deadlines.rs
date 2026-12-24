//! Hết hạn và nhắc theo giờ, do worker gọi. API đã tự tính trạng thái hiệu lực nên worker chạy trễ
//! chỉ làm thông báo tới trễ, không làm sai quy tắc.

use chrono::{Duration, Utc};
use domain::listing::{HostReminder, RequestStatus};
use uuid::Uuid;

use super::store;
use crate::{
    error::ApiError,
    http::AppState,
    notifications::{self, Notice},
    settings,
};

const BATCH: i64 = 200;

pub async fn settle_due(state: &AppState) -> anyhow::Result<()> {
    let lead = Duration::minutes(settings::load(&state.db).await?.reminder_minutes.into());
    // Câu này chỉ chọn ứng viên; quyết định nằm ở domain, sau khi đã khóa kèo.
    let due = sqlx::query_scalar!(
        "SELECT id FROM listings
         WHERE (status = 'open' AND cutoff <= now())
            OR (status = 'matched' AND starts_at <= now())
            OR (host_reminded_at IS NULL AND accepted > 0
                AND ((status = 'open' AND cutoff <= now() + $1)
                  OR (status = 'matched' AND starts_at <= now() + $1)))
            OR (status = 'confirmed' AND players_reminded_at IS NULL
                AND starts_at > now() AND starts_at <= now() + $2)
            OR (status = 'confirmed' AND finish_reminded_at IS NULL
                AND starts_at + make_interval(mins => duration_minutes) <= now())
         ORDER BY starts_at LIMIT $3",
        sqlx::postgres::types::PgInterval::try_from(domain::listing::HOST_REMINDER_LEAD)
            .map_err(anyhow::Error::from_boxed)?,
        sqlx::postgres::types::PgInterval::try_from(lead).map_err(anyhow::Error::from_boxed)?,
        BATCH,
    )
    .fetch_all(&state.db)
    .await?;
    for id in due {
        // Một kèo lỗi không được chặn những kèo còn lại.
        if let Err(error) = settle(state, id, lead).await {
            tracing::error!(?error, listing_id = %id, "không xử lý được kèo đến hạn");
        }
    }
    Ok(())
}

async fn settle(state: &AppState, id: Uuid, lead: Duration) -> Result<(), ApiError> {
    let now = Utc::now();
    let mut tx = state.db.begin().await?;
    let Some(mut listing) = store::lock(&mut tx, id).await? else {
        return Ok(());
    };
    let host = listing.host_id;

    if listing.expire(now) {
        store::save(&mut tx, id, &listing).await?;
        let live = [RequestStatus::Pending, RequestStatus::Accepted];
        let mut people = store::close_requests(&mut *tx, id, &live, RequestStatus::Expired).await?;
        people.push(host);
        notifications::send(state, &mut tx, id, &people, Notice::ListingExpired).await?;
    } else if let Some(reminder) = listing.host_reminder(now) {
        let first_time = sqlx::query!(
            "UPDATE listings SET host_reminded_at = $2 WHERE id = $1 AND host_reminded_at IS NULL",
            id,
            now
        )
        .execute(&mut *tx)
        .await?;
        if first_time.rows_affected() == 1 {
            let notice = match reminder {
                HostReminder::StillOpen => Notice::ConfirmReminderOpen,
                HostReminder::Unconfirmed => Notice::ConfirmReminderMatched,
            };
            notifications::send(state, &mut tx, id, &[host], notice).await?;
        }
    } else if listing.players_reminder_due(now, lead) {
        let first_time = sqlx::query!(
            "UPDATE listings SET players_reminded_at = $2
             WHERE id = $1 AND players_reminded_at IS NULL",
            id,
            now
        )
        .execute(&mut *tx)
        .await?;
        if first_time.rows_affected() == 1 {
            let mut people = store::accepted_players(&mut *tx, id).await?;
            people.push(host);
            notifications::send(state, &mut tx, id, &people, Notice::MatchReminder).await?;
        }
    } else if listing.finish_reminder_due(now) {
        let first_time = sqlx::query!(
            "UPDATE listings SET finish_reminded_at = $2
             WHERE id = $1 AND finish_reminded_at IS NULL",
            id,
            now
        )
        .execute(&mut *tx)
        .await?;
        if first_time.rows_affected() == 1 {
            notifications::send(state, &mut tx, id, &[host], Notice::FinishReminder).await?;
        }
    }
    tx.commit().await?;
    Ok(())
}
