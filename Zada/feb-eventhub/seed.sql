-- Demo seed: ONE organization and ONE event, both flagged as demo data.
--
-- Everything the Founder has not supplied is left NULL on purpose. The app
-- renders NULL as "Belum ditentukan" and the dashboard can fill it in later.
-- Do not add logos, addresses, phone numbers, emails, committee names,
-- dates, venues, ticket prices, speakers, sponsors or quotas here.

INSERT OR IGNORE INTO organizations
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
);

INSERT OR IGNORE INTO events
  (id, org_id, slug, title, summary, description, category, status, is_demo,
   starts_at, ends_at, location, capacity, price_idr, created_at, updated_at)
VALUES (
  'evt_bizzpreneur_2026',
  'org_dbs_demo',
  'bizzpreneur-2026',
  'BIZZPRENEUR 2026',
  NULL,
  NULL,
  'Program Kerja Organisasi',
  'draft',
  1,
  NULL, NULL, NULL, NULL, NULL,
  unixepoch(), unixepoch()
);

INSERT OR IGNORE INTO subscriptions (id, org_id, plan_code, status, started_at, ends_at, created_at)
VALUES ('sub_dbs_demo', 'org_dbs_demo', 'BASIC', 'inactive', NULL, NULL, unixepoch());
