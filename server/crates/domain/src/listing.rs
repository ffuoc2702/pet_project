//! Kèo: một buổi chơi cần thêm người. Chủ kèo duyệt từng người xin vào rồi xác nhận trận.
//!
//! open → matched (đủ chỗ) → confirmed → completed; cancelled và expired là kết thúc.

use chrono::{DateTime, Duration, Utc};
use thiserror::Error;
use uuid::Uuid;

use crate::{Checker, Violation, check_line, geo, text_in};

const MAX_DAYS_AHEAD: i64 = 60;
/// Nhắc chủ kèo xác nhận trước hạn bấy lâu.
pub const HOST_REMINDER_LEAD: Duration = Duration::hours(2);
const MAX_FEE_VND: i32 = 5_000_000;
/// Kèo chưa kết thúc mà một người được có cùng lúc.
const MAX_ACTIVE_LISTINGS: i64 = 10;
/// Kèo một người được đăng trong 24 giờ, tính cả kèo đã hủy: mỗi kèo mới có thể gửi thông báo tới người
/// theo dõi, nên hủy rồi đăng lại không được là đường để dội tin.
const MAX_LISTINGS_PER_DAY: i64 = 20;
/// Số lần một người được xin vào cùng một kèo, tính cả đã rút và bị từ chối.
const MAX_REQUESTS_PER_LISTING: i64 = 3;
const MAX_LEVEL: i16 = 5;

/// Dữ liệu chủ kèo nhập, chưa kiểm tra.
#[derive(Debug, Clone, PartialEq)]
pub struct Draft {
    pub title: String,
    pub note: Option<String>,
    pub contact: String,
    pub venue_name: String,
    pub district: String,
    pub city: String,
    pub latitude: f64,
    pub longitude: f64,
    pub starts_at: DateTime<Utc>,
    /// Hạn chót nhận người và rút lui tự do.
    pub cutoff: DateTime<Utc>,
    pub duration_minutes: i32,
    /// 1 = mới chơi, 2 = trung bình yếu, 3 = trung bình, 4 = trung bình khá, 5 = khá trở lên.
    pub level_min: i16,
    pub level_max: i16,
    pub slots: i32,
    pub fee_vnd: i32,
    /// `None` là nữ trả như phí chung.
    pub fee_female_vnd: Option<i32>,
    /// Loại cầu hoặc bóng.
    pub ball_note: Option<String>,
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
        for text in [&mut self.note, &mut self.ball_note] {
            *text = text.take().map(|t| t.trim().to_owned()).filter(|t| !t.is_empty());
        }

        let mut check = Checker::default();
        check_line(&mut check, &self.title, 5..=80, "title", "Tiêu đề cần từ 5 đến 80 ký tự.");
        // Hai trường này nằm trong thông báo và email gửi tới người lạ.
        let no_link = "Không được chứa đường dẫn. Hãy để đường dẫn trong ghi chú.";
        check.require(!has_link(&self.title), "title", no_link);
        check.require(!has_link(&self.venue_name), "venueName", no_link);
        check.require(
            self.note.as_deref().is_none_or(|note| text_in(note, 1..=500)),
            "note",
            "Ghi chú tối đa 500 ký tự.",
        );
        check_line(
            &mut check,
            &self.contact,
            3..=100,
            "contact",
            "Cách liên hệ cần từ 3 đến 100 ký tự.",
        );
        check_line(
            &mut check,
            &self.venue_name,
            2..=100,
            "venueName",
            "Tên sân cần từ 2 đến 100 ký tự.",
        );
        check_line(
            &mut check,
            &self.district,
            2..=60,
            "district",
            "Khu vực cần từ 2 đến 60 ký tự.",
        );
        check_line(&mut check, &self.city, 2..=60, "city", "Tỉnh/thành cần từ 2 đến 60 ký tự.");
        geo::check_position(&mut check, self.latitude, self.longitude);
        check.require(
            self.starts_at > now && self.starts_at <= now + Duration::days(MAX_DAYS_AHEAD),
            "startsAt",
            "Giờ chơi phải ở tương lai, trong vòng 60 ngày tới.",
        );
        check.require(self.cutoff > now, "cutoff", "Hạn nhận người phải ở tương lai.");
        check.require(
            self.cutoff <= self.starts_at,
            "cutoff",
            "Hạn nhận người phải trước hoặc đúng giờ chơi.",
        );
        check.require(
            (15..=480).contains(&self.duration_minutes),
            "durationMinutes",
            "Thời lượng cần từ 15 phút đến 8 giờ.",
        );
        check.require(
            1 <= self.level_min && self.level_min <= self.level_max && self.level_max <= MAX_LEVEL,
            "levelMin",
            "Khoảng trình độ chưa hợp lệ.",
        );
        check.require(
            (1..=30).contains(&self.slots),
            "slots",
            "Số người cần thêm phải từ 1 đến 30.",
        );
        check.require(
            (0..=MAX_FEE_VND).contains(&self.fee_vnd),
            "feeVnd",
            "Chi phí phải từ 0 đến 5.000.000đ.",
        );
        check.require(
            self.fee_female_vnd.is_none_or(|fee| (0..=MAX_FEE_VND).contains(&fee)),
            "feeFemaleVnd",
            "Chi phí phải từ 0 đến 5.000.000đ.",
        );
        if let Some(ball_note) = &self.ball_note {
            let message = "Loại cầu hoặc bóng tối đa 60 ký tự.";
            check_line(&mut check, ball_note, 1..=60, "ballNote", message);
        }
        check.finish(self)
    }
}

fn has_link(text: &str) -> bool {
    let text = text.to_lowercase();
    text.contains("://") || text.contains("www.")
}

/// `active` là số kèo chưa kết thúc, `last_day` là số kèo đã đăng trong 24 giờ qua kể cả đã hủy.
pub fn ensure_may_create(active: i64, last_day: i64) -> Result<(), ListingError> {
    if last_day >= MAX_LISTINGS_PER_DAY {
        return Err(ListingError::TooManyToday);
    }
    if active >= MAX_ACTIVE_LISTINGS {
        return Err(ListingError::TooManyListings);
    }
    Ok(())
}

/// Lý do hủy hoặc báo không tới: người khác sẽ đọc nên không được để trống.
pub fn validate_reason(raw: &str) -> Result<String, Vec<Violation>> {
    let reason = raw.trim();
    let mut check = Checker::default();
    check.require(text_in(reason, 3..=300), "reason", "Hãy nêu lý do, từ 3 đến 300 ký tự.");
    check.finish(reason.to_owned())
}

#[derive(Debug, Clone, Copy, PartialEq, Eq, Error)]
pub enum ListingError {
    #[error("Chỉ chủ kèo mới làm được việc này.")]
    NotHost,
    #[error("Bạn là chủ kèo này rồi.")]
    HostCannotJoin,
    #[error("Kèo này đang tạm ngừng nhận người.")]
    Paused,
    #[error("Kèo đã bị hủy.")]
    Cancelled,
    #[error("Kèo đã hết hạn.")]
    Expired,
    #[error("Kèo đã bắt đầu hoặc đã kết thúc.")]
    Started,
    #[error("Trận đã được xác nhận.")]
    Confirmed,
    #[error("Kèo đã đủ người.")]
    Full,
    #[error("Kèo chưa đủ người. Bạn có thể chốt với số người hiện có.")]
    NotFull,
    #[error("Chưa có ai được nhận nên chưa chốt được.")]
    NoPlayers,
    #[error("Kèo đã có người được nhận nên không sửa được nữa.")]
    HasPlayers,
    #[error("Chỉ trận đã xác nhận mới hoàn tất được.")]
    NotConfirmed,
    #[error("Trận chưa kết thúc.")]
    NotFinished,
    #[error("Yêu cầu này đã được xử lý.")]
    AlreadyDecided,
    #[error("Bạn đang có 10 kèo chưa kết thúc. Hãy hoàn tất hoặc hủy bớt trước khi đăng thêm.")]
    TooManyListings,
    #[error("Bạn đã đăng 20 kèo trong 24 giờ qua, tính cả kèo đã hủy. Hãy thử lại sau.")]
    TooManyToday,
    #[error("Bạn đã xin vào kèo này 3 lần nên không gửi thêm được nữa.")]
    TooManyRequests,
    #[error("Đã qua hạn rút, hãy cho chủ kèo biết lý do bạn không tới được.")]
    ReasonRequired,
}

impl ListingError {
    pub fn code(self) -> &'static str {
        match self {
            Self::NotHost => "NOT_HOST",
            Self::HostCannotJoin => "HOST_CANNOT_JOIN",
            Self::Paused => "LISTING_PAUSED",
            Self::Cancelled => "LISTING_CANCELLED",
            Self::Expired => "LISTING_EXPIRED",
            Self::Started => "LISTING_STARTED",
            Self::Confirmed => "LISTING_CONFIRMED",
            Self::Full => "LISTING_FULL",
            Self::NotFull => "LISTING_NOT_FULL",
            Self::NoPlayers => "NO_PLAYERS",
            Self::HasPlayers => "LISTING_HAS_PLAYERS",
            Self::NotConfirmed => "LISTING_NOT_CONFIRMED",
            Self::NotFinished => "MATCH_NOT_FINISHED",
            Self::AlreadyDecided => "REQUEST_ALREADY_DECIDED",
            Self::TooManyListings => "LISTING_LIMIT",
            Self::TooManyToday => "LISTING_DAILY_LIMIT",
            Self::TooManyRequests => "REQUEST_LIMIT",
            Self::ReasonRequired => "REASON_REQUIRED",
        }
    }
}

/// Enum lưu dưới dạng chữ trong database.
macro_rules! text_enum {
    ($(#[$meta:meta])* $name:ident { $($variant:ident = $text:literal),+ $(,)? }) => {
        $(#[$meta])*
        #[derive(Debug, Clone, Copy, PartialEq, Eq)]
        pub enum $name { $($variant),+ }

        impl $name {
            pub fn as_str(self) -> &'static str {
                match self { $(Self::$variant => $text),+ }
            }

            pub fn parse(raw: &str) -> Option<Self> {
                match raw { $($text => Some(Self::$variant),)+ _ => None }
            }
        }
    };
}

text_enum!(ListingStatus {
    Open = "open",
    Matched = "matched",
    Confirmed = "confirmed",
    Completed = "completed",
    Cancelled = "cancelled",
    Expired = "expired",
});

text_enum!(RequestStatus {
    Pending = "pending",
    Accepted = "accepted",
    Rejected = "rejected",
    Withdrawn = "withdrawn",
    Cancelled = "cancelled",
    Expired = "expired",
});

impl ListingStatus {}

/// Phần trạng thái của kèo mà các quy tắc cần tới.
#[derive(Debug, Clone)]
pub struct Listing {
    pub host_id: Uuid,
    /// Tài khoản chủ kèo đang bị quản trị khóa.
    pub host_suspended: bool,
    pub status: ListingStatus,
    pub starts_at: DateTime<Utc>,
    pub cutoff: DateTime<Utc>,
    pub duration_minutes: i32,
    pub slots: i32,
    pub accepted: i32,
}

#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum Withdrawal {
    /// Chưa giữ chỗ, hoặc trả chỗ đúng hạn.
    Free,
    /// Báo không tới sau hạn: chỗ bỏ trống, kèo không tuyển lại.
    Late,
}

#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum HostReminder {
    /// Đã nhận vài người, sắp tới hạn chót.
    StillOpen,
    /// Đủ người mà chưa xác nhận, sắp tới giờ chơi.
    Unconfirmed,
}

impl Listing {
    /// Trạng thái đúng tại `now`, không đợi worker ghi `expired`.
    pub fn status_at(&self, now: DateTime<Utc>) -> ListingStatus {
        match self.status {
            ListingStatus::Open if self.cutoff <= now => ListingStatus::Expired,
            ListingStatus::Matched if self.starts_at <= now => ListingStatus::Expired,
            status => status,
        }
    }

    fn ensure_host(&self, actor: Uuid) -> Result<(), ListingError> {
        if self.host_id == actor { Ok(()) } else { Err(ListingError::NotHost) }
    }

    /// Kèo chưa kết thúc và chưa tới giờ chơi.
    fn ensure_upcoming(&self, now: DateTime<Utc>) -> Result<ListingStatus, ListingError> {
        match self.status_at(now) {
            ListingStatus::Cancelled => Err(ListingError::Cancelled),
            ListingStatus::Expired => Err(ListingError::Expired),
            ListingStatus::Completed => Err(ListingError::Started),
            _ if self.starts_at <= now => Err(ListingError::Started),
            status => Ok(status),
        }
    }

    fn ensure_open(&self, now: DateTime<Utc>) -> Result<(), ListingError> {
        match self.ensure_upcoming(now)? {
            ListingStatus::Open => Ok(()),
            ListingStatus::Confirmed => Err(ListingError::Confirmed),
            _ => Err(ListingError::Full),
        }
    }

    pub fn request(
        &self,
        player: Uuid,
        earlier_requests: i64,
        now: DateTime<Utc>,
    ) -> Result<(), ListingError> {
        if self.host_id == player {
            return Err(ListingError::HostCannotJoin);
        }
        self.ensure_open(now)?;
        if self.host_suspended {
            return Err(ListingError::Paused);
        }
        if earlier_requests >= MAX_REQUESTS_PER_LISTING {
            return Err(ListingError::TooManyRequests);
        }
        Ok(())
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
        self.ensure_open(now)?;
        self.accepted += 1;
        if self.accepted == self.slots {
            self.status = ListingStatus::Matched;
        }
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

    /// Người đã được nhận rút trước hạn thì kèo mở lại; sau hạn hoặc sau khi xác nhận phải nêu lý do.
    pub fn withdraw(
        &mut self,
        request: RequestStatus,
        has_reason: bool,
        now: DateTime<Utc>,
    ) -> Result<Withdrawal, ListingError> {
        let status = self.ensure_upcoming(now)?;
        match request {
            RequestStatus::Pending => Ok(Withdrawal::Free),
            RequestStatus::Accepted if status != ListingStatus::Confirmed && self.cutoff > now => {
                self.accepted -= 1;
                self.status = ListingStatus::Open;
                Ok(Withdrawal::Free)
            }
            RequestStatus::Accepted if !has_reason => Err(ListingError::ReasonRequired),
            RequestStatus::Accepted => {
                self.accepted -= 1;
                Ok(Withdrawal::Late)
            }
            _ => Err(ListingError::AlreadyDecided),
        }
    }

    /// `close_remaining`: chơi luôn với số người đã nhận, bỏ các chỗ còn trống.
    pub fn confirm(
        &mut self,
        actor: Uuid,
        close_remaining: bool,
        now: DateTime<Utc>,
    ) -> Result<(), ListingError> {
        self.ensure_host(actor)?;
        if self.ensure_upcoming(now)? == ListingStatus::Confirmed {
            return Err(ListingError::Confirmed);
        }
        if self.accepted < self.slots {
            if !close_remaining {
                return Err(ListingError::NotFull);
            }
            if self.accepted == 0 {
                return Err(ListingError::NoPlayers);
            }
            self.slots = self.accepted;
        }
        self.status = ListingStatus::Confirmed;
        Ok(())
    }

    pub fn cancel(&mut self, actor: Uuid, now: DateTime<Utc>) -> Result<(), ListingError> {
        self.ensure_host(actor)?;
        self.ensure_upcoming(now)?;
        self.status = ListingStatus::Cancelled;
        Ok(())
    }

    /// Quản trị hủy được cả trận đã xác nhận và đang diễn ra.
    pub fn cancel_as_admin(&mut self, now: DateTime<Utc>) -> Result<(), ListingError> {
        match self.status_at(now) {
            ListingStatus::Cancelled => return Err(ListingError::Cancelled),
            ListingStatus::Expired => return Err(ListingError::Expired),
            ListingStatus::Completed => return Err(ListingError::Started),
            ListingStatus::Open | ListingStatus::Matched | ListingStatus::Confirmed => {}
        }
        self.status = ListingStatus::Cancelled;
        Ok(())
    }

    pub fn complete(&mut self, actor: Uuid, now: DateTime<Utc>) -> Result<(), ListingError> {
        self.ensure_host(actor)?;
        match self.status_at(now) {
            ListingStatus::Confirmed => {}
            ListingStatus::Cancelled => return Err(ListingError::Cancelled),
            ListingStatus::Expired => return Err(ListingError::Expired),
            _ => return Err(ListingError::NotConfirmed),
        }
        if now < self.ends_at() {
            return Err(ListingError::NotFinished);
        }
        self.status = ListingStatus::Completed;
        Ok(())
    }

    pub fn ensure_editable(&self, actor: Uuid, now: DateTime<Utc>) -> Result<(), ListingError> {
        self.ensure_host(actor)?;
        self.ensure_upcoming(now)?;
        if self.accepted > 0 {
            return Err(ListingError::HasPlayers);
        }
        self.ensure_open(now)
    }

    fn ends_at(&self) -> DateTime<Utc> {
        self.starts_at + Duration::minutes(self.duration_minutes.into())
    }

    /// Chưa nhận ai thì không có gì để chốt nên không nhắc.
    pub fn host_reminder(&self, now: DateTime<Utc>) -> Option<HostReminder> {
        let (reminder, deadline) = match self.status_at(now) {
            ListingStatus::Open => (HostReminder::StillOpen, self.cutoff),
            ListingStatus::Matched => (HostReminder::Unconfirmed, self.starts_at),
            _ => return None,
        };
        (self.accepted > 0 && deadline - HOST_REMINDER_LEAD <= now).then_some(reminder)
    }

    pub fn players_reminder_due(&self, now: DateTime<Utc>, lead: Duration) -> bool {
        self.status == ListingStatus::Confirmed
            && now < self.starts_at
            && self.starts_at - lead <= now
    }

    pub fn finish_reminder_due(&self, now: DateTime<Utc>) -> bool {
        self.status == ListingStatus::Confirmed && self.ends_at() <= now
    }

    /// Ghi nhận việc hết hạn. `false` nghĩa là không có gì thay đổi.
    pub fn expire(&mut self, now: DateTime<Utc>) -> bool {
        let status = self.status_at(now);
        let changed = status != self.status;
        self.status = status;
        changed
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

    /// Giờ chơi sau 3 tiếng, hạn chót sau 2 tiếng.
    fn listing(slots: i32) -> Listing {
        Listing {
            host_id: HOST,
            host_suspended: false,
            status: ListingStatus::Open,
            starts_at: now() + Duration::hours(3),
            cutoff: now() + Duration::hours(2),
            duration_minutes: 60,
            slots,
            accepted: 0,
        }
    }

    fn after(hours: i64) -> DateTime<Utc> {
        now() + Duration::hours(hours)
    }

    fn accept(game: &mut Listing) {
        game.accept(HOST, RequestStatus::Pending, now()).unwrap();
    }

    fn draft() -> Draft {
        Draft {
            title: "  Thiếu 2 người sân 5 ".into(),
            note: Some("   ".into()),
            contact: "Zalo An".into(),
            venue_name: "Sân Tao Đàn".into(),
            district: "Quận 1".into(),
            city: "TP. Hồ Chí Minh".into(),
            latitude: 10.7752,
            longitude: 106.6948,
            starts_at: now() + Duration::days(1),
            cutoff: now() + Duration::days(1),
            duration_minutes: 90,
            level_min: 1,
            level_max: 5,
            slots: 2,
            fee_vnd: 60_000,
            fee_female_vnd: Some(50_000),
            ball_note: None,
        }
    }

    #[test]
    fn draft_is_trimmed_and_blank_note_dropped() {
        let valid = draft().validate(now()).unwrap();
        assert_eq!(valid.title, "Thiếu 2 người sân 5");
        assert_eq!(valid.note, None);
    }

    #[test]
    fn draft_rejects_bad_times_levels_and_position() {
        let mut bad = draft();
        bad.starts_at = now();
        bad.level_min = 6;
        bad.latitude = 48.8;
        let fields: Vec<_> = bad.validate(now()).unwrap_err().iter().map(|v| v.field).collect();
        assert_eq!(fields, ["latitude", "startsAt", "cutoff", "levelMin"]);
    }

    #[test]
    fn cutoff_may_equal_start_but_not_pass_it() {
        let mut late = draft();
        late.cutoff += Duration::seconds(1);
        assert_eq!(late.validate(now()).unwrap_err()[0].field, "cutoff");
    }

    #[test]
    fn last_slot_can_only_be_taken_once_and_closes_the_listing() {
        let mut game = listing(1);
        accept(&mut game);
        assert_eq!(game.status, ListingStatus::Matched);
        assert_eq!(game.accept(HOST, RequestStatus::Pending, now()), Err(ListingError::Full));
        assert_eq!(game.request(PLAYER, 0, now()), Err(ListingError::Full));
    }

    #[test]
    fn withdrawing_before_cutoff_reopens_the_slot() {
        let mut game = listing(1);
        accept(&mut game);
        assert_eq!(game.withdraw(RequestStatus::Accepted, false, now()), Ok(Withdrawal::Free));
        assert_eq!((game.accepted, game.status), (0, ListingStatus::Open));
        assert!(game.request(PLAYER, 0, now()).is_ok());
    }

    #[test]
    fn late_withdrawal_needs_a_reason_and_keeps_the_status() {
        let mut matched = listing(1);
        accept(&mut matched);
        let mut confirmed = matched.clone();
        confirmed.confirm(HOST, false, now()).unwrap();

        for (mut game, at) in [(matched, after(2)), (confirmed, now())] {
            let before = game.status;
            let accepted = RequestStatus::Accepted;
            assert_eq!(game.withdraw(accepted, false, at), Err(ListingError::ReasonRequired));
            assert_eq!(game.withdraw(accepted, true, at), Ok(Withdrawal::Late));
            assert_eq!((game.accepted, game.status), (0, before));
            assert!(game.request(PLAYER, 0, at).is_err());
        }
    }

    #[test]
    fn confirming_needs_every_slot_unless_the_host_closes_the_rest() {
        let mut game = listing(3);
        assert_eq!(game.confirm(HOST, true, now()), Err(ListingError::NoPlayers));
        accept(&mut game);
        assert_eq!(game.confirm(HOST, false, now()), Err(ListingError::NotFull));
        assert_eq!(game.confirm(PLAYER, true, now()), Err(ListingError::NotHost));
        game.confirm(HOST, true, now()).unwrap();
        assert_eq!((game.slots, game.status), (1, ListingStatus::Confirmed));
        assert_eq!(game.confirm(HOST, false, now()), Err(ListingError::Confirmed));
    }

    #[test]
    fn host_can_close_a_matched_listing_after_a_late_withdrawal() {
        let mut game = listing(2);
        accept(&mut game);
        accept(&mut game);
        game.withdraw(RequestStatus::Accepted, true, after(2)).unwrap();
        assert_eq!(game.confirm(HOST, false, after(2)), Err(ListingError::NotFull));
        assert!(game.confirm(HOST, true, after(2)).is_ok());
    }

    #[test]
    fn completion_waits_for_the_match_to_end() {
        let mut game = listing(1);
        accept(&mut game);
        assert_eq!(game.complete(HOST, now()), Err(ListingError::NotConfirmed));
        game.confirm(HOST, false, now()).unwrap();
        assert_eq!(game.complete(HOST, after(3)), Err(ListingError::NotFinished));
        game.complete(HOST, after(4)).unwrap();
        assert_eq!(game.status, ListingStatus::Completed);
    }

    #[test]
    fn open_expires_at_cutoff_and_matched_at_start() {
        let mut open = listing(2);
        accept(&mut open);
        assert!(!open.expire(now()));
        assert_eq!(open.request(PLAYER, 0, after(2)), Err(ListingError::Expired));
        assert_eq!(open.confirm(HOST, true, after(2)), Err(ListingError::Expired));
        assert!(open.expire(after(2)));
        assert!(!open.expire(after(2)));

        let mut matched = listing(1);
        accept(&mut matched);
        assert!(!matched.expire(after(2)));
        assert_eq!(matched.confirm(HOST, false, after(3)), Err(ListingError::Expired));
        assert!(matched.expire(after(3)));

        let mut confirmed = listing(1);
        accept(&mut confirmed);
        confirmed.confirm(HOST, false, now()).unwrap();
        assert!(!confirmed.expire(after(9)));
    }

    #[test]
    fn host_is_reminded_only_with_someone_to_confirm() {
        let mut game = listing(2);
        game.cutoff = after(3);
        assert_eq!(game.host_reminder(after(1)), None);
        accept(&mut game);
        assert_eq!(game.host_reminder(now()), None);
        assert_eq!(game.host_reminder(after(1)), Some(HostReminder::StillOpen));
        accept(&mut game);
        assert_eq!(game.host_reminder(after(1)), Some(HostReminder::Unconfirmed));
        assert_eq!(game.host_reminder(after(3)), None);
        game.confirm(HOST, false, now()).unwrap();
        assert_eq!(game.host_reminder(after(1)), None);
    }

    #[test]
    fn match_reminders_follow_the_clock_and_need_confirmation() {
        let hour = Duration::hours(1);
        let mut game = listing(1);
        accept(&mut game);
        assert!(!game.players_reminder_due(after(2), hour));
        game.confirm(HOST, false, now()).unwrap();
        let due = [1, 2, 3].map(|hours| game.players_reminder_due(after(hours), hour));
        assert_eq!(due, [false, true, false]);
        assert_eq!([3, 4].map(|hours| game.finish_reminder_due(after(hours))), [false, true]);
        game.complete(HOST, after(4)).unwrap();
        assert!(!game.finish_reminder_due(after(5)));
    }

    #[test]
    fn only_host_decides_and_host_cannot_join() {
        let mut game = listing(1);
        assert_eq!(game.accept(PLAYER, RequestStatus::Pending, now()), Err(ListingError::NotHost));
        assert_eq!(game.cancel(PLAYER, now()), Err(ListingError::NotHost));
        assert_eq!(game.ensure_editable(PLAYER, now()), Err(ListingError::NotHost));
        assert_eq!(game.request(HOST, 0, now()), Err(ListingError::HostCannotJoin));
    }

    #[test]
    fn listings_and_repeated_requests_are_limited() {
        assert!(ensure_may_create(9, 19).is_ok());
        assert_eq!(ensure_may_create(10, 10), Err(ListingError::TooManyListings));
        assert_eq!(ensure_may_create(0, 20), Err(ListingError::TooManyToday));
        let game = listing(1);
        assert!(game.request(PLAYER, 2, now()).is_ok());
        assert_eq!(game.request(PLAYER, 3, now()), Err(ListingError::TooManyRequests));
    }

    #[test]
    fn links_are_only_allowed_in_the_note() {
        for link in ["https://xau.example", "HTTP://XAU.EXAMPLE", "WwW.xau.example"] {
            let text = format!("Vào {link} nhé");
            let mut draft = draft();
            draft.note = Some(text.clone());
            assert!(draft.clone().validate(now()).is_ok());
            draft.title = text.clone();
            draft.venue_name = text;
            let errors = draft.validate(now()).unwrap_err();
            let fields: Vec<_> = errors.iter().map(|error| error.field).collect();
            assert_eq!(fields, ["title", "venueName"], "{link}");
        }
    }

    #[test]
    fn single_line_fields_reject_hidden_characters() {
        let title = |title: &str| {
            let mut draft = draft();
            draft.title = title.into();
            draft.validate(now()).is_ok()
        };
        assert!(title("Đá bóng 🤾\u{200d}♀️ tối nay"));
        for bad in
            ["Đá bóng\nBcc: x", "Đá \u{202e}gnób tối", "Đá bóng\u{200b} tối", "a\u{200d}b đá bóng"]
        {
            assert!(!title(bad), "{bad:?}");
        }
    }

    #[test]
    fn admin_can_cancel_a_running_match_but_not_a_finished_one() {
        let mut game = listing(1);
        accept(&mut game);
        game.confirm(HOST, false, now()).unwrap();
        let mut completed = game.clone();
        completed.complete(HOST, after(4)).unwrap();
        assert_eq!(completed.cancel_as_admin(after(4)), Err(ListingError::Started));
        assert!(game.cancel_as_admin(after(3)).is_ok());
        assert_eq!(game.cancel_as_admin(after(3)), Err(ListingError::Cancelled));
    }

    #[test]
    fn suspended_host_gets_no_new_requests() {
        let mut game = listing(1);
        game.host_suspended = true;
        assert_eq!(game.request(PLAYER, 0, now()), Err(ListingError::Paused));
    }

    #[test]
    fn listing_is_editable_only_before_anyone_is_accepted() {
        let mut game = listing(2);
        assert!(game.ensure_editable(HOST, now()).is_ok());
        accept(&mut game);
        assert_eq!(game.ensure_editable(HOST, now()), Err(ListingError::HasPlayers));
    }

    #[test]
    fn decided_requests_are_final() {
        let mut game = listing(1);
        for status in [
            RequestStatus::Rejected,
            RequestStatus::Withdrawn,
            RequestStatus::Cancelled,
            RequestStatus::Expired,
        ] {
            assert_eq!(game.accept(HOST, status, now()), Err(ListingError::AlreadyDecided));
            assert_eq!(game.withdraw(status, true, now()), Err(ListingError::AlreadyDecided));
        }
    }

    #[test]
    fn cancelling_is_final_and_impossible_after_start() {
        let mut game = listing(1);
        accept(&mut game);
        game.confirm(HOST, false, now()).unwrap();
        assert_eq!(game.clone().cancel(HOST, after(3)), Err(ListingError::Started));
        game.cancel(HOST, now()).unwrap();
        assert_eq!(game.cancel(HOST, now()), Err(ListingError::Cancelled));
        assert_eq!(game.request(PLAYER, 0, now()), Err(ListingError::Cancelled));
        assert_eq!(game.complete(HOST, after(9)), Err(ListingError::Cancelled));
    }
}
