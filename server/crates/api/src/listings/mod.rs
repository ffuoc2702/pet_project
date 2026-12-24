mod requests;
mod store;

use axum::{Json, extract::State, http::StatusCode};
use chrono::{DateTime, Utc};
use domain::listing::Draft;
use serde::{Deserialize, Serialize};
use utoipa::{IntoParams, ToSchema};
use utoipa_axum::{router::OpenApiRouter, routes};
use uuid::Uuid;

use crate::{
    auth::{AuthUser, MaybeUser},
    error::{ApiError, Problem},
    http::{AppState, Json as Body, Path, Query},
};
use store::{Filter, Summary};

const PAGE_SIZE: i64 = 12;

pub fn routes() -> OpenApiRouter<AppState> {
    OpenApiRouter::new()
        .routes(routes!(search, create))
        .routes(routes!(detail))
        .routes(routes!(cancel))
        .merge(requests::routes())
}

pub fn my_routes() -> OpenApiRouter<AppState> {
    OpenApiRouter::new().routes(routes!(mine))
}

#[derive(Deserialize, IntoParams)]
#[into_params(parameter_in = Query)]
pub struct SearchParams {
    /// Mã môn, ví dụ `football`.
    sport: Option<String>,
    /// Tìm trong tiêu đề, tên sân, khu vực và tỉnh/thành.
    q: Option<String>,
    from: Option<DateTime<Utc>>,
    to: Option<DateTime<Utc>>,
    /// Chỉ lấy kèo nhận trình độ này (1–3).
    level: Option<i16>,
    page: Option<i64>,
}

#[derive(Serialize, ToSchema)]
#[serde(rename_all = "camelCase")]
pub struct ListingPage {
    items: Vec<Summary>,
    total: i64,
    page: i64,
    page_size: i64,
}

#[derive(Deserialize, ToSchema)]
#[serde(rename_all = "camelCase")]
pub struct CreateListing {
    format_code: String,
    title: String,
    note: Option<String>,
    /// Chỉ chủ kèo và người đã được nhận mới thấy.
    contact: String,
    venue_name: String,
    district: String,
    city: String,
    starts_at: DateTime<Utc>,
    duration_minutes: i32,
    level_min: i16,
    level_max: i16,
    slots: i32,
    fee_vnd: i32,
}

#[derive(Serialize, ToSchema)]
pub struct Created {
    id: Uuid,
}

#[derive(Serialize, ToSchema)]
#[serde(rename_all = "camelCase")]
pub struct ListingDetail {
    #[serde(flatten)]
    summary: Summary,
    note: Option<String>,
    is_host: bool,
    /// Trạng thái yêu cầu gần nhất của người đang xem.
    my_request: Option<String>,
    /// `null` khi người xem chưa được nhận vào kèo.
    contact: Option<String>,
}

#[derive(Serialize, ToSchema)]
pub struct MyListings {
    hosting: Vec<Summary>,
    joined: Vec<Joined>,
}

#[derive(Serialize, ToSchema)]
#[serde(rename_all = "camelCase")]
pub struct Joined {
    #[serde(flatten)]
    listing: Summary,
    request_status: String,
}

/// Kèo sắp diễn ra và còn chỗ, gần nhất trước.
#[utoipa::path(get, path = "/", tag = "listings", params(SearchParams),
    responses((status = 200, body = ListingPage)))]
async fn search(
    State(state): State<AppState>,
    Query(params): Query<SearchParams>,
) -> Result<Json<ListingPage>, ApiError> {
    let page = params.page.unwrap_or(1).clamp(1, 1_000);
    let now = Utc::now();
    let filter = Filter {
        open_only: true,
        sport: params.sport,
        q: params.q.map(|q| q.trim().to_owned()).filter(|q| !q.is_empty()),
        from: Some(params.from.map_or(now, |from| from.max(now))),
        to: params.to,
        level: params.level,
        ..Filter::default()
    };
    let total = store::count(&state.db, &filter).await?;
    let items = store::find(&state.db, &filter, PAGE_SIZE, (page - 1) * PAGE_SIZE).await?;
    Ok(Json(ListingPage { items, total, page, page_size: PAGE_SIZE }))
}

#[utoipa::path(post, path = "/", tag = "listings", request_body = CreateListing,
    responses((status = 201, body = Created), (status = 401, body = Problem),
              (status = 422, body = Problem)))]
async fn create(
    State(state): State<AppState>,
    AuthUser(host): AuthUser,
    Body(body): Body<CreateListing>,
) -> Result<(StatusCode, Json<Created>), ApiError> {
    let draft = Draft {
        title: body.title,
        note: body.note,
        contact: body.contact,
        venue_name: body.venue_name,
        district: body.district,
        city: body.city,
        starts_at: body.starts_at,
        duration_minutes: body.duration_minutes,
        level_min: body.level_min,
        level_max: body.level_max,
        slots: body.slots,
        fee_vnd: body.fee_vnd,
    }
    .validate(Utc::now())?;
    let id = store::insert(&state.db, host, &body.format_code, draft)
        .await?
        .ok_or_else(|| ApiError::field("formatCode", "Hãy chọn môn và thể thức."))?;
    Ok((StatusCode::CREATED, Json(Created { id })))
}

#[utoipa::path(get, path = "/{id}", tag = "listings", params(("id" = Uuid, Path)),
    responses((status = 200, body = ListingDetail), (status = 404, body = Problem)))]
async fn detail(
    State(state): State<AppState>,
    MaybeUser(viewer): MaybeUser,
    Path(id): Path<Uuid>,
) -> Result<Json<ListingDetail>, ApiError> {
    let filter = Filter { id: Some(id), ..Filter::default() };
    let summary = store::find(&state.db, &filter, 1, 0).await?.pop().ok_or_else(no_listing)?;
    let private = sqlx::query!("SELECT note, contact FROM listings WHERE id = $1", id)
        .fetch_one(&state.db)
        .await?;
    let my_request = match viewer {
        Some(player) => {
            sqlx::query_scalar!(
                "SELECT status FROM join_requests WHERE listing_id = $1 AND player_id = $2
             ORDER BY created_at DESC LIMIT 1",
                id,
                player
            )
            .fetch_optional(&state.db)
            .await?
        }
        None => None,
    };
    let is_host = viewer == Some(summary.host_id);
    let may_contact = is_host || my_request.as_deref() == Some("accepted");
    Ok(Json(ListingDetail {
        summary,
        note: private.note,
        is_host,
        my_request,
        contact: may_contact.then_some(private.contact),
    }))
}

#[utoipa::path(post, path = "/{id}/cancel", tag = "listings", params(("id" = Uuid, Path)),
    responses((status = 204), (status = 403, body = Problem), (status = 409, body = Problem)))]
async fn cancel(
    State(state): State<AppState>,
    AuthUser(actor): AuthUser,
    Path(id): Path<Uuid>,
) -> Result<StatusCode, ApiError> {
    let mut tx = state.db.begin().await?;
    let mut listing = store::lock(&mut tx, id).await?.ok_or_else(no_listing)?;
    listing.cancel(actor, Utc::now())?;
    store::save(&mut tx, id, &listing).await?;
    tx.commit().await?;
    Ok(StatusCode::NO_CONTENT)
}

/// Kèo mình tạo và kèo mình xin tham gia.
#[utoipa::path(get, path = "/listings", tag = "listings",
    responses((status = 200, body = MyListings), (status = 401, body = Problem)))]
async fn mine(
    State(state): State<AppState>,
    AuthUser(user): AuthUser,
) -> Result<Json<MyListings>, ApiError> {
    const LIMIT: i64 = 50;
    let hosted_by = Filter { host: Some(user), ..Filter::default() };
    let joined_by = Filter { player: Some(user), ..Filter::default() };
    let hosting = store::find(&state.db, &hosted_by, LIMIT, 0).await?;
    let listings = store::find(&state.db, &joined_by, LIMIT, 0).await?;
    let mut statuses: std::collections::HashMap<Uuid, String> = sqlx::query!(
        "SELECT DISTINCT ON (listing_id) listing_id, status FROM join_requests
         WHERE player_id = $1 ORDER BY listing_id, created_at DESC",
        user
    )
    .fetch_all(&state.db)
    .await?
    .into_iter()
    .map(|row| (row.listing_id, row.status))
    .collect();
    let joined = listings
        .into_iter()
        .filter_map(|listing| {
            let request_status = statuses.remove(&listing.id)?;
            Some(Joined { listing, request_status })
        })
        .collect();
    Ok(Json(MyListings { hosting, joined }))
}

fn no_listing() -> ApiError {
    ApiError::not_found("Không tìm thấy kèo này.")
}
