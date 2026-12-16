/**
 * Delete Image API Route
 *
 * Removes image files (the original and its thumbnail) from R2. Called after
 * the database rows are deleted so removed images don't pile up invisibly in
 * the bucket. Only accepts URLs under this app's R2 public base and images/
 * prefix.
 *
 * Body: { r2Url: string } for one image, or { r2Urls: string[] } for a batch.
 */

import { NextResponse } from 'next/server';
import { DeleteObjectCommand } from '@aws-sdk/client-s3';
import { getR2Client, getMissingR2Config } from '@/lib/r2-server';
import { thumbKeyFor } from '@/lib/thumbnails';

const MAX_URLS_PER_REQUEST = 500;
const DELETE_CONCURRENCY = 10;

export async function POST(request: Request) {
  const missing = getMissingR2Config();
  if (missing.length > 0) {
    return NextResponse.json(
      { error: `Server is missing R2 configuration: ${missing.join(', ')}` },
      { status: 500 }
    );
  }

  let urls: unknown[];
  try {
    const body = await request.json();
    urls = Array.isArray(body?.r2Urls) ? body.r2Urls : [body?.r2Url];
  } catch {
    return NextResponse.json(
      { error: 'Expected JSON body: { r2Url } or { r2Urls: [...] }' },
      { status: 400 }
    );
  }

  if (urls.length === 0 || urls.length > MAX_URLS_PER_REQUEST) {
    return NextResponse.json(
      { error: `Send between 1 and ${MAX_URLS_PER_REQUEST} URLs` },
      { status: 400 }
    );
  }

  // Validate every URL and collect the object keys to delete
  const publicBase = process.env.R2_PUBLIC_URL!.replace(/\/+$/, '');
  const keys: string[] = [];
  for (const url of urls) {
    if (typeof url !== 'string' || !url.startsWith(`${publicBase}/`)) {
      return NextResponse.json({ error: 'URL is not in this library' }, { status: 400 });
    }
    let objectKey = url.slice(publicBase.length + 1);
    try {
      objectKey = decodeURIComponent(objectKey);
    } catch {
      // Malformed escape sequence — use the raw path as the key
    }
    if (!objectKey.startsWith('images/')) {
      return NextResponse.json({ error: 'URL is not in this library' }, { status: 400 });
    }
    keys.push(objectKey);
    const thumbKey = thumbKeyFor(objectKey);
    if (thumbKey) keys.push(thumbKey);
  }

  // Delete with limited concurrency (deleting a missing key is a no-op)
  const r2 = getR2Client();
  const failed: string[] = [];
  for (let i = 0; i < keys.length; i += DELETE_CONCURRENCY) {
    await Promise.all(
      keys.slice(i, i + DELETE_CONCURRENCY).map(async (key) => {
        try {
          await r2.send(
            new DeleteObjectCommand({ Bucket: process.env.R2_BUCKET_NAME!, Key: key })
          );
        } catch {
          failed.push(key);
        }
      })
    );
  }

  return NextResponse.json({ ok: failed.length === 0, deleted: keys.length - failed.length, failed });
}
