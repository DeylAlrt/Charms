"use client";
/* eslint-disable @next/next/no-img-element -- local previews (blob:) and small Supabase pictures */

import { useEffect, useRef, useState } from 'react';
import { INPUT, LABEL, Note, PRIMARY, SECONDARY, Toggle, api, useCanEdit } from './adminUi';
import { SUPABASE_URL } from '@/lib/supabaseConfig';

/**
 * Customer reviews on the homepage: a short looping clip or a photo, the
 * customer's words, or both, with their name, profile picture and the bracelet
 * they're wearing. Only the shop adds them here (src/lib/adminReviews.ts); the
 * homepage scrolls through the shown ones (NavilleraCharms/Js_Folder/reviews.js).
 */

type Review = {
  id: string;
  name: string;
  quote: string | null;
  video_path: string | null;
  poster_path: string | null;
  photo_path: string | null;
  avatar_path: string | null;
  wearing: string | null;
  is_visible: boolean;
  sort_order: number;
};

const NAME_MAX = 40;          // the same as src/lib/adminReviews.ts
const QUOTE_MAX = 300;
const MAX_MB = 50;            // the "reviews" bucket's limit
const MAX_SECONDS = 60;
const PHOTO_SIDE = 1600;      // photos are made at most this many pixels across
const AVATAR_SIDE = 256;      // profile pictures are made this square
const CUSTOM = 'Customized Bracelet';   // the main site sends this one to the builder

const fileUrl = (path: string) => `${SUPABASE_URL}/storage/v1/object/public/reviews/${path}`;

type NoteState = { text: string; type: 'error' | 'ok' | 'warn' } | null;

/** A video or photo picked for a review (not uploaded yet). */
type Media =
  | { kind: 'video'; file: File; type: string; url: string; poster: Blob | null; seconds: number }
  | { kind: 'photo'; blob: Blob; url: string };
/** A profile picture picked for a review (not uploaded yet). */
type Picture = { blob: Blob; url: string };

/** Windows often gives .mov files no type: work it out from the name. */
function videoType(file: File) {
  if (file.type) return file.type;
  const ext = file.name.split('.').pop()?.toLowerCase();
  return ext === 'mov' ? 'video/quicktime' : ext === 'mp4' || ext === 'm4v' ? 'video/mp4' : ext === 'webm' ? 'video/webm' : '';
}

const isVideo = (file: File) => file.type.startsWith('video/') || /\.(mov|mp4|m4v|webm)$/i.test(file.name);

/**
 * Checks the clip plays here, isn't too long, and takes a still from it
 * (shown on the homepage while the clip loads).
 */
function readClip(url: string): Promise<{ seconds: number; poster: Blob | null }> {
  return new Promise((resolve, reject) => {
    const video = document.createElement('video');
    video.muted = true;
    video.playsInline = true;
    video.preload = 'auto';
    const timer = setTimeout(() => reject(new Error('slow')), 20000);
    const fail = () => { clearTimeout(timer); reject(new Error('unplayable')); };
    video.onerror = fail;
    video.onloadedmetadata = () => {
      if (!video.videoWidth) return fail();
      video.currentTime = Math.min(0.4, (video.duration || 1) / 2);
    };
    video.onseeked = () => {
      clearTimeout(timer);
      const scale = Math.min(1, 720 / Math.max(video.videoWidth, 1));
      const canvas = document.createElement('canvas');
      canvas.width = Math.round(video.videoWidth * scale);
      canvas.height = Math.round(video.videoHeight * scale);
      canvas.getContext('2d')?.drawImage(video, 0, 0, canvas.width, canvas.height);
      canvas.toBlob(blob => resolve({ seconds: video.duration, poster: blob }), 'image/jpeg', 0.82);
    };
    video.src = url;
  });
}

/**
 * Turns a picture into a JPEG: at most `side` pixels across, or, with `square`,
 * cut to a square from its middle. Phone photos come out the right way up.
 */
async function readPicture(file: File, side: number, square = false): Promise<Blob> {
  const image = await createImageBitmap(file, { imageOrientation: 'from-image' });
  const crop = Math.min(image.width, image.height);
  const sw = square ? crop : image.width;
  const sh = square ? crop : image.height;
  const scale = Math.min(1, side / Math.max(sw, sh));
  const canvas = document.createElement('canvas');
  canvas.width = Math.round(sw * scale);
  canvas.height = Math.round(sh * scale);
  const g = canvas.getContext('2d');
  if (!g) throw new Error('no canvas');
  g.fillStyle = '#fff';   // a see-through PNG gets a white ground, not black
  g.fillRect(0, 0, canvas.width, canvas.height);
  g.drawImage(image, (image.width - sw) / 2, (image.height - sh) / 2, sw, sh, 0, 0, canvas.width, canvas.height);
  image.close();
  return new Promise((resolve, reject) => canvas.toBlob(b => (b ? resolve(b) : reject(new Error('no jpeg'))), 'image/jpeg', 0.86));
}

const PICTURE_ERROR = 'This picture can’t be opened here. Please save it as a JPEG or PNG (sending it to yourself on WhatsApp and saving it from there does this).';

/** Uploads a file to a one-time link, telling `onProgress` how far it is (0–1). */
function put(url: string, file: Blob, type: string, onProgress?: (part: number) => void): Promise<boolean> {
  return new Promise(resolve => {
    const xhr = new XMLHttpRequest();
    xhr.open('PUT', url);
    xhr.setRequestHeader('Content-Type', type);
    xhr.upload.onprogress = e => e.lengthComputable && onProgress?.(e.loaded / e.total);
    xhr.onload = () => resolve(xhr.status >= 200 && xhr.status < 300);
    xhr.onerror = () => resolve(false);
    xhr.send(file);
  });
}

const WHAT = { video: 'video', poster: 'video', photo: 'photo', avatar: 'profile picture' } as const;

/** Uploads one of a review's files and gives back where it went. */
async function upload(kind: keyof typeof WHAT, file: Blob, type = 'image/jpeg', onProgress?: (part: number) => void): Promise<string> {
  const link = await api('POST', '/api/admin/reviews/upload', { kind, contentType: type });
  if (!link.success) throw new Error(link.error ?? `Could not upload the ${WHAT[kind]}.`);
  if (!(await put(String(link.uploadUrl), file, type, onProgress))) throw new Error(`The ${WHAT[kind]} did not upload. Please check your connection and try again.`);
  return String(link.path);
}

export default function ReviewsTab() {
  const [reviews, setReviews] = useState<Review[] | null>(null);
  const [bracelets, setBracelets] = useState<string[]>([]);
  const [editing, setEditing] = useState<Review | null>(null);
  const [note, setNote] = useState<NoteState>(null);
  const canEdit = useCanEdit();
  const top = useRef<HTMLDivElement>(null);

  useEffect(() => {
    api('GET', '/api/admin/reviews').then(d => {
      if (d.success) { setReviews(d.reviews as Review[]); setBracelets((d.bracelets as string[]) ?? []); }
      else setNote({ text: d.error ?? 'Could not load the reviews.', type: 'error' });
    });
  }, []);

  const replace = (review: Review) => setReviews(list => list?.map(r => (r.id === review.id ? review : r)) ?? null);

  const setShown = async (review: Review, is_visible: boolean) => {
    const d = await api('PATCH', '/api/admin/reviews', { id: review.id, is_visible });
    if (d.success) { replace(d.review as Review); setNote({ text: `${review.name}’s review is ${is_visible ? 'shown on' : 'hidden from'} the homepage.`, type: 'ok' }); }
    else setNote({ text: d.error ?? 'Could not save.', type: 'error' });
  };

  const move = async (review: Review, direction: 'earlier' | 'later') => {
    const d = await api('PATCH', '/api/admin/reviews', { id: review.id, direction });
    if (d.success) setReviews(d.reviews as Review[]);
    else setNote({ text: d.error ?? 'Could not move it.', type: 'error' });
  };

  const remove = async (review: Review) => {
    if (!confirm(`Remove ${review.name}’s review? It disappears from the homepage, and its video or photo is deleted.`)) return;
    const d = await api('DELETE', '/api/admin/reviews', { id: review.id });
    if (d.success) {
      setReviews(list => list?.filter(r => r.id !== review.id) ?? null);
      if (editing?.id === review.id) setEditing(null);
      setNote({ text: `Removed ${review.name}’s review.`, type: 'ok' });
    } else setNote({ text: d.error ?? 'Could not remove it.', type: 'error' });
  };

  const edit = (review: Review) => {
    setEditing(review);
    setNote(null);
    requestAnimationFrame(() => top.current?.scrollIntoView({ behavior: 'smooth', block: 'start' }));
  };

  const shown = reviews?.filter(r => r.is_visible).length ?? 0;

  return (
    <div className="space-y-4 scroll-mt-24" ref={top}>
      {canEdit && (
        <ReviewForm
          // A fresh form for each review edited
          key={editing?.id ?? 'new'}
          review={editing}
          bracelets={bracelets}
          live={shown > 0}
          onCancel={() => setEditing(null)}
          onSaved={(review, added) => {
            if (added) setReviews(list => [review, ...(list ?? [])]);
            else { replace(review); setEditing(null); }
            setNote({
              text: !added ? `Saved ${review.name}’s review.`
                : review.is_visible ? `Added ${review.name}’s review. It’s first on the homepage.`
                : `Added ${review.name}’s review, hidden for now. Switch it to Shown when you’re ready.`,
              type: 'ok',
            });
          }}
        />
      )}
      <Note note={note} />

      <section className="bg-white rounded-2xl border border-navy/10 shadow-[0_1px_3px_rgba(28,43,75,0.05)] p-4">
        <div className="flex flex-wrap items-baseline justify-between gap-2 mb-4">
          <h2 className="font-bold text-navy">On the homepage</h2>
          {reviews && <p className="text-sm text-muted">{shown} shown{reviews.length > shown ? `, ${reviews.length - shown} hidden` : ''}. They scroll in this order.</p>}
        </div>
        {!reviews ? <p className="text-sm text-muted">Loading…</p>
          : !reviews.length ? <p className="text-sm text-muted">No reviews yet. The homepage hides the section until you add one and switch it to Shown.</p>
          : (<>
            {!shown && <p className="mb-4 rounded-xl bg-cream px-3.5 py-2.5 text-sm text-navy">Nothing is on the homepage yet: the Reviews section appears there once you switch a review to Shown.</p>}
            <ol className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-4">
              {reviews.map((r, i) => (
                <ReviewCard
                  key={r.id} review={r} canEdit={canEdit} editing={editing?.id === r.id}
                  first={i === 0} last={i === reviews.length - 1}
                  onShown={on => setShown(r, on)}
                  onMove={dir => move(r, dir)}
                  onEdit={() => edit(r)}
                  onRemove={() => remove(r)}
                />
              ))}
            </ol>
          </>)}
      </section>
    </div>
  );
}

/**
 * Adding a review, or changing one (`review`): its video or photo, the
 * customer's name, words and profile picture, and the bracelet they're wearing.
 */
function ReviewForm({ review, bracelets, live, onSaved, onCancel }: {
  review: Review | null; bracelets: string[];
  /** Whether any review is on the homepage yet: until then new ones start hidden */
  live: boolean;
  onSaved: (review: Review, added: boolean) => void; onCancel: () => void;
}) {
  const [media, setMedia] = useState<Media | null>(null);           // a new video or photo
  const [dropMedia, setDropMedia] = useState(false);                 // take the saved one away
  const [avatar, setAvatar] = useState<Picture | null>(null);        // a new profile picture
  const [dropAvatar, setDropAvatar] = useState(false);
  const [name, setName] = useState(review?.name ?? '');
  const [quote, setQuote] = useState(review?.quote ?? '');
  const [wearing, setWearing] = useState(review?.wearing ?? '');
  const [showPick, setShowPick] = useState<boolean | null>(null);   // a new one: shown on the homepage? (null: the default)
  const show = showPick ?? live;
  const [progress, setProgress] = useState<number | null>(null);
  const [checking, setChecking] = useState(false);
  const [note, setNote] = useState<NoteState>(null);
  const mediaPicker = useRef<HTMLInputElement>(null);
  const avatarPicker = useRef<HTMLInputElement>(null);
  const ids = review ? `edit-${review.id}` : 'new';

  // Lets go of the previews' memory when they change or the form closes
  useEffect(() => () => { if (media) URL.revokeObjectURL(media.url); }, [media]);
  useEffect(() => () => { if (avatar) URL.revokeObjectURL(avatar.url); }, [avatar]);

  const chooseMedia = async (file: File | undefined) => {
    if (mediaPicker.current) mediaPicker.current.value = '';
    if (!file) return;
    setNote(null);
    setChecking(true);
    try {
      if (isVideo(file)) {
        const type = videoType(file);
        if (!['video/mp4', 'video/webm', 'video/quicktime'].includes(type)) return setNote({ text: 'Please pick an MP4, MOV or WebM video.', type: 'error' });
        if (file.size > MAX_MB * 1024 * 1024) return setNote({ text: `That video is ${(file.size / 1048576).toFixed(0)} MB. Videos can be up to ${MAX_MB} MB: please trim it or send it through WhatsApp first, which makes it smaller.`, type: 'error' });
        const url = URL.createObjectURL(file);
        try {
          const { seconds, poster } = await readClip(url);
          if (seconds > MAX_SECONDS + 0.5) {
            URL.revokeObjectURL(url);
            return setNote({ text: `That video is ${Math.round(seconds)} seconds. Please use a clip of up to ${MAX_SECONDS} seconds (short ones look best on a loop).`, type: 'error' });
          }
          setMedia({ kind: 'video', file, type, url, poster, seconds });
          if (file.size > 15 * 1024 * 1024) setNote({ text: `This video is ${(file.size / 1048576).toFixed(0)} MB. It works, but a smaller one loads faster for customers on phones. Sending it through WhatsApp first shrinks it.`, type: 'warn' });
        } catch {
          URL.revokeObjectURL(url);
          setNote({ text: 'This video can’t be played in this browser, so customers may not see it either. Please save it as MP4 (sending it to yourself on WhatsApp and saving it from there does this).', type: 'error' });
        }
      } else {
        try {
          const blob = await readPicture(file, PHOTO_SIDE);
          setMedia({ kind: 'photo', blob, url: URL.createObjectURL(blob) });
        } catch {
          setNote({ text: PICTURE_ERROR, type: 'error' });
        }
      }
    } finally {
      setChecking(false);
    }
  };

  const chooseAvatar = async (file: File | undefined) => {
    if (avatarPicker.current) avatarPicker.current.value = '';
    if (!file) return;
    setNote(null);
    try {
      const blob = await readPicture(file, AVATAR_SIDE, true);
      setAvatar({ blob, url: URL.createObjectURL(blob) });
      setDropAvatar(false);
    } catch {
      setNote({ text: PICTURE_ERROR, type: 'error' });
    }
  };

  // What the review shows now (if it's being changed and the admin hasn't removed it)
  const saved = review && !dropMedia ? review : null;
  const hasMedia = !!media || !!saved?.video_path || !!saved?.photo_path;
  const avatarUrl = avatar?.url ?? (review?.avatar_path && !dropAvatar ? fileUrl(review.avatar_path) : null);

  const save = async (e: React.FormEvent) => {
    e.preventDefault();
    if (progress !== null) return;
    if (!hasMedia && !quote.trim()) return setNote({ text: 'Please add a video, a photo or the customer’s words.', type: 'error' });
    setNote(null);
    setProgress(0);
    const paths: string[] = [];
    const keep = (path: string) => { paths.push(path); return path; };
    try {
      const body: Record<string, unknown> = { name, quote, wearing };
      if (media?.kind === 'video') {
        body.video_path = keep(await upload('video', media.file, media.type, part => setProgress(part * 0.9)));
        body.poster_path = media.poster ? keep(await upload('poster', media.poster)) : null;
        body.photo_path = null;
      } else if (media?.kind === 'photo') {
        body.photo_path = keep(await upload('photo', media.blob, 'image/jpeg', part => setProgress(part * 0.9)));
        body.video_path = null;
        body.poster_path = null;
      } else if (review && dropMedia) {
        Object.assign(body, { video_path: null, poster_path: null, photo_path: null });
      }
      if (avatar) body.avatar_path = keep(await upload('avatar', avatar.blob));
      else if (review && dropAvatar) body.avatar_path = null;
      setProgress(1);
      const d = review
        ? await api('PATCH', '/api/admin/reviews', { id: review.id, ...body })
        : await api('POST', '/api/admin/reviews', { ...body, is_visible: show });
      if (!d.success) throw new Error(d.error ?? 'Could not save the review.');
      onSaved(d.review as Review, !review);
      if (!review) {
        setMedia(null); setAvatar(null); setName(''); setQuote(''); setWearing(''); setShowPick(null);
      }
    } catch (err) {
      if (paths.length) api('DELETE', '/api/admin/reviews/upload', { paths });
      setNote({ text: err instanceof Error ? err.message : 'Could not save the review.', type: 'error' });
    } finally {
      setProgress(null);
    }
  };

  const busy = progress !== null;
  // A bracelet that's no longer on sale keeps its name here
  const choices = wearing && wearing !== CUSTOM && !bracelets.includes(wearing) ? [wearing, ...bracelets] : bracelets;
  const MEDIA_BUTTON = 'min-h-8 px-3 grid place-items-center rounded-full bg-white/95 text-sm font-semibold text-navy shadow cursor-pointer';

  return (
    <form onSubmit={save} className={`bg-white rounded-2xl p-4 shadow-[0_1px_3px_rgba(28,43,75,0.05)] ${review ? 'border-2 border-accent-blue' : 'border border-navy/10'}`}>
      <h2 className="font-bold text-navy">{review ? `Change ${review.name}’s review` : 'Add a review'}</h2>
      <p className="mt-1 text-sm text-muted">Only post videos, photos and words the customer said you can share.</p>

      <fieldset disabled={busy} className="mt-4 grid gap-4 sm:grid-cols-[180px_1fr]">
        {/* The video or photo, as it'll look on the homepage */}
        <div>
          <span className={LABEL}>Video or photo <span className="font-normal text-muted">(optional)</span></span>
          <input ref={mediaPicker} type="file" accept="video/mp4,video/quicktime,video/webm,.mov,.mp4,.webm,image/*" className="sr-only" id={`${ids}-media`} onChange={e => chooseMedia(e.target.files?.[0])} />
          {hasMedia ? (
            <div className="relative w-[180px] aspect-[9/16] rounded-2xl overflow-hidden bg-navy/5">
              {media?.kind === 'video' ? <video src={media.url} muted loop autoPlay playsInline className="w-full h-full object-cover" />
                : media?.kind === 'photo' ? <img src={media.url} alt="" className="w-full h-full object-cover" />
                : saved?.video_path ? <video src={fileUrl(saved.video_path)} poster={saved.poster_path ? fileUrl(saved.poster_path) : undefined} muted loop autoPlay playsInline className="w-full h-full object-cover" />
                : saved?.photo_path ? <img src={fileUrl(saved.photo_path)} alt="" className="w-full h-full object-cover" />
                : null}
              <div className="absolute top-2 inset-x-2 flex justify-end gap-1.5">
                <label htmlFor={`${ids}-media`} className={MEDIA_BUTTON}>Change</label>
                {/* Takes away a newly picked one first (back to the saved one), then the saved one */}
                <button type="button" onClick={() => (media ? setMedia(null) : setDropMedia(true))} className={MEDIA_BUTTON}>Remove</button>
              </div>
              {media?.kind === 'video' && <span className="absolute bottom-2 left-2 rounded-full bg-navy/80 px-2.5 py-0.5 text-xs font-semibold text-white">{Math.round(media.seconds)}s · {(media.file.size / 1048576).toFixed(1)} MB</span>}
            </div>
          ) : (
            <label htmlFor={`${ids}-media`} className="w-[180px] aspect-[9/16] rounded-2xl border-2 border-dashed border-navy/25 grid place-items-center text-center px-4 cursor-pointer hover:bg-sky-tint-light focus-within:ring-2 focus-within:ring-accent-blue">
              <span className="text-sm font-semibold text-navy">{checking ? 'Checking it…' : <>Choose a video or photo<span className="block mt-1 font-normal text-muted">Videos: MP4 or MOV, up to {MAX_SECONDS}s and {MAX_MB} MB. Upright ones look best.</span></>}</span>
            </label>
          )}
        </div>

        <div className="space-y-3">
          <div className="grid gap-3 sm:grid-cols-[auto_1fr] sm:items-end">
            {/* Profile picture */}
            <div>
              <span className={LABEL}>Profile picture <span className="font-normal text-muted">(optional)</span></span>
              <input ref={avatarPicker} type="file" accept="image/*" className="sr-only" id={`${ids}-avatar`} onChange={e => chooseAvatar(e.target.files?.[0])} />
              <div className="flex items-center gap-1">
                <label htmlFor={`${ids}-avatar`} className="w-11 h-11 shrink-0 rounded-full overflow-hidden grid place-items-center bg-[#fd9ac8] text-navy font-bold cursor-pointer" title="Choose a profile picture">
                  {avatarUrl ? <img src={avatarUrl} alt="" className="w-full h-full object-cover" /> : (name.trim().charAt(0).toUpperCase() || '+')}
                </label>
                <label htmlFor={`${ids}-avatar`} className="min-h-9 px-3 grid place-items-center rounded-full text-sm font-semibold text-navy hover:bg-sky-tint-light cursor-pointer">{avatarUrl ? 'Change' : 'Add'}</label>
                {avatarUrl && <button type="button" onClick={() => { setAvatar(null); if (review) setDropAvatar(true); }} className="min-h-9 px-3 rounded-full text-sm font-semibold text-navy hover:bg-sky-tint-light">Remove</button>}
              </div>
            </div>
            <label className="block">
              <span className={LABEL}>Customer’s name</span>
              <input required value={name} onChange={e => setName(e.target.value)} maxLength={NAME_MAX} className={INPUT} placeholder="Sara M." />
            </label>
          </div>
          <p className="-mt-1 text-xs text-muted">First name and last initial keeps them private. Without a profile picture, the first letter of their name shows.</p>

          <label className="block">
            <span className={LABEL}>What they said <span className="font-normal text-muted">(optional with a video or photo)</span></span>
            <textarea value={quote} onChange={e => setQuote(e.target.value)} maxLength={QUOTE_MAX} rows={3} className={`${INPUT} py-2.5 resize-y`} placeholder="I wear it every day and it still shines!" />
            <span className="mt-1 block text-xs text-muted text-right">{quote.length}/{QUOTE_MAX}</span>
          </label>

          <label className="block">
            <span className={LABEL}>Wearing <span className="font-normal text-muted">(optional)</span></span>
            <select value={wearing} onChange={e => setWearing(e.target.value)} className={INPUT}>
              <option value="">Not shown</option>
              <option value={CUSTOM}>Customized Bracelet (opens the builder)</option>
              {choices.length > 0 && (
                <optgroup label="Pre-made bracelets (opens its size popup)">
                  {choices.map(b => <option key={b} value={b}>{b}{bracelets.includes(b) ? '' : ' (no longer on sale)'}</option>)}
                </optgroup>
              )}
            </select>
          </label>

          {!review && (
            <div>
              <Toggle on={show} onChange={setShowPick} label="Show it on the homepage now" />
              <span className="mt-1 block text-xs text-muted">{show ? 'It goes on the homepage as soon as you add it.' : 'It stays hidden until you switch it to Shown in the list below.'}</span>
            </div>
          )}

          <div className="flex flex-wrap items-center gap-3">
            <button type="submit" disabled={checking} className={PRIMARY}>
              {busy ? (progress! < 1 && media ? `Uploading ${Math.round(progress! * 100)}%…` : 'Saving…') : review ? 'Save changes' : 'Add review'}
            </button>
            {review && <button type="button" onClick={onCancel} className={SECONDARY}>Cancel</button>}
            {busy && media && (
              <span className="h-2 w-40 rounded-full bg-navy/10 overflow-hidden" aria-hidden="true">
                <span className="block h-full bg-accent-blue transition-[width]" style={{ width: `${Math.round(progress! * 100)}%` }} />
              </span>
            )}
          </div>
          <Note note={note} />
        </div>
      </fieldset>
    </form>
  );
}

/** A review in the list: its clip (plays on hover or tap) or photo, who, what they wear, shown/hidden, order, edit, remove. */
function ReviewCard({ review, canEdit, editing, first, last, onShown, onMove, onEdit, onRemove }: {
  review: Review; canEdit: boolean; editing: boolean; first: boolean; last: boolean;
  onShown: (on: boolean) => void; onMove: (dir: 'earlier' | 'later') => void; onEdit: () => void; onRemove: () => void;
}) {
  const video = useRef<HTMLVideoElement>(null);
  const play = () => video.current?.play().catch(() => {});
  const pause = () => video.current?.pause();
  const ARROW = 'w-9 h-9 grid place-items-center rounded-full border-2 border-navy/15 text-navy hover:bg-sky-tint-light disabled:opacity-30';

  return (
    <li className={`flex flex-col ${review.is_visible ? '' : 'opacity-70'}`}>
      <div className={`relative aspect-[9/16] rounded-2xl overflow-hidden bg-[#ffe1e6] ${editing ? 'ring-4 ring-accent-blue' : ''}`}>
        {review.video_path ? (
          <video
            ref={video} src={fileUrl(review.video_path)} poster={review.poster_path ? fileUrl(review.poster_path) : undefined}
            muted loop playsInline preload="metadata" onMouseEnter={play} onMouseLeave={pause}
            onClick={() => (video.current?.paused ? play() : pause())}
            className="w-full h-full object-cover cursor-pointer"
          />
        ) : review.photo_path ? (
          <img src={fileUrl(review.photo_path)} alt="" loading="lazy" className="w-full h-full object-cover" />
        ) : (
          <p className="h-full p-4 grid place-items-center text-center font-serif italic text-navy leading-snug">“{review.quote}”</p>
        )}
        {!review.is_visible && <span className="absolute top-2 left-2 rounded-full bg-navy px-2.5 py-0.5 text-xs font-semibold text-white">Hidden</span>}
        {editing && <span className="absolute top-2 right-2 rounded-full bg-accent-blue px-2.5 py-0.5 text-xs font-semibold text-white">Changing</span>}
      </div>

      <div className="mt-2 flex-1">
        <div className="flex items-center gap-2">
          <span className="w-7 h-7 shrink-0 rounded-full overflow-hidden grid place-items-center bg-[#fd9ac8] text-navy text-xs font-bold" aria-hidden="true">
            {review.avatar_path ? <img src={fileUrl(review.avatar_path)} alt="" loading="lazy" className="w-full h-full object-cover" /> : review.name.charAt(0).toUpperCase()}
          </span>
          <p className="font-semibold text-navy truncate">{review.name}</p>
        </div>
        {review.quote && (review.video_path || review.photo_path) && <p className="mt-1 text-sm text-muted line-clamp-3">“{review.quote}”</p>}
        {review.wearing && <p className="mt-1 text-xs text-navy"><span className="text-muted">Wearing</span> {review.wearing}</p>}
      </div>

      <div className="mt-2 space-y-2">
        <Toggle on={review.is_visible} onChange={onShown} label="Shown" disabled={!canEdit} />
        {canEdit && (
          <div className="flex items-center gap-1.5">
            <button type="button" onClick={() => onMove('earlier')} disabled={first} aria-label={`Move ${review.name}’s review earlier`} title="Earlier" className={ARROW}>←</button>
            <button type="button" onClick={() => onMove('later')} disabled={last} aria-label={`Move ${review.name}’s review later`} title="Later" className={ARROW}>→</button>
            <button type="button" onClick={onEdit} className="ml-auto min-h-9 px-3 rounded-full text-sm font-semibold text-navy hover:bg-sky-tint-light">Edit</button>
            <button type="button" onClick={onRemove} className="min-h-9 px-3 rounded-full text-sm font-semibold text-danger hover:bg-danger/10">Remove</button>
          </div>
        )}
      </div>
    </li>
  );
}
