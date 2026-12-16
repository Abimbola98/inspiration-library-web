'use client';

/**
 * Lightbox Component
 * 
 * View and edit image metadata including:
 * - Filename
 * - Artist
 * - Notes
 * - Five tag categories: Subjects, Techniques, Mediums, Sources, Genres
 */

import { useEffect, useCallback, useRef, useState } from 'react';
import NextImage from 'next/image';
import { supabase, Image } from '@/lib/supabase';
import { thumbUrlFor } from '@/lib/thumbnails';
import { useToast } from './Toast';
import TagInput from './TagInput';
import CollectionsPanel from './CollectionsPanel';

type LightboxProps = {
  image: Image;
  onClose: () => void;
  onUpdate?: (updatedImage: Image) => void;
  onDelete?: (deletedImageId: string) => void;
  isFavorite?: boolean;
  onToggleFavorite?: () => void;
  onPrev?: () => void;
  onNext?: () => void;
  index?: number;
  total?: number;
};

export default function Lightbox({
  image,
  onClose,
  onUpdate,
  onDelete,
  isFavorite = false,
  onToggleFavorite,
  onPrev,
  onNext,
  index,
  total,
}: LightboxProps) {
  const { showToast } = useToast();
  const [isEditing, setIsEditing] = useState(false);
  const [showCollections, setShowCollections] = useState(false);
  const [showDeleteConfirm, setShowDeleteConfirm] = useState(false);
  // Whether the current image has finished loading (for the nav loading state)
  const [imgLoaded, setImgLoaded] = useState(false);
  const imgRef = useRef<HTMLImageElement | null>(null);

  // Form state
  const [filename, setFilename] = useState(image.filename || '');
  const [artist, setArtist] = useState(image.artist || '');
  const [notes, setNotes] = useState(image.notes || '');
  const [subjects, setSubjects] = useState<string[]>([]);
  const [techniques, setTechniques] = useState<string[]>([]);
  const [mediums, setMediums] = useState<string[]>([]);
  const [sources, setSources] = useState<string[]>([]);
  const [genres, setGenres] = useState<string[]>([]);
  
  // Collections this image belongs to
  const [imageCollections, setImageCollections] = useState<{ id: string; name: string }[]>([]);
  const [removingCollectionId, setRemovingCollectionId] = useState<string | null>(null);

  // Loading states
  const [loading, setLoading] = useState(false);
  const [tagsLoading, setTagsLoading] = useState(true);

  // Reset per-image state when navigating prev/next (the component is no longer
  // remounted per image, so state initializers don't re-run on their own)
  useEffect(() => {
    setFilename(image.filename || '');
    setArtist(image.artist || '');
    setNotes(image.notes || '');
    setIsEditing(false);
    // Reveal immediately if the image is already cached, else wait for onLoad
    setImgLoaded(Boolean(imgRef.current?.complete));
  }, [image.id, image.filename, image.artist, image.notes]);

  // Fetch existing tags on mount
  useEffect(() => {
    async function fetchImageTags() {
      setTagsLoading(true);
      
      const [
        { data: subjectData },
        { data: techniqueData },
        { data: mediumData },
        { data: sourceData },
        { data: genreData }
      ] = await Promise.all([
        supabase
          .from('image_subjects')
          .select('subject_id, subjects(name)')
          .eq('image_id', image.id),
        supabase
          .from('image_techniques')
          .select('technique_id, techniques(name)')
          .eq('image_id', image.id),
        supabase
          .from('image_mediums')
          .select('medium_id, mediums(name)')
          .eq('image_id', image.id),
        supabase
          .from('image_sources')
          .select('source_id, sources(name)')
          .eq('image_id', image.id),
        supabase
          .from('image_genres')
          .select('genre_id, genres(name)')
          .eq('image_id', image.id),
      ]);
      
      setSubjects(subjectData?.map((row: any) => row.subjects?.name).filter(Boolean) || []);
      setTechniques(techniqueData?.map((row: any) => row.techniques?.name).filter(Boolean) || []);
      setMediums(mediumData?.map((row: any) => row.mediums?.name).filter(Boolean) || []);
      setSources(sourceData?.map((row: any) => row.sources?.name).filter(Boolean) || []);
      setGenres(genreData?.map((row: any) => row.genres?.name).filter(Boolean) || []);
      
      setTagsLoading(false);
    }
    
    fetchImageTags();
  }, [image.id]);

  // Fetch which collections this image is in
  const fetchImageCollections = useCallback(async () => {
    const { data } = await supabase
      .from('collection_images')
      .select('collections(id, name)')
      .eq('image_id', image.id);

    setImageCollections(
      (data || [])
        .map((row: any) => row.collections)
        .filter(Boolean)
        .map((c: any) => ({ id: c.id, name: c.name }))
    );
  }, [image.id]);

  useEffect(() => {
    fetchImageCollections();
  }, [fetchImageCollections]);

  // Remove this image from a collection
  async function removeFromCollection(collectionId: string, collectionName: string) {
    setRemovingCollectionId(collectionId);
    const { error } = await supabase
      .from('collection_images')
      .delete()
      .eq('collection_id', collectionId)
      .eq('image_id', image.id);

    if (error) {
      console.error('Error removing from collection:', error);
      showToast('Failed to remove from collection', 'error');
    } else {
      setImageCollections((prev) => prev.filter((c) => c.id !== collectionId));
      showToast(`Removed from ${collectionName}`, 'success');
    }
    setRemovingCollectionId(null);
  }

  // Escape to close, arrows to navigate (only if not editing)
  const handleKeyDown = useCallback(
    (e: KeyboardEvent) => {
      if (isEditing) return;
      if (e.key === 'Escape') {
        // Close an open sub-overlay first, falling back to the lightbox itself
        if (showDeleteConfirm) {
          setShowDeleteConfirm(false);
        } else if (showCollections) {
          setShowCollections(false);
        } else {
          onClose();
        }
      } else if (!showCollections && !showDeleteConfirm) {
        if (e.key === 'ArrowLeft' && onPrev) onPrev();
        if (e.key === 'ArrowRight' && onNext) onNext();
      }
    },
    [onClose, isEditing, onPrev, onNext, showCollections, showDeleteConfirm]
  );

  useEffect(() => {
    document.addEventListener('keydown', handleKeyDown);
    document.body.style.overflow = 'hidden';
    
    return () => {
      document.removeEventListener('keydown', handleKeyDown);
      document.body.style.overflow = 'unset';
    };
  }, [handleKeyDown]);

  // Save changes
  async function handleSave() {
    setLoading(true);
    
    try {
      // Update main image record
      const { error: updateError } = await supabase
        .from('images')
        .update({
          filename: filename || image.filename,
          artist: artist || null,
          notes: notes || null,
        })
        .eq('id', image.id);
      
      if (updateError) throw updateError;

      // Helper to update tag associations
      async function updateTags(
        tableName: string,
        tagTableName: string,
        idColumn: string,
        tags: string[]
      ) {
        await supabase.from(tableName).delete().eq('image_id', image.id);
        
        if (tags.length > 0) {
          const { data: tagRecords } = await supabase
            .from(tagTableName)
            .select('id, name')
            .in('name', tags);
          
          if (tagRecords && tagRecords.length > 0) {
            const inserts = tagRecords.map((t) => ({
              image_id: image.id,
              [idColumn]: t.id,
            }));
            await supabase.from(tableName).insert(inserts);
          }
        }
      }

      await Promise.all([
        updateTags('image_subjects', 'subjects', 'subject_id', subjects),
        updateTags('image_techniques', 'techniques', 'technique_id', techniques),
        updateTags('image_mediums', 'mediums', 'medium_id', mediums),
        updateTags('image_sources', 'sources', 'source_id', sources),
        updateTags('image_genres', 'genres', 'genre_id', genres),
      ]);

      if (onUpdate) {
        onUpdate({
          ...image,
          filename: filename || image.filename,
          artist: artist || null,
          notes: notes || null,
        });
      }

      setIsEditing(false);
      showToast('Changes saved', 'success');
    } catch (error) {
      console.error('Error saving:', error);
      showToast('Failed to save changes', 'error');
    } finally {
      setLoading(false);
    }
  }

  function handleCancel() {
    setFilename(image.filename || '');
    setArtist(image.artist || '');
    setNotes(image.notes || '');
    setIsEditing(false);
  }

  async function handleDownload() {
    try {
      const response = await fetch(image.r2_url);
      const blob = await response.blob();
      const url = window.URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = filename || image.filename;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      window.URL.revokeObjectURL(url);
    } catch (error) {
      console.error('Download failed:', error);
    }
  }

  async function handleDelete() {
    setLoading(true);
    
    try {
      // Delete from junction tables first (in case no cascade)
      await Promise.all([
        supabase.from('image_subjects').delete().eq('image_id', image.id),
        supabase.from('image_techniques').delete().eq('image_id', image.id),
        supabase.from('image_mediums').delete().eq('image_id', image.id),
        supabase.from('image_sources').delete().eq('image_id', image.id),
        supabase.from('image_genres').delete().eq('image_id', image.id),
        supabase.from('collection_images').delete().eq('image_id', image.id),
      ]);
      
      // Delete the image record
      const { error } = await supabase
        .from('images')
        .delete()
        .eq('id', image.id);
      
      if (error) throw error;

      // Remove the file from R2 too. Non-fatal if it fails - the row is
      // already gone, the object just stays orphaned in the bucket.
      try {
        const response = await fetch('/api/delete-image', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ r2Url: image.r2_url }),
        });
        if (!response.ok) {
          console.warn('R2 file deletion failed:', await response.text());
        }
      } catch (r2Error) {
        console.warn('R2 file deletion failed:', r2Error);
      }

      // Notify parent and close
      if (onDelete) {
        onDelete(image.id);
      }
      showToast('Removed from library', 'success');
      onClose();
    } catch (error) {
      console.error('Delete failed:', error);
      showToast('Failed to delete image', 'error');
    } finally {
      setLoading(false);
      setShowDeleteConfirm(false);
    }
  }

  // Tag display colors
  const tagColors = {
    subjects: 'bg-blue-900/50 text-blue-300',
    techniques: 'bg-purple-900/50 text-purple-300',
    mediums: 'bg-green-900/50 text-green-300',
    sources: 'bg-teal-900/50 text-teal-300',
    genres: 'bg-orange-900/50 text-orange-300',
  };

  // Portrait images get more vertical room on mobile (where the layout stacks)
  const isPortrait = Boolean(image.width && image.height && image.height > image.width);

  // Small grid thumbnail, shown as a placeholder while the original loads
  const thumbUrl = thumbUrlFor(image.r2_url);

  return (
    <div
      className="fixed inset-0 z-50 bg-black/90 flex items-center justify-center p-2 md:p-4"
      // Only the backdrop closes the lightbox. Disable it while editing or
      // while a nested overlay (collections panel, delete dialog) is open —
      // otherwise clicks inside those bubble up here and dismiss the lightbox.
      onClick={isEditing || showCollections || showDeleteConfirm ? undefined : onClose}
    >
      <div
        className="lightbox-enter relative w-full h-full flex flex-col md:flex-row bg-neutral-900 rounded-xl overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Image container with close button inside — takes 2/3 of the popup on desktop.
            On mobile, portrait images get a taller box so they're not tiny. */}
        <div
          className={`relative flex-shrink-0 md:flex-shrink md:w-2/3 flex items-center justify-center bg-black md:h-full ${
            isPortrait ? 'h-[60vh]' : 'h-[35vh]'
          }`}
        >
          {/* Close button - now inside image area only */}
          <button
            onClick={onClose}
            className="absolute top-4 right-4 z-10 p-2 rounded-full bg-black/50 hover:bg-black/70 transition-colors"
            aria-label="Close"
          >
            <svg className="w-6 h-6 text-white" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
            </svg>
          </button>

          {/* Position counter */}
          {index && total ? (
            <div className="absolute top-4 left-4 z-10 px-2.5 py-1 rounded-full bg-black/50 text-white text-xs font-medium">
              {index} / {total.toLocaleString()}
            </div>
          ) : null}

          {/* While the full-size original loads, show its thumbnail (usually
              already cached from the grid) so the image appears instantly */}
          {!imgLoaded && thumbUrl && (
            // eslint-disable-next-line @next/next/no-img-element
            <img
              key={`thumb-${image.id}`}
              src={thumbUrl}
              alt=""
              aria-hidden="true"
              className="absolute inset-0 w-full h-full object-contain pointer-events-none"
            />
          )}

          {/* Loading spinner while the original decodes — centred when there's
              no thumbnail, small in the corner when the thumbnail is showing */}
          {!imgLoaded &&
            (thumbUrl ? (
              <div className="absolute bottom-4 right-4 z-10 w-5 h-5 border-2 border-white/30 border-t-white/90 rounded-full animate-spin" />
            ) : (
              <div className="absolute inset-0 flex items-center justify-center">
                <div className="w-8 h-8 border-2 border-white/30 border-t-white/90 rounded-full animate-spin" />
              </div>
            ))}

          <NextImage
            key={image.id}
            ref={imgRef}
            src={image.r2_url}
            alt={artist || 'Image'}
            fill
            sizes="(max-width: 768px) 100vw, 66vw"
            priority
            onLoad={() => setImgLoaded(true)}
            onError={() => setImgLoaded(true)}
            className={`object-contain transition-opacity duration-300 ${
              imgLoaded ? 'opacity-100' : 'opacity-0'
            }`}
          />

          {/* Prev / next navigation */}
          {onPrev && (
            <button
              onClick={onPrev}
              className="absolute left-4 top-1/2 -translate-y-1/2 z-10 p-2 rounded-full bg-black/50 hover:bg-black/70 transition-colors"
              aria-label="Previous image"
            >
              <svg className="w-6 h-6 text-white" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M15 19l-7-7 7-7" />
              </svg>
            </button>
          )}
          {onNext && (
            <button
              onClick={onNext}
              className="absolute right-4 top-1/2 -translate-y-1/2 z-10 p-2 rounded-full bg-black/50 hover:bg-black/70 transition-colors"
              aria-label="Next image"
            >
              <svg className="w-6 h-6 text-white" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 5l7 7-7 7" />
              </svg>
            </button>
          )}
        </div>

        {/* Details panel — takes the remaining 1/3 on desktop */}
        <div className="flex-1 md:flex-none w-full md:w-1/3 flex flex-col min-h-0 overflow-hidden">
          {/* Sticky header with filename and edit button */}
          <div className="sticky top-0 bg-neutral-900 p-6 pb-4 border-b border-neutral-800 z-10">
            <div className="flex items-start justify-between gap-2">
              {isEditing ? (
                <input
                  type="text"
                  value={filename}
                  onChange={(e) => setFilename(e.target.value)}
                  className="flex-1 text-lg font-medium text-white bg-neutral-800 border border-neutral-700 rounded px-2 py-1 focus:outline-none focus:border-neutral-500"
                />
              ) : (
                <h2 className="text-lg font-medium text-white break-words flex-1 line-clamp-2">
                  {filename}
                </h2>
              )}
              {!isEditing && (
                <button
                  onClick={() => setIsEditing(true)}
                  className="text-sm text-blue-400 hover:text-blue-300 whitespace-nowrap flex-shrink-0 py-1"
                >
                  Edit
                </button>
              )}
            </div>
          </div>

          {/* Scrollable content */}
          <div className="flex-1 overflow-y-auto p-6 pt-4">
            {isEditing ? (
              /* Edit Mode */
              <div className="space-y-4">
                <div>
                  <label className="text-neutral-400 text-sm block mb-1">Artist</label>
                  <input
                    type="text"
                    value={artist}
                    onChange={(e) => setArtist(e.target.value)}
                    className="w-full px-3 py-2 bg-neutral-800 border border-neutral-700 rounded-lg text-white focus:outline-none focus:border-neutral-500"
                    placeholder="Artist name"
                  />
                </div>

                <div>
                  <label className="text-neutral-400 text-sm block mb-1">Subjects</label>
                  <TagInput
                    category="subjects"
                    selectedTags={subjects}
                    onChange={setSubjects}
                    placeholder="Solo Portrait, Group Portrait..."
                  />
                </div>

                <div>
                  <label className="text-neutral-400 text-sm block mb-1">Techniques</label>
                  <TagInput
                    category="techniques"
                    selectedTags={techniques}
                    onChange={setTechniques}
                    placeholder="Camera Below, Camera Above..."
                  />
                </div>

                <div>
                  <label className="text-neutral-400 text-sm block mb-1">Mediums</label>
                  <TagInput
                    category="mediums"
                    selectedTags={mediums}
                    onChange={setMediums}
                    placeholder="Manga, Anime, Film..."
                  />
                </div>

                <div>
                  <label className="text-neutral-400 text-sm block mb-1">Sources</label>
                  <TagInput
                    category="sources"
                    selectedTags={sources}
                    onChange={setSources}
                    placeholder="Instagram, Pinterest..."
                  />
                </div>

                <div>
                  <label className="text-neutral-400 text-sm block mb-1">Genres</label>
                  <TagInput
                    category="genres"
                    selectedTags={genres}
                    onChange={setGenres}
                    placeholder="Sports, Music, Events..."
                  />
                </div>

                <div>
                  <label className="text-neutral-400 text-sm block mb-1">Notes</label>
                  <textarea
                    value={notes}
                    onChange={(e) => setNotes(e.target.value)}
                    rows={3}
                    className="w-full px-3 py-2 bg-neutral-800 border border-neutral-700 rounded-lg text-white focus:outline-none focus:border-neutral-500 resize-none"
                    placeholder="What I like about this, ideas to try..."
                  />
                </div>

                <div className="flex gap-2 pt-2">
                  <button
                    onClick={handleSave}
                    disabled={loading}
                    className="flex-1 py-2 px-4 bg-white text-black rounded-lg font-medium hover:bg-neutral-200 transition-colors disabled:opacity-50"
                  >
                    {loading ? 'Saving...' : 'Save'}
                  </button>
                  <button
                    onClick={handleCancel}
                    disabled={loading}
                    className="flex-1 py-2 px-4 bg-neutral-700 text-white rounded-lg font-medium hover:bg-neutral-600 transition-colors disabled:opacity-50"
                  >
                    Cancel
                  </button>
                </div>
              </div>
            ) : (
              /* View Mode */
              <div className="space-y-4 text-sm">
                {artist && (
                  <div>
                    <span className="text-neutral-400 block mb-1">Artist</span>
                    <span className="text-white">{artist}</span>
                  </div>
                )}

                {tagsLoading ? (
                  <div className="flex flex-wrap gap-1.5">
                    {['w-16', 'w-20', 'w-12', 'w-24', 'w-14'].map((w, i) => (
                      <div key={i} className={`h-5 ${w} rounded bg-neutral-800 animate-pulse`} />
                    ))}
                  </div>
                ) : (
                  <>
                    {subjects.length > 0 && (
                      <div>
                        <span className="text-neutral-400 block mb-1">Subjects</span>
                        <div className="flex flex-wrap gap-1">
                          {subjects.map((tag) => (
                            <span key={tag} className={`px-2 py-0.5 rounded text-xs ${tagColors.subjects}`}>
                              {tag}
                            </span>
                          ))}
                        </div>
                      </div>
                    )}

                    {techniques.length > 0 && (
                      <div>
                        <span className="text-neutral-400 block mb-1">Techniques</span>
                        <div className="flex flex-wrap gap-1">
                          {techniques.map((tag) => (
                            <span key={tag} className={`px-2 py-0.5 rounded text-xs ${tagColors.techniques}`}>
                              {tag}
                            </span>
                          ))}
                        </div>
                      </div>
                    )}

                    {mediums.length > 0 && (
                      <div>
                        <span className="text-neutral-400 block mb-1">Mediums</span>
                        <div className="flex flex-wrap gap-1">
                          {mediums.map((tag) => (
                            <span key={tag} className={`px-2 py-0.5 rounded text-xs ${tagColors.mediums}`}>
                              {tag}
                            </span>
                          ))}
                        </div>
                      </div>
                    )}

                    {sources.length > 0 && (
                      <div>
                        <span className="text-neutral-400 block mb-1">Sources</span>
                        <div className="flex flex-wrap gap-1">
                          {sources.map((tag) => (
                            <span key={tag} className={`px-2 py-0.5 rounded text-xs ${tagColors.sources}`}>
                              {tag}
                            </span>
                          ))}
                        </div>
                      </div>
                    )}

                    {genres.length > 0 && (
                      <div>
                        <span className="text-neutral-400 block mb-1">Genres</span>
                        <div className="flex flex-wrap gap-1">
                          {genres.map((tag) => (
                            <span key={tag} className={`px-2 py-0.5 rounded text-xs ${tagColors.genres}`}>
                              {tag}
                            </span>
                          ))}
                        </div>
                      </div>
                    )}
                  </>
                )}

                {notes && (
                  <div>
                    <span className="text-neutral-400 block mb-1">Notes</span>
                    <p className="text-white whitespace-pre-wrap">{notes}</p>
                  </div>
                )}

                {!artist && !notes && subjects.length === 0 && techniques.length === 0 && mediums.length === 0 && sources.length === 0 && genres.length === 0 && !tagsLoading && (
                  <p className="text-neutral-500 italic">
                    No metadata yet. Click Edit to add tags and notes.
                  </p>
                )}

                {/* Collections this image is in (with remove) */}
                {imageCollections.length > 0 && (
                  <div>
                    <span className="text-neutral-400 block mb-1">In collections</span>
                    <div className="flex flex-wrap gap-1.5">
                      {imageCollections.map((c) => (
                        <span
                          key={c.id}
                          className="inline-flex items-center gap-1 pl-2.5 pr-1 py-1 rounded-full text-xs bg-neutral-800 border border-neutral-700 text-neutral-200"
                        >
                          {c.name}
                          <button
                            onClick={() => removeFromCollection(c.id, c.name)}
                            disabled={removingCollectionId === c.id}
                            className="flex-shrink-0 rounded-full p-0.5 hover:bg-white/10 transition-colors disabled:opacity-50"
                            aria-label={`Remove from ${c.name}`}
                          >
                            <svg className="w-3 h-3" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2.5} d="M6 18L18 6M6 6l12 12" />
                            </svg>
                          </button>
                        </span>
                      ))}
                    </div>
                  </div>
                )}

                {onToggleFavorite && (
                  <button
                    onClick={onToggleFavorite}
                    className={`mt-4 w-full py-2 px-4 rounded-lg font-medium transition-colors flex items-center justify-center gap-2 ${
                      isFavorite
                        ? 'bg-yellow-900/50 text-yellow-300 hover:bg-yellow-900/70'
                        : 'bg-neutral-700 text-white hover:bg-neutral-600'
                    }`}
                  >
                    <svg
                      className="w-4 h-4"
                      fill={isFavorite ? 'currentColor' : 'none'}
                      stroke="currentColor"
                      viewBox="0 0 24 24"
                    >
                      <path
                        strokeLinecap="round"
                        strokeLinejoin="round"
                        strokeWidth={2}
                        d="M11.049 2.927c.3-.921 1.603-.921 1.902 0l1.519 4.674a1 1 0 00.95.69h4.915c.969 0 1.371 1.24.588 1.81l-3.976 2.888a1 1 0 00-.363 1.118l1.518 4.674c.3.922-.755 1.688-1.538 1.118l-3.976-2.888a1 1 0 00-1.176 0l-3.976 2.888c-.783.57-1.838-.197-1.538-1.118l1.518-4.674a1 1 0 00-.363-1.118L2.98 9.11c-.783-.57-.38-1.81.588-1.81h4.914a1 1 0 00.951-.69l1.519-4.674z"
                      />
                    </svg>
                    {isFavorite ? 'Favourited' : 'Add to Favourites'}
                  </button>
                )}

                <button
                  onClick={handleDownload}
                  className={`${onToggleFavorite ? 'mt-2' : 'mt-4'} w-full py-2 px-4 bg-white text-black rounded-lg font-medium hover:bg-neutral-200 transition-colors`}
                >
                  Download
                </button>

                <button
                  onClick={() => setShowCollections(true)}
                  className="mt-2 w-full py-2 px-4 bg-neutral-700 text-white rounded-lg font-medium hover:bg-neutral-600 transition-colors flex items-center justify-center gap-2"
                >
                  <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 6v6m0 0v6m0-6h6m-6 0H6" />
                  </svg>
                  Add to Collection
                </button>

                <button
                  onClick={() => setShowDeleteConfirm(true)}
                  className="mt-2 w-full py-2 px-4 bg-red-900/50 text-red-300 rounded-lg font-medium hover:bg-red-900/70 transition-colors flex items-center justify-center gap-2"
                >
                  <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 7l-.867 12.142A2 2 0 0116.138 21H7.862a2 2 0 01-1.995-1.858L5 7m5 4v6m4-6v6m1-10V4a1 1 0 00-1-1h-4a1 1 0 00-1 1v3M4 7h16" />
                  </svg>
                  Remove from Library
                </button>
              </div>
            )}
          </div>
        </div>
      </div>

      {/* Collections Panel */}
      <CollectionsPanel
        isOpen={showCollections}
        onClose={() => setShowCollections(false)}
        imageIdsToAdd={[image.id]}
        onAddComplete={() => {
          setShowCollections(false);
          fetchImageCollections();
        }}
      />

      {/* Delete Confirmation Dialog */}
      {showDeleteConfirm && (
        <div 
          className="fixed inset-0 z-[60] bg-black/80 flex items-center justify-center p-4"
          onClick={() => setShowDeleteConfirm(false)}
        >
          <div 
            className="bg-neutral-800 rounded-xl p-6 max-w-sm w-full shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <h3 className="text-lg font-semibold text-white mb-2">
              Remove from Library?
            </h3>
            <p className="text-neutral-400 text-sm mb-6">
              This will permanently remove "{filename}" from your library. This action cannot be undone.
            </p>
            <div className="flex gap-3">
              <button
                onClick={() => setShowDeleteConfirm(false)}
                disabled={loading}
                className="flex-1 py-2 px-4 bg-neutral-700 text-white rounded-lg font-medium hover:bg-neutral-600 transition-colors disabled:opacity-50"
              >
                Cancel
              </button>
              <button
                onClick={handleDelete}
                disabled={loading}
                className="flex-1 py-2 px-4 bg-red-600 text-white rounded-lg font-medium hover:bg-red-700 transition-colors disabled:opacity-50"
              >
                {loading ? 'Removing...' : 'Remove'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
