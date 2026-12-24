pub mod deadlines;
mod requests;
pub mod store;

use axum::{Json, extract::State, http::StatusCode};
use chrono::{DateTime, Utc};
use domain::{
    geo::Circle,
    listing::{Draft, RequestStatus, ensure_may_create, validate_reason},
};
use serde::{Deserialize, Serialize};
use utoipa::{IntoParams, ToSchema};
use utoipa_axum::{router::OpenApiRouter, routes};
use uuid::Uuid;

use crate::{
    auth::{AuthUser, MaybeUser, is_admin},
    error::{ApiError, Problem},
    http::{AppState, Json as Body, Path, Query},
    notifications::{self, Notice},
    settings,
};
use store::{FeeType, Filter, Gender, JoinStatus, Options, Status, Summary};

const PAGE_SIZE: i64 = 12;
const MAX_PAGE_SIZE: i64 = 100;

pub fn routes() -> OpenApiRouter<AppState> {
    OpenApiRouter::new()
        .routes(routes!(search, create))
        .routes(routes!(detail, edit))
        .routes(routes!(confirm))
        .routes(routes!(cancel))
        .routes(routes!(complete))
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
    /// Mã thể thức, ví dụ `football-5`.
    format: Option<String>,
    /// Tìm trong tiêu đề, tên sân, khu vực và tỉnh/thành.
    q: Option<String>,
    from: Option<DateTime<Utc>>,
    to: Option<DateTime<Utc>>,
    /// Chỉ lấy kèo nhận trình độ này (1–5).
    level: Option<i16>,
    /// `male` hoặc `female`: gồm cả kèo không phân biệt nam nữ.
    #[param(inline)]
    gender: Option<Gender>,
    /// Tâm tìm kiếm. `lat`, `lng` và `radius` phải đi cùng nhau.
    lat: Option<f64>,
    lng: Option<f64>,
    /// Bán kính tính bằng mét, tối đa 50 km.
    radius: Option<i32>,
    page: Option<i64>,
    /// Mặc định 12, tối đa 100.
    #[serde(rename = "pageSize")]
    page_size: Option<i64>,
}

#[derive(Serialize, ToSchema)]
#[serde(rename_all = "camelCase")]
pub struct ListingPage {
    pub items: Vec<Summary>,
    pub total: i64,
    pub page: i64,
    pub page_size: i64,
}

#[derive(Deserialize, ToSchema)]
#[serde(rename_all = "camelCase")]
pub struct CreateListing {
    format_code: String,
    title: String,
    note: Option<String>,
    /// Chỉ chủ kèo, và người trong trận sau khi xác nhận, mới thấy.
    contact: String,
    venue_name: String,
    district: String,
    city: String,
    latitude: f64,
    longitude: f64,
    starts_at: DateTime<Utc>,
    /// Bỏ trống thì bằng giờ chơi.
    cutoff: Option<DateTime<Utc>>,
    duration_minutes: i32,
    level_min: i16,
    level_max: i16,
    slots: i32,
    fee_vnd: i32,
    /// Bỏ trống là nữ trả như `feeVnd`.
    fee_female_vnd: Option<i32>,
    /// Mặc định `fixed`.
    fee_type: Option<FeeType>,
    /// Mặc định `any`.
    gender: Option<Gender>,
    /// Loại cầu hoặc bóng, tối đa 60 ký tự.
    ball_note: Option<String>,
    #[serde(default)]
    court_booked: bool,
}

/// Trường nào bỏ trống thì giữ nguyên; `note`, `ballNote` rỗng là xóa. Gửi trường không sửa được
/// (môn, thể thức) sẽ bị từ chối.
#[derive(Deserialize, ToSchema)]
#[serde(rename_all = "camelCase", deny_unknown_fields)]
pub struct EditListing {
    title: Option<String>,
    note: Option<String>,
    contact: Option<String>,
    venue_name: Option<String>,
    district: Option<String>,
    city: Option<String>,
    latitude: Option<f64>,
    longitude: Option<f64>,
    starts_at: Option<DateTime<Utc>>,
    cutoff: Option<DateTime<Utc>>,
    duration_minutes: Option<i32>,
    level_min: Option<i16>,
    level_max: Option<i16>,
    slots: Option<i32>,
    fee_vnd: Option<i32>,
    /// Gửi `null` để bỏ phí riêng cho nữ.
    #[serde(default, deserialize_with = "present")]
    #[schema(value_type = Option<i32>)]
    fee_female_vnd: Option<Option<i32>>,
    fee_type: Option<FeeType>,
    gender: Option<Gender>,
    ball_note: Option<String>,
    court_booked: Option<bool>,
}

/// Phân biệt gửi `null` (xóa giá trị) với không gửi (giữ nguyên).
fn present<'de, D: serde::Deserializer<'de>>(value: D) -> Result<Option<Option<i32>>, D::Error> {
    Option::deserialize(value).map(Some)
}

impl EditListing {
    fn apply(self, old: Draft, options: Options) -> (Draft, Options) {
        let options = Options {
            fee_type: self.fee_type.unwrap_or(options.fee_type),
            gender: self.gender.unwrap_or(options.gender),
            court_booked: self.court_booked.unwrap_or(options.court_booked),
        };
        let draft = Draft {
            title: self.title.unwrap_or(old.title),
            note: self.note.or(old.note),
            contact: self.contact.unwrap_or(old.contact),
            venue_name: self.venue_name.unwrap_or(old.venue_name),
            district: self.district.unwrap_or(old.district),
            city: self.city.unwrap_or(old.city),
            latitude: self.latitude.unwrap_or(old.latitude),
            longitude: self.longitude.unwrap_or(old.longitude),
            starts_at: self.starts_at.unwrap_or(old.starts_at),
            cutoff: self.cutoff.unwrap_or(old.cutoff),
            duration_minutes: self.duration_minutes.unwrap_or(old.duration_minutes),
            level_min: self.level_min.unwrap_or(old.level_min),
            level_max: self.level_max.unwrap_or(old.level_max),
            slots: self.slots.unwrap_or(old.slots),
            fee_vnd: self.fee_vnd.unwrap_or(old.fee_vnd),
            fee_female_vnd: self.fee_female_vnd.unwrap_or(old.fee_female_vnd),
            ball_note: self.ball_note.or(old.ball_note),
        };
        (draft, options)
    }
}

#[derive(Deserialize, ToSchema)]
#[serde(rename_all = "camelCase")]
pub struct ConfirmListing {
    /// Chơi luôn với số người đã nhận, bỏ các chỗ còn trống.
    #[serde(default)]
    close_remaining: bool,
}

#[derive(Deserialize, ToSchema)]
pub struct CancelListing {
    /// Từ 3 đến 300 ký tự; gửi tới người đã xin vào.
    reason: String,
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
    my_request: Option<JoinStatus>,
    /// Người đang xem đã được nhận nhưng báo không tới được.
    late_withdrawn: bool,
    /// `null` khi người xem không ở trong trận hoặc trận chưa xác nhận.
    contact: Option<String>,
    /// Chỉ chủ kèo và người từng xin vào thấy.
    cancel_reason: Option<String>,
}

#[derive(Deserialize, IntoParams)]
#[into_params(parameter_in = Query)]
pub struct MyParams {
    /// Áp dụng cho cả hai danh sách.
    page: Option<i64>,
}

#[derive(Serialize, ToSchema)]
#[serde(rename_all = "camelCase")]
pub struct MyListings {
    hosting: Vec<Hosted>,
    hosting_total: i64,
    joined: Vec<Joined>,
    joined_total: i64,
    page: i64,
    page_size: i64,
}

#[derive(Serialize, ToSchema)]
#[serde(rename_all = "camelCase")]
pub struct Hosted {
    #[serde(flatten)]
    listing: Summary,
    /// Số yêu cầu đang chờ duyệt.
    pending_requests: i64,
}

#[derive(Serialize, ToSchema)]
#[serde(rename_all = "camelCase")]
pub struct Joined {
    #[serde(flatten)]
    listing: Summary,
    request_status: JoinStatus,
    late_withdrawn: bool,
}

/// Kèo đang mở, còn chỗ và chưa qua hạn chót. Có vị trí thì xếp theo khoảng cách.
#[utoipa::path(get, path = "/", tag = "listings", params(SearchParams),
    responses((status = 200, body = ListingPage), (status = 422, body = Problem)))]
async fn search(
    State(state): State<AppState>,
    Query(params): Query<SearchParams>,
) -> Result<Json<ListingPage>, ApiError> {
    let page = params.page.unwrap_or(1).clamp(1, 1_000);
    let page_size = params.page_size.unwrap_or(PAGE_SIZE).clamp(1, MAX_PAGE_SIZE);
    let now = Utc::now();
    let near = match (params.lat, params.lng, params.radius) {
        (None, None, None) => None,
        (Some(latitude), Some(longitude), Some(radius_meters)) => {
            let limit = settings::load(&state.db).await?.max_radius_meters;
            Some(Circle { latitude, longitude, radius_meters }.validate(limit)?)
        }
        _ => return Err(ApiError::field("radius", "Cần đủ lat, lng và radius.")),
    };
    let filter = Filter {
        open_only: true,
        near,
        format: params.format,
        gender: params.gender,
        sport: params.sport,
        q: params.q.map(|q| q.trim().to_owned()).filter(|q| !q.is_empty()),
        from: Some(params.from.map_or(now, |from| from.max(now))),
        to: params.to,
        level: params.level,
        ..Filter::default()
    };
    let total = store::count(&state.db, &filter).await?;
    let items = store::find(&state.db, &filter, page_size, (page - 1) * page_size).await?;
    Ok(Json(ListingPage { items, total, page, page_size }))
}

#[utoipa::path(post, path = "/", tag = "listings", request_body = CreateListing,
    responses((status = 201, body = Created), (status = 401, body = Problem),
              (status = 409, body = Problem),
              (status = 422, body = Problem)))]
async fn create(
    State(state): State<AppState>,
    AuthUser(host): AuthUser,
    Body(body): Body<CreateListing>,
) -> Result<(StatusCode, Json<Created>), ApiError> {
    let options = Options {
        fee_type: body.fee_type.unwrap_or(FeeType::Fixed),
        gender: body.gender.unwrap_or(Gender::Any),
        court_booked: body.court_booked,
    };
    let draft = Draft {
        title: body.title,
        note: body.note,
        contact: body.contact,
        venue_name: body.venue_name,
        district: body.district,
        city: body.city,
        latitude: body.latitude,
        longitude: body.longitude,
        starts_at: body.starts_at,
        cutoff: body.cutoff.unwrap_or(body.starts_at),
        duration_minutes: body.duration_minutes,
        level_min: body.level_min,
        level_max: body.level_max,
        slots: body.slots,
        fee_vnd: body.fee_vnd,
        fee_female_vnd: body.fee_female_vnd,
        ball_note: body.ball_note,
    }
    .validate(Utc::now())?;
    let mut tx = state.db.begin().await?;
    ensure_may_create(store::lock_host_and_count_active(&mut tx, host).await?)?;
    let id = store::insert(&mut *tx, host, &body.format_code, draft, options)
        .await?
        .ok_or_else(|| ApiError::field("formatCode", "Hãy chọn môn và thể thức."))?;
    tx.commit().await?;
    Ok((StatusCode::CREATED, Json(Created { id })))
}

/// Kèo đã hủy, hết hạn hoặc hoàn tất chỉ chủ kèo và người từng xin vào xem được.
#[utoipa::path(get, path = "/{id}", tag = "listings", params(("id" = Uuid, Path)),
    responses((status = 200, body = ListingDetail), (status = 404, body = Problem)))]
async fn detail(
    State(state): State<AppState>,
    MaybeUser(viewer): MaybeUser,
    Path(id): Path<Uuid>,
) -> Result<Json<ListingDetail>, ApiError> {
    let filter = Filter { id: Some(id), ..Filter::default() };
    let summary = store::find(&state.db, &filter, 1, 0).await?.pop().ok_or_else(no_listing)?;
    let private =
        sqlx::query!("SELECT note, contact, cancel_reason FROM listings WHERE id = $1", id)
            .fetch_one(&state.db)
            .await?;
    let my_request =
        match viewer {
            Some(player) => sqlx::query!(
                r#"SELECT request_status(r.status, listing_status(l.status, l.cutoff, l.starts_at))
                              AS "status!: JoinStatus",
                          r.late_withdrawn_at IS NOT NULL AS "late!"
                   FROM join_requests r JOIN listings l ON l.id = r.listing_id
                   WHERE r.listing_id = $1 AND r.player_id = $2
                   ORDER BY r.created_at DESC, r.id DESC LIMIT 1"#,
                id,
                player
            )
            .fetch_optional(&state.db)
            .await?,
            None => None,
        };
    let is_host = viewer == Some(summary.host_id);
    let is_related = is_host || my_request.is_some();
    let is_closed =
        matches!(summary.status, Status::Cancelled | Status::Expired | Status::Completed);
    let is_admin = match viewer {
        Some(viewer) => is_admin(&state.db, viewer).await?,
        None => false,
    };
    if is_closed && !is_related && !is_admin {
        return Err(ApiError::not_found("Kèo này không còn nữa hoặc đã đóng."));
    }
    let late_withdrawn = my_request.as_ref().is_some_and(|request| request.late);
    let my_request = my_request.map(|request| request.status);
    let is_settled = matches!(summary.status, Status::Confirmed | Status::Completed);
    let may_contact = is_host || (is_settled && my_request == Some(JoinStatus::Accepted));
    Ok(Json(ListingDetail {
        summary,
        note: private.note,
        is_host,
        my_request,
        late_withdrawn,
        contact: may_contact.then_some(private.contact),
        cancel_reason: private.cancel_reason.filter(|_| is_related || is_admin),
    }))
}

/// Sửa kèo khi đang mở và chưa nhận ai.
#[utoipa::path(patch, path = "/{id}", tag = "listings", params(("id" = Uuid, Path)),
    request_body = EditListing,
    responses((status = 204), (status = 403, body = Problem), (status = 409, body = Problem),
              (status = 422, body = Problem)))]
async fn edit(
    State(state): State<AppState>,
    AuthUser(actor): AuthUser,
    Path(id): Path<Uuid>,
    Body(body): Body<EditListing>,
) -> Result<StatusCode, ApiError> {
    let now = Utc::now();
    let mut tx = state.db.begin().await?;
    let listing = store::lock(&mut tx, id).await?.ok_or_else(no_listing)?;
    listing.ensure_editable(actor, now)?;
    let (old_draft, old_options) = store::load_draft(&mut tx, id).await?;
    let (draft, options) = body.apply(old_draft.clone(), old_options);
    let draft = draft.validate(now)?;
    if (&draft, options) == (&old_draft, old_options) {
        return Ok(StatusCode::NO_CONTENT);
    }
    store::update_draft(&mut tx, id, draft, options).await?;
    let waiting = store::pending_players(&mut *tx, id).await?;
    notifications::send(&state, &mut tx, id, &waiting, Notice::ListingEdited).await?;
    tx.commit().await?;
    Ok(StatusCode::NO_CONTENT)
}

/// Chốt trận: liên hệ mở cho người trong trận, yêu cầu còn chờ hết hiệu lực.
#[utoipa::path(post, path = "/{id}/confirm", tag = "listings", params(("id" = Uuid, Path)),
    request_body = ConfirmListing,
    responses((status = 204), (status = 403, body = Problem), (status = 409, body = Problem)))]
async fn confirm(
    State(state): State<AppState>,
    AuthUser(actor): AuthUser,
    Path(id): Path<Uuid>,
    Body(body): Body<ConfirmListing>,
) -> Result<StatusCode, ApiError> {
    let mut tx = state.db.begin().await?;
    let mut listing = store::lock(&mut tx, id).await?.ok_or_else(no_listing)?;
    listing.confirm(actor, body.close_remaining, Utc::now())?;
    store::save(&mut tx, id, &listing).await?;
    let waiting =
        store::close_requests(&mut *tx, id, &[RequestStatus::Pending], RequestStatus::Expired)
            .await?;
    let players = store::accepted_players(&mut *tx, id).await?;
    notifications::send(&state, &mut tx, id, &players, Notice::MatchConfirmed).await?;
    notifications::send(&state, &mut tx, id, &waiting, Notice::RequestClosed).await?;
    tx.commit().await?;
    Ok(StatusCode::NO_CONTENT)
}

/// Hủy trước giờ chơi, bắt buộc nêu lý do.
#[utoipa::path(post, path = "/{id}/cancel", tag = "listings", params(("id" = Uuid, Path)),
    request_body = CancelListing,
    responses((status = 204), (status = 403, body = Problem), (status = 409, body = Problem),
              (status = 422, body = Problem)))]
async fn cancel(
    State(state): State<AppState>,
    AuthUser(actor): AuthUser,
    Path(id): Path<Uuid>,
    Body(body): Body<CancelListing>,
) -> Result<StatusCode, ApiError> {
    let reason = validate_reason(&body.reason)?;
    let mut tx = state.db.begin().await?;
    let mut listing = store::lock(&mut tx, id).await?.ok_or_else(no_listing)?;
    listing.cancel(actor, Utc::now())?;
    let people = store::save_cancelled(&mut tx, id, &listing, &reason).await?;
    let notice = Notice::ListingCancelled { reason: &reason };
    notifications::send(&state, &mut tx, id, &people, notice).await?;
    tx.commit().await?;
    Ok(StatusCode::NO_CONTENT)
}

/// Ghi nhận trận đã chơi xong; chỉ làm được sau khi hết giờ.
#[utoipa::path(post, path = "/{id}/complete", tag = "listings", params(("id" = Uuid, Path)),
    responses((status = 204), (status = 403, body = Problem), (status = 409, body = Problem)))]
async fn complete(
    State(state): State<AppState>,
    AuthUser(actor): AuthUser,
    Path(id): Path<Uuid>,
) -> Result<StatusCode, ApiError> {
    let mut tx = state.db.begin().await?;
    let mut listing = store::lock(&mut tx, id).await?.ok_or_else(no_listing)?;
    listing.complete(actor, Utc::now())?;
    store::save(&mut tx, id, &listing).await?;
    let players = store::accepted_players(&mut *tx, id).await?;
    notifications::send(&state, &mut tx, id, &players, Notice::MatchCompleted).await?;
    tx.commit().await?;
    Ok(StatusCode::NO_CONTENT)
}

/// Kèo mình tạo và kèo mình xin tham gia.
#[utoipa::path(get, path = "/listings", tag = "listings", params(MyParams),
    responses((status = 200, body = MyListings), (status = 401, body = Problem)))]
async fn mine(
    State(state): State<AppState>,
    AuthUser(user): AuthUser,
    Query(params): Query<MyParams>,
) -> Result<Json<MyListings>, ApiError> {
    const LIMIT: i64 = 50;
    let page = params.page.unwrap_or(1).clamp(1, 1_000);
    let offset = (page - 1) * LIMIT;
    let hosted_by = Filter { host: Some(user), ..Filter::default() };
    let joined_by = Filter { player: Some(user), ..Filter::default() };
    let hosting = store::find(&state.db, &hosted_by, LIMIT, offset).await?;
    let mut pending: std::collections::HashMap<Uuid, i64> = sqlx::query!(
        r#"SELECT r.listing_id, count(*) AS "count!"
           FROM join_requests r JOIN listings l ON l.id = r.listing_id
           WHERE l.host_id = $1 AND request_status(
               r.status, listing_status(l.status, l.cutoff, l.starts_at)) = 'pending'
           GROUP BY r.listing_id"#,
        user
    )
    .fetch_all(&state.db)
    .await?
    .into_iter()
    .map(|row| (row.listing_id, row.count))
    .collect();
    let hosting = hosting
        .into_iter()
        .map(|listing| {
            let pending_requests = pending.remove(&listing.id).unwrap_or_default();
            Hosted { listing, pending_requests }
        })
        .collect();
    let listings = store::find(&state.db, &joined_by, LIMIT, offset).await?;
    let mut statuses: std::collections::HashMap<Uuid, (JoinStatus, bool)> = sqlx::query!(
        r#"SELECT DISTINCT ON (r.listing_id) r.listing_id,
                  request_status(r.status, listing_status(l.status, l.cutoff, l.starts_at))
                      AS "status!: JoinStatus",
                  r.late_withdrawn_at IS NOT NULL AS "late!"
           FROM join_requests r JOIN listings l ON l.id = r.listing_id
           WHERE r.player_id = $1 ORDER BY r.listing_id, r.created_at DESC, r.id DESC"#,
        user
    )
    .fetch_all(&state.db)
    .await?
    .into_iter()
    .map(|row| (row.listing_id, (row.status, row.late)))
    .collect();
    let joined = listings
        .into_iter()
        .filter_map(|listing| {
            let (request_status, late_withdrawn) = statuses.remove(&listing.id)?;
            Some(Joined { listing, request_status, late_withdrawn })
        })
        .collect();
    Ok(Json(MyListings {
        hosting,
        hosting_total: store::count(&state.db, &hosted_by).await?,
        joined,
        joined_total: store::count(&state.db, &joined_by).await?,
        page,
        page_size: LIMIT,
    }))
}

pub fn no_listing() -> ApiError {
    ApiError::not_found("Không tìm thấy kèo này.")
}
