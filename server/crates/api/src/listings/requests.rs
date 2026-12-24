//! Xin tham gia kèo và chủ kèo duyệt.

use axum::{Json, extract::State, http::StatusCode};
use chrono::{DateTime, Utc};
use domain::listing::{ListingError, ListingStatus, RequestStatus, Withdrawal, validate_reason};
use serde::{Deserialize, Serialize};
use sqlx::PgConnection;
use utoipa::ToSchema;
use utoipa_axum::{router::OpenApiRouter, routes};
use uuid::Uuid;

use super::{
    no_listing,
    store::{self, JoinStatus},
};
use crate::{
    auth::AuthUser,
    error::{ApiError, Problem},
    http::{AppState, Json as Body, Path},
    notifications::{self, Notice},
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

#[derive(Deserialize, ToSchema)]
pub struct WithdrawRequest {
    /// Bắt buộc khi đã được nhận mà rút sau hạn chót hoặc sau khi trận đã xác nhận.
    reason: Option<String>,
}

#[derive(Serialize, ToSchema)]
#[serde(rename_all = "camelCase")]
pub struct JoinRequest {
    id: Uuid,
    player_id: Uuid,
    player_name: String,
    message: Option<String>,
    status: JoinStatus,
    created_at: DateTime<Utc>,
    /// Khác `null` khi người này đã được nhận nhưng báo không tới được.
    late_withdrawn_at: Option<DateTime<Utc>>,
    withdraw_reason: Option<String>,
}

/// Yêu cầu gần nhất của từng người, chỉ chủ kèo xem được. Người tự rút đúng hạn không hiện.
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
        r#"SELECT r.id, r.player_id, u.display_name AS player_name, r.message,
                  request_status(r.status, listing_status(l.status, l.cutoff, l.starts_at))
                      AS "status!: JoinStatus",
                  r.created_at, r.late_withdrawn_at, r.withdraw_reason
           FROM (SELECT DISTINCT ON (player_id) * FROM join_requests WHERE listing_id = $1
                 ORDER BY player_id, created_at DESC, id DESC) r
           JOIN listings l ON l.id = r.listing_id
           JOIN users u ON u.id = r.player_id
           WHERE r.status <> 'withdrawn' OR r.late_withdrawn_at IS NOT NULL
           ORDER BY r.created_at, r.id"#,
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
    let earlier = sqlx::query!(
        r#"SELECT count(*) AS "count!",
                  COALESCE(bool_or(status IN ('pending', 'accepted')), false) AS "is_live!"
           FROM join_requests WHERE listing_id = $1 AND player_id = $2"#,
        id,
        player
    )
    .fetch_one(&mut *tx)
    .await?;
    if earlier.is_live {
        return Err(ApiError::new(
            StatusCode::CONFLICT,
            "ALREADY_REQUESTED",
            "Bạn đã gửi yêu cầu cho kèo này rồi.",
        ));
    }
    listing.request(player, earlier.count, Utc::now())?;
    sqlx::query!(
        "INSERT INTO join_requests (listing_id, player_id, message) VALUES ($1, $2, $3)",
        id,
        player,
        message
    )
    .execute(&mut *tx)
    .await?;
    let notice = Notice::RequestReceived { player: &player_name(&mut tx, player).await? };
    notifications::send(&state, &mut tx, id, &[listing.host_id], notice).await?;
    tx.commit().await?;
    Ok(StatusCode::NO_CONTENT)
}

/// Rút yêu cầu của chính mình. Đã được nhận và quá hạn thì là báo không tới: phải có lý do.
#[utoipa::path(post, path = "/{id}/requests/withdraw", tag = "requests",
    params(("id" = Uuid, Path)), request_body = WithdrawRequest,
    responses((status = 204), (status = 404, body = Problem), (status = 409, body = Problem),
              (status = 422, body = Problem)))]
async fn withdraw(
    State(state): State<AppState>,
    AuthUser(player): AuthUser,
    Path(id): Path<Uuid>,
    Body(body): Body<WithdrawRequest>,
) -> Result<StatusCode, ApiError> {
    let reason = body.reason.filter(|reason| !reason.trim().is_empty());
    let reason = reason.map(|reason| validate_reason(&reason)).transpose()?;
    let now = Utc::now();
    let mut tx = state.db.begin().await?;
    let mut listing = store::lock(&mut tx, id).await?.ok_or_else(no_listing)?;
    let request = sqlx::query!(
        "SELECT id, status FROM join_requests
         WHERE listing_id = $1 AND player_id = $2
         ORDER BY created_at DESC, id DESC LIMIT 1",
        id,
        player
    )
    .fetch_optional(&mut *tx)
    .await?
    .ok_or_else(no_request)?;
    let previous = status(&request.status)?;
    let kind = listing.withdraw(previous, reason.is_some(), now)?;
    let late_at = (kind == Withdrawal::Late).then_some(now);
    sqlx::query!(
        "UPDATE join_requests SET status = 'withdrawn', decided_at = $2, late_withdrawn_at = $3,
                withdraw_reason = $4
         WHERE id = $1",
        request.id,
        now,
        late_at,
        reason,
    )
    .execute(&mut *tx)
    .await?;
    store::save(&mut tx, id, &listing).await?;
    let player = &player_name(&mut tx, player).await?;
    let notice = match (kind, previous) {
        (Withdrawal::Late, _) => {
            Notice::PlayerCannotCome { player, reason: reason.as_deref().unwrap_or_default() }
        }
        (Withdrawal::Free, RequestStatus::Accepted) => Notice::PlayerLeft { player },
        (Withdrawal::Free, _) => Notice::RequestWithdrawn { player },
    };
    notifications::send(&state, &mut tx, id, &[listing.host_id], notice).await?;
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
    let (player, current) = load_request(&mut tx, id, request_id).await?;
    let next = listing.accept(actor, current, Utc::now())?;
    set_status(&mut tx, request_id, next).await?;
    store::save(&mut tx, id, &listing).await?;
    notifications::send(&state, &mut tx, id, &[player], Notice::RequestAccepted).await?;
    if listing.status == ListingStatus::Matched {
        notifications::send(&state, &mut tx, id, &[actor], Notice::ListingFull).await?;
    }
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
    let (player, current) = load_request(&mut tx, id, request_id).await?;
    let next = listing.reject(actor, current, Utc::now())?;
    set_status(&mut tx, request_id, next).await?;
    notifications::send(&state, &mut tx, id, &[player], Notice::RequestRejected).await?;
    tx.commit().await?;
    Ok(StatusCode::NO_CONTENT)
}

async fn load_request(
    db: &mut PgConnection,
    listing_id: Uuid,
    request_id: Uuid,
) -> Result<(Uuid, RequestStatus), ApiError> {
    let request = sqlx::query!(
        "SELECT player_id, status FROM join_requests WHERE id = $1 AND listing_id = $2",
        request_id,
        listing_id
    )
    .fetch_optional(db)
    .await?
    .ok_or_else(no_request)?;
    Ok((request.player_id, status(&request.status)?))
}

async fn player_name(db: &mut PgConnection, player: Uuid) -> Result<String, sqlx::Error> {
    sqlx::query_scalar!("SELECT display_name FROM users WHERE id = $1", player).fetch_one(db).await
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
