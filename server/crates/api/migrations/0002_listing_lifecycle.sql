CREATE EXTENSION IF NOT EXISTS postgis;

-- Đúng một dòng: các giới hạn mà quản trị chỉnh được.
CREATE TABLE settings (
    only_row              boolean PRIMARY KEY DEFAULT true CHECK (only_row),
    max_radius_meters     integer NOT NULL DEFAULT 50000 CHECK (max_radius_meters BETWEEN 1000 AND 200000),
    max_active_watches    integer NOT NULL DEFAULT 20 CHECK (max_active_watches BETWEEN 0 AND 200),
    max_watch_window_days integer NOT NULL DEFAULT 30 CHECK (max_watch_window_days BETWEEN 1 AND 60),
    reminder_minutes      integer NOT NULL DEFAULT 60 CHECK (reminder_minutes BETWEEN 1 AND 10080),
    email_max_attempts    integer NOT NULL DEFAULT 6 CHECK (email_max_attempts BETWEEN 1 AND 20),
    updated_at            timestamptz NOT NULL DEFAULT now()
);
INSERT INTO settings DEFAULT VALUES;

-- team_id chưa có khóa ngoại: bảng đội được thêm ở migration sau.
ALTER TABLE listings
    ADD mode          text NOT NULL DEFAULT 'find_players' CHECK (mode IN ('find_players', 'find_opponent')),
    ADD team_id       uuid,
    ADD status        text NOT NULL DEFAULT 'open'
                      CHECK (status IN ('open', 'matched', 'confirmed', 'completed', 'cancelled', 'expired')),
    ADD cutoff        timestamptz,
    ADD latitude      double precision,
    ADD longitude     double precision,
    ADD cancel_reason text CHECK (char_length(cancel_reason) <= 300),
    ADD confirmed_at  timestamptz,
    ADD completed_at  timestamptz,
    DROP CONSTRAINT listings_duration_minutes_check,
    ADD CONSTRAINT listings_duration_minutes_check CHECK (duration_minutes BETWEEN 15 AND 480),
    DROP CONSTRAINT listings_check1;

-- Kèo cũ chỉ có chữ, nên lấy tạm tâm thành phố; mặc định là TP. Hồ Chí Minh.
-- Trình độ 3 mức cũ chuyển sang 5 mức. Kèo cũ không có bước xác nhận: đủ người và đã qua giờ là đã chơi.
UPDATE listings SET
    cutoff = starts_at,
    latitude = CASE WHEN city ILIKE '%hà nội%' THEN 21.0285 WHEN city ILIKE '%đà nẵng%' THEN 16.0544 ELSE 10.7769 END,
    longitude = CASE WHEN city ILIKE '%hà nội%' THEN 105.8542 WHEN city ILIKE '%đà nẵng%' THEN 108.2022 ELSE 106.7009 END,
    level_min = CASE level_min WHEN 1 THEN 1 WHEN 2 THEN 3 ELSE 4 END,
    level_max = CASE level_max WHEN 1 THEN 2 WHEN 2 THEN 3 ELSE 5 END,
    status = CASE
        WHEN cancelled_at IS NOT NULL THEN 'cancelled'
        WHEN accepted = slots AND starts_at <= now() THEN 'completed'
        WHEN accepted = slots THEN 'matched'
        WHEN starts_at <= now() THEN 'expired'
        ELSE 'open' END;

ALTER TABLE listings
    ALTER cutoff SET NOT NULL,
    ALTER latitude SET NOT NULL,
    ALTER longitude SET NOT NULL,
    ADD location geography(Point, 4326) NOT NULL
        GENERATED ALWAYS AS (ST_SetSRID(ST_MakePoint(longitude, latitude), 4326)::geography) STORED,
    ADD CONSTRAINT listings_levels CHECK (1 <= level_min AND level_min <= level_max AND level_max <= 5),
    ADD CONSTRAINT listings_cutoff CHECK (cutoff <= starts_at),
    ADD CONSTRAINT listings_coordinates CHECK (latitude BETWEEN -90 AND 90 AND longitude BETWEEN -180 AND 180),
    -- Chiều ngược lại không đúng: người báo không tới sau hạn chót để lại chỗ trống mà kèo vẫn giữ trạng thái.
    ADD CONSTRAINT listings_open_has_slot CHECK (status <> 'open' OR accepted < slots);

DROP INDEX listings_upcoming;
CREATE INDEX listings_upcoming ON listings (starts_at, id) WHERE status = 'open';
CREATE INDEX listings_unsettled ON listings (cutoff) WHERE status IN ('open', 'matched');
CREATE INDEX listings_location ON listings USING gist (location);

ALTER TABLE join_requests
    ADD team_id           uuid,
    ADD late_withdrawn_at timestamptz,
    ADD withdraw_reason   text CHECK (char_length(withdraw_reason) <= 300),
    DROP CONSTRAINT join_requests_status_check,
    ADD CONSTRAINT join_requests_status_check
        CHECK (status IN ('pending', 'accepted', 'rejected', 'withdrawn', 'cancelled', 'expired'));
UPDATE join_requests r SET status = l.status, decided_at = now()
    FROM listings l
    WHERE l.id = r.listing_id AND l.status IN ('cancelled', 'expired') AND r.status IN ('pending', 'accepted');
UPDATE join_requests r SET status = 'expired', decided_at = now()
    FROM listings l WHERE l.id = r.listing_id AND l.status = 'completed' AND r.status = 'pending';

DROP INDEX join_requests_one_live;
CREATE UNIQUE INDEX join_requests_one_live ON join_requests (listing_id, player_id)
    WHERE status IN ('pending', 'accepted');

-- Trạng thái hiệu lực tại thời điểm đọc: đúng cả khi worker chưa kịp ghi 'expired'.
-- Cùng quy tắc với `Listing::status_at` trong domain.
CREATE FUNCTION listing_status(status text, cutoff timestamptz, starts_at timestamptz)
RETURNS text LANGUAGE sql STABLE AS $$
    SELECT CASE WHEN (status = 'open' AND cutoff <= now()) OR (status = 'matched' AND starts_at <= now())
                THEN 'expired' ELSE status END
$$;
CREATE FUNCTION request_status(status text, effective_listing_status text)
RETURNS text LANGUAGE sql IMMUTABLE AS $$
    SELECT CASE WHEN effective_listing_status = 'expired' AND status IN ('pending', 'accepted')
                THEN 'expired' ELSE status END
$$;

DROP FUNCTION matching_listings;
-- Một nơi duy nhất định nghĩa bộ lọc kèo, để danh sách và tổng số luôn khớp nhau.
-- Tham số NULL nghĩa là bỏ qua điều kiện đó.
CREATE FUNCTION matching_listings(
    by_id uuid, by_host uuid, by_player uuid, by_sport text, by_format text, by_mode text, by_text text,
    starts_from timestamptz, starts_to timestamptz, by_level smallint,
    near_lat double precision, near_lng double precision, near_meters integer, open_only boolean
) RETURNS SETOF uuid LANGUAGE sql STABLE AS $$
    SELECT l.id FROM listings l JOIN sport_formats f ON f.code = l.format_code
    WHERE (by_id IS NULL OR l.id = by_id)
      AND (by_host IS NULL OR l.host_id = by_host)
      AND (by_player IS NULL OR EXISTS (
              SELECT 1 FROM join_requests r WHERE r.listing_id = l.id AND r.player_id = by_player))
      AND (by_sport IS NULL OR f.sport_code = by_sport)
      AND (by_format IS NULL OR l.format_code = by_format)
      AND (by_mode IS NULL OR l.mode = by_mode)
      AND (by_text IS NULL OR strpos(
              lower(concat_ws(' ', l.title, l.venue_name, l.district, l.city)), lower(by_text)) > 0)
      AND (starts_from IS NULL OR l.starts_at >= starts_from)
      AND (starts_to IS NULL OR l.starts_at < starts_to)
      AND (by_level IS NULL OR by_level BETWEEN l.level_min AND l.level_max)
      AND (near_meters IS NULL OR ST_DWithin(
              l.location, ST_SetSRID(ST_MakePoint(near_lng, near_lat), 4326)::geography, near_meters))
      AND (NOT open_only OR (l.status = 'open' AND l.accepted < l.slots AND l.cutoff > now()))
$$;
