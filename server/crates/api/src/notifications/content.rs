//! Lời văn của thông báo. Không bao giờ chứa cách liên hệ, email hay lời nhắn của người khác.

use chrono::{DateTime, Datelike, Utc};
use domain::VIETNAM;

pub struct Subject {
    pub title: String,
    pub venue_name: String,
    pub starts_at: DateTime<Utc>,
    pub cutoff: DateTime<Utc>,
    pub slots: i32,
    pub accepted: i32,
}

pub enum Notice<'a> {
    RequestReceived { player: &'a str },
    RequestWithdrawn { player: &'a str },
    PlayerLeft { player: &'a str },
    PlayerCannotCome { player: &'a str, reason: &'a str },
    RequestAccepted,
    RequestRejected,
    ListingFull,
    ListingEdited,
    MatchConfirmed,
    RequestClosed,
    ListingCancelled { reason: &'a str },
    CancelledByAdmin { reason: &'a str },
    MatchCompleted,
    ListingExpired,
    MatchReminder,
    ConfirmReminderOpen,
    ConfirmReminderMatched,
    FinishReminder,
}

pub struct Text {
    pub kind: &'static str,
    pub title: &'static str,
    pub body: String,
}

impl Notice<'_> {
    /// Việc gấp thì gửi thêm email.
    pub fn is_urgent(&self) -> bool {
        matches!(
            self,
            Self::MatchConfirmed
                | Self::ListingCancelled { .. }
                | Self::CancelledByAdmin { .. }
                | Self::PlayerCannotCome { .. }
                | Self::MatchReminder
                | Self::ConfirmReminderOpen
                | Self::ConfirmReminderMatched
        )
    }

    /// Lời nhắc hết giá trị khi kèo đổi trạng thái hoặc quá mốc này.
    pub fn relevance(&self, about: &Subject) -> Option<(&'static str, DateTime<Utc>)> {
        match self {
            Self::MatchReminder => Some(("confirmed", about.starts_at)),
            Self::ConfirmReminderOpen => Some(("open", about.cutoff)),
            Self::ConfirmReminderMatched => Some(("matched", about.starts_at)),
            _ => None,
        }
    }

    pub fn text(&self, about: &Subject) -> Text {
        let name = &about.title;
        let start = clock(about.starts_at);
        let (kind, title, body) = match self {
            Self::RequestReceived { player } => (
                "request_received",
                "Có người xin vào kèo",
                format!("{player} xin vào kèo \"{name}\"."),
            ),
            Self::RequestWithdrawn { player } => (
                "request_withdrawn",
                "Yêu cầu đã rút",
                format!("{player} đã rút yêu cầu vào kèo \"{name}\"."),
            ),
            Self::PlayerLeft { player } => (
                "player_left",
                "Có người rút khỏi kèo",
                format!(
                    "{player} đã rút khỏi kèo \"{name}\". Kèo đang trống {} chỗ.",
                    about.slots - about.accepted
                ),
            ),
            Self::PlayerCannotCome { player, reason } => (
                "player_cannot_come",
                "Có người báo không tới được",
                format!("{player} báo không tới được trận \"{name}\" lúc {start}. Lý do: {reason}"),
            ),
            Self::RequestAccepted => (
                "request_accepted",
                "Bạn đã có chỗ",
                format!("Bạn đã có chỗ trong kèo \"{name}\". Chờ chủ kèo xác nhận trận nhé."),
            ),
            Self::RequestRejected => (
                "request_rejected",
                "Yêu cầu không được nhận",
                format!("Chủ kèo không nhận yêu cầu của bạn vào kèo \"{name}\"."),
            ),
            Self::ListingFull => (
                "listing_full",
                "Kèo đã đủ người",
                format!("Kèo \"{name}\" đã đủ người. Hãy xác nhận trận trước {start}."),
            ),
            Self::ListingEdited => (
                "listing_edited",
                "Kèo vừa thay đổi",
                format!("Kèo \"{name}\" vừa thay đổi. Hãy xem lại giờ, sân và chi phí."),
            ),
            Self::MatchConfirmed => (
                "match_confirmed",
                "Trận đã được xác nhận",
                format!(
                    "Trận \"{name}\" đã được xác nhận: {start}, {}. Mở kèo để xem cách liên hệ.",
                    about.venue_name
                ),
            ),
            Self::RequestClosed => (
                "request_closed",
                "Kèo đã chốt",
                format!("Kèo \"{name}\" đã chốt đủ người nên yêu cầu của bạn được đóng."),
            ),
            Self::ListingCancelled { reason } => (
                "listing_cancelled",
                "Kèo đã bị hủy",
                format!("Kèo \"{name}\" lúc {start} đã bị hủy. Lý do: {reason}"),
            ),
            Self::CancelledByAdmin { reason } => (
                "cancelled_by_admin",
                "Quản trị viên đã hủy kèo",
                format!("Quản trị viên đã hủy kèo \"{name}\". Lý do: {reason}"),
            ),
            Self::MatchCompleted => (
                "match_completed",
                "Trận đã hoàn tất",
                format!("Trận \"{name}\" đã hoàn tất. Cảm ơn bạn đã tham gia."),
            ),
            Self::ListingExpired => (
                "listing_expired",
                "Kèo đã hết hạn",
                format!("Kèo \"{name}\" đã hết hạn vì chưa được xác nhận."),
            ),
            Self::MatchReminder => (
                "match_reminder",
                "Sắp tới giờ chơi",
                format!("Trận \"{name}\" bắt đầu lúc {start} tại {}.", about.venue_name),
            ),
            Self::ConfirmReminderOpen => (
                "confirm_reminder",
                "Kèo sắp hết hạn nhận người",
                format!(
                    "Kèo \"{name}\" có {taken}/{} người, hết hạn nhận lúc {}. \
                     Chốt với {taken} người hoặc chờ thêm.",
                    about.slots,
                    clock(about.cutoff),
                    taken = about.accepted,
                ),
            ),
            Self::ConfirmReminderMatched => (
                "confirm_reminder",
                "Kèo chưa được xác nhận",
                format!(
                    "Kèo \"{name}\" chưa được xác nhận và sẽ hết hạn lúc {start}. Hãy xác nhận trận."
                ),
            ),
            Self::FinishReminder => (
                "finish_reminder",
                "Trận đã xong chưa?",
                format!("Trận \"{name}\" đã xong chưa? Bấm hoàn tất."),
            ),
        };
        Text { kind, title, body }
    }
}

pub fn watch_match(sport: &str, name: &str, starts_at: DateTime<Utc>, meters: i32) -> Text {
    let (start, distance) = (clock(starts_at), distance(meters));
    Text {
        kind: "watch_match",
        title: "Có kèo hợp với bạn",
        body: format!("Có kèo {sport} hợp với bạn: \"{name}\", {start}, cách {distance}."),
    }
}

/// Ví dụ: `850 m`, `2,3 km`.
fn distance(meters: i32) -> String {
    if meters < 1_000 {
        return format!("{meters} m");
    }
    format!("{:.1} km", f64::from(meters) / 1_000.0).replace('.', ",")
}

/// Ví dụ: `19:00, Thứ Bảy 26/12`.
pub fn clock(at: DateTime<Utc>) -> String {
    let local = at.with_timezone(&VIETNAM);
    let weekday = ["Chủ Nhật", "Thứ Hai", "Thứ Ba", "Thứ Tư", "Thứ Năm", "Thứ Sáu", "Thứ Bảy"]
        [local.weekday().num_days_from_sunday() as usize];
    format!("{}, {weekday} {}", local.format("%H:%M"), local.format("%-d/%-m"))
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn distance_switches_to_kilometres() {
        assert_eq!([0, 999, 1_000, 2_349].map(distance), ["0 m", "999 m", "1,0 km", "2,3 km"]);
    }

    #[test]
    fn clock_uses_vietnam_time_and_weekday() {
        let at = |text: &str| clock(text.parse().unwrap());
        assert_eq!(at("2026-12-26T12:00:00Z"), "19:00, Thứ Bảy 26/12");
        assert_eq!(at("2027-01-02T17:05:00Z"), "00:05, Chủ Nhật 3/1");
    }
}
