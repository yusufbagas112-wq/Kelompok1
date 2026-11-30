-- Posters and logos.
--
-- The value is a URL, not the file: either a path under ./public that this
-- Worker already serves, or an https:// address. Uploading files from the
-- dashboard (R2) is not built yet, so for now an organizer pastes a link or
-- drops the file into ./public.
ALTER TABLE events ADD COLUMN cover_url TEXT;
