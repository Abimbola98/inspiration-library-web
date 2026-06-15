import { createClient } from '@supabase/supabase-js';

/**
 * Supabase Client Setup
 */

const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL!;
const supabaseAnonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!;

export const supabase = createClient(supabaseUrl, supabaseAnonKey);

/**
 * TypeScript Types
 */

export type Image = {
  id: string;
  filename: string;
  r2_url: string;
  artist: string | null;
  source: string | null; // Legacy text field, kept for backwards compatibility
  notes: string | null;
  width: number | null;   // Natural pixel dimensions (added via schema migration);
  height: number | null;  // used to reserve grid space and avoid masonry reflow
  created_at: string;
  updated_at: string;
  // Populated by joining with junction tables
  subjects?: string[];
  techniques?: string[];
  sources?: string[];    // New: tag-based sources
  genres?: string[];     // New: genres
};

export type Subject = {
  id: string;
  name: string;
};

export type Technique = {
  id: string;
  name: string;
};

export type Source = {
  id: string;
  name: string;
};

export type Genre = {
  id: string;
  name: string;
};

export type Collection = {
  id: string;
  name: string;
  description: string | null;
  cover_image_id: string | null;
  cover_image_url?: string; // Populated from join
  image_count?: number;     // Populated from count
  position: number | null;  // Manual sort order (added via migration); nulls sort last
  created_at: string;
  updated_at: string;
};

// All tag categories
export type TagCategory = 'subjects' | 'techniques' | 'sources' | 'genres';
