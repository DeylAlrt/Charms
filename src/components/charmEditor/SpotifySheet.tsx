"use client";

import { useEffect, useRef, useState } from 'react';
import { getPrice, type Charm } from '../charmEditorUtils';
import {
  SPOTIFY_DOTS, SPOTIFY_FRAMES, SPOTIFY_SIZE, fetchSpotifySong, readSpotifyLink, spotifyHalves, spotifyMetalOf,
  type SpotifyPick, type SpotifySong,
} from './spotify';
import { PANEL_BOX, SpotifyCode } from './SpotifyCharm';

/**
 * The Spotify charm sheet: the customer pastes a song's Spotify link, the
 * charm fills in with the album cover's colour and the song's real code, they
 * check the song and artist, and add it (it takes two spots on the bracelet).
 *
 * The same window as the main site's (Js_Folder/spotify-charm.js), in the
 * builder's photo charm sheet (PhotoSheet.tsx).
 */

/** The empty charm's window (the photo charm's empty window colour). */
const EMPTY_PANEL = '#dbe8f5';
const EMPTY_INK = '#9fb6d3';

const shake = (el: HTMLElement | null) => el?.animate(
  [{ transform: 'none' }, { transform: 'translateX(-2px)' }, { transform: 'translateX(4px)' }, { transform: 'translateX(-6px)' }, { transform: 'translateX(6px)' }, { transform: 'translateX(-2px)' }, { transform: 'none' }],
  { duration: 420, easing: 'cubic-bezier(0.36, 0.07, 0.19, 0.97)' },
);

/** A step's number, which turns into a tick once it's done (the necklace's steps on the main site). */
function StepMark({ n, done }: { n: number; done: boolean }) {
  return (
    <span aria-hidden className={`sp-step ${done ? 'is-done' : ''}`}>
      {done ? (
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round"><path d="M5 12.5l4.5 4.5L19 7.5" /></svg>
      ) : n}
    </span>
  );
}

export default function SpotifySheet({ charm, onClose, onDone }: {
  /** The Spotify charm being made (null: closed). */
  charm: Charm | null;
  onClose: () => void;
  /** The charm with its song, and its two halves' pictures for the 3D view. */
  onDone: (charm: Charm, pictures: [string, string]) => void;
}) {
  const metal = charm ? spotifyMetalOf(`${charm.displayName ?? ''} ${charm.filename}`) : 'silver';

  const [link, setLink] = useState('');
  const [song, setSong] = useState<SpotifySong | null>(null);
  // The colour under the new one as it pours in (the last song's, or the empty window's)
  const [under, setUnder] = useState(EMPTY_PANEL);
  const [loading, setLoading] = useState(false);
  const [name, setName] = useState('');
  const [artist, setArtist] = useState('');
  const [msg, setMsg] = useState<{ text: string; at: 'link' | 'add' } | null>(null);
  const [busy, setBusy] = useState(false);
  const [shining, setShining] = useState(false);
  const [canPaste, setCanPaste] = useState(false);
  // Sliding away before it closes (then `after` runs: onClose or onDone)
  const [leaving, setLeaving] = useState(false);

  const linkInput = useRef<HTMLInputElement>(null);
  const nameInput = useRef<HTMLInputElement>(null);
  const artistInput = useRef<HTMLInputElement>(null);
  const addButton = useRef<HTMLButtonElement>(null);
  const pasteButton = useRef<HTMLButtonElement>(null);
  // The song being asked for, and which opening of the sheet it belongs to
  const wanted = useRef<string | null>(null);
  const opening = useRef(0);
  const typing = useRef<ReturnType<typeof setTimeout> | null>(null);
  const timers = useRef<ReturnType<typeof setTimeout>[]>([]);
  const wasReady = useRef(false);

  // A fresh sheet for every charm; a light runs across the metal once it has popped in
  useEffect(() => {
    const id = ++opening.current;
    setLink(''); setSong(null); setUnder(EMPTY_PANEL); setLoading(false); setName(''); setArtist('');
    setMsg(null); setBusy(false); setLeaving(false); setShining(false);
    wanted.current = null;
    wasReady.current = false;
    if (!charm) return;
    setCanPaste(!!navigator.clipboard?.readText);
    const all = timers.current;
    all.push(setTimeout(() => { if (opening.current === id) setShining(true); }, 520));
    // Straight into the link box with a mouse; on phones the keyboard would cover the charm
    if (window.matchMedia?.('(hover: hover) and (pointer: fine)').matches) {
      all.push(setTimeout(() => linkInput.current?.focus({ preventScroll: true }), 60));
    }
    return () => {
      opening.current++;
      all.forEach(clearTimeout);
      timers.current = [];
      if (typing.current) clearTimeout(typing.current);
    };
  }, [charm]);

  useEffect(() => {
    if (!charm) return;
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape' && !busy) leave(onClose); };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
    // eslint-disable-next-line react-hooks/exhaustive-deps -- leave() only reads state
  }, [charm, busy, onClose]);

  // Everything in: the button glows once to say it's ready
  const missing = !song ? 'link' : !name.trim() ? 'song' : !artist.trim() ? 'artist' : null;
  useEffect(() => {
    if (!missing && !wasReady.current) {
      addButton.current?.animate(
        [{ transform: 'scale(1)', boxShadow: '0 0 0 0 rgba(167,199,231,0.9)' }, { transform: 'scale(1.03)' }, { transform: 'scale(1)', boxShadow: '0 0 0 12px rgba(167,199,231,0)' }],
        { duration: 700, easing: 'cubic-bezier(0.22, 1, 0.36, 1)' },
      );
    }
    wasReady.current = !missing;
  }, [missing]);

  if (!charm) return null;

  /** Slides the sheet away, then closes it (or adds the charm). */
  function leave(after: () => void) {
    if (leaving) return;
    setLeaving(true);
    setTimeout(after, 260);
  }
  const close = () => { if (!busy) leave(onClose); };

  // Problems with the link show under it; anything else above the button
  const showMsg = (text: string, at: 'link' | 'add', field?: HTMLElement | null) => {
    setMsg(text ? { text, at } : null);
    if (text && field) shake(field);
  };

  const reveal = (found: SpotifySong) => {
    setUnder(song?.colour ?? EMPTY_PANEL);
    setSong(found);
    setName(found.title.slice(0, 80));
    setLoading(false);
  };

  /** Reads the link and asks Spotify for the song. */
  const check = (value = link) => {
    if (typing.current) clearTimeout(typing.current);
    const read = readSpotifyLink(value);
    if (read.empty) { if (msg?.at === 'link') showMsg('', 'link'); return; }
    if (read.error) { wanted.current = null; setLoading(false); showMsg(read.error, 'link', linkInput.current); return; }
    if (msg?.at === 'link') showMsg('', 'link');
    const id = read.id!;
    if (song?.id === id || wanted.current === id) return;
    wanted.current = id;
    setLoading(true);
    const started = Date.now();
    const sheet = opening.current;
    fetchSpotifySong(id).then(found => {
      // Let the "listening" wave play a moment, so the reveal doesn't flash
      timers.current.push(setTimeout(() => {
        if (opening.current !== sheet || wanted.current !== id) return;
        wanted.current = null;
        reveal(found);
      }, Math.max(0, 450 - (Date.now() - started))));
    }).catch((err: Error) => {
      if (opening.current !== sheet || wanted.current !== id) return;
      wanted.current = null;
      setLoading(false);
      showMsg(err?.message === 'missing'
        ? "Spotify couldn't find that song. Please check the link and try again."
        : "Couldn't reach Spotify. Please check your connection and try again.", 'link', linkInput.current);
    });
  };

  const onLinkChange = (value: string) => {
    setLink(value);
    if (typing.current) clearTimeout(typing.current);
    // A pasted link goes straight away; typing waits for a pause
    typing.current = setTimeout(() => check(value), readSpotifyLink(value).id ? 60 : 700);
  };

  // "Paste": fills the box from the clipboard in one tap (phones)
  const paste = async () => {
    try {
      const text = (await navigator.clipboard.readText()).trim();
      setLink(text);
      pasteButton.current?.animate([{ transform: 'scale(1)' }, { transform: 'scale(1.12)' }, { transform: 'scale(1)' }], { duration: 400, easing: 'cubic-bezier(0.22, 1, 0.36, 1)' });
      check(text);
    } catch {
      linkInput.current?.focus();
      showMsg('Press and hold in the box, then choose Paste.', 'link');
    }
  };

  const add = async () => {
    if (busy) return;
    if (!song) {
      const read = readSpotifyLink(link);
      if (read.empty) { linkInput.current?.focus(); return showMsg("Paste your song's Spotify link first.", 'link', linkInput.current); }
      if (wanted.current) return showMsg('One moment, getting your song from Spotify…', 'add');
      return check();
    }
    const songName = name.trim().replace(/\s+/g, ' ');
    const artistName = artist.trim().replace(/\s+/g, ' ');
    if (!songName) { nameInput.current?.focus(); return showMsg('Please type the song name.', 'add', nameInput.current); }
    if (!artistName) { artistInput.current?.focus(); return showMsg("Please type the artist's name.", 'add', artistInput.current); }
    setBusy(true);
    showMsg('', 'add');
    try {
      const pick: SpotifyPick = { track: song.id, song: songName, artist: artistName, colour: song.colour, ink: song.ink, cover: song.cover, bars: song.bars };
      const pictures = await spotifyHalves(metal, pick);
      leave(() => onDone({ ...charm, spotify: pick }, pictures));
    } catch {
      setBusy(false);
      showMsg('Something went wrong. Please try again.', 'add');
    }
  };

  const price = getPrice(charm.filename);
  const frame = SPOTIFY_FRAMES[metal];
  const buttonText = busy ? 'Adding your charm…'
    : missing === 'link' ? 'Add your song link'
    : missing === 'song' ? 'Type the song name'
    : missing === 'artist' ? "Type the artist's name"
    : `Add to bracelet · ${price.toFixed(2)} AED`;
  const inputClass = 'w-full min-w-0 min-h-12 px-3.5 rounded-xl border-2 border-navy bg-white text-base text-navy outline-none transition-colors focus:border-accent-blue placeholder:text-[#9aa9c2]';

  return (
    <div className={`sheet-backdrop fixed inset-0 z-[3000] flex items-end sm:items-center justify-center bg-navy/45 backdrop-blur-sm ${leaving ? 'is-leaving' : ''}`} onClick={close}>
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="spotify-sheet-title"
        className={`sp-sheet w-full sm:max-w-md max-h-[94dvh] flex flex-col bg-white rounded-t-3xl sm:rounded-3xl shadow-2xl overflow-hidden sheet-panel ${leaving ? 'is-leaving' : ''}`}
        style={song ? { '--song': song.colour } as React.CSSProperties : undefined}
        onClick={(e) => e.stopPropagation()}
      >
        <div className="sp-sheet__head flex items-center gap-3 px-5 pt-4 pb-2 flex-shrink-0">
          <div className="flex-1 min-w-0">
            <h2 id="spotify-sheet-title" className="sp-sheet__title font-serif italic font-bold text-xl text-navy truncate">{charm.displayName}</h2>
            <p className="sp-sheet__price text-sm font-semibold text-accent-blue">{price.toFixed(2)} AED</p>
          </div>
          <button type="button" onClick={close} disabled={busy} aria-label="Close" className="pop w-10 h-10 rounded-full hover:bg-sky-tint-light flex items-center justify-center text-navy">
            <svg width="18" height="18" viewBox="0 0 24 24" fill="none" aria-hidden><path d="M6 6l12 12M18 6L6 18" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" /></svg>
          </button>
        </div>

        {/* Phones: one column that scrolls between the title and the button. Computers (900px+):
            the charm and its details on the left, the steps on the right, as on the main site */}
        <div className="sp-sheet__body flex-1 min-h-0 overflow-y-auto overscroll-contain px-5">
          <div className="sp-sheet__media">
          {/* The charm sits on a flat Sky Mist field that takes a soft tint of the song's colour */}
          <div className={`sp-stage-wrap rounded-2xl px-[6%] pt-5 pb-4 ${song ? 'has-song' : ''}`}>
            <div
              className={`sheet-charm sp-stage relative mx-auto w-full select-none ${!song && !loading ? 'is-empty' : ''} ${loading ? 'is-loading' : ''} ${shining ? 'is-shining' : ''}`}
              style={{ aspectRatio: `${SPOTIFY_SIZE[0]} / ${SPOTIFY_SIZE[1]}` }}
            >
              <div
                key={song?.id ?? 'empty'}
                className={`flex items-center overflow-hidden ${song ? 'is-revealing' : ''}`}
                style={{ ...PANEL_BOX, background: song ? under : EMPTY_PANEL, color: song ? song.ink : EMPTY_INK, transition: 'color 0.3s ease' }}
              >
                {/* The new colour pours out from the logo over the old one, then the bars rise */}
                {song && <div className="sp-pour absolute inset-0" style={{ background: song.colour }} />}
                <SpotifyCode bars={song?.bars ?? SPOTIFY_DOTS} className="relative" />
              </div>
              {/* eslint-disable-next-line @next/next/no-img-element -- a local picture */}
              <img src={frame.src} alt={charm.displayName ?? ''} draggable={false} className="absolute left-0 top-0 w-full h-auto max-w-none pointer-events-none" />
              <div aria-hidden className="sp-shine" style={{ WebkitMaskImage: `url('${frame.metal}')`, maskImage: `url('${frame.metal}')` }} />
            </div>
          </div>

          {/* The charm's details, like a product page's: colour, frame, size */}
          <dl className="sp-facts grid gap-1.5 mx-1 mt-3.5 text-sm leading-snug">
            <div className="flex gap-3">
              <dt className="w-[52px] flex-none font-semibold text-navy">Colour</dt>
              <dd key={song?.id ?? 'none'} className={`flex items-center min-w-0 text-muted ${song ? 'sp-slide-in' : ''}`}>
                {song && <span aria-hidden className="sp-swatch flex-none w-3.5 h-3.5 mr-2 rounded-full" style={{ background: song.colour }} />}
                <span className="truncate">{song ? `From the cover of ${song.title}` : "From your song's album cover"}</span>
              </dd>
            </div>
            <div className="flex gap-3">
              <dt className="w-[52px] flex-none font-semibold text-navy">Frame</dt>
              <dd className="text-muted">{metal === 'gold' ? 'Gold' : 'Silver'}</dd>
            </div>
            <div className="flex gap-3">
              <dt className="w-[52px] flex-none font-semibold text-navy">Size</dt>
              <dd className="text-muted">Double charm, takes 2 spots</dd>
            </div>
          </dl>
          </div>

          <div className="sp-sheet__steps">
          <div className="mt-5">
            <h3 className="flex items-center gap-2.5 font-bold text-navy min-w-0">
              <StepMark n={1} done={!!song} />
              <label htmlFor="sp-link" className="cursor-pointer flex-none">Add your song</label>
              {song && <span key={name.trim() || song.title} className="sp-slide-in truncate font-semibold text-accent-blue"><span className="font-normal text-muted">·</span> {name.trim() || song.title}</span>}
            </h3>
            <p className="ml-9 mt-1.5 text-sm leading-relaxed text-muted">In Spotify, open the song, tap Share → Copy link, and paste it here.</p>
            <div className="flex gap-2 mt-3">
              {song && (
                // eslint-disable-next-line @next/next/no-img-element -- the album cover, from Spotify
                <img key={song.id} src={song.cover} alt="" width={48} height={48} className="sp-cover flex-none w-12 h-12 rounded-[10px] object-cover" />
              )}
              <input
                id="sp-link"
                ref={linkInput}
                className={inputClass}
                type="url"
                inputMode="url"
                autoComplete="off"
                autoCapitalize="off"
                spellCheck={false}
                placeholder="Spotify song link"
                value={link}
                onChange={(e) => onLinkChange(e.target.value)}
                onBlur={() => check()}
                onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); check(); } }}
              />
              {canPaste && (
                <button ref={pasteButton} type="button" onClick={paste}
                  className="lift flex-shrink-0 min-h-12 px-5 rounded-full bg-navy text-white text-sm font-bold transition-colors hover:bg-accent-blue active:scale-95">
                  Paste
                </button>
              )}
            </div>
            {msg?.at === 'link' && <p role="alert" key={msg.text} className="sp-msg mt-2 text-sm text-danger">{msg.text}</p>}
          </div>

          {/* Step 2 slides open once the song is in: the song and artist, and Spotify's player */}
          <div className={`sp-more ${song ? 'is-open' : ''}`} aria-hidden={!song}>
            <div className="sp-more__inner">
              <div className="h-0.5 rounded-full bg-[#f4f8fc] mt-6 mb-5" />
              <h3 className="flex items-center gap-2.5 font-bold text-navy min-w-0">
                <StepMark n={2} done={!!song && !missing} />
                <span className="flex-none">Song and artist</span>
                {song && artist.trim() && <span key={artist.trim()} className="sp-slide-in truncate font-semibold text-accent-blue"><span className="font-normal text-muted">·</span> {artist.trim()}</span>}
              </h3>
              <div className="grid grid-cols-2 gap-2.5 mt-3.5">
                <label className="flex flex-col gap-1.5 min-w-0 text-sm font-semibold text-navy">
                  Song
                  <input ref={nameInput} className={inputClass} type="text" maxLength={80} autoComplete="off" tabIndex={song ? 0 : -1}
                    value={name} onChange={(e) => { setName(e.target.value); if (msg?.at === 'add') setMsg(null); }} />
                </label>
                <label className="flex flex-col gap-1.5 min-w-0 text-sm font-semibold text-navy">
                  Artist
                  <input ref={artistInput} className={inputClass} type="text" maxLength={80} autoComplete="off" tabIndex={song ? 0 : -1}
                    value={artist} onChange={(e) => { setArtist(e.target.value); if (msg?.at === 'add') setMsg(null); }} />
                </label>
              </div>
              {song && (
                <iframe
                  key={song.id}
                  title={`Play ${song.title} on Spotify`}
                  src={`https://open.spotify.com/embed/track/${song.id}?utm_source=generator`}
                  height={80}
                  loading="lazy"
                  allow="autoplay; clipboard-write; encrypted-media; fullscreen; picture-in-picture"
                  className="block w-full h-20 mt-3.5 rounded-xl border-0 bg-sky-tint-light"
                />
              )}
            </div>
          </div>
          </div>
        </div>

        <div className="sp-sheet__buy flex-shrink-0 px-5 pt-4 pb-[max(1.25rem,env(safe-area-inset-bottom))]">
          {msg?.at === 'add' && <p role="alert" key={msg.text} className="sp-msg mb-3 text-sm text-center text-danger">{msg.text}</p>}
          <button ref={addButton} type="button" onClick={add} disabled={busy}
            className={`lift w-full min-h-12 px-5 rounded-full font-bold transition-colors disabled:opacity-60 ${missing ? 'bg-[#eaf4ff] text-navy hover:bg-pastel-blue' : 'bg-navy text-white hover:bg-pastel-blue hover:text-navy'}`}>
            {buttonText}
          </button>
        </div>
      </div>
    </div>
  );
}
