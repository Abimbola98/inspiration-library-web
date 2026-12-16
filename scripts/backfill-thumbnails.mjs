/**
 * Backfill grid thumbnails (and correct rotated dimensions) for existing images.
 *
 * For every image row, reads the original from R2 over the S3 API (not the
 * rate-limited public r2.dev domain) and writes a 640px-wide WebP to
 * thumbs/<name>.webp — the same mapping as src/lib/thumbnails.ts (keep in
 * sync). GIFs are skipped so the grid keeps them animated. Thumbnails that
 * already exist are skipped, so it's safe to re-run.
 *
 * While it has each original decoded, it also corrects width/height when EXIF
 * orientation means the stored values are swapped (or missing), so portrait
 * photos reserve a portrait box in the grid.
 *
 * Run from the repo root:
 *   node scripts/backfill-thumbnails.mjs            # all images
 *   node scripts/backfill-thumbnails.mjs --limit 5  # trial run
 */

import fs from 'node:fs';
import sharp from 'sharp';
import {
  S3Client,
  ListObjectsV2Command,
  GetObjectCommand,
  PutObjectCommand,
} from '@aws-sdk/client-s3';

// Keep in sync with src/lib/thumbnails.ts
const THUMB_WIDTH = 640;
const THUMB_QUALITY = 72;
const CONCURRENCY = 6;

const env = {};
for (const line of fs.readFileSync('.env.local', 'utf8').split('\n')) {
  const m = line.match(/^([A-Z_0-9]+)=(.*)$/);
  if (m) env[m[1]] = m[2].trim();
}

const limitFlag = process.argv.indexOf('--limit');
const LIMIT = limitFlag > -1 ? Number(process.argv[limitFlag + 1]) : Infinity;

const SUPABASE = env.NEXT_PUBLIC_SUPABASE_URL;
const KEY = env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
const Bucket = env.R2_BUCKET_NAME;
const publicBase = env.R2_PUBLIC_URL.replace(/\/+$/, '');

const s3 = new S3Client({
  region: 'auto',
  endpoint: `https://${env.R2_ACCOUNT_ID}.r2.cloudflarestorage.com`,
  credentials: {
    accessKeyId: env.R2_ACCESS_KEY_ID,
    secretAccessKey: env.R2_SECRET_ACCESS_KEY,
  },
  requestChecksumCalculation: 'WHEN_REQUIRED',
  responseChecksumValidation: 'WHEN_REQUIRED',
});

sharp.cache(false);

function thumbKeyFor(objectKey) {
  if (!objectKey.startsWith('images/')) return null;
  const name = objectKey.slice('images/'.length);
  if (!name || /\.gif$/i.test(name)) return null;
  return `thumbs/${name}.webp`;
}

async function withRetry(fn, attempts = 4) {
  for (let i = 0; ; i++) {
    try {
      return await fn();
    } catch (err) {
      if (i >= attempts - 1) throw err;
      await new Promise((r) => setTimeout(r, 1000 * 2 ** i));
    }
  }
}

// 1. Thumbnails that already exist
const existing = new Set();
let token;
do {
  const page = await s3.send(
    new ListObjectsV2Command({ Bucket, Prefix: 'thumbs/', ContinuationToken: token })
  );
  (page.Contents || []).forEach((o) => existing.add(o.Key));
  token = page.NextContinuationToken;
} while (token);

// 2. All image rows
const rows = [];
for (let offset = 0; ; offset += 1000) {
  const res = await fetch(
    `${SUPABASE}/rest/v1/images?select=id,r2_url,width,height&order=created_at.desc`,
    { headers: { apikey: KEY, Range: `${offset}-${offset + 999}` } }
  );
  const batch = await res.json();
  rows.push(...batch);
  if (batch.length < 1000) break;
}

// 3. Work list: images with a derivable thumbnail that doesn't exist yet
const work = [];
let skippedGifOrForeign = 0;
for (const row of rows) {
  if (!row.r2_url?.startsWith(`${publicBase}/`)) {
    skippedGifOrForeign++;
    continue;
  }
  let key = row.r2_url.slice(publicBase.length + 1);
  try {
    key = decodeURIComponent(key);
  } catch {
    // keep raw
  }
  const thumbKey = thumbKeyFor(key);
  if (!thumbKey) {
    skippedGifOrForeign++;
    continue;
  }
  if (existing.has(thumbKey)) continue;
  work.push({ ...row, key, thumbKey });
}
const todo = work.slice(0, LIMIT);

console.log(
  `Images: ${rows.length} | thumbnails already present: ${existing.size} | ` +
    `no thumbnail (GIF/other): ${skippedGifOrForeign} | to generate now: ${todo.length}`
);

// 4. Generate
let created = 0;
let failed = 0;
let dimsFixed = 0;
let bytesIn = 0;
let bytesOut = 0;
let cursor = 0;
const samples = [];
const started = Date.now();

async function worker() {
  while (cursor < todo.length) {
    const item = todo[cursor++];
    try {
      const original = await withRetry(async () => {
        const obj = await s3.send(new GetObjectCommand({ Bucket, Key: item.key }));
        return Buffer.from(await obj.Body.transformToByteArray());
      });
      bytesIn += original.length;

      const meta = await sharp(original, { failOn: 'none' }).metadata();
      const thumb = await sharp(original, { failOn: 'none' })
        .rotate() // apply EXIF orientation
        .resize({ width: THUMB_WIDTH, withoutEnlargement: true })
        .webp({ quality: THUMB_QUALITY })
        .toBuffer();
      bytesOut += thumb.length;

      await withRetry(() =>
        s3.send(
          new PutObjectCommand({
            Bucket,
            Key: item.thumbKey,
            Body: thumb,
            ContentType: 'image/webp',
            CacheControl: 'public, max-age=31536000, immutable',
          })
        )
      );
      created++;
      if (samples.length < 5) {
        samples.push(`${publicBase}/${item.thumbKey} (${(original.length / 1024).toFixed(0)} KB → ${(thumb.length / 1024).toFixed(0)} KB)`);
      }

      // Correct stored dimensions using the displayed (EXIF-oriented) size
      if (meta.width && meta.height) {
        const swap = (meta.orientation ?? 1) >= 5;
        const width = swap ? meta.height : meta.width;
        const height = swap ? meta.width : meta.height;
        if (width !== item.width || height !== item.height) {
          const res = await fetch(`${SUPABASE}/rest/v1/images?id=eq.${item.id}`, {
            method: 'PATCH',
            headers: {
              apikey: KEY,
              Authorization: `Bearer ${KEY}`,
              'Content-Type': 'application/json',
              Prefer: 'return=minimal',
            },
            body: JSON.stringify({ width, height }),
          });
          if (res.ok) dimsFixed++;
        }
      }
    } catch (err) {
      failed++;
      console.warn(`  ✗ ${item.key}: ${err.message}`);
    }

    const done = created + failed;
    if (done % 100 === 0) {
      const mins = ((Date.now() - started) / 60000).toFixed(1);
      console.log(
        `  ${done}/${todo.length} after ${mins} min (created ${created}, failed ${failed}, dims fixed ${dimsFixed})`
      );
    }
  }
}

await Promise.all(Array.from({ length: Math.min(CONCURRENCY, todo.length) }, () => worker()));

const mins = ((Date.now() - started) / 60000).toFixed(1);
console.log(
  `\nDone in ${mins} min. Created ${created}, failed ${failed}, dims corrected ${dimsFixed}. ` +
    `Read ${(bytesIn / 1048576).toFixed(0)} MB of originals → wrote ${(bytesOut / 1048576).toFixed(1)} MB of thumbnails.`
);
if (samples.length) console.log('Samples:\n  ' + samples.join('\n  '));
