//! Quản trị tối thiểu. Mọi thay đổi ghi nhật ký trong cùng transaction với chính nó.

use anyhow::Context;
use axum::{Json, extract::State, http::StatusCode};
use chrono::{DateTime, Utc};
use domain::{
    account::{self, Email},
    listing::validate_reason,
};
use serde::{Deserialize, Serialize};
use sqlx::{PgConnection, PgPool};
use utoipa::{IntoParams, ToSchema};
use utoipa_axum::{router::OpenApiRouter, routes};
use uuid::Uuid;

use crate::{
    auth::{AdminUser, revoke_sessions},
    error::{ApiError, Problem},
    http::{AppState, Json as Body, Path, Query},
    listings::{
        ListingPage, no_listing,
        store::{self, Filter, Status},
    },
    notifications::{self, Notice},
};

const PAGE_SIZE: i64 = 20;

pub fn routes() -> OpenApiRouter<AppState> {
    OpenApiRouter::new()
        .routes(routes!(admin_list_users))
        .routes(routes!(suspend_user))
        .routes(routes!(unsuspend_user))
        .routes(routes!(admin_list_listings))
        .routes(routes!(admin_cancel_listing))
        .routes(routes!(list_audit_log))
}

/// `api grant-admin <email>` và `api revoke-admin <email>`: cách duy nhất để đổi cờ quản trị.
pub async fn set_admin(db: &PgPool, email: &str, is_admin: bool) -> anyhow::Result<()> {
    let email = Email::parse(email).context("email không đúng định dạng")?;
    let mut tx = db.begin().await?;
    let user = sqlx::query!(
        "SELECT id, is_admin FROM users WHERE email = $1 FOR NO KEY UPDATE",
        email.as_str()
    )
    .fetch_optional(&mut *tx)
    .await?
    .context("không có tài khoản nào dùng email này")?;
    if user.is_admin != is_admin {
        sqlx::query!("UPDATE users SET is_admin = $2 WHERE id = $1", user.id, is_admin)
            .execute(&mut *tx)
            .await?;
        let action = if is_admin { Action::GrantAdmin } else { Action::RevokeAdmin };
        let entry = Entry { actor: None, action, user: Some(user.id), listing: None, reason: None };
        entry.record(&mut tx).await?;
    }
    tx.commit().await?;
    Ok(())
}

#[derive(Clone, Copy)]
enum Action {
    GrantAdmin,
    RevokeAdmin,
    SuspendUser,
    UnsuspendUser,
    CancelListing,
}

struct Entry<'a> {
    actor: Option<Uuid>,
    action: Action,
    user: Option<Uuid>,
    listing: Option<Uuid>,
    reason: Option<&'a str>,
}

impl Entry<'_> {
    async fn record(self, db: &mut PgConnection) -> Result<(), sqlx::Error> {
        let action = match self.action {
            Action::GrantAdmin => "grant_admin",
            Action::RevokeAdmin => "revoke_admin",
            Action::SuspendUser => "suspend_user",
            Action::UnsuspendUser => "unsuspend_user",
            Action::CancelListing => "cancel_listing",
        };
        sqlx::query!(
            "INSERT INTO audit_log (actor_id, action, user_id, listing_id, reason)
             VALUES ($1, $2, $3, $4, $5)",
            self.actor,
            action,
            self.user,
            self.listing,
            self.reason,
        )
        .execute(db)
        .await?;
        Ok(())
    }
}

#[derive(Deserialize, IntoParams)]
#[into_params(parameter_in = Query)]
pub struct UserParams {
    /// Tìm trong tên hiển thị và email.
    q: Option<String>,
    page: Option<i64>,
}

#[derive(Serialize, ToSchema)]
#[serde(rename_all = "camelCase")]
pub struct AdminUserView {
    id: Uuid,
    email: String,
    display_name: String,
    email_verified: bool,
    is_admin: bool,
    /// Khác `null` khi tài khoản đang bị khóa.
    suspended_at: Option<DateTime<Utc>>,
    suspended_reason: Option<String>,
    created_at: DateTime<Utc>,
}

#[derive(Serialize, ToSchema)]
#[serde(rename_all = "camelCase")]
pub struct AdminUserPage {
    items: Vec<AdminUserView>,
    total: i64,
    page: i64,
    page_size: i64,
}

/// Tài khoản mới nhất trước.
#[utoipa::path(get, path = "/users", tag = "admin", params(UserParams),
    responses((status = 200, body = AdminUserPage), (status = 401, body = Problem),
              (status = 403, body = Problem)))]
async fn admin_list_users(
    State(state): State<AppState>,
    AdminUser(_admin): AdminUser,
    Query(params): Query<UserParams>,
) -> Result<Json<AdminUserPage>, ApiError> {
    let page = page_number(params.page);
    let q = params.q.unwrap_or_default().trim().to_lowercase();
    let total = sqlx::query_scalar!(
        r#"SELECT count(*) AS "count!" FROM users
           WHERE strpos(lower(display_name || ' ' || email), $1) > 0"#,
        q
    )
    .fetch_one(&state.db)
    .await?;
    let items = sqlx::query_as!(
        AdminUserView,
        "SELECT id, email, display_name, email_verified, is_admin, suspended_at, suspended_reason,
                created_at
         FROM users WHERE strpos(lower(display_name || ' ' || email), $1) > 0
         ORDER BY created_at DESC, id DESC LIMIT $2 OFFSET $3",
        q,
        PAGE_SIZE,
        (page - 1) * PAGE_SIZE,
    )
    .fetch_all(&state.db)
    .await?;
    Ok(Json(AdminUserPage { items, total, page, page_size: PAGE_SIZE }))
}

#[derive(Deserialize, ToSchema)]
pub struct AdminReason {
    /// Từ 3 đến 300 ký tự.
    reason: String,
}

/// Khóa tài khoản: mọi phiên chấm dứt ngay, kèo của người này ẩn khỏi danh sách và ngừng nhận yêu cầu.
/// Kèo không tự hủy; xem `GET /api/admin/listings?host=` để hủy những kèo sắp tới.
#[utoipa::path(post, path = "/users/{id}/suspend", tag = "admin", params(("id" = Uuid, Path)),
    request_body = AdminReason,
    responses((status = 204), (status = 403, body = Problem), (status = 404, body = Problem),
              (status = 409, body = Problem), (status = 422, body = Problem)))]
async fn suspend_user(
    State(state): State<AppState>,
    AdminUser(actor): AdminUser,
    Path(id): Path<Uuid>,
    Body(body): Body<AdminReason>,
) -> Result<StatusCode, ApiError> {
    let reason = validate_reason(&body.reason)?;
    let mut tx = state.db.begin().await?;
    account::suspend(actor, id, lock_suspension(&mut tx, id).await?)?;
    sqlx::query!(
        "UPDATE users SET suspended_at = now(), suspended_reason = $2 WHERE id = $1",
        id,
        reason
    )
    .execute(&mut *tx)
    .await?;
    revoke_sessions(&mut tx, id).await?;
    let entry = Entry {
        actor: Some(actor),
        action: Action::SuspendUser,
        user: Some(id),
        listing: None,
        reason: Some(&reason),
    };
    entry.record(&mut tx).await?;
    tx.commit().await?;
    Ok(StatusCode::NO_CONTENT)
}

/// Mở khóa. Phiên cũ không sống lại, người dùng phải đăng nhập lại.
#[utoipa::path(post, path = "/users/{id}/unsuspend", tag = "admin", params(("id" = Uuid, Path)),
    responses((status = 204), (status = 403, body = Problem), (status = 404, body = Problem),
              (status = 409, body = Problem)))]
async fn unsuspend_user(
    State(state): State<AppState>,
    AdminUser(actor): AdminUser,
    Path(id): Path<Uuid>,
) -> Result<StatusCode, ApiError> {
    let mut tx = state.db.begin().await?;
    account::unsuspend(lock_suspension(&mut tx, id).await?)?;
    sqlx::query!("UPDATE users SET suspended_at = NULL, suspended_reason = NULL WHERE id = $1", id)
        .execute(&mut *tx)
        .await?;
    let entry = Entry {
        actor: Some(actor),
        action: Action::UnsuspendUser,
        user: Some(id),
        listing: None,
        reason: None,
    };
    entry.record(&mut tx).await?;
    tx.commit().await?;
    Ok(StatusCode::NO_CONTENT)
}

async fn lock_suspension(db: &mut PgConnection, id: Uuid) -> Result<bool, ApiError> {
    let user = sqlx::query!(
        r#"SELECT suspended_at IS NOT NULL AS "is_suspended!" FROM users
           WHERE id = $1 FOR NO KEY UPDATE"#,
        id
    )
    .fetch_optional(db)
    .await?
    .ok_or_else(|| ApiError::not_found("Không tìm thấy tài khoản này."))?;
    Ok(user.is_suspended)
}

#[derive(Deserialize, IntoParams)]
#[into_params(parameter_in = Query)]
pub struct AdminListingParams {
    q: Option<String>,
    #[param(inline)]
    status: Option<Status>,
    /// Chỉ kèo của người này.
    host: Option<Uuid>,
    page: Option<i64>,
}

/// Mọi kèo, kể cả đã đóng. Không có thông tin liên hệ.
#[utoipa::path(get, path = "/listings", tag = "admin", params(AdminListingParams),
    responses((status = 200, body = ListingPage), (status = 401, body = Problem),
              (status = 403, body = Problem)))]
async fn admin_list_listings(
    State(state): State<AppState>,
    AdminUser(_admin): AdminUser,
    Query(params): Query<AdminListingParams>,
) -> Result<Json<ListingPage>, ApiError> {
    let page = page_number(params.page);
    let filter = Filter {
        q: params.q.map(|q| q.trim().to_owned()).filter(|q| !q.is_empty()),
        status: params.status,
        host: params.host,
        ..Filter::default()
    };
    let total = store::count(&state.db, &filter).await?;
    let items = store::find(&state.db, &filter, PAGE_SIZE, (page - 1) * PAGE_SIZE).await?;
    Ok(Json(ListingPage { items, total, page, page_size: PAGE_SIZE }))
}

/// Hủy kèo của người khác, kể cả khi trận đã xác nhận và đã bắt đầu.
#[utoipa::path(post, path = "/listings/{id}/cancel", tag = "admin", params(("id" = Uuid, Path)),
    request_body = AdminReason,
    responses((status = 204), (status = 403, body = Problem), (status = 404, body = Problem),
              (status = 409, body = Problem), (status = 422, body = Problem)))]
async fn admin_cancel_listing(
    State(state): State<AppState>,
    AdminUser(actor): AdminUser,
    Path(id): Path<Uuid>,
    Body(body): Body<AdminReason>,
) -> Result<StatusCode, ApiError> {
    let reason = validate_reason(&body.reason)?;
    let mut tx = state.db.begin().await?;
    let mut listing = store::lock(&mut tx, id).await?.ok_or_else(no_listing)?;
    listing.cancel_as_admin(Utc::now())?;
    let mut people = store::save_cancelled(&mut tx, id, &listing, &reason).await?;
    people.push(listing.host_id);
    let notice = Notice::CancelledByAdmin { reason: &reason };
    notifications::send(&state, &mut tx, id, &people, notice).await?;
    let entry = Entry {
        actor: Some(actor),
        action: Action::CancelListing,
        user: None,
        listing: Some(id),
        reason: Some(&reason),
    };
    entry.record(&mut tx).await?;
    tx.commit().await?;
    Ok(StatusCode::NO_CONTENT)
}

#[derive(Deserialize, IntoParams)]
#[into_params(parameter_in = Query)]
pub struct AuditParams {
    page: Option<i64>,
}

#[derive(Serialize, ToSchema)]
#[serde(rename_all = "camelCase")]
pub struct AuditEntry {
    id: Uuid,
    /// `null` khi thao tác từ dòng lệnh trên máy chủ.
    actor_name: Option<String>,
    /// `suspend_user`, `unsuspend_user`, `cancel_listing`, `grant_admin` hoặc `revoke_admin`.
    action: String,
    user_id: Option<Uuid>,
    user_name: Option<String>,
    listing_id: Option<Uuid>,
    listing_title: Option<String>,
    reason: Option<String>,
    created_at: DateTime<Utc>,
}

#[derive(Serialize, ToSchema)]
#[serde(rename_all = "camelCase")]
pub struct AuditPage {
    items: Vec<AuditEntry>,
    total: i64,
    page: i64,
    page_size: i64,
}

#[utoipa::path(get, path = "/audit", tag = "admin", params(AuditParams),
    responses((status = 200, body = AuditPage), (status = 401, body = Problem),
              (status = 403, body = Problem)))]
async fn list_audit_log(
    State(state): State<AppState>,
    AdminUser(_admin): AdminUser,
    Query(params): Query<AuditParams>,
) -> Result<Json<AuditPage>, ApiError> {
    let page = page_number(params.page);
    let total = sqlx::query_scalar!(r#"SELECT count(*) AS "count!" FROM audit_log"#)
        .fetch_one(&state.db)
        .await?;
    let items = sqlx::query_as!(
        AuditEntry,
        r#"SELECT a.id, actor.display_name AS "actor_name?", a.action, a.user_id,
                  target.display_name AS "user_name?", a.listing_id, l.title AS "listing_title?",
                  a.reason, a.created_at
           FROM audit_log a
           LEFT JOIN users actor ON actor.id = a.actor_id
           LEFT JOIN users target ON target.id = a.user_id
           LEFT JOIN listings l ON l.id = a.listing_id
           ORDER BY a.created_at DESC, a.id DESC LIMIT $1 OFFSET $2"#,
        PAGE_SIZE,
        (page - 1) * PAGE_SIZE,
    )
    .fetch_all(&state.db)
    .await?;
    Ok(Json(AuditPage { items, total, page, page_size: PAGE_SIZE }))
}

fn page_number(page: Option<i64>) -> i64 {
    page.unwrap_or(1).clamp(1, 1_000)
}
