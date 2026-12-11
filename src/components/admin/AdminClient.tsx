"use client";

import { useEffect, useState } from 'react';
import { api, INPUT, Note, PRIMARY, SECONDARY, chip, setOnSignedOut } from './adminUi';
import ProductsTab from './ProductsTab';
import OrdersTab from './OrdersTab';
import PromosTab from './PromosTab';

const TABS = [
  { id: 'products', label: 'Products' },
  { id: 'orders', label: 'Orders' },
  { id: 'promos', label: 'Promo codes' },
] as const;
type Tab = typeof TABS[number]['id'];

/** navillera.vercel.app/admin — sign in with an email link, then manage products, orders and promo codes. */
export default function AdminClient() {
  const [email, setEmail] = useState<string | null>(null);
  const [checking, setChecking] = useState(true);
  const [tab, setTab] = useState<Tab>('products');

  useEffect(() => {
    setOnSignedOut(() => setEmail(null));
    api('GET', '/api/admin/session').then(d => {
      setEmail(d.signedIn ? String(d.email) : null);
      setChecking(false);
    });
  }, []);

  const signOut = async () => {
    await api('POST', '/api/admin/sign-out');
    setEmail(null);
  };

  if (checking) return <main className="min-h-dvh grid place-items-center text-muted">Loading…</main>;
  if (!email) return <SignIn />;

  return (
    <main className="min-h-dvh bg-sky-tint-light/60">
      <header className="sticky top-0 z-30 bg-white/95 backdrop-blur border-b border-navy/10">
        <div className="max-w-6xl mx-auto px-4 py-3 flex flex-wrap items-center gap-3">
          <h1 className="text-xl font-bold text-navy mr-auto">Navillera admin</h1>
          <span className="text-sm text-muted hidden sm:inline">{email}</span>
          <button onClick={signOut} className={`${SECONDARY} !min-h-9 !px-4 text-sm`}>Sign out</button>
        </div>
        <nav className="max-w-6xl mx-auto px-4 pb-3 flex gap-2" aria-label="Admin sections">
          {TABS.map(t => (
            <button key={t.id} onClick={() => setTab(t.id)} aria-current={tab === t.id ? 'page' : undefined} className={chip(tab === t.id)}>{t.label}</button>
          ))}
        </nav>
      </header>
      <div className="max-w-6xl mx-auto px-4 py-5">
        {tab === 'products' && <ProductsTab />}
        {tab === 'orders' && <OrdersTab />}
        {tab === 'promos' && <PromosTab />}
      </div>
    </main>
  );
}

function SignIn() {
  const [email, setEmail] = useState('');
  const [busy, setBusy] = useState(false);
  const [sent, setSent] = useState(false);
  const [note, setNote] = useState<{ text: string; type: 'error' | 'ok' } | null>(null);

  const send = async (e: React.FormEvent) => {
    e.preventDefault();
    if (busy) return;
    setBusy(true);
    setNote(null);
    const d = await api('POST', '/api/admin/sign-in', { email });
    setBusy(false);
    if (d.success) setSent(true);
    else setNote({ text: d.error ?? 'Something went wrong — please try again.', type: 'error' });
  };

  return (
    <main className="min-h-dvh grid place-items-center bg-sky-tint-light/60 px-4">
      <div className="w-full max-w-sm bg-white rounded-3xl shadow-sm border border-navy/10 p-6 space-y-4">
        <h1 className="text-2xl font-bold text-navy">Navillera admin</h1>
        {sent ? (
          <>
            <p className="text-navy">If <b>{email}</b> is an admin email, a sign-in link is on its way.</p>
            <p className="text-sm text-muted">Open the email and press the link — this page signs you in. The link works once and expires in an hour. Check spam if it doesn’t arrive.</p>
            <button onClick={() => setSent(false)} className={SECONDARY}>Use another email</button>
          </>
        ) : (
          <form onSubmit={send} className="space-y-3">
            <label className="block">
              <span className="block text-sm font-semibold text-navy mb-1">Email</span>
              <input type="email" required autoComplete="email" value={email} onChange={e => setEmail(e.target.value)} className={INPUT} />
            </label>
            <button disabled={busy} className={`${PRIMARY} w-full`}>{busy ? 'Sending…' : 'Email me a sign-in link'}</button>
            <Note note={note} />
          </form>
        )}
      </div>
    </main>
  );
}
