import { supabase } from './supabase';

/**
 * Favourites
 *
 * Favouriting an image adds it to a regular collection named "Favourites"
 * (created on first use), so it also shows up in the Collections panel.
 */

const FAVORITES_NAME = 'Favourites';

let cachedCollectionId: string | null = null;

/** The Favourites collection id, if it has been looked up this session. */
export function getCachedFavoritesCollectionId(): string | null {
  return cachedCollectionId;
}

async function findFavoritesCollectionId(): Promise<string | null> {
  if (cachedCollectionId) return cachedCollectionId;

  const { data } = await supabase
    .from('collections')
    .select('id')
    .eq('name', FAVORITES_NAME)
    .maybeSingle();

  if (data) cachedCollectionId = data.id;
  return cachedCollectionId;
}

async function getOrCreateFavoritesCollectionId(): Promise<string> {
  const existing = await findFavoritesCollectionId();
  if (existing) return existing;

  const { data, error } = await supabase
    .from('collections')
    .insert({ name: FAVORITES_NAME, description: 'Images you favourited' })
    .select('id')
    .single();

  if (error) {
    // Another tab/request may have created it concurrently - look it up again
    const retry = await findFavoritesCollectionId();
    if (retry) return retry;
    throw error;
  }

  cachedCollectionId = data.id;
  return data.id;
}

/** All image ids currently in the Favourites collection. */
export async function fetchFavoriteImageIds(): Promise<Set<string>> {
  const collectionId = await findFavoritesCollectionId();
  if (!collectionId) return new Set();

  const ids = new Set<string>();
  const pageSize = 1000;
  for (let offset = 0; ; offset += pageSize) {
    const { data, error } = await supabase
      .from('collection_images')
      .select('image_id')
      .eq('collection_id', collectionId)
      .range(offset, offset + pageSize - 1);

    if (error || !data) break;
    data.forEach((row) => ids.add(row.image_id));
    if (data.length < pageSize) break;
  }

  return ids;
}

/** Add or remove an image from the Favourites collection. */
export async function setFavorite(imageId: string, favorite: boolean): Promise<void> {
  const collectionId = await getOrCreateFavoritesCollectionId();

  if (favorite) {
    const { error } = await supabase
      .from('collection_images')
      .upsert(
        { collection_id: collectionId, image_id: imageId },
        { onConflict: 'collection_id,image_id', ignoreDuplicates: true }
      );
    if (error) throw error;
  } else {
    const { error } = await supabase
      .from('collection_images')
      .delete()
      .eq('collection_id', collectionId)
      .eq('image_id', imageId);
    if (error) throw error;
  }
}

/** Add or remove many images from the Favourites collection at once. */
export async function setFavorites(imageIds: string[], favorite: boolean): Promise<void> {
  if (imageIds.length === 0) return;
  const collectionId = await getOrCreateFavoritesCollectionId();

  // Chunked so the `in (...)` filter stays well under URL length limits
  for (let i = 0; i < imageIds.length; i += 100) {
    const chunk = imageIds.slice(i, i + 100);
    const { error } = favorite
      ? await supabase.from('collection_images').upsert(
          chunk.map((imageId) => ({ collection_id: collectionId, image_id: imageId })),
          { onConflict: 'collection_id,image_id', ignoreDuplicates: true }
        )
      : await supabase
          .from('collection_images')
          .delete()
          .eq('collection_id', collectionId)
          .in('image_id', chunk);
    if (error) throw error;
  }
}
