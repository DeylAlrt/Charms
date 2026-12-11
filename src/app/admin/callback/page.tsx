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
    // Remove the tokens from the address bar and history straight away
    history.replaceState(null, '', window.location.pathname);
    if (params.get('error')) {
      setError(params.get('error_description')?.replace(/\+/g, ' ') || 'That link has expired — please ask for a new one.');
      return;
    }
    fetch('/api/admin/session', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        access_token: params.get('access_token'),
        refresh_token: params.get('refresh_token'),
        expires_in: params.get('expires_in'),
      }),
    })
      .then(res => res.json())
      .then(d => (d.success ? window.location.replace('/admin') : setError(d.error || 'That link did not work — please ask for a new one.')))
      .catch(() => setError('Could not reach the server — please check your connection and press the link again.'));
  }, []);

  return (
    <main className="min-h-dvh grid place-items-center px-4 text-center">
      {error ? (
        <div className="space-y-3">
          <p className="text-danger font-semibold">{error}</p>
          <Link href="/admin" className="underline text-accent-blue">Back to sign in</Link>
        </div>
      ) : (
        <p className="text-muted">Signing you in…</p>
      )}
    </main>
  );
}
