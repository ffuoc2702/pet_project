//! Tìm địa điểm, với một Photon giả chạy trong tiến trình test.

use std::sync::atomic::{AtomicUsize, Ordering};

use axum::{Json, routing::get};

use super::*;

fn api_with(db: PgPool, photon_url: String) -> Api {
    Api::with_config(db, |config| config.photon_url = photon_url)
}

async fn fake_photon(calls: Arc<AtomicUsize>, status: StatusCode) -> String {
    let answer = move || {
        calls.fetch_add(1, Ordering::SeqCst);
        let feature = |properties: Value| json!({"properties": properties, "geometry": {"coordinates": [106.69, 10.77]}});
        let body = json!({"features": [
            feature(json!({"name": "Trạm xe buýt", "countrycode": "VN", "osm_value": "bus_stop"})),
            feature(json!({"name": "Sân bên kia biên giới", "countrycode": "KH"})),
            feature(json!({"name": "Sân Tao Đàn", "street": "Trương Định", "housenumber": "1",
                "district": "Bến Thành", "city": "Thành phố Hồ Chí Minh", "countrycode": "VN"})),
        ]});
        async move { (status, Json(body)) }
    };
    let router = Router::new().route("/api/", get(answer.clone())).route("/reverse", get(answer));
    let listener = tokio::net::TcpListener::bind("127.0.0.1:0").await.unwrap();
    let url = format!("http://{}", listener.local_addr().unwrap());
    tokio::spawn(async move { axum::serve(listener, router).await });
    url
}

#[sqlx::test]
async fn places_are_mapped_filtered_and_cached(db: PgPool) {
    let calls = Arc::new(AtomicUsize::new(0));
    let api = api_with(db, fake_photon(calls.clone(), StatusCode::OK).await);
    for query in ["tao%20%C4%91%C3%A0n", "%20TAO%20%C4%91%C3%A0n"] {
        let reply = api.get(&format!("/api/places?q={query}"), Auth::None).await;
        let expected = json!([{"name": "Sân Tao Đàn", "address": "1 Trương Định", "area": "Bến Thành",
            "city": "TP. Hồ Chí Minh", "latitude": 10.77, "longitude": 106.69}]);
        assert_eq!(reply.body, expected);
    }
    assert_eq!(calls.load(Ordering::SeqCst), 1);

    let pin = api.get("/api/places/reverse?lat=10.7701&lng=106.6902", Auth::None).await.body;
    assert_eq!((&pin["latitude"], &pin["area"]), (&json!(10.7701), &json!("Bến Thành")));
    for bad in ["?q=a", "/reverse?lat=48.8&lng=2.3"] {
        let reply = api.get(&format!("/api/places{bad}"), Auth::None).await;
        assert_eq!(reply.status, StatusCode::UNPROCESSABLE_ENTITY, "{bad}");
    }
}

#[sqlx::test]
async fn broken_place_service_is_reported_and_not_cached(db: PgPool) {
    let calls = Arc::new(AtomicUsize::new(0));
    let api = api_with(db, fake_photon(calls.clone(), StatusCode::INTERNAL_SERVER_ERROR).await);
    for _ in 0..2 {
        let reply = api.get("/api/places?q=tao", Auth::None).await;
        assert_eq!(reply.body["code"], "PLACES_UNAVAILABLE");
    }
    assert_eq!(calls.load(Ordering::SeqCst), 2);
}
