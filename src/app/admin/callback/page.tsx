"use client";

import { useEffect, useState } from 'react';
import Link from 'next/link';

/**
 * Where the admin sign-in link lands. Supabase puts the session after the "#"
 * (which never reaches a server), so this page hands it to /api/admin/session.
 */
export default function AdminCallback() {
  const [error, setError] = useState('');

  useEffect(() => {
    const params = new URLSearchParams(window.location.hash.slice(1));
    const state = new URLSearchParams(window.location.search).get('state');
    // Remove the tokens from the address bar and history straight away
    history.replaceState(null, '', window.location.pathname);
    if (params.get('error') || !state || !params.get('access_token')) {
      setError('That link has expired or was already used — please ask for a new one.');
      return;
    }
    fetch('/api/admin/session', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ state, access_token: params.get('access_token') }),
    })
      .then(res => res.json())
      .then(d => (d.success ? window.location.replace('/admin') : setError(d.error || 'That link did not work — please ask for a new one.')))
      .catch(() => setError('Could not reach the server — please check your connection and press the link again.'));
  }, []);

  return (
    <main className="min-h-dvh grid place-items-center bg-navy px-6 text-center text-white">
      <div className="max-w-sm space-y-4">
        <p className="text-xs font-semibold uppercase tracking-[0.22em] text-pastel-blue">Navillera · Shop admin</p>
        {error ? (
          <>
            <h1 className="font-serif text-3xl">This link didn’t work</h1>
            <p className="text-white/75 leading-relaxed" role="alert">{error}</p>
            <Link href="/admin" className="inline-block mt-2 font-semibold text-pastel-blue underline underline-offset-4 hover:text-white">Ask for a new link</Link>
          </>
        ) : (
          <h1 className="font-serif text-3xl" role="status">Signing you in…</h1>
        )}
      </div>
    </main>
  );
}
