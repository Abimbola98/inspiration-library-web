/**
 * Backfill width/height for existing images.
 *
 * Prerequisite: run schema-image-dimensions.sql in Supabase first.
 * Setup:        npm i -D probe-image-size
 * Run:          node scripts/backfill-dimensions.mjs
 *
 * Uses probe-image-size, which reads only the first few KB of each image
 * (via HTTP range) to determine dimensions — no full downloads.
 */

import fs from 'node:fs';
import probe from 'probe-image-size';

const env = {};
for (const line of fs.readFileSync('.env.local', 'utf8').split('\n')) {
  const m = line.match(/^([A-Z_0-9]+)=(.*)$/);
  if (m) env[m[1]] = m[2].trim();
}

const SUPABASE_URL = env.NEXT_PUBLIC_SUPABASE_URL;
const KEY = env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
const CONCURRENCY = 16;

// Fetch every image missing dimensions
const rows = [];
for (let offset = 0; ; offset += 1000) {
  const res = await fetch(
    `${SUPABASE_URL}/rest/v1/images?select=id,r2_url&width=is.null`,
    { headers: { apikey: KEY, Range: `${offset}-${offset + 999}` } }
  );
  const batch = await res.json();
  rows.push(...batch);
  if (batch.length < 1000) break;
}

console.log(`Images needing dimensions: ${rows.length}`);

let done = 0;
let failed = 0;
let cursor = 0;

async function worker() {
  while (cursor < rows.length) {
    const row = rows[cursor++];
    try {
      const { width, height } = await probe(row.r2_url);
      const res = await fetch(`${SUPABASE_URL}/rest/v1/images?id=eq.${row.id}`, {
        method: 'PATCH',
        headers: {
          apikey: KEY,
          Authorization: `Bearer ${KEY}`,
          'Content-Type': 'application/json',
          Prefer: 'return=minimal',
        },
        body: JSON.stringify({ width, height }),
      });
      if (!res.ok) throw new Error(`PATCH ${res.status}`);
      done++;
    } catch (err) {
      failed++;
      console.warn(`  ✗ ${row.r2_url}: ${err.message}`);
    }
    if ((done + failed) % 200 === 0) {
      console.log(`  ${done + failed}/${rows.length} (${failed} failed)`);
    }
  }
}

await Promise.all(Array.from({ length: CONCURRENCY }, () => worker()));
console.log(`\nDone. Updated ${done}, failed ${failed}.`);
