use crate::{Checker, Violation};

/// Vùng tìm kiếm quanh một điểm.
#[derive(Debug, Clone, Copy, PartialEq)]
pub struct Circle {
    pub latitude: f64,
    pub longitude: f64,
    pub radius_meters: i32,
}

impl Circle {
    pub fn validate(self, max_radius_meters: i32) -> Result<Self, Vec<Violation>> {
        let mut check = Checker::default();
        self.check(&mut check, max_radius_meters);
        check.finish(self)
    }

    pub(crate) fn check(&self, check: &mut Checker, max_radius_meters: i32) {
        check_position(check, self.latitude, self.longitude);
        check.require(
            (1..=max_radius_meters).contains(&self.radius_meters),
            "radius",
            "Bán kính tìm kiếm nằm ngoài giới hạn cho phép.",
        );
    }
}

/// Khung phục vụ; cũng bắt được lỗi đảo vĩ độ với kinh độ.
pub(crate) fn check_position(check: &mut Checker, latitude: f64, longitude: f64) {
    check.require(
        (8.0..=23.5).contains(&latitude) && (102.0..=110.0).contains(&longitude),
        "latitude",
        "Hãy chọn vị trí sân trên bản đồ.",
    );
}

#[cfg(test)]
mod tests {
    use super::*;

    fn fields(latitude: f64, longitude: f64, radius_meters: i32) -> Vec<&'static str> {
        let circle = Circle { latitude, longitude, radius_meters };
        let result = circle.validate(50_000);
        result.err().unwrap_or_default().iter().map(|v| v.field).collect()
    }

    #[test]
    fn circle_must_be_in_the_service_area_and_within_the_radius_limit() {
        assert!(fields(10.77, 106.7, 1).is_empty());
        assert!(fields(10.77, 106.7, 50_000).is_empty());
        assert_eq!(fields(106.7, 10.77, 5_000), ["latitude"]);
        assert_eq!(fields(f64::NAN, 106.7, 5_000), ["latitude"]);
        assert_eq!(fields(10.77, 106.7, 50_001), ["radius"]);
        assert_eq!(fields(10.77, 106.7, 0), ["radius"]);
    }
}
