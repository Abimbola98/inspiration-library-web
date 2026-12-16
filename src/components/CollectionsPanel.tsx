'use client';

/**
 * CollectionsPanel Component
 * 
 * Slide-out panel for managing collections/moodboards.
 * - View all collections
 * - Create new collections
 * - Add images to collections: in add mode each collection toggles between
 *   Add and Added, and the panel stays open so an image can be added to
 *   several collections in one go
 */

import { useState, useEffect } from 'react';
import { supabase, Collection } from '@/lib/supabase';
import { thumbUrlFor } from '@/lib/thumbnails';
import { useToast } from './Toast';

type CollectionsPanelProps = {
  isOpen: boolean;
  onClose: () => void;
  // If provided, we're adding these images to collections
  imageIdsToAdd?: string[];
  // Called after each add/remove so the parent can refresh what it shows
  onMembershipChange?: () => void;
  // If provided, each collection gets a "View" action that filters the grid
  onViewCollection?: (collectionId: string) => void;
};

export default function CollectionsPanel({
  isOpen,
  onClose,
  imageIdsToAdd,
  onMembershipChange,
  onViewCollection,
}: CollectionsPanelProps) {
  const { showToast } = useToast();
  const [collections, setCollections] = useState<Collection[]>([]);
  const [loading, setLoading] = useState(true);
  const [creating, setCreating] = useState(false);
  const [newName, setNewName] = useState('');
  // Add mode: how many of the images are already in each collection
  const [memberCounts, setMemberCounts] = useState<Map<string, number>>(new Map());
  const [busyId, setBusyId] = useState<string | null>(null);

  // Drag-and-drop reordering
  const [dragIndex, setDragIndex] = useState<number | null>(null);
  const [overIndex, setOverIndex] = useState<number | null>(null);

  function handleDrop(targetIndex: number) {
    setOverIndex(null);
    if (dragIndex === null || dragIndex === targetIndex) {
      setDragIndex(null);
      return;
    }
    const reordered = [...collections];
    const [moved] = reordered.splice(dragIndex, 1);
    reordered.splice(targetIndex, 0, moved);
    setDragIndex(null);
    setCollections(reordered);
    persistOrder(reordered);
  }

  // Write the new order back as `position` values (best-effort)
  async function persistOrder(ordered: Collection[]) {
    const results = await Promise.all(
      ordered.map((c, i) =>
        supabase.from('collections').update({ position: i }).eq('id', c.id)
      )
    );
    const failed = results.find((r) => r.error);
    if (failed?.error) {
      if (/position|column/i.test(failed.error.message)) {
        showToast('Run the collection-order migration to save ordering', 'error');
      } else {
        showToast('Failed to save new order', 'error');
      }
    }
  }

  const imageKey = imageIdsToAdd?.join(',') ?? '';

  useEffect(() => {
    if (isOpen) {
      fetchCollections();
      fetchMembership();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isOpen, imageKey]);

  // Count, per collection, how many of the images being added are already in it
  async function fetchMembership() {
    const ids = imageIdsToAdd ?? [];
    const counts = new Map<string, number>();
    for (let i = 0; i < ids.length; i += 100) {
      const chunk = ids.slice(i, i + 100);
      for (let offset = 0; ; offset += 1000) {
        const { data, error } = await supabase
          .from('collection_images')
          .select('collection_id')
          .in('image_id', chunk)
          .range(offset, offset + 999);
        if (error || !data) break;
        data.forEach((row) =>
          counts.set(row.collection_id, (counts.get(row.collection_id) ?? 0) + 1)
        );
        if (data.length < 1000) break;
      }
    }
    setMemberCounts(counts);
  }

  async function fetchCollections() {
    // Only show the loading state on first load; refreshes happen in place
    if (collections.length === 0) setLoading(true);

    // Fetch collections with image count, ordered by manual position (nulls
    // last) then most-recently-updated. Falls back if the `position` column
    // hasn't been added yet.
    const selectCols = `
        *,
        collection_images(count)
      `;
    let { data: collectionsData, error } = await supabase
      .from('collections')
      .select(selectCols)
      .order('position', { ascending: true, nullsFirst: false })
      .order('updated_at', { ascending: false });

    if (error && /position|column/i.test(error.message)) {
      ({ data: collectionsData, error } = await supabase
        .from('collections')
        .select(selectCols)
        .order('updated_at', { ascending: false }));
    }

    if (error) {
      console.error('Error fetching collections:', error);
      setLoading(false);
      return;
    }

    // Get cover images
    const collectionsWithCovers = await Promise.all(
      (collectionsData || []).map(async (col: any) => {
        let coverUrl = null;
        if (col.cover_image_id) {
          const { data: coverImage } = await supabase
            .from('images')
            .select('r2_url')
            .eq('id', col.cover_image_id)
            .single();
          coverUrl = coverImage?.r2_url;
        } else {
          // Get first image in collection as cover
          const { data: firstImage } = await supabase
            .from('collection_images')
            .select('image_id, images(r2_url)')
            .eq('collection_id', col.id)
            .limit(1)
            .single();
          coverUrl = (firstImage as any)?.images?.r2_url;
        }
        
        return {
          ...col,
          cover_image_url: coverUrl,
          image_count: col.collection_images?.[0]?.count || 0,
        };
      })
    );

    setCollections(collectionsWithCovers);
    setLoading(false);
  }

  async function createCollection() {
    if (!newName.trim()) return;
    
    setCreating(true);
    
    const { data, error } = await supabase
      .from('collections')
      .insert({ name: newName.trim() })
      .select()
      .single();

    if (error) {
      console.error('Error creating collection:', error);
      showToast('Failed to create collection', 'error');
    } else {
      setNewName('');
      // In add mode, put the images straight into the new collection
      if (imageIdsToAdd && imageIdsToAdd.length > 0 && data) {
        await setMembership(data.id, data.name, true, 0);
      }
      fetchCollections();
    }

    setCreating(false);
  }

  // Add the images to a collection, or remove them from it
  async function setMembership(
    collectionId: string,
    collectionName: string,
    add: boolean,
    previousCount: number
  ) {
    const ids = imageIdsToAdd ?? [];
    if (ids.length === 0) return;
    setBusyId(collectionId);

    let failed = false;
    for (let i = 0; i < ids.length && !failed; i += 100) {
      const chunk = ids.slice(i, i + 100);
      const { error } = add
        ? await supabase.from('collection_images').upsert(
            chunk.map((imageId) => ({ collection_id: collectionId, image_id: imageId })),
            { onConflict: 'collection_id,image_id', ignoreDuplicates: true }
          )
        : await supabase
            .from('collection_images')
            .delete()
            .eq('collection_id', collectionId)
            .in('image_id', chunk);
      if (error) {
        console.error(`Error ${add ? 'adding to' : 'removing from'} collection:`, error);
        failed = true;
      }
    }

    if (failed) {
      showToast(`Failed to ${add ? 'add to' : 'remove from'} ${collectionName}`, 'error');
      fetchMembership();
    } else {
      setMemberCounts((prev) => new Map(prev).set(collectionId, add ? ids.length : 0));
      const delta = add ? ids.length - previousCount : -previousCount;
      setCollections((prev) =>
        prev.map((c) =>
          c.id === collectionId ? { ...c, image_count: Math.max(0, (c.image_count ?? 0) + delta) } : c
        )
      );
      const what = ids.length === 1 ? '' : `${ids.length.toLocaleString()} images `;
      showToast(add ? `Added ${what}to ${collectionName}` : `Removed ${what}from ${collectionName}`, 'success');
      onMembershipChange?.();
    }

    setBusyId(null);
  }

  async function deleteCollection(collectionId: string) {
    if (!confirm('Delete this collection? Images will not be deleted.')) return;
    
    const { error } = await supabase
      .from('collections')
      .delete()
      .eq('id', collectionId);

    if (error) {
      console.error('Error deleting collection:', error);
      showToast('Failed to delete collection', 'error');
    } else {
      showToast('Collection deleted', 'success');
      fetchCollections();
    }
  }

  if (!isOpen) return null;

  const isAddMode = imageIdsToAdd && imageIdsToAdd.length > 0;

  return (
    <div className="fixed inset-0 z-50 flex justify-end">
      {/* Backdrop */}
      <div 
        className="absolute inset-0 bg-black/50"
        onClick={onClose}
      />
      
      {/* Panel */}
      <div className="relative w-full max-w-md bg-neutral-900 h-full overflow-y-auto">
        {/* Header */}
        <div className="sticky top-0 bg-neutral-900 border-b border-neutral-800 p-4 flex items-center justify-between">
          <div>
            <h2 className="text-lg font-medium text-white">
              {isAddMode
                ? imageIdsToAdd.length === 1
                  ? 'Add to collections'
                  : `Add ${imageIdsToAdd.length.toLocaleString()} images to collections`
                : 'Collections'}
            </h2>
            {isAddMode && (
              <p className="text-neutral-500 text-xs mt-0.5">
                Pick as many as you like — tap again to remove.
              </p>
            )}
          </div>
          {isAddMode ? (
            <button
              onClick={onClose}
              className="px-4 py-1.5 bg-white text-black rounded-lg text-sm font-medium hover:bg-neutral-200 transition-colors"
            >
              Done
            </button>
          ) : (
            <button
              onClick={onClose}
              aria-label="Close"
              className="p-2 hover:bg-neutral-800 rounded-lg transition-colors"
            >
              <svg className="w-5 h-5 text-neutral-400" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
              </svg>
            </button>
          )}
        </div>

        {/* Create new collection */}
        <div className="p-4 border-b border-neutral-800">
          <div className="flex gap-2">
            <input
              type="text"
              value={newName}
              onChange={(e) => setNewName(e.target.value)}
              placeholder="New collection name..."
              className="flex-1 px-3 py-2 bg-neutral-800 border border-neutral-700 rounded-lg text-white text-sm focus:outline-none focus:border-neutral-500"
              onKeyDown={(e) => e.key === 'Enter' && createCollection()}
            />
            <button
              onClick={createCollection}
              disabled={creating || !newName.trim()}
              className="px-4 py-2 bg-white text-black rounded-lg text-sm font-medium hover:bg-neutral-200 disabled:opacity-50 transition-colors"
            >
              {creating ? '...' : 'Create'}
            </button>
          </div>
        </div>

        {/* Collections list */}
        <div className="p-4">
          {loading ? (
            <div className="text-neutral-500 text-center py-8">Loading...</div>
          ) : collections.length === 0 ? (
            <div className="text-neutral-500 text-center py-8">
              No collections yet. Create one above.
            </div>
          ) : (
            <div className="space-y-3">
              {collections.map((collection, index) => (
                <div
                  key={collection.id}
                  draggable={!isAddMode}
                  onDragStart={() => !isAddMode && setDragIndex(index)}
                  onDragOver={(e) => {
                    if (isAddMode || dragIndex === null) return;
                    e.preventDefault();
                    setOverIndex(index);
                  }}
                  onDrop={(e) => {
                    if (isAddMode) return;
                    e.preventDefault();
                    handleDrop(index);
                  }}
                  onDragEnd={() => {
                    setDragIndex(null);
                    setOverIndex(null);
                  }}
                  className={`flex items-center gap-3 p-3 bg-neutral-800 rounded-lg group transition-all ${
                    dragIndex === index ? 'opacity-40' : ''
                  } ${
                    overIndex === index && dragIndex !== index
                      ? 'ring-2 ring-blue-500'
                      : ''
                  }`}
                >
                  {/* Drag handle (manage mode only) */}
                  {!isAddMode && (
                    <span className="flex-shrink-0 text-neutral-500 cursor-grab active:cursor-grabbing touch-none" aria-hidden="true">
                      <svg className="w-4 h-4" fill="currentColor" viewBox="0 0 24 24">
                        <circle cx="9" cy="6" r="1.5" />
                        <circle cx="15" cy="6" r="1.5" />
                        <circle cx="9" cy="12" r="1.5" />
                        <circle cx="15" cy="12" r="1.5" />
                        <circle cx="9" cy="18" r="1.5" />
                        <circle cx="15" cy="18" r="1.5" />
                      </svg>
                    </span>
                  )}

                  {/* Cover image */}
                  <div className="w-16 h-16 rounded bg-neutral-700 overflow-hidden flex-shrink-0">
                    {collection.cover_image_url ? (
                      <img
                        src={thumbUrlFor(collection.cover_image_url) ?? collection.cover_image_url}
                        alt=""
                        className="w-full h-full object-cover"
                        onError={(e) => {
                          // No thumbnail yet — fall back to the original
                          const original = collection.cover_image_url!;
                          if (e.currentTarget.src !== original) e.currentTarget.src = original;
                        }}
                      />
                    ) : (
                      <div className="w-full h-full flex items-center justify-center">
                        <svg className="w-6 h-6 text-neutral-500" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.5} d="M4 16l4.586-4.586a2 2 0 012.828 0L16 16m-2-2l1.586-1.586a2 2 0 012.828 0L20 14m-6-6h.01M6 20h12a2 2 0 002-2V6a2 2 0 00-2-2H6a2 2 0 00-2 2v12a2 2 0 002 2z" />
                        </svg>
                      </div>
                    )}
                  </div>

                  {/* Info */}
                  <div className="flex-1 min-w-0">
                    <h3 className="text-white font-medium truncate">{collection.name}</h3>
                    <p className="text-neutral-400 text-sm">
                      {collection.image_count} image{collection.image_count !== 1 ? 's' : ''}
                    </p>
                  </div>

                  {/* Actions */}
                  {isAddMode ? (
                    (() => {
                      const total = imageIdsToAdd.length;
                      const inCount = memberCounts.get(collection.id) ?? 0;
                      const added = inCount >= total;
                      const busy = busyId === collection.id;
                      return (
                        <button
                          onClick={() => setMembership(collection.id, collection.name, !added, inCount)}
                          disabled={busy}
                          aria-pressed={added}
                          title={added ? `Remove from ${collection.name}` : `Add to ${collection.name}`}
                          className={`group/toggle flex-shrink-0 min-w-[92px] px-3 py-1.5 rounded text-sm font-medium transition-colors disabled:opacity-50 flex items-center justify-center gap-1 ${
                            added
                              ? 'bg-green-900/50 text-green-300 hover:bg-red-900/50 hover:text-red-300'
                              : 'bg-blue-600 text-white hover:bg-blue-500'
                          }`}
                        >
                          {busy ? (
                            '…'
                          ) : added ? (
                            <>
                              <span className="group-hover/toggle:hidden">✓ Added</span>
                              <span className="hidden group-hover/toggle:inline">Remove</span>
                            </>
                          ) : inCount > 0 ? (
                            `Add (${inCount}/${total})`
                          ) : (
                            '+ Add'
                          )}
                        </button>
                      );
                    })()
                  ) : (
                    <div className="flex items-center gap-1 flex-shrink-0">
                      {onViewCollection && (
                        <button
                          onClick={() => {
                            onViewCollection(collection.id);
                            onClose();
                          }}
                          className="px-3 py-1.5 bg-neutral-700 text-white rounded text-sm font-medium hover:bg-neutral-600 transition-colors"
                        >
                          View
                        </button>
                      )}
                      <button
                        onClick={() => deleteCollection(collection.id)}
                        aria-label="Delete collection"
                        className="p-2 text-neutral-500 hover:text-red-400 opacity-0 group-hover:opacity-100 transition-all"
                      >
                        <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 7l-.867 12.142A2 2 0 0116.138 21H7.862a2 2 0 01-1.995-1.858L5 7m5 4v6m4-6v6m1-10V4a1 1 0 00-1-1h-4a1 1 0 00-1 1v3M4 7h16" />
                        </svg>
                      </button>
                    </div>
                  )}
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
