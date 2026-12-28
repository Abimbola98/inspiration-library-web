'use client';

/**
 * TagInput Component
 * 
 * A reusable input for selecting/creating tags with:
 * - Autocomplete suggestions from existing tags
 * - Ability to create new tags on the fly
 * - Display of selected tags as removable chips
 * 
 * Used across all tag categories defined in src/lib/supabase.ts.
 */

import { useState, useEffect, useRef } from 'react';
import { supabase, TagCategory } from '@/lib/supabase';

type TagInputProps = {
  // Which tag category
  category: TagCategory;
  
  // Currently selected tag names
  selectedTags: string[];
  
  // Callback when tags change
  onChange: (tags: string[]) => void;
  
  // Optional placeholder text
  placeholder?: string;
  
  // Whether to open dropdown upward (for bottom-positioned panels)
  dropUp?: boolean;
};

export default function TagInput({
  category,
  selectedTags,
  onChange,
  placeholder = 'Add tags...',
  dropUp = false,
}: TagInputProps) {
  // The current text in the input field
  const [inputValue, setInputValue] = useState('');
  
  // All existing tags from the database (for autocomplete)
  const [allTags, setAllTags] = useState<string[]>([]);
  
  // Filtered suggestions based on input
  const [suggestions, setSuggestions] = useState<string[]>([]);
  
  // Whether the dropdown is open
  const [isOpen, setIsOpen] = useState(false);
  
  // Which suggestion is highlighted (for keyboard navigation)
  const [highlightedIndex, setHighlightedIndex] = useState(-1);
  
  // Ref to the input for focus management
  const inputRef = useRef<HTMLInputElement>(null);
  
  // Ref to the container for click-outside detection
  const containerRef = useRef<HTMLDivElement>(null);

  /**
   * Fetch all existing tags on mount
   * This populates the autocomplete suggestions
   */
  useEffect(() => {
    async function fetchTags() {
      const { data, error } = await supabase
        .from(category)
        .select('name')
        .order('name');
      
      if (!error && data) {
        setAllTags(data.map((t) => t.name));
      }
    }
    fetchTags();
  }, [category]);

  /**
   * Filter suggestions when input changes
   */
  useEffect(() => {
    if (inputValue.trim() === '') {
      setSuggestions([]);
      return;
    }

    const search = inputValue.toLowerCase();
    const filtered = allTags.filter(
      (tag) =>
        tag.toLowerCase().includes(search) &&
        !selectedTags.some((t) => t.toLowerCase() === tag.toLowerCase()) // Don't suggest already-selected tags
    );
    
    setSuggestions(filtered);
    setHighlightedIndex(-1);
  }, [inputValue, allTags, selectedTags]);

  /**
   * Close dropdown when clicking outside
   */
  useEffect(() => {
    function handleClickOutside(e: MouseEvent) {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
        setIsOpen(false);
      }
    }
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  /**
   * Add a tag (either from suggestions or as a new tag)
   */
  async function addTag(tagName: string) {
    const trimmed = tagName.trim();
    if (!trimmed || selectedTags.some((t) => t.toLowerCase() === trimmed.toLowerCase())) return;

    // Match existing tag case-insensitively so saved names match the DB row exactly
    const existing = allTags.find((t) => t.toLowerCase() === trimmed.toLowerCase());
    const canonicalName = existing ?? trimmed;

    // If it's a new tag, create it in the database
    if (!existing) {
      const { error } = await supabase
        .from(category)
        .insert({ name: canonicalName });
      
      if (error) {
        console.error('Error creating tag:', error);
        return;
      }
      
      // Add to local list so it shows in future autocomplete
      setAllTags((prev) => [...prev, canonicalName].sort());
    }

    onChange([...selectedTags, canonicalName]);
    setInputValue('');
    setSuggestions([]);
    setIsOpen(false);
  }

  /**
   * Remove a tag
   */
  function removeTag(tagName: string) {
    onChange(selectedTags.filter((t) => t !== tagName));
  }

  /**
   * Handle keyboard navigation
   */
  function handleKeyDown(e: React.KeyboardEvent) {
    if (e.key === 'Enter') {
      e.preventDefault();
      if (highlightedIndex >= 0 && suggestions[highlightedIndex]) {
        addTag(suggestions[highlightedIndex]);
      } else if (inputValue.trim()) {
        addTag(inputValue);
      }
    } else if (e.key === 'ArrowDown') {
      e.preventDefault();
      setHighlightedIndex((prev) =>
        prev < suggestions.length - 1 ? prev + 1 : prev
      );
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      setHighlightedIndex((prev) => (prev > 0 ? prev - 1 : -1));
    } else if (e.key === 'Escape') {
      setIsOpen(false);
      setInputValue('');
    } else if (e.key === 'Backspace' && inputValue === '' && selectedTags.length > 0) {
      // Remove last tag when backspace on empty input
      removeTag(selectedTags[selectedTags.length - 1]);
    }
  }

  // Dropdown position classes
  const dropdownPositionClasses = dropUp
    ? 'bottom-full mb-1' // Opens upward
    : 'top-full mt-1';   // Opens downward (default)

  return (
    <div ref={containerRef} className="relative">
      {/* Selected tags as chips */}
      <div className="flex flex-wrap gap-2 mb-2">
        {selectedTags.map((tag) => (
          <span
            key={tag}
            className="inline-flex items-center gap-1 px-2 py-1 bg-neutral-700 rounded text-sm"
          >
            {tag}
            <button
              type="button"
              onClick={() => removeTag(tag)}
              className="text-neutral-400 hover:text-white"
            >
              <svg className="w-3 h-3" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
              </svg>
            </button>
          </span>
        ))}
      </div>

      {/* Input field */}
      <input
        ref={inputRef}
        type="text"
        value={inputValue}
        onChange={(e) => {
          setInputValue(e.target.value);
          setIsOpen(true);
        }}
        onFocus={() => setIsOpen(true)}
        onKeyDown={handleKeyDown}
        placeholder={selectedTags.length === 0 ? placeholder : ''}
        className="w-full px-3 py-2 bg-neutral-800 border border-neutral-700 rounded-lg text-white placeholder-neutral-500 focus:outline-none focus:border-neutral-500"
      />

      {/* Suggestions dropdown */}
      {isOpen && (suggestions.length > 0 || (inputValue.trim() && !allTags.some((t) => t.toLowerCase() === inputValue.trim().toLowerCase()))) && (
        <div className={`absolute z-50 w-full ${dropdownPositionClasses} bg-neutral-800 border border-neutral-700 rounded-lg shadow-lg max-h-48 overflow-y-auto`}>
          {suggestions.map((suggestion, index) => (
            <button
              key={suggestion}
              type="button"
              onClick={() => addTag(suggestion)}
              className={`w-full px-3 py-2 text-left text-sm hover:bg-neutral-700 ${
                index === highlightedIndex ? 'bg-neutral-700' : ''
              }`}
            >
              {suggestion}
            </button>
          ))}
          
          {/* Option to create new tag if it doesn't exist */}
          {inputValue.trim() && !allTags.some((t) => t.toLowerCase() === inputValue.trim().toLowerCase()) && (
            <button
              type="button"
              onClick={() => addTag(inputValue)}
              className={`w-full px-3 py-2 text-left text-sm hover:bg-neutral-700 text-blue-400 ${
                highlightedIndex === suggestions.length ? 'bg-neutral-700' : ''
              }`}
            >
              Create "{inputValue.trim()}"
            </button>
          )}
        </div>
      )}
    </div>
  );
}
