/**
 * Upload API Route
 *
 * Issues presigned R2 upload URLs so the browser can upload images
 * directly to R2 (no file passes through this server, so there is no
 * request body size limit). Mirrors the object key scheme used by
 * bulk_import.py: images/{timestamp}_{safe_filename}
 *
 * Requires server-side env vars (no NEXT_PUBLIC_ prefix):
 * R2_ACCOUNT_ID, R2_ACCESS_KEY_ID, R2_SECRET_ACCESS_KEY,
 * R2_BUCKET_NAME, R2_PUBLIC_URL
 */

import { NextResponse } from 'next/server';
import { S3Client, PutObjectCommand } from '@aws-sdk/client-s3';
import { getSignedUrl } from '@aws-sdk/s3-request-presigner';

const ALLOWED_CONTENT_TYPES = new Set([
  'image/jpeg',
  'image/png',
  'image/gif',
  'image/webp',
]);

const MAX_FILES_PER_REQUEST = 50;

type FileRequest = {
  filename: string;
  contentType: string;
};

function getR2Client() {
  return new S3Client({
    region: 'auto',
    endpoint: `https://${process.env.R2_ACCOUNT_ID}.r2.cloudflarestorage.com`,
    credentials: {
      accessKeyId: process.env.R2_ACCESS_KEY_ID!,
      secretAccessKey: process.env.R2_SECRET_ACCESS_KEY!,
    },
    // R2 compatibility: stop the SDK from signing checksum params into
    // presigned URLs (https://developers.cloudflare.com/r2/examples/aws/aws-sdk-js-v3/)
    requestChecksumCalculation: 'WHEN_REQUIRED',
    responseChecksumValidation: 'WHEN_REQUIRED',
  });
}

export async function POST(request: Request) {
  const missing = [
    'R2_ACCOUNT_ID',
    'R2_ACCESS_KEY_ID',
    'R2_SECRET_ACCESS_KEY',
    'R2_BUCKET_NAME',
    'R2_PUBLIC_URL',
  ].filter((name) => !process.env[name]);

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

      return {
        filename: file.filename,
        uploadUrl,
        publicUrl: `${publicBase}/${objectKey}`,
      };
    })
  );

  return NextResponse.json({ files: results });
}
