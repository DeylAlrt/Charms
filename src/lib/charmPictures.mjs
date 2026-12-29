// Makes every picture a product needs from its photo (server / scripts only - uses sharp):
//   photo  the photo, at most PHOTO_SIZE px (main site, order emails)
//   thumb  a THUMB_SIZE px square (charm lists, carts, My Orders)
//   strip  the bracelet picture(s): the link scaled to LINK_W wide, with whatever hangs from it,
//          plus `picture`, the measurements the builder lines it up with (saved in products.picture)
//
// Used by scripts/upload-pictures.mjs (moving the photos to Supabase) and by the admin upload.

import sharp from 'sharp';

/** Width of every link in the bracelet pictures (the builder's stripImages.ts uses the same). */
export const LINK_W = 200;
export const THUMB_SIZE = 256;
export const PHOTO_SIZE = 1200;
/** Watches: pixels along the bracelet. */
const WATCH_LENGTH = 1200;
const ALPHA_MIN = 128;

/** The bucket path of a product's pictures without the extension: "Concave Links/Concave_Silver_Links (1)". */
export const pictureBase = (imagePath) => imagePath.replace(/\.(png|jpe?g|webp)$/i, '');

// ---------------------------------------------------------------------------
// Finding the link in a photo
// ---------------------------------------------------------------------------

/** Opaque left/right edge of every row within columns [x0, x1). */
function rowSpans(data, width, height, channels, x0 = 0, x1 = width) {
  const spans = new Array(height);
  for (let y = 0; y < height; y++) {
    let l = -1;
    let r = -1;
    const row = y * width;
    for (let x = x0; x < x1; x++) {
      if (data[(row + x) * channels + 3] > ALPHA_MIN) {
        if (l < 0) l = x;
        r = x;
      }
    }
    spans[y] = l < 0 ? null : { l, r, w: r - l + 1 };
  }
  return spans;
}

const median = values => {
  const sorted = [...values].sort((a, b) => a - b);
  return sorted[Math.floor(sorted.length / 2)];
};

/** The steady-width band starting at row `start`: its width and last row. */
function bandFrom(spans, start) {
  const widths = spans.map(s => (s ? s.w : 0));
  const probe = widths.slice(start, start + Math.max(8, Math.round(widths[start] * 0.5))).filter(Boolean);
  const ref = median(probe);
  // Extend down while the width stays within 12% of the band's width,
  // tolerating a few stray rows (shadows, a ring crossing the edge).
  const tolerance = ref * 0.12;
  const maxMisses = Math.max(3, Math.round(ref * 0.03));
  let end = start;
  let misses = 0;
  for (let y = start; y < widths.length; y++) {
    if (Math.abs(widths[y] - ref) <= tolerance) {
      end = y;
      misses = 0;
    } else if (++misses > maxMisses) {
      break;
    }
  }
  return { ref, end };
}

/**
 * Returns { cx, top, bottom, w } of the link (in source pixels), or null if no
 * link-shaped band was found. `minWidth` filters out small bits like a star
 * tip above the link.
 */
function findLink(spans, minWidth) {
  for (let y = 0; y < spans.length; y++) {
    if (!spans[y]) continue;
    const { ref, end } = bandFrom(spans, y);
    const ratio = (end - y) / ref;
    if (ref >= minWidth && ratio >= 0.55 && ratio <= 1.05) {
      const band = spans.slice(y, end + 1).filter(Boolean);
      // The link's top edge can be a bit narrower (its rim) or covered by a
      // decoration (a bow), which ends the steady band early: climb back up
      // while the rows above are still about as wide as the link.
      let top = y;
      while (top > 0 && spans[top - 1] && spans[top - 1].w >= ref * 0.8 && spans[top - 1].w <= ref * 1.15) top--;
      return { cx: median(band.map(s => (s.l + s.r) / 2)), top, bottom: end, w: ref };
    }
    y = Math.max(y, end);
  }
  return null;
}

/** Opaque bounding box of everything in the given row spans. */
function contentBox(spans) {
  let top = -1, bottom = -1, left = Infinity, right = -Infinity;
  spans.forEach((s, y) => {
    if (!s) return;
    if (top < 0) top = y;
    bottom = y;
    left = Math.min(left, s.l);
    right = Math.max(right, s.r);
  });
  return { top, bottom, left, right };
}

/**
 * Link height in source pixels. Decorations overlapping the link's lower edge
 * (butterfly wings) can end the measured band early, so it's never taken as
 * shorter than a normal link's proportions.
 */
const linkHeight = (link) => Math.max(link.bottom != null ? link.bottom - link.top : 0, link.w * 0.82);

/** Left/right edges of whatever hangs below the link (rows under `belowY`), or null. */
function hangingExtent(spans, belowY) {
  let l = Infinity, r = -Infinity;
  for (let y = Math.ceil(belowY); y < spans.length; y++) {
    const s = spans[y];
    if (!s) continue;
    l = Math.min(l, s.l);
    r = Math.max(r, s.r);
  }
  return l <= r ? { l, r } : null;
}

/** Lowest opaque pixel on column `x`, from row `fromY` down - where a twin chain's chain leaves the picture of its half. */
function lowestOpaqueOnColumn(data, width, height, channels, x, fromY) {
  for (let y = height - 1; y >= fromY; y--) {
    if (data[(y * width + x) * channels + 3] > ALPHA_MIN) return y;
  }
  return null;
}

/**
 * Crops [x0, x1) × [y0, y1) out of the photo (clamped to its edges) and scales
 * it so the link is LINK_W wide. Returns the picture, its size, the link's
 * top-left in it, and the crop/scale used.
 */
async function cropStrip(input, link, x0, x1, y0, y1, imgW, imgH) {
  const left = Math.max(0, Math.round(x0));
  const top = Math.max(0, Math.round(y0));
  const right = Math.min(imgW, Math.round(x1));
  const bottom = Math.min(imgH, Math.round(y1));
  const scale = LINK_W / link.w;
  const outW = Math.round((right - left) * scale);
  const outH = Math.round((bottom - top) * scale);
  const buffer = await sharp(input)
    .extract({ left, top, width: right - left, height: bottom - top })
    .resize(outW, outH)
    .webp({ quality: 82, alphaQuality: 90 })
    .toBuffer();
  return {
    buffer,
    w: outW,
    h: outH,
    x: Math.round((link.cx - link.w / 2 - left) * scale),
    y: Math.round((link.top - top) * scale),
    lh: Math.round(linkHeight(link) * scale),
    scale,
    left,
    top,
  };
}

// ---------------------------------------------------------------------------
// The bracelet picture, by kind of product
// ---------------------------------------------------------------------------

/** An ordinary link (with or without something hanging from it). */
async function linkStrip(input, { override, fullSize }) {
  const { data, info } = await sharp(input).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
  const { width, height, channels } = info;
  const spans = rowSpans(data, width, height, channels);
  const link = override ?? findLink(spans, width * 0.1);
  if (!link) return { problem: "Couldn't find the link in the photo." };
  // A link touching the top edge is cut off (a zoomed-in photo), so its size is unknown
  if (link.top <= 0) return { problem: `The link is cut off at the top of the photo (${width}×${height} pixels).` };
  const box = contentBox(spans);
  // Tiny zoomed-in photos of a dangle cut part of the link off, so it would come out the wrong size
  if (width < 300 && (box.bottom - link.top) / link.w > 1.2) return { problem: `The photo is too small (${width}×${height} pixels).` };
  const pad = link.w * 0.04; // a little air around the picture
  const out = await cropStrip(input, link, box.left - pad, box.right + 1 + pad, Math.min(box.top, link.top) - pad, box.bottom + 1 + pad, width, height);
  const picture = { w: out.w, h: out.h, x: out.x, y: out.y, lh: out.lh };
  if (fullSize) picture.full = true;
  // Dangles: how far the hanging part reaches left and right (magnet heart halves meet at these edges)
  const hanging = hangingExtent(spans, link.top + linkHeight(link) + link.w * 0.05);
  if (hanging) {
    picture.hl = Math.round((hanging.l - out.left) * out.scale);
    picture.hr = Math.round((hanging.r - out.left) * out.scale);
  }
  return { strips: { '': out.buffer }, picture };
}

/**
 * A twin chain: one photo holds both halves, left and right. Each half is
 * cropped around its own link and the charm hanging from it; the builder
 * draws the chain between them, starting where it leaves each crop.
 */
async function twinStrips(input) {
  const { data, info } = await sharp(input).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
  const { width, height, channels } = info;
  const halves = [];
  const strips = {};
  for (const [x0, x1, side] of [[0, Math.floor(width / 2), 'a'], [Math.floor(width / 2), width, 'b']]) {
    const spans = rowSpans(data, width, height, channels, x0, x1);
    const link = findLink(spans, (x1 - x0) * 0.1);
    if (!link) return { problem: "Couldn't find both links of the twin chain in the photo." };
    const box = contentBox(spans);
    const pad = link.w * 0.04;
    const cropL = Math.max(x0, link.cx - link.w * 0.85);
    const cropR = Math.min(x1, link.cx + link.w * 0.85);
    const out = await cropStrip(input, link, cropL, cropR, Math.min(box.top, link.top) - pad, box.bottom + 1 + pad, width, height);
    // The chain leaves through the edge facing the other half
    const edgeX = Math.round(side === 'a' ? cropR - 2 : cropL + 1);
    const exitY = lowestOpaqueOnColumn(data, width, height, channels, edgeX, link.top);
    const anchor = exitY === null
      ? { x: Math.round(out.w / 2), y: out.h }
      : { x: Math.round((edgeX - out.left) * out.scale), y: Math.round((exitY - out.top) * out.scale) };
    halves.push({ w: out.w, h: out.h, x: out.x, y: out.y, lh: out.lh, anchor });
    strips[`__${side}`] = out.buffer;
  }
  return { strips, picture: { halves } };
}

/**
 * A watch: the photo is upright (face in the middle, an attached link above and
 * below), so it's trimmed and turned on its side to lie along the bracelet.
 * The builder stretches it across the spaces a watch takes, and draws real
 * links where the photo's own links are, so only where they are is recorded.
 */
async function watchStrip(input) {
  const turned = await sharp(input).trim({ threshold: 10 }).rotate(90).png().toBuffer();
  const { data: px, info } = await sharp(turned).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
  const column = (x) => {
    let top = -1, bottom = -1;
    for (let y = 0; y < info.height; y++) {
      if (px[(y * info.width + x) * info.channels + 3] > ALPHA_MIN) { if (top < 0) top = y; bottom = y; }
    }
    return { top, bottom };
  };
  // Columns through a link are about a link tall; the face's columns are much taller
  const heights = Array.from({ length: info.width }, (_, x) => { const c = column(x); return c.top < 0 ? 0 : c.bottom - c.top + 1; });
  const edge = heights.slice(0, Math.round(info.width * 0.06)).filter(Boolean).sort((a, b) => a - b);
  const ownLinkHeight = edge[Math.floor(edge.length / 2)] || 0;
  let faceLeft = heights.findIndex(h => h > ownLinkHeight * 1.35);
  let faceRight = info.width - 1 - [...heights].reverse().findIndex(h => h > ownLinkHeight * 1.35);
  if (faceLeft < 0 || faceRight <= faceLeft) { faceLeft = 0; faceRight = info.width - 1; }
  // Widen to the whole face: a rounded face narrows towards its sides, so keep
  // going outwards while the columns are still taller than the watch's own links
  while (faceLeft > 0 && heights[faceLeft - 1] > ownLinkHeight * 1.08) faceLeft--;
  while (faceRight < info.width - 1 && heights[faceRight + 1] > ownLinkHeight * 1.08) faceRight++;
  // Where the watch's own links sit vertically (middle of the end columns)
  const sample = [0.02, 0.04, 0.96, 0.98].map(f => { const c = column(Math.round(info.width * f)); return (c.top + c.bottom) / 2; });
  const linkMiddle = sample.reduce((a, b) => a + b, 0) / sample.length;

  const scale = WATCH_LENGTH / info.width;
  const h = Math.round(info.height * scale);
  const buffer = await sharp(turned).resize(WATCH_LENGTH, h).webp({ quality: 85, alphaQuality: 90 }).toBuffer();
  return {
    strips: { '': buffer },
    picture: {
      w: WATCH_LENGTH,
      h,
      linkHeight: Math.round(ownLinkHeight * scale), // height of the watch's own links
      linkMiddle: Math.round(linkMiddle * scale),    // their vertical middle
      faceLeft: Math.round(faceLeft * scale),        // where the face (and lugs) starts and ends
      faceRight: Math.round(faceRight * scale),
    },
  };
}

// ---------------------------------------------------------------------------

/**
 * A photo on a white background (no see-through around the charm) with the white
 * around it made see-through: near-white is cleared from the edges inwards, so
 * white inside the charm stays. Pale pixels on the new edge are softened.
 * A photo that's already see-through comes back as it is.
 */
export async function clearWhite(input) {
  const { data, info } = await sharp(input).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
  const { width: w, height: h } = info;
  let clear = 0;
  for (let i = 3; i < data.length; i += 4) if (data[i] < 20) clear++;
  if (clear / (w * h) >= 0.05) return input;

  const white = i => {
    const lo = Math.min(data[i], data[i + 1], data[i + 2]), hi = Math.max(data[i], data[i + 1], data[i + 2]);
    return data[i + 3] > 0 && lo >= 236 && hi - lo <= 18;
  };
  const seen = new Uint8Array(w * h), stack = [];
  for (let x = 0; x < w; x++) stack.push(x, (h - 1) * w + x);
  for (let y = 0; y < h; y++) stack.push(y * w, y * w + w - 1);
  let cleared = 0;
  while (stack.length) {
    const p = stack.pop();
    if (seen[p]) continue;
    seen[p] = 1;
    if (!white(p * 4)) continue;
    data[p * 4 + 3] = 0;
    cleared++;
    const x = p % w, y = (p / w) | 0;
    if (x > 0) stack.push(p - 1);
    if (x < w - 1) stack.push(p + 1);
    if (y > 0) stack.push(p - w);
    if (y < h - 1) stack.push(p + w);
  }
  if (cleared / (w * h) < 0.05) return input;   // not a white background

  const alpha = Uint8Array.from({ length: w * h }, (_, p) => data[p * 4 + 3]);
  for (let p = 0; p < w * h; p++) {
    if (!alpha[p]) continue;
    const x = p % w, y = (p / w) | 0;
    const onEdge = (x > 0 && !alpha[p - 1]) || (x < w - 1 && !alpha[p + 1]) || (y > 0 && !alpha[p - w]) || (y < h - 1 && !alpha[p + w]);
    if (!onEdge) continue;
    const lo = Math.min(data[p * 4], data[p * 4 + 1], data[p * 4 + 2]);
    if (lo > 200) data[p * 4 + 3] = Math.round(255 * (255 - lo) / 55);
  }
  return sharp(data, { raw: info }).png().toBuffer();
}

/**
 * Every picture for one product photo.
 *  - kind: 'link' (a charm on the bracelet), 'twin' (twin chain), 'watch', or
 *    'photo' (not on the bracelet: photo and thumbnail only)
 *  - override: { cx, top, bottom, w } - the link measured by hand, when it's
 *    hidden under a decoration and found wrongly
 *  - fullSize: draw the hanging part full size (its chain hangs from both ends of the link)
 *  - clearBackground: a white background is made see-through for the bracelet picture (clearWhite)
 * Returns { photo, thumb, strips: { suffix: buffer }, picture, problem }.
 * `problem` says why there's no bracelet picture (the charm then shows as its whole photo).
 */
export async function makePictures(input, { kind = 'link', override, fullSize = false, clearBackground = false } = {}) {
  const photo = await sharp(input)
    .resize({ width: PHOTO_SIZE, height: PHOTO_SIZE, fit: 'inside', withoutEnlargement: true })
    .webp({ quality: 90, alphaQuality: 90 })
    .toBuffer();
  // Watches are trimmed first; tiny originals are scaled up to fill the tile
  const thumb = await (kind === 'watch' ? sharp(input).trim({ threshold: 10 }) : sharp(input))
    .resize(THUMB_SIZE, THUMB_SIZE, { fit: 'contain', background: { r: 0, g: 0, b: 0, alpha: 0 } })
    .webp({ quality: 80, alphaQuality: 90 })
    .toBuffer();

  const onBracelet = clearBackground && kind !== 'photo' ? await clearWhite(input) : input;
  const made = kind === 'twin' ? await twinStrips(onBracelet)
    : kind === 'watch' ? await watchStrip(onBracelet)
      : kind === 'link' ? await linkStrip(onBracelet, { override, fullSize })
        : {};
  return { photo, thumb, strips: made.strips ?? {}, picture: made.picture ?? null, problem: made.problem ?? null };
}
