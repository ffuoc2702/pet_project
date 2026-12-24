use std::{
    net::{IpAddr, Ipv6Addr, SocketAddr},
    sync::Arc,
    time::Duration,
};

use axum::{
    Router,
    extract::{ConnectInfo, DefaultBodyLimit, FromRequest, FromRequestParts, Request, State},
    http::{Extensions, HeaderMap, HeaderValue, StatusCode, header, request::Parts},
    middleware::{self, Next},
    response::{IntoResponse, Response},
    routing::{any, get},
};
use sqlx::PgPool;
use tower_governor::{
    GovernorError, GovernorLayer, governor::GovernorConfigBuilder, key_extractor::KeyExtractor,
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
    admin, auth,
    config::Config,
    error::ApiError,
    listings,
    mail::Mailer,
    notifications,
    places::{self, Places},
    sports, watches,
};

#[derive(Clone)]
pub struct AppState(Arc<Inner>);

pub struct Inner {
    pub db: PgPool,
    pub mailer: Mailer,
    pub places: Places,
    pub login_attempts: auth::Attempts,
    pub config: Config,
}

impl AppState {
    pub fn new(db: PgPool, mailer: Mailer, places: Places, config: Config) -> Self {
        Self(Arc::new(Inner {
            db,
            mailer,
            places,
            login_attempts: auth::Attempts::default(),
            config,
        }))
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

/// Phân biệt gửi `null` (xóa giá trị) với không gửi (giữ nguyên).
pub fn present<'de, T, D>(value: D) -> Result<Option<Option<T>>, D::Error>
where
    T: serde::Deserialize<'de>,
    D: serde::Deserializer<'de>,
{
    serde::Deserialize::deserialize(value).map(Some)
}

#[derive(OpenApi)]
#[openapi(info(title = "Matching Sports API", version = "1"))]
struct ApiDoc;

fn api_routes(trust_proxy: bool) -> OpenApiRouter<AppState> {
    OpenApiRouter::with_openapi(ApiDoc::openapi())
        .nest("/api/auth", auth::routes(trust_proxy))
        .nest("/api/sports", sports::routes())
        .nest("/api/listings", listings::routes())
        .nest("/api/places", places::routes(trust_proxy))
        .nest("/api/admin", admin::routes())
        .nest("/api/notifications", notifications::routes())
        .nest("/api/watches", watches::routes())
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
        .layer(middleware::from_fn_with_state(state.clone(), security_headers))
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

fn too_many_requests(error: GovernorError) -> Response {
    match error {
        GovernorError::TooManyRequests { .. } => ApiError::rate_limited(),
        other => ApiError::Internal(anyhow::anyhow!("không xác định được IP: {other}")),
    }
    .into_response()
}

#[derive(Clone)]
struct ClientIp {
    trust_proxy: bool,
}

impl KeyExtractor for ClientIp {
    type Key = IpAddr;

    fn extract<T>(&self, request: &axum::http::Request<T>) -> Result<IpAddr, GovernorError> {
        client_network(request.headers(), request.extensions(), self.trust_proxy)
            .ok_or(GovernorError::UnableToExtractKey)
    }
}

/// Mạng của người gọi, dùng làm khóa giới hạn tần suất.
pub struct ClientNetwork(pub IpAddr);

impl FromRequestParts<AppState> for ClientNetwork {
    type Rejection = ApiError;

    async fn from_request_parts(parts: &mut Parts, state: &AppState) -> Result<Self, ApiError> {
        client_network(&parts.headers, &parts.extensions, state.config.trust_proxy)
            .map(Self)
            .ok_or_else(|| ApiError::Internal(anyhow::anyhow!("không xác định được IP")))
    }
}

/// Client tự đặt được phần đầu của `X-Forwarded-For`, chỉ phần tử cuối do proxy ngay trước server ghi
/// là tin được; thiếu hoặc sai thì dùng địa chỉ kết nối. Một thuê bao IPv6 có cả dải /64 nên cả dải
/// tính là một.
fn client_network(
    headers: &HeaderMap,
    extensions: &Extensions,
    trust_proxy: bool,
) -> Option<IpAddr> {
    let forwarded = || -> Option<IpAddr> {
        let header = headers.get_all("x-forwarded-for").iter().next_back()?;
        header.to_str().ok()?.rsplit(',').next()?.trim().parse().ok()
    };
    let direct = || Some(extensions.get::<ConnectInfo<SocketAddr>>()?.ip());
    let ip = if trust_proxy { forwarded().or_else(direct)? } else { direct()? };
    Some(match ip {
        IpAddr::V4(_) => ip,
        IpAddr::V6(v6) => match v6.to_ipv4_mapped() {
            Some(v4) => v4.into(),
            None => Ipv6Addr::from_bits(v6.to_bits() & !u128::from(u64::MAX)).into(),
        },
    })
}

/// Bản đồ tải từ OpenFreeMap và chạy worker từ blob; mọi thứ khác chỉ từ chính trang này.
const CONTENT_SECURITY_POLICY: &str = "default-src 'self'; script-src 'self'; \
    style-src 'self' 'unsafe-inline'; img-src 'self' data: blob:; \
    connect-src 'self' https://tiles.openfreemap.org; worker-src 'self' blob:; object-src 'none'; \
    base-uri 'none'; form-action 'self'; frame-ancestors 'none'";

async fn security_headers(State(state): State<AppState>, request: Request, next: Next) -> Response {
    let path = request.uri().path();
    // Danh sách môn giống nhau với mọi người; phần còn lại của API có thể chứa dữ liệu riêng.
    let is_private = path.starts_with("/api/") && path != "/api/sports";
    let mut response = next.run(request).await;
    let headers = response.headers_mut();
    let mut set = |name, value| {
        headers.insert(name, HeaderValue::from_static(value));
    };
    set(header::CONTENT_SECURITY_POLICY, CONTENT_SECURITY_POLICY);
    set(header::X_CONTENT_TYPE_OPTIONS, "nosniff");
    set(header::REFERRER_POLICY, "strict-origin-when-cross-origin");
    if state.config.cookie_secure {
        set(header::STRICT_TRANSPORT_SECURITY, "max-age=31536000");
    }
    if is_private {
        set(header::CACHE_CONTROL, "no-store");
    }
    response
}

#[cfg(test)]
mod tests {
    use super::*;

    fn network(forwarded: &[&'static str], trust_proxy: bool) -> String {
        let mut headers = HeaderMap::new();
        for value in forwarded {
            headers.append("x-forwarded-for", HeaderValue::from_static(value));
        }
        let mut extensions = Extensions::new();
        extensions.insert(ConnectInfo(SocketAddr::from(([10, 0, 0, 9], 1))));
        client_network(&headers, &extensions, trust_proxy).unwrap().to_string()
    }

    #[test]
    fn missing_or_broken_forwarded_address_falls_back_to_the_connection() {
        for forwarded in [&[][..], &[""], &["khong-phai-ip"], &["1.1.1.1, "], &["1.1.1.1", "x"]] {
            assert_eq!(network(forwarded, true), "10.0.0.9", "{forwarded:?}");
        }
    }

    #[test]
    fn only_the_last_forwarded_address_is_trusted() {
        assert_eq!(network(&["1.1.1.1"], false), "10.0.0.9");
        assert_eq!(network(&["6.6.6.6, 1.1.1.1"], true), "1.1.1.1");
        assert_eq!(network(&["6.6.6.6", "7.7.7.7, 2.2.2.2"], true), "2.2.2.2");
    }

    #[test]
    fn one_ipv6_subscriber_is_one_client() {
        assert_eq!(network(&["2001:db8:1:2:aaaa::1"], true), "2001:db8:1:2::");
        assert_eq!(network(&["::ffff:1.2.3.4"], true), "1.2.3.4");
    }
}
