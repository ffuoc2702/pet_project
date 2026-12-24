//! Mã 6 số gửi qua email để xác minh địa chỉ hoặc đặt lại mật khẩu.

use hmac::{Hmac, KeyInit, Mac};
use sha2::Sha256;
use uuid::Uuid;

use crate::{error::ApiError, http::AppState};

const MAX_ATTEMPTS: i32 = 5;
const MAX_PER_HOUR: i64 = 5;

#[derive(Clone, Copy)]
pub enum Purpose {
    VerifyEmail,
    ResetPassword,
}

impl Purpose {
    fn as_str(self) -> &'static str {
        match self {
            Self::VerifyEmail => "verify_email",
            Self::ResetPassword => "reset_password",
        }
    }
}

/// Tạo và gửi mã mới. Xin quá dày thì lặng lẽ bỏ qua, vì trả lỗi sẽ lộ email có tồn tại.
pub async fn send(
    state: &AppState,
    user_id: Uuid,
    email: &str,
    purpose: Purpose,
) -> Result<(), ApiError> {
    let code = format!("{:06}", rand::random_range(0..1_000_000));
    let mut tx = state.db.begin().await?;
    // Khóa dòng user để hai yêu cầu đồng thời không cùng vượt qua giới hạn.
    sqlx::query!("SELECT id FROM users WHERE id = $1 FOR UPDATE", user_id)
        .fetch_one(&mut *tx)
        .await?;
    let inserted = sqlx::query!(
        "INSERT INTO email_codes (user_id, purpose, code_mac, expires_at)
         SELECT $1, $2, $3, now() + interval '10 minutes'
         WHERE NOT EXISTS (
                 SELECT 1 FROM email_codes WHERE user_id = $1 AND purpose = $2
                 AND created_at > now() - interval '60 seconds')
           AND (SELECT count(*) FROM email_codes WHERE user_id = $1 AND purpose = $2
                AND created_at > now() - interval '1 hour') < $4",
        user_id,
        purpose.as_str(),
        mac(state, user_id, purpose, &code)?,
        MAX_PER_HOUR,
    )
    .execute(&mut *tx)
    .await?
    .rows_affected();
    tx.commit().await?;

    if inserted == 1 {
        let (subject, action) = match purpose {
            Purpose::VerifyEmail => ("Mã xác minh email", "xác minh email"),
            Purpose::ResetPassword => ("Mã đặt lại mật khẩu", "đặt lại mật khẩu"),
        };
        state.mailer.send(
            email,
            subject,
            format!(
                "Mã để {action} của bạn là: {code}\n\n\
                 Mã có hiệu lực trong 10 phút. Nếu bạn không yêu cầu, hãy bỏ qua email này."
            ),
        );
    }
    Ok(())
}

/// Dùng mã mới nhất. Lượt thử được tính trước khi so sánh để không thể dò song song.
pub async fn redeem(
    state: &AppState,
    user_id: Uuid,
    purpose: Purpose,
    code: &str,
) -> Result<bool, ApiError> {
    let attempt = sqlx::query!(
        "UPDATE email_codes SET attempts = attempts + 1
         WHERE id = (SELECT id FROM email_codes WHERE user_id = $1 AND purpose = $2
                     ORDER BY created_at DESC LIMIT 1)
           AND used_at IS NULL AND expires_at > now() AND attempts < $3
         RETURNING id, code_mac",
        user_id,
        purpose.as_str(),
        MAX_ATTEMPTS,
    )
    .fetch_optional(&state.db)
    .await?;

    let Some(attempt) = attempt else {
        return Ok(false);
    };
    if keyed(state, user_id, purpose, code.trim())?.verify_slice(&attempt.code_mac).is_err() {
        return Ok(false);
    }
    // `used_at IS NULL` bảo đảm một mã chỉ thành công đúng một lần.
    let used = sqlx::query!(
        "UPDATE email_codes SET used_at = now() WHERE id = $1 AND used_at IS NULL",
        attempt.id
    )
    .execute(&state.db)
    .await?;
    Ok(used.rows_affected() == 1)
}

fn keyed(
    state: &AppState,
    user_id: Uuid,
    purpose: Purpose,
    code: &str,
) -> anyhow::Result<Hmac<Sha256>> {
    let mut mac = Hmac::<Sha256>::new_from_slice(state.config.code_pepper.as_bytes())?;
    mac.update(format!("{user_id}:{}:{code}", purpose.as_str()).as_bytes());
    Ok(mac)
}

fn mac(state: &AppState, user_id: Uuid, purpose: Purpose, code: &str) -> anyhow::Result<Vec<u8>> {
    Ok(keyed(state, user_id, purpose, code)?.finalize().into_bytes().to_vec())
}
