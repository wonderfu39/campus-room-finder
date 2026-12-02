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
