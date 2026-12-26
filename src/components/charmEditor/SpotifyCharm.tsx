"use client";

import { SPOTIFY_FRAMES, SPOTIFY_LOGO, SPOTIFY_PANEL, SPOTIFY_SIZE, SPOTIFY_TILE_BARS, BAR_W, spotifyMetalOf, type SpotifyBar, type SpotifyPick } from './spotify';

const [W, H] = SPOTIFY_SIZE;
const [L, T, R, B] = SPOTIFY_PANEL;

/** The panel behind the frame's window, in % of the charm. */
export const PANEL_BOX: React.CSSProperties = {
  position: 'absolute',
  left: `${(L / W) * 100}%`,
  top: `${(T / H) * 100}%`,
  width: `${((R - L) / W) * 100}%`,
  height: `${((B - T) / H) * 100}%`,
};

/** The Spotify code: the logo and its 23 bars (each bar can be animated on its own: --i, --s). */
export function SpotifyCode({ bars, className = '' }: { bars: SpotifyBar[]; className?: string }) {
  return (
    <svg viewBox="0 0 400 100" aria-hidden focusable="false" className={`sp-code ${className}`}>
      <g transform="translate(20 20)"><path className="sp-code__logo" d={SPOTIFY_LOGO} /></g>
      {bars.map((b, i) => (
        <rect
          key={i}
          className="sp-code__bar"
          style={{ '--i': i, '--s': (BAR_W / b.h).toFixed(4) } as React.CSSProperties}
          x={b.x} y={b.y} width={b.w} height={b.h} rx={b.w / 2}
        />
      ))}
    </svg>
  );
}

/**
 * A finished Spotify charm: the panel in the song's colour with its code,
 * under the gold or silver frame. As wide as its box; keeps the charm's shape.
 */
export function SpotifyCharmArt({ filename, pick, className = '', style }: {
  filename: string;
  pick: Pick<SpotifyPick, 'colour' | 'ink' | 'bars' | 'song'>;
  className?: string;
  style?: React.CSSProperties;
}) {
  const frame = SPOTIFY_FRAMES[spotifyMetalOf(filename)];
  return (
    <div className={`relative ${className}`} style={{ aspectRatio: `${W} / ${H}`, ...style }}>
      <div className="flex items-center overflow-hidden" style={{ ...PANEL_BOX, background: pick.colour, color: pick.ink }}>
        <SpotifyCode bars={pick.bars} />
      </div>
      {/* eslint-disable-next-line @next/next/no-img-element -- a local picture */}
      <img src={frame.src} alt="" draggable={false} className="absolute left-0 top-0 w-full h-auto max-w-none pointer-events-none select-none" />
    </div>
  );
}

/**
 * The charm in the charm list (as on the main site's tile): a made-up code
 * whose colour drifts through real album covers' colours, its bars rippling.
 * `delay` (seconds) starts each tile at a different colour.
 */
export function SpotifyTile({ filename, delay = 0, className = '' }: { filename: string; delay?: number; className?: string }) {
  const frame = SPOTIFY_FRAMES[spotifyMetalOf(filename)];
  return (
    <div className={`relative ${className}`} style={{ aspectRatio: `${W} / ${H}` }}>
      <div className="sp-tile__panel flex items-center overflow-hidden" style={{ ...PANEL_BOX, animationDelay: `${-delay}s` }}>
        <SpotifyCode bars={SPOTIFY_TILE_BARS} />
      </div>
      {/* eslint-disable-next-line @next/next/no-img-element -- a local picture */}
      <img src={frame.src} alt="" draggable={false} className="absolute left-0 top-0 w-full h-auto max-w-none pointer-events-none select-none" />
    </div>
  );
}
