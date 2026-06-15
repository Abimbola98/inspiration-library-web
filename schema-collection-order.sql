-- Collection ordering migration
-- Run this in the Supabase SQL Editor.
--
-- Adds a `position` column so collections can be manually reordered by
-- drag-and-drop in the Collections panel. Collections with no position
-- (null) sort last, then by most-recently-updated.

ALTER TABLE collections ADD COLUMN IF NOT EXISTS position integer;
