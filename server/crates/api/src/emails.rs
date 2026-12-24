//! Hộp thư chờ gửi: ghi cùng transaction với nghiệp vụ, worker gửi và thử lại khi lỗi.

use chrono::{DateTime, Duration, Utc};
use sqlx::PgConnection;
use uuid::Uuid;

use crate::{http::AppState, mail::MailError, settings};

const BATCH: usize = 50;

/// Nơi người nhận tắt loại thư này.
#[derive(Clone, Copy, PartialEq, Eq)]
pub enum OptOut {
    /// Công tắc chung trong trang tài khoản.
    Account,
    /// Công tắc riêng của từng theo dõi.
    Watch,
}

pub struct Draft<'a> {
    pub subject: &'a str,
    pub body: String,
    pub opt_out: OptOut,
    pub listing_id: Option<Uuid>,
    /// Chỉ gửi khi kèo còn ở trạng thái này.
    pub only_while: Option<&'a str>,
    pub expires_at: Option<DateTime<Utc>>,
}

/// Bỏ qua người chưa xác minh email, đã tắt loại thư này hoặc đang bị khóa.
pub async fn enqueue(
    db: &mut PgConnection,
    recipients: &[Uuid],
    draft: Draft<'_>,
) -> Result<(), sqlx::Error> {
    let hint = match draft.opt_out {
        OptOut::Account => "Bạn có thể tắt email này trong trang tài khoản.",
        OptOut::Watch => "Bạn có thể tắt email này trong trang Theo dõi.",
    };
    sqlx::query!(
        "INSERT INTO emails (user_id, subject, body, listing_id, only_while, expires_at)
         SELECT id, $2, $3, $4, $5, $6 FROM users
         WHERE id = ANY($1) AND email_verified AND (email_notifications OR $7)
               AND suspended_at IS NULL",
        recipients,
        draft.subject,
        format!("{}\n\n{hint}", draft.body),
        draft.listing_id,
        draft.only_while,
        draft.expires_at,
        draft.opt_out == OptOut::Watch,
    )
    .execute(db)
    .await?;
    Ok(())
}

/// Gửi các thư đến hạn, lần lượt từng thư.
pub async fn deliver_due(state: &AppState) -> anyhow::Result<()> {
    let max_attempts = settings::load(&state.db).await?.email_max_attempts;
    for _ in 0..BATCH {
        if !deliver_next(state, max_attempts).await? {
            break;
        }
    }
    Ok(())
}

/// `false` khi không còn thư nào đến hạn. Dòng được khóa trong lúc gửi nên tiến trình khác bỏ qua nó.
async fn deliver_next(state: &AppState, max_attempts: i32) -> anyhow::Result<bool> {
    let mut tx = state.db.begin().await?;
    let next = sqlx::query!(
        r#"SELECT e.id, e.subject, e.body, e.attempts, u.email,
                  (e.expires_at <= now() OR e.only_while <> (
                      SELECT listing_status(l.status, l.cutoff, l.starts_at)
                      FROM listings l WHERE l.id = e.listing_id)) IS TRUE AS "stale!"
           FROM emails e JOIN users u ON u.id = e.user_id
           WHERE e.state = 'queued' AND e.next_attempt_at <= now()
           ORDER BY e.next_attempt_at, e.id LIMIT 1 FOR UPDATE OF e SKIP LOCKED"#
    )
    .fetch_optional(&mut *tx)
    .await?;
    let Some(email) = next else {
        return Ok(false);
    };

    let attempts = email.attempts + 1;
    let (state_name, retry_in) = if email.stale {
        ("skipped", Duration::zero())
    } else {
        match state.mailer.deliver(&email.email, &email.subject, email.body).await {
            Ok(()) => ("sent", Duration::zero()),
            Err(error) => {
                let give_up = matches!(error, MailError::Rejected(_)) || attempts >= max_attempts;
                tracing::warn!(email_id = %email.id, attempts, give_up, %error, "gửi email lỗi");
                (if give_up { "failed" } else { "queued" }, retry_delay(attempts))
            }
        }
    };
    sqlx::query!(
        "UPDATE emails SET state = $2, attempts = $3, next_attempt_at = $4,
                finished_at = CASE WHEN $2 <> 'queued' THEN now() END
         WHERE id = $1",
        email.id,
        state_name,
        attempts,
        Utc::now() + retry_in,
    )
    .execute(&mut *tx)
    .await?;
    tx.commit().await?;
    Ok(true)
}

/// 1, 2, 4... phút, tối đa một giờ.
fn retry_delay(attempts: i32) -> Duration {
    Duration::minutes(1 << (attempts - 1).clamp(0, 6)).min(Duration::hours(1))
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn retries_back_off_up_to_an_hour() {
        let minutes: Vec<_> = [1, 2, 3, 6, 7, 40].map(|n| retry_delay(n).num_minutes()).into();
        assert_eq!(minutes, [1, 2, 4, 32, 60, 60]);
    }
}
