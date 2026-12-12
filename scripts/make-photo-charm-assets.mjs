// Makes the photo charm pictures (from assets/photo-charm) and, with --upload, puts them in the "charms" bucket:
//
// (in photo-charm/<version>/, see FOLDER below)
//   photo-charm/frame-silver.webp, frame-gold.webp   the empty photo charm with its window cut out, for the photo editor
//   photo-charm/banner-silver.webp, banner-gold.webp the photo charms with a photo in them, for the homepage
//   photo-charm/locket-0.webp … locket-4.webp        the locket from closed (0) to open (4), lined up
//   photo-charm/locket-mask.png                      where the photo goes in the open locket
//   assets/photo-charm/out/*.png                     the product originals (add them in the admin panel)
//
// Prints the measurements src/lib/photoCharms.ts and Js_Folder/photo-charm.js use.
//
//   node scripts/make-photo-charm-assets.mjs            makes everything, uploads nothing
//   node scripts/make-photo-charm-assets.mjs --upload   also uploads (needs SUPABASE_SECRET_KEY in .env.local)

import fs from 'node:fs';
import path from 'node:path';
import sharp from 'sharp';

const SUPABASE_URL = 'https://bdmblwuvbcfosadnmskv.supabase.co';
const SRC = path.join(process.cwd(), 'assets', 'photo-charm');
const OUT = path.join(SRC, 'out');
const UPLOAD = process.argv.includes('--upload');

/** The locket pictures, closed first. */
const LOCKET_FRAMES = ['locket-closed', 'locket-closing-2', 'locket-closing-1', 'locket-open-c', 'locket-open-b'];
const LOCKET_W = 720;   // the editor's pictures, in pixels
/**
 * Where the pictures go in the "charms" bucket. The picture server keeps a copy
 * for a day, so after changing a picture, use a new folder (v3, …) and update
 * src/lib/photoCharms.ts, Js_Folder/photo-charm.js and index.html to match.
 */
const FOLDER = 'photo-charm/v2';

fs.mkdirSync(OUT, { recursive: true });

const readEnvKey = () => {
  const line = fs.readFileSync('.env.local', 'utf8').split(/\r?\n/).find(l => l.startsWith('SUPABASE_SECRET_KEY='));
  return line?.split('=').slice(1).join('=').replace(/^"|"$/g, '').trim();
};
const key = UPLOAD ? readEnvKey() : null;
if (UPLOAD && !key) throw new Error('SUPABASE_SECRET_KEY is missing from .env.local');
const auth = () => (key.startsWith('sb_') ? { apikey: key } : { apikey: key, Authorization: `Bearer ${key}` });

async function upload(objectPath, buffer, type) {
  // A copy for checking: assets/photo-charm/out/editor/…
  const local = path.join(OUT, 'editor', path.basename(objectPath));
  fs.mkdirSync(path.dirname(local), { recursive: true });
  fs.writeFileSync(local, buffer);
  if (!UPLOAD) return;
  const res = await fetch(`${SUPABASE_URL}/storage/v1/object/charms/${objectPath}`, {
    method: 'POST',
    headers: { ...auth(), 'Content-Type': type, 'Cache-Control': 'max-age=86400', 'x-upsert': 'true' },
    body: new Uint8Array(buffer),
  });
  if (!res.ok) throw new Error(`Upload of ${objectPath} failed (${res.status}): ${await res.text()}`);
  console.log('uploaded', objectPath);
}

/** Bounding box of the opaque pixels: [x0, y0, x1, y1]. */
async function opaqueBox(input, rows = Infinity) {
  const { data, info } = await sharp(input).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
  let x0 = info.width, y0 = info.height, x1 = -1, y1 = -1;
  for (let y = 0; y < info.height; y++) {
    for (let x = 0; x < info.width; x++) {
      if (data[(y * info.width + x) * 4 + 3] > 128) {
        if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y;
      }
    }
  }
  if (rows !== Infinity) {
    // Only the top `rows` rows (the link the locket hangs from)
    let lx0 = info.width, lx1 = -1;
    for (let y = y0; y < Math.min(info.height, y0 + rows); y++) {
      for (let x = 0; x < info.width; x++) {
        if (data[(y * info.width + x) * 4 + 3] > 128) { if (x < lx0) lx0 = x; if (x > lx1) lx1 = x; }
      }
    }
    return [lx0, y0, lx1, y1];
  }
  return [x0, y0, x1, y1];
}

// ---------------------------------------------------------------------------
// Photo charms: the empty photo links (assets/photo-charm/silver-empty.png and
// gold-empty.png). Their window is white; the editor's copy has it cut out so the
// photo shows through from behind.
// ---------------------------------------------------------------------------

const geometry = { frames: {}, locket: {} };

/** The white window around the picture's middle: a mask (1 = window) and its box. */
async function findWindow(input) {
  const { data, info } = await sharp(input).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
  const W = info.width, H = info.height;
  const white = k => data[k * 4 + 3] > 200 && data[k * 4] > 236 && data[k * 4 + 1] > 236 && data[k * 4 + 2] > 236;
  const mask = new Uint8Array(W * H);
  const seen = new Uint8Array(W * H);
  const stack = [Math.round(H / 2) * W + Math.round(W / 2)];
  let x0 = W, y0 = H, x1 = 0, y1 = 0;
  while (stack.length) {
    const k = stack.pop();
    if (seen[k]) continue;
    seen[k] = 1;
    if (!white(k)) continue;
    mask[k] = 1;
    const x = k % W, y = (k - x) / W;
    if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y;
    if (x > 0) stack.push(k - 1);
    if (x < W - 1) stack.push(k + 1);
    if (y > 0) stack.push(k - W);
    if (y < H - 1) stack.push(k + W);
  }
  return { data, W, H, mask, box: [x0, y0, x1 + 1, y1 + 1] };
}

for (const metal of ['Silver', 'Gold']) {
  const file = path.join(SRC, `${metal.toLowerCase()}-empty.png`);
  // The product picture is the user's picture as it is
  fs.copyFileSync(file, path.join(OUT, `${metal} Photo Charm.png`));

  const { data, W, H, mask, box } = await findWindow(file);
  // Cut the window out, 2 px wider so no white edge is left around the photo
  const grow = 2;
  const cut = Buffer.from(data);
  for (let y = box[1] - grow; y < box[3] + grow; y++) {
    for (let x = box[0] - grow; x < box[2] + grow; x++) {
      let near = false;
      for (let dy = -grow; dy <= grow && !near; dy++) for (let dx = -grow; dx <= grow && !near; dx++) {
        const xx = x + dx, yy = y + dy;
        if (xx >= 0 && yy >= 0 && xx < W && yy < H && mask[yy * W + xx]) near = true;
      }
      if (near) cut[(y * W + x) * 4 + 3] = 0;
    }
  }
  const editor = await sharp(cut, { raw: { width: W, height: H, channels: 4 } }).resize(800).webp({ quality: 90, alphaQuality: 95 }).toBuffer();
  await upload(`${FOLDER}/frame-${metal.toLowerCase()}.webp`, editor, 'image/webp');
  const k = 800 / W;
  geometry.frames[metal.toLowerCase()] = {
    size: [800, Math.round(H * k)],
    window: [box[0] - grow, box[1] - grow, box[2] + grow, box[3] + grow].map(v => Math.round(v * k * 10) / 10),
  };
}

// The homepage banner: each photo charm with a photo in it
//   photo-charm/banner-silver.webp (banner-friends.png), banner-gold.webp (banner-couple.png)
// crop: the part of the photo to show, as fractions [x, y, w, h]
const BANNER = [
  { metal: 'silver', photo: 'banner-friends.png', crop: [0.04, 0.03, 0.92, 0.72] },
  { metal: 'gold', photo: 'banner-couple.png', crop: [0.18, 0.12, 0.66, 0.66] },
];
for (const { metal, photo, crop } of BANNER) {
  const g = geometry.frames[metal];
  const [l, t, r, b] = g.window;
  const file = path.join(SRC, photo);
  const { width: pw, height: ph } = await sharp(file).metadata();
  const area = { left: Math.round(crop[0] * pw), top: Math.round(crop[1] * ph), width: Math.round(crop[2] * pw), height: Math.round(crop[3] * ph) };
  const inside = await sharp(file).rotate().extract(area).resize(Math.ceil(r - l), Math.ceil(b - t), { fit: 'cover' }).toBuffer();
  const frame = fs.readFileSync(path.join(OUT, 'editor', `frame-${metal}.webp`));
  const card = await sharp({ create: { width: g.size[0], height: g.size[1], channels: 4, background: { r: 0, g: 0, b: 0, alpha: 0 } } })
    .composite([{ input: inside, left: Math.floor(l), top: Math.floor(t) }, { input: frame }])
    .webp({ quality: 88, alphaQuality: 95 }).toBuffer();
  await upload(`${FOLDER}/banner-${metal}.webp`, card, 'image/webp');
}

// ---------------------------------------------------------------------------
// The locket: lined up by the link it hangs from, closed → open
// ---------------------------------------------------------------------------

const boxes = [];
for (const name of LOCKET_FRAMES) boxes.push(await opaqueBox(path.join(SRC, `${name}.png`), 60));
// Put every frame's link where the open locket's link is
const open = boxes[boxes.length - 1];
const shifts = boxes.map(b => [open[0] - b[0], open[1] - b[1]]);
const minDx = Math.min(...shifts.map(s => s[0])), maxDx = Math.max(...shifts.map(s => s[0]));
const minDy = Math.min(...shifts.map(s => s[1])), maxDy = Math.max(...shifts.map(s => s[1]));
const { width: SW, height: SH } = await sharp(path.join(SRC, 'locket-open-b.png')).metadata();
const CW = SW + (maxDx - minDx), CH = SH + (maxDy - minDy);
const canvases = [];
for (let i = 0; i < LOCKET_FRAMES.length; i++) {
  const src = await sharp(path.join(SRC, `${LOCKET_FRAMES[i]}.png`)).png().toBuffer();
  canvases.push(await sharp({ create: { width: CW, height: CH, channels: 4, background: { r: 0, g: 0, b: 0, alpha: 0 } } })
    .composite([{ input: src, left: shifts[i][0] - minDx, top: shifts[i][1] - minDy }]).png().toBuffer());
}
// Only the part any frame covers (plus a small margin), so the locket shows big
const LOCKET_PAD = 16;
const union = [CW, CH, 0, 0];
for (const canvas of canvases) {
  const [x0, y0, x1, y1] = await opaqueBox(canvas);
  union[0] = Math.min(union[0], x0); union[1] = Math.min(union[1], y0);
  union[2] = Math.max(union[2], x1 + 1); union[3] = Math.max(union[3], y1 + 1);
}
const area = {
  left: Math.max(0, union[0] - LOCKET_PAD), top: Math.max(0, union[1] - LOCKET_PAD),
  width: Math.min(CW, union[2] + LOCKET_PAD) - Math.max(0, union[0] - LOCKET_PAD),
  height: Math.min(CH, union[3] + LOCKET_PAD) - Math.max(0, union[1] - LOCKET_PAD),
};
const scale = LOCKET_W / area.width;
for (let i = 0; i < canvases.length; i++) {
  const frame = await sharp(canvases[i]).extract(area).resize(LOCKET_W).webp({ quality: 86, alphaQuality: 90 }).toBuffer();
  await upload(`${FOLDER}/locket-${i}.webp`, frame, 'image/webp');
}

// The heart in the open locket's right half: the white area around its middle
{
  const { data, info } = await sharp(path.join(SRC, 'locket-open-b.png')).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
  const W = info.width, H = info.height;
  const white = k => data[k * 4 + 3] > 200 && data[k * 4] > 222 && data[k * 4 + 1] > 222 && data[k * 4 + 2] > 222;
  const seen = new Uint8Array(W * H);
  const stack = [780 + 760 * W];
  let x0 = W, y0 = H, x1 = 0, y1 = 0;
  while (stack.length) {
    const k = stack.pop();
    if (seen[k]) continue;
    seen[k] = 1;
    if (!white(k)) continue;
    seen[k] = 2;
    const x = k % W, y = (k - x) / W;
    if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y;
    if (x > 0) stack.push(k - 1);
    if (x < W - 1) stack.push(k + 1);
    if (y > 0) stack.push(k - W);
    if (y < H - 1) stack.push(k + W);
  }
  // Grow the heart by a few pixels so no white edge shows around the photo
  const mask = Buffer.alloc(W * H * 4);
  for (let k = 0; k < W * H; k++) if (seen[k] === 2) mask.fill(255, k * 4, k * 4 + 4);
  const grown = await sharp(mask, { raw: { width: W, height: H, channels: 4 } }).dilate(3).blur(1.2).png().toBuffer();
  const dx = shifts[shifts.length - 1][0] - minDx, dy = shifts[shifts.length - 1][1] - minDy;
  const canvas = await sharp({ create: { width: CW, height: CH, channels: 4, background: { r: 0, g: 0, b: 0, alpha: 0 } } })
    .composite([{ input: grown, left: dx, top: dy }]).png().toBuffer();
  await upload(`${FOLDER}/locket-mask.png`, await sharp(canvas).extract(area).resize(LOCKET_W).png().toBuffer(), 'image/png');
  const ax = v => (v - area.left) * scale, ay = v => (v - area.top) * scale;
  geometry.locket = {
    size: [LOCKET_W, Math.round(area.height * scale)],
    // The heart's box (the photo is cropped to this shape's box)
    window: [ax(x0 - 3 + dx), ay(y0 - 3 + dy), ax(x1 + 3 + dx), ay(y1 + 3 + dy)].map(v => Math.round(v * 10) / 10),
  };
}

// The product picture: the closed locket with only a small margin, so it shows big in the lists
{
  const file = path.join(SRC, 'locket-closed.png');
  const [x0, y0, x1, y1] = await opaqueBox(file);
  const { width, height } = await sharp(file).metadata();
  const pad = Math.round((y1 - y0) * 0.04);
  const left = Math.max(0, x0 - pad), top = Math.max(0, y0 - pad);
  await sharp(file).extract({ left, top, width: Math.min(width, x1 + 1 + pad) - left, height: Math.min(height, y1 + 1 + pad) - top })
    .png().toFile(path.join(OUT, 'Heart Locket.png'));
}
console.log(JSON.stringify(geometry, null, 2));
