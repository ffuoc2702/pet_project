ALTER TABLE listings
    -- NULL là nữ trả như phí chung.
    ADD fee_female_vnd integer CHECK (fee_female_vnd >= 0),
    ADD fee_type       text NOT NULL DEFAULT 'fixed' CHECK (fee_type IN ('fixed', 'split')),
    ADD gender         text NOT NULL DEFAULT 'any' CHECK (gender IN ('any', 'male', 'female')),
    ADD ball_note      text CHECK (char_length(ball_note) <= 60),
    ADD court_booked   boolean NOT NULL DEFAULT false;

DROP FUNCTION matching_listings;
-- Một nơi duy nhất định nghĩa bộ lọc kèo, để danh sách và tổng số luôn khớp nhau.
-- Tham số NULL nghĩa là bỏ qua điều kiện đó.
CREATE FUNCTION matching_listings(
    by_id uuid, by_host uuid, by_player uuid, by_sport text, by_format text, by_text text,
    starts_from timestamptz, starts_to timestamptz, by_level smallint, by_gender text,
    near_lat double precision, near_lng double precision, near_meters integer, open_only boolean
) RETURNS SETOF uuid LANGUAGE sql STABLE AS $$
    SELECT l.id FROM listings l JOIN sport_formats f ON f.code = l.format_code
    WHERE (by_id IS NULL OR l.id = by_id)
      AND (by_host IS NULL OR l.host_id = by_host)
      AND (by_player IS NULL OR EXISTS (
              SELECT 1 FROM join_requests r WHERE r.listing_id = l.id AND r.player_id = by_player))
      AND (by_sport IS NULL OR f.sport_code = by_sport)
      AND (by_format IS NULL OR l.format_code = by_format)
      AND (by_text IS NULL OR strpos(
              lower(concat_ws(' ', l.title, l.venue_name, l.district, l.city)), lower(by_text)) > 0)
      AND (starts_from IS NULL OR l.starts_at >= starts_from)
      AND (starts_to IS NULL OR l.starts_at < starts_to)
      AND (by_level IS NULL OR by_level BETWEEN l.level_min AND l.level_max)
      -- Người chơi nam hợp với kèo tìm nam lẫn kèo không phân biệt.
      AND (by_gender IS NULL OR by_gender = 'any' OR l.gender IN ('any', by_gender))
      AND (near_meters IS NULL OR ST_DWithin(
              l.location, ST_SetSRID(ST_MakePoint(near_lng, near_lat), 4326)::geography, near_meters))
      AND (NOT open_only OR (l.status = 'open' AND l.accepted < l.slots AND l.cutoff > now()))
$$;

-- Khoảng cấu hình rộng hơn dự kiến ban đầu.
ALTER TABLE settings
    DROP CONSTRAINT settings_max_active_watches_check,
    ADD CONSTRAINT settings_max_active_watches_check CHECK (max_active_watches BETWEEN 0 AND 1000),
    DROP CONSTRAINT settings_max_watch_window_days_check,
    ADD CONSTRAINT settings_max_watch_window_days_check CHECK (max_watch_window_days BETWEEN 1 AND 365);
