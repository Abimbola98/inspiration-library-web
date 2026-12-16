'use client';

/**
 * UploadPanel Component
 *
 * Modal for adding images to the library:
 * 1. Pick files (drag & drop or browse)
 * 2. Decode each image in the browser for its dimensions and a small
 *    WebP thumbnail (see src/lib/thumbnails.ts)
 * 3. Get presigned upload URLs from /api/upload
 * 4. Upload each file (and its thumbnail) directly to R2
 * 5. Insert a row in the images table for each successful upload
 */

import { useState, useRef, useCallback } from 'react';
import { supabase } from '@/lib/supabase';
import { THUMB_WIDTH, THUMB_QUALITY } from '@/lib/thumbnails';

type UploadPanelProps = {
  isOpen: boolean;
  onClose: () => void;
  onComplete: (uploadedCount: number) => void;
};

type ItemStatus = 'ready' | 'uploading' | 'done' | 'error';

type UploadItem = {
  file: File;
  status: ItemStatus;
  error?: string;
};

const ACCEPTED_TYPES = ['image/jpeg', 'image/png', 'image/gif', 'image/webp'];
const PRESIGN_BATCH_SIZE = 50;
const UPLOAD_CONCURRENCY = 4;
const PREPARE_CONCURRENCY = 3;

type PreparedImage = { thumb: Blob | null; width: number; height: number };

// Decode the image once (honouring EXIF orientation) to get its displayed
// dimensions and a small thumbnail for the grid. Best-effort: returns null if
// the browser can't decode it, and thumb is null for GIFs (kept animated).
async function prepareImage(file: File): Promise<PreparedImage | null> {
  let bitmap: ImageBitmap;
  try {
    bitmap = await createImageBitmap(file, { imageOrientation: 'from-image' });
  } catch {
    return null;
  }

  const { width, height } = bitmap;
  let thumb: Blob | null = null;

  if (file.type !== 'image/gif') {
    try {
      const scale = Math.min(1, THUMB_WIDTH / width);
      const canvas = document.createElement('canvas');
      canvas.width = Math.max(1, Math.round(width * scale));
      canvas.height = Math.max(1, Math.round(height * scale));
      const ctx = canvas.getContext('2d');
      if (ctx) {
        ctx.imageSmoothingQuality = 'high';
        ctx.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
        const toBlob = (type: string, quality: number) =>
          new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, type, quality));
        thumb = await toBlob('image/webp', THUMB_QUALITY);
        // Browsers that can't encode WebP return PNG instead — use JPEG then
        if (!thumb || thumb.type !== 'image/webp') thumb = await toBlob('image/jpeg', 0.8);
      }
    } catch {
      thumb = null;
    }
  }

  bitmap.close();
  return { thumb, width, height };
}

// Read an image file's natural pixel dimensions in the browser (best-effort)
function readImageDimensions(file: File): Promise<{ width: number; height: number } | null> {
  return new Promise((resolve) => {
    const url = URL.createObjectURL(file);
    const img = new window.Image();
    img.onload = () => {
      URL.revokeObjectURL(url);
      resolve({ width: img.naturalWidth, height: img.naturalHeight });
    };
    img.onerror = () => {
      URL.revokeObjectURL(url);
      resolve(null);
    };
    img.src = url;
  });
}

export default function UploadPanel({ isOpen, onClose, onComplete }: UploadPanelProps) {
  const [items, setItems] = useState<UploadItem[]>([]);
  const [isUploading, setIsUploading] = useState(false);
  const [isDragging, setIsDragging] = useState(false);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const addFiles = useCallback((fileList: FileList | File[]) => {
    const accepted = Array.from(fileList).filter((f) => ACCEPTED_TYPES.includes(f.type));
    if (accepted.length === 0) return;

    setItems((prev) => {
      // Skip files already in the list (same name + size)
      const existing = new Set(prev.map((item) => `${item.file.name}:${item.file.size}`));
      const newItems = accepted
        .filter((f) => !existing.has(`${f.name}:${f.size}`))
        .map((file) => ({ file, status: 'ready' as ItemStatus }));
      return [...prev, ...newItems];
    });
  }, []);

  function handleDrop(e: React.DragEvent) {
    e.preventDefault();
    setIsDragging(false);
    if (!isUploading) {
      addFiles(e.dataTransfer.files);
    }
  }

  function removeItem(index: number) {
    setItems((prev) => prev.filter((_, i) => i !== index));
  }

  function setItemStatus(file: File, status: ItemStatus, error?: string) {
    setItems((prev) =>
      prev.map((item) => (item.file === file ? { ...item, status, error } : item))
    );
  }

  async function handleUpload() {
    const pending = items.filter((item) => item.status === 'ready' || item.status === 'error');
    if (pending.length === 0 || isUploading) return;

    setIsUploading(true);
    let uploadedCount = 0;

    try {
      // Decode each image once for its thumbnail and dimensions
      const prepared = new Map<File, PreparedImage | null>();
      let prepIndex = 0;
      await Promise.all(
        Array.from({ length: Math.min(PREPARE_CONCURRENCY, pending.length) }, async () => {
          while (prepIndex < pending.length) {
            const item = pending[prepIndex++];
            prepared.set(item.file, await prepareImage(item.file));
          }
        })
      );

      // Get presigned URLs in batches
      const targets = new Map<
        File,
        { uploadUrl: string; publicUrl: string; thumbUploadUrl?: string }
      >();

      for (let i = 0; i < pending.length; i += PRESIGN_BATCH_SIZE) {
        const batch = pending.slice(i, i + PRESIGN_BATCH_SIZE);
        const response = await fetch('/api/upload', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            files: batch.map((item) => ({
              filename: item.file.name,
              contentType: item.file.type,
              thumbContentType: prepared.get(item.file)?.thumb?.type,
            })),
          }),
        });

        if (!response.ok) {
          const body = await response.json().catch(() => null);
          throw new Error(body?.error || `Upload setup failed (${response.status})`);
        }

        const { files } = await response.json();
        batch.forEach((item, index) => {
          const result = files[index];
          if (result?.uploadUrl) {
            targets.set(item.file, result);
          } else {
            setItemStatus(item.file, 'error', result?.error || 'Could not prepare upload');
          }
        });
      }

      // Upload directly to R2 with limited concurrency
      const queue = pending.filter((item) => targets.has(item.file));
      let nextIndex = 0;

      async function worker() {
        while (nextIndex < queue.length) {
          const item = queue[nextIndex++];
          const target = targets.get(item.file)!;
          setItemStatus(item.file, 'uploading');

          try {
            let putResponse: Response;
            try {
              putResponse = await fetch(target.uploadUrl, {
                method: 'PUT',
                headers: { 'Content-Type': item.file.type },
                body: item.file,
              });
            } catch {
              // fetch throws TypeError on CORS/network failure
              throw new Error(
                'Upload blocked by browser — the R2 bucket CORS policy must allow this site (see r2-cors-policy.json)'
              );
            }
            if (!putResponse.ok) {
              throw new Error(`Storage upload failed (${putResponse.status})`);
            }

            // Thumbnail (best-effort: the grid falls back to the original)
            const info = prepared.get(item.file);
            if (target.thumbUploadUrl && info?.thumb) {
              try {
                await fetch(target.thumbUploadUrl, {
                  method: 'PUT',
                  headers: { 'Content-Type': info.thumb.type },
                  body: info.thumb,
                });
              } catch {
                // ignore — thumbnail can be backfilled later
              }
            }

            const dims = info
              ? { width: info.width, height: info.height }
              : await readImageDimensions(item.file);
            let { error: dbError } = await supabase.from('images').insert({
              filename: item.file.name,
              r2_url: target.publicUrl,
              ...(dims ? { width: dims.width, height: dims.height } : {}),
            });
            // If the width/height columns haven't been added yet, retry without them
            if (dbError && dims && /column|width|height/i.test(dbError.message)) {
              ({ error: dbError } = await supabase.from('images').insert({
                filename: item.file.name,
                r2_url: target.publicUrl,
              }));
            }
            if (dbError) {
              throw new Error(`Saved to storage but database entry failed: ${dbError.message}`);
            }

            uploadedCount++;
            setItemStatus(item.file, 'done');
          } catch (error) {
            setItemStatus(
              item.file,
              'error',
              error instanceof Error ? error.message : 'Upload failed'
            );
          }
        }
      }

      await Promise.all(
        Array.from({ length: Math.min(UPLOAD_CONCURRENCY, queue.length) }, () => worker())
      );
    } catch (error) {
      // Presign request failed entirely - mark remaining files
      const message = error instanceof Error ? error.message : 'Upload failed';
      setItems((prev) =>
        prev.map((item) =>
          item.status === 'ready' ? { ...item, status: 'error', error: message } : item
        )
      );
    } finally {
      setIsUploading(false);
      if (uploadedCount > 0) {
        onComplete(uploadedCount);
      }
    }
  }

  function handleClose() {
    if (isUploading) return;
    setItems([]);
    onClose();
  }

  if (!isOpen) return null;

  const readyCount = items.filter((i) => i.status === 'ready' || i.status === 'error').length;
  const doneCount = items.filter((i) => i.status === 'done').length;
  const allDone = items.length > 0 && readyCount === 0 && !isUploading;

  return (
    <div
      className="fixed inset-0 z-50 bg-black/80 flex items-center justify-center p-4"
      onClick={handleClose}
    >
      <div
        className="bg-neutral-900 rounded-xl w-full max-w-lg max-h-[85vh] flex flex-col shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="p-4 border-b border-neutral-800 flex items-center justify-between">
          <h2 className="text-lg font-medium text-white">Add Images</h2>
          <button
            onClick={handleClose}
            disabled={isUploading}
            className="p-2 hover:bg-neutral-800 rounded-lg transition-colors disabled:opacity-50"
            aria-label="Close"
          >
            <svg className="w-5 h-5 text-neutral-400" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
            </svg>
          </button>
        </div>

        {/* Drop zone */}
        <div className="p-4">
          <div
            onDragOver={(e) => {
              e.preventDefault();
              setIsDragging(true);
            }}
            onDragLeave={() => setIsDragging(false)}
            onDrop={handleDrop}
            onClick={() => !isUploading && fileInputRef.current?.click()}
            className={`border-2 border-dashed rounded-xl p-8 text-center cursor-pointer transition-colors ${
              isDragging
                ? 'border-blue-500 bg-blue-500/10'
                : 'border-neutral-700 hover:border-neutral-500'
            } ${isUploading ? 'opacity-50 cursor-not-allowed' : ''}`}
          >
            <svg
              className="w-8 h-8 text-neutral-500 mx-auto mb-2"
              fill="none"
              stroke="currentColor"
              viewBox="0 0 24 24"
            >
              <path
                strokeLinecap="round"
                strokeLinejoin="round"
                strokeWidth={1.5}
                d="M7 16a4 4 0 01-.88-7.903A5 5 0 1115.9 6L16 6a5 5 0 011 9.9M15 13l-3-3m0 0l-3 3m3-3v12"
              />
            </svg>
            <p className="text-neutral-300 text-sm">
              Drag images here or <span className="text-blue-400">browse</span>
            </p>
            <p className="text-neutral-500 text-xs mt-1">JPEG, PNG, GIF, or WebP</p>
            <input
              ref={fileInputRef}
              type="file"
              multiple
              accept={ACCEPTED_TYPES.join(',')}
              className="hidden"
              onChange={(e) => {
                if (e.target.files) addFiles(e.target.files);
                e.target.value = '';
              }}
            />
          </div>
        </div>

        {/* File list */}
        {items.length > 0 && (
          <div className="flex-1 overflow-y-auto px-4 pb-2 space-y-1">
            {items.map((item, index) => (
              <div
                key={`${item.file.name}:${item.file.size}`}
                className="flex items-center gap-3 p-2 bg-neutral-800/50 rounded-lg"
              >
                <div className="flex-1 min-w-0">
                  <p className="text-sm text-white truncate">{item.file.name}</p>
                  {item.error && <p className="text-xs text-red-400 truncate">{item.error}</p>}
                </div>
                <div className="flex-shrink-0 text-xs">
                  {item.status === 'ready' && (
                    <button
                      onClick={() => removeItem(index)}
                      disabled={isUploading}
                      className="text-neutral-400 hover:text-white p-1"
                      aria-label="Remove"
                    >
                      <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
                      </svg>
                    </button>
                  )}
                  {item.status === 'uploading' && (
                    <span className="text-blue-400">Uploading...</span>
                  )}
                  {item.status === 'done' && <span className="text-green-400">✓ Done</span>}
                  {item.status === 'error' && <span className="text-red-400">Failed</span>}
                </div>
              </div>
            ))}
          </div>
        )}

        {/* Footer */}
        <div className="p-4 border-t border-neutral-800 flex items-center justify-between gap-3">
          <span className="text-sm text-neutral-400">
            {isUploading
              ? `Uploading... ${doneCount}/${items.length}`
              : items.length > 0
                ? `${items.length} file${items.length > 1 ? 's' : ''} selected${doneCount > 0 ? `, ${doneCount} uploaded` : ''}`
                : ''}
          </span>
          {allDone ? (
            <button
              onClick={handleClose}
              className="py-2 px-6 bg-white text-black rounded-lg font-medium hover:bg-neutral-200 transition-colors"
            >
              Done
            </button>
          ) : (
            <button
              onClick={handleUpload}
              disabled={readyCount === 0 || isUploading}
              className="py-2 px-6 bg-white text-black rounded-lg font-medium hover:bg-neutral-200 transition-colors disabled:opacity-50"
            >
              {isUploading ? 'Uploading...' : `Upload${readyCount > 0 ? ` (${readyCount})` : ''}`}
            </button>
          )}
        </div>
      </div>
    </div>
  );
}
