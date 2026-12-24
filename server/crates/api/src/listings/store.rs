use chrono::{DateTime, Utc};
use domain::listing::{Draft, Listing};
use serde::Serialize;
use sqlx::{PgConnection, PgPool};
use utoipa::ToSchema;
use uuid::Uuid;

/// Kèo như hiện trên thẻ danh sách. Không chứa thông tin liên hệ.
#[derive(Serialize, ToSchema)]
#[serde(rename_all = "camelCase")]
pub struct Summary {
    pub id: Uuid,
    pub host_id: Uuid,
    pub host_name: String,
    pub sport_code: String,
    pub sport_name: String,
    pub format_name: String,
    pub side_size: i32,
    pub title: String,
    pub venue_name: String,
    pub district: String,
    pub city: String,
    pub starts_at: DateTime<Utc>,
    pub duration_minutes: i32,
    pub level_min: i16,
    pub level_max: i16,
    pub slots: i32,
    pub accepted: i32,
    pub fee_vnd: i32,
    pub cancelled: bool,
}

/// Trường `None` nghĩa là không lọc theo điều kiện đó.
#[derive(Default)]
pub struct Filter {
    pub id: Option<Uuid>,
    pub host: Option<Uuid>,
    pub player: Option<Uuid>,
    pub sport: Option<String>,
    pub q: Option<String>,
    pub from: Option<DateTime<Utc>>,
    pub to: Option<DateTime<Utc>>,
    pub level: Option<i16>,
    /// Chỉ kèo chưa hủy và còn chỗ.
    pub open_only: bool,
}

/// Kèo sắp tới đứng trước, gần nhất trên cùng; kèo đã qua theo sau, mới nhất trước.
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
                  s.code AS sport_code, s.name AS sport_name,
                  f.name AS format_name, f.side_size,
                  l.title, l.venue_name, l.district, l.city, l.starts_at, l.duration_minutes,
                  l.level_min, l.level_max, l.slots, l.accepted, l.fee_vnd,
                  l.cancelled_at IS NOT NULL AS "cancelled!"
           FROM listings l
           JOIN users u ON u.id = l.host_id
           JOIN sport_formats f ON f.code = l.format_code
           JOIN sports s ON s.code = f.sport_code
           WHERE l.id IN (SELECT * FROM matching_listings($1, $2, $3, $4, $5, $6, $7, $8, $9))
           ORDER BY l.starts_at <= now(),
                    CASE WHEN l.starts_at <= now() THEN l.starts_at END DESC,
                    l.starts_at, l.id
           LIMIT $10 OFFSET $11"#,
        filter.id,
        filter.host,
        filter.player,
        filter.sport,
        filter.q,
        filter.from,
        filter.to,
        filter.level,
        filter.open_only,
        limit,
        offset,
    )
    .fetch_all(db)
    .await
}

pub async fn count(db: &PgPool, filter: &Filter) -> Result<i64, sqlx::Error> {
    sqlx::query_scalar!(
        r#"SELECT count(*) AS "count!"
           FROM matching_listings($1, $2, $3, $4, $5, $6, $7, $8, $9)"#,
        filter.id,
        filter.host,
        filter.player,
        filter.sport,
        filter.q,
        filter.from,
        filter.to,
        filter.level,
        filter.open_only,
    )
    .fetch_one(db)
    .await
}

/// `None` khi thể thức không tồn tại.
pub async fn insert(
    db: &PgPool,
    host: Uuid,
    format_code: &str,
    draft: Draft,
) -> Result<Option<Uuid>, sqlx::Error> {
    sqlx::query_scalar!(
        "INSERT INTO listings (host_id, format_code, title, note, contact, venue_name, district,
                               city, starts_at, duration_minutes, level_min, level_max, slots,
                               fee_vnd)
         SELECT $1, code, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14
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
        draft.starts_at,
        draft.duration_minutes,
        draft.level_min,
        draft.level_max,
        draft.slots,
        draft.fee_vnd,
    )
    .fetch_optional(db)
    .await
}

/// Khóa dòng kèo tới hết transaction: mọi thay đổi số chỗ của một kèo diễn ra lần lượt.
pub async fn lock(db: &mut PgConnection, id: Uuid) -> Result<Option<Listing>, sqlx::Error> {
    sqlx::query_as!(
        Listing,
        r#"SELECT host_id, starts_at, slots, accepted, cancelled_at IS NOT NULL AS "cancelled!"
           FROM listings WHERE id = $1 FOR UPDATE"#,
        id
    )
    .fetch_optional(db)
    .await
}

pub async fn save(db: &mut PgConnection, id: Uuid, listing: &Listing) -> Result<(), sqlx::Error> {
    sqlx::query!(
        "UPDATE listings SET accepted = $2, updated_at = now(),
                cancelled_at = CASE WHEN $3 THEN COALESCE(cancelled_at, now()) END
         WHERE id = $1",
        id,
        listing.accepted,
        listing.cancelled,
    )
    .execute(db)
    .await?;
    Ok(())
}
