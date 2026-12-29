"use client";

import { useEffect, useRef, useState } from 'react';
import { ACCESS_LABEL, MeContext, api, initialsOf, setOnSignedOut, type Me } from './adminUi';
import AdminSignIn from './AdminSignIn';
import { ConfirmHost } from './ConfirmBox';
import ProductsTab from './ProductsTab';
import OrdersTab from './OrdersTab';
import PromosTab from './PromosTab';
import PopupsTab from './PopupsTab';
import ReviewsTab from './ReviewsTab';
import UsersTab from './UsersTab';

const TABS = [
  { id: 'products', label: 'Products', icon: 'box' },
  { id: 'orders', label: 'Orders', icon: 'bag' },
  { id: 'promos', label: 'Promo codes', icon: 'tag' },
  { id: 'popups', label: 'Pop-ups', icon: 'calendar' },
  { id: 'reviews', label: 'Reviews', icon: 'star' },
  { id: 'users', label: 'Users', icon: 'users' },
] as const;
type Tab = typeof TABS[number]['id'];

const ICONS: Record<string, React.ReactNode> = {
  box: <><path d="M21 8 12 3 3 8v8l9 5 9-5V8Z" /><path d="m3 8 9 5 9-5M12 13v8" /></>,
  bag: <><path d="M6 7h12l1 13H5L6 7Z" /><path d="M9 10V6a3 3 0 0 1 6 0v4" /></>,
  tag: <><path d="M3 12V4a1 1 0 0 1 1-1h8l9 9-9 9-9-9Z" /><circle cx="8" cy="8" r="1.5" /></>,
  star: <path d="m12 3.5 2.6 5.3 5.9.9-4.3 4.1 1 5.8-5.2-2.7-5.2 2.7 1-5.8-4.3-4.1 5.9-.9L12 3.5Z" />,
  calendar: <><rect x="3.5" y="5" width="17" height="15.5" rx="2.5" /><path d="M3.5 10h17M8 3v4M16 3v4" /></>,
  users: <><circle cx="9" cy="8" r="3.5" /><path d="M2.5 20a6.5 6.5 0 0 1 13 0M16 4.5a3.5 3.5 0 0 1 0 7M18 14.5a6.5 6.5 0 0 1 3.5 5.5" /></>,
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

/** How many orders are to confirm: counted on sign-in, every 2 minutes, when the tab comes back, and after changes. */
function useToConfirm(signedIn: boolean) {
  const [count, setCount] = useState(0);
  useEffect(() => {
    if (!signedIn) return;
    const load = () => api('GET', '/api/admin/orders?count=1').then(d => { if (typeof d.toConfirm === 'number') setCount(d.toConfirm); });
    const onShow = () => document.visibilityState === 'visible' && load();
    load();
    const timer = setInterval(onShow, 120_000);
    window.addEventListener('admin-orders-changed', load);
    document.addEventListener('visibilitychange', onShow);
    return () => { clearInterval(timer); window.removeEventListener('admin-orders-changed', load); document.removeEventListener('visibilitychange', onShow); };
  }, [signedIn]);
  return count;
}

/** builder.navilleracharms.com/admin - sign in with an email link, then manage products, orders and promo codes. */
export default function AdminClient() {
  const [me, setMe] = useState<Me | null>(null);
  const [checking, setChecking] = useState(true);
  const [tab, setTab] = useState<Tab>('products');
  const [menuOpen, setMenuOpen] = useState(false);
  const toConfirm = useToConfirm(!!me);

  useEffect(() => {
    setOnSignedOut(() => setMe(null));
    api('GET', '/api/admin/session').then(d => {
      setMe(d.signedIn ? { email: String(d.email), name: (d.name as string | null) ?? null, access: d.access as Me['access'] } : null);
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
    setMe(null);
  };

  if (checking) return <main className="min-h-dvh bg-white" aria-busy="true" />;
  if (!me) return <AdminSignIn />;

  const tabs = TABS.filter(t => t.id !== 'users' || me.access === 'owner');
  const current = tabs.find(t => t.id === tab) ?? tabs[0];
  const initials = initialsOf(me.name, me.email);
  const shown = me.name || me.email;
  const go = (id: Tab) => { setTab(id); setMenuOpen(false); };

  return (
    <MeContext.Provider value={me}>
      <ConfirmHost />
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
            <p className="text-xs text-pastel-blue/80">Shop admin</p>
          </div>
          <button onClick={() => setMenuOpen(false)} aria-label="Close menu" className="lg:hidden w-9 h-9 grid place-items-center rounded-lg text-white/70 hover:bg-white/10 hover:text-white">
            <Icon name="close" />
          </button>
        </div>

        <nav className="flex-1 overflow-y-auto px-3 py-5" aria-label="Admin sections">
          <ul className="space-y-1">
            {tabs.map(t => {
              const on = current.id === t.id;
              return (
                <li key={t.id}>
                  <button
                    onClick={() => go(t.id)}
                    aria-current={on ? 'page' : undefined}
                    className={`w-full min-h-10 px-3 rounded-lg flex items-center gap-3 text-sm font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-pastel-blue ${on ? 'bg-white/10 text-white' : 'text-white/65 hover:bg-white/5 hover:text-white'}`}
                  >
                    <span className={on ? 'text-pastel-blue' : ''}><Icon name={t.icon} /></span>
                    {t.label}
                    {t.id === 'orders' && toConfirm > 0 && (
                      <span key={toConfirm} className="admin-count ml-auto min-w-6 h-6 px-1.5 grid place-items-center rounded-full bg-pastel-blue text-navy text-xs font-bold tabular-nums" aria-label={`${toConfirm} to confirm`}>
                        {toConfirm}
                      </span>
                    )}
                  </button>
                </li>
              );
            })}
          </ul>
        </nav>

        <div className="px-4 py-4 border-t border-white/10 flex items-center gap-3">
          <span className="w-9 h-9 shrink-0 grid place-items-center rounded-full bg-accent-blue text-xs font-bold">{initials}</span>
          <div className="min-w-0 flex-1 leading-tight">
            <p className="text-sm font-semibold truncate" title={me.email}>{shown}</p>
            <p className="text-xs text-white/50">{ACCESS_LABEL[me.access]}</p>
          </div>
          <button onClick={signOut} aria-label="Sign out" title="Sign out" className="w-9 h-9 shrink-0 grid place-items-center rounded-lg text-white/65 hover:bg-white/10 hover:text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-pastel-blue">
            <Icon name="out" />
          </button>
        </div>
      </aside>

      <header className="sticky top-0 z-30 h-16 bg-white/95 backdrop-blur border-b border-navy/10 px-4 sm:px-6 flex items-center gap-3">
        <button onClick={() => setMenuOpen(true)} aria-label={toConfirm > 0 ? `Open menu (${toConfirm} orders to confirm)` : 'Open menu'} className="relative lg:hidden w-10 h-10 -ml-2 grid place-items-center rounded-lg text-navy hover:bg-sky-tint-light">
          <Icon name="menu" className="w-5 h-5" />
          {toConfirm > 0 && <span key={toConfirm} className="admin-count absolute top-1.5 right-1.5 w-2.5 h-2.5 rounded-full bg-accent-blue ring-2 ring-white" aria-hidden="true" />}
        </button>
        <p className="text-sm text-muted">
          <span className="hidden sm:inline">Admin <span className="mx-1.5 text-navy/25">/</span></span>
          <span className="font-semibold text-navy">{current.label}</span>
        </p>
        <UserMenu me={me} initials={initials} onUsers={() => go('users')} onSignOut={signOut} />
      </header>

      <main className="max-w-6xl mx-auto px-4 sm:px-6 py-6 sm:py-8">
        <div className="mb-6">
          <h1 className="text-2xl sm:text-[28px] font-bold text-navy tracking-tight">{current.label}</h1>
          {me.access === 'view' && <p className="mt-3 inline-block rounded-xl bg-cream px-3.5 py-2 text-sm font-medium text-navy">You can view everything here, but not change it. Ask the owner if you need edit access.</p>}
        </div>
        {current.id === 'products' && <ProductsTab />}
        {current.id === 'orders' && <OrdersTab />}
        {current.id === 'promos' && <PromosTab />}
        {current.id === 'popups' && <PopupsTab />}
        {current.id === 'reviews' && <ReviewsTab />}
        {current.id === 'users' && <UsersTab onRenamed={name => setMe({ ...me, name })} />}
      </main>
    </div>
    </MeContext.Provider>
  );
}

/** Top right: who's signed in, with Users (owners) and Sign out. */
function UserMenu({ me, initials, onUsers, onSignOut }: { me: Me; initials: string; onUsers: () => void; onSignOut: () => void }) {
  const [open, setOpen] = useState(false);
  const box = useRef<HTMLDivElement>(null);

  // Closes on a click outside or Escape
  useEffect(() => {
    if (!open) return;
    const onDown = (e: PointerEvent) => { if (!box.current?.contains(e.target as Node)) setOpen(false); };
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && setOpen(false);
    document.addEventListener('pointerdown', onDown);
    window.addEventListener('keydown', onKey);
    return () => { document.removeEventListener('pointerdown', onDown); window.removeEventListener('keydown', onKey); };
  }, [open]);

  const item = 'w-full min-h-10 px-3 rounded-lg flex items-center gap-3 text-sm font-medium text-navy hover:bg-sky-tint-light focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent-blue';

  return (
    <div ref={box} className="relative ml-auto">
      <button
        onClick={() => setOpen(o => !o)} aria-expanded={open} aria-haspopup="menu"
        aria-label={`Signed in as ${me.name || me.email}`}
        className="flex items-center gap-2 rounded-full pl-1 pr-1 sm:pr-3 py-1 hover:bg-sky-tint-light focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent-blue"
      >
        <span className="w-8 h-8 grid place-items-center rounded-full bg-sky-tint text-navy text-xs font-bold" aria-hidden="true">{initials}</span>
        <span className="hidden sm:block max-w-40 truncate text-sm font-semibold text-navy">{me.name || me.email}</span>
      </button>
      {open && (
        <div role="menu" className="absolute right-0 top-full mt-2 w-72 rounded-2xl bg-white p-2 shadow-[0_12px_32px_rgba(28,43,75,0.18)] ring-1 ring-navy/10">
          <div className="px-3 py-2.5">
            <p className="font-semibold text-navy truncate">{me.name || 'No name yet'}</p>
            <p className="text-sm text-muted truncate">{me.email}</p>
            <p className="mt-1.5 inline-block rounded-full bg-sky-tint-light px-2.5 py-0.5 text-xs font-semibold text-navy">{ACCESS_LABEL[me.access]}</p>
          </div>
          {me.access === 'owner' && (
            <button role="menuitem" onClick={() => { setOpen(false); onUsers(); }} className={item}>
              <Icon name="users" /> Users: names, access, remove
            </button>
          )}
          <button role="menuitem" onClick={onSignOut} className={item}>
            <Icon name="out" /> Sign out
          </button>
        </div>
      )}
    </div>
  );
}
