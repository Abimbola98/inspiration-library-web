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

export type TagCategory =
  | 'artists'
  | 'subjects'
  | 'poses'
  | 'colours'
  | 'compositions'
  | 'lighting'
  | 'techniques'
  | 'moods'
  | 'formats'
  | 'mediums'
  | 'sources'
  | 'genres';

export type TagValues = Record<TagCategory, string[]>;

export type TagCategoryConfig = {
  key: TagCategory;
  label: string;
  junctionTable: string;
  idColumn: string;
  placeholder: string;
  dropdownActiveClass: string;
  badgeClass: string;
  pillClass: string;
  tagClass: string;
};

// Single source of truth for all tag categories, their Supabase schema names,
// and their colour styles across FilterBar, Lightbox, ImageGrid, and BatchTagPanel.
export const TAG_CATEGORIES: readonly TagCategoryConfig[] = [
  {
    key: 'artists',
    label: 'Artists',
    junctionTable: 'image_artists',
    idColumn: 'artist_id',
    placeholder: 'Gordon Parks, Roger Deakins, Katsuhiro Otomo...',
    dropdownActiveClass: 'bg-emerald-900/50 border-emerald-700 text-emerald-300',
    badgeClass: 'bg-emerald-600',
    pillClass: 'bg-emerald-900/50 text-emerald-300 border-emerald-700',
    tagClass: 'bg-emerald-900/50 text-emerald-300',
  },
  {
    key: 'subjects',
    label: 'Subjects',
    junctionTable: 'image_subjects',
    idColumn: 'subject_id',
    placeholder: 'Solo Portrait, Duo / Couple, Food / Drink...',
    dropdownActiveClass: 'bg-blue-900/50 border-blue-700 text-blue-300',
    badgeClass: 'bg-blue-600',
    pillClass: 'bg-blue-900/50 text-blue-300 border-blue-700',
    tagClass: 'bg-blue-900/50 text-blue-300',
  },
  {
    key: 'poses',
    label: 'Poses',
    junctionTable: 'image_poses',
    idColumn: 'pose_id',
    placeholder: 'Standing, Seated / Perched, Fighting / Guard Stance...',
    dropdownActiveClass: 'bg-violet-900/50 border-violet-700 text-violet-300',
    badgeClass: 'bg-violet-600',
    pillClass: 'bg-violet-900/50 text-violet-300 border-violet-700',
    tagClass: 'bg-violet-900/50 text-violet-300',
  },
  {
    key: 'colours',
    label: 'Colours',
    junctionTable: 'image_colours',
    idColumn: 'colour_id',
    placeholder: 'Black & White, Blue, Neon...',
    dropdownActiveClass: 'bg-rose-900/50 border-rose-700 text-rose-300',
    badgeClass: 'bg-rose-600',
    pillClass: 'bg-rose-900/50 text-rose-300 border-rose-700',
    tagClass: 'bg-rose-900/50 text-rose-300',
  },
  {
    key: 'compositions',
    label: 'Compositions',
    junctionTable: 'image_compositions',
    idColumn: 'composition_id',
    placeholder: 'Camera Below, Symmetry, Negative Space...',
    dropdownActiveClass: 'bg-indigo-900/50 border-indigo-700 text-indigo-300',
    badgeClass: 'bg-indigo-600',
    pillClass: 'bg-indigo-900/50 text-indigo-300 border-indigo-700',
    tagClass: 'bg-indigo-900/50 text-indigo-300',
  },
  {
    key: 'lighting',
    label: 'Lighting',
    junctionTable: 'image_lighting',
    idColumn: 'lighting_id',
    placeholder: 'Backlit, Hard Shadow, Stage / Spotlight...',
    dropdownActiveClass: 'bg-amber-900/50 border-amber-700 text-amber-300',
    badgeClass: 'bg-amber-600',
    pillClass: 'bg-amber-900/50 text-amber-300 border-amber-700',
    tagClass: 'bg-amber-900/50 text-amber-300',
  },
  {
    key: 'techniques',
    label: 'Techniques',
    junctionTable: 'image_techniques',
    idColumn: 'technique_id',
    placeholder: 'Wide Angle, Motion Blur, Action Freeze...',
    dropdownActiveClass: 'bg-purple-900/50 border-purple-700 text-purple-300',
    badgeClass: 'bg-purple-600',
    pillClass: 'bg-purple-900/50 text-purple-300 border-purple-700',
    tagClass: 'bg-purple-900/50 text-purple-300',
  },
  {
    key: 'moods',
    label: 'Moods',
    junctionTable: 'image_moods',
    idColumn: 'mood_id',
    placeholder: 'Cinematic, Gritty / Raw, Dreamy...',
    dropdownActiveClass: 'bg-pink-900/50 border-pink-700 text-pink-300',
    badgeClass: 'bg-pink-600',
    pillClass: 'bg-pink-900/50 text-pink-300 border-pink-700',
    tagClass: 'bg-pink-900/50 text-pink-300',
  },
  {
    key: 'formats',
    label: 'Formats',
    junctionTable: 'image_formats',
    idColumn: 'format_id',
    placeholder: 'Photography, Film / Analog, Album Cover...',
    dropdownActiveClass: 'bg-cyan-900/50 border-cyan-700 text-cyan-300',
    badgeClass: 'bg-cyan-600',
    pillClass: 'bg-cyan-900/50 text-cyan-300 border-cyan-700',
    tagClass: 'bg-cyan-900/50 text-cyan-300',
  },
  {
    key: 'mediums',
    label: 'Mediums',
    junctionTable: 'image_mediums',
    idColumn: 'medium_id',
    placeholder: 'Online, Film & TV, Manga, Museum...',
    dropdownActiveClass: 'bg-green-900/50 border-green-700 text-green-300',
    badgeClass: 'bg-green-600',
    pillClass: 'bg-green-900/50 text-green-300 border-green-700',
    tagClass: 'bg-green-900/50 text-green-300',
  },
  {
    key: 'sources',
    label: 'Sources',
    junctionTable: 'image_sources',
    idColumn: 'source_id',
    placeholder: 'One Piece, Nike, Vogue...',
    dropdownActiveClass: 'bg-teal-900/50 border-teal-700 text-teal-300',
    badgeClass: 'bg-teal-600',
    pillClass: 'bg-teal-900/50 text-teal-300 border-teal-700',
    tagClass: 'bg-teal-900/50 text-teal-300',
  },
  {
    key: 'genres',
    label: 'Genres',
    junctionTable: 'image_genres',
    idColumn: 'genre_id',
    placeholder: 'Sports, Editorial, Documentary...',
    dropdownActiveClass: 'bg-orange-900/50 border-orange-700 text-orange-300',
    badgeClass: 'bg-orange-600',
    pillClass: 'bg-orange-900/50 text-orange-300 border-orange-700',
    tagClass: 'bg-orange-900/50 text-orange-300',
  },
] as const;

export const TAG_CATEGORY_KEYS: readonly TagCategory[] = TAG_CATEGORIES.map((c) => c.key);

export const TAG_CATEGORY_MAP: Record<TagCategory, TagCategoryConfig> = Object.fromEntries(
  TAG_CATEGORIES.map((c) => [c.key, c])
) as Record<TagCategory, TagCategoryConfig>;

export function createEmptyTagValues(): TagValues {
  return {
    artists: [],
    subjects: [],
    poses: [],
    colours: [],
    compositions: [],
    lighting: [],
    techniques: [],
    moods: [],
    formats: [],
    mediums: [],
    sources: [],
    genres: [],
  };
}

export type Image = {
  id: string;
  filename: string;
  r2_url: string;
  artist: string | null; // Legacy text field, kept for backwards compatibility
  source: string | null; // Legacy text field, kept for backwards compatibility
  notes: string | null;
  width: number | null;   // Natural pixel dimensions (added via schema migration);
  height: number | null;  // used to reserve grid space and avoid masonry reflow
  created_at: string;
  updated_at: string;
  // Populated by joining with junction tables
  artists?: string[];    // Tag-based artists (photographers, cinematographers, etc.)
  subjects?: string[];
  poses?: string[];      // Subject poses / gestures / stances
  colours?: string[];
  compositions?: string[];
  lighting?: string[];
  techniques?: string[];
  moods?: string[];
  formats?: string[];
  mediums?: string[];
  sources?: string[];    // Tag-based sources
  genres?: string[];     // Genres
};

export type Artist = {
  id: string;
  name: string;
};

export type Subject = {
  id: string;
  name: string;
};

export type Pose = {
  id: string;
  name: string;
};

export type Colour = {
  id: string;
  name: string;
};

export type Composition = {
  id: string;
  name: string;
};

export type Lighting = {
  id: string;
  name: string;
};

export type Technique = {
  id: string;
  name: string;
};

export type Mood = {
  id: string;
  name: string;
};

export type Format = {
  id: string;
  name: string;
};

export type Medium = {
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
