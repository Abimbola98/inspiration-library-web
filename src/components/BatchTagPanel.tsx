'use client';

/**
 * BatchTagPanel Component
 * 
 * Fixed panel for batch tagging multiple images.
 * Supports all five tag categories: Subjects, Techniques, Mediums, Sources, Genres
 */

import { useState } from 'react';
import { supabase } from '@/lib/supabase';
import TagInput from './TagInput';
import CollectionsPanel from './CollectionsPanel';

type BatchTagPanelProps = {
  selectedImageIds: string[];
  onComplete: () => void;
  onCancel: () => void;
};

export default function BatchTagPanel({
  selectedImageIds,
  onComplete,
  onCancel,
}: BatchTagPanelProps) {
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

      onComplete();
    } catch (error) {
      console.error('Error applying batch tags:', error);
      alert('Failed to apply tags');
    } finally {
      setLoading(false);
    }
  }

  const hasChanges = artist || subjects.length > 0 || techniques.length > 0 || mediums.length > 0 || sources.length > 0 || genres.length > 0;

  return (
    <div className="fixed bottom-0 left-0 right-0 z-40 bg-neutral-900 border-t border-neutral-700 p-4 shadow-2xl">
      <div className="max-w-7xl mx-auto">
        <div className="flex items-center justify-between mb-3">
          <span className="text-white text-sm font-medium">
            Tagging {selectedImageIds.length.toLocaleString()} images
          </span>
          <button
            onClick={onCancel}
            className="text-neutral-400 hover:text-white text-sm"
          >
            Cancel
          </button>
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
        onAddComplete={() => setShowCollections(false)}
      />
    </div>
  );
}
