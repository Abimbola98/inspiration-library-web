-- Photography Inspiration Library - Schema Update
-- Run this in Supabase SQL Editor
-- Adds: Source tags, Genre tags, Collections/Moodboards

-- ===========================================
-- NEW TAG CATEGORIES
-- ===========================================

-- Sources (replacing the text field with proper tags)
CREATE TABLE sources (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    name TEXT UNIQUE NOT NULL,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

-- Genres (new category)
CREATE TABLE genres (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    name TEXT UNIQUE NOT NULL,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

-- Junction tables for new categories
CREATE TABLE image_sources (
    image_id UUID REFERENCES images(id) ON DELETE CASCADE,
    source_id UUID REFERENCES sources(id) ON DELETE CASCADE,
    PRIMARY KEY (image_id, source_id)
);

CREATE TABLE image_genres (
    image_id UUID REFERENCES images(id) ON DELETE CASCADE,
    genre_id UUID REFERENCES genres(id) ON DELETE CASCADE,
    PRIMARY KEY (image_id, genre_id)
);

-- Indexes for new tables
CREATE INDEX idx_sources_name ON sources(name);
CREATE INDEX idx_genres_name ON genres(name);

-- RLS for new tables
ALTER TABLE sources ENABLE ROW LEVEL SECURITY;
ALTER TABLE genres ENABLE ROW LEVEL SECURITY;
ALTER TABLE image_sources ENABLE ROW LEVEL SECURITY;
ALTER TABLE image_genres ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Allow all on sources" ON sources FOR ALL USING (true) WITH CHECK (true);
CREATE POLICY "Allow all on genres" ON genres FOR ALL USING (true) WITH CHECK (true);
CREATE POLICY "Allow all on image_sources" ON image_sources FOR ALL USING (true) WITH CHECK (true);
CREATE POLICY "Allow all on image_genres" ON image_genres FOR ALL USING (true) WITH CHECK (true);

-- ===========================================
-- SEED PREDEFINED TAGS
-- ===========================================

-- Subjects (add to existing table)
INSERT INTO subjects (name) VALUES 
    ('Solo Portrait'),
    ('Group Portrait'),
    ('Event'),
    ('Landscapes')
ON CONFLICT (name) DO NOTHING;

-- Techniques (add to existing table)
INSERT INTO techniques (name) VALUES 
    ('Camera Below'),
    ('Camera Above')
ON CONFLICT (name) DO NOTHING;

-- Sources (new)
INSERT INTO sources (name) VALUES 
    ('Manga'),
    ('Anime'),
    ('Museum'),
    ('Photobook/Magazine'),
    ('Online')
ON CONFLICT (name) DO NOTHING;

-- Genres (new)
INSERT INTO genres (name) VALUES 
    ('Sports'),
    ('Music'),
    ('Events')
ON CONFLICT (name) DO NOTHING;

-- ===========================================
-- COLLECTIONS / MOODBOARDS
-- ===========================================

CREATE TABLE collections (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    name TEXT NOT NULL,
    description TEXT,
    cover_image_id UUID REFERENCES images(id) ON DELETE SET NULL,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
    updated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

-- Junction table for images in collections
CREATE TABLE collection_images (
    collection_id UUID REFERENCES collections(id) ON DELETE CASCADE,
    image_id UUID REFERENCES images(id) ON DELETE CASCADE,
    added_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
    PRIMARY KEY (collection_id, image_id)
);

-- Indexes
CREATE INDEX idx_collections_name ON collections(name);
CREATE INDEX idx_collection_images_collection ON collection_images(collection_id);
CREATE INDEX idx_collection_images_image ON collection_images(image_id);

-- RLS
ALTER TABLE collections ENABLE ROW LEVEL SECURITY;
ALTER TABLE collection_images ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Allow all on collections" ON collections FOR ALL USING (true) WITH CHECK (true);
CREATE POLICY "Allow all on collection_images" ON collection_images FOR ALL USING (true) WITH CHECK (true);

-- Auto-update timestamp trigger for collections
CREATE TRIGGER collections_updated_at
    BEFORE UPDATE ON collections
    FOR EACH ROW
    EXECUTE FUNCTION update_updated_at();
