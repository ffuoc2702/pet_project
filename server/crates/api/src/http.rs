use std::{sync::Arc, time::Duration};

use axum::{
    Router,
    extract::{DefaultBodyLimit, FromRequest, FromRequestParts},
    http::StatusCode,
    response::IntoResponse,
    routing::{any, get},
};
use sqlx::PgPool;
use tower_governor::{
    GovernorError, GovernorLayer,
    governor::GovernorConfigBuilder,
    key_extractor::{KeyExtractor, PeerIpKeyExtractor, SmartIpKeyExtractor},
};
use tower_http::{
    request_id::{MakeRequestUuid, PropagateRequestIdLayer, SetRequestIdLayer},
    services::{ServeDir, ServeFile},
    timeout::TimeoutLayer,
    trace::TraceLayer,
};
use utoipa::OpenApi;
use utoipa_axum::router::OpenApiRouter;

use crate::{
    auth,
    config::Config,
    error::ApiError,
    listings,
    mail::Mailer,
    notifications,
    places::{self, Places},
    sports,
};

#[derive(Clone)]
pub struct AppState(Arc<Inner>);

pub struct Inner {
    pub db: PgPool,
    pub mailer: Mailer,
    pub places: Places,
    pub config: Config,
}

impl AppState {
    pub fn new(db: PgPool, mailer: Mailer, places: Places, config: Config) -> Self {
        Self(Arc::new(Inner { db, mailer, places, config }))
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
        .nest("/api/places", places::routes(trust_proxy))
        .nest("/api/notifications", notifications::routes())
        .nest("/api/me", listings::my_routes().merge(auth::my_routes()))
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

    app.method_not_allowed_fallback(wrong_method)
        .with_state(state)
        .layer(TimeoutLayer::with_status_code(
            StatusCode::SERVICE_UNAVAILABLE,
            Duration::from_secs(15),
        ))
        .layer(DefaultBodyLimit::max(64 * 1024))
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

async fn wrong_method() -> ApiError {
    ApiError::new(
        StatusCode::METHOD_NOT_ALLOWED,
        "METHOD_NOT_ALLOWED",
        "Đường dẫn này không hỗ trợ thao tác vừa gửi.",
    )
}

async fn unknown_route() -> ApiError {
    ApiError::not_found("Không tìm thấy đường dẫn này.")
}

/// Giới hạn tần suất theo IP: gọi liền `burst` lần, sau đó hồi lại một lượt mỗi `refill`.
pub struct RateLimit {
    pub trust_proxy: bool,
    pub burst: u32,
    pub refill: Duration,
}

impl RateLimit {
    pub fn apply(self, routes: OpenApiRouter<AppState>) -> OpenApiRouter<AppState> {
        let mut config = GovernorConfigBuilder::default()
            .key_extractor(ClientIp { trust_proxy: self.trust_proxy });
        let config = config.period(self.refill).burst_size(self.burst).finish();
        #[expect(clippy::expect_used, reason = "tham số là hằng số khác 0")]
        let config = Arc::new(config.expect("cấu hình giới hạn hợp lệ"));
        routes.layer(GovernorLayer::new(config).error_handler(too_many_requests))
    }
}

fn too_many_requests(error: GovernorError) -> axum::response::Response {
    match error {
        GovernorError::TooManyRequests { .. } => ApiError::new(
            StatusCode::TOO_MANY_REQUESTS,
            "RATE_LIMITED",
            "Bạn thao tác quá nhanh. Vui lòng chờ một lát rồi thử lại.",
        ),
        other => ApiError::Internal(anyhow::anyhow!("không xác định được IP: {other}")),
    }
    .into_response()
}

/// Header chuyển tiếp do client tự đặt được, nên chỉ đọc khi có proxy tin cậy đứng trước.
#[derive(Clone)]
struct ClientIp {
    trust_proxy: bool,
}

impl KeyExtractor for ClientIp {
    type Key = std::net::IpAddr;

    fn extract<T>(&self, request: &axum::http::Request<T>) -> Result<Self::Key, GovernorError> {
        if self.trust_proxy {
            SmartIpKeyExtractor.extract(request)
        } else {
            PeerIpKeyExtractor.extract(request)
        }
    }
}
