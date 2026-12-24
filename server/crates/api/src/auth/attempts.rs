//! Chặn dò mật khẩu theo cặp (email, mạng của người gọi). Không khóa cả tài khoản, vì như thế người lạ
//! chỉ cần gõ sai vài lần là chủ tài khoản không vào được.

use std::{
    collections::HashMap,
    net::IpAddr,
    sync::{Mutex, PoisonError},
    time::{Duration, Instant},
};

use domain::account::Email;

const BURST: u32 = 5;
const REFILL: Duration = Duration::from_secs(3 * 60);
const SWEEP_AT: usize = 10_000;

type Key = (Email, IpAddr);

#[derive(Default)]
pub struct Attempts(Mutex<HashMap<Key, Instant>>);

impl Attempts {
    /// Trừ một lượt **trước** khi so mật khẩu, để nhiều request song song không cùng lọt.
    pub fn take(&self, key: &Key) -> bool {
        self.take_at(key, Instant::now())
    }

    /// Đăng nhập đúng thì trả lại toàn bộ lượt.
    pub fn clear(&self, key: &Key) {
        self.0.lock().unwrap_or_else(PoisonError::into_inner).remove(key);
    }

    /// Mỗi khóa chỉ lưu thời điểm hồi đủ lượt; mỗi lần thử đẩy nó xa thêm một `REFILL`.
    fn take_at(&self, key: &Key, now: Instant) -> bool {
        let mut full_at = self.0.lock().unwrap_or_else(PoisonError::into_inner);
        if full_at.len() >= SWEEP_AT {
            full_at.retain(|_, at| *at > now);
        }
        let next = full_at.get(key).copied().unwrap_or(now).max(now) + REFILL;
        let allowed = next <= now + REFILL * BURST;
        if allowed {
            full_at.insert(key.clone(), next);
        }
        allowed
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn five_tries_then_one_every_three_minutes_per_network() {
        let attempts = Attempts::default();
        let key = |ip: u8| (Email::parse("an@x.vn").unwrap(), IpAddr::from([10, 0, 0, ip]));
        let start = Instant::now();
        let tries: Vec<_> = (0..6).map(|_| attempts.take_at(&key(1), start)).collect();
        assert_eq!(tries, [true, true, true, true, true, false]);
        assert!(attempts.take_at(&key(2), start));
        assert!(attempts.take_at(&key(1), start + REFILL));
        assert!(!attempts.take_at(&key(1), start + REFILL));
        attempts.clear(&key(1));
        assert!(attempts.take_at(&key(1), start));
    }
}
