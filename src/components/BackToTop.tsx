'use client';

/**
 * Back-to-top button
 *
 * Floating button, bottom-right, that appears once the page is scrolled
 * down past the threshold. Useful when browsing thousands of images.
 */

import { useEffect, useState } from 'react';

const SHOW_AFTER_PX = 800;

export default function BackToTop() {
  const [visible, setVisible] = useState(false);

  useEffect(() => {
    function onScroll() {
      setVisible(window.scrollY > SHOW_AFTER_PX);
    }
    window.addEventListener('scroll', onScroll, { passive: true });
    onScroll();
    return () => window.removeEventListener('scroll', onScroll);
  }, []);

  if (!visible) return null;

  return (
    <button
      onClick={() => window.scrollTo({ top: 0, behavior: 'smooth' })}
      className="fixed bottom-4 left-4 z-40 p-3 rounded-full bg-neutral-800 border border-neutral-700 text-neutral-300 shadow-2xl hover:border-neutral-600 hover:text-white transition-colors"
      aria-label="Back to top"
    >
      <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M5 15l7-7 7 7" />
      </svg>
    </button>
  );
}
