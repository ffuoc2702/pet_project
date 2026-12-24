use std::sync::Arc;

use axum::{extract::State, http::StatusCode};
use axum_extra::extract::CookieJar;
use chrono::{DateTime, Utc};
use domain::account::{self, Email};
use serde::{Deserialize, Serialize};
use tower_governor::{
    GovernorError, GovernorLayer,
    governor::GovernorConfigBuilder,
    key_extractor::{KeyExtractor, PeerIpKeyExtractor, SmartIpKeyExtractor},
};
use utoipa::ToSchema;
use utoipa_axum::{router::OpenApiRouter, routes};
use uuid::Uuid;

use super::{
    codes::{self, Purpose},
    password,
    session::{self, AuthUser},
};
use crate::{
    error::{ApiError, Problem},
    http::{AppState, Json},
};

const MAX_FAILED_LOGINS: i32 = 5;

pub fn routes(trust_proxy: bool) -> OpenApiRouter<AppState> {
    // Mỗi IP được gọi liền 20 lần, sau đó hồi lại 1 lượt mỗi 3 giây.
    let mut limit = GovernorConfigBuilder::default().key_extractor(ClientIp { trust_proxy });
    let limit = limit.per_second(3).burst_size(20).finish();
    #[expect(clippy::expect_used, reason = "tham số là hằng số khác 0")]
    let limit = Arc::new(limit.expect("cấu hình giới hạn hợp lệ"));

    // `refresh` và `me` đứng ngoài giới hạn vì web tự gọi mỗi lần mở trang.
    OpenApiRouter::new()
        .routes(routes!(register))
        .routes(routes!(verify_email))
        .routes(routes!(resend_code))
        .routes(routes!(login))
        .routes(routes!(forgot_password))
        .routes(routes!(reset_password))
        .layer(GovernorLayer::new(limit).error_handler(too_many_requests))
        .routes(routes!(refresh))
        .routes(routes!(logout))
        .routes(routes!(me))
}

fn too_many_requests(error: GovernorError) -> axum::response::Response {
    use axum::response::IntoResponse;
    match error {
        GovernorError::TooManyRequests { .. } => ApiError::new(
            StatusCode::TOO_MANY_REQUESTS,
            "RATE_LIMITED",
            "Bạn thao tác quá nhanh. Vui lòng chờ một lát rồi thử lại.",
        ),
        other => ApiError::Internal(anyhow::anyhow!("không xác định được IP: {other}")),
    }
    .into_response()
}

/// Header chuyển tiếp do client tự đặt được, nên chỉ đọc khi có proxy tin cậy đứng trước.
#[derive(Clone)]
struct ClientIp {
    trust_proxy: bool,
}

impl KeyExtractor for ClientIp {
    type Key = std::net::IpAddr;

    fn extract<T>(&self, request: &axum::http::Request<T>) -> Result<Self::Key, GovernorError> {
        if self.trust_proxy {
            SmartIpKeyExtractor.extract(request)
        } else {
            PeerIpKeyExtractor.extract(request)
        }
    }
}

#[derive(Deserialize, ToSchema)]
#[serde(rename_all = "camelCase")]
pub struct RegisterBody {
    email: String,
    password: String,
    display_name: String,
}

#[derive(Deserialize, ToSchema)]
pub struct EmailBody {
    email: String,
}

#[derive(Deserialize, ToSchema)]
pub struct VerifyBody {
    email: String,
    code: String,
}

#[derive(Deserialize, ToSchema)]
pub struct LoginBody {
    email: String,
    password: String,
}

#[derive(Deserialize, ToSchema)]
pub struct ResetBody {
    email: String,
    code: String,
    password: String,
}

#[derive(Serialize, ToSchema)]
#[serde(rename_all = "camelCase")]
pub struct Me {
    id: Uuid,
    email: String,
    display_name: String,
}

#[derive(Serialize, ToSchema)]
#[serde(rename_all = "camelCase")]
pub struct Session {
    access_token: String,
    expires_at: DateTime<Utc>,
    user: Me,
}

type SessionResponse = (CookieJar, axum::Json<Session>);

/// Tạo tài khoản và gửi mã xác minh.
#[utoipa::path(post, path = "/register", tag = "auth", request_body = RegisterBody,
    responses((status = 204), (status = 409, body = Problem), (status = 422, body = Problem)))]
async fn register(
    State(state): State<AppState>,
    Json(body): Json<RegisterBody>,
) -> Result<StatusCode, ApiError> {
    let registration = account::register(&body.email, &body.password, &body.display_name)?;
    let hash = password::hash(body.password).await?;
    let id = sqlx::query_scalar!(
        "INSERT INTO users (email, password_hash, display_name) VALUES ($1, $2, $3)
         ON CONFLICT (email) DO NOTHING RETURNING id",
        registration.email.as_str(),
        hash,
        registration.display_name,
    )
    .fetch_optional(&state.db)
    .await?
    .ok_or_else(|| {
        ApiError::new(
            StatusCode::CONFLICT,
            "EMAIL_TAKEN",
            "Email này đã được đăng ký. Hãy đăng nhập hoặc đặt lại mật khẩu.",
        )
    })?;
    codes::send(&state, id, registration.email.as_str(), Purpose::VerifyEmail).await?;
    Ok(StatusCode::NO_CONTENT)
}

/// Xác minh email rồi đăng nhập luôn.
#[utoipa::path(post, path = "/verify-email", tag = "auth", request_body = VerifyBody,
    responses((status = 200, body = Session), (status = 422, body = Problem)))]
async fn verify_email(
    State(state): State<AppState>,
    jar: CookieJar,
    Json(body): Json<VerifyBody>,
) -> Result<SessionResponse, ApiError> {
    let user = redeem_for(&state, &body.email, Purpose::VerifyEmail, &body.code).await?;
    sqlx::query!("UPDATE users SET email_verified = true WHERE id = $1", user)
        .execute(&state.db)
        .await?;
    start_session(&state, jar, user).await
}

/// Luôn trả 204, kể cả khi email không tồn tại hoặc đã xác minh.
#[utoipa::path(post, path = "/resend-code", tag = "auth", request_body = EmailBody,
    responses((status = 204)))]
async fn resend_code(
    State(state): State<AppState>,
    Json(body): Json<EmailBody>,
) -> Result<StatusCode, ApiError> {
    if let Some(user) = find_by_email(&state, &body.email).await?
        && !user.email_verified
    {
        codes::send(&state, user.id, &user.email, Purpose::VerifyEmail).await?;
    }
    Ok(StatusCode::NO_CONTENT)
}

#[utoipa::path(post, path = "/login", tag = "auth", request_body = LoginBody,
    responses((status = 200, body = Session), (status = 401, body = Problem),
              (status = 403, body = Problem)))]
async fn login(
    State(state): State<AppState>,
    jar: CookieJar,
    Json(body): Json<LoginBody>,
) -> Result<SessionResponse, ApiError> {
    let user = find_by_email(&state, &body.email).await?;
    if user.as_ref().is_some_and(|user| user.locked_until.is_some_and(|until| until > Utc::now())) {
        return Err(ApiError::new(
            StatusCode::FORBIDDEN,
            "ACCOUNT_LOCKED",
            "Tài khoản tạm khóa do nhập sai nhiều lần. Hãy thử lại sau 15 phút hoặc đặt lại mật khẩu.",
        ));
    }

    let stored = user.as_ref().map(|user| user.password_hash.clone());
    let matches = password::verify(body.password, stored).await?;
    let Some(user) = user.filter(|_| matches) else {
        // Email không tồn tại thì câu lệnh này không chạm dòng nào.
        if let Some(email) = Email::parse(&body.email) {
            count_failed_login(&state, &email).await?;
        }
        return Err(ApiError::new(
            StatusCode::UNAUTHORIZED,
            "INVALID_CREDENTIALS",
            "Email hoặc mật khẩu chưa đúng.",
        ));
    };
    if !user.email_verified {
        return Err(ApiError::new(
            StatusCode::FORBIDDEN,
            "EMAIL_NOT_VERIFIED",
            "Bạn cần xác minh email trước khi đăng nhập.",
        ));
    }

    sqlx::query!("UPDATE users SET failed_logins = 0, locked_until = NULL WHERE id = $1", user.id)
        .execute(&state.db)
        .await?;
    start_session(&state, jar, user.id).await
}

/// Đổi cookie refresh lấy access token mới.
#[utoipa::path(post, path = "/refresh", tag = "auth",
    responses((status = 200, body = Session), (status = 401, body = Problem)))]
async fn refresh(
    State(state): State<AppState>,
    jar: CookieJar,
) -> (CookieJar, Result<axum::Json<Session>, ApiError>) {
    let rotated = match session::token_from(&jar) {
        Some(token) => session::rotate(&state, token).await,
        None => Ok(None),
    };
    match rotated {
        Ok(Some((user, cookie))) => {
            (jar.add(cookie), session_body(&state, user).await.map(axum::Json))
        }
        Ok(None) => (jar.add(session::cleared_cookie(&state)), Err(ApiError::unauthorized())),
        Err(error) => (jar, Err(error)),
    }
}

#[utoipa::path(post, path = "/logout", tag = "auth", responses((status = 204)))]
async fn logout(
    State(state): State<AppState>,
    jar: CookieJar,
) -> Result<(CookieJar, StatusCode), ApiError> {
    if let Some(token) = session::token_from(&jar) {
        session::revoke(&state, token).await?;
    }
    Ok((jar.add(session::cleared_cookie(&state)), StatusCode::NO_CONTENT))
}

/// Luôn trả 204, kể cả khi email không tồn tại.
#[utoipa::path(post, path = "/forgot-password", tag = "auth", request_body = EmailBody,
    responses((status = 204)))]
async fn forgot_password(
    State(state): State<AppState>,
    Json(body): Json<EmailBody>,
) -> Result<StatusCode, ApiError> {
    if let Some(user) = find_by_email(&state, &body.email).await? {
        codes::send(&state, user.id, &user.email, Purpose::ResetPassword).await?;
    }
    Ok(StatusCode::NO_CONTENT)
}

/// Đổi mật khẩu và đăng xuất mọi thiết bị. Nhận được mã cũng chứng minh sở hữu email.
#[utoipa::path(post, path = "/reset-password", tag = "auth", request_body = ResetBody,
    responses((status = 204), (status = 422, body = Problem)))]
async fn reset_password(
    State(state): State<AppState>,
    Json(body): Json<ResetBody>,
) -> Result<StatusCode, ApiError> {
    account::validate_new_password(&body.password)?;
    let user = redeem_for(&state, &body.email, Purpose::ResetPassword, &body.code).await?;
    let hash = password::hash(body.password).await?;

    let mut tx = state.db.begin().await?;
    sqlx::query!(
        "UPDATE users SET password_hash = $2, email_verified = true,
                failed_logins = 0, locked_until = NULL
         WHERE id = $1",
        user,
        hash
    )
    .execute(&mut *tx)
    .await?;
    sqlx::query!(
        "UPDATE refresh_tokens SET revoked_at = now() WHERE user_id = $1 AND revoked_at IS NULL",
        user
    )
    .execute(&mut *tx)
    .await?;
    tx.commit().await?;
    Ok(StatusCode::NO_CONTENT)
}

#[utoipa::path(get, path = "/me", tag = "auth",
    responses((status = 200, body = Me), (status = 401, body = Problem)))]
async fn me(
    State(state): State<AppState>,
    AuthUser(user): AuthUser,
) -> Result<axum::Json<Me>, ApiError> {
    Ok(axum::Json(load_me(&state, user).await?))
}

struct Account {
    id: Uuid,
    email: String,
    password_hash: String,
    email_verified: bool,
    locked_until: Option<DateTime<Utc>>,
}

async fn find_by_email(state: &AppState, raw: &str) -> Result<Option<Account>, ApiError> {
    let Some(email) = Email::parse(raw) else {
        return Ok(None);
    };
    Ok(sqlx::query_as!(
        Account,
        "SELECT id, email, password_hash, email_verified, locked_until
         FROM users WHERE email = $1",
        email.as_str()
    )
    .fetch_optional(&state.db)
    .await?)
}

/// Đủ số lần sai thì khóa 15 phút và đếm lại từ đầu.
async fn count_failed_login(state: &AppState, email: &Email) -> Result<(), ApiError> {
    sqlx::query!(
        "UPDATE users SET
             failed_logins = CASE WHEN failed_logins + 1 >= $2 THEN 0 ELSE failed_logins + 1 END,
             locked_until = CASE WHEN failed_logins + 1 >= $2
                                 THEN now() + interval '15 minutes' ELSE locked_until END
         WHERE email = $1",
        email.as_str(),
        MAX_FAILED_LOGINS,
    )
    .execute(&state.db)
    .await?;
    Ok(())
}

async fn redeem_for(
    state: &AppState,
    email: &str,
    purpose: Purpose,
    code: &str,
) -> Result<Uuid, ApiError> {
    if let Some(user) = find_by_email(state, email).await?
        && codes::redeem(state, user.id, purpose, code).await?
    {
        return Ok(user.id);
    }
    Err(ApiError::field("code", "Mã chưa đúng hoặc đã hết hạn."))
}

async fn load_me(state: &AppState, user: Uuid) -> Result<Me, ApiError> {
    sqlx::query_as!(Me, "SELECT id, email, display_name FROM users WHERE id = $1", user)
        .fetch_optional(&state.db)
        .await?
        .ok_or_else(ApiError::unauthorized)
}

async fn session_body(state: &AppState, user: Uuid) -> Result<Session, ApiError> {
    let (access_token, expires_at) = session::access_token(state, user)?;
    Ok(Session { access_token, expires_at, user: load_me(state, user).await? })
}

async fn start_session(
    state: &AppState,
    jar: CookieJar,
    user: Uuid,
) -> Result<SessionResponse, ApiError> {
    let cookie = session::start(state, user).await?;
    Ok((jar.add(cookie), axum::Json(session_body(state, user).await?)))
}
