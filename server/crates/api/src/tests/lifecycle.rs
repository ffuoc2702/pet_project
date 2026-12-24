//! Vòng đời kèo: sửa, xác nhận, rút, hủy, hoàn tất, hết hạn, và các cuộc đua giữa chúng.

use super::*;

const NO_CONTENT: StatusCode = StatusCode::NO_CONTENT;

#[sqlx::test]
async fn search_by_radius_sorts_by_distance(db: PgPool) {
    let api = Api::new(db);
    let host = api.user("chu").await;
    // Cách tâm lần lượt khoảng 1,1 km, 5,5 km và 1.100 km.
    let near = json!({"latitude": 10.787, "longitude": 106.7, "gender": "female"});
    let far = json!({"latitude": 10.827, "longitude": 106.7, "startsAt": Utc::now() + Duration::hours(2)});
    let near = api.listing(&host, near).await;
    let far = api.listing(&host, far).await;
    api.listing(&host, json!({"latitude": 21.03, "longitude": 105.85})).await;

    let search = async |query: &str| {
        let reply = api.get(&format!("/api/listings?{query}"), Auth::None).await;
        let items = reply.body["items"].as_array().cloned().unwrap_or_default();
        let ids: Vec<String> =
            items.iter().map(|item| item["id"].as_str().unwrap().to_owned()).collect();
        (reply, ids)
    };
    let (reply, ids) = search("lat=10.777&lng=106.7&radius=10000").await;
    assert_eq!(ids, [near.clone(), far.clone()]);
    let meters = reply.body["items"][0]["distanceMeters"].as_i64().unwrap();
    assert!((1_000..1_250).contains(&meters), "{meters}");
    assert_eq!(search("lat=10.777&lng=106.7&radius=2000").await.1, [near.as_str()]);
    let (everywhere, _) = search("").await;
    assert_eq!(everywhere.body["total"], 3);
    assert_eq!(everywhere.body["items"][0]["id"], far.as_str());
    assert_eq!(everywhere.body["items"][0]["distanceMeters"], Value::Null);
    assert_eq!(search("gender=male").await.1.len(), 2);
    assert_eq!(search("format=football-7").await.1.len(), 0);

    for bad in ["lat=10.7", "lat=48.8&lng=2.3&radius=1000", "lat=10.7&lng=106.7&radius=50001"] {
        assert_eq!(search(bad).await.0.status, StatusCode::UNPROCESSABLE_ENTITY, "{bad}");
    }
}

#[sqlx::test]
async fn editing_is_partial_and_stops_once_someone_is_accepted(db: PgPool) {
    let api = Api::new(db);
    let (host, player) = (api.user("chu").await, api.user("khach").await);
    let id = api.listing(&host, json!({"note": "Cũ", "feeFemaleVnd": 40000})).await;
    let path = format!("/api/listings/{id}");
    let edit = async |token: &str, body: Value| {
        api.call(Method::PATCH, &path, Auth::Token(token), body).await
    };

    let change = json!({"title": "Tiêu đề mới", "note": "", "feeFemaleVnd": null});
    assert_eq!(edit(&player, change.clone()).await.status, StatusCode::FORBIDDEN);
    assert_eq!(edit(&host, change).await.status, NO_CONTENT);
    let detail = api.detail(&id, &host).await;
    assert_eq!((&detail["title"], &detail["note"]), (&json!("Tiêu đề mới"), &Value::Null));
    assert_eq!((&detail["feeFemaleVnd"], &detail["feeVnd"]), (&Value::Null, &json!(60000)));

    assert_eq!(edit(&host, json!({"formatCode": "football-7"})).await.body["code"], "BAD_REQUEST");
    let late = edit(&host, json!({"cutoff": Utc::now() + Duration::days(2)})).await;
    assert!(late.body["errors"]["cutoff"].is_string());

    api.join_accepted(&id, &host, &player).await;
    let reply = edit(&host, json!({"title": "Không được đâu"})).await;
    assert_eq!(
        (reply.status, &reply.body["code"]),
        (StatusCode::CONFLICT, &json!("LISTING_HAS_PLAYERS"))
    );
}

#[sqlx::test]
async fn confirming_with_fewer_players_closes_the_rest(db: PgPool) {
    let api = Api::new(db);
    let host = api.user("chu").await;
    let (player, waiting) = (api.user("khach").await, api.user("cho").await);
    let id = api.listing(&host, json!({"slots": 3})).await;

    let close = json!({"closeRemaining": true});
    assert_eq!(api.act(&id, "confirm", &host, close.clone()).await.body["code"], "NO_PLAYERS");
    api.join_accepted(&id, &host, &player).await;
    api.join(&id, &waiting).await;
    let mine = api.get("/api/me/listings", Auth::Token(&host)).await.body;
    assert_eq!(mine["hosting"][0]["pendingRequests"], 1);

    assert_eq!(api.act(&id, "confirm", &host, json!({})).await.body["code"], "LISTING_NOT_FULL");
    assert_eq!(api.act(&id, "confirm", &player, close.clone()).await.status, StatusCode::FORBIDDEN);
    assert_eq!(api.act(&id, "confirm", &host, close).await.status, NO_CONTENT);

    let detail = api.detail(&id, &waiting).await;
    assert_eq!((&detail["status"], &detail["slots"]), (&json!("confirmed"), &json!(1)));
    assert_eq!((&detail["myRequest"], &detail["contact"]), (&json!("expired"), &Value::Null));
}

#[sqlx::test]
async fn late_withdrawal_needs_a_reason_and_hides_contact(db: PgPool) {
    let api = Api::new(db);
    let (host, player) = (api.user("chu").await, api.user("khach").await);
    let id = api.listing(&host, json!({})).await;
    api.join_accepted(&id, &host, &player).await;
    api.act(&id, "confirm", &host, json!({})).await;

    let silent = api.act(&id, "requests/withdraw", &player, json!({"reason": "  "})).await;
    assert_eq!(silent.status, StatusCode::UNPROCESSABLE_ENTITY);
    assert!(silent.body["errors"]["reason"].is_string());
    let sick = json!({"reason": "Mình bị ốm"});
    assert_eq!(api.act(&id, "requests/withdraw", &player, sick).await.status, NO_CONTENT);

    let detail = api.detail(&id, &player).await;
    assert_eq!((&detail["status"], &detail["accepted"]), (&json!("confirmed"), &json!(0)));
    assert_eq!((&detail["contact"], &detail["lateWithdrawn"]), (&Value::Null, &json!(true)));
    assert_eq!(api.join(&id, &player).await.status, StatusCode::CONFLICT);
    let requests = api.get(&format!("/api/listings/{id}/requests"), Auth::Token(&host)).await.body;
    assert_eq!(requests[0]["withdrawReason"], "Mình bị ốm");
}

#[sqlx::test]
async fn rejected_player_can_ask_again(db: PgPool) {
    let api = Api::new(db);
    let (host, player) = (api.user("chu").await, api.user("khach").await);
    let id = api.listing(&host, json!({})).await;
    api.join(&id, &player).await;
    let first = api.request_ids(&id, &host).await.remove(0);
    let reject = format!("requests/{first}/reject");
    assert_eq!(api.act(&id, &reject, &host, json!({})).await.status, NO_CONTENT);
    let again = api.act(&id, &reject, &host, json!({})).await;
    assert_eq!(again.body["code"], "REQUEST_ALREADY_DECIDED");

    assert_eq!(api.join(&id, &player).await.status, NO_CONTENT);
    let requests = api.request_ids(&id, &host).await;
    assert_eq!(requests.len(), 1);
    assert_ne!(requests[0], first);
}

#[sqlx::test]
async fn cancelling_closes_requests_and_hides_the_listing_from_outsiders(db: PgPool) {
    let api = Api::new(db);
    let host = api.user("chu").await;
    let (player, outsider) = (api.user("khach").await, api.user("ngoai").await);
    let id = api.listing(&host, json!({})).await;
    api.join_accepted(&id, &host, &player).await;
    api.act(&id, "confirm", &host, json!({})).await;

    let blank = api.act(&id, "cancel", &host, json!({"reason": " "})).await;
    assert!(blank.body["errors"]["reason"].is_string());
    let reason = json!({"reason": "Sân ngập nước"});
    assert_eq!(api.act(&id, "cancel", &player, reason.clone()).await.status, StatusCode::FORBIDDEN);
    assert_eq!(api.act(&id, "cancel", &host, reason.clone()).await.status, NO_CONTENT);
    assert_eq!(api.act(&id, "cancel", &host, reason).await.body["code"], "LISTING_CANCELLED");

    let detail = api.detail(&id, &player).await;
    assert_eq!((&detail["myRequest"], &detail["contact"]), (&json!("cancelled"), &Value::Null));
    assert_eq!(detail["cancelReason"], "Sân ngập nước");
    let path = format!("/api/listings/{id}");
    assert_eq!(api.get(&path, Auth::Token(&outsider)).await.status, StatusCode::NOT_FOUND);
    assert_eq!(api.get(&path, Auth::None).await.status, StatusCode::NOT_FOUND);
}

#[sqlx::test]
async fn completion_waits_for_the_end_and_keeps_contact(db: PgPool) {
    let api = Api::new(db);
    let (host, player) = (api.user("chu").await, api.user("khach").await);
    let id = api.listing(&host, json!({"durationMinutes": 60})).await;
    api.join_accepted(&id, &host, &player).await;
    api.act(&id, "confirm", &host, json!({})).await;
    api.reschedule(&id, -59, -59).await;
    assert_eq!(api.act(&id, "complete", &host, json!({})).await.body["code"], "MATCH_NOT_FINISHED");
    api.reschedule(&id, -60, -60).await;
    assert_eq!(api.act(&id, "complete", &host, json!({})).await.status, NO_CONTENT);
    assert_eq!(api.detail(&id, &player).await["contact"], "Zalo 555");
}

/// Không có worker nào chạy trong test này: hết hạn phải đúng ngay lúc đọc và ghi.
#[sqlx::test]
async fn deadlines_apply_without_the_worker(db: PgPool) {
    let api = Api::new(db);
    let (host, player) = (api.user("chu").await, api.user("khach").await);
    let id = api.listing(&host, json!({"slots": 2})).await;
    api.join(&id, &player).await;
    let request = api.request_ids(&id, &host).await.remove(0);
    api.reschedule(&id, 0, 60).await;

    assert_eq!(api.get("/api/listings", Auth::None).await.body["total"], 0);
    let detail = api.detail(&id, &player).await;
    assert_eq!((&detail["status"], &detail["myRequest"]), (&json!("expired"), &json!("expired")));
    let mine = api.get("/api/me/listings", Auth::Token(&host)).await.body;
    assert_eq!(mine["hosting"][0]["pendingRequests"], 0);
    let accept = api.act(&id, &format!("requests/{request}/accept"), &host, json!({})).await;
    assert_eq!(accept.body["code"], "LISTING_EXPIRED");
    let withdraw = api.act(&id, "requests/withdraw", &player, json!({})).await;
    assert_eq!(withdraw.status, StatusCode::CONFLICT);
}

/// Chạy lại nhiều lần vì thứ tự thắng thua thay đổi; mọi thứ tự đều phải cho dữ liệu nhất quán.
#[sqlx::test]
async fn confirm_racing_with_withdraw_stays_consistent(db: PgPool) {
    let api = Api::new(db);
    let (host, player) = (api.user("chu").await, api.user("khach").await);
    for _ in 0..8 {
        let id = api.listing(&host, json!({})).await;
        api.join_accepted(&id, &host, &player).await;
        let (confirm, withdraw) = tokio::join!(
            api.act(&id, "confirm", &host, json!({})),
            api.act(&id, "requests/withdraw", &player, json!({})),
        );
        let detail = api.detail(&id, &player).await;
        let state = (&detail["status"], &detail["accepted"], &detail["myRequest"]);
        if confirm.status == NO_CONTENT {
            assert_eq!(withdraw.status, StatusCode::UNPROCESSABLE_ENTITY);
            assert_eq!(state, (&json!("confirmed"), &json!(1), &json!("accepted")));
        } else {
            assert_eq!(withdraw.status, NO_CONTENT);
            assert_eq!(confirm.body["code"], "LISTING_NOT_FULL");
            assert_eq!(state, (&json!("open"), &json!(0), &json!("withdrawn")));
        }
    }
}

#[sqlx::test]
async fn cancel_racing_with_accept_leaves_nobody_accepted(db: PgPool) {
    let api = Api::new(db);
    let (host, player) = (api.user("chu").await, api.user("khach").await);
    for _ in 0..8 {
        let id = api.listing(&host, json!({})).await;
        api.join(&id, &player).await;
        let request = api.request_ids(&id, &host).await.remove(0);
        let accept = format!("requests/{request}/accept");
        let (cancel, _) = tokio::join!(
            api.act(&id, "cancel", &host, json!({"reason": "Trời mưa to"})),
            api.act(&id, &accept, &host, json!({})),
        );
        assert_eq!(cancel.status, NO_CONTENT);
        assert_eq!(api.detail(&id, &player).await["myRequest"], "cancelled");
    }
}

#[sqlx::test]
async fn double_clicked_request_is_stored_once(db: PgPool) {
    let api = Api::new(db);
    let (host, player) = (api.user("chu").await, api.user("khach").await);
    let id = api.listing(&host, json!({"slots": 3})).await;
    let (a, b, c) =
        tokio::join!(api.join(&id, &player), api.join(&id, &player), api.join(&id, &player));
    let sent = [a, b, c].iter().filter(|reply| reply.status == NO_CONTENT).count();
    assert_eq!((sent, api.request_ids(&id, &host).await.len()), (1, 1));
}

#[sqlx::test]
async fn active_listings_are_limited_even_in_parallel(db: PgPool) {
    let api = Api::new(db);
    let host = api.user("chu").await;
    let mut first = String::new();
    for _ in 0..9 {
        first = api.listing(&host, json!({})).await;
    }
    let body = listing_body(json!({}));
    let create = || api.post("/api/listings", Auth::Token(&host), body.clone());
    let (a, b, c) = tokio::join!(create(), create(), create());
    let created = [&a, &b, &c].iter().filter(|reply| reply.status == StatusCode::CREATED).count();
    assert_eq!(created, 1);
    assert_eq!(create().await.body["code"], "LISTING_LIMIT");
    api.act(&first, "cancel", &host, json!({"reason": "Sân ngập nước"})).await;
    assert_eq!(create().await.status, StatusCode::CREATED);
}

#[sqlx::test]
async fn cancelled_listings_still_count_towards_the_daily_limit(db: PgPool) {
    let api = Api::new(db);
    let host = api.user("chu").await;
    for _ in 0..19 {
        let id = api.listing(&host, json!({})).await;
        api.act(&id, "cancel", &host, json!({"reason": "Đăng nhầm"})).await;
    }
    let body = listing_body(json!({}));
    let create = || api.post("/api/listings", Auth::Token(&host), body.clone());
    let (a, b, c) = tokio::join!(create(), create(), create());
    let replies = [a, b, c];
    let created = replies.iter().filter(|reply| reply.status == StatusCode::CREATED).count();
    assert_eq!(created, 1, "{:?}", replies.map(|reply| reply.body));
    let refused = create().await;
    assert_eq!(
        (refused.status, &refused.body["code"]),
        (StatusCode::CONFLICT, &json!("LISTING_DAILY_LIMIT"))
    );

    sqlx::query("UPDATE listings SET created_at = now() - interval '25 hours'")
        .execute(&api.db)
        .await
        .unwrap();
    assert_eq!(create().await.status, StatusCode::CREATED);
}

#[sqlx::test]
async fn links_are_refused_in_title_and_venue_when_editing(db: PgPool) {
    let api = Api::new(db);
    let host = api.user("chu").await;
    let id = api.listing(&host, json!({"note": "Bản đồ: https://san.example"})).await;
    let path = format!("/api/listings/{id}");
    for field in ["title", "venueName"] {
        let change = json!({field: "Xem WWW.xau.example"});
        let reply = api.call(Method::PATCH, &path, Auth::Token(&host), change).await;
        assert_eq!(reply.status, StatusCode::UNPROCESSABLE_ENTITY);
        assert!(reply.body["errors"][field].is_string(), "{}", reply.body);
    }
}

#[sqlx::test]
async fn one_player_cannot_keep_asking(db: PgPool) {
    let api = Api::new(db);
    let (host, player) = (api.user("chu").await, api.user("khach").await);
    let id = api.listing(&host, json!({})).await;
    for _ in 0..3 {
        assert_eq!(api.join(&id, &player).await.status, NO_CONTENT);
        assert_eq!(api.join(&id, &player).await.body["code"], "ALREADY_REQUESTED");
        api.act(&id, "requests/withdraw", &player, json!({})).await;
    }
    assert_eq!(api.join(&id, &player).await.body["code"], "REQUEST_LIMIT");
}
