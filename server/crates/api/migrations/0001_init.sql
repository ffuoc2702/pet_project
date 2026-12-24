CREATE TABLE users (
    id             uuid PRIMARY KEY DEFAULT uuidv7(),
    email          text NOT NULL UNIQUE CHECK (email = lower(email)),
    password_hash  text NOT NULL,
    display_name   text NOT NULL CHECK (char_length(display_name) BETWEEN 2 AND 50),
    email_verified boolean NOT NULL DEFAULT false,
    failed_logins  integer NOT NULL DEFAULT 0,
    locked_until   timestamptz,
    created_at     timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE email_codes (
    id         uuid PRIMARY KEY DEFAULT uuidv7(),
    user_id    uuid NOT NULL REFERENCES users ON DELETE CASCADE,
    purpose    text NOT NULL CHECK (purpose IN ('verify_email', 'reset_password')),
    code_mac   bytea NOT NULL,
    attempts   integer NOT NULL DEFAULT 0,
    expires_at timestamptz NOT NULL,
    used_at    timestamptz,
    created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX email_codes_latest ON email_codes (user_id, purpose, created_at DESC);

-- Mỗi lần refresh tạo một dòng mới cùng family. Token cũ bị dùng lại nghĩa là
-- nó đã lộ, khi đó cả family bị thu hồi.
CREATE TABLE refresh_tokens (
    token_hash bytea PRIMARY KEY,
    family_id  uuid NOT NULL,
    user_id    uuid NOT NULL REFERENCES users ON DELETE CASCADE,
    expires_at timestamptz NOT NULL,
    revoked_at timestamptz,
    created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX refresh_tokens_family ON refresh_tokens (family_id);
CREATE INDEX refresh_tokens_user ON refresh_tokens (user_id);

CREATE TABLE sports (
    code     text PRIMARY KEY,
    name     text NOT NULL UNIQUE,
    position smallint NOT NULL
);

CREATE TABLE sport_formats (
    code       text PRIMARY KEY,
    sport_code text NOT NULL REFERENCES sports,
    name       text NOT NULL,
    side_size  integer NOT NULL CHECK (side_size > 0),
    UNIQUE (sport_code, name)
);

CREATE TABLE listings (
    id               uuid PRIMARY KEY DEFAULT uuidv7(),
    host_id          uuid NOT NULL REFERENCES users,
    format_code      text NOT NULL REFERENCES sport_formats,
    title            text NOT NULL,
    note             text,
    contact          text NOT NULL,
    venue_name       text NOT NULL,
    district         text NOT NULL,
    city             text NOT NULL,
    starts_at        timestamptz NOT NULL,
    duration_minutes integer NOT NULL CHECK (duration_minutes BETWEEN 30 AND 480),
    level_min        smallint NOT NULL,
    level_max        smallint NOT NULL,
    slots            integer NOT NULL CHECK (slots BETWEEN 1 AND 30),
    accepted         integer NOT NULL DEFAULT 0,
    fee_vnd          integer NOT NULL CHECK (fee_vnd >= 0),
    cancelled_at     timestamptz,
    created_at       timestamptz NOT NULL DEFAULT now(),
    updated_at       timestamptz NOT NULL DEFAULT now(),
    CHECK (accepted BETWEEN 0 AND slots),
    CHECK (1 <= level_min AND level_min <= level_max AND level_max <= 3)
);
CREATE INDEX listings_upcoming ON listings (starts_at, id) WHERE cancelled_at IS NULL;
CREATE INDEX listings_host ON listings (host_id);

CREATE TABLE join_requests (
    id         uuid PRIMARY KEY DEFAULT uuidv7(),
    listing_id uuid NOT NULL REFERENCES listings ON DELETE CASCADE,
    player_id  uuid NOT NULL REFERENCES users,
    message    text CHECK (char_length(message) <= 300),
    status     text NOT NULL DEFAULT 'pending'
               CHECK (status IN ('pending', 'accepted', 'rejected', 'withdrawn')),
    created_at timestamptz NOT NULL DEFAULT now(),
    decided_at timestamptz
);
-- Rút lui thì xin lại được; đã bị từ chối thì không.
CREATE UNIQUE INDEX join_requests_one_live ON join_requests (listing_id, player_id)
    WHERE status <> 'withdrawn';
CREATE INDEX join_requests_player ON join_requests (player_id);

INSERT INTO sports (code, name, position) VALUES
    ('football',   'Bóng đá',    1),
    ('badminton',  'Cầu lông',   2),
    ('pickleball', 'Pickleball', 3),
    ('basketball', 'Bóng rổ',    4),
    ('tennis',     'Tennis',     5),
    ('volleyball', 'Bóng chuyền', 6);

INSERT INTO sport_formats (code, sport_code, name, side_size) VALUES
    ('football-5',         'football',   'Sân 5',  5),
    ('football-7',         'football',   'Sân 7',  7),
    ('football-11',        'football',   'Sân 11', 11),
    ('badminton-singles',  'badminton',  'Đơn',    1),
    ('badminton-doubles',  'badminton',  'Đôi',    2),
    ('pickleball-singles', 'pickleball', 'Đơn',    1),
    ('pickleball-doubles', 'pickleball', 'Đôi',    2),
    ('basketball-3',       'basketball', '3x3',    3),
    ('basketball-5',       'basketball', '5x5',    5),
    ('tennis-singles',     'tennis',     'Đơn',    1),
    ('tennis-doubles',     'tennis',     'Đôi',    2),
    ('volleyball-6',       'volleyball', '6 người', 6);

-- Một nơi duy nhất định nghĩa bộ lọc kèo, để danh sách và tổng số luôn khớp nhau.
-- Tham số NULL nghĩa là bỏ qua điều kiện đó.
CREATE FUNCTION matching_listings(
    by_id uuid, by_host uuid, by_player uuid, by_sport text, by_text text,
    starts_from timestamptz, starts_to timestamptz, by_level smallint, open_only boolean
) RETURNS SETOF uuid LANGUAGE sql STABLE AS $$
    SELECT l.id FROM listings l JOIN sport_formats f ON f.code = l.format_code
    WHERE (by_id IS NULL OR l.id = by_id)
      AND (by_host IS NULL OR l.host_id = by_host)
      AND (by_player IS NULL OR EXISTS (
              SELECT 1 FROM join_requests r WHERE r.listing_id = l.id AND r.player_id = by_player))
      AND (by_sport IS NULL OR f.sport_code = by_sport)
      AND (by_text IS NULL OR strpos(
              lower(concat_ws(' ', l.title, l.venue_name, l.district, l.city)), lower(by_text)) > 0)
      AND (starts_from IS NULL OR l.starts_at > starts_from)
      AND (starts_to IS NULL OR l.starts_at < starts_to)
      AND (by_level IS NULL OR by_level BETWEEN l.level_min AND l.level_max)
      AND (NOT open_only OR (l.cancelled_at IS NULL AND l.accepted < l.slots))
$$;
