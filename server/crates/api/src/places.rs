//! Tìm địa điểm qua Photon (dữ liệu OpenStreetMap). Đi qua server để giới hạn tần suất và dùng chung cache.

use std::{
    collections::HashMap,
    sync::Mutex,
    time::{Duration, Instant},
};

use anyhow::Context;
use axum::{Json, extract::State, http::StatusCode};
use domain::geo::Circle;
use serde::{Deserialize, Serialize};
use tokio::sync::Semaphore;
use utoipa::{IntoParams, ToSchema};
use utoipa_axum::{router::OpenApiRouter, routes};

use crate::{
    error::{ApiError, Problem},
    http::{AppState, Query, RateLimit},
};

const CACHE_TTL: Duration = Duration::from_secs(24 * 60 * 60);
const CACHE_ENTRIES: usize = 2_000;
const MAX_PLACES: usize = 8;

pub fn routes(trust_proxy: bool) -> OpenApiRouter<AppState> {
    // Gõ tới đâu gợi ý tới đó nên cho phép nhanh hơn các endpoint đăng nhập.
    let limit = RateLimit { trust_proxy, burst: 40, refill: Duration::from_millis(500) };
    limit.apply(OpenApiRouter::new().routes(routes!(search_places)).routes(routes!(reverse_place)))
}

#[derive(Clone, Serialize, ToSchema)]
pub struct Place {
    /// Tên sân hoặc tên đường; có thể trùng `address`.
    name: String,
    address: Option<String>,
    /// Phường/xã, dùng cho trường `district` khi tạo kèo.
    area: Option<String>,
    /// Tỉnh/thành.
    city: Option<String>,
    latitude: f64,
    longitude: f64,
}

pub struct Places {
    http: reqwest::Client,
    base_url: String,
    cache: Mutex<HashMap<String, (Instant, Vec<Place>)>>,
    /// Photon là dịch vụ công cộng miễn phí: cả server chỉ gọi vài request cùng lúc.
    slots: Semaphore,
}

impl Places {
    pub fn new(base_url: &str) -> anyhow::Result<Self> {
        let http = reqwest::Client::builder()
            .user_agent("sports-listings/1.0")
            .timeout(Duration::from_secs(6))
            // Không để dịch vụ ngoài dẫn server tới địa chỉ nội bộ.
            .redirect(reqwest::redirect::Policy::none())
            .build()
            .context("không tạo được HTTP client")?;
        Ok(Self {
            http,
            base_url: base_url.trim_end_matches('/').to_owned(),
            cache: Mutex::default(),
            slots: Semaphore::new(4),
        })
    }

    async fn fetch(&self, path: &str, query: &[(&str, &str)]) -> Result<Vec<Place>, ApiError> {
        let key = format!("{path} {query:?}");
        if let Some(places) = self.cached(&key) {
            return Ok(places);
        }
        let places = self.call(path, query).await.map_err(|error| {
            // Bỏ URL khỏi log vì nó chứa nội dung người dùng tìm.
            tracing::warn!(error = %error.without_url(), "dịch vụ địa điểm lỗi");
            ApiError::new(
                StatusCode::SERVICE_UNAVAILABLE,
                "PLACES_UNAVAILABLE",
                "Chưa tìm được địa điểm lúc này. Bạn có thể thả ghim trên bản đồ.",
            )
        })?;
        self.remember(key, &places);
        Ok(places)
    }

    async fn call(&self, path: &str, query: &[(&str, &str)]) -> reqwest::Result<Vec<Place>> {
        // Semaphore không bao giờ bị đóng nên lỗi ở đây chỉ có nghĩa là không giới hạn nữa.
        let _slot = self.slots.acquire().await.ok();
        let response = self
            .http
            .get(format!("{}{path}", self.base_url))
            .query(query)
            .send()
            .await?
            .error_for_status()?;
        let found: Collection = response.json().await?;
        Ok(found.features.into_iter().filter_map(Feature::into_place).take(MAX_PLACES).collect())
    }

    fn cached(&self, key: &str) -> Option<Vec<Place>> {
        let cache = self.cache.lock().unwrap_or_else(std::sync::PoisonError::into_inner);
        cache.get(key).filter(|(at, _)| at.elapsed() < CACHE_TTL).map(|(_, places)| places.clone())
    }

    fn remember(&self, key: String, places: &[Place]) {
        let mut cache = self.cache.lock().unwrap_or_else(std::sync::PoisonError::into_inner);
        if cache.len() >= CACHE_ENTRIES {
            cache.retain(|_, (at, _)| at.elapsed() < CACHE_TTL);
            if cache.len() >= CACHE_ENTRIES {
                cache.clear();
            }
        }
        cache.insert(key, (Instant::now(), places.to_vec()));
    }
}

#[derive(Deserialize)]
struct Collection {
    features: Vec<Feature>,
}

#[derive(Deserialize)]
struct Feature {
    properties: Properties,
    geometry: Geometry,
}

#[derive(Deserialize)]
struct Geometry {
    /// GeoJSON: kinh độ trước, vĩ độ sau.
    coordinates: [f64; 2],
}

#[derive(Deserialize)]
struct Properties {
    name: Option<String>,
    housenumber: Option<String>,
    street: Option<String>,
    locality: Option<String>,
    /// Trong dữ liệu Việt Nam đây là phường/xã.
    district: Option<String>,
    city: Option<String>,
    state: Option<String>,
    countrycode: Option<String>,
    osm_value: Option<String>,
}

impl Feature {
    fn into_place(self) -> Option<Place> {
        let found = self.properties;
        let [longitude, latitude] = self.geometry.coordinates;
        let is_noise = found.osm_value.as_deref() == Some("bus_stop");
        if found.countrycode.as_deref() != Some("VN") || is_noise {
            return None;
        }
        let address = found.street.map(|street| match found.housenumber {
            Some(number) => format!("{number} {street}"),
            None => street,
        });
        let area = found.district.or(found.locality);
        let city = found.state.or(found.city).map(|city| province_name(&city));
        let name = found.name.or_else(|| address.clone()).or_else(|| area.clone())?;
        Some(Place { name, address, area, city, latitude, longitude })
    }
}

/// OpenStreetMap khi ghi "Thành phố Hà Nội", khi ghi "Hà Nội"; đưa về một cách viết.
fn province_name(raw: &str) -> String {
    let name = raw.trim_start_matches("Thành phố ").trim_start_matches("Tỉnh ");
    if name == "Hồ Chí Minh" { "TP. Hồ Chí Minh".into() } else { name.to_owned() }
}

#[derive(Deserialize, IntoParams)]
#[into_params(parameter_in = Query)]
pub struct PlaceQuery {
    /// Từ 2 đến 100 ký tự.
    q: String,
}

#[derive(Deserialize, IntoParams)]
#[into_params(parameter_in = Query)]
pub struct Position {
    lat: f64,
    lng: f64,
}

/// Gợi ý địa điểm ở Việt Nam theo tên. Dữ liệu thiếu nhiều sân nên danh sách rỗng là bình thường.
#[utoipa::path(get, path = "/", tag = "places", params(PlaceQuery),
    responses((status = 200, body = Vec<Place>), (status = 422, body = Problem),
              (status = 429, body = Problem), (status = 503, body = Problem)))]
async fn search_places(
    State(state): State<AppState>,
    Query(query): Query<PlaceQuery>,
) -> Result<Json<Vec<Place>>, ApiError> {
    let text = query.q.trim().to_lowercase();
    if !(2..=100).contains(&text.chars().count()) || text.contains(char::is_control) {
        return Err(ApiError::field("q", "Hãy nhập từ 2 đến 100 ký tự."));
    }
    let query = [("q", text.as_str()), ("limit", "12"), ("bbox", "102,8,110,23.5")];
    Ok(Json(state.places.fetch("/api/", &query).await?))
}

/// Địa chỉ gần điểm vừa thả ghim nhất; `null` khi không có gì gần đó.
#[utoipa::path(get, path = "/reverse", tag = "places", params(Position),
    responses((status = 200, body = Option<Place>), (status = 422, body = Problem),
              (status = 429, body = Problem), (status = 503, body = Problem)))]
async fn reverse_place(
    State(state): State<AppState>,
    Query(at): Query<Position>,
) -> Result<Json<Option<Place>>, ApiError> {
    Circle { latitude: at.lat, longitude: at.lng, radius_meters: 1_000 }.validate(1_000)?;
    // Bốn chữ số thập phân là khoảng 11 mét: đủ cho địa chỉ và để cache dùng lại được.
    let (lat, lon) = (format!("{:.4}", at.lat), format!("{:.4}", at.lng));
    let found = state.places.fetch("/reverse", &[("lat", &lat), ("lon", &lon)]).await?;
    // Trả về đúng điểm người dùng chọn, không phải tọa độ của địa chỉ gần đó.
    let place = found.into_iter().next();
    Ok(Json(place.map(|place| Place { latitude: at.lat, longitude: at.lng, ..place })))
}
