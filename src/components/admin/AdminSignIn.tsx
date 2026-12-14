"use client";

import { useState } from 'react';
import { PICTURES_URL } from '@/lib/supabaseConfig';
import { api, Note } from './adminUi';

/**
 * The admin sign-in page: the shop's name spelled in its own silver letter
 * links (the bracelet pictures, lined up edge to edge like the builder does),
 * and the email form.
 */

// Each letter's bracelet picture and where the link sits in it (from products.picture -
// copied here so the sign-in page needs no data; old picture files are never removed)
const LETTERS: Record<string, { file: string; w: number; x: number; y: number; lh: number }> = {
  N: { file: 'Letters Silver (14)', w: 218, x: 8, y: 8, lh: 180 },
  A: { file: 'letter_Letters Silver (1)', w: 219, x: 8, y: 8, lh: 181 },
  V: { file: 'Letters Silver (22)', w: 230, x: 14, y: 8, lh: 187 },
  I: { file: 'Letters Silver (9)', w: 234, x: 15, y: 8, lh: 195 },
  L: { file: 'Letters Silver (12)', w: 214, x: 8, y: 8, lh: 178 },
  E: { file: 'Letters Silver (5)', w: 224, x: 10, y: 8, lh: 184 },
  R: { file: 'Letters Silver (18)', w: 216, x: 6, y: 8, lh: 184 },
};
const LINK_W = 200; // the link's width in every bracelet picture
const LINK_H = 182; // the height every letter is shown at, so the row lines up

function LetterBracelet() {
  return (
    <div role="img" aria-label="Navillera" className="flex" style={{ filter: 'drop-shadow(0 10px 16px rgba(5, 14, 32, 0.45))' }}>
      {[...'NAVILLERA'].map((letter, i) => {
        const l = LETTERS[letter];
        return (
          <span
            key={i}
            className="admin-link-in relative block overflow-hidden"
            style={{ width: 'var(--link)', aspectRatio: `${LINK_W} / ${LINK_H}`, animationDelay: `${120 + i * 70}ms` }}
          >
            {/* eslint-disable-next-line @next/next/no-img-element -- a small Supabase picture */}
            <img
              src={`${PICTURES_URL}/strip/Letter%20Links/${encodeURIComponent(l.file)}.webp`}
              alt=""
              draggable={false}
              className="absolute max-w-none select-none"
              style={{
                width: `${(l.w / LINK_W) * 100}%`,
                left: `${(-l.x / LINK_W) * 100}%`,
                top: `${(-(l.y + (l.lh - LINK_H) / 2) / LINK_H) * 100}%`,
              }}
            />
          </span>
        );
      })}
    </div>
  );
}

const FIELD = 'w-full h-12 px-4 rounded-xl border border-navy/20 bg-sky-tint-light/60 text-navy text-base outline-none transition-colors placeholder:text-muted/60 focus:border-accent-blue focus:bg-white focus:ring-4 focus:ring-pastel-blue/40';
const BUTTON = 'lift w-full h-12 rounded-xl bg-navy text-white font-semibold tracking-wide hover:bg-navy-deep disabled:opacity-60 focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-pastel-blue';

export default function AdminSignIn() {
  const [email, setEmail] = useState('');
  const [remember, setRemember] = useState(false);
  const [busy, setBusy] = useState(false);
  const [sent, setSent] = useState(false);
  const [note, setNote] = useState<{ text: string; type: 'error' } | null>(null);

  const send = async (e: React.FormEvent) => {
    e.preventDefault();
    if (busy) return;
    setBusy(true);
    setNote(null);
    const d = await api('POST', '/api/admin/sign-in', { email, remember });
    setBusy(false);
    if (d.success) setSent(true);
    else setNote({ text: d.error ?? 'The link could not be sent. Try again in a minute.', type: 'error' });
  };

  return (
    <main className="min-h-dvh grid lg:grid-cols-[minmax(0,5fr)_minmax(0,6fr)] bg-white">
      {/* The shop's name, in its own letter links */}
      <section
        className="relative bg-navy text-white flex flex-col justify-between gap-10 px-6 py-8 sm:px-10 lg:py-12 overflow-hidden"
        style={{ ['--link' as string]: 'clamp(30px, 8.6vw, 46px)' }}
      >
        <p className="text-xs font-semibold uppercase tracking-[0.22em] text-pastel-blue">Navillera · Shop admin</p>
        <div className="lg:[--link:clamp(40px,4.1vw,64px)]">
          <LetterBracelet />
          <p className="mt-5 max-w-sm text-sm leading-relaxed text-white/70">
            Products, photos, orders and promo codes for navilleracharms.com and the Charm Builder.
          </p>
        </div>
        <p className="hidden lg:block text-xs text-white/40">Only the shop’s admin can sign in.</p>
      </section>

      {/* Sign in */}
      <section className="flex items-center justify-center px-6 py-12 sm:px-10">
        <div className="w-full max-w-[22rem]">
          {sent ? (
            <div className="space-y-5" role="status">
              <span className="grid place-items-center w-12 h-12 rounded-full bg-pink-soft text-navy" aria-hidden>
                <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
                  <rect x="3" y="5" width="18" height="14" rx="2.5" /><path d="m3.5 6.5 8.5 6 8.5-6" />
                </svg>
              </span>
              <div className="space-y-2">
                <h1 className="font-serif text-3xl text-navy">Check your inbox</h1>
                <p className="text-navy/80 leading-relaxed">
                  If <span className="font-semibold text-navy break-all">{email}</span> can use the admin panel, a sign-in link is on its way.
                  Open the newest email titled “Reset password” and press the link.
                </p>
              </div>
              <p className="text-sm text-muted leading-relaxed">
                The link works once and expires in an hour. Each new link replaces the one before. Nothing arrived after a few minutes? Check your spam folder.
              </p>
              <button onClick={() => setSent(false)} className="text-sm font-semibold text-accent-blue underline underline-offset-4 hover:text-navy">
                Use a different email
              </button>
            </div>
          ) : (
            <form onSubmit={send} className="space-y-6">
              <div className="space-y-2">
                <h1 className="font-serif text-3xl sm:text-4xl text-navy">Sign in</h1>
                <p className="text-navy/70 leading-relaxed">Enter your admin email and we’ll send you a sign-in link.</p>
              </div>
              <label className="block space-y-1.5">
                <span className="block text-sm font-medium text-navy">Email</span>
                <input type="email" required autoComplete="email" autoFocus value={email} onChange={e => setEmail(e.target.value)} className={FIELD} />
              </label>
              <label className="flex items-start gap-3 cursor-pointer select-none">
                <input
                  type="checkbox" checked={remember} onChange={e => setRemember(e.target.checked)}
                  className="mt-0.5 w-5 h-5 shrink-0 rounded accent-navy cursor-pointer"
                />
                <span className="leading-snug">
                  <span className="block text-sm font-medium text-navy">Remember me on this device</span>
                  <span className="block text-xs text-muted">Stay signed in for 30 days. Open the email’s link on this device. Leave it off on a shared computer.</span>
                </span>
              </label>
              <button disabled={busy} className={BUTTON}>{busy ? 'Sending…' : 'Email me a sign-in link'}</button>
              <Note note={note} />
              <p className="flex gap-2.5 pt-5 border-t border-navy/10 text-xs leading-relaxed text-muted">
                <svg className="shrink-0 mt-px" width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
                  <rect x="4" y="10" width="16" height="11" rx="2" /><path d="M8 10V7a4 4 0 0 1 8 0v3" />
                </svg>
                Only admin users get a link. Each link works once, for an hour.
              </p>
            </form>
          )}
        </div>
      </section>
    </main>
  );
}
