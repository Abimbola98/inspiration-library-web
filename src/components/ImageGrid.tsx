'use client';

/**
 * ImageGrid Component
 * 
 * Main grid display with:
 * - Filtering by text and five tag categories
 * - Sort: stable shuffle (fresh each visit) or by date added; persists through filter changes
 * - Batch selection mode
 */

import { useState, useEffect, useMemo, useRef } from 'react';
import Masonry from 'react-masonry-css';
import NextImage from 'next/image';
import { supabase, Image } from '@/lib/supabase';
import {
  fetchFavoriteImageIds,
  setFavorite,
  setFavorites,
  getCachedFavoritesCollectionId,
} from '@/lib/favorites';
import { thumbUrlFor } from '@/lib/thumbnails';
import { useToast } from './Toast';
import Lightbox from './Lightbox';
import BatchTagPanel from './BatchTagPanel';
import FilterBar, { FilterState, SortMode } from './FilterBar';

// Thumbnail density presets — column counts per breakpoint, plus a matching
// `sizes` hint so the browser fetches an appropriately sized optimized image.
type Density = 'large' | 'medium' | 'small';

const DENSITY_PRESETS: Record<Density, { breakpoints: Record<string, number>; sizes: string }> = {
  large: {
    breakpoints: { default: 3, 1536: 3, 1280: 2, 768: 2, 640: 1 },
    sizes: '(max-width: 768px) 100vw, (max-width: 1280px) 50vw, 33vw',
  },
  medium: {
    breakpoints: { default: 5, 1536: 4, 1280: 3, 768: 2, 640: 2 },
    sizes: '(max-width: 768px) 50vw, (max-width: 1280px) 33vw, (max-width: 1536px) 25vw, 20vw',
  },
  small: {
    breakpoints: { default: 7, 1536: 6, 1280: 4, 768: 3, 640: 2 },
    sizes: '(max-width: 768px) 33vw, (max-width: 1280px) 25vw, 16vw',
  },
};

// How many images to render at a time; more are added as you scroll
const PAGE_SIZE = 80;

// Skeleton placeholder aspect ratios (varied so the loading grid looks natural)
const SKELETON_RATIOS = ['75%', '100%', '133%', '66%', '120%', '90%'];

// An n×n grid icon used for the density control (more cells = denser)
function DensityIcon({ n }: { n: number }) {
  const cells = [];
  const step = 24 / n;
  const gap = step * 0.16;
  for (let r = 0; r < n; r++) {
    for (let c = 0; c < n; c++) {
      cells.push(
        <rect
          key={`${r}-${c}`}
          x={c * step + gap}
          y={r * step + gap}
          width={step - 2 * gap}
          height={step - 2 * gap}
          rx={1}
        />
      );
    }
  }
  return (
    <svg className="w-4 h-4" viewBox="0 0 24 24" fill="currentColor">
      {cells}
    </svg>
  );
}

const DENSITY_OPTIONS: Array<{ value: Density; cells: number; label: string }> = [
  { value: 'large', cells: 2, label: 'Large thumbnails' },
  { value: 'medium', cells: 3, label: 'Medium thumbnails' },
  { value: 'small', cells: 4, label: 'Small thumbnails' },
];

type ImageWithTags = Image & {
  subjects: string[];
  techniques: string[];
  mediums: string[];
  sources: string[];
  genres: string[];
};

type GridCardProps = {
  image: ImageWithTags;
  priority: boolean;
  sizes: string;
  isSelectMode: boolean;
  isSelected: boolean;
  isFavorite: boolean;
  isPopping: boolean;
  onOpen: () => void;
  onToggleFavorite: () => void;
};

function GridCard({
  image,
  priority,
  sizes,
  isSelectMode,
  isSelected,
  isFavorite,
  isPopping,
  onOpen,
  onToggleFavorite,
}: GridCardProps) {
  const [loaded, setLoaded] = useState(false);
  const imgRef = useRef<HTMLImageElement | null>(null);

  // Show the small thumbnail; fall back to the original if it doesn't exist
  // yet (e.g. not backfilled) or fails to load.
  const [src, setSrc] = useState(() => thumbUrlFor(image.r2_url) ?? image.r2_url);

  function handleError() {
    if (src !== image.r2_url) {
      setSrc(image.r2_url); // keep the skeleton while the original loads
    } else {
      setLoaded(true); // original failed too — reveal rather than stick
    }
  }

  // Safety net: if the image settled (from cache) before onLoad/onError
  // attached, act on it anyway so a card never sticks as a skeleton.
  useEffect(() => {
    const img = imgRef.current;
    if (!img?.complete) return;
    if (img.naturalWidth > 0) setLoaded(true);
    else handleError();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [src]);

  // Hover overlay shows meaningful info (artist / tags), not the raw filename
  const overlayTags = [
    ...image.subjects,
    ...image.techniques,
    ...image.mediums,
    ...image.genres,
  ].slice(0, 3);
  const hasOverlayInfo = Boolean(image.artist) || overlayTags.length > 0;

  const imgState = !loaded
    ? 'opacity-0'
    : isSelectMode
      ? isSelected
        ? 'opacity-100'
        : 'opacity-60 hover:opacity-80'
      : 'opacity-100 group-hover:scale-105';

  return (
    <div
      role="button"
      tabIndex={0}
      aria-label={isSelectMode ? 'Toggle selection' : 'Open image'}
      onClick={onOpen}
      onKeyDown={(e) => {
        if (e.key === 'Enter' || e.key === ' ') {
          e.preventDefault();
          onOpen();
        }
      }}
      className={`relative group cursor-pointer overflow-hidden rounded-lg bg-neutral-900 focus:outline-none focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-400 ${
        isSelectMode ? 'ring-2 ring-offset-2 ring-offset-neutral-950' : ''
      } ${isSelected ? 'ring-blue-500' : 'ring-transparent'}`}
    >
      {/* Skeleton placeholder until the image decodes */}
      {!loaded && <div className="absolute inset-0 bg-neutral-800/70 animate-pulse" />}

      <NextImage
        ref={imgRef}
        src={src}
        alt={image.artist || 'Image'}
        width={image.width || 400}
        height={image.height || 400}
        sizes={sizes}
        priority={priority}
        onLoad={() => setLoaded(true)}
        onError={handleError}
        className={`w-full h-auto transition-all duration-300 ${imgState}`}
      />

      {/* Selection checkbox indicator */}
      {isSelectMode && (
        <div
          className={`absolute top-2 left-2 w-6 h-6 rounded-full border-2 flex items-center justify-center transition-colors ${
            isSelected ? 'bg-blue-500 border-blue-500' : 'bg-black/50 border-white/50'
          }`}
        >
          {isSelected && (
            <svg className="w-4 h-4 text-white" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={3} d="M5 13l4 4L19 7" />
            </svg>
          )}
        </div>
      )}

      {/* Hover overlay (normal mode) — artist + a few tags */}
      {!isSelectMode && hasOverlayInfo && (
        <div className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/80 via-black/40 to-transparent opacity-0 group-hover:opacity-100 transition-opacity duration-300 flex flex-col items-start gap-1 p-3 pt-10">
          {image.artist && (
            <span className="text-sm font-medium text-white truncate max-w-full">{image.artist}</span>
          )}
          {overlayTags.length > 0 && (
            <div className="flex flex-wrap gap-1">
              {overlayTags.map((tag) => (
                <span key={tag} className="px-1.5 py-0.5 rounded text-[10px] bg-white/20 text-white">
                  {tag}
                </span>
              ))}
            </div>
          )}
        </div>
      )}

      {/* Favourite button (normal mode) */}
      {!isSelectMode && (
        <button
          onClick={(e) => {
            e.stopPropagation();
            onToggleFavorite();
          }}
          className={`absolute top-2 right-2 z-10 p-2 rounded-full bg-black/50 hover:bg-black/70 transition-all ${
            isFavorite ? 'opacity-100' : 'opacity-100 md:opacity-0 md:group-hover:opacity-100'
          }`}
          aria-label={isFavorite ? 'Remove from favourites' : 'Add to favourites'}
        >
          <svg
            className={`w-5 h-5 ${isFavorite ? 'text-yellow-400' : 'text-white'} ${isPopping ? 'star-pop' : ''}`}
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
        </button>
      )}
    </div>
  );
}

type ImageGridProps = {
  refreshKey?: number;
  // Set when the user picks "View" on a collection in the Collections panel
  // ({ id, nonce } so re-selecting the same collection still re-triggers)
  collectionView?: { id: string; nonce: number } | null;
};

export default function ImageGrid({ refreshKey = 0, collectionView = null }: ImageGridProps) {
  const { showToast } = useToast();
  const [images, setImages] = useState<ImageWithTags[]>([]);
  const [loading, setLoading] = useState(true);
  const [selectedImage, setSelectedImage] = useState<Image | null>(null);

  // Thumbnail density (persisted)
  const [density, setDensity] = useState<Density>('medium');
  useEffect(() => {
    const saved = localStorage.getItem('gridDensity') as Density | null;
    if (saved && saved in DENSITY_PRESETS) setDensity(saved);
  }, []);
  function changeDensity(next: Density) {
    setDensity(next);
    localStorage.setItem('gridDensity', next);
  }

  // Incremental rendering - only mount this many cards, grow on scroll
  const [visibleCount, setVisibleCount] = useState(PAGE_SIZE);
  const loadMoreRef = useRef<HTMLDivElement | null>(null);

  // Images in the Favourites collection
  const [favoriteIds, setFavoriteIds] = useState<Set<string>>(new Set());

  // Names of the collections each image is in (so search can match them)
  const [collectionNames, setCollectionNames] = useState<Map<string, string[]>>(new Map());

  async function refreshCollectionNames() {
    const map = new Map<string, string[]>();
    for (let offset = 0; ; offset += 1000) {
      const { data, error } = await supabase
        .from('collection_images')
        .select('image_id, collections(name)')
        .range(offset, offset + 999);
      if (error || !data) break;
      data.forEach((row: any) => {
        const name = row.collections?.name;
        if (!name) return;
        const names = map.get(row.image_id) ?? [];
        names.push(name);
        map.set(row.image_id, names);
      });
      if (data.length < 1000) break;
    }
    setCollectionNames(map);
  }
  // Id whose star should play the pop animation (the one just favourited)
  const [poppingId, setPoppingId] = useState<string | null>(null);
  
  // Bulk actions on the selection
  const [bulkBusy, setBulkBusy] = useState(false);
  const [showBulkDelete, setShowBulkDelete] = useState(false);
  const [bulkDeleteText, setBulkDeleteText] = useState('');

  // Batch selection state
  const [isSelectMode, setIsSelectMode] = useState(false);
  const [selectedIds, setSelectedIds] = useState<Set<string>>(new Set());
  
  // Filter state
  const [filters, setFilters] = useState<FilterState>({
    searchText: '',
    subjects: [],
    techniques: [],
    mediums: [],
    sources: [],
    genres: [],
    filterMode: 'AND',
    collectionId: null,
  });

  // Image ids in the currently filtered collection (null = no collection filter)
  const [collectionImageIds, setCollectionImageIds] = useState<Set<string> | null>(null);
  
  // Shuffle seed - initialized on mount for shuffle on refresh
  const [shuffleSeed, setShuffleSeed] = useState<number>(() => Date.now());

  // Sort order (persisted): a fresh shuffle, or by date added
  const [sortMode, setSortMode] = useState<SortMode>('random');
  useEffect(() => {
    const saved = localStorage.getItem('gridSort');
    if (saved === 'random' || saved === 'newest' || saved === 'oldest') setSortMode(saved);
  }, []);
  function changeSort(mode: SortMode) {
    // Picking Shuffle always deals a new order, even when it's already selected
    if (mode === 'random') setShuffleSeed(Date.now());
    setSortMode(mode);
    localStorage.setItem('gridSort', mode);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }

  useEffect(() => {
    fetchImages();
  }, [refreshKey]);

  // Apply a collection filter requested from the Collections panel's "View"
  useEffect(() => {
    if (collectionView) {
      setFilters((prev) => ({ ...prev, collectionId: collectionView.id }));
      window.scrollTo({ top: 0, behavior: 'smooth' });
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [collectionView?.nonce]);

  // Fetch the image ids of the selected collection
  useEffect(() => {
    if (!filters.collectionId) {
      setCollectionImageIds(null);
      return;
    }

    let cancelled = false;

    (async () => {
      const ids = new Set<string>();
      const pageSize = 1000;
      for (let offset = 0; ; offset += pageSize) {
        const { data, error } = await supabase
          .from('collection_images')
          .select('image_id')
          .eq('collection_id', filters.collectionId)
          .range(offset, offset + pageSize - 1);

        if (error || !data) break;
        data.forEach((row) => ids.add(row.image_id));
        if (data.length < pageSize) break;
      }

      if (!cancelled) {
        setCollectionImageIds(ids);
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [filters.collectionId]);

  async function fetchImages() {
    setLoading(true);

    // Refresh favourites and collection names alongside the images
    fetchFavoriteImageIds().then(setFavoriteIds);
    refreshCollectionNames();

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
      { data: mediumLinks },
      { data: sourceLinks },
      { data: genreLinks }
    ] = await Promise.all([
      supabase.from('image_subjects').select('image_id, subjects(name)'),
      supabase.from('image_techniques').select('image_id, techniques(name)'),
      supabase.from('image_mediums').select('image_id, mediums(name)'),
      supabase.from('image_sources').select('image_id, sources(name)'),
      supabase.from('image_genres').select('image_id, genres(name)'),
    ]);

    // Build maps of image_id -> tags
    const subjectMap = new Map<string, string[]>();
    const techniqueMap = new Map<string, string[]>();
    const mediumMap = new Map<string, string[]>();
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

    mediumLinks?.forEach((link: any) => {
      const imageId = link.image_id;
      const tagName = link.mediums?.name;
      if (tagName) {
        if (!mediumMap.has(imageId)) mediumMap.set(imageId, []);
        mediumMap.get(imageId)!.push(tagName);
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
      mediums: mediumMap.get(img.id) || [],
      sources: sourceMap.get(img.id) || [],
      genres: genreMap.get(img.id) || [],
    }));

    setImages(imagesWithTags);
    setLoading(false);
  }

  // Base order for the grid — by date added, or a stable seeded shuffle.
  // Filters are applied on top, so the order survives filter changes.
  const orderedImages = useMemo(() => {
    // `images` is fetched newest-first (order by created_at desc)
    if (sortMode === 'newest') return images;
    if (sortMode === 'oldest') return [...images].reverse();

    const shuffled = [...images];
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
  }, [images, shuffleSeed, sortMode]);

  // Lower-cased text each image can be found by: artist, filename, notes,
  // every tag and the names of the collections it's in
  const searchIndex = useMemo(() => {
    const index = new Map<string, string>();
    for (const img of images) {
      index.set(
        img.id,
        [
          img.artist,
          img.filename,
          img.notes,
          ...img.subjects,
          ...img.techniques,
          ...img.mediums,
          ...img.sources,
          ...img.genres,
          ...(collectionNames.get(img.id) ?? []),
          favoriteIds.has(img.id) ? 'favourites favorites' : '',
        ]
          .filter(Boolean)
          .join(' ')
          .toLowerCase()
      );
    }
    return index;
  }, [images, collectionNames, favoriteIds]);

  // Filter from the shuffled images - maintains stable order
  const filteredImages = useMemo(() => {
    let result = orderedImages;

    // Collection filter
    if (filters.collectionId) {
      // Ids still loading - show nothing rather than a flash of everything
      if (!collectionImageIds) return [];
      result = result.filter((img) => collectionImageIds.has(img.id));
    }

    // Text search: every word must appear somewhere in the image's artist,
    // filename, notes, tags or collection names
    const words = filters.searchText.toLowerCase().split(/\s+/).filter(Boolean);
    if (words.length > 0) {
      result = result.filter((img) => {
        const haystack = searchIndex.get(img.id) ?? '';
        return words.every((word) => haystack.includes(word));
      });
    }

    // Tag filters
    const tagFilters = [
      { selected: filters.subjects, imageTags: (img: ImageWithTags) => img.subjects },
      { selected: filters.techniques, imageTags: (img: ImageWithTags) => img.techniques },
      { selected: filters.mediums, imageTags: (img: ImageWithTags) => img.mediums },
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
            return selected.every((tag) => 
              imgTags.some((imgTag) => imgTag.toLowerCase() === tag.toLowerCase())
            );
          } else {
            // At least one selected tag must be present
            return selected.some((tag) => 
              imgTags.some((imgTag) => imgTag.toLowerCase() === tag.toLowerCase())
            );
          }
        });
      });
    }

    return result;
  }, [orderedImages, filters, collectionImageIds, searchIndex]);

  // Start from the first page whenever the visible set changes
  useEffect(() => {
    setVisibleCount(PAGE_SIZE);
  }, [filters, shuffleSeed, sortMode]);

  // Grow the rendered grid when the sentinel below it scrolls into view
  useEffect(() => {
    const sentinel = loadMoreRef.current;
    if (!sentinel) return;

    const observer = new IntersectionObserver(
      (entries) => {
        if (entries[0].isIntersecting) {
          setVisibleCount((prev) => prev + PAGE_SIZE);
        }
      },
      { rootMargin: '1500px' }
    );

    observer.observe(sentinel);
    return () => observer.disconnect();
  }, [loading, filteredImages.length, visibleCount]);

  const visibleImages = useMemo(
    () => filteredImages.slice(0, visibleCount),
    [filteredImages, visibleCount]
  );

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

  async function toggleFavorite(imageId: string) {
    const makeFavorite = !favoriteIds.has(imageId);

    // Pop animation only when turning a star on
    if (makeFavorite) {
      setPoppingId(imageId);
      setTimeout(() => setPoppingId((id) => (id === imageId ? null : id)), 300);
    }

    // Optimistic update, reverted if the database write fails
    setFavoriteIds((prev) => {
      const next = new Set(prev);
      if (makeFavorite) {
        next.add(imageId);
      } else {
        next.delete(imageId);
      }
      return next;
    });

    try {
      await setFavorite(imageId, makeFavorite);

      // If the Favourites collection is being viewed, update it live so
      // unstarred images drop out of the grid
      if (filters.collectionId && filters.collectionId === getCachedFavoritesCollectionId()) {
        setCollectionImageIds((prev) => {
          if (!prev) return prev;
          const next = new Set(prev);
          if (makeFavorite) {
            next.add(imageId);
          } else {
            next.delete(imageId);
          }
          return next;
        });
      }
    } catch (error) {
      console.error('Failed to update favourites:', error);
      showToast('Failed to update favourites', 'error');
      setFavoriteIds((prev) => {
        const next = new Set(prev);
        if (makeFavorite) {
          next.delete(imageId);
        } else {
          next.add(imageId);
        }
        return next;
      });
    }
  }

  function exitSelectMode() {
    setIsSelectMode(false);
    setSelectedIds(new Set());
  }

  function selectAll() {
    setSelectedIds(new Set(filteredImages.map((img) => img.id)));
  }

  const allSelectedFavorited =
    selectedIds.size > 0 && Array.from(selectedIds).every((id) => favoriteIds.has(id));

  async function bulkSetFavorite(favorite: boolean) {
    const ids = Array.from(selectedIds);
    setBulkBusy(true);
    try {
      await setFavorites(ids, favorite);
      const update = (prev: Set<string>) => {
        const next = new Set(prev);
        ids.forEach((id) => (favorite ? next.add(id) : next.delete(id)));
        return next;
      };
      setFavoriteIds(update);
      // Keep the Favourites view in sync if it's the active collection filter
      if (filters.collectionId && filters.collectionId === getCachedFavoritesCollectionId()) {
        setCollectionImageIds((prev) => (prev ? update(prev) : prev));
      }
      const n = ids.length.toLocaleString();
      const plural = ids.length === 1 ? '' : 's';
      showToast(
        favorite ? `Added ${n} image${plural} to Favourites` : `Removed ${n} image${plural} from Favourites`,
        'success'
      );
    } catch (error) {
      console.error('Bulk favourite failed:', error);
      showToast('Failed to update favourites', 'error');
    } finally {
      setBulkBusy(false);
    }
  }

  function closeBulkDelete() {
    setShowBulkDelete(false);
    setBulkDeleteText('');
  }

  async function bulkDelete() {
    const ids = Array.from(selectedIds);
    const urlById = new Map(images.map((img) => [img.id, img.r2_url]));
    const deleted: string[] = [];
    setBulkBusy(true);

    // Database first — tag/collection links, then the image rows — in chunks so
    // the `in (...)` filter stays well under URL length limits
    try {
      for (let i = 0; i < ids.length; i += 100) {
        const chunk = ids.slice(i, i + 100);
        await Promise.all(
          [
            'image_subjects',
            'image_techniques',
            'image_mediums',
            'image_sources',
            'image_genres',
            'collection_images',
          ].map((table) => supabase.from(table).delete().in('image_id', chunk))
        );
        const { error } = await supabase.from('images').delete().in('id', chunk);
        if (error) throw error;
        deleted.push(...chunk);
      }
    } catch (error) {
      console.error('Bulk delete failed:', error);
      showToast(
        deleted.length > 0
          ? `Deleted ${deleted.length} of ${ids.length} images — the rest failed`
          : 'Failed to delete images',
        'error'
      );
    }

    if (deleted.length > 0) {
      // Then the files in R2 (best-effort: the rows are already gone)
      const urls = deleted.map((id) => urlById.get(id)).filter(Boolean) as string[];
      for (let i = 0; i < urls.length; i += 200) {
        try {
          const response = await fetch('/api/delete-image', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ r2Urls: urls.slice(i, i + 200) }),
          });
          if (!response.ok) console.warn('R2 file deletion failed:', await response.text());
        } catch (r2Error) {
          console.warn('R2 file deletion failed:', r2Error);
        }
      }

      const gone = new Set(deleted);
      setImages((prev) => prev.filter((img) => !gone.has(img.id)));
      setFavoriteIds((prev) => {
        const next = new Set(prev);
        gone.forEach((id) => next.delete(id));
        return next;
      });
      refreshCollectionNames();
      if (deleted.length === ids.length) {
        showToast(
          `Deleted ${deleted.length.toLocaleString()} image${deleted.length === 1 ? '' : 's'}`,
          'success'
        );
      }
    }

    setBulkBusy(false);
    closeBulkDelete();
    exitSelectMode();
  }

  function handleImageUpdate(updatedImage: Image) {
    fetchImages();
    setSelectedImage(updatedImage);
  }

  function handleImageDelete(deletedId: string) {
    // Remove from local state immediately
    setImages((prev) => prev.filter((img) => img.id !== deletedId));
    // Close lightbox
    setSelectedImage(null);
  }

  function handleBatchComplete() {
    fetchImages();
    exitSelectMode();
  }

  if (loading) {
    return (
      <div className="pt-2">
        <Masonry
          breakpointCols={DENSITY_PRESETS[density].breakpoints}
          className="flex gap-4 w-full"
          columnClassName="flex flex-col gap-4"
        >
          {Array.from({ length: 24 }).map((_, i) => (
            <div
              key={i}
              className="rounded-lg bg-neutral-800/70 animate-pulse"
              style={{ paddingBottom: SKELETON_RATIOS[i % SKELETON_RATIOS.length] }}
            />
          ))}
        </Masonry>
      </div>
    );
  }

  if (images.length === 0) {
    return (
      <div className="flex flex-col items-center justify-center h-64 text-center gap-3">
        <svg className="w-12 h-12 text-neutral-600" fill="none" stroke="currentColor" viewBox="0 0 24 24">
          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.5} d="M4 16l4.586-4.586a2 2 0 012.828 0L16 16m-2-2l1.586-1.586a2 2 0 012.828 0L20 14m-6-6h.01M6 20h12a2 2 0 002-2V6a2 2 0 00-2-2H6a2 2 0 00-2 2v12a2 2 0 002 2z" />
        </svg>
        <div className="text-neutral-400">No images yet. Use “Add Images” to upload some.</div>
      </div>
    );
  }

  return (
    <>
      {/* Sticky Filter Bar */}
      <FilterBar
        filters={filters}
        onChange={setFilters}
        sortMode={sortMode}
        onSortChange={changeSort}
        imageCount={images.length}
        filteredCount={filteredImages.length}
      />

      {/* Toolbar: batch-select entry / selection controls + density control */}
      <div className="flex items-center justify-between gap-3 mb-4">
        {isSelectMode ? (
          <div className="flex items-center gap-4 p-2 px-3 bg-neutral-800 rounded-lg">
            <span className="text-white text-sm font-medium">
              {selectedIds.size} selected
            </span>
            <button
              onClick={selectAll}
              className="text-sm text-blue-400 hover:text-blue-300"
            >
              Select all ({filteredImages.length.toLocaleString()})
            </button>
            <button
              onClick={exitSelectMode}
              className="text-sm text-neutral-400 hover:text-white"
            >
              Cancel
            </button>
          </div>
        ) : (
          <button
            onClick={() => setIsSelectMode(true)}
            className="px-3 py-2 bg-neutral-800 border border-neutral-700 rounded-lg text-neutral-300 text-sm hover:border-neutral-600 hover:text-white transition-colors flex items-center gap-2"
          >
            <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 5H7a2 2 0 00-2 2v12a2 2 0 002 2h10a2 2 0 002-2V7a2 2 0 00-2-2h-2M9 5a2 2 0 002 2h2a2 2 0 002-2M9 5a2 2 0 012-2h2a2 2 0 012 2m-3 7l2 2 4-4" />
            </svg>
            Select &amp; tag
          </button>
        )}

        {/* Density control */}
        <div className="flex items-center gap-0.5 bg-neutral-800 rounded-lg p-0.5">
          {DENSITY_OPTIONS.map((opt) => (
            <button
              key={opt.value}
              onClick={() => changeDensity(opt.value)}
              aria-label={opt.label}
              aria-pressed={density === opt.value}
              className={`p-1.5 rounded transition-colors ${
                density === opt.value
                  ? 'bg-neutral-600 text-white'
                  : 'text-neutral-400 hover:text-white'
              }`}
            >
              <DensityIcon n={opt.cells} />
            </button>
          ))}
        </div>
      </div>

      {/* No results message */}
      {filteredImages.length === 0 && (
        <div className="flex flex-col items-center justify-center h-64 text-center gap-3">
          <svg className="w-12 h-12 text-neutral-600" fill="none" stroke="currentColor" viewBox="0 0 24 24">
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.5} d="M21 21l-6-6m2-5a7 7 0 11-14 0 7 7 0 0114 0z" />
          </svg>
          <div className="text-neutral-400">No images match your filters.</div>
          <button
            onClick={() =>
              setFilters({
                searchText: '',
                subjects: [],
                techniques: [],
                mediums: [],
                sources: [],
                genres: [],
                filterMode: filters.filterMode,
                collectionId: null,
              })
            }
            className="px-3 py-1.5 bg-neutral-800 border border-neutral-700 rounded-lg text-sm text-neutral-300 hover:text-white hover:border-neutral-600 transition-colors"
          >
            Clear filters
          </button>
        </div>
      )}

      {/* Masonry Grid */}
      <Masonry
        breakpointCols={DENSITY_PRESETS[density].breakpoints}
        className="flex gap-4 w-full"
        columnClassName="flex flex-col gap-4"
      >
        {visibleImages.map((image, index) => (
          <GridCard
            key={image.id}
            image={image}
            priority={index < 10}
            sizes={DENSITY_PRESETS[density].sizes}
            isSelectMode={isSelectMode}
            isSelected={selectedIds.has(image.id)}
            isFavorite={favoriteIds.has(image.id)}
            isPopping={poppingId === image.id}
            onOpen={() => handleImageClick(image)}
            onToggleFavorite={() => toggleFavorite(image.id)}
          />
        ))}
      </Masonry>

      {/* Sentinel that triggers rendering the next batch */}
      {visibleCount < filteredImages.length && (
        <div ref={loadMoreRef} className="h-px" />
      )}

      {/* Lightbox */}
      {selectedImage && (() => {
        const currentIndex = filteredImages.findIndex((img) => img.id === selectedImage.id);
        return (
          <Lightbox
            image={selectedImage}
            onClose={() => {
              setSelectedImage(null);
              refreshCollectionNames(); // collections may have changed in the lightbox
            }}
            onUpdate={handleImageUpdate}
            onDelete={handleImageDelete}
            isFavorite={favoriteIds.has(selectedImage.id)}
            onToggleFavorite={() => toggleFavorite(selectedImage.id)}
            index={currentIndex >= 0 ? currentIndex + 1 : undefined}
            total={filteredImages.length}
            onPrev={
              currentIndex > 0
                ? () => setSelectedImage(filteredImages[currentIndex - 1])
                : undefined
            }
            onNext={
              currentIndex >= 0 && currentIndex < filteredImages.length - 1
                ? () => setSelectedImage(filteredImages[currentIndex + 1])
                : undefined
            }
          />
        );
      })()}

      {/* Batch Tag Panel */}
      {isSelectMode && selectedIds.size > 0 && (
        <BatchTagPanel
          selectedImageIds={Array.from(selectedIds)}
          onComplete={handleBatchComplete}
          onCancel={exitSelectMode}
          allFavorited={allSelectedFavorited}
          onToggleFavorite={() => bulkSetFavorite(!allSelectedFavorited)}
          onDelete={() => setShowBulkDelete(true)}
          onCollectionsChanged={refreshCollectionNames}
          busy={bulkBusy}
        />
      )}

      {/* Bulk delete confirmation — typing "delete" is required for large
          selections, since this permanently removes rows and files */}
      {showBulkDelete && (() => {
        const count = selectedIds.size;
        const needsTyping = count > 25;
        const canConfirm =
          !bulkBusy && count > 0 && (!needsTyping || bulkDeleteText.trim().toLowerCase() === 'delete');
        return (
          <div
            className="fixed inset-0 z-[60] bg-black/80 flex items-center justify-center p-4"
            onClick={() => !bulkBusy && closeBulkDelete()}
          >
            <div
              role="dialog"
              aria-modal="true"
              className="bg-neutral-800 rounded-xl p-6 max-w-sm w-full shadow-2xl"
              onClick={(e) => e.stopPropagation()}
            >
              <h3 className="text-lg font-semibold text-white mb-2">
                Delete {count.toLocaleString()} image{count === 1 ? '' : 's'}?
              </h3>
              <p className="text-neutral-400 text-sm mb-4">
                This permanently removes {count === 1 ? 'it' : 'them'} from your library, from any
                collections, and from storage. This can&apos;t be undone.
              </p>
              {needsTyping && (
                <div className="mb-4">
                  <label className="text-neutral-400 text-sm block mb-1" htmlFor="bulk-delete-confirm">
                    Type <span className="text-white font-medium">delete</span> to confirm
                  </label>
                  <input
                    id="bulk-delete-confirm"
                    autoFocus
                    value={bulkDeleteText}
                    onChange={(e) => setBulkDeleteText(e.target.value)}
                    onKeyDown={(e) => e.key === 'Enter' && canConfirm && bulkDelete()}
                    className="w-full px-3 py-2 bg-neutral-900 border border-neutral-700 rounded-lg text-white text-sm focus:outline-none focus:border-neutral-500"
                  />
                </div>
              )}
              <div className="flex gap-3">
                <button
                  onClick={closeBulkDelete}
                  disabled={bulkBusy}
                  className="flex-1 py-2 px-4 bg-neutral-700 text-white rounded-lg font-medium hover:bg-neutral-600 transition-colors disabled:opacity-50"
                >
                  Cancel
                </button>
                <button
                  onClick={bulkDelete}
                  disabled={!canConfirm}
                  className="flex-1 py-2 px-4 bg-red-600 text-white rounded-lg font-medium hover:bg-red-700 transition-colors disabled:opacity-50"
                >
                  {bulkBusy ? 'Deleting…' : `Delete ${count.toLocaleString()}`}
                </button>
              </div>
            </div>
          </div>
        );
      })()}
    </>
  );
}
