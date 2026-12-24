use axum::{Json, extract::State};
use serde::Serialize;
use utoipa::ToSchema;
use utoipa_axum::{router::OpenApiRouter, routes};

use crate::{error::ApiError, http::AppState};

pub fn routes() -> OpenApiRouter<AppState> {
    OpenApiRouter::new().routes(routes!(list_sports))
}

#[derive(Serialize, ToSchema)]
pub struct Sport {
    code: String,
    name: String,
    formats: Vec<Format>,
}

#[derive(Serialize, ToSchema)]
#[serde(rename_all = "camelCase")]
pub struct Format {
    code: String,
    name: String,
    side_size: i32,
}

#[utoipa::path(get, path = "/", tag = "sports", responses((status = 200, body = Vec<Sport>)))]
async fn list_sports(State(state): State<AppState>) -> Result<Json<Vec<Sport>>, ApiError> {
    let rows = sqlx::query!(
        "SELECT s.code AS sport_code, s.name AS sport_name, f.code, f.name, f.side_size
         FROM sports s JOIN sport_formats f ON f.sport_code = s.code
         ORDER BY s.position, f.side_size"
    )
    .fetch_all(&state.db)
    .await?;

    let mut sports: Vec<Sport> = Vec::new();
    for row in rows {
        let format = Format { code: row.code, name: row.name, side_size: row.side_size };
        match sports.last_mut().filter(|sport| sport.code == row.sport_code) {
            Some(sport) => sport.formats.push(format),
            None => sports.push(Sport {
                code: row.sport_code,
                name: row.sport_name,
                formats: vec![format],
            }),
        }
    }
    Ok(Json(sports))
}
