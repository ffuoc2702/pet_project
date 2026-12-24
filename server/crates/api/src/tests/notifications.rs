//! Thông báo, email chờ gửi và các việc chạy theo giờ.

use std::sync::atomic::Ordering;

use super::*;
use crate::worker;

impl Api {
    /// Loại thông báo của người này, cũ trước.
    async fn inbox(&self, token: &str) -> Vec<String> {
        let page = self.get("/api/notifications", Auth::Token(token)).await.body;
        let kinds = page["items"].as_array().unwrap().iter().rev();
        kinds.map(|item| item["kind"].as_str().unwrap().to_owned()).collect()
    }

    async fn unread(&self, token: &str) -> i64 {
        let reply = self.get("/api/notifications/unread-count", Auth::Token(token)).await;
        reply.body["count"].as_i64().unwrap()
    }

    /// Địa chỉ nhận và nội dung các email đã gửi từ lần gọi trước.
    fn take_mail(&self) -> Vec<(String, String)> {
        std::mem::take(&mut *self.mailbox.sent.lock().unwrap())
    }

    async fn email_states(&self) -> Vec<(String, i32)> {
        sqlx::query_as("SELECT state, attempts FROM emails ORDER BY id")
            .fetch_all(&self.db)
            .await
            .unwrap()
    }
}

#[sqlx::test]
async fn each_step_notifies_the_other_side_once_without_contact(db: PgPool) {
    let api = Api::new(db);
    let host = api.user("chu").await;
    let (player, waiting) = (api.user("khach").await, api.user("cho").await);
    let id = api.listing(&host, json!({})).await;
    api.join(&id, &waiting).await;
    api.join(&id, &waiting).await;
    api.join_accepted(&id, &host, &player).await;
    api.act(&id, "confirm", &host, json!({})).await;
    api.act(&id, "confirm", &host, json!({})).await;
    api.act(&id, "requests/withdraw", &player, json!({"reason": "Mình bị ốm"})).await;

    let expected = ["request_received", "request_received", "listing_full", "player_cannot_come"];
    assert_eq!(api.inbox(&host).await, expected);
    assert_eq!(api.inbox(&player).await, ["request_accepted", "match_confirmed"]);
    assert_eq!(api.inbox(&waiting).await, ["request_closed"]);

    worker::run_all(&api.state).await;
    let mail = api.take_mail();
    let recipients: Vec<_> = mail.iter().map(|(to, _)| to.as_str()).collect();
    assert_eq!(recipients, ["khach@example.com", "chu@example.com"]);
    assert!(mail[0].1.contains(&format!("https://keo.test/listings/{id}")));

    let stored: Vec<String> =
        sqlx::query_scalar("SELECT body FROM notifications UNION ALL SELECT body FROM emails")
            .fetch_all(&api.db)
            .await
            .unwrap();
    for text in stored {
        for secret in ["Zalo 555", "@example.com", "Cho mình đá với"] {
            assert!(!text.contains(secret), "{text}");
        }
    }
}

#[sqlx::test]
async fn cancelling_and_editing_reach_everyone_involved(db: PgPool) {
    let api = Api::new(db);
    let host = api.user("chu").await;
    let (player, waiting) = (api.user("khach").await, api.user("cho").await);
    let id = api.listing(&host, json!({"slots": 2})).await;
    api.join(&id, &waiting).await;
    let path = format!("/api/listings/{id}");
    for body in [json!({"title": "Đổi tên kèo"}), json!({"title": "Đổi tên kèo"}), json!({})]
    {
        api.call(Method::PATCH, &path, Auth::Token(&host), body).await;
    }
    api.join_accepted(&id, &host, &player).await;
    let failed = api.act(&id, "cancel", &host, json!({"reason": ""})).await;
    assert_eq!(failed.status, StatusCode::UNPROCESSABLE_ENTITY);
    api.act(&id, "cancel", &host, json!({"reason": "Sân ngập nước"})).await;

    assert_eq!(api.inbox(&waiting).await, ["listing_edited", "listing_cancelled"]);
    assert_eq!(api.inbox(&player).await, ["request_accepted", "listing_cancelled"]);
}

#[sqlx::test]
async fn reading_is_private_and_keeps_the_first_time(db: PgPool) {
    let api = Api::new(db);
    let (host, player) = (api.user("chu").await, api.user("khach").await);
    let id = api.listing(&host, json!({})).await;
    api.join(&id, &player).await;
    api.act(&id, "requests/withdraw", &player, json!({})).await;
    assert_eq!(api.unread(&host).await, 2);

    let page = api.get("/api/notifications", Auth::Token(&host)).await.body;
    let path = format!("/api/notifications/{}/read", page["items"][0]["id"].as_str().unwrap());
    let stranger = api.post(&path, Auth::Token(&player), json!({})).await;
    assert_eq!(stranger.status, StatusCode::NOT_FOUND);
    let read_at = async || {
        assert_eq!(
            api.post(&path, Auth::Token(&host), json!({})).await.status,
            StatusCode::NO_CONTENT
        );
        api.get("/api/notifications", Auth::Token(&host)).await.body["items"][0]["readAt"].clone()
    };
    assert_eq!(read_at().await, read_at().await);
    assert_eq!(api.unread(&host).await, 1);
    api.post("/api/notifications/read-all", Auth::Token(&host), json!({})).await;
    assert_eq!(api.unread(&host).await, 0);
    assert_eq!(api.get("/api/notifications", Auth::None).await.status, StatusCode::UNAUTHORIZED);
}

#[sqlx::test]
async fn expiry_happens_once_even_with_two_workers(db: PgPool) {
    let api = Api::new(db);
    let host = api.user("chu").await;
    let (player, waiting) = (api.user("khach").await, api.user("cho").await);
    let id = api.listing(&host, json!({"slots": 2})).await;
    api.join_accepted(&id, &host, &player).await;
    api.join(&id, &waiting).await;
    api.reschedule(&id, 0, 60).await;

    // Gọi thẳng phần việc, không qua khóa advisory, để hai lượt thật sự chạy chồng nhau.
    let pass = || crate::listings::deadlines::settle_due(&api.state);
    let (a, b, c) = tokio::join!(pass(), pass(), pass());
    a.and(b).and(c).unwrap();
    worker::run_all(&api.state).await;

    let expired =
        |inbox: Vec<String>| inbox.iter().filter(|kind| *kind == "listing_expired").count();
    for person in [&host, &player, &waiting] {
        assert_eq!(expired(api.inbox(person).await), 1);
    }
    let statuses: Vec<String> =
        sqlx::query_scalar("SELECT status FROM join_requests").fetch_all(&api.db).await.unwrap();
    assert_eq!(statuses, ["expired", "expired"]);
}

#[sqlx::test]
async fn reminders_are_sent_once_at_the_right_time(db: PgPool) {
    let api = Api::new(db);
    let (host, player) = (api.user("chu").await, api.user("khach").await);
    let id = api.listing(&host, json!({"slots": 1, "durationMinutes": 60})).await;
    api.join_accepted(&id, &host, &player).await;
    let run = async || {
        let pass = || crate::listings::deadlines::settle_due(&api.state);
        let (a, b) = tokio::join!(pass(), pass());
        a.and(b).unwrap();
        worker::run_all(&api.state).await;
        let reminders = |inbox: Vec<String>| {
            inbox.into_iter().filter(|kind| kind.ends_with("reminder")).collect::<Vec<_>>()
        };
        (reminders(api.inbox(&host).await), reminders(api.inbox(&player).await))
    };
    assert_eq!(run().await, (vec![], vec![]));

    api.reschedule(&id, 60, 119).await;
    let (hosts, players) = run().await;
    assert_eq!((hosts.len(), players.len()), (1, 0));
    api.act(&id, "confirm", &host, json!({})).await;
    assert_eq!(run().await.1.len(), 0);

    api.reschedule(&id, 0, 59).await;
    assert_eq!(run().await.1, ["match_reminder"]);
    assert_eq!(run().await.0, ["confirm_reminder", "match_reminder"]);
    api.reschedule(&id, -61, -61).await;
    run().await;
    let (hosts, players) = run().await;
    assert_eq!(hosts, ["confirm_reminder", "match_reminder", "finish_reminder"]);
    assert_eq!(players, ["match_reminder"]);
}

#[sqlx::test]
async fn failed_email_is_retried_until_the_limit(db: PgPool) {
    let api = Api::new(db);
    let (host, player) = (api.user("chu").await, api.user("khach").await);
    let id = api.listing(&host, json!({})).await;
    api.join_accepted(&id, &host, &player).await;
    api.act(&id, "confirm", &host, json!({})).await;

    api.mailbox.is_down.store(true, Ordering::SeqCst);
    worker::run_all(&api.state).await;
    assert_eq!(api.email_states().await, [("queued".to_owned(), 1)]);
    api.mailbox.is_down.store(false, Ordering::SeqCst);
    // Chưa tới giờ thử lại.
    worker::run_all(&api.state).await;
    assert!(api.take_mail().is_empty());

    let hurry = async || {
        sqlx::query("UPDATE emails SET next_attempt_at = now()").execute(&api.db).await.unwrap();
    };
    hurry().await;
    let (a, b) = tokio::join!(
        crate::emails::deliver_due(&api.state),
        crate::emails::deliver_due(&api.state)
    );
    a.and(b).unwrap();
    assert_eq!(api.take_mail().len(), 1);
    assert_eq!(api.email_states().await, [("sent".to_owned(), 2)]);

    api.act(&id, "cancel", &host, json!({"reason": "Sân ngập nước"})).await;
    api.mailbox.is_down.store(true, Ordering::SeqCst);
    for _ in 0..8 {
        hurry().await;
        worker::run_all(&api.state).await;
    }
    assert_eq!(api.email_states().await[1], ("failed".to_owned(), 6));
}

#[sqlx::test]
async fn stale_reminders_and_opted_out_people_get_no_email(db: PgPool) {
    let api = Api::new(db);
    let (host, player) = (api.user("chu").await, api.user("khach").await);
    let off = json!({"emailNotifications": false});
    let me = api.call(Method::PATCH, "/api/me", Auth::Token(&player), off).await.body;
    assert_eq!(me["emailNotifications"], false);

    let id = api.listing(&host, json!({})).await;
    api.join_accepted(&id, &host, &player).await;
    api.act(&id, "confirm", &host, json!({})).await;
    api.reschedule(&id, 0, 30).await;
    crate::listings::deadlines::settle_due(&api.state).await.unwrap();
    api.act(&id, "cancel", &host, json!({"reason": "Sân ngập nước"})).await;
    worker::run_all(&api.state).await;

    // Chỉ có thư nhắc trận cho chủ kèo, và nó bị bỏ vì trận đã hủy.
    assert!(api.take_mail().is_empty());
    assert_eq!(api.email_states().await, [("skipped".to_owned(), 1)]);
    assert_eq!(api.inbox(&player).await.last().unwrap(), "listing_cancelled");
}

#[sqlx::test]
async fn old_notifications_are_cleaned_up(db: PgPool) {
    let api = Api::new(db);
    let (host, player) = (api.user("chu").await, api.user("khach").await);
    let id = api.listing(&host, json!({})).await;
    api.join(&id, &player).await;
    worker::run_all(&api.state).await;
    assert_eq!(api.inbox(&host).await.len(), 1);
    sqlx::query("UPDATE notifications SET created_at = now() - interval '91 days'")
        .execute(&api.db)
        .await
        .unwrap();
    worker::run_all(&api.state).await;
    assert!(api.inbox(&host).await.is_empty());
}
