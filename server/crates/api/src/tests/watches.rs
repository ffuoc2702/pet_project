//! Theo dõi kèo: khớp đúng, báo đúng một lần, riêng tư.

use super::*;
use crate::{watches::matching::notify_watchers, worker};

const NO_CONTENT: StatusCode = StatusCode::NO_CONTENT;

fn day(offset: i64) -> String {
    let vietnam = chrono::FixedOffset::east_opt(7 * 3600).unwrap();
    (Utc::now().with_timezone(&vietnam) + Duration::days(offset)).format("%Y-%m-%d").to_string()
}

impl Api {
    async fn try_watch(&self, token: &str, change: Value) -> Reply {
        let mut body = json!({
            "sportCode": "football", "latitude": 10.7769, "longitude": 106.7009, "radius": 5000,
            "fromDate": day(0), "toDate": day(7), "placeName": "Nhà"
        });
        for (key, value) in change.as_object().unwrap() {
            body[key] = value.clone();
        }
        self.post("/api/watches", Auth::Token(token), body).await
    }

    async fn watch(&self, token: &str, change: Value) -> String {
        let reply = self.try_watch(token, change).await;
        assert_eq!(reply.status, StatusCode::CREATED, "{}", reply.body);
        format!("/api/watches/{}", reply.body["id"].as_str().unwrap())
    }

    /// Các kèo đã được báo, sau một lượt worker.
    async fn matches(&self, token: &str) -> Vec<String> {
        worker::run_all(&self.state).await;
        let page = self.get("/api/notifications", Auth::Token(token)).await.body;
        let items = page["items"].as_array().unwrap().iter();
        items
            .filter(|item| item["kind"] == "watch_match")
            .map(|item| item["listingId"].as_str().unwrap().to_owned())
            .collect()
    }

    async fn status(&self, token: &str) -> Value {
        self.get("/api/watches", Auth::Token(token)).await.body[0]["status"].clone()
    }
}

#[sqlx::test]
async fn only_fitting_listings_are_announced(db: PgPool) {
    let api = Api::new(db);
    let (host, fan) = (api.user("chu").await, api.user("fan").await);
    api.watch(&fan, json!({"formatCode": "football-5"})).await;

    let fitting = api.listing(&host, json!({})).await;
    for other in [
        json!({"formatCode": "football-7"}),
        json!({"formatCode": "tennis-singles"}),
        json!({"latitude": 21.03, "longitude": 105.85}),
        json!({"startsAt": Utc::now() + Duration::days(20)}),
    ] {
        api.listing(&host, other).await;
    }
    api.listing(&fan, json!({})).await;
    let requested = api.listing(&host, json!({})).await;
    api.join(&requested, &fan).await;
    assert_eq!(api.matches(&fan).await, [fitting]);
}

#[sqlx::test]
async fn one_listing_is_announced_once_whatever_happens_to_watches(db: PgPool) {
    let api = Api::new(db);
    let (host, fan) = (api.user("chu").await, api.user("fan").await);
    let id = api.listing(&host, json!({})).await;
    let first = api.watch(&fan, json!({"email": true})).await;
    api.watch(&fan, json!({"radius": 9000, "email": true})).await;

    let (a, b, c) = tokio::join!(
        notify_watchers(&api.state),
        notify_watchers(&api.state),
        notify_watchers(&api.state)
    );
    a.and(b).and(c).unwrap();
    assert_eq!(api.matches(&fan).await, [id.as_str()]);

    api.post(&format!("{first}/pause"), Auth::Token(&fan), json!({})).await;
    api.post(&format!("{first}/resume"), Auth::Token(&fan), json!({})).await;
    api.call(Method::PATCH, &first, Auth::Token(&fan), json!({"radius": 8000})).await;
    api.call(Method::DELETE, &first, Auth::Token(&fan), json!({})).await;
    api.watch(&fan, json!({})).await;
    assert_eq!(api.matches(&fan).await, [id.as_str()]);

    let second = api.listing(&host, json!({"note": "Xem https://ghi-chu.example"})).await;
    let third = api.listing(&host, json!({})).await;
    assert_eq!(api.matches(&fan).await.len(), 3);
    let mail = std::mem::take(&mut *api.mailbox.sent.lock().unwrap());
    let mail: Vec<_> = mail.iter().filter(|(_, body)| body.contains("Có kèo")).collect();
    assert_eq!(mail.len(), 2);
    assert!(mail[0].1.contains(&id));
    assert!(mail[1].1.contains(&second) && mail[1].1.contains(&third));
    assert!(!format!("{mail:?}").contains("Zalo 555"));
    assert!(!format!("{mail:?}").contains("ghi-chu.example"));
}

#[sqlx::test]
async fn reopened_slot_is_announced_but_paused_watch_is_silent(db: PgPool) {
    let api = Api::new(db);
    let (host, fan) = (api.user("chu").await, api.user("fan").await);
    let player = api.user("khach").await;
    let id = api.listing(&host, json!({})).await;
    api.join_accepted(&id, &host, &player).await;
    let watch = api.watch(&fan, json!({})).await;
    assert!(api.matches(&fan).await.is_empty());
    api.act(&id, "requests/withdraw", &player, json!({})).await;
    assert_eq!(api.matches(&fan).await, [id.as_str()]);

    api.post(&format!("{watch}/pause"), Auth::Token(&fan), json!({})).await;
    let missed = api.listing(&host, json!({})).await;
    assert_eq!(api.matches(&fan).await.len(), 1);
    api.post(&format!("{watch}/resume"), Auth::Token(&fan), json!({})).await;
    assert_eq!(api.matches(&fan).await, [missed, id]);
}

#[sqlx::test]
async fn watch_email_ignores_the_listing_email_switch(db: PgPool) {
    let api = Api::new(db);
    let (host, fan) = (api.user("chu").await, api.user("fan").await);
    let off = json!({"emailNotifications": false});
    api.call(Method::PATCH, "/api/me", Auth::Token(&fan), off).await;
    api.watch(&fan, json!({"email": true})).await;
    api.listing(&host, json!({})).await;
    worker::run_all(&api.state).await;
    let sent = api.mailbox.sent.lock().unwrap();
    assert_eq!(sent.iter().filter(|(to, _)| to == "fan@example.com").count(), 1);
}

#[sqlx::test]
async fn expired_watch_returns_paused_after_editing(db: PgPool) {
    let api = Api::new(db);
    let fan = api.user("fan").await;
    let watch = api.watch(&fan, json!({})).await;
    assert_eq!(api.status(&fan).await, "active");
    sqlx::query("UPDATE watches SET from_date = '2020-01-01', to_date = '2020-01-02'")
        .execute(&api.db)
        .await
        .unwrap();
    assert_eq!(api.status(&fan).await, "expired");
    let resume = format!("{watch}/resume");
    let reply = api.post(&resume, Auth::Token(&fan), json!({})).await;
    assert_eq!(reply.body["code"], "WATCH_EXPIRED");
    let edit = api.call(Method::PATCH, &watch, Auth::Token(&fan), json!({"toDate": day(3)})).await;
    assert_eq!(edit.status, NO_CONTENT);
    assert_eq!(api.status(&fan).await, "paused");
    assert_eq!(api.post(&resume, Auth::Token(&fan), json!({})).await.status, NO_CONTENT);
    assert_eq!(api.status(&fan).await, "active");
}

#[sqlx::test]
async fn active_watches_are_limited_even_in_parallel(db: PgPool) {
    let api = Api::new(db);
    let fan = api.user("fan").await;
    sqlx::query("UPDATE settings SET max_active_watches = 2").execute(&api.db).await.unwrap();
    let create = || api.try_watch(&fan, json!({}));
    let (a, b, c) = tokio::join!(create(), create(), create());
    let replies = [a, b, c];
    let created: Vec<_> =
        replies.iter().filter(|reply| reply.status == StatusCode::CREATED).collect();
    assert_eq!(created.len(), 2);
    let refused = replies.iter().find(|reply| reply.status == StatusCode::CONFLICT).unwrap();
    assert_eq!(refused.body["code"], "WATCH_LIMIT");

    let first = format!("/api/watches/{}", created[0].body["id"].as_str().unwrap());
    api.post(&format!("{first}/pause"), Auth::Token(&fan), json!({})).await;
    assert_eq!(create().await.status, StatusCode::CREATED);
    let resume = api.post(&format!("{first}/resume"), Auth::Token(&fan), json!({})).await;
    assert_eq!(resume.body["code"], "WATCH_LIMIT");
}

#[sqlx::test]
async fn watches_are_private_and_validated(db: PgPool) {
    let api = Api::new(db);
    let (fan, other) = (api.user("fan").await, api.user("khac").await);
    let watch = api.watch(&fan, json!({})).await;
    assert_eq!(api.get("/api/watches", Auth::None).await.status, StatusCode::UNAUTHORIZED);
    assert_eq!(api.get("/api/watches", Auth::Token(&other)).await.body, json!([]));
    for (method, path) in [
        (Method::PATCH, watch.clone()),
        (Method::DELETE, watch.clone()),
        (Method::POST, format!("{watch}/pause")),
        (Method::POST, format!("{watch}/resume")),
    ] {
        let reply = api.call(method, &path, Auth::Token(&other), json!({"radius": 1000})).await;
        assert_eq!(reply.status, StatusCode::NOT_FOUND, "{path}");
    }
    for (change, field) in [
        (json!({"radius": 50001}), "radius"),
        (json!({"toDate": day(31)}), "toDate"),
        (json!({"toDate": day(-1)}), "toDate"),
        (json!({"sportCode": "co-vua"}), "sportCode"),
        (json!({"formatCode": "tennis-singles"}), "formatCode"),
        (json!({"latitude": 48.8}), "latitude"),
    ] {
        let reply = api.try_watch(&fan, change).await;
        assert!(reply.body["errors"][field].is_string(), "{field}: {}", reply.body);
    }
}
