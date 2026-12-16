/**
 * Thumbnails
 *
 * Every original at `<R2 public base>/images/<name>` gets a small WebP
 * thumbnail at `<R2 public base>/thumbs/<name>.webp` in the same bucket.
 * The mapping is deterministic, so no database column is needed: the grid
 * derives the thumbnail URL and falls back to the original if the thumbnail
 * hasn't been generated yet.
 *
 * Thumbnails are created by the upload flow (in the browser) and, for older
 * images, by `scripts/backfill-thumbnails.mjs` (which duplicates this mapping
 * in plain JS — keep the two in sync).
 *
 * GIFs are skipped so the grid keeps showing them animated.
 */

/** Target thumbnail width in pixels (never upscaled). */
export const THUMB_WIDTH = 640;

/** WebP quality for thumbnails, 0–1 (canvas) — the backfill uses the same value ×100. */
export const THUMB_QUALITY = 0.72;

const ORIGINALS_PREFIX = 'images/';
const THUMBS_PREFIX = 'thumbs/';

function hasThumbnail(name: string): boolean {
  return !/\.gif$/i.test(name);
}

/** Object key of the thumbnail for an original's object key, or null if it has none. */
export function thumbKeyFor(objectKey: string): string | null {
  if (!objectKey.startsWith(ORIGINALS_PREFIX)) return null;
  const name = objectKey.slice(ORIGINALS_PREFIX.length);
  if (!name || !hasThumbnail(name)) return null;
  return `${THUMBS_PREFIX}${name}.webp`;
}

/** Public thumbnail URL for an original image URL, or null if it has none. */
export function thumbUrlFor(r2Url: string): string | null {
  const marker = `/${ORIGINALS_PREFIX}`;
  const idx = r2Url.indexOf(marker);
  if (idx === -1) return null;
  const name = r2Url.slice(idx + marker.length);
  if (!name || !hasThumbnail(name)) return null;
  return `${r2Url.slice(0, idx)}/${THUMBS_PREFIX}${name}.webp`;
}
