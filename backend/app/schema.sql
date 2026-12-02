CREATE EXTENSION IF NOT EXISTS btree_gist;
CREATE TABLE IF NOT EXISTS rooms (
    id text PRIMARY KEY,
    floor integer NOT NULL,
    opens integer NOT NULL,
    closes integer NOT NULL,
    CHECK (0 <= opens AND opens < closes AND closes <= 1440)
);
CREATE TABLE IF NOT EXISTS occupancies (
    id bigserial PRIMARY KEY,
    room_id text NOT NULL REFERENCES rooms,
    title text NOT NULL,
    start_min integer NOT NULL,
    end_min integer NOT NULL,
    kind text NOT NULL CHECK (kind IN ('course', 'temporary')),
    CHECK (0 <= start_min AND start_min < end_min AND end_min <= 1440),
    EXCLUDE USING gist (room_id WITH =, int4range(start_min,end_min,'[)') WITH &&)
);
CREATE TABLE IF NOT EXISTS seed_versions (version text PRIMARY KEY);
CREATE TABLE IF NOT EXISTS sessions (
    token_hash text PRIMARY KEY,
    username text NOT NULL,
    expires_at timestamptz NOT NULL DEFAULT now() + interval '1 day'
);
CREATE TABLE IF NOT EXISTS plans (
    id bigserial PRIMARY KEY,
    owner text NOT NULL UNIQUE,
    room_id text NOT NULL REFERENCES rooms,
    start_min integer NOT NULL,
    end_min integer NOT NULL,
    CHECK (0 <= start_min AND start_min < end_min AND end_min <= 1440)
);
CREATE TABLE IF NOT EXISTS notifications (
    id bigserial PRIMARY KEY,
    owner text NOT NULL,
    room_id text NOT NULL REFERENCES rooms,
    plan_id bigint REFERENCES plans ON DELETE SET NULL,
    message text NOT NULL
);
CREATE INDEX IF NOT EXISTS notifications_owner_id ON notifications(owner,id DESC);

CREATE TABLE IF NOT EXISTS borrow_requests (
    id bigserial PRIMARY KEY,
    owner text NOT NULL,
    room_id text NOT NULL REFERENCES rooms,
    title text NOT NULL,
    start_min integer NOT NULL,
    end_min integer NOT NULL,
    status text NOT NULL DEFAULT 'pending' CHECK (status IN ('pending','approved','cancelled')),
    slot_id bigint UNIQUE REFERENCES occupancies ON DELETE SET NULL,
    CHECK (0 <= start_min AND start_min < end_min AND end_min <= 1440)
);
CREATE TABLE IF NOT EXISTS outbox (
    id bigserial PRIMARY KEY,
    room_id text NOT NULL REFERENCES rooms,
    message text NOT NULL,
    recipients jsonb NOT NULL,
    delivered_at timestamptz
);
CREATE INDEX IF NOT EXISTS outbox_pending ON outbox(id) WHERE delivered_at IS NULL;
ALTER TABLE notifications ADD COLUMN IF NOT EXISTS event_id bigint REFERENCES outbox;
CREATE UNIQUE INDEX IF NOT EXISTS one_notice_per_recipient ON notifications(event_id,owner);
CREATE TABLE IF NOT EXISTS board_revision (
    singleton boolean PRIMARY KEY DEFAULT true CHECK (singleton),
    revision bigint NOT NULL DEFAULT 0
);
INSERT INTO board_revision(singleton) VALUES (true) ON CONFLICT DO NOTHING;
