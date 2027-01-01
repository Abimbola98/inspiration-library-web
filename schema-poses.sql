-- Photography Inspiration Library - Poses Tag Category Migration
-- Run this in Supabase SQL Editor.
--
-- What this migration does (safe to re-run):
--   1. Adds the `poses` tag table and `image_poses` junction table
--   2. Adds indexes and RLS policies matching the existing tag tables
--   3. Seeds the 15 canonical pose tags (14 core + Fighting / Guard Stance)

BEGIN;

-- ===========================================
-- 1. POSES TAG TABLE & JUNCTION TABLE
-- ===========================================

CREATE TABLE IF NOT EXISTS poses (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    name TEXT UNIQUE NOT NULL,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS image_poses (
    image_id UUID REFERENCES images(id) ON DELETE CASCADE,
    pose_id UUID REFERENCES poses(id) ON DELETE CASCADE,
    PRIMARY KEY (image_id, pose_id)
);

-- ===========================================
-- 2. INDEXES & RLS POLICIES
-- ===========================================

CREATE INDEX IF NOT EXISTS idx_poses_name ON poses(name);
CREATE INDEX IF NOT EXISTS idx_image_poses_pose ON image_poses(pose_id);

ALTER TABLE poses ENABLE ROW LEVEL SECURITY;
ALTER TABLE image_poses ENABLE ROW LEVEL SECURITY;

DO $$
DECLARE
    tbl TEXT;
BEGIN
    FOREACH tbl IN ARRAY ARRAY['poses', 'image_poses'] LOOP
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
-- 3. SEED CANONICAL POSE TAGS (15)
-- ===========================================

INSERT INTO poses (name) VALUES
    ('Standing'),
    ('Walking / Striding'),
    ('Running / Mid-Air / Action'),
    ('Seated / Perched'),
    ('Crouching / Squatting / Kneeling'),
    ('Leaning / Resting'),
    ('Reclining / Lying Down'),
    ('Arms Raised / Reaching'),
    ('Hands on Face / Head / Body'),
    ('Back View / Facing Away'),
    ('Profile / Looking Away'),
    ('Direct Gaze / Power Pose'),
    ('Headshot / Close-Up Only'),
    ('Embracing / Interacting'),
    ('Fighting / Guard Stance')
ON CONFLICT (name) DO NOTHING;

COMMIT;
