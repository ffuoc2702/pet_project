use std::time::Duration;

use axum::{extract::State, http::StatusCode};
use axum_extra::extract::CookieJar;
use chrono::{DateTime, Utc};
use domain::account::{self, Email};
use serde::{Deserialize, Serialize};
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
    http::{AppState, ClientNetwork, Json, RateLimit},
};

pub fn routes(trust_proxy: bool) -> OpenApiRouter<AppState> {
    // Mỗi IP được gọi liền 20 lần, sau đó hồi lại 1 lượt mỗi 3 giây.
    let limit = RateLimit { trust_proxy, burst: 20, refill: Duration::from_secs(3) };

    // `refresh` và `me` đứng ngoài giới hạn vì web tự gọi mỗi lần mở trang.
    let limited = OpenApiRouter::new()
        .routes(routes!(register))
        .routes(routes!(verify_email))
        .routes(routes!(resend_code))
        .routes(routes!(login))
        .routes(routes!(forgot_password))
        .routes(routes!(reset_password));
    limit.apply(limited).routes(routes!(refresh)).routes(routes!(logout)).routes(routes!(me))
}

pub fn my_routes() -> OpenApiRouter<AppState> {
    OpenApiRouter::new().routes(routes!(my_account, update_account))
}

#[derive(Deserialize, ToSchema)]
#[serde(rename_all = "camelCase")]
pub struct UpdateAccount {
    /// Từ 2 đến 50 ký tự; bỏ trống là giữ nguyên.
    display_name: Option<String>,
    /// Nhận email về kèo của tôi. Không ảnh hưởng email mã xác minh.
    email_notifications: Option<bool>,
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
    /// Mật khẩu đã đặt lúc đăng ký: người khác đăng ký hộ email này thì không chiếm được tài khoản.
    password: String,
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
    email_notifications: bool,
    /// Chỉ để web biết có hiện trang quản trị hay không; server tự kiểm ở mỗi request.
    is_admin: bool,
}

#[derive(Serialize, ToSchema)]
#[serde(rename_all = "camelCase")]
pub struct Session {
    access_token: String,
    expires_at: DateTime<Utc>,
    user: Me,
}

type SessionResponse = (CookieJar, axum::Json<Session>);

/// Tạo tài khoản và gửi mã xác minh, trừ khi server tắt yêu cầu xác minh.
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
    if state.config.require_email_verification {
        codes::send(&state, id, registration.email.as_str(), Purpose::VerifyEmail).await?;
    }
    Ok(StatusCode::NO_CONTENT)
}

/// Xác minh email rồi đăng nhập luôn.
#[utoipa::path(post, path = "/verify-email", tag = "auth", request_body = VerifyBody,
    responses((status = 200, body = Session), (status = 422, body = Problem),
              (status = 429, body = Problem)))]
async fn verify_email(
    State(state): State<AppState>,
    ClientNetwork(network): ClientNetwork,
    jar: CookieJar,
    Json(body): Json<VerifyBody>,
) -> Result<SessionResponse, ApiError> {
    let email = Email::parse(&body.email);
    if check_password(&state, network, email.as_ref(), body.password).await?.is_none() {
        return Err(ApiError::field(
            "password",
            "Mật khẩu chưa đúng. Nếu không nhớ, hãy dùng \"Quên mật khẩu\".",
        ));
    }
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
    if let Some(email) = Email::parse(&body.email)
        && let Some(user) = find_by_email(&state, &email).await?
        && !user.email_verified
    {
        codes::send(&state, user.id, &user.email, Purpose::VerifyEmail).await?;
    }
    Ok(StatusCode::NO_CONTENT)
}

#[utoipa::path(post, path = "/login", tag = "auth", request_body = LoginBody,
    responses((status = 200, body = Session), (status = 401, body = Problem),
              (status = 403, body = Problem), (status = 429, body = Problem)))]
async fn login(
    State(state): State<AppState>,
    ClientNetwork(network): ClientNetwork,
    jar: CookieJar,
    Json(body): Json<LoginBody>,
) -> Result<SessionResponse, ApiError> {
    let email = Email::parse(&body.email);
    let Some(user) = check_password(&state, network, email.as_ref(), body.password).await? else {
        return Err(ApiError::new(
            StatusCode::UNAUTHORIZED,
            "INVALID_CREDENTIALS",
            "Email hoặc mật khẩu chưa đúng.",
        ));
    };
    if state.config.require_email_verification && !user.email_verified {
        return Err(ApiError::new(
            StatusCode::FORBIDDEN,
            "EMAIL_NOT_VERIFIED",
            "Bạn cần xác minh email trước khi đăng nhập.",
        ));
    }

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
    if let Some(email) = Email::parse(&body.email)
        && let Some(user) = find_by_email(&state, &email).await?
    {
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
        "UPDATE users SET password_hash = $2, email_verified = true WHERE id = $1",
        user,
        hash
    )
    .execute(&mut *tx)
    .await?;
    session::revoke_all(&mut tx, user).await?;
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

#[utoipa::path(get, path = "/", tag = "me",
    responses((status = 200, body = Me), (status = 401, body = Problem)))]
async fn my_account(
    State(state): State<AppState>,
    AuthUser(user): AuthUser,
) -> Result<axum::Json<Me>, ApiError> {
    Ok(axum::Json(load_me(&state, user).await?))
}

#[utoipa::path(patch, path = "/", tag = "me", request_body = UpdateAccount,
    responses((status = 200, body = Me), (status = 401, body = Problem),
              (status = 422, body = Problem)))]
async fn update_account(
    State(state): State<AppState>,
    AuthUser(user): AuthUser,
    Json(body): Json<UpdateAccount>,
) -> Result<axum::Json<Me>, ApiError> {
    let display_name =
        body.display_name.map(|name| account::validate_display_name(&name)).transpose()?;
    sqlx::query!(
        "UPDATE users SET email_notifications = COALESCE($2, email_notifications),
                display_name = COALESCE($3, display_name)
         WHERE id = $1",
        user,
        body.email_notifications,
        display_name,
    )
    .execute(&state.db)
    .await?;
    Ok(axum::Json(load_me(&state, user).await?))
}

struct Account {
    id: Uuid,
    email: String,
    password_hash: String,
    email_verified: bool,
}

async fn find_by_email(state: &AppState, email: &Email) -> Result<Option<Account>, ApiError> {
    Ok(sqlx::query_as!(
        Account,
        "SELECT id, email, password_hash, email_verified
         FROM users WHERE email = $1",
        email.as_str()
    )
    .fetch_optional(&state.db)
    .await?)
}

/// Trả về tài khoản khi mật khẩu đúng. Email không tồn tại được xử lý y hệt mật khẩu sai, kể cả thời gian
/// và giới hạn số lần thử.
async fn check_password(
    state: &AppState,
    network: std::net::IpAddr,
    email: Option<&Email>,
    password: String,
) -> Result<Option<Account>, ApiError> {
    let key = email.map(|email| (email.clone(), network));
    if key.as_ref().is_some_and(|key| !state.login_attempts.take(key)) {
        return Err(ApiError::rate_limited());
    }
    let user = match email {
        Some(email) => find_by_email(state, email).await?,
        None => None,
    };
    let stored = user.as_ref().map(|user| user.password_hash.clone());
    if !password::verify(password, stored).await? {
        return Ok(None);
    }
    if let Some(key) = &key {
        state.login_attempts.clear(key);
    }
    Ok(user)
}

async fn redeem_for(
    state: &AppState,
    email: &str,
    purpose: Purpose,
    code: &str,
) -> Result<Uuid, ApiError> {
    if let Some(email) = Email::parse(email)
        && let Some(user) = find_by_email(state, &email).await?
        && codes::redeem(state, user.id, purpose, code).await?
    {
        return Ok(user.id);
    }
    Err(ApiError::field("code", "Mã chưa đúng hoặc đã hết hạn."))
}

async fn load_me(state: &AppState, user: Uuid) -> Result<Me, ApiError> {
    sqlx::query_as!(
        Me,
        "SELECT id, email, display_name, email_notifications, is_admin FROM users WHERE id = $1",
        user
    )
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
