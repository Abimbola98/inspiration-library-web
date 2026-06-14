/**
 * Home Page
 */

'use client';

import { useState } from 'react';
import ImageGrid from '@/components/ImageGrid';
import CollectionsPanel from '@/components/CollectionsPanel';
import UploadPanel from '@/components/UploadPanel';
import BackToTop from '@/components/BackToTop';
import { useToast } from '@/components/Toast';

export default function Home() {
  const { showToast } = useToast();
  const [showCollections, setShowCollections] = useState(false);
  const [showUpload, setShowUpload] = useState(false);
  // Bumped after uploads so ImageGrid refetches
  const [refreshKey, setRefreshKey] = useState(0);
  // Set when "View" is picked on a collection, to filter the grid to it
  const [collectionView, setCollectionView] = useState<{ id: string; nonce: number } | null>(null);

  return (
    <div>
      {/* Header — stacks on mobile (title above full-width buttons), inline on desktop */}
      <header className="flex flex-col gap-3 md:flex-row md:items-center md:justify-between mb-6">
        <h1 className="text-2xl font-bold text-white">Inspiration Library</h1>
        <div className="flex items-center gap-2 w-full md:w-auto">
          <button
            onClick={() => setShowUpload(true)}
            className="flex-1 md:flex-none justify-center px-4 py-2 bg-white text-black rounded-lg text-sm font-medium hover:bg-neutral-200 transition-colors flex items-center gap-2"
          >
            <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 4v16m8-8H4" />
            </svg>
            Add Images
          </button>
          <button
            onClick={() => setShowCollections(true)}
            className="flex-1 md:flex-none justify-center px-4 py-2 bg-neutral-800 border border-neutral-700 rounded-lg text-neutral-300 text-sm hover:border-neutral-600 hover:text-white transition-colors flex items-center gap-2"
          >
            <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 11H5m14 0a2 2 0 012 2v6a2 2 0 01-2 2H5a2 2 0 01-2-2v-6a2 2 0 012-2m14 0V9a2 2 0 00-2-2M5 11V9a2 2 0 012-2m0 0V5a2 2 0 012-2h6a2 2 0 012 2v2M7 7h10" />
            </svg>
            Collections
          </button>
        </div>
      </header>

      {/* Main image grid with filters */}
      <ImageGrid refreshKey={refreshKey} collectionView={collectionView} />

      {/* Upload Panel */}
      <UploadPanel
        isOpen={showUpload}
        onClose={() => setShowUpload(false)}
        onComplete={(count) => {
          setRefreshKey((key) => key + 1);
          showToast(`Uploaded ${count} image${count > 1 ? 's' : ''}`, 'success');
        }}
      />

      {/* Collections Panel */}
      <CollectionsPanel
        isOpen={showCollections}
        onClose={() => setShowCollections(false)}
        onViewCollection={(id) =>
          setCollectionView({ id, nonce: Date.now() })
        }
      />

      {/* Floating back-to-top button */}
      <BackToTop />
    </div>
  );
}
