"use client";

import { useEffect, useRef, useState } from 'react';
import { getPrice, type Charm, type CharmPhotoPick } from '../charmEditorUtils';
import { LOCKET, PHOTO_TYPES, photoFrameFor, photoKindOf, type PhotoCrop, type PhotoFrame, type PhotoKind } from '@/lib/photoCharms';

/**
 * The photo charm sheet: the customer picks a photo, moves and zooms it inside
 * the link (drag, pinch, mouse wheel or the slider) and adds it. The original
 * photo is uploaded (/api/photo-upload) so the shop can print it full size;
 * the charm keeps its path, the crop and a small preview for the bracelet.
 *
 * The main site has the same sheet in Js_Folder/photo-charm.js.
 */

const MAX_ZOOM = 5;
const MAX_BYTES = 25 * 1024 * 1024;
const PREVIEW_W = 560;

type View = { z: number; cx: number; cy: number };

/** The crop for a view: the part of the photo inside the window, as fractions. */
function cropOf(frame: PhotoFrame, [pw, ph]: [number, number], v: View): PhotoCrop {
  const Wn = frame.window[2] - frame.window[0], Hn = frame.window[3] - frame.window[1];
  const s = Math.max(Wn / pw, Hn / ph) * v.z;
  const w = Wn / (pw * s), h = Hn / (ph * s);
  return { x: v.cx - w / 2, y: v.cy - h / 2, w, h };
}

/** Keeps the window covered: the zoom in range and the photo's middle where no edge shows. */
function clampView(frame: PhotoFrame, size: [number, number], v: View): View {
  const z = Math.min(MAX_ZOOM, Math.max(1, v.z));
  const { w, h } = cropOf(frame, size, { z, cx: 0.5, cy: 0.5 });
  const clamp = (c: number, half: number) => Math.min(1 - half, Math.max(half, c));
  return { z, cx: clamp(v.cx, w / 2), cy: clamp(v.cy, h / 2) };
}

/** The photo inside the window box: sized and moved so `crop` fills it. */
const photoStyle = (crop: PhotoCrop): React.CSSProperties => ({
  position: 'absolute',
  width: `${100 / crop.w}%`,
  height: `${100 / crop.h}%`,
  left: `${(-crop.x / crop.w) * 100}%`,
  top: `${(-crop.y / crop.h) * 100}%`,
  maxWidth: 'none',
});

/** The window as a box inside the picture, in % of the picture. */
const windowBox = (frame: PhotoFrame): React.CSSProperties => {
  const [l, t, r, b] = frame.window, [W, H] = frame.size;
  return { position: 'absolute', left: `${(l / W) * 100}%`, top: `${(t / H) * 100}%`, width: `${((r - l) / W) * 100}%`, height: `${((b - t) / H) * 100}%` };
};

/** The heart of the open locket: the photo only shows inside it. */
const LOCKET_MASK: React.CSSProperties = {
  position: 'absolute', inset: 0,
  WebkitMaskImage: `url(${LOCKET.mask})`, maskImage: `url(${LOCKET.mask})`,
  WebkitMaskSize: '100% 100%', maskSize: '100% 100%',
};

/**
 * A photo charm with its photo in: the frame over the photo, or the open locket
 * with the photo in its heart. `src` is the photo (or its preview), `crop` the part that shows
 * (the whole of a preview).
 */
export function PhotoCharmPicture({ kind, frame, src, crop, className = '' }: {
  kind: PhotoKind; frame: PhotoFrame; src: string; crop: PhotoCrop; className?: string;
}) {
  const photo = (
    <div style={{ ...windowBox(frame), overflow: 'hidden' }}>
      {/* eslint-disable-next-line @next/next/no-img-element -- a local photo */}
      <img src={src} alt="" draggable={false} style={photoStyle(crop)} />
    </div>
  );
  return (
    <div className={`relative ${className}`} style={{ aspectRatio: `${frame.size[0]} / ${frame.size[1]}` }}>
      {kind === 'locket' ? (
        <>
          {/* eslint-disable-next-line @next/next/no-img-element -- Supabase picture */}
          <img src={frame.src} alt="" draggable={false} className="absolute inset-0 w-full h-full" />
          <div style={LOCKET_MASK}>{photo}</div>
        </>
      ) : (
        <>
          {photo}
          {/* eslint-disable-next-line @next/next/no-img-element -- Supabase picture */}
          <img src={frame.src} alt="" draggable={false} className="absolute inset-0 w-full h-full" />
        </>
      )}
    </div>
  );
}

/** Uploads the original photo; returns its path for the order. */
async function uploadPhoto(file: File): Promise<string> {
  const res = await fetch('/api/photo-upload', {
    method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ contentType: file.type }),
  });
  const link = await res.json().catch(() => ({}));
  if (!link.success) throw new Error(link.error || 'Could not upload your photo. Please try again.');
  const put = await fetch(link.uploadUrl, { method: 'PUT', headers: { 'Content-Type': file.type }, body: file });
  if (!put.ok) throw new Error('Your photo did not upload. Please check your connection and try again.');
  return link.path as string;
}

/** A small copy of the part of the photo that shows, for the bracelet and the cart. */
function makePreview(img: HTMLImageElement, crop: PhotoCrop): string {
  const W = img.naturalWidth, H = img.naturalHeight;
  const sw = crop.w * W, sh = crop.h * H;
  const canvas = document.createElement('canvas');
  canvas.width = Math.round(Math.min(PREVIEW_W, sw));
  canvas.height = Math.round((canvas.width * sh) / sw);
  const ctx = canvas.getContext('2d')!;
  ctx.imageSmoothingQuality = 'high';
  ctx.drawImage(img, crop.x * W, crop.y * H, sw, sh, 0, 0, canvas.width, canvas.height);
  return canvas.toDataURL('image/jpeg', 0.85);
}

export default function PhotoSheet({ charm, onClose, onDone }: {
  /** The photo charm being made (null: closed). */
  charm: Charm | null;
  onClose: () => void;
  onDone: (charm: Charm) => void;
}) {
  const kind = charm ? photoKindOf(charm.category) : undefined;
  const frame = charm && kind ? photoFrameFor(kind, charm.filename) : null;

  const [file, setFile] = useState<File | null>(null);
  const [src, setSrc] = useState<string | null>(null);
  const [size, setSize] = useState<[number, number] | null>(null);
  const [view, setView] = useState<View>({ z: 1, cx: 0.5, cy: 0.5 });
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [locketStep, setLocketStep] = useState(0);
  // Sliding away before it closes (then `after` runs: onClose or onDone)
  const [leaving, setLeaving] = useState(false);
  const input = useRef<HTMLInputElement>(null);
  const stage = useRef<HTMLDivElement>(null);
  const image = useRef<HTMLImageElement | null>(null);
  const pointers = useRef(new Map<number, { x: number; y: number }>());

  // A fresh sheet for every charm; the locket opens
  useEffect(() => {
    setFile(null); setSize(null); setError(''); setBusy(false); setLeaving(false); setView({ z: 1, cx: 0.5, cy: 0.5 });
    setSrc(old => { if (old) URL.revokeObjectURL(old); return null; });
    if (!charm || kind !== 'locket') return;
    LOCKET.frames.forEach(f => { const i = new Image(); i.src = f; });
    setLocketStep(0);
    const timers = [1, 2, 3, 4].map(step => setTimeout(() => setLocketStep(step), 350 + step * 110));
    return () => timers.forEach(clearTimeout);
  }, [charm, kind]);

  useEffect(() => {
    if (!charm) return;
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape' && !busy) leave(onClose); };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
    // eslint-disable-next-line react-hooks/exhaustive-deps -- leave() only reads state
  }, [charm, busy, onClose]);

  // Mouse wheel zoom (not passive, so the page doesn't scroll)
  useEffect(() => {
    const el = stage.current;
    if (!el || !size || !frame) return;
    const onWheel = (e: WheelEvent) => {
      e.preventDefault();
      setView(v => clampView(frame, size, { ...v, z: v.z * Math.exp(-e.deltaY * 0.0015) }));
    };
    el.addEventListener('wheel', onWheel, { passive: false });
    return () => el.removeEventListener('wheel', onWheel);
  }, [size, frame]);

  if (!charm || !kind || !frame) return null;

  /** Slides the sheet away, then closes it (or adds the charm). */
  function leave(after: () => void) {
    if (leaving) return;
    setLeaving(true);
    setTimeout(after, 260);
  }
  const close = () => { if (!busy) leave(onClose); };

  const pick = (chosen: File | undefined) => {
    if (!chosen) return;
    setError('');
    if (!PHOTO_TYPES[chosen.type]) return setError('Please choose a JPG, PNG or WebP photo.');
    if (chosen.size > MAX_BYTES) return setError('That photo is too big (over 25 MB). Please choose a smaller one.');
    const url = URL.createObjectURL(chosen);
    const img = new Image();
    img.onload = () => {
      image.current = img;
      setSrc(old => { if (old) URL.revokeObjectURL(old); return url; });
      setFile(chosen);
      setSize([img.naturalWidth, img.naturalHeight]);
      setView({ z: 1, cx: 0.5, cy: 0.5 });
    };
    img.onerror = () => { URL.revokeObjectURL(url); setError('That photo could not be opened. Please choose another one.'); };
    img.src = url;
  };

  // Drag to move, two fingers to zoom
  const scale = () => (stage.current?.clientWidth ?? frame.size[0]) / frame.size[0];   // CSS px per picture px
  const onPointerDown = (e: React.PointerEvent) => {
    if (!size) return;
    (e.target as Element).setPointerCapture?.(e.pointerId);
    pointers.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
  };
  const onPointerMove = (e: React.PointerEvent) => {
    const before = pointers.current.get(e.pointerId);
    if (!before || !size) return;
    const others = [...pointers.current].filter(([id]) => id !== e.pointerId).map(([, p]) => p);
    pointers.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
    setView(v => {
      const { w } = cropOf(frame, size, v);
      // Photo fraction per CSS pixel
      const per = w / ((frame.window[2] - frame.window[0]) * scale());
      let z = v.z;
      let dx = e.clientX - before.x, dy = e.clientY - before.y;
      if (others.length === 1) {
        const o = others[0];
        const was = Math.hypot(before.x - o.x, before.y - o.y), now = Math.hypot(e.clientX - o.x, e.clientY - o.y);
        if (was > 10) z = v.z * (now / was);
        dx /= 2; dy /= 2;   // the middle between the fingers moves half as far
      }
      return clampView(frame, size, { z, cx: v.cx - dx * per, cy: v.cy - dy * per * (size[0] / size[1]) });
    });
  };
  const onPointerUp = (e: React.PointerEvent) => { pointers.current.delete(e.pointerId); };

  const crop = size ? cropOf(frame, size, view) : null;

  const add = async () => {
    if (!file || !crop || !image.current) return;
    setBusy(true);
    setError('');
    try {
      const preview = makePreview(image.current, crop);
      const path = await uploadPhoto(file);
      const photo: CharmPhotoPick = { path, crop, preview };
      leave(() => onDone({ ...charm, photo }));
    } catch (err) {
      setError((err as Error).message);
      setBusy(false);
    }
  };

  const price = getPrice(charm.filename);
  const showPhoto = src && crop && (kind === 'frame' || locketStep === 4);
  const empty = (
    <button
      type="button"
      onClick={() => input.current?.click()}
      className="absolute inset-0 flex flex-col items-center justify-center gap-1 text-navy"
      aria-label="Add a photo"
    >
      <svg viewBox="0 0 24 24" className="w-[22%] max-w-12 h-auto" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
        <rect x="3" y="5" width="18" height="14" rx="2.5" /><circle cx="9" cy="10" r="1.6" /><path d="M3 16l5-4.5 4 3.5 3-2.5 6 4.5" /><path d="M19 2v5M16.5 4.5h5" />
      </svg>
    </button>
  );

  return (
    <div className={`sheet-backdrop fixed inset-0 z-[3000] flex items-end sm:items-center justify-center bg-navy/45 backdrop-blur-sm ${leaving ? 'is-leaving' : ''}`} onClick={close}>
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="photo-sheet-title"
        className={`w-full sm:max-w-md bg-white rounded-t-3xl sm:rounded-3xl shadow-2xl overflow-hidden sheet-panel ${leaving ? 'is-leaving' : ''}`}
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center gap-3 px-5 pt-4 pb-2">
          <div className="flex-1 min-w-0">
            <h2 id="photo-sheet-title" className="font-serif italic font-bold text-xl text-navy truncate">{charm.displayName}</h2>
            <p className="text-sm font-semibold text-accent-blue">{price.toFixed(2)} AED</p>
          </div>
          <button type="button" onClick={close} disabled={busy} aria-label="Close" className="pop w-10 h-10 rounded-full hover:bg-sky-tint-light flex items-center justify-center text-navy">
            <svg width="18" height="18" viewBox="0 0 24 24" fill="none" aria-hidden><path d="M6 6l12 12M18 6L6 18" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" /></svg>
          </button>
        </div>

        <div className="px-5">
          <div className="rounded-2xl bg-gradient-to-b from-sky-tint-light to-white px-[6%] py-3">
            <div
              ref={stage}
              className={`sheet-charm relative mx-auto w-full touch-none select-none ${src ? 'cursor-grab active:cursor-grabbing' : ''}`}
              style={{
                aspectRatio: `${frame.size[0]} / ${frame.size[1]}`,
                // The locket opens to the left: keep each frame in the middle
                ...(kind === 'locket' ? { translate: `${LOCKET.shift[locketStep]}% 0`, transition: 'translate 0.12s ease-out' } : null),
              }}
              onPointerDown={onPointerDown}
              onPointerMove={onPointerMove}
              onPointerUp={onPointerUp}
              onPointerCancel={onPointerUp}
            >
              {kind === 'frame' ? (
                <>
                  <div style={{ ...windowBox(frame), overflow: 'hidden' }} className="bg-sky-tint">
                    {/* eslint-disable-next-line @next/next/no-img-element -- the customer's photo */}
                    {showPhoto ? <img src={src} alt="Your photo" draggable={false} className="sheet-photo" style={photoStyle(crop)} /> : null}
                  </div>
                  {/* eslint-disable-next-line @next/next/no-img-element -- Supabase picture */}
                  <img src={frame.src} alt="" draggable={false} className="absolute inset-0 w-full h-full pointer-events-none" />
                  {!src && <div style={windowBox(frame)}>{empty}</div>}
                </>
              ) : (
                <>
                  {LOCKET.frames.map((f, i) => (
                    // eslint-disable-next-line @next/next/no-img-element -- Supabase picture
                    <img key={f} src={f} alt={i === 4 ? charm.displayName : ''} draggable={false}
                      className="absolute inset-0 w-full h-full pointer-events-none" style={{ opacity: i === locketStep ? 1 : 0 }} />
                  ))}
                  {showPhoto && (
                    <div style={LOCKET_MASK} className="pointer-events-none">
                      <div style={{ ...windowBox(frame), overflow: 'hidden' }}>
                        {/* eslint-disable-next-line @next/next/no-img-element -- the customer's photo */}
                        <img src={src} alt="Your photo" draggable={false} className="sheet-photo" style={photoStyle(crop)} />
                      </div>
                    </div>
                  )}
                  {!src && locketStep === 4 && <div style={windowBox(frame)}>{empty}</div>}
                </>
              )}
            </div>
          </div>

          <div className="text-center mt-3 min-h-[3.25rem]">
            {src ? (
              <>
                <p className="font-semibold text-navy">Move and zoom your photo</p>
                <p className="text-sm text-muted">Drag it, pinch, or use the slider.</p>
              </>
            ) : (
              <button type="button" onClick={() => input.current?.click()} className="mx-auto block">
                <span className="block font-semibold text-navy">Tap to add photo</span>
                <span className="block text-sm text-muted">
                  {kind === 'locket' ? 'Your picture goes inside the heart.' : 'Your picture goes inside the charm.'}
                </span>
              </button>
            )}
          </div>

          {src && size && (
            <div className="flex items-center gap-3 mt-2">
              <svg viewBox="0 0 24 24" className="w-4 h-4 text-muted" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden><circle cx="11" cy="11" r="7" /><path d="M8 11h6M20 20l-4-4" /></svg>
              <input
                type="range" min={1} max={MAX_ZOOM} step={0.01} value={view.z}
                onChange={e => setView(v => clampView(frame, size, { ...v, z: Number(e.target.value) }))}
                aria-label="Zoom" className="flex-1 accent-navy"
              />
              <svg viewBox="0 0 24 24" className="w-5 h-5 text-muted" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden><circle cx="11" cy="11" r="7" /><path d="M8 11h6M11 8v6M20 20l-4-4" /></svg>
            </div>
          )}

          {error && <p role="alert" className="mt-3 text-sm text-center text-danger">{error}</p>}
        </div>

        <div className="flex gap-2.5 px-5 pt-4 pb-[max(1.25rem,env(safe-area-inset-bottom))]">
          {src && (
            <button type="button" onClick={() => input.current?.click()} disabled={busy}
              className="lift min-h-12 px-5 rounded-full border-2 border-navy/20 bg-white text-navy font-semibold hover:bg-sky-tint-light disabled:opacity-60">
              Change photo
            </button>
          )}
          <button type="button" onClick={src ? add : () => input.current?.click()} disabled={busy}
            className="lift flex-1 min-h-12 px-5 rounded-full bg-navy text-white font-bold hover:bg-pastel-blue hover:text-navy disabled:opacity-60">
            {busy ? 'Uploading your photo…' : src ? 'Add to bracelet' : 'Choose a photo'}
          </button>
        </div>
        <input ref={input} type="file" accept="image/jpeg,image/png,image/webp" className="hidden" onChange={e => { pick(e.target.files?.[0]); e.target.value = ''; }} />
      </div>
    </div>
  );
}
