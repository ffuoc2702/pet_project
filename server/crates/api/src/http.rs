use std::{sync::Arc, time::Duration};

use axum::{
    Router,
    extract::{FromRequest, FromRequestParts},
    http::StatusCode,
    routing::{any, get},
};
use sqlx::PgPool;
use tower_http::{
    limit::RequestBodyLimitLayer,
    request_id::{MakeRequestUuid, PropagateRequestIdLayer, SetRequestIdLayer},
    services::{ServeDir, ServeFile},
    timeout::TimeoutLayer,
    trace::TraceLayer,
};
use utoipa::OpenApi;
use utoipa_axum::router::OpenApiRouter;

use crate::{auth, config::Config, error::ApiError, listings, mail::Mailer, sports};

#[derive(Clone)]
pub struct AppState(Arc<Inner>);

pub struct Inner {
    pub db: PgPool,
    pub mailer: Mailer,
    pub config: Config,
}

impl AppState {
    pub fn new(db: PgPool, mailer: Mailer, config: Config) -> Self {
        Self(Arc::new(Inner { db, mailer, config }))
    }
}

impl std::ops::Deref for AppState {
    type Target = Inner;
    fn deref(&self) -> &Inner {
        &self.0
    }
}

/// Như extractor của Axum nhưng lỗi trả về đúng định dạng `Problem`.
#[derive(FromRequest)]
#[from_request(via(axum::Json), rejection(ApiError))]
pub struct Json<T>(pub T);

#[derive(FromRequestParts)]
#[from_request(via(axum::extract::Path), rejection(ApiError))]
pub struct Path<T>(pub T);

#[derive(FromRequestParts)]
#[from_request(via(axum::extract::Query), rejection(ApiError))]
pub struct Query<T>(pub T);

#[derive(OpenApi)]
#[openapi(info(title = "Matching Sports API", version = "1"))]
struct ApiDoc;

fn api_routes(trust_proxy: bool) -> OpenApiRouter<AppState> {
    OpenApiRouter::with_openapi(ApiDoc::openapi())
        .nest("/api/auth", auth::routes(trust_proxy))
        .nest("/api/sports", sports::routes())
        .nest("/api/listings", listings::routes())
        .nest("/api/me", listings::my_routes())
}

pub fn openapi() -> utoipa::openapi::OpenApi {
    api_routes(false).split_for_parts().1
}

pub fn app(state: AppState) -> Router {
    let (api, _) = api_routes(state.config.trust_proxy).split_for_parts();
    let api = api.route("/api/health", get(health)).route("/api/{*rest}", any(unknown_route));

    let app = match &state.config.web_dist {
        // SPA: đường dẫn không khớp file nào thì trả index.html cho React Router xử lý.
        Some(dir) => api
            .fallback_service(ServeDir::new(dir).fallback(ServeFile::new(dir.join("index.html")))),
        None => api.fallback(unknown_route),
    };

    app.with_state(state)
        .layer(TimeoutLayer::with_status_code(
            StatusCode::SERVICE_UNAVAILABLE,
            Duration::from_secs(15),
        ))
        .layer(RequestBodyLimitLayer::new(64 * 1024))
        .layer(PropagateRequestIdLayer::x_request_id())
        .layer(TraceLayer::new_for_http())
        .layer(SetRequestIdLayer::x_request_id(MakeRequestUuid))
}

async fn health(
    axum::extract::State(state): axum::extract::State<AppState>,
) -> Result<&'static str, ApiError> {
    sqlx::query("SELECT 1").execute(&state.db).await?;
    Ok("ok")
}

async fn unknown_route() -> ApiError {
    ApiError::not_found("Không tìm thấy đường dẫn này.")
}
