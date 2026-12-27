-- Photography Inspiration Library - Taxonomy Expansion (v2)
-- Run this in Supabase SQL Editor.
--
-- What this migration does (safe to re-run):
--   1. Adds 5 new tag categories + junction tables:
--      colours, compositions, lighting, moods, formats
--   2. Losslessly migrates existing colour, lighting, and composition tags
--      (and all of their image links) out of `techniques` into their new tables
--   3. Seeds the new canonical tags across the 5 new categories, plus the
--      expanded Subjects and Photography/Design Genres

BEGIN;

-- ===========================================
-- 1. NEW TAG TABLES & JUNCTION TABLES
-- ===========================================

CREATE TABLE IF NOT EXISTS colours (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    name TEXT UNIQUE NOT NULL,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS compositions (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    name TEXT UNIQUE NOT NULL,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS lighting (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    name TEXT UNIQUE NOT NULL,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS moods (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    name TEXT UNIQUE NOT NULL,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS formats (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    name TEXT UNIQUE NOT NULL,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS image_colours (
    image_id UUID REFERENCES images(id) ON DELETE CASCADE,
    colour_id UUID REFERENCES colours(id) ON DELETE CASCADE,
    PRIMARY KEY (image_id, colour_id)
);

CREATE TABLE IF NOT EXISTS image_compositions (
    image_id UUID REFERENCES images(id) ON DELETE CASCADE,
    composition_id UUID REFERENCES compositions(id) ON DELETE CASCADE,
    PRIMARY KEY (image_id, composition_id)
);

CREATE TABLE IF NOT EXISTS image_lighting (
    image_id UUID REFERENCES images(id) ON DELETE CASCADE,
    lighting_id UUID REFERENCES lighting(id) ON DELETE CASCADE,
    PRIMARY KEY (image_id, lighting_id)
);

CREATE TABLE IF NOT EXISTS image_moods (
    image_id UUID REFERENCES images(id) ON DELETE CASCADE,
    mood_id UUID REFERENCES moods(id) ON DELETE CASCADE,
    PRIMARY KEY (image_id, mood_id)
);

CREATE TABLE IF NOT EXISTS image_formats (
    image_id UUID REFERENCES images(id) ON DELETE CASCADE,
    format_id UUID REFERENCES formats(id) ON DELETE CASCADE,
    PRIMARY KEY (image_id, format_id)
);

-- ===========================================
-- 2. INDEXES & RLS POLICIES
-- ===========================================

CREATE INDEX IF NOT EXISTS idx_colours_name ON colours(name);
CREATE INDEX IF NOT EXISTS idx_compositions_name ON compositions(name);
CREATE INDEX IF NOT EXISTS idx_lighting_name ON lighting(name);
CREATE INDEX IF NOT EXISTS idx_moods_name ON moods(name);
CREATE INDEX IF NOT EXISTS idx_formats_name ON formats(name);

CREATE INDEX IF NOT EXISTS idx_image_colours_colour ON image_colours(colour_id);
CREATE INDEX IF NOT EXISTS idx_image_compositions_composition ON image_compositions(composition_id);
CREATE INDEX IF NOT EXISTS idx_image_lighting_lighting ON image_lighting(lighting_id);
CREATE INDEX IF NOT EXISTS idx_image_moods_mood ON image_moods(mood_id);
CREATE INDEX IF NOT EXISTS idx_image_formats_format ON image_formats(format_id);

ALTER TABLE colours ENABLE ROW LEVEL SECURITY;
ALTER TABLE compositions ENABLE ROW LEVEL SECURITY;
ALTER TABLE lighting ENABLE ROW LEVEL SECURITY;
ALTER TABLE moods ENABLE ROW LEVEL SECURITY;
ALTER TABLE formats ENABLE ROW LEVEL SECURITY;

ALTER TABLE image_colours ENABLE ROW LEVEL SECURITY;
ALTER TABLE image_compositions ENABLE ROW LEVEL SECURITY;
ALTER TABLE image_lighting ENABLE ROW LEVEL SECURITY;
ALTER TABLE image_moods ENABLE ROW LEVEL SECURITY;
ALTER TABLE image_formats ENABLE ROW LEVEL SECURITY;

DO $$
DECLARE
    tbl TEXT;
BEGIN
    FOREACH tbl IN ARRAY ARRAY[
        'colours', 'compositions', 'lighting', 'moods', 'formats',
        'image_colours', 'image_compositions', 'image_lighting', 'image_moods', 'image_formats'
    ] LOOP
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
-- 3. SEED CANONICAL TAGS
-- ===========================================

-- Colours (includes the 6 tags migrated from techniques)
INSERT INTO colours (name) VALUES
    ('Black & White'),
    ('Blue'),
    ('Red'),
    ('Green'),
    ('Yellow'),
    ('Orange'),
    ('Purple'),
    ('Pink'),
    ('Teal / Cyan'),
    ('Earth Tones'),
    ('Gold / Warm'),
    ('Neon'),
    ('Duotone'),
    ('Monochrome'),
    ('Pastel'),
    ('Sepia'),
    ('White / Minimal'),
    ('Dark / Black')
ON CONFLICT (name) DO NOTHING;

-- Compositions (includes the 4 framing/angle tags migrated from techniques)
INSERT INTO compositions (name) VALUES
    ('Camera Below'),
    ('Camera Above'),
    ('Reflection'),
    ('Perspective Grid'),
    ('Symmetry / Centered'),
    ('Negative Space'),
    ('Frame-within-a-Frame'),
    ('Leading Lines'),
    ('Extreme Close-Up'),
    ('Dutch Angle'),
    ('Over-the-Shoulder / POV'),
    ('Collage / Split-Screen'),
    ('Pattern / Repetition'),
    ('Dynamic Foreshortening')
ON CONFLICT (name) DO NOTHING;

-- Lighting (includes the 4 lighting tags migrated from techniques)
INSERT INTO lighting (name) VALUES
    ('Studio Lighting'),
    ('Backlit'),
    ('Silhouette'),
    ('Direct Flash'),
    ('Hard Shadow / Chiaroscuro'),
    ('Rim Light'),
    ('Stage / Spotlight'),
    ('Colour Gel / Neon Light'),
    ('Natural / Window Light'),
    ('Golden Hour'),
    ('Overcast / Soft Light'),
    ('High-Key'),
    ('Low-Key')
ON CONFLICT (name) DO NOTHING;

-- Techniques (lens, capture & post-processing effects)
INSERT INTO techniques (name) VALUES
    ('Wide Angle'),
    ('Fisheye'),
    ('Macro'),
    ('Motion Blur'),
    ('Double Exposure'),
    ('Action Freeze'),
    ('Film Grain / Analog'),
    ('Long Exposure'),
    ('Shallow Depth of Field'),
    ('Lens Flare / Halation'),
    ('High Contrast'),
    ('Panning')
ON CONFLICT (name) DO NOTHING;

-- Moods
INSERT INTO moods (name) VALUES
    ('Dramatic / Epic'),
    ('Gritty / Raw'),
    ('Intimate / Quiet'),
    ('High Energy / Chaotic'),
    ('Playful / Humorous'),
    ('Dreamy / Ethereal'),
    ('Cinematic'),
    ('Surreal'),
    ('Minimalist'),
    ('Nostalgic / Retro')
ON CONFLICT (name) DO NOTHING;

-- Formats
INSERT INTO formats (name) VALUES
    ('Photography'),
    ('Film / Analog'),
    ('Comic Book'),
    ('Album Cover'),
    ('Poster / Ad'),
    ('Editorial Spread'),
    ('Digital Art / 3D'),
    ('Painting / Physical Art'),
    ('Screenshot / Still')
ON CONFLICT (name) DO NOTHING;

-- Expanded Subjects
INSERT INTO subjects (name) VALUES
    ('Duo / Couple'),
    ('Crowd / Audience'),
    ('Architecture / Urban'),
    ('Vehicle / Motorcycle'),
    ('Hands / Body Detail'),
    ('Typography / Graphic'),
    ('Footwear / Apparel'),
    ('Food / Drink')
ON CONFLICT (name) DO NOTHING;

-- Expanded Mediums
INSERT INTO mediums (name) VALUES
    ('Film & TV')
ON CONFLICT (name) DO NOTHING;

-- Expanded Photography & Design Genres
INSERT INTO genres (name) VALUES
    ('Documentary / Photojournalism'),
    ('Architecture'),
    ('Weddings / Celebrations'),
    ('Cover Art / Graphic Design'),
    ('Surreal / Conceptual'),
    ('Culture / Heritage'),
    ('Skate / Subculture')
ON CONFLICT (name) DO NOTHING;

-- ===========================================
-- 4. MIGRATE EXISTING LINKS OUT OF TECHNIQUES
-- ===========================================

-- 4a. Colours: copy links from image_techniques -> image_colours
INSERT INTO image_colours (image_id, colour_id)
SELECT it.image_id, c.id
FROM image_techniques it
JOIN techniques t ON t.id = it.technique_id
JOIN colours c ON c.name = t.name
WHERE t.name IN ('Black & White', 'Blue', 'Red', 'Green', 'Yellow', 'Orange')
ON CONFLICT (image_id, colour_id) DO NOTHING;

-- 4b. Compositions: copy links from image_techniques -> image_compositions
INSERT INTO image_compositions (image_id, composition_id)
SELECT it.image_id, comp.id
FROM image_techniques it
JOIN techniques t ON t.id = it.technique_id
JOIN compositions comp ON comp.name = t.name
WHERE t.name IN ('Camera Below', 'Camera Above', 'Reflection', 'Perspective Grid')
ON CONFLICT (image_id, composition_id) DO NOTHING;

-- 4c. Lighting: copy links from image_techniques -> image_lighting
INSERT INTO image_lighting (image_id, lighting_id)
SELECT it.image_id, l.id
FROM image_techniques it
JOIN techniques t ON t.id = it.technique_id
JOIN lighting l ON l.name = t.name
WHERE t.name IN ('Studio Lighting', 'Backlit', 'Silhouette', 'Direct Flash')
ON CONFLICT (image_id, lighting_id) DO NOTHING;

-- 4d. Remove migrated tags from techniques (cascades image_techniques rows)
DELETE FROM image_techniques
WHERE technique_id IN (
    SELECT id FROM techniques
    WHERE name IN (
        'Black & White', 'Blue', 'Red', 'Green', 'Yellow', 'Orange',
        'Camera Below', 'Camera Above', 'Reflection', 'Perspective Grid',
        'Studio Lighting', 'Backlit', 'Silhouette', 'Direct Flash'
    )
);

DELETE FROM techniques
WHERE name IN (
    'Black & White', 'Blue', 'Red', 'Green', 'Yellow', 'Orange',
    'Camera Below', 'Camera Above', 'Reflection', 'Perspective Grid',
    'Studio Lighting', 'Backlit', 'Silhouette', 'Direct Flash'
);

COMMIT;
