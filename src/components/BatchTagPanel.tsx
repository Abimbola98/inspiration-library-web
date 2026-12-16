'use client';

/**
 * BatchTagPanel Component
 * 
 * Fixed panel for acting on several selected images at once:
 * - batch tagging across all five tag categories + artist
 * - add to a collection
 * - favourite / unfavourite
 * - delete (confirmation lives in the parent)
 */

import { useState } from 'react';
import { supabase } from '@/lib/supabase';
import { useToast } from './Toast';
import TagInput from './TagInput';
import CollectionsPanel from './CollectionsPanel';

type BatchTagPanelProps = {
  selectedImageIds: string[];
  onComplete: () => void;
  onCancel: () => void;
  // Bulk actions owned by the grid
  allFavorited: boolean;
  onToggleFavorite: () => void;
  onDelete: () => void;
  onCollectionsChanged?: () => void;
  busy?: boolean;
};

export default function BatchTagPanel({
  selectedImageIds,
  onComplete,
  onCancel,
  allFavorited,
  onToggleFavorite,
  onDelete,
  onCollectionsChanged,
  busy = false,
}: BatchTagPanelProps) {
  const { showToast } = useToast();
  const [artist, setArtist] = useState('');
  const [subjects, setSubjects] = useState<string[]>([]);
  const [techniques, setTechniques] = useState<string[]>([]);
  const [mediums, setMediums] = useState<string[]>([]);
  const [sources, setSources] = useState<string[]>([]);
  const [genres, setGenres] = useState<string[]>([]);
  const [loading, setLoading] = useState(false);
  const [showCollections, setShowCollections] = useState(false);

  async function handleApply() {
    setLoading(true);

    try {
      // Update artist if provided
      if (artist) {
        await supabase
          .from('images')
          .update({ artist })
          .in('id', selectedImageIds);
      }

      // Helper function to add tags to images
      async function addTags(
        tableName: string,
        tagTableName: string,
        idColumn: string,
        tags: string[]
      ) {
        if (tags.length === 0) return;

        // Get tag IDs
        const { data: tagRecords } = await supabase
          .from(tagTableName)
          .select('id, name')
          .in('name', tags);

        if (!tagRecords || tagRecords.length === 0) return;

        // Create image-tag pairs for all selected images
        const inserts: { image_id: string; [key: string]: string }[] = [];
        for (const imageId of selectedImageIds) {
          for (const tag of tagRecords) {
            inserts.push({
              image_id: imageId,
              [idColumn]: tag.id,
            });
          }
        }

        // Upsert to avoid duplicates
        await supabase
          .from(tableName)
          .upsert(inserts, {
            onConflict: `image_id,${idColumn}`,
            ignoreDuplicates: true,
          });
      }

      // Add all tag types
      await Promise.all([
        addTags('image_subjects', 'subjects', 'subject_id', subjects),
        addTags('image_techniques', 'techniques', 'technique_id', techniques),
        addTags('image_mediums', 'mediums', 'medium_id', mediums),
        addTags('image_sources', 'sources', 'source_id', sources),
        addTags('image_genres', 'genres', 'genre_id', genres),
      ]);

      const count = selectedImageIds.length;
      showToast(`Tagged ${count.toLocaleString()} image${count === 1 ? '' : 's'}`, 'success');
      onComplete();
    } catch (error) {
      console.error('Error applying batch tags:', error);
      showToast('Failed to apply tags', 'error');
    } finally {
      setLoading(false);
    }
  }

  const hasChanges = artist || subjects.length > 0 || techniques.length > 0 || mediums.length > 0 || sources.length > 0 || genres.length > 0;

  return (
    <div className="fixed bottom-0 left-0 right-0 z-40 bg-neutral-900 border-t border-neutral-700 p-4 shadow-2xl">
      <div className="max-w-7xl mx-auto">
        <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
          <span className="text-white text-sm font-medium">
            {selectedImageIds.length.toLocaleString()} selected
          </span>
          <div className="flex items-center gap-2">
            <button
              onClick={onToggleFavorite}
              disabled={busy}
              className={`py-1.5 px-3 rounded text-sm font-medium transition-colors flex items-center gap-1.5 disabled:opacity-50 ${
                allFavorited
                  ? 'bg-yellow-900/50 text-yellow-300 hover:bg-yellow-900/70'
                  : 'bg-neutral-700 text-white hover:bg-neutral-600'
              }`}
            >
              <svg className="w-4 h-4" fill={allFavorited ? 'currentColor' : 'none'} stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M11.049 2.927c.3-.921 1.603-.921 1.902 0l1.519 4.674a1 1 0 00.95.69h4.915c.969 0 1.371 1.24.588 1.81l-3.976 2.888a1 1 0 00-.363 1.118l1.518 4.674c.3.922-.755 1.688-1.538 1.118l-3.976-2.888a1 1 0 00-1.176 0l-3.976 2.888c-.783.57-1.838-.197-1.538-1.118l1.518-4.674a1 1 0 00-.363-1.118L2.98 9.11c-.783-.57-.38-1.81.588-1.81h4.914a1 1 0 00.951-.69l1.519-4.674z" />
              </svg>
              {allFavorited ? 'Unfavourite' : 'Favourite'}
            </button>
            <button
              onClick={onDelete}
              disabled={busy}
              className="py-1.5 px-3 bg-red-900/50 text-red-300 rounded text-sm font-medium hover:bg-red-900/70 transition-colors flex items-center gap-1.5 disabled:opacity-50"
            >
              <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 7l-.867 12.142A2 2 0 0116.138 21H7.862a2 2 0 01-1.995-1.858L5 7m5 4v6m4-6v6m1-10V4a1 1 0 00-1-1h-4a1 1 0 00-1 1v3M4 7h16" />
              </svg>
              Delete
            </button>
            <button
              onClick={onCancel}
              className="text-neutral-400 hover:text-white text-sm px-2"
            >
              Cancel
            </button>
          </div>
        </div>

        <div className="grid grid-cols-2 md:grid-cols-4 lg:grid-cols-7 gap-3">
          {/* Artist */}
          <div>
            <label className="text-neutral-400 text-xs block mb-1">Artist</label>
            <input
              type="text"
              value={artist}
              onChange={(e) => setArtist(e.target.value)}
              className="w-full px-2 py-1.5 bg-neutral-800 border border-neutral-700 rounded text-white text-sm focus:outline-none focus:border-neutral-500"
              placeholder="Artist name"
            />
          </div>

          {/* Subjects */}
          <div>
            <label className="text-neutral-400 text-xs block mb-1">Subjects</label>
            <TagInput
              category="subjects"
              selectedTags={subjects}
              onChange={setSubjects}
              placeholder="Add subjects..."
              dropUp
            />
          </div>

          {/* Techniques */}
          <div>
            <label className="text-neutral-400 text-xs block mb-1">Techniques</label>
            <TagInput
              category="techniques"
              selectedTags={techniques}
              onChange={setTechniques}
              placeholder="Add techniques..."
              dropUp
            />
          </div>

          {/* Mediums */}
          <div>
            <label className="text-neutral-400 text-xs block mb-1">Mediums</label>
            <TagInput
              category="mediums"
              selectedTags={mediums}
              onChange={setMediums}
              placeholder="Add mediums..."
              dropUp
            />
          </div>

          {/* Sources */}
          <div>
            <label className="text-neutral-400 text-xs block mb-1">Sources</label>
            <TagInput
              category="sources"
              selectedTags={sources}
              onChange={setSources}
              placeholder="Add sources..."
              dropUp
            />
          </div>

          {/* Genres */}
          <div>
            <label className="text-neutral-400 text-xs block mb-1">Genres</label>
            <TagInput
              category="genres"
              selectedTags={genres}
              onChange={setGenres}
              placeholder="Add genres..."
              dropUp
            />
          </div>

          {/* Apply button */}
          <div className="flex items-end gap-2">
            <button
              onClick={() => setShowCollections(true)}
              className="py-1.5 px-3 bg-neutral-700 text-white rounded font-medium text-sm hover:bg-neutral-600 transition-colors flex items-center gap-1"
            >
              <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 6v6m0 0v6m0-6h6m-6 0H6" />
              </svg>
              Collection
            </button>
            <button
              onClick={handleApply}
              disabled={loading || !hasChanges}
              className="py-1.5 px-4 bg-white text-black rounded font-medium text-sm hover:bg-neutral-200 transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
            >
              {loading ? 'Applying...' : 'Apply Tags'}
            </button>
          </div>
        </div>
      </div>

      {/* Collections Panel */}
      <CollectionsPanel
        isOpen={showCollections}
        onClose={() => setShowCollections(false)}
        imageIdsToAdd={selectedImageIds}
        onAddComplete={() => {
          setShowCollections(false);
          onCollectionsChanged?.();
        }}
      />
    </div>
  );
}
