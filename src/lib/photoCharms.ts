import { PICTURES_URL } from './supabaseConfig';

/**
 * Photo charms: links that hold a customer's photo. Two kinds, by the product's
 * section / builder category:
 *   "Custom Charms" a photo charm with a rectangular window (silver or gold)
 *   "Locket Charms" a heart locket; the photo goes in its right half
 *
 * The customer picks a photo and moves / zooms it; the original is uploaded to
 * the private "customer-photos" bucket and the order keeps its path and the crop
 * (the part of the original that shows), so the shop can download it full size
 * for printing (admin → Orders → Download HD).
 *
 * The pictures here are made by scripts/make-photo-charm-assets.mjs, which prints
 * the measurements below. The main site has a copy of them in Js_Folder/photo-charm.js.
 */

export type PhotoKind = 'frame' | 'locket';

// Today's names, and the old ones (designs and carts saved before the rename, productNames.ts)
const PHOTO_GROUPS: Record<string, PhotoKind> = { 'Custom Charms': 'frame', 'Locket Charms': 'locket', 'Photo Charms': 'frame', 'Locket Links': 'locket' };

/** 'frame' / 'locket' for a product in a photo section (its builder category), otherwise undefined. */
export const photoKindOf = (group: string | null | undefined): PhotoKind | undefined =>
  group ? PHOTO_GROUPS[group] : undefined;

/** The part of the original photo that shows, as fractions of its width and height. */
export type PhotoCrop = { x: number; y: number; w: number; h: number };
export type CharmPhoto = { path: string; crop: PhotoCrop };

/** Where customer photos are kept (private; only the server can read them). */
export const PHOTO_BUCKET = 'customer-photos';
/** The photo types customers can upload, and their file endings. */
export const PHOTO_TYPES: Record<string, string> = { 'image/jpeg': 'jpg', 'image/png': 'png', 'image/webp': 'webp' };
const PATH_PATTERN = /^uploads\/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\.(jpg|png|webp)$/;

/** A photo as sent by a browser, checked; null if it isn't one. */
export function readCharmPhoto(value: unknown): CharmPhoto | null {
  if (!value || typeof value !== 'object') return null;
  const { path, crop } = value as { path?: unknown; crop?: Record<string, unknown> };
  if (typeof path !== 'string' || !PATH_PATTERN.test(path) || !crop || typeof crop !== 'object') return null;
  const [x, y, w, h] = [crop.x, crop.y, crop.w, crop.h].map(Number);
  const ok = [x, y, w, h].every(Number.isFinite)
    && x >= -0.001 && y >= -0.001 && w > 0.005 && h > 0.005 && x + w <= 1.001 && y + h <= 1.001;
  if (!ok) return null;
  const r = (n: number) => Math.round(Math.min(1, Math.max(0, n)) * 1e5) / 1e5;
  return { path, crop: { x: r(x), y: r(y), w: r(w), h: r(h) } };
}

// ---------------------------------------------------------------------------
// The pictures (scripts/make-photo-charm-assets.mjs)
// ---------------------------------------------------------------------------

const ASSETS = `${PICTURES_URL}/photo-charm/v2`;

/** A picture with a window the photo shows through: [left, top, right, bottom] in the picture's pixels. */
export type PhotoFrame = { src: string; size: [number, number]; window: [number, number, number, number] };

/** The empty photo links with the window cut out. */
export const PHOTO_FRAMES: Record<'silver' | 'gold', PhotoFrame> = {
  silver: { src: `${ASSETS}/frame-silver.webp`, size: [800, 800], window: [88.4, 227.6, 676, 574] },
  gold: { src: `${ASSETS}/frame-gold.webp`, size: [800, 800], window: [82.4, 229.6, 680.4, 578.4] },
};

/** The locket from closed (0) to open (4), all lined up; `mask` is the heart in the open locket. */
export const LOCKET = {
  frames: [0, 1, 2, 3, 4].map(i => `${ASSETS}/locket-${i}.webp`),
  mask: `${ASSETS}/locket-mask.png`,
  size: [720, 626] as [number, number],
  window: [377.1, 275.7, 657.7, 541.6] as [number, number, number, number],
  /** Sideways shift (% of the width) that centres each frame: the closed locket sits right of the middle. */
  shift: [-21.04, -18.82, -11.94, -8.4, 0],
};

/** Gold or silver frame for a product (by its name or picture). */
export const frameMetalOf = (nameOrFile: string): 'silver' | 'gold' => (/gold/i.test(nameOrFile) ? 'gold' : 'silver');

/** The picture the customer fits their photo to, for a photo product. */
export function photoFrameFor(kind: PhotoKind, nameOrFile: string): PhotoFrame {
  return kind === 'locket'
    ? { src: LOCKET.frames[4], size: LOCKET.size, window: LOCKET.window }
    : PHOTO_FRAMES[frameMetalOf(nameOrFile)];
}

/** Width ÷ height of the photo window - every crop has this shape. */
export const windowAspect = (frame: PhotoFrame) => (frame.window[2] - frame.window[0]) / (frame.window[3] - frame.window[1]);

/**
 * Where the window is in the builder's bracelet picture of a photo charm, as
 * fractions of the link box (its 200-wide, `lh`-tall box - see StripLinks.tsx).
 */
export const STRIP_WINDOW: Record<'silver' | 'gold', { l: number; r: number; t: number; b: number }> = {
  silver: { l: 0.055, r: 0.9, t: 0.2291, b: 0.7877 },
  gold: { l: 0.06, r: 0.905, t: 0.2346, b: 0.7821 },
};
