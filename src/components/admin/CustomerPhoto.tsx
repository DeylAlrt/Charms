"use client";

import { useEffect, useRef, useState } from 'react';
import { api, SECONDARY } from './adminUi';

/** A customer's photo in an order: the original's path and the part of it that shows (fractions). */
export type OrderPhoto = { path: string; crop: { x: number; y: number; w: number; h: number }; name?: string };

const SMALL = 'min-h-9 px-3.5 text-sm';

/**
 * One customer photo: a preview of what goes in the charm, "Download HD" (that
 * part of the original at full resolution, as a JPG for printing) and "Original"
 * (the photo exactly as the customer uploaded it).
 */
export default function CustomerPhoto({ photo, fileName }: { photo: OrderPhoto; fileName: string }) {
  const [url, setUrl] = useState<string | null>(null);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [size, setSize] = useState<[number, number] | null>(null);
  const image = useRef<HTMLImageElement | null>(null);
  const preview = useRef<HTMLCanvasElement>(null);

  // A link to the photo (good for an hour), then the photo itself for the preview
  useEffect(() => {
    let gone = false;
    api('GET', `/api/admin/photo?path=${encodeURIComponent(photo.path)}`).then(d => {
      if (gone) return;
      if (!d.success) return setError(d.error ?? 'Could not load the photo.');
      const link = d.url as string;
      const img = new Image();
      img.crossOrigin = 'anonymous';
      img.onload = () => {
        if (gone) return;
        image.current = img;
        setSize([img.naturalWidth, img.naturalHeight]);
        setUrl(link);
      };
      img.onerror = () => !gone && setError('Could not load the photo.');
      img.src = link;
    });
    return () => { gone = true; };
  }, [photo.path]);

  /** The crop in the original's pixels. */
  const area = () => {
    const img = image.current!;
    const W = img.naturalWidth, H = img.naturalHeight, c = photo.crop;
    const x = Math.round(c.x * W), y = Math.round(c.y * H);
    return { x, y, w: Math.max(1, Math.min(W - x, Math.round(c.w * W))), h: Math.max(1, Math.min(H - y, Math.round(c.h * H))) };
  };

  useEffect(() => {
    const canvas = preview.current;
    if (!url || !canvas || !image.current) return;
    const a = area();
    canvas.height = 96;
    canvas.width = Math.round((96 * a.w) / a.h);
    canvas.getContext('2d')!.drawImage(image.current, a.x, a.y, a.w, a.h, 0, 0, canvas.width, canvas.height);
    // eslint-disable-next-line react-hooks/exhaustive-deps -- drawn once the photo is in
  }, [url]);

  const downloadHd = () => {
    if (!image.current) return;
    setBusy(true);
    const a = area();
    const canvas = document.createElement('canvas');
    canvas.width = a.w;
    canvas.height = a.h;
    const ctx = canvas.getContext('2d')!;
    ctx.imageSmoothingQuality = 'high';
    ctx.drawImage(image.current, a.x, a.y, a.w, a.h, 0, 0, a.w, a.h);
    canvas.toBlob(blob => {
      setBusy(false);
      if (!blob) return setError('Could not make the HD photo.');
      const link = document.createElement('a');
      link.href = URL.createObjectURL(blob);
      link.download = `${fileName}.jpg`;
      link.click();
      setTimeout(() => URL.revokeObjectURL(link.href), 10000);
    }, 'image/jpeg', 0.97);
  };

  const hd = size && image.current ? area() : null;
  const ext = photo.path.split('.').pop();

  return (
    <div className="flex flex-wrap items-center gap-3 rounded-xl bg-sky-tint-light/50 p-2.5">
      <div className="h-24 min-w-24 rounded-lg bg-white grid place-items-center overflow-hidden">
        {error ? <span className="px-2 text-xs text-danger">{error}</span>
          : url ? <canvas ref={preview} className="h-24 w-auto" aria-label={`Customer photo: ${photo.name ?? ''}`} />
          : <span className="text-xs text-muted">Loading…</span>}
      </div>
      <div className="flex-1 min-w-40 space-y-1.5">
        {photo.name && <p className="font-semibold leading-tight">{photo.name}</p>}
        {hd && <p className="text-xs text-muted">{hd.w} × {hd.h} px (the part in the charm)</p>}
        <div className="flex flex-wrap gap-2">
          <button onClick={downloadHd} disabled={!url || busy} className={`${SECONDARY} ${SMALL}`}>{busy ? 'Saving…' : 'Download HD'}</button>
          {url && <a href={`${url}&download=${encodeURIComponent(`${fileName}-original.${ext}`)}`} className={`${SECONDARY} ${SMALL} inline-flex items-center`}>Original</a>}
        </div>
      </div>
    </div>
  );
}
