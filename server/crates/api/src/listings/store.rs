use chrono::{DateTime, Utc};
use domain::{
    geo::Circle,
    listing::{Draft, Listing, ListingStatus, RequestStatus},
};
use serde::{Deserialize, Serialize};
use sqlx::{PgConnection, PgExecutor, PgPool};
use utoipa::ToSchema;
use uuid::Uuid;

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize, ToSchema, sqlx::Type)]
#[serde(rename_all = "snake_case")]
#[sqlx(type_name = "text", rename_all = "snake_case")]
pub enum FeeType {
    /// Mỗi người trả đúng số tiền này.
    Fixed,
    /// Chia đều sau trận, số tiền là ước tính.
    Split,
}

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize, ToSchema, sqlx::Type)]
#[serde(rename_all = "snake_case")]
#[sqlx(type_name = "text", rename_all = "snake_case")]
pub enum Gender {
    Any,
    Male,
    Female,
}

/// Lựa chọn không có quy tắc nghiệp vụ kèm theo nên không đi qua domain.
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub struct Options {
    pub fee_type: FeeType,
    pub gender: Gender,
    pub court_booked: bool,
}

/// `ListingStatus` của domain, ở dạng đọc từ database và trả ra JSON.
#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize, ToSchema, sqlx::Type)]
#[serde(rename_all = "snake_case")]
#[sqlx(type_name = "text", rename_all = "snake_case")]
#[schema(as = ListingStatus)]
pub enum Status {
    Open,
    Matched,
    Confirmed,
    Completed,
    Cancelled,
    Expired,
}

/// `RequestStatus` của domain, ở dạng đọc từ database và trả ra JSON.
#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, ToSchema, sqlx::Type)]
#[serde(rename_all = "snake_case")]
#[sqlx(type_name = "text", rename_all = "snake_case")]
#[schema(as = RequestStatus)]
pub enum JoinStatus {
    Pending,
    Accepted,
    Rejected,
    Withdrawn,
    Cancelled,
    Expired,
}

/// Kèo như hiện trên thẻ danh sách. Không chứa thông tin liên hệ.
#[derive(Serialize, ToSchema)]
#[serde(rename_all = "camelCase")]
pub struct Summary {
    pub id: Uuid,
    pub host_id: Uuid,
    pub host_name: String,
    /// Trạng thái hiệu lực lúc trả lời: quá hạn là `expired` ngay.
    pub status: Status,
    pub sport_code: String,
    pub sport_name: String,
    pub format_code: String,
    pub format_name: String,
    pub side_size: i32,
    pub title: String,
    pub venue_name: String,
    pub district: String,
    pub city: String,
    pub latitude: f64,
    pub longitude: f64,
    /// Khoảng cách tới tâm tìm kiếm; `null` khi không tìm theo vị trí.
    pub distance_meters: Option<i32>,
    pub starts_at: DateTime<Utc>,
    /// Hạn chót nhận người và rút lui tự do.
    pub cutoff: DateTime<Utc>,
    pub duration_minutes: i32,
    pub level_min: i16,
    pub level_max: i16,
    pub slots: i32,
    /// Số người đang giữ chỗ. Kèo đã hủy hoặc hết hạn giữ con số cuối cùng.
    pub accepted: i32,
    pub fee_vnd: i32,
    /// `null` là nữ trả như `feeVnd`.
    pub fee_female_vnd: Option<i32>,
    pub fee_type: FeeType,
    /// Giới tính cần tìm. Chỉ là thông tin, server không chặn.
    pub gender: Gender,
    pub ball_note: Option<String>,
    pub court_booked: bool,
}

/// Trường `None` nghĩa là không lọc theo điều kiện đó.
#[derive(Default)]
pub struct Filter {
    pub id: Option<Uuid>,
    pub host: Option<Uuid>,
    pub player: Option<Uuid>,
    pub sport: Option<String>,
    pub format: Option<String>,
    pub q: Option<String>,
    pub from: Option<DateTime<Utc>>,
    pub to: Option<DateTime<Utc>>,
    pub level: Option<i16>,
    pub gender: Option<Gender>,
    pub near: Option<Circle>,
    /// Chỉ kèo đang mở, còn chỗ và chưa qua hạn chót.
    pub open_only: bool,
    pub status: Option<Status>,
}

/// Có vị trí thì gần trước. Còn lại: kèo sắp tới đứng trước, kèo đã qua theo sau, mới nhất trước.
/// Bộ lọc nằm trong hàm SQL `matching_listings` để `find` và `count` không lệch nhau.
pub async fn find(
    db: &PgPool,
    filter: &Filter,
    limit: i64,
    offset: i64,
) -> Result<Vec<Summary>, sqlx::Error> {
    sqlx::query_as!(
        Summary,
        r#"SELECT l.id, l.host_id, u.display_name AS host_name,
                  listing_status(l.status, l.cutoff, l.starts_at) AS "status!: Status",
                  s.code AS sport_code, s.name AS sport_name,
                  f.code AS format_code, f.name AS format_name, f.side_size,
                  l.title, l.venue_name, l.district, l.city, l.latitude, l.longitude,
                  distance.meters AS distance_meters,
                  l.starts_at, l.cutoff, l.duration_minutes,
                  l.level_min, l.level_max, l.slots, l.accepted, l.fee_vnd,
                  l.fee_female_vnd, l.fee_type AS "fee_type: FeeType",
                  l.gender AS "gender: Gender", l.ball_note, l.court_booked
           FROM listings l
           JOIN users u ON u.id = l.host_id
           JOIN sport_formats f ON f.code = l.format_code
           JOIN sports s ON s.code = f.sport_code
           CROSS JOIN LATERAL (SELECT round(ST_Distance(l.location,
               ST_SetSRID(ST_MakePoint($12, $11), 4326)::geography))::integer AS meters) distance
           WHERE l.id IN (SELECT * FROM matching_listings(
               $1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14, $15))
           ORDER BY distance.meters,
                    l.starts_at <= now(),
                    CASE WHEN l.starts_at <= now() THEN l.starts_at END DESC,
                    l.starts_at, l.id
           LIMIT $16 OFFSET $17"#,
        filter.id,
        filter.host,
        filter.player,
        filter.sport,
        filter.format,
        filter.q,
        filter.from,
        filter.to,
        filter.level,
        filter.gender as Option<Gender>,
        filter.near.map(|near| near.latitude),
        filter.near.map(|near| near.longitude),
        filter.near.map(|near| near.radius_meters),
        filter.open_only,
        filter.status as Option<Status>,
        limit,
        offset,
    )
    .fetch_all(db)
    .await
}

pub async fn count(db: &PgPool, filter: &Filter) -> Result<i64, sqlx::Error> {
    sqlx::query_scalar!(
        r#"SELECT count(*) AS "count!" FROM matching_listings(
               $1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14, $15)"#,
        filter.id,
        filter.host,
        filter.player,
        filter.sport,
        filter.format,
        filter.q,
        filter.from,
        filter.to,
        filter.level,
        filter.gender as Option<Gender>,
        filter.near.map(|near| near.latitude),
        filter.near.map(|near| near.longitude),
        filter.near.map(|near| near.radius_meters),
        filter.open_only,
        filter.status as Option<Status>,
    )
    .fetch_one(db)
    .await
}

pub struct HostedCounts {
    /// Chưa kết thúc. Trận đã chơi xong mà chủ kèo quên bấm hoàn tất thì không tính.
    pub active: i64,
    /// Đăng trong 24 giờ qua, kể cả đã hủy.
    pub last_day: i64,
}

/// Khóa dòng người dùng để hai lượt đăng song song không cùng lọt qua hạn mức.
pub async fn lock_host_and_count_listings(
    db: &mut PgConnection,
    host: Uuid,
) -> Result<HostedCounts, sqlx::Error> {
    sqlx::query!("SELECT id FROM users WHERE id = $1 FOR NO KEY UPDATE", host)
        .fetch_one(&mut *db)
        .await?;
    sqlx::query_as!(
        HostedCounts,
        r#"SELECT count(*) FILTER (
                      WHERE listing_status(status, cutoff, starts_at)
                                IN ('open', 'matched', 'confirmed')
                        AND starts_at + make_interval(mins => duration_minutes) > now()
                  ) AS "active!",
                  count(*) FILTER (WHERE created_at > now() - interval '24 hours') AS "last_day!"
           FROM listings WHERE host_id = $1"#,
        host
    )
    .fetch_one(db)
    .await
}

/// `None` khi thể thức không tồn tại.
pub async fn insert(
    db: impl PgExecutor<'_>,
    host: Uuid,
    format_code: &str,
    draft: Draft,
    options: Options,
) -> Result<Option<Uuid>, sqlx::Error> {
    sqlx::query_scalar!(
        "INSERT INTO listings (host_id, format_code, title, note, contact, venue_name, district,
                               city, latitude, longitude, starts_at, cutoff, duration_minutes,
                               level_min, level_max, slots, fee_vnd, fee_female_vnd, ball_note,
                               fee_type, gender, court_booked)
         SELECT $1, code, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14, $15, $16, $17, $18,
                $19, $20, $21, $22
         FROM sport_formats WHERE code = $2
         RETURNING id",
        host,
        format_code,
        draft.title,
        draft.note,
        draft.contact,
        draft.venue_name,
        draft.district,
        draft.city,
        draft.latitude,
        draft.longitude,
        draft.starts_at,
        draft.cutoff,
        draft.duration_minutes,
        draft.level_min,
        draft.level_max,
        draft.slots,
        draft.fee_vnd,
        draft.fee_female_vnd,
        draft.ball_note,
        options.fee_type as FeeType,
        options.gender as Gender,
        options.court_booked,
    )
    .fetch_optional(db)
    .await
}

pub async fn load_draft(db: &mut PgConnection, id: Uuid) -> Result<(Draft, Options), sqlx::Error> {
    let options = sqlx::query_as!(
        Options,
        r#"SELECT fee_type AS "fee_type: FeeType", gender AS "gender: Gender", court_booked
           FROM listings WHERE id = $1"#,
        id
    )
    .fetch_one(&mut *db)
    .await?;
    let draft = sqlx::query_as!(
        Draft,
        "SELECT title, note, contact, venue_name, district, city, latitude, longitude, starts_at,
                cutoff, duration_minutes, level_min, level_max, slots, fee_vnd,
                fee_female_vnd, ball_note
         FROM listings WHERE id = $1",
        id
    )
    .fetch_one(db)
    .await?;
    Ok((draft, options))
}

pub async fn update_draft(
    db: &mut PgConnection,
    id: Uuid,
    draft: Draft,
    options: Options,
) -> Result<(), sqlx::Error> {
    sqlx::query!(
        "UPDATE listings SET title = $2, note = $3, contact = $4, venue_name = $5, district = $6,
                city = $7, latitude = $8, longitude = $9, starts_at = $10, cutoff = $11,
                duration_minutes = $12, level_min = $13, level_max = $14, slots = $15,
                fee_vnd = $16, fee_female_vnd = $17, ball_note = $18, fee_type = $19,
                gender = $20, court_booked = $21, host_reminded_at = NULL, updated_at = now()
         WHERE id = $1",
        id,
        draft.title,
        draft.note,
        draft.contact,
        draft.venue_name,
        draft.district,
        draft.city,
        draft.latitude,
        draft.longitude,
        draft.starts_at,
        draft.cutoff,
        draft.duration_minutes,
        draft.level_min,
        draft.level_max,
        draft.slots,
        draft.fee_vnd,
        draft.fee_female_vnd,
        draft.ball_note,
        options.fee_type as FeeType,
        options.gender as Gender,
        options.court_booked,
    )
    .execute(db)
    .await?;
    Ok(())
}

/// Khóa dòng kèo tới hết transaction: mọi thay đổi số chỗ và trạng thái của một kèo diễn ra lần lượt.
pub async fn lock(db: &mut PgConnection, id: Uuid) -> Result<Option<Listing>, sqlx::Error> {
    let row = sqlx::query!(
        r#"SELECT l.host_id, u.suspended_at IS NOT NULL AS "host_suspended!", l.status, l.starts_at,
                  l.cutoff, l.duration_minutes, l.slots, l.accepted
           FROM listings l JOIN users u ON u.id = l.host_id
           WHERE l.id = $1 FOR UPDATE OF l"#,
        id
    )
    .fetch_optional(db)
    .await?;
    let Some(row) = row else {
        return Ok(None);
    };
    let status = ListingStatus::parse(&row.status)
        .ok_or_else(|| sqlx::Error::Decode(format!("trạng thái kèo lạ: {}", row.status).into()))?;
    Ok(Some(Listing {
        host_id: row.host_id,
        host_suspended: row.host_suspended,
        status,
        starts_at: row.starts_at,
        cutoff: row.cutoff,
        duration_minutes: row.duration_minutes,
        slots: row.slots,
        accepted: row.accepted,
    }))
}

pub async fn save(db: &mut PgConnection, id: Uuid, listing: &Listing) -> Result<(), sqlx::Error> {
    sqlx::query!(
        "UPDATE listings SET accepted = $2, slots = $3, status = $4, updated_at = now(),
                confirmed_at = CASE WHEN $4 = 'confirmed' THEN COALESCE(confirmed_at, now())
                                    ELSE confirmed_at END,
                completed_at = CASE WHEN $4 = 'completed' THEN now() END,
                cancelled_at = CASE WHEN $4 = 'cancelled' THEN now() END
         WHERE id = $1",
        id,
        listing.accepted,
        listing.slots,
        listing.status.as_str(),
    )
    .execute(db)
    .await?;
    Ok(())
}

/// Ghi việc hủy kèo cùng lý do và đóng mọi yêu cầu còn hiệu lực; trả về những người bị ảnh hưởng.
pub async fn save_cancelled(
    db: &mut PgConnection,
    id: Uuid,
    listing: &Listing,
    reason: &str,
) -> Result<Vec<Uuid>, sqlx::Error> {
    save(&mut *db, id, listing).await?;
    sqlx::query!("UPDATE listings SET cancel_reason = $2 WHERE id = $1", id, reason)
        .execute(&mut *db)
        .await?;
    let live = [RequestStatus::Pending, RequestStatus::Accepted];
    close_requests(db, id, &live, RequestStatus::Cancelled).await
}

/// Đóng các yêu cầu đang ở trạng thái `from`; trả về người gửi của chúng.
pub async fn close_requests(
    db: impl PgExecutor<'_>,
    listing_id: Uuid,
    from: &[RequestStatus],
    to: RequestStatus,
) -> Result<Vec<Uuid>, sqlx::Error> {
    let from: Vec<String> = from.iter().map(|status| status.as_str().to_owned()).collect();
    sqlx::query_scalar!(
        "UPDATE join_requests SET status = $3, decided_at = now()
         WHERE listing_id = $1 AND status = ANY($2) RETURNING player_id",
        listing_id,
        &from,
        to.as_str(),
    )
    .fetch_all(db)
    .await
}

pub async fn accepted_players(
    db: impl PgExecutor<'_>,
    listing_id: Uuid,
) -> Result<Vec<Uuid>, sqlx::Error> {
    sqlx::query_scalar!(
        "SELECT player_id FROM join_requests WHERE listing_id = $1 AND status = 'accepted'",
        listing_id
    )
    .fetch_all(db)
    .await
}

pub async fn pending_players(
    db: impl PgExecutor<'_>,
    listing_id: Uuid,
) -> Result<Vec<Uuid>, sqlx::Error> {
    sqlx::query_scalar!(
        "SELECT player_id FROM join_requests WHERE listing_id = $1 AND status = 'pending'",
        listing_id
    )
    .fetch_all(db)
    .await
}
