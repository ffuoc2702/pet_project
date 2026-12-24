//! Quản trị tối thiểu: cờ quản trị, khóa tài khoản, hủy kèo, nhật ký.

use super::*;
use crate::admin::set_admin;

const NO_CONTENT: StatusCode = StatusCode::NO_CONTENT;

impl Api {
    async fn admin(&self) -> String {
        let token = self.user("quantri").await;
        set_admin(&self.db, "quantri@example.com", true).await.unwrap();
        token
    }

    async fn id_of(&self, token: &str) -> String {
        self.get("/api/me", Auth::Token(token)).await.body["id"].as_str().unwrap().to_owned()
    }

    async fn audit(&self, admin: &str) -> Vec<String> {
        let page = self.get("/api/admin/audit", Auth::Token(admin)).await.body;
        let entries = page["items"].as_array().unwrap().iter();
        entries.map(|entry| entry["action"].as_str().unwrap().to_owned()).collect()
    }
}

#[sqlx::test]
async fn only_flagged_accounts_reach_admin_and_the_flag_is_live(db: PgPool) {
    let api = Api::new(db);
    let user = api.user("an").await;
    let id = api.id_of(&user).await;
    let reason = json!({"reason": "Lừa đảo"});
    let suspend = format!("/api/admin/users/{id}/suspend");
    for path in ["/api/admin/users", "/api/admin/listings", "/api/admin/audit"] {
        assert_eq!(api.get(path, Auth::None).await.status, StatusCode::UNAUTHORIZED);
        assert_eq!(api.get(path, Auth::Token(&user)).await.status, StatusCode::FORBIDDEN);
    }
    let reply = api.post(&suspend, Auth::Token(&user), reason).await;
    assert_eq!(reply.status, StatusCode::FORBIDDEN);

    set_admin(&api.db, "An@example.com", true).await.unwrap();
    set_admin(&api.db, "an@example.com", true).await.unwrap();
    assert!(set_admin(&api.db, "la@example.com", true).await.is_err());
    assert_eq!(api.audit(&user).await, ["grant_admin"]);
    assert_eq!(api.get("/api/me", Auth::Token(&user)).await.body["isAdmin"], true);
    set_admin(&api.db, "an@example.com", false).await.unwrap();
    let reply = api.get("/api/admin/users", Auth::Token(&user)).await;
    assert_eq!(reply.status, StatusCode::FORBIDDEN);
}

#[sqlx::test]
async fn suspension_ends_sessions_at_once_and_pauses_listings(db: PgPool) {
    let api = Api::new(db);
    let admin = api.admin().await;
    let (host, player) = (api.user("an").await, api.user("khach").await);
    let cookie = cookie_pair(&api.login(PASSWORD).await);
    let listing = api.listing(&host, json!({})).await;
    let id = api.id_of(&host).await;
    let path = |action: &str| format!("/api/admin/users/{id}/{action}");
    let reason = json!({"reason": "Lừa đảo"});

    let blank = api.post(&path("suspend"), Auth::Token(&admin), json!({"reason": ""})).await;
    assert!(blank.body["errors"]["reason"].is_string());
    assert_eq!(
        api.post(&path("suspend"), Auth::Token(&admin), reason.clone()).await.status,
        NO_CONTENT
    );
    let again = api.post(&path("suspend"), Auth::Token(&admin), reason.clone()).await;
    assert_eq!(again.body["code"], "ALREADY_SUSPENDED");

    // Token còn hạn cũng hỏng ngay, kể cả ở trang công khai.
    for path in ["/api/me", "/api/me/listings"] {
        assert_eq!(api.get(path, Auth::Token(&host)).await.status, StatusCode::UNAUTHORIZED);
    }
    let detail = api.get(&format!("/api/listings/{listing}"), Auth::Token(&host)).await;
    assert_eq!(detail.status, StatusCode::UNAUTHORIZED);
    let refresh = api.post("/api/auth/refresh", Auth::Cookie(&cookie), json!({})).await;
    assert_eq!(refresh.status, StatusCode::UNAUTHORIZED);
    assert_eq!(api.login(PASSWORD).await.body["code"], "ACCOUNT_SUSPENDED");

    assert_eq!(api.get("/api/listings", Auth::None).await.body["total"], 0);
    assert_eq!(api.join(&listing, &player).await.body["code"], "LISTING_PAUSED");
    let hosted =
        api.get(&format!("/api/admin/listings?host={id}&status=open"), Auth::Token(&admin)).await;
    assert_eq!(hosted.body["total"], 1);

    assert_eq!(
        api.post(&path("unsuspend"), Auth::Token(&admin), json!({})).await.status,
        NO_CONTENT
    );
    let twice = api.post(&path("unsuspend"), Auth::Token(&admin), json!({})).await;
    assert_eq!(twice.body["code"], "NOT_SUSPENDED");
    assert_eq!(api.get("/api/me", Auth::Token(&host)).await.status, StatusCode::UNAUTHORIZED);
    assert_eq!(api.login(PASSWORD).await.status, StatusCode::OK);
    assert_eq!(api.join(&listing, &player).await.status, NO_CONTENT);
    assert_eq!(api.audit(&admin).await, ["unsuspend_user", "suspend_user", "grant_admin"]);

    let own = api.id_of(&admin).await;
    let own =
        api.post(&format!("/api/admin/users/{own}/suspend"), Auth::Token(&admin), reason).await;
    assert_eq!(own.body["code"], "CANNOT_SUSPEND_SELF");
}

#[sqlx::test]
async fn admin_cancels_even_a_running_match_without_seeing_contact(db: PgPool) {
    let api = Api::new(db);
    let admin = api.admin().await;
    let (host, player) = (api.user("chu").await, api.user("khach").await);
    let id = api.listing(&host, json!({})).await;
    api.join_accepted(&id, &host, &player).await;
    api.act(&id, "confirm", &host, json!({})).await;
    api.reschedule(&id, -10, -10).await;

    let path = format!("/api/admin/listings/{id}/cancel");
    let reason = json!({"reason": "Kèo lừa đảo"});
    assert_eq!(api.post(&path, Auth::Token(&admin), reason.clone()).await.status, NO_CONTENT);
    let again = api.post(&path, Auth::Token(&admin), reason).await;
    assert_eq!(again.body["code"], "LISTING_CANCELLED");
    assert_eq!(api.audit(&admin).await, ["cancel_listing", "grant_admin"]);

    let detail = api.get(&format!("/api/listings/{id}"), Auth::Token(&admin)).await;
    assert_eq!((detail.status, &detail.body["contact"]), (StatusCode::OK, &Value::Null));
    assert_eq!(detail.body["cancelReason"], "Kèo lừa đảo");
    for person in [&host, &player] {
        let inbox = api.get("/api/notifications", Auth::Token(person)).await.body;
        assert_eq!(inbox["items"][0]["kind"], "cancelled_by_admin");
    }
    let everything = [
        api.get("/api/admin/audit", Auth::Token(&admin)).await.body,
        api.get("/api/admin/listings?q=thi%E1%BA%BFu", Auth::Token(&admin)).await.body,
    ];
    assert_eq!(everything[1]["total"], 1);
    assert!(!format!("{everything:?}").contains("Zalo 555"));
}

#[sqlx::test]
async fn admin_finds_users_by_name_or_email(db: PgPool) {
    let api = Api::new(db);
    let admin = api.admin().await;
    api.user("Minh").await;
    for (q, total) in [("", 2), ("MINH", 1), ("example.com", 2), ("%25", 0)] {
        let reply = api.get(&format!("/api/admin/users?q={q}"), Auth::Token(&admin)).await;
        assert_eq!(reply.body["total"], total, "{q}");
    }
}

#[sqlx::test]
async fn password_reset_kills_access_tokens_too(db: PgPool) {
    let api = Api::new(db);
    let stolen = api.user("an").await;
    api.post("/api/auth/forgot-password", Auth::None, json!({"email": "an@example.com"})).await;
    let code = api.last_code().await;
    let reset = json!({"email": "an@example.com", "code": code, "password": "mat-khau-moi-1"});
    assert_eq!(api.post("/api/auth/reset-password", Auth::None, reset).await.status, NO_CONTENT);
    assert_eq!(api.get("/api/me", Auth::Token(&stolen)).await.status, StatusCode::UNAUTHORIZED);
    let fresh = api.login("mat-khau-moi-1").await.body["accessToken"].as_str().unwrap().to_owned();
    assert_eq!(api.get("/api/me", Auth::Token(&fresh)).await.status, StatusCode::OK);
}
