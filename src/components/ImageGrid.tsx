'use client';

/**
 * ImageGrid Component
 * 
 * Main grid display with:
 * - Filtering by text and four tag categories
 * - Shuffle functionality
 * - Batch selection mode
 */

import { useState, useEffect, useMemo } from 'react';
import Masonry from 'react-masonry-css';
import { supabase, Image } from '@/lib/supabase';
import Lightbox from './Lightbox';
import BatchTagPanel from './BatchTagPanel';
import FilterBar, { FilterState } from './FilterBar';

const masonryBreakpoints = {
  default: 5,
  1536: 4,
  1280: 3,
  768: 2,
  640: 2,
};

type ImageWithTags = Image & {
  subjects: string[];
  techniques: string[];
  sources: string[];
  genres: string[];
};

export default function ImageGrid() {
  const [images, setImages] = useState<ImageWithTags[]>([]);
  const [loading, setLoading] = useState(true);
  const [selectedImage, setSelectedImage] = useState<Image | null>(null);
  
  // Batch selection state
  const [isSelectMode, setIsSelectMode] = useState(false);
  const [selectedIds, setSelectedIds] = useState<Set<string>>(new Set());
  
  // Filter state
  const [filters, setFilters] = useState<FilterState>({
    searchText: '',
    subjects: [],
    techniques: [],
    sources: [],
    genres: [],
    filterMode: 'AND',
  });
  
  // Shuffle state
    const [shuffleSeed, setShuffleSeed] = useState<number | null>(() => Date.now());

  useEffect(() => {
    fetchImages();
  }, []);

  async function fetchImages() {
    setLoading(true);
    
    // Fetch all images
    const { data: imageData, error } = await supabase
      .from('images')
      .select('*')
      .order('created_at', { ascending: false });
    
    if (error) {
      console.error('Error fetching images:', error);
      setLoading(false);
      return;
    }

    // Fetch all tag relationships
    const [
      { data: subjectLinks },
      { data: techniqueLinks },
      { data: sourceLinks },
      { data: genreLinks }
    ] = await Promise.all([
      supabase.from('image_subjects').select('image_id, subjects(name)'),
      supabase.from('image_techniques').select('image_id, techniques(name)'),
      supabase.from('image_sources').select('image_id, sources(name)'),
      supabase.from('image_genres').select('image_id, genres(name)'),
    ]);

    // Build maps of image_id -> tags
    const subjectMap = new Map<string, string[]>();
    const techniqueMap = new Map<string, string[]>();
    const sourceMap = new Map<string, string[]>();
    const genreMap = new Map<string, string[]>();

    subjectLinks?.forEach((link: any) => {
      const imageId = link.image_id;
      const tagName = link.subjects?.name;
      if (tagName) {
        if (!subjectMap.has(imageId)) subjectMap.set(imageId, []);
        subjectMap.get(imageId)!.push(tagName);
      }
    });

    techniqueLinks?.forEach((link: any) => {
      const imageId = link.image_id;
      const tagName = link.techniques?.name;
      if (tagName) {
        if (!techniqueMap.has(imageId)) techniqueMap.set(imageId, []);
        techniqueMap.get(imageId)!.push(tagName);
      }
    });

    sourceLinks?.forEach((link: any) => {
      const imageId = link.image_id;
      const tagName = link.sources?.name;
      if (tagName) {
        if (!sourceMap.has(imageId)) sourceMap.set(imageId, []);
        sourceMap.get(imageId)!.push(tagName);
      }
    });

    genreLinks?.forEach((link: any) => {
      const imageId = link.image_id;
      const tagName = link.genres?.name;
      if (tagName) {
        if (!genreMap.has(imageId)) genreMap.set(imageId, []);
        genreMap.get(imageId)!.push(tagName);
      }
    });

    // Combine into images with tags
    const imagesWithTags: ImageWithTags[] = (imageData || []).map((img) => ({
      ...img,
      subjects: subjectMap.get(img.id) || [],
      techniques: techniqueMap.get(img.id) || [],
      sources: sourceMap.get(img.id) || [],
      genres: genreMap.get(img.id) || [],
    }));

    setImages(imagesWithTags);
    setLoading(false);
  }

  // Filter images based on current filter state
  const filteredImages = useMemo(() => {
    let result = images;

    // Text search (artist or filename)
    if (filters.searchText) {
      const search = filters.searchText.toLowerCase();
      result = result.filter(
        (img) =>
          img.artist?.toLowerCase().includes(search) ||
          img.filename.toLowerCase().includes(search)
      );
    }

    // Tag filters
    const tagFilters = [
      { selected: filters.subjects, imageTags: (img: ImageWithTags) => img.subjects },
      { selected: filters.techniques, imageTags: (img: ImageWithTags) => img.techniques },
      { selected: filters.sources, imageTags: (img: ImageWithTags) => img.sources },
      { selected: filters.genres, imageTags: (img: ImageWithTags) => img.genres },
    ];

    const activeTagFilters = tagFilters.filter(f => f.selected.length > 0);

    if (activeTagFilters.length > 0) {
      result = result.filter((img) => {
        // Each active filter category must be satisfied
        return activeTagFilters.every(({ selected, imageTags }) => {
          const imgTags = imageTags(img);
          if (filters.filterMode === 'AND') {
            // All selected tags must be present
            return selected.every((tag) => imgTags.includes(tag));
          } else {
            // At least one selected tag must be present
            return selected.some((tag) => imgTags.includes(tag));
          }
        });
      });
    }

    return result;
  }, [images, filters]);

  // Apply shuffle if active
  const displayedImages = useMemo(() => {
    if (shuffleSeed === null) {
      return filteredImages;
    }

    const shuffled = [...filteredImages];
    let seed = shuffleSeed;
    
    const seededRandom = () => {
      seed = (seed * 9301 + 49297) % 233280;
      return seed / 233280;
    };

    for (let i = shuffled.length - 1; i > 0; i--) {
      const j = Math.floor(seededRandom() * (i + 1));
      [shuffled[i], shuffled[j]] = [shuffled[j], shuffled[i]];
    }

    return shuffled;
  }, [filteredImages, shuffleSeed]);

  function handleShuffle() {
    setShuffleSeed(Date.now());
  }

  function toggleSelection(imageId: string) {
    setSelectedIds((prev) => {
      const next = new Set(prev);
      if (next.has(imageId)) {
        next.delete(imageId);
      } else {
        next.add(imageId);
      }
      return next;
    });
  }

  function handleImageClick(image: Image) {
    if (isSelectMode) {
      toggleSelection(image.id);
    } else {
      setSelectedImage(image);
    }
  }

  function exitSelectMode() {
    setIsSelectMode(false);
    setSelectedIds(new Set());
  }

  function selectAll() {
    setSelectedIds(new Set(displayedImages.map((img) => img.id)));
  }

  function handleImageUpdate(updatedImage: Image) {
    fetchImages();
    setSelectedImage(updatedImage);
  }

  function handleImageDelete(deletedId: string) {
    // Remove from local state immediately
    setImages((prev) => prev.filter((img) => img.id !== deletedId));
    // Close lightbox (already done in Lightbox, but ensure clean state)
    setSelectedImage(null);
  }

  function handleBatchComplete() {
    fetchImages();
    exitSelectMode();
  }

  if (loading) {
    return (
      <div className="flex items-center justify-center h-64">
        <div className="text-neutral-400">Loading...</div>
      </div>
    );
  }

  if (images.length === 0) {
    return (
      <div className="flex items-center justify-center h-64">
        <div className="text-neutral-400">No images found. Run the import script to add some.</div>
      </div>
    );
  }

  return (
    <>
      {/* Sticky Filter Bar */}
      <FilterBar
        filters={filters}
        onChange={(newFilters) => {
          setFilters(newFilters);
          setShuffleSeed(null);
        }}
        onShuffle={handleShuffle}
        imageCount={images.length}
        filteredCount={filteredImages.length}
      />

      {/* Selection toolbar */}
      {isSelectMode ? (
        <div className="sticky top-[88px] z-10 flex items-center gap-4 mb-4 p-3 bg-neutral-800 rounded-lg">
          <span className="text-white text-sm font-medium">
            {selectedIds.size} selected
          </span>
          <button
            onClick={selectAll}
            className="text-sm text-blue-400 hover:text-blue-300"
          >
            Select all ({displayedImages.length.toLocaleString()})
          </button>
          <button
            onClick={exitSelectMode}
            className="text-sm text-neutral-400 hover:text-white"
          >
            Cancel
          </button>
        </div>
      ) : (
        <div className="mb-4">
          <button
            onClick={() => setIsSelectMode(true)}
            className="text-sm text-blue-400 hover:text-blue-300"
          >
            Batch tag
          </button>
        </div>
      )}

      {/* No results message */}
      {displayedImages.length === 0 && (
        <div className="flex items-center justify-center h-64">
          <div className="text-neutral-400">No images match your filters.</div>
        </div>
      )}

      {/* Masonry Grid */}
      <Masonry
        breakpointCols={masonryBreakpoints}
        className="flex gap-4 w-full"
        columnClassName="flex flex-col gap-4"
      >
        {displayedImages.map((image) => {
          const isSelected = selectedIds.has(image.id);
          
          return (
            <div
              key={image.id}
              className={`relative group cursor-pointer overflow-hidden rounded-lg bg-neutral-900 ${
                isSelectMode ? 'ring-2 ring-offset-2 ring-offset-neutral-950' : ''
              } ${isSelected ? 'ring-blue-500' : 'ring-transparent'}`}
              onClick={() => handleImageClick(image)}
            >
              <img
                src={image.r2_url}
                alt={image.filename}
                loading="lazy"
                className={`w-full h-auto transition-all duration-300 ${
                  isSelectMode
                    ? isSelected
                      ? 'opacity-100'
                      : 'opacity-60 hover:opacity-80'
                    : 'group-hover:scale-105'
                }`}
              />
              
              {/* Selection checkbox indicator */}
              {isSelectMode && (
                <div
                  className={`absolute top-2 left-2 w-6 h-6 rounded-full border-2 flex items-center justify-center transition-colors ${
                    isSelected
                      ? 'bg-blue-500 border-blue-500'
                      : 'bg-black/50 border-white/50'
                  }`}
                >
                  {isSelected && (
                    <svg className="w-4 h-4 text-white" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={3} d="M5 13l4 4L19 7" />
                    </svg>
                  )}
                </div>
              )}
              
              {/* Hover overlay (only in normal mode) */}
              {!isSelectMode && (
                <div className="absolute inset-0 bg-black/50 opacity-0 group-hover:opacity-100 transition-opacity duration-300 flex items-end p-3">
                  <span className="text-sm text-white truncate">
                    {image.filename}
                  </span>
                </div>
              )}
            </div>
          );
        })}
      </Masonry>

      {/* Lightbox */}
      {selectedImage && (
        <Lightbox
          image={selectedImage}
          onClose={() => setSelectedImage(null)}
          onUpdate={handleImageUpdate}
          onDelete={handleImageDelete}
        />
      )}

      {/* Batch Tag Panel */}
      {isSelectMode && selectedIds.size > 0 && (
        <BatchTagPanel
          selectedImageIds={Array.from(selectedIds)}
          onComplete={handleBatchComplete}
          onCancel={exitSelectMode}
        />
      )}
    </>
  );
}
