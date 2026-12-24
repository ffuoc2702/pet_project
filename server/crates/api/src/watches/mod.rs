//! Theo dõi kèo. Riêng tư: theo dõi của người khác coi như không tồn tại.

pub mod matching;

use axum::{Json, extract::State, http::StatusCode};
use chrono::{DateTime, NaiveDate, Utc};
use domain::{
    geo::Circle,
    watch::{self, Draft, WatchError},
};
use serde::{Deserialize, Serialize};
use sqlx::{PgConnection, PgExecutor};
use utoipa::ToSchema;
use utoipa_axum::{router::OpenApiRouter, routes};
use uuid::Uuid;

use crate::{
    auth::AuthUser,
    error::{ApiError, Problem},
    http::{AppState, Json as Body, Path, present},
    settings,
};

pub fn routes() -> OpenApiRouter<AppState> {
    OpenApiRouter::new()
        .routes(routes!(list_watches, create_watch))
        .routes(routes!(edit_watch, delete_watch))
        .routes(routes!(pause_watch))
        .routes(routes!(resume_watch))
}

#[derive(Serialize, ToSchema)]
#[serde(rename_all = "snake_case")]
pub enum WatchStatus {
    Active,
    Paused,
    Expired,
}

#[derive(Serialize, ToSchema)]
#[serde(rename_all = "camelCase")]
pub struct Watch {
    id: Uuid,
    sport_code: String,
    sport_name: String,
    /// `null` là mọi thể thức.
    format_code: Option<String>,
    format_name: Option<String>,
    place_name: Option<String>,
    latitude: f64,
    longitude: f64,
    /// Mét.
    radius: i32,
    /// Ngày theo giờ Việt Nam, gồm trọn cả hai đầu.
    from_date: NaiveDate,
    to_date: NaiveDate,
    /// Gửi thêm email khi có kèo khớp.
    email: bool,
    status: WatchStatus,
}

#[derive(Deserialize, ToSchema)]
#[serde(rename_all = "camelCase")]
pub struct CreateWatch {
    sport_code: String,
    format_code: Option<String>,
    /// Tên để người dùng nhận ra điểm trung tâm, tối đa 100 ký tự.
    place_name: Option<String>,
    latitude: f64,
    longitude: f64,
    radius: i32,
    from_date: NaiveDate,
    to_date: NaiveDate,
    #[serde(default)]
    email: bool,
}

/// Trường nào bỏ trống thì giữ nguyên. Đổi môn mà không gửi `formatCode` thì bỏ thể thức cũ.
#[derive(Deserialize, ToSchema)]
#[serde(rename_all = "camelCase")]
pub struct EditWatch {
    sport_code: Option<String>,
    /// Gửi `null` để nhận mọi thể thức.
    #[serde(default, deserialize_with = "present")]
    #[schema(value_type = Option<String>)]
    format_code: Option<Option<String>>,
    place_name: Option<String>,
    latitude: Option<f64>,
    longitude: Option<f64>,
    radius: Option<i32>,
    from_date: Option<NaiveDate>,
    to_date: Option<NaiveDate>,
    email: Option<bool>,
}

struct Row {
    sport_code: String,
    format_code: Option<String>,
    place_name: Option<String>,
    latitude: f64,
    longitude: f64,
    radius_meters: i32,
    from_date: NaiveDate,
    to_date: NaiveDate,
    send_email: bool,
    is_paused: bool,
}

#[derive(Serialize, ToSchema)]
pub struct CreatedWatch {
    id: Uuid,
}

/// Theo dõi của tôi, mới nhất trước.
#[utoipa::path(get, path = "/", tag = "watches",
    responses((status = 200, body = Vec<Watch>), (status = 401, body = Problem)))]
async fn list_watches(
    State(state): State<AppState>,
    AuthUser(user): AuthUser,
) -> Result<Json<Vec<Watch>>, ApiError> {
    let now = Utc::now();
    let rows = sqlx::query!(
        r#"SELECT w.id, w.sport_code, s.name AS sport_name, w.format_code,
                  f.name AS "format_name?", w.place_name, w.latitude, w.longitude,
                  w.radius_meters, w.from_date, w.to_date, w.send_email, w.is_paused
           FROM watches w
           JOIN sports s ON s.code = w.sport_code
           LEFT JOIN sport_formats f ON f.code = w.format_code
           WHERE w.user_id = $1 ORDER BY w.created_at DESC, w.id DESC LIMIT 200"#,
        user
    )
    .fetch_all(&state.db)
    .await?;
    let watches = rows.into_iter().map(|row| Watch {
        status: match (watch::is_expired(row.to_date, now), row.is_paused) {
            (true, _) => WatchStatus::Expired,
            (false, true) => WatchStatus::Paused,
            (false, false) => WatchStatus::Active,
        },
        id: row.id,
        sport_code: row.sport_code,
        sport_name: row.sport_name,
        format_code: row.format_code,
        format_name: row.format_name,
        place_name: row.place_name,
        latitude: row.latitude,
        longitude: row.longitude,
        radius: row.radius_meters,
        from_date: row.from_date,
        to_date: row.to_date,
        email: row.send_email,
    });
    Ok(Json(watches.collect()))
}

/// Tạo và bật ngay. Kèo đang mở mà khớp cũng được báo.
#[utoipa::path(post, path = "/", tag = "watches", request_body = CreateWatch,
    responses((status = 201, body = CreatedWatch), (status = 401, body = Problem),
              (status = 409, body = Problem), (status = 422, body = Problem)))]
async fn create_watch(
    State(state): State<AppState>,
    AuthUser(user): AuthUser,
    Body(body): Body<CreateWatch>,
) -> Result<(StatusCode, Json<CreatedWatch>), ApiError> {
    let now = Utc::now();
    let limits = settings::load(&state.db).await?.watch_limits();
    let row = Row {
        sport_code: body.sport_code,
        format_code: body.format_code,
        place_name: body.place_name,
        latitude: body.latitude,
        longitude: body.longitude,
        radius_meters: body.radius,
        from_date: body.from_date,
        to_date: body.to_date,
        send_email: body.email,
        is_paused: false,
    }
    .validate(now, &limits)?;
    let mut tx = state.db.begin().await?;
    ensure_sport_exists(&mut *tx, &row).await?;
    watch::ensure_may_activate(lock_owner_and_count_active(&mut tx, user, None).await?, &limits)?;
    let id = sqlx::query_scalar!(
        "INSERT INTO watches (user_id, sport_code, format_code, place_name, latitude, longitude,
                              radius_meters, from_date, to_date, send_email)
         VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10) RETURNING id",
        user,
        row.sport_code,
        row.format_code,
        row.place_name,
        row.latitude,
        row.longitude,
        row.radius_meters,
        row.from_date,
        row.to_date,
        row.send_email,
    )
    .fetch_one(&mut *tx)
    .await?;
    tx.commit().await?;
    Ok((StatusCode::CREATED, Json(CreatedWatch { id })))
}

/// Sửa theo dõi đã hết hạn thì nó về "tạm dừng", phải bật lại.
#[utoipa::path(patch, path = "/{id}", tag = "watches", params(("id" = Uuid, Path)),
    request_body = EditWatch,
    responses((status = 204), (status = 404, body = Problem), (status = 422, body = Problem)))]
async fn edit_watch(
    State(state): State<AppState>,
    AuthUser(user): AuthUser,
    Path(id): Path<Uuid>,
    Body(body): Body<EditWatch>,
) -> Result<StatusCode, ApiError> {
    let now = Utc::now();
    let limits = settings::load(&state.db).await?.watch_limits();
    let mut tx = state.db.begin().await?;
    let old = lock(&mut tx, id, user).await?;
    let is_paused = old.is_paused || watch::is_expired(old.to_date, now);
    let old_format = if body.sport_code.is_some() { None } else { old.format_code };
    let row = Row {
        sport_code: body.sport_code.unwrap_or(old.sport_code),
        format_code: body.format_code.unwrap_or(old_format),
        place_name: body.place_name.or(old.place_name),
        latitude: body.latitude.unwrap_or(old.latitude),
        longitude: body.longitude.unwrap_or(old.longitude),
        radius_meters: body.radius.unwrap_or(old.radius_meters),
        from_date: body.from_date.unwrap_or(old.from_date),
        to_date: body.to_date.unwrap_or(old.to_date),
        send_email: body.email.unwrap_or(old.send_email),
        is_paused,
    }
    .validate(now, &limits)?;
    ensure_sport_exists(&mut *tx, &row).await?;
    sqlx::query!(
        "UPDATE watches SET sport_code = $2, format_code = $3, place_name = $4, latitude = $5,
                longitude = $6, radius_meters = $7, from_date = $8, to_date = $9, send_email = $10,
                is_paused = $11
         WHERE id = $1",
        id,
        row.sport_code,
        row.format_code,
        row.place_name,
        row.latitude,
        row.longitude,
        row.radius_meters,
        row.from_date,
        row.to_date,
        row.send_email,
        row.is_paused,
    )
    .execute(&mut *tx)
    .await?;
    tx.commit().await?;
    Ok(StatusCode::NO_CONTENT)
}

#[utoipa::path(delete, path = "/{id}", tag = "watches", params(("id" = Uuid, Path)),
    responses((status = 204), (status = 404, body = Problem)))]
async fn delete_watch(
    State(state): State<AppState>,
    AuthUser(user): AuthUser,
    Path(id): Path<Uuid>,
) -> Result<StatusCode, ApiError> {
    let deleted = sqlx::query!("DELETE FROM watches WHERE id = $1 AND user_id = $2", id, user)
        .execute(&state.db)
        .await?;
    if deleted.rows_affected() == 0 {
        return Err(no_watch());
    }
    Ok(StatusCode::NO_CONTENT)
}

/// Tạm dừng; đang tạm dừng rồi thì không đổi gì.
#[utoipa::path(post, path = "/{id}/pause", tag = "watches", params(("id" = Uuid, Path)),
    responses((status = 204), (status = 404, body = Problem)))]
async fn pause_watch(
    State(state): State<AppState>,
    AuthUser(user): AuthUser,
    Path(id): Path<Uuid>,
) -> Result<StatusCode, ApiError> {
    let paused = sqlx::query!(
        "UPDATE watches SET is_paused = true WHERE id = $1 AND user_id = $2",
        id,
        user
    )
    .execute(&state.db)
    .await?;
    if paused.rows_affected() == 0 {
        return Err(no_watch());
    }
    Ok(StatusCode::NO_CONTENT)
}

/// Bật lại, có tính hạn mức. Kèo đã báo trước đó không báo lại.
#[utoipa::path(post, path = "/{id}/resume", tag = "watches", params(("id" = Uuid, Path)),
    responses((status = 204), (status = 404, body = Problem), (status = 409, body = Problem)))]
async fn resume_watch(
    State(state): State<AppState>,
    AuthUser(user): AuthUser,
    Path(id): Path<Uuid>,
) -> Result<StatusCode, ApiError> {
    let limits = settings::load(&state.db).await?.watch_limits();
    let mut tx = state.db.begin().await?;
    // Khóa người dùng trước rồi mới tới theo dõi, cùng thứ tự với lúc tạo.
    let active = lock_owner_and_count_active(&mut tx, user, Some(id)).await?;
    let row = lock(&mut tx, id, user).await?;
    if watch::is_expired(row.to_date, Utc::now()) {
        return Err(WatchError::Expired.into());
    }
    watch::ensure_may_activate(active, &limits)?;
    sqlx::query!("UPDATE watches SET is_paused = false WHERE id = $1", id)
        .execute(&mut *tx)
        .await?;
    tx.commit().await?;
    Ok(StatusCode::NO_CONTENT)
}

impl Row {
    fn validate(self, now: DateTime<Utc>, limits: &watch::Limits) -> Result<Self, ApiError> {
        let area = Circle {
            latitude: self.latitude,
            longitude: self.longitude,
            radius_meters: self.radius_meters,
        };
        let draft = Draft {
            place_name: self.place_name,
            area,
            from_date: self.from_date,
            to_date: self.to_date,
        }
        .validate(now, limits)?;
        Ok(Self { place_name: draft.place_name, ..self })
    }
}

async fn ensure_sport_exists(db: impl PgExecutor<'_>, row: &Row) -> Result<(), ApiError> {
    let found = sqlx::query!(
        r#"SELECT EXISTS (SELECT 1 FROM sports WHERE code = $1) AS "sport!",
                  ($2::text IS NULL OR EXISTS (
                      SELECT 1 FROM sport_formats WHERE code = $2 AND sport_code = $1)) AS "format!""#,
        row.sport_code,
        row.format_code,
    )
    .fetch_one(db)
    .await?;
    if !found.sport {
        return Err(ApiError::field("sportCode", "Hãy chọn môn."));
    }
    if !found.format {
        return Err(ApiError::field("formatCode", "Thể thức này không thuộc môn đã chọn."));
    }
    Ok(())
}

async fn lock(db: &mut PgConnection, id: Uuid, user: Uuid) -> Result<Row, ApiError> {
    sqlx::query_as!(
        Row,
        "SELECT sport_code, format_code, place_name, latitude, longitude, radius_meters, from_date,
                to_date, send_email, is_paused
         FROM watches WHERE id = $1 AND user_id = $2 FOR UPDATE",
        id,
        user
    )
    .fetch_optional(db)
    .await?
    .ok_or_else(no_watch)
}

/// Khóa dòng người dùng để hai lượt bật song song không cùng lọt qua hạn mức.
async fn lock_owner_and_count_active(
    db: &mut PgConnection,
    user: Uuid,
    except: Option<Uuid>,
) -> Result<i64, sqlx::Error> {
    sqlx::query!("SELECT id FROM users WHERE id = $1 FOR NO KEY UPDATE", user)
        .fetch_one(&mut *db)
        .await?;
    sqlx::query_scalar!(
        r#"SELECT count(*) AS "count!" FROM watches
           WHERE user_id = $1 AND NOT is_paused AND to_date >= vietnam_today()
             AND id IS DISTINCT FROM $2"#,
        user,
        except,
    )
    .fetch_one(db)
    .await
}

fn no_watch() -> ApiError {
    ApiError::not_found("Không tìm thấy theo dõi này.")
}
