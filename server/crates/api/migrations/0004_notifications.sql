ALTER TABLE users ADD email_notifications boolean NOT NULL DEFAULT true;
ALTER TABLE settings ADD notification_days integer NOT NULL DEFAULT 90 CHECK (notification_days >= 1);

-- Dấu "đã nhắc" nằm trên kèo để việc dọn thông báo cũ không làm nhắc lại.
ALTER TABLE listings
    ADD host_reminded_at    timestamptz,
    ADD players_reminded_at timestamptz,
    ADD finish_reminded_at  timestamptz;
CREATE INDEX listings_running ON listings (starts_at) WHERE status = 'confirmed';

CREATE TABLE notifications (
    id         uuid PRIMARY KEY DEFAULT uuidv7(),
    user_id    uuid NOT NULL REFERENCES users ON DELETE CASCADE,
    kind       text NOT NULL,
    title      text NOT NULL,
    body       text NOT NULL,
    listing_id uuid REFERENCES listings ON DELETE CASCADE,
    read_at    timestamptz,
    created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX notifications_inbox ON notifications (user_id, created_at DESC, id DESC);
CREATE INDEX notifications_unread ON notifications (user_id) WHERE read_at IS NULL;
CREATE INDEX notifications_age ON notifications (created_at);

-- Hộp thư chờ gửi, ghi cùng transaction với việc gây ra nó. Gửi ít nhất một lần.
-- Mã xác minh không đi qua đây vì không lưu mã ở dạng đọc được.
CREATE TABLE emails (
    id              uuid PRIMARY KEY DEFAULT uuidv7(),
    user_id         uuid NOT NULL REFERENCES users ON DELETE CASCADE,
    subject         text NOT NULL,
    body            text NOT NULL,
    listing_id      uuid REFERENCES listings ON DELETE CASCADE,
    -- Thư nhắc chỉ còn nghĩa khi kèo ở trạng thái này và chưa quá expires_at.
    only_while      text,
    expires_at      timestamptz,
    attempts        integer NOT NULL DEFAULT 0,
    next_attempt_at timestamptz NOT NULL DEFAULT now(),
    state           text NOT NULL DEFAULT 'queued' CHECK (state IN ('queued', 'sent', 'failed', 'skipped')),
    created_at      timestamptz NOT NULL DEFAULT now(),
    finished_at     timestamptz
);
CREATE INDEX emails_queue ON emails (next_attempt_at) WHERE state = 'queued';
CREATE INDEX emails_age ON emails (created_at);
