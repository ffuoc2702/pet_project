//! Kèo: một buổi chơi cần thêm người. Chủ kèo duyệt từng người xin vào.

use chrono::{DateTime, Duration, Utc};
use thiserror::Error;
use uuid::Uuid;

use crate::{Checker, Violation, length_in};

const MAX_DAYS_AHEAD: i64 = 60;

/// Dữ liệu chủ kèo nhập, chưa kiểm tra.
#[derive(Debug, Clone)]
pub struct Draft {
    pub title: String,
    pub note: Option<String>,
    pub contact: String,
    pub venue_name: String,
    pub district: String,
    pub city: String,
    pub starts_at: DateTime<Utc>,
    pub duration_minutes: i32,
    /// 1 = mới chơi, 2 = trung bình, 3 = khá trở lên.
    pub level_min: i16,
    pub level_max: i16,
    pub slots: i32,
    pub fee_vnd: i32,
}

impl Draft {
    /// Chuẩn hóa khoảng trắng rồi kiểm tra toàn bộ trường.
    pub fn validate(mut self, now: DateTime<Utc>) -> Result<Self, Vec<Violation>> {
        for text in [
            &mut self.title,
            &mut self.contact,
            &mut self.venue_name,
            &mut self.district,
            &mut self.city,
        ] {
            *text = text.trim().to_owned();
        }
        self.note = self.note.map(|note| note.trim().to_owned()).filter(|note| !note.is_empty());

        let mut check = Checker::default();
        check.require(length_in(&self.title, 5..=80), "title", "Tiêu đề cần từ 5 đến 80 ký tự.");
        check.require(
            self.note.as_deref().is_none_or(|note| length_in(note, 1..=500)),
            "note",
            "Ghi chú tối đa 500 ký tự.",
        );
        check.require(
            length_in(&self.contact, 3..=100),
            "contact",
            "Cách liên hệ cần từ 3 đến 100 ký tự.",
        );
        check.require(
            length_in(&self.venue_name, 2..=100),
            "venueName",
            "Tên sân cần từ 2 đến 100 ký tự.",
        );
        check.require(
            length_in(&self.district, 2..=60),
            "district",
            "Khu vực cần từ 2 đến 60 ký tự.",
        );
        check.require(length_in(&self.city, 2..=60), "city", "Tỉnh/thành cần từ 2 đến 60 ký tự.");
        check.require(
            self.starts_at > now && self.starts_at <= now + Duration::days(MAX_DAYS_AHEAD),
            "startsAt",
            "Giờ chơi phải ở tương lai, trong vòng 60 ngày tới.",
        );
        check.require(
            (30..=480).contains(&self.duration_minutes),
            "durationMinutes",
            "Thời lượng cần từ 30 phút đến 8 giờ.",
        );
        check.require(
            1 <= self.level_min && self.level_min <= self.level_max && self.level_max <= 3,
            "levelMin",
            "Khoảng trình độ chưa hợp lệ.",
        );
        check.require(
            (1..=30).contains(&self.slots),
            "slots",
            "Số người cần thêm phải từ 1 đến 30.",
        );
        check.require(
            (0..=5_000_000).contains(&self.fee_vnd),
            "feeVnd",
            "Chi phí phải từ 0 đến 5.000.000đ.",
        );
        check.finish(self)
    }
}

#[derive(Debug, Clone, Copy, PartialEq, Eq, Error)]
pub enum ListingError {
    #[error("Chỉ chủ kèo mới làm được việc này.")]
    NotHost,
    #[error("Bạn là chủ kèo này rồi.")]
    HostCannotJoin,
    #[error("Kèo đã bị hủy.")]
    Cancelled,
    #[error("Kèo đã bắt đầu hoặc đã kết thúc.")]
    Started,
    #[error("Kèo đã đủ người.")]
    Full,
    #[error("Yêu cầu này đã được xử lý.")]
    AlreadyDecided,
}

impl ListingError {
    pub fn code(self) -> &'static str {
        match self {
            Self::NotHost => "NOT_HOST",
            Self::HostCannotJoin => "HOST_CANNOT_JOIN",
            Self::Cancelled => "LISTING_CANCELLED",
            Self::Started => "LISTING_STARTED",
            Self::Full => "LISTING_FULL",
            Self::AlreadyDecided => "REQUEST_ALREADY_DECIDED",
        }
    }
}

/// Phần trạng thái của kèo mà các quy tắc cần tới.
#[derive(Debug, Clone)]
pub struct Listing {
    pub host_id: Uuid,
    pub starts_at: DateTime<Utc>,
    pub slots: i32,
    pub accepted: i32,
    pub cancelled: bool,
}

#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum RequestStatus {
    Pending,
    Accepted,
    Rejected,
    Withdrawn,
}

impl RequestStatus {
    pub fn as_str(self) -> &'static str {
        match self {
            Self::Pending => "pending",
            Self::Accepted => "accepted",
            Self::Rejected => "rejected",
            Self::Withdrawn => "withdrawn",
        }
    }

    pub fn parse(raw: &str) -> Option<Self> {
        [Self::Pending, Self::Accepted, Self::Rejected, Self::Withdrawn]
            .into_iter()
            .find(|status| status.as_str() == raw)
    }
}

impl Listing {
    fn ensure_upcoming(&self, now: DateTime<Utc>) -> Result<(), ListingError> {
        if self.cancelled {
            return Err(ListingError::Cancelled);
        }
        if self.starts_at <= now {
            return Err(ListingError::Started);
        }
        Ok(())
    }

    fn ensure_host(&self, actor: Uuid) -> Result<(), ListingError> {
        if self.host_id == actor { Ok(()) } else { Err(ListingError::NotHost) }
    }

    fn ensure_open_slot(&self) -> Result<(), ListingError> {
        if self.accepted < self.slots { Ok(()) } else { Err(ListingError::Full) }
    }

    pub fn request(&self, player: Uuid, now: DateTime<Utc>) -> Result<(), ListingError> {
        if self.host_id == player {
            return Err(ListingError::HostCannotJoin);
        }
        self.ensure_upcoming(now)?;
        self.ensure_open_slot()
    }

    pub fn accept(
        &mut self,
        actor: Uuid,
        request: RequestStatus,
        now: DateTime<Utc>,
    ) -> Result<RequestStatus, ListingError> {
        self.ensure_host(actor)?;
        self.ensure_upcoming(now)?;
        if request != RequestStatus::Pending {
            return Err(ListingError::AlreadyDecided);
        }
        self.ensure_open_slot()?;
        self.accepted += 1;
        Ok(RequestStatus::Accepted)
    }

    pub fn reject(
        &self,
        actor: Uuid,
        request: RequestStatus,
        now: DateTime<Utc>,
    ) -> Result<RequestStatus, ListingError> {
        self.ensure_host(actor)?;
        self.ensure_upcoming(now)?;
        if request != RequestStatus::Pending {
            return Err(ListingError::AlreadyDecided);
        }
        Ok(RequestStatus::Rejected)
    }

    /// Người chơi rút lui; nếu đã được nhận thì trả lại chỗ trống.
    pub fn withdraw(
        &mut self,
        request: RequestStatus,
        now: DateTime<Utc>,
    ) -> Result<RequestStatus, ListingError> {
        self.ensure_upcoming(now)?;
        match request {
            RequestStatus::Pending => {}
            RequestStatus::Accepted => self.accepted -= 1,
            _ => return Err(ListingError::AlreadyDecided),
        }
        Ok(RequestStatus::Withdrawn)
    }

    pub fn cancel(&mut self, actor: Uuid, now: DateTime<Utc>) -> Result<(), ListingError> {
        self.ensure_host(actor)?;
        self.ensure_upcoming(now)?;
        self.cancelled = true;
        Ok(())
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    const HOST: Uuid = Uuid::from_u128(1);
    const PLAYER: Uuid = Uuid::from_u128(2);

    fn now() -> DateTime<Utc> {
        DateTime::from_timestamp(1_800_000_000, 0).unwrap()
    }

    fn listing() -> Listing {
        Listing {
            host_id: HOST,
            starts_at: now() + Duration::hours(3),
            slots: 1,
            accepted: 0,
            cancelled: false,
        }
    }

    fn draft() -> Draft {
        Draft {
            title: "  Thiếu 2 người sân 5 ".into(),
            note: Some("   ".into()),
            contact: "Zalo An".into(),
            venue_name: "Sân Tao Đàn".into(),
            district: "Quận 1".into(),
            city: "TP. Hồ Chí Minh".into(),
            starts_at: now() + Duration::days(1),
            duration_minutes: 90,
            level_min: 1,
            level_max: 2,
            slots: 2,
            fee_vnd: 60_000,
        }
    }

    #[test]
    fn draft_is_trimmed_and_blank_note_dropped() {
        let valid = draft().validate(now()).unwrap();
        assert_eq!(valid.title, "Thiếu 2 người sân 5");
        assert_eq!(valid.note, None);
    }

    #[test]
    fn draft_rejects_past_start_and_inverted_levels() {
        let mut bad = draft();
        bad.starts_at = now();
        bad.level_min = 3;
        let fields: Vec<_> = bad.validate(now()).unwrap_err().iter().map(|v| v.field).collect();
        assert_eq!(fields, ["startsAt", "levelMin"]);
    }

    #[test]
    fn last_slot_can_only_be_taken_once() {
        let mut game = listing();
        assert_eq!(game.accept(HOST, RequestStatus::Pending, now()), Ok(RequestStatus::Accepted));
        assert_eq!(game.accept(HOST, RequestStatus::Pending, now()), Err(ListingError::Full));
        assert_eq!(game.request(PLAYER, now()), Err(ListingError::Full));
    }

    #[test]
    fn withdrawing_after_acceptance_frees_the_slot() {
        let mut game = listing();
        game.accept(HOST, RequestStatus::Pending, now()).unwrap();
        game.withdraw(RequestStatus::Accepted, now()).unwrap();
        assert_eq!(game.accepted, 0);
        assert!(game.request(PLAYER, now()).is_ok());
    }

    #[test]
    fn only_host_decides_and_host_cannot_join() {
        let mut game = listing();
        assert_eq!(game.accept(PLAYER, RequestStatus::Pending, now()), Err(ListingError::NotHost));
        assert_eq!(game.cancel(PLAYER, now()), Err(ListingError::NotHost));
        assert_eq!(game.request(HOST, now()), Err(ListingError::HostCannotJoin));
    }

    #[test]
    fn decided_requests_are_final() {
        let mut game = listing();
        for status in [RequestStatus::Rejected, RequestStatus::Withdrawn] {
            assert_eq!(game.accept(HOST, status, now()), Err(ListingError::AlreadyDecided));
            assert_eq!(game.withdraw(status, now()), Err(ListingError::AlreadyDecided));
        }
    }

    #[test]
    fn nothing_changes_after_start_or_cancellation() {
        let mut started = listing();
        started.starts_at = now();
        assert_eq!(started.request(PLAYER, now()), Err(ListingError::Started));
        assert_eq!(started.cancel(HOST, now()), Err(ListingError::Started));

        let mut cancelled = listing();
        cancelled.cancel(HOST, now()).unwrap();
        assert_eq!(cancelled.request(PLAYER, now()), Err(ListingError::Cancelled));
    }
}
