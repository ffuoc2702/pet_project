//! Theo dõi: lưu tiêu chí tìm kèo để được báo khi có kèo khớp.

use chrono::{DateTime, Days, NaiveDate, Utc};
use thiserror::Error;

use crate::{Checker, VIETNAM, Violation, check_line, geo::Circle};

pub struct Limits {
    pub max_active: i32,
    pub max_radius_meters: i32,
    pub max_window_days: i32,
}

#[derive(Debug, Clone)]
pub struct Draft {
    pub place_name: Option<String>,
    pub area: Circle,
    /// Ngày theo giờ Việt Nam, gồm trọn cả hai đầu.
    pub from_date: NaiveDate,
    pub to_date: NaiveDate,
}

impl Draft {
    pub fn validate(mut self, now: DateTime<Utc>, limits: &Limits) -> Result<Self, Vec<Violation>> {
        self.place_name =
            self.place_name.map(|name| name.trim().to_owned()).filter(|name| !name.is_empty());
        let today = vietnam_date(now);
        let last_day = today + Days::new(limits.max_window_days.unsigned_abs().into());

        let mut check = Checker::default();
        self.area.check(&mut check, limits.max_radius_meters);
        if let Some(name) = &self.place_name {
            check_line(&mut check, name, 1..=100, "placeName", "Tên địa điểm tối đa 100 ký tự.");
        }
        if self.to_date < today {
            check.require(false, "toDate", "Ngày cuối phải từ hôm nay trở đi.");
        } else if self.to_date > last_day {
            check.require(false, "toDate", "Ngày cuối quá xa so với hôm nay.");
        } else {
            check.require(
                self.from_date <= self.to_date,
                "toDate",
                "Ngày cuối không được trước ngày đầu.",
            );
        }
        check.finish(self)
    }
}

#[derive(Debug, Clone, Copy, PartialEq, Eq, Error)]
pub enum WatchError {
    #[error("Bạn đang bật {0} theo dõi. Hãy tạm dừng hoặc xóa bớt.")]
    TooMany(i32),
    #[error("Theo dõi này đã hết hạn. Hãy đổi ngày trước khi bật lại.")]
    Expired,
}

impl WatchError {
    pub fn code(self) -> &'static str {
        match self {
            Self::TooMany(_) => "WATCH_LIMIT",
            Self::Expired => "WATCH_EXPIRED",
        }
    }
}

pub fn is_expired(to_date: NaiveDate, now: DateTime<Utc>) -> bool {
    to_date < vietnam_date(now)
}

/// `active` là số theo dõi khác đang bật và chưa hết hạn.
pub fn ensure_may_activate(active: i64, limits: &Limits) -> Result<(), WatchError> {
    if active < limits.max_active.into() {
        Ok(())
    } else {
        Err(WatchError::TooMany(limits.max_active))
    }
}

fn vietnam_date(now: DateTime<Utc>) -> NaiveDate {
    now.with_timezone(&VIETNAM).date_naive()
}

#[cfg(test)]
mod tests {
    use super::*;

    const LIMITS: Limits = Limits { max_active: 2, max_radius_meters: 50_000, max_window_days: 30 };

    fn date(text: &str) -> NaiveDate {
        text.parse().unwrap()
    }

    /// 00:30 ngày 25/12 ở Việt Nam, khi UTC vẫn là ngày 24.
    fn now() -> DateTime<Utc> {
        "2026-12-24T17:30:00Z".parse().unwrap()
    }

    fn check(from_date: &str, to_date: &str) -> bool {
        let area = Circle { latitude: 10.77, longitude: 106.7, radius_meters: 5_000 };
        let draft =
            Draft { place_name: None, area, from_date: date(from_date), to_date: date(to_date) };
        draft.validate(now(), &LIMITS).is_ok()
    }

    #[test]
    fn dates_follow_the_vietnam_calendar() {
        assert!(check("2026-12-25", "2026-12-25"));
        assert!(!check("2026-12-24", "2026-12-24"));
        assert!(check("2026-12-25", "2027-01-24"));
        assert!(!check("2026-12-25", "2027-01-25"));
        assert!(!check("2026-12-27", "2026-12-26"));
        assert!(is_expired(date("2026-12-24"), now()));
        assert!(!is_expired(date("2026-12-25"), now()));
    }

    #[test]
    fn active_watches_are_limited() {
        assert_eq!(ensure_may_activate(1, &LIMITS), Ok(()));
        assert_eq!(ensure_may_activate(2, &LIMITS), Err(WatchError::TooMany(2)));
    }
}
