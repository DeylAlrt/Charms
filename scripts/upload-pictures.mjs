// One-time move of the product photos into Supabase Storage (the "charms" bucket).
// For every photo in public/charms it makes the photo, thumbnail and bracelet
// picture(s) (src/lib/charmPictures.mjs), uploads them, and saves the bracelet
// measurements in products.picture. Safe to run again (it overwrites).
//
//   npm run upload-pictures -- --dry-run   makes everything, uploads nothing
//   npm run upload-pictures                uploads (needs SUPABASE_SECRET_KEY in .env.local)
//
// Run supabase/migrations/20261211000000_product_pictures.sql first.

import fs from 'node:fs';
import path from 'node:path';
import { makePictures, pictureBase } from '../src/lib/charmPictures.mjs';

const SUPABASE_URL = 'https://bdmblwuvbcfosadnmskv.supabase.co';
const BUCKET = 'charms';
const SRC = path.join(process.cwd(), 'public', 'charms');
const DRY_RUN = process.argv.includes('--dry-run');

/** Folders of products that aren't on the bracelet: photo and thumbnail only. */
const PHOTO_ONLY = new Set(['Tools', 'Keychains', 'Apple Connector']);

/**
 * Links hidden under their decoration (wings, a big bow) that the automatic
 * search measures wrongly - measured by hand, in source pixels.
 */
const OVERRIDES = {
  'Dangling Links/Dangling_Silver_Links (2).png': { cx: 988, top: 471, bottom: 1057, w: 727 },
  'Dangling Links/Dangling_Silver_Links (4).png': { cx: 1037, top: 271, bottom: 794, w: 594 },
  // Crystal Butterfly Star: the butterfly covers the link's left edge
  'Dangling Links/Dangling_Silver_Links (8).png': { cx: 985, top: 583, bottom: 1083, w: 593 },
};

/** Dangles whose chain hangs from both ends of the link: their hanging part is drawn full size. */
const KEEP_FULL_SIZE = new Set([
  'Dangling Links/Dangling_Silver_Links (1).png', // Sparkle Chain
  'Dangling Links/Dangling_Silver_Links (4).png', // Pearl Bow Chain
]);

const kindOf = (folder) => (PHOTO_ONLY.has(folder) ? 'photo' : folder === 'Chain Links' ? 'twin' : folder === 'Watches' ? 'watch' : 'link');

const key = process.env.SUPABASE_SECRET_KEY;
if (!DRY_RUN && !key) {
  console.error('SUPABASE_SECRET_KEY is missing. Put it in .env.local (never commit it), then run: npm run upload-pictures');
  process.exit(1);
}
// New-style keys (sb_secret_…) go in `apikey` only; an old service_role key also needs Authorization.
const auth = key?.startsWith('sb_') ? { apikey: key } : { apikey: key, Authorization: `Bearer ${key}` };
const encodePath = (p) => p.split('/').map(encodeURIComponent).join('/');

async function upload(objectPath, buffer) {
  const res = await fetch(`${SUPABASE_URL}/storage/v1/object/${BUCKET}/${encodePath(objectPath)}`, {
    method: 'POST',
    headers: { ...auth, 'Content-Type': 'image/webp', 'Cache-Control': 'max-age=86400', 'x-upsert': 'true' },
    body: buffer,
  });
  if (!res.ok) throw new Error(`Upload of ${objectPath} failed (${res.status}): ${await res.text()}`);
}

/** Saves the measurements on every product with this photo; returns how many there were. */
async function savePicture(imagePath, picture) {
  const res = await fetch(`${SUPABASE_URL}/rest/v1/products?image_path=eq.${encodeURIComponent(imagePath)}`, {
    method: 'PATCH',
    headers: { ...auth, 'Content-Type': 'application/json', Prefer: 'return=representation' },
    body: JSON.stringify({ picture }),
  });
  if (!res.ok) throw new Error(`Saving the picture of ${imagePath} failed (${res.status}): ${await res.text()}`);
  return (await res.json()).length;
}

// The photo names the products use. A few differ from the file on disk only in
// spacing ("Character_Premium_Charms  (1).png" with two spaces), so they're
// matched with spaces ignored and saved under the products' name.
const PUBLISHABLE_KEY = 'sb_publishable_pJ9zqlsj92-PfgkMmntg3w_6Zz3h588';
const res = await fetch(`${SUPABASE_URL}/rest/v1/products?select=image_path&image_path=not.is.null`, { headers: key ? auth : { apikey: PUBLISHABLE_KEY } });
if (!res.ok) throw new Error(`Could not read the products (${res.status}): ${await res.text()}`);
const spacing = (p) => p.replace(/\s+/g, ' ').toLowerCase();
const productPaths = new Map();
for (const { image_path } of await res.json()) {
  const list = productPaths.get(spacing(image_path)) ?? new Set();
  list.add(image_path);
  productPaths.set(spacing(image_path), list);
}

// Every photo, one folder deep: "Concave Links/Concave_Silver_Links (1).png"
const files = [];
for (const folder of fs.readdirSync(SRC).sort()) {
  const dir = path.join(SRC, folder);
  if (!fs.statSync(dir).isDirectory()) continue;
  for (const name of fs.readdirSync(dir).sort()) {
    if (!/\.(png|jpe?g|webp)$/i.test(name)) continue;
    const diskPath = `${folder}/${name}`;
    files.push({ folder, diskPath, imagePaths: [...(productPaths.get(spacing(diskPath)) ?? [diskPath])] });
  }
}

const problems = [];
const noProduct = [];
let done = 0;

async function handle({ folder, diskPath, imagePaths }) {
  const kind = kindOf(folder);
  const made = await makePictures(fs.readFileSync(path.join(SRC, diskPath)), {
    kind,
    override: OVERRIDES[diskPath],
    fullSize: KEEP_FULL_SIZE.has(diskPath),
  });
  if (made.problem) problems.push(`${diskPath}: ${made.problem}`);

  for (const imagePath of imagePaths) {
    const base = pictureBase(imagePath);
    if (!DRY_RUN) {
      await upload(`photos/${base}.webp`, made.photo);
      await upload(`thumbs/${base}.webp`, made.thumb);
      for (const [suffix, buffer] of Object.entries(made.strips)) await upload(`strip/${base}${suffix}.webp`, buffer);
      if ((await savePicture(imagePath, made.picture)) === 0) noProduct.push(imagePath);
    }
  }
  if (++done % 25 === 0) console.log(`${done} / ${files.length}`);
}

// A few at a time
const queue = [...files];
await Promise.all(Array.from({ length: 4 }, async () => {
  while (queue.length) await handle(queue.shift());
}));

console.log(`\n${DRY_RUN ? 'Made (dry run, nothing uploaded)' : 'Uploaded'}: ${files.length} photos.`);
if (problems.length) console.log(`\nNo bracelet picture for ${problems.length} (they show as the whole photo):\n  ${problems.join('\n  ')}`);
if (noProduct.length) console.log(`\nNo product uses ${noProduct.length} of these photos (uploaded anyway):\n  ${noProduct.join('\n  ')}`);
