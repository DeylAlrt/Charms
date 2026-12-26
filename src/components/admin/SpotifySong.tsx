"use client";

import { useState } from 'react';
import { SECONDARY } from './adminUi';
import { spotifyCodeUrl, type SpotifyChoice } from '@/lib/spotifyCharm';

/** A song in an order's Spotify charm. `charm` says which charm (and, for a bracelet, its spots). */
export type OrderSong = Pick<SpotifyChoice, 'track' | 'song' | 'artist' | 'colour' | 'ink'> & { charm: string; qty: number; link: string };

const SMALL = 'min-h-9 px-3.5 text-sm';
/** The widest code Spotify makes (2000 × 500 px). */
const HD_WIDTH = 2000;

/**
 * One Spotify charm's song, like a customer photo (CustomerPhoto.tsx): a
 * preview of the code in the charm's colours, "Download HD" (Spotify's code
 * at its largest, as a PNG for printing) and "SVG" (the same code, sharp at
 * any size), plus the song itself and its colour.
 */
export default function SpotifySong({ song: s, fileName }: { song: OrderSong; fileName: string }) {
  const [busy, setBusy] = useState<'png' | 'svg' | null>(null);
  const [error, setError] = useState('');

  // Spotify's pictures are on another site: fetched first, so the browser saves them instead of opening them
  const download = async (format: 'png' | 'svg') => {
    setBusy(format);
    setError('');
    try {
      const res = await fetch(spotifyCodeUrl(s, HD_WIDTH, format));
      if (!res.ok) throw new Error();
      const link = document.createElement('a');
      link.href = URL.createObjectURL(await res.blob());
      link.download = `${fileName}.${format}`;
      link.click();
      setTimeout(() => URL.revokeObjectURL(link.href), 10000);
    } catch {
      setError('Could not get the code from Spotify. Please try again.');
    } finally {
      setBusy(null);
    }
  };

  return (
    <div className="flex flex-wrap items-center gap-3 rounded-xl bg-sky-tint-light/50 p-2.5">
      <div className="h-24 w-48 max-w-full rounded-lg grid place-items-center overflow-hidden" style={{ background: s.colour }}>
        {/* eslint-disable-next-line @next/next/no-img-element -- Spotify's code picture */}
        <img src={spotifyCodeUrl(s)} alt={`Spotify code for ${s.song}`} loading="lazy" className="w-full h-auto" />
      </div>
      <div className="flex-1 min-w-40 space-y-1.5">
        <p className="leading-tight"><b>{s.song}</b> by {s.artist}{s.qty > 1 ? ` (${s.qty} ×)` : ''}</p>
        <p className="text-xs text-muted flex flex-wrap items-center gap-x-1.5">
          <span>{s.charm}</span>
          <span aria-hidden>·</span>
          <span className="inline-flex items-center gap-1 tabular-nums"><span className="w-3 h-3 rounded-full ring-1 ring-navy/20" style={{ background: s.colour }} />{s.colour}</span>
          <span aria-hidden>·</span>
          <span>{HD_WIDTH} × {HD_WIDTH / 4} px</span>
        </p>
        <div className="flex flex-wrap gap-2">
          <button onClick={() => download('png')} disabled={!!busy} className={`${SECONDARY} ${SMALL}`}>{busy === 'png' ? 'Saving…' : 'Download HD'}</button>
          <button onClick={() => download('svg')} disabled={!!busy} className={`${SECONDARY} ${SMALL}`}>{busy === 'svg' ? 'Saving…' : 'SVG'}</button>
          <a href={s.link} target="_blank" rel="noopener noreferrer" className={`${SECONDARY} ${SMALL} inline-flex items-center`}>Open the song</a>
        </div>
        {error && <p role="alert" className="text-xs text-danger">{error}</p>}
      </div>
    </div>
  );
}
