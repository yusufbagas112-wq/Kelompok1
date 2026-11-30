-- Clears the LOCAL dev database before an end-to-end run.
-- Child rows first, so foreign keys never block a delete.
-- `plans` is left alone: it is configuration the migration ships, not activity data.
DELETE FROM media;
DELETE FROM password_resets;
DELETE FROM attendance;
DELETE FROM registrations;
DELETE FROM events;
DELETE FROM memberships;
DELETE FROM subscriptions;
DELETE FROM sessions;
DELETE FROM audit_logs;
DELETE FROM rate_limits;
DELETE FROM organizations;
DELETE FROM users;
