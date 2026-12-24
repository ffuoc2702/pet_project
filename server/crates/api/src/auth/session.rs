//! Access token ngắn hạn (JWT, web giữ trong bộ nhớ) và refresh token trong cookie HttpOnly.

use axum::{
    extract::{FromRequestParts, OptionalFromRequestParts},
    http::{header, request::Parts},
};
use axum_extra::extract::cookie::{Cookie, CookieJar, SameSite};
use chrono::{DateTime, Duration, Utc};
use jsonwebtoken::{DecodingKey, EncodingKey, Header, Validation};
use serde::{Deserialize, Serialize};
use sha2::{Digest, Sha256};
use uuid::Uuid;

use crate::{error::ApiError, http::AppState};

const ACCESS_MINUTES: i64 = 15;
const REFRESH_DAYS: i64 = 30;
const COOKIE: &str = "refresh";
/// Cookie chỉ được gửi tới các endpoint auth.
const COOKIE_PATH: &str = "/api/auth";

#[derive(Serialize, Deserialize)]
struct Claims {
    sub: Uuid,
    exp: i64,
}

pub struct AuthUser(pub Uuid);

/// Trang công khai: ai cũng xem được, người đã đăng nhập thấy thêm phần của mình.
pub struct MaybeUser(pub Option<Uuid>);

impl FromRequestParts<AppState> for AuthUser {
    type Rejection = ApiError;

    async fn from_request_parts(parts: &mut Parts, state: &AppState) -> Result<Self, ApiError> {
        <Self as OptionalFromRequestParts<AppState>>::from_request_parts(parts, state)
            .await?
            .ok_or_else(ApiError::unauthorized)
    }
}

impl OptionalFromRequestParts<AppState> for AuthUser {
    type Rejection = ApiError;

    /// Không gửi token là khách; gửi token hỏng hoặc hết hạn là 401 để web biết mà refresh.
    async fn from_request_parts(
        parts: &mut Parts,
        state: &AppState,
    ) -> Result<Option<Self>, ApiError> {
        let Some(value) = parts.headers.get(header::AUTHORIZATION) else {
            return Ok(None);
        };
        let token = value
            .to_str()
            .ok()
            .and_then(|value| value.strip_prefix("Bearer "))
            .ok_or_else(ApiError::unauthorized)?;
        let key = DecodingKey::from_secret(state.config.jwt_secret.as_bytes())
            .map_err(anyhow::Error::from)?;
        let data = jsonwebtoken::decode::<Claims>(token, &key, &Validation::default())
            .map_err(|_| ApiError::unauthorized())?;
        Ok(Some(Self(data.claims.sub)))
    }
}

impl FromRequestParts<AppState> for MaybeUser {
    type Rejection = ApiError;

    async fn from_request_parts(parts: &mut Parts, state: &AppState) -> Result<Self, ApiError> {
        let user =
            <AuthUser as OptionalFromRequestParts<AppState>>::from_request_parts(parts, state)
                .await?;
        Ok(Self(user.map(|AuthUser(id)| id)))
    }
}

pub fn access_token(state: &AppState, user_id: Uuid) -> anyhow::Result<(String, DateTime<Utc>)> {
    let expires_at = Utc::now() + Duration::minutes(ACCESS_MINUTES);
    let claims = Claims { sub: user_id, exp: expires_at.timestamp() };
    let key = EncodingKey::from_secret(state.config.jwt_secret.as_bytes())?;
    Ok((jsonwebtoken::encode(&Header::default(), &claims, &key)?, expires_at))
}

pub async fn start(state: &AppState, user_id: Uuid) -> Result<Cookie<'static>, ApiError> {
    let mut db = state.db.acquire().await?;
    issue(state, &mut db, user_id, Uuid::new_v4()).await
}

/// Đổi refresh token lấy token mới. Token đã dùng mà xuất hiện lại thì thu hồi cả chuỗi.
pub async fn rotate(
    state: &AppState,
    token: &str,
) -> Result<Option<(Uuid, Cookie<'static>)>, ApiError> {
    let mut tx = state.db.begin().await?;
    let current = sqlx::query!(
        "SELECT family_id, user_id, expires_at, revoked_at FROM refresh_tokens
         WHERE token_hash = $1 FOR UPDATE",
        digest(token)
    )
    .fetch_optional(&mut *tx)
    .await?;
    let Some(current) = current else {
        return Ok(None);
    };

    if current.revoked_at.is_some() || current.expires_at <= Utc::now() {
        sqlx::query!(
            "UPDATE refresh_tokens SET revoked_at = now()
             WHERE family_id = $1 AND revoked_at IS NULL",
            current.family_id
        )
        .execute(&mut *tx)
        .await?;
        tx.commit().await?;
        return Ok(None);
    }

    sqlx::query!(
        "UPDATE refresh_tokens SET revoked_at = now() WHERE token_hash = $1",
        digest(token)
    )
    .execute(&mut *tx)
    .await?;
    let cookie = issue(state, &mut tx, current.user_id, current.family_id).await?;
    tx.commit().await?;
    Ok(Some((current.user_id, cookie)))
}

pub async fn revoke(state: &AppState, token: &str) -> Result<(), ApiError> {
    sqlx::query!(
        "UPDATE refresh_tokens SET revoked_at = now() WHERE revoked_at IS NULL AND family_id =
             (SELECT family_id FROM refresh_tokens WHERE token_hash = $1)",
        digest(token)
    )
    .execute(&state.db)
    .await?;
    Ok(())
}

pub fn token_from(jar: &CookieJar) -> Option<&str> {
    jar.get(COOKIE).map(Cookie::value)
}

pub fn cleared_cookie(state: &AppState) -> Cookie<'static> {
    let mut cookie = cookie(state, String::new());
    cookie.make_removal();
    cookie
}

async fn issue(
    state: &AppState,
    db: &mut sqlx::PgConnection,
    user_id: Uuid,
    family_id: Uuid,
) -> Result<Cookie<'static>, ApiError> {
    let token: String =
        rand::random::<[u8; 32]>().iter().map(|byte| format!("{byte:02x}")).collect();
    sqlx::query!(
        "INSERT INTO refresh_tokens (token_hash, family_id, user_id, expires_at)
         VALUES ($1, $2, $3, $4)",
        digest(&token),
        family_id,
        user_id,
        Utc::now() + Duration::days(REFRESH_DAYS),
    )
    .execute(db)
    .await?;
    let mut cookie = cookie(state, token);
    cookie.set_max_age(time::Duration::days(REFRESH_DAYS));
    Ok(cookie)
}

/// SameSite=Strict chặn CSRF: trang khác không thể khiến trình duyệt gửi cookie này.
fn cookie(state: &AppState, value: String) -> Cookie<'static> {
    Cookie::build((COOKIE, value))
        .path(COOKIE_PATH)
        .http_only(true)
        .secure(state.config.cookie_secure)
        .same_site(SameSite::Strict)
        .build()
}

fn digest(token: &str) -> Vec<u8> {
    Sha256::digest(token.as_bytes()).to_vec()
}
