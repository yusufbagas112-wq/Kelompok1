-- FEB EventHub initial schema.
-- Timestamps are unix seconds. Ids are random hex strings generated in the Worker.

CREATE TABLE organizations (
  id            TEXT PRIMARY KEY,
  slug          TEXT NOT NULL UNIQUE,
  name          TEXT NOT NULL,
  faculty       TEXT,
  university    TEXT,
  -- pending: registered but not checked. verified: allowed to publish. suspended: blocked.
  status        TEXT NOT NULL DEFAULT 'pending',
  is_demo       INTEGER NOT NULL DEFAULT 0,
  description   TEXT,
  contact_email TEXT,
  logo_url      TEXT,
  created_at    INTEGER NOT NULL
);

CREATE TABLE users (
  id            TEXT PRIMARY KEY,
  email         TEXT NOT NULL UNIQUE,
  name          TEXT NOT NULL,
  password_hash TEXT NOT NULL,
  password_salt TEXT NOT NULL,
  -- platform role. Organization-level rights live in memberships.
  role          TEXT NOT NULL DEFAULT 'student',
  created_at    INTEGER NOT NULL
);

CREATE TABLE memberships (
  id         TEXT PRIMARY KEY,
  user_id    TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  org_id     TEXT NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
  org_role   TEXT NOT NULL, -- owner | admin | member
  created_at INTEGER NOT NULL,
  UNIQUE (user_id, org_id)
);

CREATE TABLE events (
  id          TEXT PRIMARY KEY,
  org_id      TEXT NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
  slug        TEXT NOT NULL,
  title       TEXT NOT NULL,
  summary     TEXT,
  description TEXT,
  category    TEXT,
  status      TEXT NOT NULL DEFAULT 'draft', -- draft | published | cancelled
  is_demo     INTEGER NOT NULL DEFAULT 0,
  -- NULL means "Belum ditentukan". Never invent a date to fill this in.
  starts_at   INTEGER,
  ends_at     INTEGER,
  location    TEXT,
  capacity    INTEGER,
  price_idr   INTEGER,
  created_at  INTEGER NOT NULL,
  updated_at  INTEGER NOT NULL,
  UNIQUE (org_id, slug)
);

CREATE TABLE registrations (
  id          TEXT PRIMARY KEY,
  event_id    TEXT NOT NULL REFERENCES events(id) ON DELETE CASCADE,
  user_id     TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  status      TEXT NOT NULL DEFAULT 'registered', -- registered | cancelled
  ticket_code TEXT NOT NULL UNIQUE,
  created_at  INTEGER NOT NULL,
  UNIQUE (event_id, user_id)
);

CREATE TABLE attendance (
  id              TEXT PRIMARY KEY,
  registration_id TEXT NOT NULL UNIQUE REFERENCES registrations(id) ON DELETE CASCADE,
  checked_in_at   INTEGER NOT NULL,
  checked_in_by   TEXT NOT NULL REFERENCES users(id)
);

-- id holds the SHA-256 of the cookie token, never the token itself, so a dump
-- of this table cannot be replayed as a login.
CREATE TABLE sessions (
  id         TEXT PRIMARY KEY,
  user_id    TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  expires_at INTEGER NOT NULL,
  created_at INTEGER NOT NULL
);

CREATE TABLE audit_logs (
  id            TEXT PRIMARY KEY,
  actor_user_id TEXT,
  action        TEXT NOT NULL,
  entity        TEXT,
  entity_id     TEXT,
  detail        TEXT,
  created_at    INTEGER NOT NULL
);

CREATE TABLE plans (
  code            TEXT PRIMARY KEY,
  name            TEXT NOT NULL,
  price_idr       INTEGER NOT NULL,
  duration_months INTEGER NOT NULL,
  active          INTEGER NOT NULL DEFAULT 1,
  sort_order      INTEGER NOT NULL DEFAULT 0
);

CREATE TABLE subscriptions (
  id         TEXT PRIMARY KEY,
  org_id     TEXT NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
  plan_code  TEXT NOT NULL REFERENCES plans(code),
  status     TEXT NOT NULL DEFAULT 'inactive', -- inactive | active | expired
  started_at INTEGER,
  ends_at    INTEGER,
  created_at INTEGER NOT NULL
);

CREATE TABLE rate_limits (
  key          TEXT PRIMARY KEY,
  count        INTEGER NOT NULL,
  window_start INTEGER NOT NULL
);

CREATE INDEX idx_events_org       ON events (org_id, status);
CREATE INDEX idx_events_published ON events (status, starts_at);
CREATE INDEX idx_reg_event        ON registrations (event_id, status);
CREATE INDEX idx_reg_user         ON registrations (user_id);
CREATE INDEX idx_memberships_user ON memberships (user_id);
CREATE INDEX idx_sessions_expires ON sessions (expires_at);
CREATE INDEX idx_audit_created    ON audit_logs (created_at DESC);

-- Prices the Founder set. These are configuration, not activity data, so they
-- ship with the schema and stay editable from the Super Admin dashboard.
INSERT INTO plans (code, name, price_idr, duration_months, active, sort_order) VALUES
  ('BASIC', 'Basic', 99000,  3,  1, 1),
  ('PRO',   'Pro',   249000, 6,  1, 2),
  ('MAX',   'Max',   499000, 12, 1, 3);
