-- Demo seed: ONE organization and ONE event, both flagged as demo data.
--
-- The event details come from the official BIZZPRENEUR poster the Founder
-- supplied. Anything the poster does NOT state is left NULL on purpose: the
-- start time, the meeting link, speakers, ticket price and participant quota.
-- The app renders NULL as "Belum ditentukan" and the dashboard can fill it in.
-- Do not invent those values here.

INSERT INTO organizations
  (id, slug, name, faculty, university, status, is_demo, description, contact_email, logo_url, created_at)
VALUES (
  'org_dbs_demo',
  'digital-business-society',
  'Digital Business Society',
  'Fakultas Ekonomika dan Bisnis',
  'Universitas Diponegoro',
  'verified',
  1,
  NULL,
  NULL,
  NULL,
  unixepoch()
)
ON CONFLICT(id) DO UPDATE SET
  name = excluded.name,
  faculty = excluded.faculty,
  university = excluded.university,
  status = excluded.status;

-- 24 Oktober 2026, 00:00 WIB (UTC+7). Only the date is published, so the stored
-- time is the start of that day in Jakarta and the app formats it in that zone.
INSERT INTO events
  (id, org_id, slug, title, summary, description, category, status, is_demo,
   starts_at, ends_at, location, capacity, price_idr, cover_url, created_at, updated_at)
VALUES (
  'evt_bizzpreneur_2026',
  'org_dbs_demo',
  'bizzpreneur-2026',
  'BIZZPRENEUR 2026',
  'Sustainable Mindset, Balanced Student Life',
  'BIZZPRENEUR WEBINAR 2026 mengangkat topik "Bisnis Jalan: Rahasia Jadi Entrepreneur Muda Tanpa Mengorbankan Akademik".

Diselenggarakan oleh Digital Business Society, Fakultas Ekonomika dan Bisnis, Universitas Diponegoro.

Didukung oleh Drizzle dan SungPrinting.

Jam mulai, tautan ruang daring, pembicara, kuota peserta, dan biaya pendaftaran belum diumumkan.',
  'Webinar',
  'published',
  1,
  unixepoch('2026-10-23 17:00:00'),
  NULL,
  'Daring',
  NULL,
  NULL,
  '/events/bizzpreneur-2026.png',
  unixepoch(), unixepoch()
)
ON CONFLICT(id) DO UPDATE SET
  title = excluded.title,
  summary = excluded.summary,
  description = excluded.description,
  category = excluded.category,
  status = excluded.status,
  starts_at = excluded.starts_at,
  location = excluded.location,
  cover_url = excluded.cover_url,
  updated_at = unixepoch();

INSERT OR IGNORE INTO subscriptions (id, org_id, plan_code, status, started_at, ends_at, created_at)
VALUES ('sub_dbs_demo', 'org_dbs_demo', 'BASIC', 'inactive', NULL, NULL, unixepoch());
