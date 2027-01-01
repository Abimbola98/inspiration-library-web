'use client';

/**
 * FilterBar Component
 * 
 * Sticky filter bar with:
 * - Text search for artist/tags/filename/notes
 * - Tag category filters across all 11 categories (including Artists)
 * - AND/OR toggle
 * - Sort menu: shuffle, newest first, oldest first (by date added)
 * - Ability to create and delete tags from filter dropdowns
 */

import { useState, useEffect, useRef } from 'react';
import {
  supabase,
  TAG_CATEGORIES,
  TAG_CATEGORY_KEYS,
  TAG_CATEGORY_MAP,
  TagCategory,
  TagValues,
  createEmptyTagValues,
} from '@/lib/supabase';

export type FilterState = TagValues & {
  searchText: string;
  filterMode: 'AND' | 'OR';
  // Show only images in this collection (null = all images)
  collectionId: string | null;
};

// Grid order: a random shuffle, or by date added
export type SortMode = 'random' | 'newest' | 'oldest';

type FilterBarProps = {
  filters: FilterState;
  onChange: (filters: FilterState) => void;
  sortMode: SortMode;
  onSortChange: (mode: SortMode) => void;
  imageCount: number;
  filteredCount: number;
};

const SORT_OPTIONS: Array<{ value: SortMode; label: string; short: string; icon: string }> = [
  {
    value: 'random',
    label: 'Shuffle',
    short: 'Shuffle',
    icon: 'M4 4v5h.582m15.356 2A8.001 8.001 0 004.582 9m0 0H9m11 11v-5h-.581m0 0a8.003 8.003 0 01-15.357-2m15.357 2H15',
  },
  { value: 'newest', label: 'Newest first', short: 'Newest', icon: 'M3 4h13M3 8h9m-9 4h9m5-4v12m0 0l-4-4m4 4l4-4' },
  { value: 'oldest', label: 'Oldest first', short: 'Oldest', icon: 'M3 4h13M3 8h9m-9 4h6m4 0l4-4m0 0l4 4m-4-4v12' },
];

function SortIcon({ path }: { path: string }) {
  return (
    <svg className="w-4 h-4 flex-shrink-0" fill="none" stroke="currentColor" viewBox="0 0 24 24">
      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d={path} />
    </svg>
  );
}

// Pick left vs right alignment for a dropdown menu so it never clips past the
// viewport edges regardless of where its trigger sits in the filter bar.
function getDropdownAlign(
  triggerEl: HTMLElement | null,
  menuWidth: number,
  preferRight = false
): 'left' | 'right' {
  if (!triggerEl || typeof window === 'undefined') return preferRight ? 'right' : 'left';
  const rect = triggerEl.getBoundingClientRect();
  const pad = 16;
  const fitsLeft = rect.left + menuWidth <= window.innerWidth - pad;
  const fitsRight = rect.right - menuWidth >= pad;
  if (preferRight) {
    return fitsRight || !fitsLeft ? 'right' : 'left';
  }
  return !fitsLeft && fitsRight ? 'right' : 'left';
}

// One icon-only button opening Shuffle / Newest / Oldest.
// Picking Shuffle again deals a new random order.
function SortMenu({ value, onChange }: { value: SortMode; onChange: (mode: SortMode) => void }) {
  const [isOpen, setIsOpen] = useState(false);
  const [align, setAlign] = useState<'left' | 'right'>('right');
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    function handleClickOutside(e: MouseEvent) {
      if (ref.current && !ref.current.contains(e.target as Node)) setIsOpen(false);
    }
    function handleEscape(e: KeyboardEvent) {
      if (e.key === 'Escape') setIsOpen(false);
    }
    document.addEventListener('mousedown', handleClickOutside);
    document.addEventListener('keydown', handleEscape);
    return () => {
      document.removeEventListener('mousedown', handleClickOutside);
      document.removeEventListener('keydown', handleEscape);
    };
  }, []);

  const current = SORT_OPTIONS.find((o) => o.value === value) ?? SORT_OPTIONS[0];

  function handleToggle() {
    setIsOpen((open) => {
      const next = !open;
      if (next) setAlign(getDropdownAlign(ref.current, 192, true));
      return next;
    });
  }

  return (
    <div ref={ref} className="relative flex-shrink-0 xl:flex-auto">
      <button
        onClick={handleToggle}
        aria-haspopup="menu"
        aria-expanded={isOpen}
        aria-label={`Sort order: ${current.label}`}
        title={`Sort: ${current.label}`}
        className="w-full h-[40px] px-3 xl:px-2 2xl:px-3 bg-neutral-800 border border-yellow-500/70 rounded-lg text-neutral-200 text-sm xl:text-[13px] 2xl:text-sm whitespace-nowrap hover:border-yellow-400 hover:text-white transition-colors flex items-center justify-center gap-1.5"
      >
        <span className="text-yellow-400 flex items-center">
          <SortIcon path={current.icon} />
        </span>
        <span className="hidden md:inline">{current.short}</span>
        <svg className="hidden 2xl:block w-3 h-3 text-neutral-400" fill="none" stroke="currentColor" viewBox="0 0 24 24">
          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 9l-7 7-7-7" />
        </svg>
      </button>

      {isOpen && (
        <div
          role="menu"
          className={`absolute ${align === 'right' ? 'right-0' : 'left-0'} top-full mt-1 w-48 py-1 bg-neutral-800 border border-neutral-700 rounded-lg shadow-xl z-30 overflow-hidden`}
        >
          {SORT_OPTIONS.map((option) => {
            const selected = option.value === value;
            return (
              <button
                key={option.value}
                role="menuitemradio"
                aria-checked={selected}
                onClick={() => {
                  onChange(option.value);
                  setIsOpen(false);
                }}
                className={`w-full px-3 py-2 text-left text-sm flex items-center gap-2 hover:bg-neutral-700 ${
                  selected ? 'text-white' : 'text-neutral-300'
                }`}
              >
                <SortIcon path={option.icon} />
                <span className="flex-1">
                  {option.value === 'random' && selected ? 'Shuffle again' : option.label}
                </span>
                {selected && (
                  <svg className="w-4 h-4 text-blue-400" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M5 13l4 4L19 7" />
                  </svg>
                )}
              </button>
            );
          })}
        </div>
      )}
    </div>
  );
}

type TagDropdownProps = {
  label: string;
  category: TagCategory;
  selected: string[];
  onToggle: (tag: string) => void;
  onRemoveFromFilter: (tag: string) => void;
  colorClass: string;
  badgeClass: string;
};

function TagDropdown({ label, category, selected, onToggle, onRemoveFromFilter, colorClass, badgeClass }: TagDropdownProps) {
  const [isOpen, setIsOpen] = useState(false);
  const [align, setAlign] = useState<'left' | 'right'>('left');
  const [allTags, setAllTags] = useState<string[]>([]);
  const [searchValue, setSearchValue] = useState('');
  const [isCreating, setIsCreating] = useState(false);
  const [deleteConfirm, setDeleteConfirm] = useState<string | null>(null);
  const [isDeleting, setIsDeleting] = useState(false);
  const ref = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);

  async function fetchTags() {
    const { data, error } = await supabase.from(category).select('name').order('name');
    if (error) {
      setAllTags([]);
      return;
    }
    setAllTags(data?.map((t) => t.name) || []);
  }

  useEffect(() => {
    fetchTags();
  }, [category]);

  useEffect(() => {
    if (isOpen) fetchTags();
  }, [isOpen]);

  useEffect(() => {
    function handleClickOutside(e: MouseEvent) {
      if (ref.current && !ref.current.contains(e.target as Node)) {
        setIsOpen(false);
        setSearchValue('');
        setDeleteConfirm(null);
      }
    }
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  // Focus input when dropdown opens
  useEffect(() => {
    if (isOpen && inputRef.current) {
      inputRef.current.focus();
    }
  }, [isOpen]);

  // Filter tags based on search
  const filteredTags = searchValue
    ? allTags.filter((tag) => tag.toLowerCase().includes(searchValue.toLowerCase()))
    : allTags;

  // Check if search value is a new tag
  const trimmedSearch = searchValue.trim();
  const isNewTag = trimmedSearch && !allTags.some((tag) => tag.toLowerCase() === trimmedSearch.toLowerCase());

  async function handleCreateTag() {
    if (!trimmedSearch || isCreating) return;
    
    setIsCreating(true);
    
    try {
      const { error } = await supabase.from(category).insert({ name: trimmedSearch });
      
      if (error) {
        console.error('Error creating tag:', error);
        return;
      }
      
      // Add to local list and select it
      setAllTags((prev) => [...prev, trimmedSearch].sort());
      onToggle(trimmedSearch);
      setSearchValue('');
    } catch (error) {
      console.error('Error creating tag:', error);
    } finally {
      setIsCreating(false);
    }
  }

  async function handleDeleteTag(tagName: string) {
    if (isDeleting) return;
    
    setIsDeleting(true);
    
    try {
      // Get the tag ID first
      const { data: tagData } = await supabase
        .from(category)
        .select('id')
        .eq('name', tagName)
        .single();
      
      if (!tagData) return;

      // Resolve junction table and FK column from shared category config
      const { junctionTable, idColumn } = TAG_CATEGORY_MAP[category];
      
      // Delete from junction table first
      await supabase.from(junctionTable).delete().eq(idColumn, tagData.id);
      
      // Delete the tag itself
      const { error } = await supabase.from(category).delete().eq('id', tagData.id);
      
      if (error) {
        console.error('Error deleting tag:', error);
        return;
      }
      
      // Remove from local list
      setAllTags((prev) => prev.filter((t) => t !== tagName));
      
      // Remove from selected filters if it was selected
      if (selected.includes(tagName)) {
        onRemoveFromFilter(tagName);
      }
      
      setDeleteConfirm(null);
    } catch (error) {
      console.error('Error deleting tag:', error);
    } finally {
      setIsDeleting(false);
    }
  }

  function handleKeyDown(e: React.KeyboardEvent) {
    if (e.key === 'Enter' && isNewTag) {
      e.preventDefault();
      handleCreateTag();
    } else if (e.key === 'Escape') {
      setIsOpen(false);
      setSearchValue('');
      setDeleteConfirm(null);
    }
  }

  function handleToggle() {
    setIsOpen((open) => {
      const next = !open;
      if (next) setAlign(getDropdownAlign(ref.current, 256, false));
      return next;
    });
  }

  return (
    <div ref={ref} className="relative flex-shrink-0 xl:flex-auto">
      <button
        onClick={handleToggle}
        className={`w-full h-[40px] px-3 xl:px-1.5 2xl:px-3 rounded-lg text-sm xl:text-[12px] 2xl:text-sm whitespace-nowrap border transition-colors flex items-center justify-center ${
          selected.length > 0
            ? colorClass
            : 'bg-neutral-800 border-neutral-700 text-neutral-300 hover:border-neutral-600'
        }`}
      >
        {label}
        {selected.length > 0 && (
          <span className={`ml-1 px-1.5 py-0.5 rounded text-xs ${badgeClass}`}>
            {selected.length}
          </span>
        )}
      </button>
      
      {isOpen && (
        <div className={`absolute top-full ${align === 'right' ? 'right-0' : 'left-0'} mt-1 w-64 bg-neutral-800 border border-neutral-700 rounded-lg shadow-xl z-30 overflow-hidden`}>
          {/* Search input */}
          <div className="p-2 border-b border-neutral-700">
            <input
              ref={inputRef}
              type="text"
              value={searchValue}
              onChange={(e) => setSearchValue(e.target.value)}
              onKeyDown={handleKeyDown}
              placeholder={`Search or create ${label.toLowerCase()}...`}
              className="w-full px-2 py-1.5 bg-neutral-700 border border-neutral-600 rounded text-white text-sm placeholder-neutral-400 focus:outline-none focus:border-neutral-500"
            />
          </div>
          
          {/* Tag list */}
          <div className="max-h-52 overflow-y-auto overflow-x-hidden">
            {/* Create new tag option */}
            {isNewTag && (
              <button
                onClick={handleCreateTag}
                disabled={isCreating}
                className="w-full px-3 py-2 text-left text-sm hover:bg-neutral-700 text-blue-400 flex items-center gap-2 border-b border-neutral-700"
              >
                <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 6v6m0 0v6m0-6h6m-6 0H6" />
                </svg>
                {isCreating ? 'Creating...' : `Create "${trimmedSearch}"`}
              </button>
            )}
            
            {filteredTags.length === 0 && !isNewTag ? (
              <div className="px-3 py-2 text-neutral-500 text-sm">
                {searchValue ? 'No matches found' : `No ${label.toLowerCase()} yet`}
              </div>
            ) : (
              filteredTags.map((tag) => (
                <div key={tag} className="group flex items-center hover:bg-neutral-700">
                  {deleteConfirm === tag ? (
                    // Delete confirmation
                    <div className="flex-1 px-3 py-2 flex items-center justify-between">
                      <span className="text-red-400 text-sm">Delete "{tag}"?</span>
                      <div className="flex gap-2">
                        <button
                          onClick={() => handleDeleteTag(tag)}
                          disabled={isDeleting}
                          className="text-xs text-red-400 hover:text-red-300"
                        >
                          {isDeleting ? '...' : 'Yes'}
                        </button>
                        <button
                          onClick={() => setDeleteConfirm(null)}
                          className="text-xs text-neutral-400 hover:text-white"
                        >
                          No
                        </button>
                      </div>
                    </div>
                  ) : (
                    <>
                      <button
                        onClick={() => onToggle(tag)}
                        title={tag}
                        className={`flex-1 min-w-0 px-3 py-2 text-left text-sm flex items-center gap-2 ${
                          selected.includes(tag) ? 'text-white' : 'text-neutral-300'
                        }`}
                      >
                        <span
                          className={`w-4 h-4 rounded border flex items-center justify-center flex-shrink-0 ${
                            selected.includes(tag) ? badgeClass + ' border-transparent' : 'border-neutral-600'
                          }`}
                        >
                          {selected.includes(tag) && (
                            <svg className="w-3 h-3 text-white" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={3} d="M5 13l4 4L19 7" />
                            </svg>
                          )}
                        </span>
                        <span className="truncate">{tag}</span>
                      </button>
                      {/* Delete button - appears on hover */}
                      <button
                        onClick={(e) => {
                          e.stopPropagation();
                          setDeleteConfirm(tag);
                        }}
                        className="px-2 py-2 text-neutral-500 hover:text-red-400 opacity-0 group-hover:opacity-100 transition-opacity"
                        title="Delete tag"
                      >
                        <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 7l-.867 12.142A2 2 0 0116.138 21H7.862a2 2 0 01-1.995-1.858L5 7m5 4v6m4-6v6m1-10V4a1 1 0 00-1-1h-4a1 1 0 00-1 1v3M4 7h16" />
                        </svg>
                      </button>
                    </>
                  )}
                </div>
              ))
            )}
          </div>
        </div>
      )}
    </div>
  );
}

type CollectionOption = {
  id: string;
  name: string;
};

function CollectionDropdown({
  selectedId,
  onSelect,
}: {
  selectedId: string | null;
  onSelect: (id: string | null) => void;
}) {
  const [isOpen, setIsOpen] = useState(false);
  const [align, setAlign] = useState<'left' | 'right'>('right');
  const [collections, setCollections] = useState<CollectionOption[]>([]);
  const ref = useRef<HTMLDivElement>(null);

  async function fetchCollections() {
    const { data } = await supabase.from('collections').select('id, name').order('name');
    // Pin Favourites to the top
    const sorted = (data || []).sort((a, b) =>
      a.name === 'Favourites' ? -1 : b.name === 'Favourites' ? 1 : a.name.localeCompare(b.name)
    );
    setCollections(sorted);
  }

  // Fetch on mount (to resolve the selected name) and refresh when opened
  useEffect(() => {
    fetchCollections();
  }, []);

  useEffect(() => {
    if (isOpen) fetchCollections();
  }, [isOpen]);

  useEffect(() => {
    function handleClickOutside(e: MouseEvent) {
      if (ref.current && !ref.current.contains(e.target as Node)) {
        setIsOpen(false);
      }
    }
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  const selectedName = collections.find((c) => c.id === selectedId)?.name;

  function handleToggle() {
    setIsOpen((open) => {
      const next = !open;
      if (next) setAlign(getDropdownAlign(ref.current, 256, true));
      return next;
    });
  }

  return (
    <div ref={ref} className="relative flex-shrink-0 xl:flex-auto">
      <button
        onClick={handleToggle}
        aria-haspopup="listbox"
        aria-expanded={isOpen}
        aria-label={selectedName ? `Collection filter: ${selectedName}` : 'Filter by collection'}
        title={selectedName ? `Collection: ${selectedName}` : 'Collections'}
        className={`w-full h-[40px] px-3 xl:px-2 2xl:px-3 rounded-lg text-sm xl:text-[13px] 2xl:text-sm whitespace-nowrap border transition-colors flex items-center justify-center gap-1.5 ${
          selectedId
            ? 'bg-yellow-900/50 border-yellow-500 text-yellow-300'
            : 'bg-neutral-800 border-yellow-500/70 text-neutral-200 hover:border-yellow-400 hover:text-white'
        }`}
      >
        <svg
          className={`w-4 h-4 flex-shrink-0 ${selectedId ? 'text-yellow-300' : 'text-yellow-400'}`}
          fill={selectedId ? 'currentColor' : 'none'}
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
        <span className="max-w-[96px] 2xl:max-w-[120px] truncate">{selectedName || 'Collections'}</span>
      </button>

      {isOpen && (
        <div className={`absolute top-full ${align === 'right' ? 'right-0' : 'left-0'} mt-1 w-64 bg-neutral-800 border border-neutral-700 rounded-lg shadow-xl z-30 overflow-hidden`}>
          <div className="max-h-64 overflow-y-auto">
            {collections.length === 0 ? (
              <div className="px-3 py-2 text-neutral-500 text-sm">
                No collections yet. Favourite an image to create one.
              </div>
            ) : (
              collections.map((collection) => {
                const isSelected = collection.id === selectedId;
                return (
                  <button
                    key={collection.id}
                    onClick={() => {
                      onSelect(isSelected ? null : collection.id);
                      setIsOpen(false);
                    }}
                    className={`w-full px-3 py-2 text-left text-sm flex items-center gap-2 hover:bg-neutral-700 ${
                      isSelected ? 'text-white' : 'text-neutral-300'
                    }`}
                  >
                    <span
                      className={`w-4 h-4 rounded border flex items-center justify-center flex-shrink-0 ${
                        isSelected ? 'bg-yellow-600 border-transparent' : 'border-neutral-600'
                      }`}
                    >
                      {isSelected && (
                        <svg className="w-3 h-3 text-white" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={3} d="M5 13l4 4L19 7" />
                        </svg>
                      )}
                    </span>
                    <span className="truncate">{collection.name}</span>
                  </button>
                );
              })
            )}
          </div>
        </div>
      )}
    </div>
  );
}

// Pill colours per filter category (match the dropdown chips)
const pillColors: Record<string, string> = {
  search: 'bg-neutral-700 text-neutral-200 border-neutral-600',
  collection: 'bg-yellow-900/50 text-yellow-300 border-yellow-700',
  ...Object.fromEntries(TAG_CATEGORIES.map((c) => [c.key, c.pillClass])),
};

function FilterPill({
  label,
  colorKey,
  onRemove,
}: {
  label: string;
  colorKey: string;
  onRemove: () => void;
}) {
  return (
    <span
      className={`inline-flex items-center gap-1 pl-2.5 pr-1 py-1 rounded-full text-xs border ${pillColors[colorKey]}`}
    >
      <span className="truncate max-w-[200px]">{label}</span>
      <button
        onClick={onRemove}
        className="flex-shrink-0 rounded-full p-0.5 hover:bg-white/10 transition-colors"
        aria-label={`Remove ${label} filter`}
      >
        <svg className="w-3 h-3" fill="none" stroke="currentColor" viewBox="0 0 24 24">
          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2.5} d="M6 18L18 6M6 6l12 12" />
        </svg>
      </button>
    </span>
  );
}

export default function FilterBar({
  filters,
  onChange,
  sortMode,
  onSortChange,
  imageCount,
  filteredCount,
}: FilterBarProps) {
  // On mobile the tag/collection controls collapse behind a "Filters" toggle
  const [mobileFiltersOpen, setMobileFiltersOpen] = useState(false);

  // Resolve the selected collection's name for its pill
  const [collectionName, setCollectionName] = useState<string | null>(null);
  useEffect(() => {
    if (!filters.collectionId) {
      setCollectionName(null);
      return;
    }
    let cancelled = false;
    supabase
      .from('collections')
      .select('name')
      .eq('id', filters.collectionId)
      .maybeSingle()
      .then(({ data }) => {
        if (!cancelled) setCollectionName(data?.name ?? null);
      });
    return () => {
      cancelled = true;
    };
  }, [filters.collectionId]);

  function toggleTag(category: TagCategory, tag: string) {
    const current = filters[category];
    const updated = current.includes(tag)
      ? current.filter((t) => t !== tag)
      : [...current, tag];
    onChange({ ...filters, [category]: updated });
  }

  function removeFromFilter(category: TagCategory, tag: string) {
    const current = filters[category];
    const updated = current.filter((t) => t !== tag);
    onChange({ ...filters, [category]: updated });
  }

  const totalSelectedTags = TAG_CATEGORY_KEYS.reduce(
    (sum, key) => sum + filters[key].length,
    0
  );

  const hasTagFilters = totalSelectedTags > 0;

  const hasActiveFilters =
    Boolean(filters.searchText) ||
    filters.collectionId !== null ||
    hasTagFilters;

  // Number of filters hidden behind the mobile "Filters" toggle (search stays visible)
  const mobileActiveCount = totalSelectedTags + (filters.collectionId ? 1 : 0);

  function clearFilters() {
    onChange({
      ...createEmptyTagValues(),
      searchText: '',
      filterMode: filters.filterMode,
      collectionId: null,
    });
  }

  return (
    <div className="sticky top-0 z-20 bg-neutral-950 pb-4 pt-2 -mx-4 px-4 md:-mx-8 md:px-8">
      {/* Main filter row — stays on a single line across wide desktop widths (xl+) and wraps cleanly below */}
      <div className="flex flex-wrap xl:flex-nowrap items-center gap-2 xl:gap-1 2xl:gap-1.5">
        {/* Text search — kept compact on desktop so the filter buttons get the extra width */}
        <div className="relative flex-1 min-w-0 md:flex-none md:w-48 xl:flex-[0_1_130px] xl:min-w-[96px] 2xl:flex-[0_1_180px]">
          <input
            type="text"
            value={filters.searchText}
            onChange={(e) => onChange({ ...filters, searchText: e.target.value })}
            placeholder="Search…"
            aria-label="Search artists, tags, notes, collections"
            title="Search artists, tags, notes, collections"
            className="w-full h-[40px] pl-8 pr-2.5 bg-neutral-800 border border-neutral-700 rounded-lg text-white text-sm placeholder-neutral-500 focus:outline-none focus:border-neutral-500"
          />
          <svg
            className="absolute left-2.5 top-1/2 -translate-y-1/2 w-4 h-4 text-neutral-500 pointer-events-none"
            fill="none"
            stroke="currentColor"
            viewBox="0 0 24 24"
          >
            <path
              strokeLinecap="round"
              strokeLinejoin="round"
              strokeWidth={2}
              d="M21 21l-6-6m2-5a7 7 0 11-14 0 7 7 0 0114 0z"
            />
          </svg>
        </div>

        {/* Mobile-only Filters toggle (the dropdown cluster collapses behind this) */}
        <button
          onClick={() => setMobileFiltersOpen((open) => !open)}
          className={`md:hidden flex-shrink-0 h-[40px] px-3 rounded-lg text-sm border transition-colors flex items-center gap-1.5 ${
            mobileFiltersOpen || mobileActiveCount > 0
              ? 'bg-neutral-700 border-neutral-600 text-white'
              : 'bg-neutral-800 border-neutral-700 text-neutral-300'
          }`}
        >
          <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M3 4a1 1 0 011-1h16a1 1 0 011 1v2a1 1 0 01-.293.707L15 12.414V19a1 1 0 01-.553.894l-4 2A1 1 0 019 21v-8.586L3.293 6.707A1 1 0 013 6V4z" />
          </svg>
          Filters
          {mobileActiveCount > 0 && (
            <span className="ml-0.5 px-1.5 py-0.5 rounded bg-neutral-600 text-xs">
              {mobileActiveCount}
            </span>
          )}
        </button>

        {/* Tag/collection cluster — inline on desktop (contents), collapsible panel on mobile */}
        <div
          className={`${
            mobileFiltersOpen ? 'flex' : 'hidden'
          } md:contents w-full flex-wrap items-center gap-2 mt-1 p-3 bg-neutral-900 rounded-lg border border-neutral-800`}
        >
        {/* Tag dropdowns */}
        {TAG_CATEGORIES.map((config) => (
          <TagDropdown
            key={config.key}
            label={config.label}
            category={config.key}
            selected={filters[config.key]}
            onToggle={(tag) => toggleTag(config.key, tag)}
            onRemoveFromFilter={(tag) => removeFromFilter(config.key, tag)}
            colorClass={config.dropdownActiveClass}
            badgeClass={config.badgeClass}
          />
        ))}

        {/* Collection filter */}
        <CollectionDropdown
          selectedId={filters.collectionId}
          onSelect={(id) => onChange({ ...filters, collectionId: id })}
        />
        </div>
        {/* End tag/collection cluster */}

        {/* Sort: shuffle / newest / oldest */}
        <SortMenu value={sortMode} onChange={onSortChange} />
      </div>

      {/* Active filter pills, AND/OR mode toggle, and Clear action */}
      {hasActiveFilters && (
        <div className="flex flex-wrap items-center gap-2 mt-3">
          {hasTagFilters && (
            <div className="flex-shrink-0 flex items-center bg-neutral-800 border border-neutral-700 rounded-lg p-0.5">
              <button
                onClick={() => onChange({ ...filters, filterMode: 'AND' })}
                className={`px-2 py-1 rounded text-xs font-medium transition-colors ${
                  filters.filterMode === 'AND'
                    ? 'bg-neutral-600 text-white'
                    : 'text-neutral-400 hover:text-white'
                }`}
              >
                AND
              </button>
              <button
                onClick={() => onChange({ ...filters, filterMode: 'OR' })}
                className={`px-2 py-1 rounded text-xs font-medium transition-colors ${
                  filters.filterMode === 'OR'
                    ? 'bg-neutral-600 text-white'
                    : 'text-neutral-400 hover:text-white'
                }`}
              >
                OR
              </button>
            </div>
          )}

          {filters.searchText && (
            <FilterPill
              label={`"${filters.searchText}"`}
              colorKey="search"
              onRemove={() => onChange({ ...filters, searchText: '' })}
            />
          )}

          {filters.collectionId && (
            <FilterPill
              label={collectionName || 'Collection'}
              colorKey="collection"
              onRemove={() => onChange({ ...filters, collectionId: null })}
            />
          )}

          {TAG_CATEGORY_KEYS.flatMap((category) =>
            filters[category].map((tag) => (
              <FilterPill
                key={`${category}:${tag}`}
                label={tag}
                colorKey={category}
                onRemove={() => removeFromFilter(category, tag)}
              />
            ))
          )}

          <button
            onClick={clearFilters}
            className="flex-shrink-0 px-2 py-1 text-neutral-400 text-xs hover:text-white transition-colors whitespace-nowrap"
          >
            Clear
          </button>
        </div>
      )}

      {/* Results count */}
      <div className="text-neutral-400 text-sm mt-3">
        {hasActiveFilters ? (
          <>Showing {filteredCount.toLocaleString()} of {imageCount.toLocaleString()} images</>
        ) : (
          <>{imageCount.toLocaleString()} images</>
        )}
      </div>
    </div>
  );
}
