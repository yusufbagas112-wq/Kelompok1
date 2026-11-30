-- Certificates, password recovery, and uploaded media.

-- Certificates are issued per event, and only to people who actually turned up.
ALTER TABLE events ADD COLUMN certificate_enabled INTEGER NOT NULL DEFAULT 0;
ALTER TABLE events ADD COLUMN certificate_signatory TEXT;
ALTER TABLE events ADD COLUMN certificate_signatory_role TEXT;

-- The public code on a certificate. Separate from ticket_code so sharing a
-- certificate never hands anyone the code used at the door.
ALTER TABLE attendance ADD COLUMN certificate_code TEXT;
UPDATE attendance SET certificate_code = lower(hex(randomblob(9))) WHERE certificate_code IS NULL;
CREATE UNIQUE INDEX idx_attendance_cert ON attendance (certificate_code);

-- Reset links. Only the SHA-256 of the token is stored, like sessions, so a
-- dump of this table cannot be redeemed. One row is good for one use.
CREATE TABLE password_resets (
  id         TEXT PRIMARY KEY,
  user_id    TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  issued_by  TEXT REFERENCES users(id),
  expires_at INTEGER NOT NULL,
  used_at    INTEGER,
  created_at INTEGER NOT NULL
);
CREATE INDEX idx_resets_user ON password_resets (user_id, used_at);

-- Files organizers upload. The bytes live in R2; this table is the record of
-- what was stored, who stored it, and what type it really is.
CREATE TABLE media (
  id           TEXT PRIMARY KEY,
  org_id       TEXT REFERENCES organizations(id) ON DELETE CASCADE,
  key          TEXT NOT NULL UNIQUE,
  content_type TEXT NOT NULL,
  size_bytes   INTEGER NOT NULL,
  uploaded_by  TEXT REFERENCES users(id),
  created_at   INTEGER NOT NULL
);
CREATE INDEX idx_media_org ON media (org_id, created_at DESC);
