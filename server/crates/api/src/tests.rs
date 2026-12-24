//! Test đi qua HTTP thật của router với PostgreSQL thật; mỗi test có database riêng.

mod admin;
mod lifecycle;
mod notifications;
mod places;
mod watches;

use std::{net::SocketAddr, sync::Arc};

use axum::{
    Router,
    body::Body,
    extract::ConnectInfo,
    http::{Method, Request, StatusCode, header},
};
use chrono::{Duration, Utc};
use http_body_util::BodyExt;
use serde_json::{Value, json};
use sqlx::PgPool;
use tower::ServiceExt;

use crate::{
    config::Config,
    http::{self, AppState},
    mail::{Mailer, MemoryMailbox},
    places::Places,
};

struct Api {
    router: Router,
    db: PgPool,
    mailbox: Arc<MemoryMailbox>,
    state: AppState,
}

struct Reply {
    status: StatusCode,
    body: Value,
    cookie: Option<String>,
}

fn listing_body(change: Value) -> Value {
    let mut body = json!({
        "formatCode": "football-5", "title": "Thiếu người đá tối nay", "contact": "Zalo 555",
        "venueName": "Sân Tao Đàn", "district": "Quận 1", "city": "TP. Hồ Chí Minh",
        "latitude": 10.7752, "longitude": 106.6948,
        "startsAt": Utc::now() + Duration::days(1), "durationMinutes": 90,
        "levelMin": 1, "levelMax": 2, "slots": 1, "feeVnd": 60000
    });
    for (key, value) in change.as_object().unwrap() {
        body[key] = value.clone();
    }
    body
}

impl Api {
    fn new(db: PgPool) -> Self {
        Self::with_config(db, |_| {})
    }

    fn with_config(db: PgPool, change: impl FnOnce(&mut Config)) -> Self {
        let mailbox = Arc::<MemoryMailbox>::default();
        let mut config = Config {
            database_url: String::new(),
            jwt_secret: "test-secret-test-secret-test-secret".into(),
            code_pepper: "test-pepper-test-pepper-test-pepper".into(),
            smtp_url: String::new(),
            mail_from: String::new(),
            bind_addr: ([127, 0, 0, 1], 0).into(),
            cookie_secure: true,
            trust_proxy: false,
            require_email_verification: true,
            photon_url: String::new(),
            public_url: "https://keo.test".into(),
            web_dist: None,
        };
        change(&mut config);
        let places = Places::new(&config.photon_url).unwrap();
        let state = AppState::new(db.clone(), Mailer::Memory(mailbox.clone()), places, config);
        Self { router: http::app(state.clone()), db, mailbox, state }
    }

    async fn call(&self, method: Method, path: &str, auth: Auth<'_>, body: Value) -> Reply {
        let mut request = Request::builder().method(method).uri(path);
        match auth {
            Auth::None => {}
            Auth::Token(token) => {
                request = request.header(header::AUTHORIZATION, format!("Bearer {token}"));
            }
            Auth::Cookie(cookie) => request = request.header(header::COOKIE, cookie),
        }
        let request = request
            .header(header::CONTENT_TYPE, "application/json")
            .extension(ConnectInfo(SocketAddr::from(([127, 0, 0, 1], 1234))))
            .body(Body::from(body.to_string()))
            .unwrap();
        let response = self.router.clone().oneshot(request).await.unwrap();
        let status = response.status();
        let cookie = response
            .headers()
            .get(header::SET_COOKIE)
            .map(|value| value.to_str().unwrap().to_owned());
        let bytes = response.into_body().collect().await.unwrap().to_bytes();
        let body = serde_json::from_slice(&bytes).unwrap_or(Value::Null);
        Reply { status, body, cookie }
    }

    async fn post(&self, path: &str, auth: Auth<'_>, body: Value) -> Reply {
        self.call(Method::POST, path, auth, body).await
    }

    async fn get(&self, path: &str, auth: Auth<'_>) -> Reply {
        self.call(Method::GET, path, auth, Value::Null).await
    }

    /// Mã được gửi nền nên có thể tới sau phản hồi một chút.
    async fn last_code(&self) -> String {
        for _ in 0..200 {
            if let Some((_, body)) = self.mailbox.sent.lock().unwrap().pop() {
                return body.split("là: ").nth(1).unwrap()[..6].to_owned();
            }
            tokio::time::sleep(std::time::Duration::from_millis(5)).await;
        }
        panic!("chưa có email nào");
    }

    /// Đăng ký và xác minh qua API, trả về access token.
    async fn user(&self, name: &str) -> String {
        let email = format!("{name}@example.com");
        let register = json!({"email": email, "password": PASSWORD, "displayName": name});
        let reply = self.post("/api/auth/register", Auth::None, register).await;
        assert_eq!(reply.status, StatusCode::NO_CONTENT);
        let verify = json!({"email": email, "code": self.last_code().await, "password": PASSWORD});
        let reply = self.post("/api/auth/verify-email", Auth::None, verify).await;
        assert_eq!(reply.status, StatusCode::OK);
        reply.body["accessToken"].as_str().unwrap().to_owned()
    }

    async fn login(&self, password: &str) -> Reply {
        let body = json!({"email": "an@example.com", "password": password});
        self.post("/api/auth/login", Auth::None, body).await
    }

    async fn listing(&self, host: &str, change: Value) -> String {
        let body = listing_body(change);
        let reply = self.post("/api/listings", Auth::Token(host), body).await;
        assert_eq!(reply.status, StatusCode::CREATED, "{}", reply.body);
        reply.body["id"].as_str().unwrap().to_owned()
    }

    async fn join(&self, listing: &str, player: &str) -> Reply {
        let path = format!("/api/listings/{listing}/requests");
        self.post(&path, Auth::Token(player), json!({"message": "Cho mình đá với"})).await
    }

    /// Xin vào rồi được chủ kèo nhận.
    async fn join_accepted(&self, listing: &str, host: &str, player: &str) {
        assert_eq!(self.join(listing, player).await.status, StatusCode::NO_CONTENT);
        let request = self.request_ids(listing, host).await.pop().unwrap();
        let reply = self.act(listing, &format!("requests/{request}/accept"), host, json!({})).await;
        assert_eq!(reply.status, StatusCode::NO_CONTENT, "{}", reply.body);
    }

    async fn act(&self, listing: &str, action: &str, token: &str, body: Value) -> Reply {
        self.post(&format!("/api/listings/{listing}/{action}"), Auth::Token(token), body).await
    }

    async fn detail(&self, listing: &str, token: &str) -> Value {
        self.get(&format!("/api/listings/{listing}"), Auth::Token(token)).await.body
    }

    /// Dời giờ của kèo so với hiện tại, tính bằng phút; số âm là đã qua.
    async fn reschedule(&self, listing: &str, cutoff_in: i64, starts_in: i64) {
        sqlx::query("UPDATE listings SET cutoff = $2, starts_at = $3 WHERE id = $1::uuid")
            .bind(listing)
            .bind(Utc::now() + Duration::minutes(cutoff_in))
            .bind(Utc::now() + Duration::minutes(starts_in))
            .execute(&self.db)
            .await
            .unwrap();
    }

    async fn request_ids(&self, listing: &str, host: &str) -> Vec<String> {
        let reply = self.get(&format!("/api/listings/{listing}/requests"), Auth::Token(host)).await;
        let ids = reply.body.as_array().unwrap().iter();
        ids.map(|request| request["id"].as_str().unwrap().to_owned()).collect()
    }
}

#[derive(Clone, Copy)]
enum Auth<'a> {
    None,
    Token(&'a str),
    Cookie(&'a str),
}

const PASSWORD: &str = "mat-khau-rat-dai";

fn cookie_pair(reply: &Reply) -> String {
    let cookie = reply.cookie.as_deref().unwrap();
    cookie.split(';').next().unwrap().to_owned()
}

#[sqlx::test]
async fn registration_requires_verified_email(db: PgPool) {
    let api = Api::new(db);
    let body = json!({"email": "An@Example.com", "password": PASSWORD, "displayName": "An"});
    assert_eq!(
        api.post("/api/auth/register", Auth::None, body.clone()).await.status,
        StatusCode::NO_CONTENT
    );
    assert_eq!(api.login(PASSWORD).await.body["code"], "EMAIL_NOT_VERIFIED");

    let duplicate = api.post("/api/auth/register", Auth::None, body).await;
    assert_eq!(duplicate.body["code"], "EMAIL_TAKEN");

    let verify =
        json!({"email": "an@example.com", "code": api.last_code().await, "password": PASSWORD});
    let session = api.post("/api/auth/verify-email", Auth::None, verify.clone()).await;
    assert_eq!(session.body["user"]["email"], "an@example.com");
    let reused = api.post("/api/auth/verify-email", Auth::None, verify).await;
    assert_eq!(reused.status, StatusCode::UNPROCESSABLE_ENTITY);

    let token = session.body["accessToken"].as_str().unwrap();
    assert_eq!(api.get("/api/auth/me", Auth::Token(token)).await.body["displayName"], "An");
}

#[sqlx::test]
async fn verification_can_be_switched_off_and_on_again(db: PgPool) {
    let body = json!({"email": "an@example.com", "password": PASSWORD, "displayName": "An"});
    let relaxed = Api::with_config(db.clone(), |config| config.require_email_verification = false);
    let register = relaxed.post("/api/auth/register", Auth::None, body).await;
    assert_eq!(register.status, StatusCode::NO_CONTENT);
    let codes = sqlx::query_scalar::<_, i64>("SELECT count(*) FROM email_codes");
    assert_eq!(codes.fetch_one(&db).await.unwrap(), 0);
    assert_eq!(relaxed.login("sai-mat-khau").await.status, StatusCode::UNAUTHORIZED);
    assert_eq!(relaxed.login(PASSWORD).await.status, StatusCode::OK);

    // Đặt lại mật khẩu vẫn phải có mã.
    let reset = json!({"email": "an@example.com", "code": "000000", "password": "mat-khau-moi-1"});
    let reply = relaxed.post("/api/auth/reset-password", Auth::None, reset).await;
    assert_eq!(reply.status, StatusCode::UNPROCESSABLE_ENTITY);

    // Bật lại công tắc: tài khoản chưa xác minh bị yêu cầu xác minh.
    let strict = Api::new(db);
    assert_eq!(strict.login(PASSWORD).await.body["code"], "EMAIL_NOT_VERIFIED");
}

#[sqlx::test]
async fn invalid_registration_lists_every_field(db: PgPool) {
    let api = Api::new(db);
    let body = json!({"email": "x", "password": "ngan", "displayName": ""});
    let reply = api.post("/api/auth/register", Auth::None, body).await;
    assert_eq!(reply.status, StatusCode::UNPROCESSABLE_ENTITY);
    assert_eq!(reply.body["errors"].as_object().unwrap().len(), 3);
}

#[sqlx::test]
async fn code_dies_after_five_wrong_attempts(db: PgPool) {
    let api = Api::new(db);
    let body = json!({"email": "an@example.com", "password": PASSWORD, "displayName": "An"});
    api.post("/api/auth/register", Auth::None, body).await;
    for _ in 0..5 {
        let wrong = json!({"email": "an@example.com", "code": "khong-phai", "password": PASSWORD});
        api.post("/api/auth/verify-email", Auth::None, wrong).await;
    }
    let right =
        json!({"email": "an@example.com", "code": api.last_code().await, "password": PASSWORD});
    let reply = api.post("/api/auth/verify-email", Auth::None, right).await;
    assert_eq!(reply.status, StatusCode::UNPROCESSABLE_ENTITY);
}

#[sqlx::test]
async fn guessing_is_limited_per_network_without_locking_the_owner_out(db: PgPool) {
    let api = Api::new(db);
    api.user("an").await;
    let guess = async |email: &str, ip: [u8; 4], password: &str| {
        let body = json!({"email": email, "password": password});
        let request = Request::post("/api/auth/login")
            .header(header::CONTENT_TYPE, "application/json")
            .extension(ConnectInfo(SocketAddr::from((ip, 1))))
            .body(Body::from(body.to_string()))
            .unwrap();
        api.router.clone().oneshot(request).await.unwrap().status().as_u16()
    };
    // Gửi song song: không request nào được lọt quá ngưỡng, và email lạ cho kết quả giống hệt.
    for email in ["an@example.com", "la@example.com"] {
        let sent = (0..8).map(|_| guess(email, [9, 9, 9, 9], "sai-mat-khau"));
        let mut statuses = Vec::new();
        let mut running: Vec<_> = sent.map(Box::pin).collect();
        std::future::poll_fn(|cx| {
            running.retain_mut(|call| match call.as_mut().poll(cx) {
                std::task::Poll::Ready(status) => {
                    statuses.push(status);
                    false
                }
                std::task::Poll::Pending => true,
            });
            if running.is_empty() { std::task::Poll::Ready(()) } else { std::task::Poll::Pending }
        })
        .await;
        statuses.sort_unstable();
        assert_eq!(statuses, [401, 401, 401, 401, 401, 429, 429, 429], "{email}");
    }
    assert_eq!(guess("an@example.com", [9, 9, 9, 9], PASSWORD).await, 429);
    assert_eq!(guess("an@example.com", [8, 8, 8, 8], PASSWORD).await, 200);
}

#[sqlx::test]
async fn someone_elses_early_registration_does_not_own_the_account(db: PgPool) {
    let api = Api::new(db);
    let body = json!({"email": "an@example.com", "password": PASSWORD, "displayName": "Kẻ gian"});
    api.post("/api/auth/register", Auth::None, body).await;
    let code = api.last_code().await;
    let verify = json!({"email": "an@example.com", "code": code, "password": "mat-khau-cua-toi"});
    let reply = api.post("/api/auth/verify-email", Auth::None, verify).await;
    assert!(reply.body["errors"]["password"].is_string());
    assert_eq!(api.login(PASSWORD).await.body["code"], "EMAIL_NOT_VERIFIED");
}

#[sqlx::test]
async fn responses_carry_security_headers(db: PgPool) {
    let api = Api::new(db);
    let headers = async |path: &str| {
        let request = Request::get(path).body(Body::empty()).unwrap();
        api.router.clone().oneshot(request).await.unwrap().headers().clone()
    };
    let private = headers("/api/listings").await;
    for name in [
        "content-security-policy",
        "x-content-type-options",
        "referrer-policy",
        "strict-transport-security",
    ] {
        assert!(private.contains_key(name), "{name}");
    }
    assert_eq!(private["cache-control"], "no-store");
    assert!(!headers("/api/sports").await.contains_key("cache-control"));
    assert!(headers("/khong-co").await.contains_key("content-security-policy"));
}

#[sqlx::test]
async fn refresh_rotates_and_reuse_revokes_the_family(db: PgPool) {
    let api = Api::new(db);
    api.user("an").await;
    let login = api.login(PASSWORD).await;
    let set_cookie = login.cookie.as_deref().unwrap();
    for attribute in ["HttpOnly", "Secure", "SameSite=Strict", "Path=/api/auth"] {
        assert!(set_cookie.contains(attribute), "{attribute}");
    }

    let first = cookie_pair(&login);
    let refreshed = api.post("/api/auth/refresh", Auth::Cookie(&first), json!({})).await;
    assert_eq!(refreshed.status, StatusCode::OK);
    let second = cookie_pair(&refreshed);
    assert_ne!(first, second);

    let stolen = api.post("/api/auth/refresh", Auth::Cookie(&first), json!({})).await;
    assert_eq!(stolen.status, StatusCode::UNAUTHORIZED);
    let victim = api.post("/api/auth/refresh", Auth::Cookie(&second), json!({})).await;
    assert_eq!(victim.status, StatusCode::UNAUTHORIZED);
}

#[sqlx::test]
async fn logout_kills_the_refresh_token(db: PgPool) {
    let api = Api::new(db);
    api.user("an").await;
    let cookie = cookie_pair(&api.login(PASSWORD).await);
    api.post("/api/auth/logout", Auth::Cookie(&cookie), json!({})).await;
    let reply = api.post("/api/auth/refresh", Auth::Cookie(&cookie), json!({})).await;
    assert_eq!(reply.status, StatusCode::UNAUTHORIZED);
}

#[sqlx::test]
async fn password_reset_replaces_password_and_ends_sessions(db: PgPool) {
    let api = Api::new(db);
    api.user("an").await;
    let cookie = cookie_pair(&api.login(PASSWORD).await);

    let email = json!({"email": "an@example.com"});
    api.post("/api/auth/forgot-password", Auth::None, email).await;
    let reset = json!({"email": "an@example.com", "code": api.last_code().await, "password": "mat-khau-moi-1"});
    let reply = api.post("/api/auth/reset-password", Auth::None, reset).await;
    assert_eq!(reply.status, StatusCode::NO_CONTENT);

    assert_eq!(api.login(PASSWORD).await.status, StatusCode::UNAUTHORIZED);
    assert_eq!(api.login("mat-khau-moi-1").await.status, StatusCode::OK);
    let old = api.post("/api/auth/refresh", Auth::Cookie(&cookie), json!({})).await;
    assert_eq!(old.status, StatusCode::UNAUTHORIZED);
}

#[sqlx::test]
async fn unknown_email_is_not_revealed_by_recovery(db: PgPool) {
    let api = Api::new(db);
    let email = json!({"email": "la@example.com"});
    for path in ["/api/auth/forgot-password", "/api/auth/resend-code"] {
        let reply = api.post(path, Auth::None, email.clone()).await;
        assert_eq!(reply.status, StatusCode::NO_CONTENT);
    }
    assert!(api.mailbox.sent.lock().unwrap().is_empty());
}

#[sqlx::test]
async fn auth_endpoints_are_rate_limited(db: PgPool) {
    let api = Api::new(db);
    let mut last = StatusCode::OK;
    for _ in 0..25 {
        let email = json!({"email": "la@example.com"});
        last = api.post("/api/auth/resend-code", Auth::None, email).await.status;
    }
    assert_eq!(last, StatusCode::TOO_MANY_REQUESTS);
    assert_eq!(api.get("/api/sports", Auth::None).await.status, StatusCode::OK);
}

#[sqlx::test]
async fn contact_is_hidden_until_confirmed(db: PgPool) {
    let api = Api::new(db);
    let (host, player) = (api.user("chu").await, api.user("khach").await);
    let id = api.listing(&host, json!({})).await;
    let path = format!("/api/listings/{id}");

    assert_eq!(api.get(&path, Auth::None).await.body["contact"], Value::Null);
    assert_eq!(api.get(&path, Auth::Token(&host)).await.body["contact"], "Zalo 555");
    assert_eq!(api.join(&id, &player).await.status, StatusCode::NO_CONTENT);
    assert_eq!(api.join(&id, &player).await.body["code"], "ALREADY_REQUESTED");
    let pending = api.get(&path, Auth::Token(&player)).await.body;
    assert_eq!((&pending["contact"], &pending["myRequest"]), (&Value::Null, &json!("pending")));

    let request = &api.request_ids(&id, &host).await[0];
    let accept = format!("{path}/requests/{request}/accept");
    assert_eq!(
        api.post(&accept, Auth::Token(&player), json!({})).await.status,
        StatusCode::FORBIDDEN
    );
    assert_eq!(
        api.post(&accept, Auth::Token(&host), json!({})).await.status,
        StatusCode::NO_CONTENT
    );
    assert_eq!(api.get(&path, Auth::Token(&player)).await.body["contact"], Value::Null);
    let mine = api.get("/api/me/listings", Auth::Token(&player)).await.body;
    assert!(!mine.to_string().contains("Zalo 555"));

    let confirm = api.act(&id, "confirm", &host, json!({})).await;
    assert_eq!(confirm.status, StatusCode::NO_CONTENT);
    assert_eq!(api.get(&path, Auth::Token(&player)).await.body["contact"], "Zalo 555");
    let outsider = api.user("nguoingoai").await;
    assert_eq!(api.get(&path, Auth::Token(&outsider)).await.body["contact"], Value::Null);

    let mine = api.get("/api/me/listings", Auth::Token(&player)).await.body;
    assert_eq!(mine["joined"][0]["requestStatus"], "accepted");
}

#[sqlx::test]
async fn concurrent_accepts_never_overfill(db: PgPool) {
    let api = Api::new(db);
    let host = api.user("chu").await;
    let id = api.listing(&host, json!({"slots": 1})).await;
    for name in ["mot", "hai", "ba"] {
        let player = api.user(name).await;
        api.join(&id, &player).await;
    }
    let requests = api.request_ids(&id, &host).await;
    let paths: Vec<_> =
        requests.iter().map(|r| format!("/api/listings/{id}/requests/{r}/accept")).collect();
    let accept = |i: usize| api.post(&paths[i], Auth::Token(&host), json!({}));
    let (a, b, c) = tokio::join!(accept(0), accept(1), accept(2));

    let accepted = [a, b, c].iter().filter(|r| r.status == StatusCode::NO_CONTENT).count();
    assert_eq!(accepted, 1);
    let stored = sqlx::query_scalar!("SELECT accepted FROM listings").fetch_one(&api.db).await;
    assert_eq!(stored.unwrap(), 1);
}

#[sqlx::test]
async fn withdrawing_reopens_the_slot(db: PgPool) {
    let api = Api::new(db);
    let (host, player) = (api.user("chu").await, api.user("khach").await);
    let id = api.listing(&host, json!({})).await;
    api.join(&id, &player).await;
    let request = &api.request_ids(&id, &host).await[0];
    api.post(
        &format!("/api/listings/{id}/requests/{request}/accept"),
        Auth::Token(&host),
        json!({}),
    )
    .await;
    assert_eq!(api.get("/api/listings", Auth::None).await.body["total"], 0);

    let withdraw = format!("/api/listings/{id}/requests/withdraw");
    let reply = api.post(&withdraw, Auth::Token(&player), json!({})).await;
    assert_eq!(reply.status, StatusCode::NO_CONTENT);
    assert_eq!(api.get("/api/listings", Auth::None).await.body["total"], 1);
    assert_eq!(api.join(&id, &player).await.status, StatusCode::NO_CONTENT);
}

#[sqlx::test]
async fn search_filters_and_hides_closed_listings(db: PgPool) {
    let api = Api::new(db);
    let host = api.user("chu").await;
    api.listing(&host, json!({})).await;
    api.listing(
        &host,
        json!({"formatCode": "badminton-doubles", "district": "Cầu Giấy",
        "city": "Hà Nội", "levelMin": 3, "levelMax": 3}),
    )
    .await;
    let cancelled = api.listing(&host, json!({"title": "Kèo sẽ bị hủy"})).await;
    let cancel = api.act(&cancelled, "cancel", &host, json!({"reason": "Sân ngập nước"})).await;
    assert_eq!(cancel.status, StatusCode::NO_CONTENT);

    for (query, total) in [
        ("", 2),
        ("?sport=football", 1),
        ("?q=c%E1%BA%A7u%20gi%E1%BA%A5y", 1),
        ("?q=%25", 0),
        ("?level=2", 1),
        ("?to=2020-01-01T00:00:00Z", 0),
    ] {
        let reply = api.get(&format!("/api/listings{query}"), Auth::None).await;
        assert_eq!(reply.body["total"], total, "{query}");
        assert_eq!(reply.body["items"].as_array().unwrap().len(), total, "{query}");
    }
}

/// Trùng tên thì kiểu TypeScript sinh ra bị lẫn giữa hai endpoint.
#[test]
fn operation_ids_are_unique() {
    let api: Value = serde_json::from_str(&http::openapi().to_json().unwrap()).unwrap();
    let mut ids: Vec<&str> = Vec::new();
    for path in api["paths"].as_object().unwrap().values() {
        ids.extend(path.as_object().unwrap().values().filter_map(|op| op["operationId"].as_str()));
    }
    let total = ids.len();
    ids.sort_unstable();
    ids.dedup();
    assert!(total > 0);
    assert_eq!(ids.len(), total, "operationId trùng nhau: {ids:?}");
}

#[sqlx::test]
async fn errors_are_problem_json(db: PgPool) {
    let api = Api::new(db);
    let unknown_format = json!({"title": 1});
    let reply = api.post("/api/listings", Auth::None, json!({})).await;
    assert_eq!(reply.body["code"], "UNAUTHORIZED");
    let token = api.user("an").await;
    let reply = api.post("/api/listings", Auth::Token(&token), unknown_format).await;
    assert_eq!(reply.body["code"], "BAD_REQUEST");
    assert_eq!(api.get("/api/khong-co", Auth::None).await.body["code"], "NOT_FOUND");
    let wrong_method = api.call(Method::PUT, "/api/listings", Auth::None, json!({})).await;
    assert_eq!(wrong_method.body["code"], "METHOD_NOT_ALLOWED");
    let huge = json!({"note": "a".repeat(70_000)});
    let huge = api.post("/api/listings", Auth::Token(&token), huge).await;
    assert_eq!((huge.status.as_u16(), &huge.body["code"]), (413, &json!("PAYLOAD_TOO_LARGE")));
    let missing = "/api/listings/00000000-0000-0000-0000-000000000000";
    assert_eq!(api.get(missing, Auth::None).await.status, StatusCode::NOT_FOUND);
}

#[sqlx::test]
async fn data_postgres_cannot_store_is_a_client_error(db: PgPool) {
    let api = Api::new(db);
    for query in [
        "listings?q=%00",
        "listings?sport=%00",
        "listings?to=-100000-01-01T00:00:00Z",
        "places?q=a%00b",
    ] {
        let reply = api.get(&format!("/api/{query}"), Auth::None).await;
        assert!(reply.status.is_client_error(), "{query}: {}", reply.status);
    }
    let nul = "xin\0chào";
    let register = json!({"email": "x@example.com", "password": PASSWORD, "displayName": nul});
    let reply = api.post("/api/auth/register", Auth::None, register).await;
    assert_eq!(reply.status, StatusCode::UNPROCESSABLE_ENTITY);

    let (host, player) = (api.user("chu").await, api.user("khach").await);
    let id = api.listing(&host, json!({})).await;
    let path = format!("/api/listings/{id}");
    for field in ["title", "note", "contact", "ballNote"] {
        let reply = api.call(Method::PATCH, &path, Auth::Token(&host), json!({field: nul})).await;
        assert!(reply.status.is_client_error(), "{field}: {}", reply.status);
    }
    let join = api.act(&id, "requests", &player, json!({"message": nul})).await;
    let cancel = api.act(&id, "cancel", &host, json!({"reason": nul})).await;
    assert_eq!((join.status, cancel.status), (StatusCode::BAD_REQUEST, StatusCode::BAD_REQUEST));
    assert_eq!(api.detail(&id, &host).await["status"], "open");
}

#[sqlx::test]
async fn account_name_is_editable_with_the_registration_rules(db: PgPool) {
    let api = Api::new(db);
    let token = api.user("an").await;
    let patch =
        async |body: Value| api.call(Method::PATCH, "/api/me", Auth::Token(&token), body).await;
    for bad in ["", "A", "Minh\u{202e}Anh"] {
        let reply = patch(json!({"displayName": bad})).await;
        assert!(reply.body["errors"]["displayName"].is_string(), "{bad:?}");
    }
    let me = patch(json!({"displayName": "  Minh Anh "})).await.body;
    assert_eq!((&me["displayName"], &me["emailNotifications"]), (&json!("Minh Anh"), &json!(true)));
    // Gửi thêm trường nội bộ không có tác dụng.
    let me = patch(json!({"isAdmin": true, "emailNotifications": false})).await.body;
    assert_eq!((&me["displayName"], &me["isAdmin"]), (&json!("Minh Anh"), &json!(false)));
}

#[sqlx::test]
async fn rate_limited_endpoints_work_behind_a_proxy_without_the_header(db: PgPool) {
    let api = Api::with_config(db, |config| config.trust_proxy = true);
    let body = json!({"email": "la@example.com", "password": "sai-mat-khau"});
    let reply = api.post("/api/auth/login", Auth::None, body).await;
    assert_eq!(reply.status, StatusCode::UNAUTHORIZED);
}
