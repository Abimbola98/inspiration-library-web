-- Image dimensions migration
-- Run this in the Supabase SQL Editor.
--
-- Adds width/height columns so the grid can reserve the correct space for
-- each thumbnail and stop the masonry layout from reflowing as images load.
-- New uploads populate these automatically; run the backfill script
-- (scripts/backfill-dimensions.mjs) once to fill in existing images.

ALTER TABLE images ADD COLUMN IF NOT EXISTS width integer;
ALTER TABLE images ADD COLUMN IF NOT EXISTS height integer;
