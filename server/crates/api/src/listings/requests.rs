//! Xin tham gia kèo và chủ kèo duyệt.

use axum::{Json, extract::State, http::StatusCode};
use chrono::{DateTime, Utc};
use domain::listing::{ListingError, RequestStatus};
use serde::{Deserialize, Serialize};
use sqlx::PgConnection;
use utoipa::ToSchema;
use utoipa_axum::{router::OpenApiRouter, routes};
use uuid::Uuid;

use super::{no_listing, store};
use crate::{
    auth::AuthUser,
    error::{ApiError, Problem},
    http::{AppState, Json as Body, Path},
};

pub fn routes() -> OpenApiRouter<AppState> {
    OpenApiRouter::new()
        .routes(routes!(list, send))
        .routes(routes!(withdraw))
        .routes(routes!(accept))
        .routes(routes!(reject))
}

#[derive(Deserialize, ToSchema)]
pub struct SendRequest {
    message: Option<String>,
}

#[derive(Serialize, ToSchema)]
#[serde(rename_all = "camelCase")]
pub struct JoinRequest {
    id: Uuid,
    player_name: String,
    message: Option<String>,
    status: String,
    created_at: DateTime<Utc>,
}

/// Danh sách người xin vào, chỉ chủ kèo xem được.
#[utoipa::path(get, path = "/{id}/requests", tag = "requests", params(("id" = Uuid, Path)),
    responses((status = 200, body = Vec<JoinRequest>), (status = 403, body = Problem)))]
async fn list(
    State(state): State<AppState>,
    AuthUser(actor): AuthUser,
    Path(id): Path<Uuid>,
) -> Result<Json<Vec<JoinRequest>>, ApiError> {
    let host = sqlx::query_scalar!("SELECT host_id FROM listings WHERE id = $1", id)
        .fetch_optional(&state.db)
        .await?
        .ok_or_else(no_listing)?;
    if host != actor {
        return Err(ListingError::NotHost.into());
    }
    let requests = sqlx::query_as!(
        JoinRequest,
        "SELECT r.id, u.display_name AS player_name, r.message, r.status, r.created_at
         FROM join_requests r JOIN users u ON u.id = r.player_id
         WHERE r.listing_id = $1 AND r.status <> 'withdrawn'
         ORDER BY r.created_at",
        id
    )
    .fetch_all(&state.db)
    .await?;
    Ok(Json(requests))
}

#[utoipa::path(post, path = "/{id}/requests", tag = "requests", params(("id" = Uuid, Path)),
    request_body = SendRequest,
    responses((status = 204), (status = 409, body = Problem), (status = 422, body = Problem)))]
async fn send(
    State(state): State<AppState>,
    AuthUser(player): AuthUser,
    Path(id): Path<Uuid>,
    Body(body): Body<SendRequest>,
) -> Result<StatusCode, ApiError> {
    let message = body.message.map(|m| m.trim().to_owned()).filter(|m| !m.is_empty());
    if message.as_ref().is_some_and(|m| m.chars().count() > 300) {
        return Err(ApiError::field("message", "Lời nhắn tối đa 300 ký tự."));
    }
    let mut tx = state.db.begin().await?;
    let listing = store::lock(&mut tx, id).await?.ok_or_else(no_listing)?;
    listing.request(player, Utc::now())?;
    let inserted = sqlx::query!(
        "INSERT INTO join_requests (listing_id, player_id, message) VALUES ($1, $2, $3)
         ON CONFLICT (listing_id, player_id) WHERE status <> 'withdrawn' DO NOTHING",
        id,
        player,
        message
    )
    .execute(&mut *tx)
    .await?;
    if inserted.rows_affected() == 0 {
        return Err(ApiError::new(
            StatusCode::CONFLICT,
            "ALREADY_REQUESTED",
            "Bạn đã gửi yêu cầu cho kèo này rồi.",
        ));
    }
    tx.commit().await?;
    Ok(StatusCode::NO_CONTENT)
}

/// Rút yêu cầu của chính mình, kể cả khi đã được nhận.
#[utoipa::path(post, path = "/{id}/requests/withdraw", tag = "requests",
    params(("id" = Uuid, Path)),
    responses((status = 204), (status = 404, body = Problem), (status = 409, body = Problem)))]
async fn withdraw(
    State(state): State<AppState>,
    AuthUser(player): AuthUser,
    Path(id): Path<Uuid>,
) -> Result<StatusCode, ApiError> {
    let mut tx = state.db.begin().await?;
    let mut listing = store::lock(&mut tx, id).await?.ok_or_else(no_listing)?;
    let request = sqlx::query!(
        "SELECT id, status FROM join_requests
         WHERE listing_id = $1 AND player_id = $2 AND status <> 'withdrawn'",
        id,
        player
    )
    .fetch_optional(&mut *tx)
    .await?
    .ok_or_else(no_request)?;
    let next = listing.withdraw(status(&request.status)?, Utc::now())?;
    set_status(&mut tx, request.id, next).await?;
    store::save(&mut tx, id, &listing).await?;
    tx.commit().await?;
    Ok(StatusCode::NO_CONTENT)
}

#[utoipa::path(post, path = "/{id}/requests/{request_id}/accept", tag = "requests",
    params(("id" = Uuid, Path), ("request_id" = Uuid, Path)),
    responses((status = 204), (status = 403, body = Problem), (status = 409, body = Problem)))]
async fn accept(
    State(state): State<AppState>,
    AuthUser(actor): AuthUser,
    Path((id, request_id)): Path<(Uuid, Uuid)>,
) -> Result<StatusCode, ApiError> {
    let mut tx = state.db.begin().await?;
    let mut listing = store::lock(&mut tx, id).await?.ok_or_else(no_listing)?;
    let current = request_status(&mut tx, id, request_id).await?;
    let next = listing.accept(actor, current, Utc::now())?;
    set_status(&mut tx, request_id, next).await?;
    store::save(&mut tx, id, &listing).await?;
    tx.commit().await?;
    Ok(StatusCode::NO_CONTENT)
}

#[utoipa::path(post, path = "/{id}/requests/{request_id}/reject", tag = "requests",
    params(("id" = Uuid, Path), ("request_id" = Uuid, Path)),
    responses((status = 204), (status = 403, body = Problem), (status = 409, body = Problem)))]
async fn reject(
    State(state): State<AppState>,
    AuthUser(actor): AuthUser,
    Path((id, request_id)): Path<(Uuid, Uuid)>,
) -> Result<StatusCode, ApiError> {
    let mut tx = state.db.begin().await?;
    let listing = store::lock(&mut tx, id).await?.ok_or_else(no_listing)?;
    let current = request_status(&mut tx, id, request_id).await?;
    let next = listing.reject(actor, current, Utc::now())?;
    set_status(&mut tx, request_id, next).await?;
    tx.commit().await?;
    Ok(StatusCode::NO_CONTENT)
}

async fn request_status(
    db: &mut PgConnection,
    listing_id: Uuid,
    request_id: Uuid,
) -> Result<RequestStatus, ApiError> {
    let raw = sqlx::query_scalar!(
        "SELECT status FROM join_requests WHERE id = $1 AND listing_id = $2",
        request_id,
        listing_id
    )
    .fetch_optional(db)
    .await?
    .ok_or_else(no_request)?;
    status(&raw)
}

async fn set_status(
    db: &mut PgConnection,
    request_id: Uuid,
    status: RequestStatus,
) -> Result<(), ApiError> {
    sqlx::query!(
        "UPDATE join_requests SET status = $2, decided_at = now() WHERE id = $1",
        request_id,
        status.as_str()
    )
    .execute(db)
    .await?;
    Ok(())
}

fn status(raw: &str) -> Result<RequestStatus, ApiError> {
    RequestStatus::parse(raw)
        .ok_or_else(|| ApiError::Internal(anyhow::anyhow!("trạng thái yêu cầu lạ: {raw}")))
}

fn no_request() -> ApiError {
    ApiError::not_found("Không tìm thấy yêu cầu này.")
}
