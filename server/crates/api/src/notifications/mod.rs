//! Thông báo trong ứng dụng, kèm email cho việc gấp.

mod content;

use axum::{Json, extract::State, http::StatusCode};
use chrono::{DateTime, Utc};
use serde::{Deserialize, Serialize};
use sqlx::PgConnection;
use utoipa::{IntoParams, ToSchema};
use utoipa_axum::{router::OpenApiRouter, routes};
use uuid::Uuid;

use crate::{
    auth::AuthUser,
    emails::{self, OptOut},
    error::{ApiError, Problem},
    http::{AppState, Path, Query},
};
pub use content::{Notice, Text, watch_match};

const PAGE_SIZE: i64 = 20;

pub fn routes() -> OpenApiRouter<AppState> {
    OpenApiRouter::new()
        .routes(routes!(list_notifications))
        .routes(routes!(unread_count))
        .routes(routes!(read_notification))
        .routes(routes!(read_all_notifications))
}

/// Ghi thông báo về một kèo, trong cùng transaction với thao tác gây ra nó.
pub async fn send(
    state: &AppState,
    db: &mut PgConnection,
    listing_id: Uuid,
    recipients: &[Uuid],
    notice: Notice<'_>,
) -> Result<(), sqlx::Error> {
    if recipients.is_empty() {
        return Ok(());
    }
    let about = sqlx::query_as!(
        content::Subject,
        "SELECT title, venue_name, starts_at, cutoff, slots, accepted FROM listings WHERE id = $1",
        listing_id
    )
    .fetch_one(&mut *db)
    .await?;
    let text = notice.text(&about);
    insert(db, recipients, &text, listing_id).await?;
    if notice.is_urgent() {
        let (only_while, expires_at) = notice.relevance(&about).unzip();
        let email = emails::Draft {
            subject: text.title,
            body: format!("{}\n\nXem kèo: {}", text.body, listing_url(state, listing_id)),
            opt_out: OptOut::Account,
            listing_id: Some(listing_id),
            only_while,
            expires_at,
        };
        emails::enqueue(db, recipients, email).await?;
    }
    Ok(())
}

/// Người xuất hiện nhiều lần trong `recipients` chỉ nhận một bản.
pub async fn insert(
    db: &mut PgConnection,
    recipients: &[Uuid],
    text: &Text,
    listing_id: Uuid,
) -> Result<(), sqlx::Error> {
    sqlx::query!(
        "INSERT INTO notifications (user_id, kind, title, body, listing_id)
         SELECT DISTINCT recipient, $2, $3, $4, $5::uuid FROM unnest($1::uuid[]) recipient",
        recipients,
        text.kind,
        text.title,
        text.body,
        listing_id,
    )
    .execute(db)
    .await?;
    Ok(())
}

pub fn listing_url(state: &AppState, id: Uuid) -> String {
    format!("{}/listings/{id}", state.config.public_url)
}

#[derive(Serialize, ToSchema)]
#[serde(rename_all = "camelCase")]
pub struct Notification {
    id: Uuid,
    /// Loại sự kiện, ví dụ `request_received`, `match_confirmed`, `watch_match`.
    kind: String,
    title: String,
    /// Văn bản thuần, chụp lại lúc gửi.
    body: String,
    /// Kèo liên quan, để mở khi bấm vào.
    listing_id: Option<Uuid>,
    read_at: Option<DateTime<Utc>>,
    created_at: DateTime<Utc>,
}

#[derive(Serialize, ToSchema)]
#[serde(rename_all = "camelCase")]
pub struct NotificationPage {
    items: Vec<Notification>,
    total: i64,
    page: i64,
    page_size: i64,
}

#[derive(Serialize, ToSchema)]
pub struct UnreadCount {
    count: i64,
}

#[derive(Deserialize, IntoParams)]
#[into_params(parameter_in = Query)]
pub struct ListParams {
    page: Option<i64>,
}

/// Thông báo của tôi, mới nhất trước.
#[utoipa::path(get, path = "/", tag = "notifications", params(ListParams),
    responses((status = 200, body = NotificationPage), (status = 401, body = Problem)))]
async fn list_notifications(
    State(state): State<AppState>,
    AuthUser(user): AuthUser,
    Query(params): Query<ListParams>,
) -> Result<Json<NotificationPage>, ApiError> {
    let page = params.page.unwrap_or(1).clamp(1, 1_000);
    let total = sqlx::query_scalar!(
        r#"SELECT count(*) AS "count!" FROM notifications WHERE user_id = $1"#,
        user
    )
    .fetch_one(&state.db)
    .await?;
    let items = sqlx::query_as!(
        Notification,
        "SELECT id, kind, title, body, listing_id, read_at, created_at FROM notifications
         WHERE user_id = $1 ORDER BY created_at DESC, id DESC LIMIT $2 OFFSET $3",
        user,
        PAGE_SIZE,
        (page - 1) * PAGE_SIZE,
    )
    .fetch_all(&state.db)
    .await?;
    Ok(Json(NotificationPage { items, total, page, page_size: PAGE_SIZE }))
}

#[utoipa::path(get, path = "/unread-count", tag = "notifications",
    responses((status = 200, body = UnreadCount), (status = 401, body = Problem)))]
async fn unread_count(
    State(state): State<AppState>,
    AuthUser(user): AuthUser,
) -> Result<Json<UnreadCount>, ApiError> {
    let count = sqlx::query_scalar!(
        r#"SELECT count(*) AS "count!" FROM notifications
           WHERE user_id = $1 AND read_at IS NULL"#,
        user
    )
    .fetch_one(&state.db)
    .await?;
    Ok(Json(UnreadCount { count }))
}

/// Đọc lại thông báo đã đọc thì giữ nguyên thời điểm đọc đầu tiên.
#[utoipa::path(post, path = "/{id}/read", tag = "notifications", params(("id" = Uuid, Path)),
    responses((status = 204), (status = 401, body = Problem), (status = 404, body = Problem)))]
async fn read_notification(
    State(state): State<AppState>,
    AuthUser(user): AuthUser,
    Path(id): Path<Uuid>,
) -> Result<StatusCode, ApiError> {
    let found = sqlx::query!(
        "UPDATE notifications SET read_at = COALESCE(read_at, now()) WHERE id = $1 AND user_id = $2",
        id,
        user
    )
    .execute(&state.db)
    .await?;
    if found.rows_affected() == 0 {
        return Err(ApiError::not_found("Không tìm thấy thông báo này."));
    }
    Ok(StatusCode::NO_CONTENT)
}

#[utoipa::path(post, path = "/read-all", tag = "notifications",
    responses((status = 204), (status = 401, body = Problem)))]
async fn read_all_notifications(
    State(state): State<AppState>,
    AuthUser(user): AuthUser,
) -> Result<StatusCode, ApiError> {
    sqlx::query!(
        "UPDATE notifications SET read_at = now() WHERE user_id = $1 AND read_at IS NULL",
        user
    )
    .execute(&state.db)
    .await?;
    Ok(StatusCode::NO_CONTENT)
}
