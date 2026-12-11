"use client";

import { useEffect, useState } from 'react';
import { api, SECONDARY, chip, setOnSignedOut } from './adminUi';
import AdminSignIn from './AdminSignIn';
import ProductsTab from './ProductsTab';
import OrdersTab from './OrdersTab';
import PromosTab from './PromosTab';

const TABS = [
  { id: 'products', label: 'Products' },
  { id: 'orders', label: 'Orders' },
  { id: 'promos', label: 'Promo codes' },
] as const;
type Tab = typeof TABS[number]['id'];

/** navillera.vercel.app/admin - sign in with an email link, then manage products, orders and promo codes. */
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

  if (checking) return <main className="min-h-dvh bg-white" aria-busy="true" />;
  if (!email) return <AdminSignIn />;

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

