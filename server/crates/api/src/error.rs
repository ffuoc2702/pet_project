use std::collections::BTreeMap;

use axum::{
    Json,
    extract::rejection::{JsonRejection, PathRejection, QueryRejection},
    http::{HeaderValue, StatusCode, header},
    response::{IntoResponse, Response},
};
use domain::{Violation, account::AccountError, listing::ListingError, watch::WatchError};
use serde::Serialize;
use utoipa::ToSchema;

/// Thân lỗi theo RFC 9457. Client rẽ nhánh theo `code`, hiển thị `detail`.
#[derive(Debug, Serialize, ToSchema)]
pub struct Problem {
    pub status: u16,
    pub code: &'static str,
    pub detail: String,
    /// Lỗi theo từng trường của form.
    #[serde(skip_serializing_if = "BTreeMap::is_empty")]
    pub errors: BTreeMap<&'static str, String>,
}

#[derive(Debug)]
pub enum ApiError {
    Problem(Problem),
    /// Chi tiết chỉ vào log, không bao giờ ra client.
    Internal(anyhow::Error),
}

impl ApiError {
    pub fn new(status: StatusCode, code: &'static str, detail: impl Into<String>) -> Self {
        Self::Problem(Problem {
            status: status.as_u16(),
            code,
            detail: detail.into(),
            errors: BTreeMap::new(),
        })
    }

    pub fn unauthorized() -> Self {
        Self::new(StatusCode::UNAUTHORIZED, "UNAUTHORIZED", "Bạn cần đăng nhập để tiếp tục.")
    }

    fn bad_request(status: StatusCode) -> Self {
        if status == StatusCode::PAYLOAD_TOO_LARGE {
            return Self::new(status, "PAYLOAD_TOO_LARGE", "Nội dung gửi lên quá lớn.");
        }
        Self::new(status, "BAD_REQUEST", "Dữ liệu gửi lên không đúng định dạng.")
    }

    pub fn rate_limited() -> Self {
        Self::new(
            StatusCode::TOO_MANY_REQUESTS,
            "RATE_LIMITED",
            "Bạn thao tác quá nhanh. Vui lòng chờ một lát rồi thử lại.",
        )
    }

    pub fn not_found(detail: &'static str) -> Self {
        Self::new(StatusCode::NOT_FOUND, "NOT_FOUND", detail)
    }

    pub fn field(field: &'static str, message: &'static str) -> Self {
        vec![Violation { field, message }].into()
    }
}

impl IntoResponse for ApiError {
    fn into_response(self) -> Response {
        let problem = match self {
            Self::Problem(problem) => problem,
            Self::Internal(error) => {
                tracing::error!(error = ?error, "lỗi hệ thống");
                Problem {
                    status: 500,
                    code: "INTERNAL",
                    detail: "Hệ thống gặp sự cố. Vui lòng thử lại sau.".into(),
                    errors: BTreeMap::new(),
                }
            }
        };
        let status =
            StatusCode::from_u16(problem.status).unwrap_or(StatusCode::INTERNAL_SERVER_ERROR);
        let mut response = (status, Json(problem)).into_response();
        response
            .headers_mut()
            .insert(header::CONTENT_TYPE, HeaderValue::from_static("application/problem+json"));
        response
    }
}

impl From<Vec<Violation>> for ApiError {
    fn from(violations: Vec<Violation>) -> Self {
        Self::Problem(Problem {
            status: 422,
            code: "VALIDATION",
            detail: "Vui lòng kiểm tra lại thông tin đã nhập.".into(),
            errors: violations.into_iter().map(|v| (v.field, v.message.to_owned())).collect(),
        })
    }
}

impl From<ListingError> for ApiError {
    fn from(error: ListingError) -> Self {
        let status = match error {
            // Người dùng sửa được ngay trong form nên trả về như lỗi của ô lý do.
            ListingError::ReasonRequired => {
                return Self::field("reason", "Hãy cho chủ kèo biết lý do.");
            }
            ListingError::NotHost => StatusCode::FORBIDDEN,
            _ => StatusCode::CONFLICT,
        };
        Self::new(status, error.code(), error.to_string())
    }
}

impl From<WatchError> for ApiError {
    fn from(error: WatchError) -> Self {
        Self::new(StatusCode::CONFLICT, error.code(), error.to_string())
    }
}

impl From<AccountError> for ApiError {
    fn from(error: AccountError) -> Self {
        Self::new(StatusCode::CONFLICT, error.code(), error.to_string())
    }
}

impl From<sqlx::Error> for ApiError {
    fn from(error: sqlx::Error) -> Self {
        // Chữ chứa ký tự NUL (22021) hoặc ngày ngoài khoảng của PostgreSQL (22007, 22008) là lỗi của
        // dữ liệu gửi lên. Bắt ở đây để mọi trường, kể cả trường thêm sau này, đều được bảo vệ.
        let code = error.as_database_error().and_then(|error| error.code());
        if matches!(code.as_deref(), Some("22021" | "22007" | "22008")) {
            return Self::bad_request(StatusCode::BAD_REQUEST);
        }
        Self::Internal(error.into())
    }
}

impl From<anyhow::Error> for ApiError {
    fn from(error: anyhow::Error) -> Self {
        Self::Internal(error)
    }
}

macro_rules! bad_request_from {
    ($($rejection:ty),+) => {$(
        impl From<$rejection> for ApiError {
            fn from(rejection: $rejection) -> Self {
                Self::bad_request(rejection.status())
            }
        }
    )+};
}
bad_request_from!(JsonRejection, PathRejection, QueryRejection);
