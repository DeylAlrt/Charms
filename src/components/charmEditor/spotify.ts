import { isSpotifySection } from '@/lib/spotifyCharm';
import { frameMetalOf } from '@/lib/photoCharms';

/**
 * Spotify charms in the builder: a double charm (two spots, side by side)
 * with a song's real Spotify code on a panel in the album cover's colour.
 * The customer pastes the song's link in SpotifySheet.tsx.
 *
 * The main site has the same charm in Js_Folder/spotify-charm.js; the frame
 * pictures (public/spotify-charm/) are made by scripts/make-spotify-charm-assets.mjs,
 * which prints the measurements below.
 *
 * Everything comes straight from Spotify in the browser, no account needed:
 *   open.spotify.com/oembed   the song's name and album cover
 *   scannables.scdn.co        the Spotify code (its bars)
 *   the album cover           the panel's colour (read in a canvas)
 */

/** A Spotify charm (by its builder category). */
export const isSpotifyCategory = (category: string | null | undefined) => isSpotifySection(category);

export type SpotifyBar = { x: number; y: number; w: number; h: number };

/** The song in a Spotify charm, as the customer picked it. */
export type SpotifyPick = {
  track: string;
  /** The song and artist as typed (the song starts as Spotify's title). */
  song: string;
  artist: string;
  /** The panel (from the album cover) and the bars, white or black. */
  colour: string;
  ink: '#ffffff' | '#000000';
  cover: string;
  bars: SpotifyBar[];
};

/** A Spotify charm half saved with the design (sessionStorage) that still has everything it needs. */
export function isSavedSpotify(item: { spotify?: SpotifyPick; pairId?: string; half?: 0 | 1 }): boolean {
  const s = item.spotify;
  return !!s && !!item.pairId && (item.half === 0 || item.half === 1)
    && /^[A-Za-z0-9]{22}$/.test(s.track) && /^#[0-9a-f]{6}$/i.test(s.colour) && (s.ink === '#ffffff' || s.ink === '#000000')
    && !!s.song && !!s.artist && Array.isArray(s.bars) && s.bars.length === BARS;
}

export type SpotifyMetal = 'gold' | 'silver';
export const spotifyMetalOf = (nameOrFile: string): SpotifyMetal => frameMetalOf(nameOrFile);

/** The pictures' size: the frame pictures are this wide; the panel sits behind both frames' windows. */
export const SPOTIFY_SIZE: [number, number] = [1000, 474];
export const SPOTIFY_PANEL: [number, number, number, number] = [81.5, 76.2, 944.3, 346.6];
/** `link`: the metal's own box in the picture (left, top, right, bottom), without its shadow. */
export const SPOTIFY_FRAMES: Record<SpotifyMetal, { src: string; metal: string; h: number; link: [number, number, number, number] }> = {
  gold: { src: '/spotify-charm/frame-gold.webp', metal: '/spotify-charm/metal-gold.png', h: 474, link: [30, 2, 998, 436] },
  silver: { src: '/spotify-charm/frame-silver.webp', metal: '/spotify-charm/metal-silver.png', h: 467, link: [40, 2, 998, 432] },
};

/** Spotify's logo, as its code pictures draw it (60 × 60 at 20, 20 in a 400 × 100 code). */
export const SPOTIFY_LOGO = 'M31.1897 0.0240432C14.6347 -0.632948 0.681043 12.2549 0.024052 28.8097C-0.633075 45.3665 12.2553 59.319 28.8103 59.976C45.366 60.633 59.3188 47.7458 59.976 31.1893C60.633 14.6343 47.7453 0.681005 31.1897 0.0240432ZM43.8535 43.9722C43.4793 44.6292 42.7525 44.9595 42.0468 44.8602C41.829 44.8298 41.6135 44.7582 41.4105 44.6427C37.4455 42.3855 33.1242 40.9165 28.5667 40.276C24.0095 39.6355 19.4507 39.8565 15.0169 40.9335C14.0555 41.1667 13.0871 40.5768 12.8536 39.6155C12.6202 38.654 13.2103 37.6857 14.1715 37.452C19.0471 36.2682 24.058 36.0247 29.0655 36.7285C34.073 37.4322 38.8228 39.0475 43.1828 41.5293C44.0425 42.0187 44.3428 43.1125 43.8535 43.9722ZM47.7962 36.0967C47.1842 37.2277 45.771 37.6495 44.6403 37.037C39.9998 34.527 34.9767 32.879 29.7105 32.139C24.4443 31.3988 19.1614 31.5982 14.0087 32.732C13.7298 32.7935 13.4517 32.8022 13.1846 32.7647C12.2487 32.633 11.4492 31.9355 11.2343 30.9585C10.958 29.7025 11.752 28.4602 13.008 28.184C18.7039 26.9305 24.5416 26.7097 30.3585 27.5272C36.1758 28.3447 41.7262 30.1663 46.8558 32.941C47.987 33.5527 48.408 34.9657 47.7962 36.0967ZM52.1663 27.2192C51.5905 28.3263 50.3935 28.9 49.2245 28.7358C48.9105 28.6915 48.5987 28.5942 48.3012 28.4398C42.8988 25.6305 37.0798 23.7731 31.006 22.9195C24.9326 22.0659 18.8271 22.2474 12.8592 23.4587C11.3078 23.7732 9.79528 22.7712 9.48055 21.2201C9.16582 19.669 10.1679 18.1563 11.7191 17.8414C18.3266 16.5002 25.084 16.2991 31.8038 17.2435C38.5238 18.188 44.9642 20.2439 50.9457 23.3543C52.35 24.0846 52.8963 25.815 52.1663 27.2192Z';
export const BAR_W = 6.71;
const BAR_STEP = 12.4214;
const BARS = 23;

/** A made-up code for the charm list's tile (not a real song): heights in Spotify's 8 steps. */
const TILE_LEVELS = [1, 6, 3, 3, 7, 2, 5, 1, 4, 6, 2, 8, 3, 5, 7, 2, 4, 6, 1, 5, 3, 7, 1];
export const SPOTIFY_TILE_BARS: SpotifyBar[] = TILE_LEVELS.map((n, i) => { const h = 4 + n * 7; return { x: 100 + i * BAR_STEP, y: 50 - h / 2, w: BAR_W, h }; });

/** The 23 bars as dots (no song yet): what the empty charm starts from. */
export const SPOTIFY_DOTS: SpotifyBar[] = Array.from({ length: BARS }, (_, i) => ({ x: 100 + i * BAR_STEP, y: 50 - BAR_W / 2, w: BAR_W, h: BAR_W }));

// -----------------------------------------------------------------
// Reading the link and asking Spotify
// -----------------------------------------------------------------

/** The song's id from a Spotify link, or why it isn't one. */
export function readSpotifyLink(text: string): { empty?: true; id?: string; error?: string } {
  const t = String(text || '').trim();
  if (!t) return { empty: true };
  const m = t.match(/open\.spotify\.com\/(?:intl-[a-z-]+\/)?(?:embed\/)?track\/([A-Za-z0-9]{22})/i) || t.match(/spotify:track:([A-Za-z0-9]{22})/i);
  if (m) return { id: m[1] };
  if (/spotify\.link\//i.test(t)) return { error: "That's a short link. Open it in Spotify, then tap Share → Copy link and paste the full link here." };
  const kind = t.match(/open\.spotify\.com\/(?:intl-[a-z-]+\/)?(album|playlist|artist|episode|show)\//i);
  if (kind) return { error: `That's a link to ${kind[1] === 'artist' ? 'an artist' : kind[1] === 'album' ? 'an album' : `a ${kind[1]}`}. Open the song itself, then tap Share → Copy link.` };
  return { error: "That's not a Spotify song link. In Spotify, open the song and tap Share → Copy link." };
}

const loadImage = (src: string, cors = false) => new Promise<HTMLImageElement>((resolve, reject) => {
  const img = new Image();
  if (cors) img.crossOrigin = 'anonymous';
  img.onload = () => resolve(img);
  img.onerror = reject;
  img.src = src;
});

/** The album cover's main colour: the biggest group of colourful pixels, or the average when it's mostly black, white or grey. */
function coverColour(img: HTMLImageElement): [number, number, number] {
  const N = 48;
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = N;
  const g = canvas.getContext('2d', { willReadFrequently: true })!;
  g.drawImage(img, 0, 0, N, N);
  const d = g.getImageData(0, 0, N, N).data;
  const bins = new Map<string, { n: number; w: number; r: number; g: number; b: number }>();
  const all = [0, 0, 0];
  let colourful = 0;
  for (let i = 0; i < d.length; i += 4) {
    const r = d[i], gr = d[i + 1], b = d[i + 2];
    all[0] += r; all[1] += gr; all[2] += b;
    const max = Math.max(r, gr, b) / 255, min = Math.min(r, gr, b) / 255, l = (max + min) / 2;
    const s = max === min ? 0 : (max - min) / (1 - Math.abs(2 * l - 1));
    if (s < 0.25 || l < 0.12 || l > 0.88) continue;
    colourful++;
    const R = r / 255, G = gr / 255, B = b / 255, dd = max - min;
    let h: number;
    if (max === R) h = ((G - B) / dd) % 6; else if (max === G) h = (B - R) / dd + 2; else h = (R - G) / dd + 4;
    const key = `${Math.round(((h * 60 + 360) % 360) / 20) % 18}:${Math.floor(l * 4)}`;
    const bin = bins.get(key) || { n: 0, w: 0, r: 0, g: 0, b: 0 };
    bin.n++; bin.w += 0.6 + s; bin.r += r; bin.g += gr; bin.b += b;
    bins.set(key, bin);
  }
  const px = d.length / 4;
  if (colourful / px < 0.06) return all.map(v => Math.round(v / px)) as [number, number, number];
  let best: { n: number; w: number; r: number; g: number; b: number } | null = null;
  bins.forEach(bin => { if (!best || bin.w > best.w) best = bin; });
  const b = best!;
  return [b.r, b.g, b.b].map(v => Math.round(v / b.n)) as [number, number, number];
}

const luminance = (rgb: number[]) => {
  const [r, g, b] = rgb.map(v => { v /= 255; return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
};
const toHex = (rgb: number[]) => '#' + rgb.map(v => v.toString(16).padStart(2, '0')).join('');

/** The bars of the song's Spotify code, from Spotify's code picture. */
async function fetchBars(id: string): Promise<SpotifyBar[]> {
  const res = await fetch(`https://scannables.scdn.co/uri/plain/svg/000000/white/640/spotify:track:${id}`);
  if (!res.ok) throw new Error('code');
  const doc = new DOMParser().parseFromString(await res.text(), 'image/svg+xml');
  const bars = [...doc.querySelectorAll('rect')].slice(1).map(r => ({
    x: Number(r.getAttribute('x')), y: Number(r.getAttribute('y')),
    w: Number(r.getAttribute('width')), h: Number(r.getAttribute('height')),
  }));
  if (bars.length !== BARS || !bars.every(b => [b.x, b.y, b.w, b.h].every(Number.isFinite))) throw new Error('code');
  return bars;
}

/** A song from Spotify: its title, cover, colour and code. */
export type SpotifySong = { id: string; title: string; cover: string; colour: string; ink: '#ffffff' | '#000000'; bars: SpotifyBar[] };

const songs = new Map<string, Promise<SpotifySong>>();

/**
 * Asks Spotify about a song (remembered, so the same song isn't asked twice).
 * Fails with 'missing' (no such song) or 'network'.
 */
export function fetchSpotifySong(id: string): Promise<SpotifySong> {
  let job = songs.get(id);
  if (!job) {
    job = (async () => {
      const link = `https://open.spotify.com/track/${id}`;
      // A song that doesn't exist gets an answer the browser can't read, so a
      // failed request while online means "not found", not "no connection"
      const metaRes = await fetch(`https://open.spotify.com/oembed?url=${encodeURIComponent(link)}`)
        .catch(() => { throw new Error(navigator.onLine === false ? 'network' : 'missing'); });
      if (metaRes.status === 404 || metaRes.status === 400) throw new Error('missing');
      if (!metaRes.ok) throw new Error('network');
      const [meta, bars] = await Promise.all([metaRes.json(), fetchBars(id)]);
      const cover = await loadImage(meta.thumbnail_url, true);
      const rgb = coverColour(cover);
      // White bars unless the colour is light (like Spotify's own cards)
      const ink = 1.05 / (luminance(rgb) + 0.05) >= 2.6 ? '#ffffff' : '#000000';
      return { id, title: String(meta.title || ''), cover: meta.thumbnail_url, colour: toHex(rgb), ink, bars } as SpotifySong;
    })();
    job.catch(() => songs.delete(id));   // a failed try can be tried again
    songs.set(id, job);
  }
  return job;
}

// -----------------------------------------------------------------
// The charm as a picture (for the bracelet's 3D view)
// -----------------------------------------------------------------

/**
 * The whole charm's face for the 3D view: frame, panel and code, cut to the
 * metal's own box (no shadow). The 3D view wraps it round one wide link that
 * takes two spots, like the real charm. 1024 × 512, as WebGL 1 needs.
 */
export async function spotifyFace(metal: SpotifyMetal, pick: Pick<SpotifyPick, 'colour' | 'ink' | 'bars'>): Promise<HTMLCanvasElement> {
  const frame = SPOTIFY_FRAMES[metal];
  const [x0, y0, x1, y1] = frame.link;
  const canvas = document.createElement('canvas');
  canvas.width = 1024;
  canvas.height = 512;
  const ctx = canvas.getContext('2d')!;
  ctx.imageSmoothingQuality = 'high';
  // Draw in the picture's own units (1000 wide)
  ctx.scale(canvas.width / (x1 - x0), canvas.height / (y1 - y0));
  ctx.translate(-x0, -y0);
  const [l, t, r, b] = SPOTIFY_PANEL;
  ctx.fillStyle = pick.colour;
  ctx.fillRect(l, t, r - l, b - t);
  // The code fills the panel's width, in the middle
  const w = r - l, h = w / 4, s = w / 400;
  ctx.save();
  ctx.translate(l, t + (b - t - h) / 2);
  ctx.scale(s, s);
  ctx.fillStyle = pick.ink;
  ctx.save();
  ctx.translate(20, 20);
  ctx.fill(new Path2D(SPOTIFY_LOGO));
  ctx.restore();
  pick.bars.forEach(bar => {
    ctx.beginPath();
    if (ctx.roundRect) ctx.roundRect(bar.x, bar.y, bar.w, bar.h, bar.w / 2); else ctx.rect(bar.x, bar.y, bar.w, bar.h);
    ctx.fill();
  });
  ctx.restore();
  ctx.drawImage(await loadImage(frame.src), 0, 0, SPOTIFY_SIZE[0], frame.h);
  return canvas;
}
