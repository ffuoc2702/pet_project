-- Hết hạn được tính từ to_date nên không có trạng thái riêng. Ngày tính theo giờ Việt Nam, gồm cả ngày cuối.
CREATE TABLE watches (
    id            uuid PRIMARY KEY DEFAULT uuidv7(),
    user_id       uuid NOT NULL REFERENCES users ON DELETE CASCADE,
    sport_code    text NOT NULL REFERENCES sports,
    format_code   text REFERENCES sport_formats,
    place_name    text CHECK (char_length(place_name) <= 100),
    latitude      double precision NOT NULL,
    longitude     double precision NOT NULL,
    location      geography(Point, 4326) NOT NULL
                  GENERATED ALWAYS AS (ST_SetSRID(ST_MakePoint(longitude, latitude), 4326)::geography) STORED,
    radius_meters integer NOT NULL CHECK (radius_meters > 0),
    from_date     date NOT NULL,
    to_date       date NOT NULL,
    send_email    boolean NOT NULL DEFAULT false,
    is_paused     boolean NOT NULL DEFAULT false,
    created_at    timestamptz NOT NULL DEFAULT now(),
    CHECK (from_date <= to_date)
);
CREATE INDEX watches_owner ON watches (user_id, created_at DESC);
CREATE INDEX watches_running ON watches (to_date) WHERE NOT is_paused;

-- Mỗi người chỉ được báo một lần về một kèo, kể cả khi sửa, xóa hay tạo lại theo dõi.
CREATE TABLE watch_deliveries (
    user_id    uuid NOT NULL REFERENCES users ON DELETE CASCADE,
    listing_id uuid NOT NULL REFERENCES listings ON DELETE CASCADE,
    created_at timestamptz NOT NULL DEFAULT now(),
    PRIMARY KEY (user_id, listing_id)
);

CREATE FUNCTION vietnam_today() RETURNS date LANGUAGE sql STABLE AS $$
    SELECT (now() AT TIME ZONE 'Asia/Ho_Chi_Minh')::date
$$;

-- Kèo cần báo mà chưa báo. Nhiều theo dõi cùng khớp gộp thành một dòng cho mỗi người và kèo.
CREATE FUNCTION watch_matches(by_user uuid)
RETURNS TABLE (user_id uuid, listing_id uuid, wants_email boolean, meters integer)
LANGUAGE sql STABLE AS $$
    SELECT w.user_id, l.id, bool_or(w.send_email), min(round(ST_Distance(l.location, w.location)))::integer
    FROM watches w
    JOIN users watcher ON watcher.id = w.user_id AND watcher.suspended_at IS NULL
    JOIN listings l ON ST_DWithin(l.location, w.location, w.radius_meters)
    JOIN sport_formats f ON f.code = l.format_code AND f.sport_code = w.sport_code
    JOIN users host ON host.id = l.host_id AND host.suspended_at IS NULL
    WHERE (by_user IS NULL OR w.user_id = by_user)
      AND NOT w.is_paused AND w.to_date >= vietnam_today()
      AND (w.format_code IS NULL OR w.format_code = l.format_code)
      AND l.status = 'open' AND l.accepted < l.slots AND l.cutoff > now()
      AND l.starts_at >= w.from_date::timestamp AT TIME ZONE 'Asia/Ho_Chi_Minh'
      AND l.starts_at < (w.to_date + 1)::timestamp AT TIME ZONE 'Asia/Ho_Chi_Minh'
      AND l.host_id <> w.user_id
      AND NOT EXISTS (SELECT 1 FROM watch_deliveries d
                      WHERE d.user_id = w.user_id AND d.listing_id = l.id)
      AND NOT EXISTS (SELECT 1 FROM join_requests r
                      WHERE r.listing_id = l.id AND r.player_id = w.user_id
                        AND r.status IN ('pending', 'accepted'))
    GROUP BY w.user_id, l.id
$$;
