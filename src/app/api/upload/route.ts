/**
 * Upload API Route
 *
 * Issues presigned R2 upload URLs so the browser can upload images
 * directly to R2 (no file passes through this server, so there is no
 * request body size limit). Mirrors the object key scheme used by
 * bulk_import.py: images/{timestamp}_{safe_filename}
 *
 * If the browser also generated a thumbnail (thumbContentType), a second
 * presigned URL is issued for it at the matching thumbs/ key
 * (see src/lib/thumbnails.ts).
 *
 * Requires server-side env vars (no NEXT_PUBLIC_ prefix):
 * R2_ACCOUNT_ID, R2_ACCESS_KEY_ID, R2_SECRET_ACCESS_KEY,
 * R2_BUCKET_NAME, R2_PUBLIC_URL
 */

import { NextResponse } from 'next/server';
import { PutObjectCommand } from '@aws-sdk/client-s3';
import { getSignedUrl } from '@aws-sdk/s3-request-presigner';
import { getR2Client, getMissingR2Config } from '@/lib/r2-server';
import { thumbKeyFor } from '@/lib/thumbnails';

const ALLOWED_CONTENT_TYPES = new Set([
  'image/jpeg',
  'image/png',
  'image/gif',
  'image/webp',
]);

const ALLOWED_THUMB_CONTENT_TYPES = new Set(['image/webp', 'image/jpeg']);

const MAX_FILES_PER_REQUEST = 50;

type FileRequest = {
  filename: string;
  contentType: string;
  // Content type of a browser-generated thumbnail, if one will be uploaded
  thumbContentType?: string;
};

export async function POST(request: Request) {
  const missing = getMissingR2Config();

  if (missing.length > 0) {
    return NextResponse.json(
      { error: `Server is missing R2 configuration: ${missing.join(', ')}` },
      { status: 500 }
    );
  }

  let files: FileRequest[];
  try {
    const body = await request.json();
    files = body.files;
    if (!Array.isArray(files) || files.length === 0) {
      throw new Error('files must be a non-empty array');
    }
  } catch {
    return NextResponse.json(
      { error: 'Expected JSON body: { files: [{ filename, contentType }] }' },
      { status: 400 }
    );
  }

  if (files.length > MAX_FILES_PER_REQUEST) {
    return NextResponse.json(
      { error: `Too many files; max ${MAX_FILES_PER_REQUEST} per request` },
      { status: 400 }
    );
  }

  const r2 = getR2Client();
  const publicBase = process.env.R2_PUBLIC_URL!.replace(/\/+$/, '');

  const results = await Promise.all(
    files.map(async (file) => {
      if (!file?.filename || !ALLOWED_CONTENT_TYPES.has(file.contentType)) {
        return {
          filename: file?.filename ?? '(unknown)',
          error: 'Unsupported file type. Use JPEG, PNG, GIF, or WebP.',
        };
      }

      // Same key scheme as bulk_import.py, plus a random suffix to
      // guarantee uniqueness within a batch
      const timestamp = new Date()
        .toISOString()
        .replace(/[-:T]/g, '')
        .replace(/\..+/, '');
      const random = Math.random().toString(36).slice(2, 8);
      const safeFilename = file.filename
        .replace(/\s+/g, '_')
        .replace(/[^a-zA-Z0-9._-]/g, '');
      const objectKey = `images/${timestamp}_${random}_${safeFilename}`;

      const uploadUrl = await getSignedUrl(
        r2,
        new PutObjectCommand({
          Bucket: process.env.R2_BUCKET_NAME!,
          Key: objectKey,
          ContentType: file.contentType,
        }),
        { expiresIn: 3600 }
      );

      // Optional thumbnail upload URL
      const thumbKey = thumbKeyFor(objectKey);
      const thumbUploadUrl =
        thumbKey && file.thumbContentType && ALLOWED_THUMB_CONTENT_TYPES.has(file.thumbContentType)
          ? await getSignedUrl(
              r2,
              new PutObjectCommand({
                Bucket: process.env.R2_BUCKET_NAME!,
                Key: thumbKey,
                ContentType: file.thumbContentType,
              }),
              { expiresIn: 3600 }
            )
          : undefined;

      return {
        filename: file.filename,
        uploadUrl,
        publicUrl: `${publicBase}/${objectKey}`,
        thumbUploadUrl,
      };
    })
  );

  return NextResponse.json({ files: results });
}
