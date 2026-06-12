/**
 * Delete Image API Route
 *
 * Removes an image file from R2. Called after the database row is
 * deleted so removed images don't pile up invisibly in the bucket.
 * Only accepts URLs under this app's R2 public base and images/ prefix.
 */

import { NextResponse } from 'next/server';
import { DeleteObjectCommand } from '@aws-sdk/client-s3';
import { getR2Client, getMissingR2Config } from '@/lib/r2-server';

export async function POST(request: Request) {
  const missing = getMissingR2Config();
  if (missing.length > 0) {
    return NextResponse.json(
      { error: `Server is missing R2 configuration: ${missing.join(', ')}` },
      { status: 500 }
    );
  }

  let r2Url: unknown;
  try {
    ({ r2Url } = await request.json());
  } catch {
    return NextResponse.json({ error: 'Expected JSON body: { r2Url }' }, { status: 400 });
  }

  const publicBase = process.env.R2_PUBLIC_URL!.replace(/\/+$/, '');
  if (typeof r2Url !== 'string' || !r2Url.startsWith(`${publicBase}/`)) {
    return NextResponse.json({ error: 'r2Url is not in this library' }, { status: 400 });
  }

  const objectKey = r2Url.slice(publicBase.length + 1);
  if (!objectKey.startsWith('images/')) {
    return NextResponse.json({ error: 'r2Url is not in this library' }, { status: 400 });
  }

  await getR2Client().send(
    new DeleteObjectCommand({
      Bucket: process.env.R2_BUCKET_NAME!,
      Key: objectKey,
    })
  );

  return NextResponse.json({ ok: true });
}
