-- Photography Inspiration Library - Artists Tag Category Migration
-- Run this in Supabase SQL Editor.
--
-- What this migration does (safe to re-run):
--   1. Adds the `artists` tag table and `image_artists` junction table
--      (covers artists, photographers, cinematographers, directors, etc.)
--   2. Adds indexes and RLS policies matching the existing tag tables
--   3. Losslessly migrates any existing non-empty `images.artist` text values
--      into `artists` and links them in `image_artists`
--   4. Keeps the legacy `images.artist` column for backwards compatibility

BEGIN;

-- ===========================================
-- 1. ARTISTS TAG TABLE & JUNCTION TABLE
-- ===========================================

CREATE TABLE IF NOT EXISTS artists (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    name TEXT UNIQUE NOT NULL,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS image_artists (
    image_id UUID REFERENCES images(id) ON DELETE CASCADE,
    artist_id UUID REFERENCES artists(id) ON DELETE CASCADE,
    PRIMARY KEY (image_id, artist_id)
);

-- ===========================================
-- 2. INDEXES & RLS POLICIES
-- ===========================================

CREATE INDEX IF NOT EXISTS idx_artists_name ON artists(name);
CREATE INDEX IF NOT EXISTS idx_image_artists_artist ON image_artists(artist_id);

ALTER TABLE artists ENABLE ROW LEVEL SECURITY;
ALTER TABLE image_artists ENABLE ROW LEVEL SECURITY;

DO $$
DECLARE
    tbl TEXT;
BEGIN
    FOREACH tbl IN ARRAY ARRAY['artists', 'image_artists'] LOOP
        IF NOT EXISTS (
            SELECT 1 FROM pg_policies
            WHERE schemaname = 'public'
              AND tablename = tbl
              AND policyname = 'Allow all on ' || tbl
        ) THEN
            EXECUTE format(
                'CREATE POLICY %I ON %I FOR ALL USING (true) WITH CHECK (true)',
                'Allow all on ' || tbl,
                tbl
            );
        END IF;
    END LOOP;
END $$;

-- ===========================================
-- 3. MIGRATE EXISTING `images.artist` VALUES
-- ===========================================

-- Insert distinct non-empty artist names from the legacy `images.artist` column.
-- Deduplicates case-insensitively and prefers capitalized casing when mixed
-- (e.g. 'Roger Deakins' over 'roger deakins').
INSERT INTO artists (name)
SELECT canonical_name
FROM (
    SELECT DISTINCT ON (LOWER(BTRIM(artist)))
        BTRIM(artist) AS canonical_name
    FROM images
    WHERE artist IS NOT NULL
      AND BTRIM(artist) <> ''
    ORDER BY
        LOWER(BTRIM(artist)),
        (BTRIM(artist) <> LOWER(BTRIM(artist))) DESC,
        BTRIM(artist)
) AS legacy_artists
WHERE NOT EXISTS (
    SELECT 1 FROM artists a
    WHERE LOWER(a.name) = LOWER(legacy_artists.canonical_name)
)
ON CONFLICT (name) DO NOTHING;

-- Link each image that had a legacy `images.artist` value to its `artists` tag
INSERT INTO image_artists (image_id, artist_id)
SELECT i.id, a.id
FROM images i
JOIN LATERAL (
    SELECT id
    FROM artists
    WHERE LOWER(name) = LOWER(BTRIM(i.artist))
    ORDER BY (name = BTRIM(i.artist)) DESC, created_at ASC, id ASC
    LIMIT 1
) a ON TRUE
WHERE i.artist IS NOT NULL
  AND BTRIM(i.artist) <> ''
ON CONFLICT (image_id, artist_id) DO NOTHING;

COMMIT;
