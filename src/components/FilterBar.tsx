'use client';

/**
 * FilterBar Component
 * 
 * Sticky filter bar with:
 * - Text search for artist/filename
 * - Four tag category filters: Subjects, Techniques, Sources, Genres
 * - AND/OR toggle
 * - Shuffle button
 * - Ability to create new tags from filter dropdowns
 */

import { useState, useEffect, useRef } from 'react';
import { supabase } from '@/lib/supabase';

export type FilterState = {
  searchText: string;
  subjects: string[];
  techniques: string[];
  sources: string[];
  genres: string[];
  filterMode: 'AND' | 'OR';
};

type FilterBarProps = {
  filters: FilterState;
  onChange: (filters: FilterState) => void;
  onShuffle: () => void;
  imageCount: number;
  filteredCount: number;
};

type TagDropdownProps = {
  label: string;
  category: 'subjects' | 'techniques' | 'sources' | 'genres';
  selected: string[];
  onToggle: (tag: string) => void;
  colorClass: string;
  badgeClass: string;
};

function TagDropdown({ label, category, selected, onToggle, colorClass, badgeClass }: TagDropdownProps) {
  const [isOpen, setIsOpen] = useState(false);
  const [allTags, setAllTags] = useState<string[]>([]);
  const [searchValue, setSearchValue] = useState('');
  const [isCreating, setIsCreating] = useState(false);
  const ref = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    async function fetchTags() {
      const { data } = await supabase.from(category).select('name').order('name');
      setAllTags(data?.map((t) => t.name) || []);
    }
    fetchTags();
  }, [category]);

  useEffect(() => {
    function handleClickOutside(e: MouseEvent) {
      if (ref.current && !ref.current.contains(e.target as Node)) {
        setIsOpen(false);
        setSearchValue('');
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

  function handleKeyDown(e: React.KeyboardEvent) {
    if (e.key === 'Enter' && isNewTag) {
      e.preventDefault();
      handleCreateTag();
    } else if (e.key === 'Escape') {
      setIsOpen(false);
      setSearchValue('');
    }
  }

  return (
    <div ref={ref} className="relative">
      <button
        onClick={() => setIsOpen(!isOpen)}
        className={`px-3 py-2 rounded-lg text-sm border transition-colors ${
          selected.length > 0
            ? colorClass
            : 'bg-neutral-800 border-neutral-700 text-neutral-300 hover:border-neutral-600'
        }`}
      >
        {label}
        {selected.length > 0 && (
          <span className={`ml-1.5 px-1.5 py-0.5 rounded text-xs ${badgeClass}`}>
            {selected.length}
          </span>
        )}
      </button>
      
      {isOpen && (
        <div className="absolute top-full left-0 mt-1 w-56 bg-neutral-800 border border-neutral-700 rounded-lg shadow-xl z-30 overflow-hidden">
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
          <div className="max-h-52 overflow-y-auto">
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
                <button
                  key={tag}
                  onClick={() => onToggle(tag)}
                  className={`w-full px-3 py-2 text-left text-sm hover:bg-neutral-700 flex items-center gap-2 ${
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
                  {tag}
                </button>
              ))
            )}
          </div>
        </div>
      )}
    </div>
  );
}

export default function FilterBar({
  filters,
  onChange,
  onShuffle,
  imageCount,
  filteredCount,
}: FilterBarProps) {
  function toggleTag(category: 'subjects' | 'techniques' | 'sources' | 'genres', tag: string) {
    const current = filters[category];
    const updated = current.includes(tag)
      ? current.filter((t) => t !== tag)
      : [...current, tag];
    onChange({ ...filters, [category]: updated });
  }

  const hasActiveFilters =
    filters.searchText ||
    filters.subjects.length > 0 ||
    filters.techniques.length > 0 ||
    filters.sources.length > 0 ||
    filters.genres.length > 0;

  const hasTagFilters = 
    filters.subjects.length > 0 ||
    filters.techniques.length > 0 ||
    filters.sources.length > 0 ||
    filters.genres.length > 0;

  function clearFilters() {
    onChange({
      searchText: '',
      subjects: [],
      techniques: [],
      sources: [],
      genres: [],
      filterMode: filters.filterMode,
    });
  }

  return (
    <div className="sticky top-0 z-20 bg-neutral-950 pb-4 pt-2 -mx-4 px-4 md:-mx-8 md:px-8">
      {/* Main filter row */}
      <div className="flex flex-wrap items-center gap-2 md:gap-3">
        {/* Text search */}
        <div className="relative">
          <input
            type="text"
            value={filters.searchText}
            onChange={(e) => onChange({ ...filters, searchText: e.target.value })}
            placeholder="Search..."
            className="w-40 md:w-56 px-3 py-2 pl-9 bg-neutral-800 border border-neutral-700 rounded-lg text-white text-sm placeholder-neutral-500 focus:outline-none focus:border-neutral-500"
          />
          <svg
            className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-neutral-500"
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

        {/* Tag dropdowns */}
        <TagDropdown
          label="Subjects"
          category="subjects"
          selected={filters.subjects}
          onToggle={(tag) => toggleTag('subjects', tag)}
          colorClass="bg-blue-900/50 border-blue-700 text-blue-300"
          badgeClass="bg-blue-600"
        />

        <TagDropdown
          label="Techniques"
          category="techniques"
          selected={filters.techniques}
          onToggle={(tag) => toggleTag('techniques', tag)}
          colorClass="bg-purple-900/50 border-purple-700 text-purple-300"
          badgeClass="bg-purple-600"
        />

        <TagDropdown
          label="Sources"
          category="sources"
          selected={filters.sources}
          onToggle={(tag) => toggleTag('sources', tag)}
          colorClass="bg-green-900/50 border-green-700 text-green-300"
          badgeClass="bg-green-600"
        />

        <TagDropdown
          label="Genres"
          category="genres"
          selected={filters.genres}
          onToggle={(tag) => toggleTag('genres', tag)}
          colorClass="bg-orange-900/50 border-orange-700 text-orange-300"
          badgeClass="bg-orange-600"
        />

        {/* AND/OR toggle */}
        {hasTagFilters && (
          <div className="flex items-center bg-neutral-800 rounded-lg p-0.5">
            <button
              onClick={() => onChange({ ...filters, filterMode: 'AND' })}
              className={`px-3 py-1.5 rounded text-xs font-medium transition-colors ${
                filters.filterMode === 'AND'
                  ? 'bg-neutral-600 text-white'
                  : 'text-neutral-400 hover:text-white'
              }`}
            >
              AND
            </button>
            <button
              onClick={() => onChange({ ...filters, filterMode: 'OR' })}
              className={`px-3 py-1.5 rounded text-xs font-medium transition-colors ${
                filters.filterMode === 'OR'
                  ? 'bg-neutral-600 text-white'
                  : 'text-neutral-400 hover:text-white'
              }`}
            >
              OR
            </button>
          </div>
        )}

        {/* Spacer */}
        <div className="flex-1" />

        {/* Shuffle button */}
        <button
          onClick={onShuffle}
          className="px-3 py-2 bg-neutral-800 border border-neutral-700 rounded-lg text-neutral-300 text-sm hover:border-neutral-600 hover:text-white transition-colors flex items-center gap-2"
        >
          <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
            <path
              strokeLinecap="round"
              strokeLinejoin="round"
              strokeWidth={2}
              d="M4 4v5h.582m15.356 2A8.001 8.001 0 004.582 9m0 0H9m11 11v-5h-.581m0 0a8.003 8.003 0 01-15.357-2m15.357 2H15"
            />
          </svg>
          <span className="hidden md:inline">Shuffle</span>
        </button>

        {/* Clear filters */}
        {hasActiveFilters && (
          <button
            onClick={clearFilters}
            className="px-3 py-2 text-neutral-400 text-sm hover:text-white transition-colors"
          >
            Clear
          </button>
        )}
      </div>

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
