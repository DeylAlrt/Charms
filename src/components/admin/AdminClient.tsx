"use client";

import { useEffect, useState } from 'react';
import { api, setOnSignedOut } from './adminUi';
import AdminSignIn from './AdminSignIn';
import ProductsTab from './ProductsTab';
import OrdersTab from './OrdersTab';
import PromosTab from './PromosTab';

const TABS = [
  { id: 'products', label: 'Products', blurb: 'Add, price and hide the products on both sites.', icon: 'box' },
  { id: 'orders', label: 'Orders', blurb: 'The latest orders from both sites, and their status.', icon: 'bag' },
  { id: 'promos', label: 'Promo codes', blurb: 'Discount codes, their minimum spend, limits and end dates.', icon: 'tag' },
] as const;
type Tab = typeof TABS[number]['id'];

const ICONS: Record<string, React.ReactNode> = {
  box: <><path d="M21 8 12 3 3 8v8l9 5 9-5V8Z" /><path d="m3 8 9 5 9-5M12 13v8" /></>,
  bag: <><path d="M6 7h12l1 13H5L6 7Z" /><path d="M9 10V6a3 3 0 0 1 6 0v4" /></>,
  tag: <><path d="M3 12V4a1 1 0 0 1 1-1h8l9 9-9 9-9-9Z" /><circle cx="8" cy="8" r="1.5" /></>,
  out: <><path d="M15 4h4a1 1 0 0 1 1 1v14a1 1 0 0 1-1 1h-4" /><path d="M10 17l-5-5 5-5M5 12h11" /></>,
  menu: <path d="M4 7h16M4 12h16M4 17h16" />,
  close: <path d="M6 6l12 12M18 6 6 18" />,
};

function Icon({ name, className = 'w-[18px] h-[18px]' }: { name: string; className?: string }) {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.8} strokeLinecap="round" strokeLinejoin="round" className={className} aria-hidden="true">
      {ICONS[name]}
    </svg>
  );
}

/** "maria.s@example.com" → "MS" */
const initialsOf = (email: string) => {
  const parts = email.split('@')[0].split(/[._-]+/).filter(Boolean);
  return ((parts[0]?.[0] ?? '') + (parts[1]?.[0] ?? parts[0]?.[1] ?? '')).toUpperCase() || 'A';
};

/** navillera.vercel.app/admin - sign in with an email link, then manage products, orders and promo codes. */
export default function AdminClient() {
  const [email, setEmail] = useState<string | null>(null);
  const [checking, setChecking] = useState(true);
  const [tab, setTab] = useState<Tab>('products');
  const [menuOpen, setMenuOpen] = useState(false);

  useEffect(() => {
    setOnSignedOut(() => setEmail(null));
    api('GET', '/api/admin/session').then(d => {
      setEmail(d.signedIn ? String(d.email) : null);
      setChecking(false);
    });
  }, []);

  // Phones: Escape closes the menu
  useEffect(() => {
    if (!menuOpen) return;
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && setMenuOpen(false);
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [menuOpen]);

  const signOut = async () => {
    await api('POST', '/api/admin/sign-out');
    setEmail(null);
  };

  if (checking) return <main className="min-h-dvh bg-white" aria-busy="true" />;
  if (!email) return <AdminSignIn />;

  const current = TABS.find(t => t.id === tab)!;
  const initials = initialsOf(email);

  return (
    <div className="min-h-dvh bg-[#f5f8fc] lg:pl-64">
      {/* Phones: the sidebar slides in over a dimmed page */}
      {menuOpen && <button aria-label="Close menu" onClick={() => setMenuOpen(false)} className="fixed inset-0 z-40 bg-navy-deep/50 lg:hidden" />}

      <aside
        className={`fixed inset-y-0 left-0 z-50 w-64 flex flex-col bg-navy text-white transition-transform duration-200 lg:translate-x-0 ${menuOpen ? 'translate-x-0' : '-translate-x-full'}`}
        aria-label="Admin menu"
      >
        <div className="h-16 px-5 flex items-center gap-3 border-b border-white/10">
          {/* eslint-disable-next-line @next/next/no-img-element -- the site icon, already small */}
          <img src="/icon.png" alt="" className="w-9 h-9 rounded-lg bg-white object-cover" />
          <div className="leading-tight mr-auto">
            <p className="font-bold">Navillera</p>
            <p className="text-[10px] font-semibold uppercase tracking-[0.2em] text-pastel-blue/80">Shop admin</p>
          </div>
          <button onClick={() => setMenuOpen(false)} aria-label="Close menu" className="lg:hidden w-9 h-9 grid place-items-center rounded-lg text-white/70 hover:bg-white/10 hover:text-white">
            <Icon name="close" />
          </button>
        </div>

        <nav className="flex-1 overflow-y-auto px-3 py-5" aria-label="Admin sections">
          <p className="px-3 pb-2 text-[10px] font-semibold uppercase tracking-[0.2em] text-white/40">Manage</p>
          <ul className="space-y-1">
            {TABS.map(t => {
              const on = tab === t.id;
              return (
                <li key={t.id}>
                  <button
                    onClick={() => { setTab(t.id); setMenuOpen(false); }}
                    aria-current={on ? 'page' : undefined}
                    className={`w-full min-h-10 px-3 rounded-lg flex items-center gap-3 text-sm font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-pastel-blue ${on ? 'bg-white/10 text-white' : 'text-white/65 hover:bg-white/5 hover:text-white'}`}
                  >
                    <span className={on ? 'text-pastel-blue' : ''}><Icon name={t.icon} /></span>
                    {t.label}
                  </button>
                </li>
              );
            })}
          </ul>
        </nav>

        <div className="px-4 py-4 border-t border-white/10 flex items-center gap-3">
          <span className="w-9 h-9 shrink-0 grid place-items-center rounded-full bg-accent-blue text-xs font-bold">{initials}</span>
          <div className="min-w-0 flex-1 leading-tight">
            <p className="text-sm font-semibold truncate" title={email}>{email}</p>
            <p className="text-xs text-white/50">Admin</p>
          </div>
          <button onClick={signOut} aria-label="Sign out" title="Sign out" className="w-9 h-9 shrink-0 grid place-items-center rounded-lg text-white/65 hover:bg-white/10 hover:text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-pastel-blue">
            <Icon name="out" />
          </button>
        </div>
      </aside>

      <header className="sticky top-0 z-30 h-16 bg-white/95 backdrop-blur border-b border-navy/10 px-4 sm:px-6 flex items-center gap-3">
        <button onClick={() => setMenuOpen(true)} aria-label="Open menu" className="lg:hidden w-10 h-10 -ml-2 grid place-items-center rounded-lg text-navy hover:bg-sky-tint-light">
          <Icon name="menu" className="w-5 h-5" />
        </button>
        <p className="text-sm text-muted">
          <span className="hidden sm:inline">Admin <span className="mx-1.5 text-navy/25">/</span></span>
          <span className="font-semibold text-navy">{current.label}</span>
        </p>
        <span className="ml-auto w-9 h-9 grid place-items-center rounded-full bg-sky-tint text-navy text-xs font-bold" title={email} aria-hidden="true">{initials}</span>
      </header>

      <main className="max-w-6xl mx-auto px-4 sm:px-6 py-6 sm:py-8">
        <div className="mb-6">
          <h1 className="text-2xl sm:text-[28px] font-bold text-navy tracking-tight">{current.label}</h1>
          <p className="mt-1 text-sm text-muted">{current.blurb}</p>
        </div>
        {tab === 'products' && <ProductsTab />}
        {tab === 'orders' && <OrdersTab />}
        {tab === 'promos' && <PromosTab />}
      </main>
    </div>
  );
}
