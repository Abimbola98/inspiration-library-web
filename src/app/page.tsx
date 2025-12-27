/**
 * Home Page
 */

'use client';

import { useState } from 'react';
import ImageGrid from '@/components/ImageGrid';
import CollectionsPanel from '@/components/CollectionsPanel';

export default function Home() {
  const [showCollections, setShowCollections] = useState(false);

  return (
    <div>
      {/* Header */}
      <header className="flex items-center justify-between mb-6">
        <h1 className="text-2xl font-bold text-white">Inspiration Library</h1>
        <button
          onClick={() => setShowCollections(true)}
          className="px-4 py-2 bg-neutral-800 border border-neutral-700 rounded-lg text-neutral-300 text-sm hover:border-neutral-600 hover:text-white transition-colors flex items-center gap-2"
        >
          <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 11H5m14 0a2 2 0 012 2v6a2 2 0 01-2 2H5a2 2 0 01-2-2v-6a2 2 0 012-2m14 0V9a2 2 0 00-2-2M5 11V9a2 2 0 012-2m0 0V5a2 2 0 012-2h6a2 2 0 012 2v2M7 7h10" />
          </svg>
          Collections
        </button>
      </header>

      {/* Main image grid with filters */}
      <ImageGrid />

      {/* Collections Panel */}
      <CollectionsPanel
        isOpen={showCollections}
        onClose={() => setShowCollections(false)}
      />
    </div>
  );
}
