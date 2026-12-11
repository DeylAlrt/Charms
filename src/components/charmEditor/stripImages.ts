import { PICTURES_URL } from '@/lib/supabaseConfig';

/**
 * The product pictures, in Supabase Storage (made from each photo when it's
 * uploaded - see src/lib/charmPictures.mjs): the photo, a thumbnail, and the
 * bracelet picture(s), where every link is the same width with whatever hangs
 * from it below. Where the link sits in a bracelet picture comes with the
 * product (products.picture).
 */

type Point = { x: number; y: number };
type Entry = { w: number; h: number; x: number; y: number; lh: number; hl?: number; hr?: number; full?: boolean };
type TwinEntry = { halves: (Entry & { anchor: Point })[] };
type WatchEntry = { w: number; h: number; linkHeight: number; linkMiddle: number; faceLeft: number; faceRight: number };

export type StripPicture = {
  src: string;
  /** Picture size, in its own pixels. */
  w: number;
  h: number;
  /** Top-left corner of the link in the picture; the link is LINK_W wide. */
  x: number;
  y: number;
  /** Link height; anything below y + lh hangs from the link. */
  lh: number;
  /** Left/right edges of the hanging part, if any. */
  hl?: number;
  hr?: number;
  /** Draw the hanging part full size (its chain hangs from both ends of the link). */
  full?: boolean;
  /** Twin chain halves: where the chain leaves the picture. */
  anchor?: Point;
};

/** Width of every link in the bracelet pictures (LINK_W in src/lib/charmPictures.mjs). */
export const LINK_W = 200;

const isWebLink = (file: string) => /^https?:\/\//i.test(file);

/** "Concave Links/Concave_Silver_Links (1).png" → "Concave%20Links/Concave_Silver_Links%20(1)" */
const encodedBase = (file: string) => file.replace(/\.(png|jpe?g|webp)$/i, '').split('/').map(encodeURIComponent).join('/');

/** The photo (at most 1200 px), or the full link for a photo given as one. */
export const photoUrl = (file: string) => (isWebLink(file) ? file : `${PICTURES_URL}/photos/${encodedBase(file)}.webp`);

/** A small square copy of the photo, for the charm list, cart and orders. */
export const thumbUrl = (file: string) => (isWebLink(file) ? file : `${PICTURES_URL}/thumbs/${encodedBase(file)}.webp`);

const stripUrl = (file: string, suffix = '') => `${PICTURES_URL}/strip/${encodedBase(file)}${suffix}.webp`;

// Each product's bracelet picture measurements, from the products (see liveProducts.ts)
let pictures = new Map<string, Entry | TwinEntry | WatchEntry>();

/** Switches to these products' pictures. */
export function setPictures(list: { file: string; picture: unknown }[]) {
  pictures = new Map(list.filter(p => p.picture).map(p => [p.file, p.picture as Entry | TwinEntry | WatchEntry]));
}

/** The bracelet picture for a charm (or one half of a twin chain), or null if it has none. */
export function getStripPicture(filename: string, half?: 0 | 1): StripPicture | null {
  const entry = pictures.get(filename);
  if (!entry || 'faceLeft' in entry) return null;
  if ('halves' in entry) {
    const h = half ?? 0;
    return { ...entry.halves[h], src: stripUrl(filename, h === 0 ? '__a' : '__b') };
  }
  return { ...entry, src: stripUrl(filename) };
}

/** The sideways watch picture, or null. */
export function getWatchPicture(file: string): (WatchEntry & { src: string }) | null {
  const entry = pictures.get(file);
  return entry && 'faceLeft' in entry ? { ...entry, src: stripUrl(file) } : null;
}

/**
 * Starts downloading a charm's bracelet picture(s) - called the moment a
 * finger or mouse presses a charm in the list, so the picture is usually
 * ready by the time the tap completes and the charm pops onto the bracelet.
 */
export function preloadStripPicture(filename: string) {
  const halves: (0 | 1 | undefined)[] = 'halves' in (pictures.get(filename) ?? {}) ? [0, 1] : [undefined];
  for (const half of halves) {
    const pic = getStripPicture(filename, half);
    if (pic) new Image().src = pic.src;
  }
}
