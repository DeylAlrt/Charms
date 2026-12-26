"use client";

import { useEffect, useRef, useState } from 'react';
import Link from 'next/link';

/**
 * Top bar matching navilleracharms.com (Css_Folder/navbar.css there):
 * logo on the left, the site's page links across the middle on desktop (with
 * "Shop" opening a panel of the shop pages), and on phones a hamburger that
 * slides in the same dark sidebar menu.
 */

const SITE = 'https://navilleracharms.com';
const LOGO = 'https://ik.imagekit.io/mpojoducq/Logo.png?tr=t-true,h-160';
const ICON = (name: string) => `https://img.icons8.com/material-outlined/24/b6b6b6/${name}.png`;

const HOME = { label: 'Home', href: `${SITE}/index.html`, icon: ICON('home--v1') };
// After "Shop" (in the site's order)
const LINKS = [
  { label: 'Pop-ups', href: `${SITE}/popups.html`, icon: null },
  { label: 'About Us', href: `${SITE}/about-us.html`, icon: ICON('info--v1') },
  { label: 'Size Guide', href: `${SITE}/size-guide.html`, icon: ICON('ruler') },
  { label: 'FAQs', href: `${SITE}/FAQs.html`, icon: ICON('chat--v1') },
];

/** The shop pages under "Shop", with the site's own photos. `cover`: a full photo (fills its square), not a cut-out. */
const SHOP = [
  { label: 'Charms', href: `${SITE}/collection.html?category=links`, img: 'https://ik.imagekit.io/jdwr5wztm/Links.png?tr=w-200' },
  { label: 'Bracelets', href: `${SITE}/collection.html?category=bracelets`, img: 'https://ik.imagekit.io/jdwr5wztm/Bracelet?tr=w-200' },
  { label: 'Necklaces', href: `${SITE}/collection.html?category=necklaces`, img: `${SITE}/images/necklace/necklace-1-thumb.webp`, cover: true },
  { label: 'Watch Charms', href: `${SITE}/collection.html?category=watch`, img: 'https://ik.imagekit.io/jdwr5wztm/watch.png?tr=w-200' },
  { label: 'Keychains', href: `${SITE}/collection.html?category=keychain`, img: 'https://ik.imagekit.io/jdwr5wztm/Keychain.png?tr=w-200' },
];

const CHEVRON = (
  <svg viewBox="0 0 24 24" aria-hidden className="w-[18px] h-[18px] transition-transform duration-[350ms] ease-[cubic-bezier(0.22,1,0.36,1)] group-data-[open=true]:rotate-180">
    <path d="m6 9 6 6 6-6" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" />
  </svg>
);

// The site's icons for the side menu's Shop (a bag) and Pop-ups (a calendar)
const BAG_LINE = <svg viewBox="0 0 24 24" aria-hidden className="w-5 h-5"><path d="M6 7h12l1 13H5L6 7Z M9 10V6a3 3 0 0 1 6 0v4" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" /></svg>;
const CALENDAR = <svg viewBox="0 0 24 24" aria-hidden className="w-5 h-5"><rect x="3.5" y="5" width="17" height="15.5" rx="2.5" fill="none" stroke="currentColor" strokeWidth="1.8" /><path d="M3.5 10h17M8 3v4M16 3v4" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" /></svg>;

const DESKTOP_LINK = 'group relative pb-1 text-white font-medium md:text-[0.82rem] lg:text-[0.95rem] whitespace-nowrap transition-[color,translate] duration-200 hover:text-[#ffc6de] hover:-translate-y-0.5 focus-visible:text-[#ffc6de]';
const SIDE_LINK = 'group flex items-center gap-4 px-4 py-3 rounded-xl text-[#d1d5db] font-semibold text-[0.95rem] transition-[color,background-color,translate] duration-200 hover:bg-white/10 hover:text-white hover:translate-x-1.5 focus-visible:bg-white/10 focus-visible:text-white';

// Same bag icon as the site's cart button (#cartBtn)
const BAG_ICON = 'https://img.icons8.com/?size=100&id=22167&format=png&color=FFFFFF';

type SiteHeaderProps = {
  /** Charms in the cart, shown on the bag's badge (hidden at 0). */
  cartCount?: number;
  /** Opens the cart. Without it (account pages), the bag goes to the builder. */
  onOpenCart?: () => void;
  /** Which page this is, for the menu's "You're here" mark. */
  current?: 'builder' | 'account';
};

const PERSON_ICON = 'https://img.icons8.com/material-outlined/96/FFFFFF/user--v1.png';

export default function SiteHeader({ cartCount = 0, onOpenCart, current = 'builder' }: SiteHeaderProps) {
  const [open, setOpen] = useState(false);
  // "Shop": the panel on computers, the folding list in the side menu
  const [shopOpen, setShopOpen] = useState(false);
  const [shopFolded, setShopFolded] = useState(true);
  const shopRef = useRef<HTMLDivElement>(null);
  const closeTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  // Close with Escape, like the site
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') setOpen(false); };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open]);

  // The Shop panel closes on Escape or a click anywhere else
  useEffect(() => {
    if (!shopOpen) return;
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') setShopOpen(false); };
    const onDown = (e: PointerEvent) => { if (!shopRef.current?.contains(e.target as Node)) setShopOpen(false); };
    window.addEventListener('keydown', onKey);
    window.addEventListener('pointerdown', onDown);
    return () => { window.removeEventListener('keydown', onKey); window.removeEventListener('pointerdown', onDown); };
  }, [shopOpen]);
  useEffect(() => () => { if (closeTimer.current) clearTimeout(closeTimer.current); }, []);

  // Opens on hover, with a short grace period so the pointer can travel down to the panel
  const hoverShop = (inside: boolean) => {
    if (closeTimer.current) clearTimeout(closeTimer.current);
    if (inside) setShopOpen(true);
    else closeTimer.current = setTimeout(() => setShopOpen(false), 180);
  };

  return (
    <>
      <header className="bg-navy-deep relative z-50 flex-shrink-0 h-[68px] sm:h-[76px] px-4 sm:px-8 flex items-center justify-between rounded-b-[25px] shadow-[0_10px_30px_rgba(15,42,79,0.3)]">
        <a href={`${SITE}/index.html`} aria-label="NavilleraCharms Home" className="flex items-center h-full py-2">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={LOGO} alt="NavilleraCharms Logo" className="h-[44px] sm:h-[50px] w-auto transition-transform duration-200 hover:scale-105" draggable={false} />
        </a>

        {/* Desktop: page links in the middle, "Shop" with its panel */}
        <nav aria-label="Main navigation" className="hidden md:flex items-center absolute left-1/2 -translate-x-1/2 md:gap-5 lg:gap-8 xl:gap-10">
          {[HOME].map(link => (
            <a key={link.label} href={link.href} className={DESKTOP_LINK}>
              {link.label}
              <span aria-hidden className="absolute left-1/2 bottom-0 h-[2px] w-full -translate-x-1/2 scale-x-0 rounded-full bg-pink transition-transform duration-300 group-hover:scale-x-100 group-focus-visible:scale-x-100" />
            </a>
          ))}
          <div ref={shopRef} className="relative" onPointerEnter={(e) => e.pointerType === 'mouse' && hoverShop(true)} onPointerLeave={(e) => e.pointerType === 'mouse' && hoverShop(false)}>
            <button
              type="button"
              data-open={shopOpen}
              aria-expanded={shopOpen}
              aria-controls="shop-menu"
              onClick={() => setShopOpen(o => !o)}
              className={`group inline-flex items-center gap-1 pb-1 font-medium md:text-[0.82rem] lg:text-[0.95rem] transition-colors duration-200 hover:text-[#ffc6de] focus-visible:text-[#ffc6de] ${shopOpen ? 'text-[#ffc6de]' : 'text-white'}`}
            >
              Shop{CHEVRON}
            </button>
            {/* The panel hangs below the bar; its top padding is an invisible bridge for the pointer */}
            <div id="shop-menu" className={`absolute top-full left-1/2 -translate-x-1/2 pt-[26px] z-[1001] ${shopOpen ? 'visible pointer-events-auto' : 'invisible pointer-events-none'}`}>
              <div className={`grid grid-cols-[repeat(5,100px)] lg:grid-cols-[repeat(5,104px)] xl:grid-cols-[repeat(5,118px)] gap-2.5 p-3.5 rounded-[26px] bg-white shadow-[0_22px_48px_-12px_rgba(15,42,79,0.38)] origin-top transition-[opacity,translate,scale] duration-[350ms] ease-[cubic-bezier(0.22,1,0.36,1)] ${shopOpen ? 'opacity-100 translate-y-0 scale-100' : 'opacity-0 -translate-y-2.5 scale-[0.97]'}`}>
                {SHOP.map((item, i) => (
                  <a
                    key={item.label}
                    href={item.href}
                    tabIndex={shopOpen ? 0 : -1}
                    className={`group/item flex flex-col items-center gap-[9px] px-2 pt-2 pb-3 rounded-[18px] text-navy text-[0.92rem] font-semibold text-center outline-none transition-[opacity,translate,background-color,color] duration-[400ms] ease-[cubic-bezier(0.22,1,0.36,1)] hover:bg-[#f3f8fe] hover:text-accent-blue focus-visible:bg-[#f3f8fe] focus-visible:text-accent-blue focus-visible:ring-2 focus-visible:ring-accent-blue ${shopOpen ? 'opacity-100 translate-y-0' : 'opacity-0 translate-y-2'}`}
                    style={{ transitionDelay: shopOpen ? `${i * 35 + 40}ms` : '0ms' }}
                  >
                    <span className="relative block w-full aspect-square rounded-[14px] bg-sky-tint-light overflow-hidden">
                      {/* eslint-disable-next-line @next/next/no-img-element -- the main site's photos */}
                      <img src={item.img} alt="" loading="lazy" draggable={false}
                        className={`absolute transition-transform duration-[450ms] ease-[cubic-bezier(0.22,1,0.36,1)] group-hover/item:scale-[1.08] group-focus-visible/item:scale-[1.08] ${item.cover ? 'inset-0 w-full h-full object-cover' : 'inset-[11%] w-[78%] h-[78%] object-contain'}`} />
                    </span>
                    {item.label}
                  </a>
                ))}
              </div>
            </div>
          </div>
          {LINKS.map(link => (
            <a key={link.label} href={link.href} className={DESKTOP_LINK}>
              {link.label}
              <span aria-hidden className="absolute left-1/2 bottom-0 h-[2px] w-full -translate-x-1/2 scale-x-0 rounded-full bg-pink transition-transform duration-300 group-hover:scale-x-100 group-focus-visible:scale-x-100" />
            </a>
          ))}
        </nav>

        <div className="flex items-center gap-1 sm:gap-2">
          {/* My orders (sign in with an email code) */}
          <Link
            href="/account"
            aria-label="My orders"
            title="My orders"
            className="flex items-center justify-center p-2 transition-transform duration-200 hover:scale-110 focus-visible:scale-110"
          >
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={PERSON_ICON} alt="" className="w-7 h-7 md:w-[33px] md:h-[33px]" draggable={false} />
          </Link>

          {/* Cart: the site's bag icon with a pink count badge (Css_Folder/cart.css .cart-badge there) */}
          <button
            type="button"
            onClick={onOpenCart ?? (() => { window.location.href = '/'; })}
            aria-label={cartCount > 0 ? `Shopping cart, ${cartCount} item${cartCount === 1 ? '' : 's'}` : 'Shopping cart'}
            className="relative flex items-center justify-center p-2 transition-transform duration-200 hover:scale-110 focus-visible:scale-110"
          >
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={BAG_ICON} alt="" className="w-7 h-7 md:w-[35px] md:h-[35px]" draggable={false} />
            {cartCount > 0 && (
              <span className="absolute -top-0.5 -right-0.5 min-w-[18px] h-[18px] px-1 rounded-full bg-[#ff9ec6] text-[#1a2a44] text-[0.65rem] font-bold leading-none flex items-center justify-center pointer-events-none">
                {cartCount > 99 ? '99+' : cartCount}
              </span>
            )}
          </button>

          {/* Phones: hamburger */}
          <button
            type="button"
            onClick={() => setOpen(true)}
            aria-label="Open menu"
            aria-expanded={open}
            aria-controls="site-sidebar"
            className="md:hidden flex flex-col justify-center items-center gap-[5px] w-11 h-11 rounded-full transition-colors duration-200 hover:bg-[rgba(255,158,198,0.18)]"
          >
            <span className="block w-7 h-[3px] rounded-full bg-white" />
            <span className="block w-7 h-[3px] rounded-full bg-white" />
            <span className="block w-7 h-[3px] rounded-full bg-white" />
          </button>
        </div>
      </header>

      {/* Dimmed background behind the open menu */}
      <div
        onClick={() => setOpen(false)}
        aria-hidden
        className={`fixed inset-0 z-[1900] bg-black/40 backdrop-blur-[2px] transition-opacity duration-300 ${open ? 'opacity-100' : 'opacity-0 pointer-events-none'}`}
      />

      {/* Slide-in sidebar, same look as the site's mobile menu */}
      <aside
        id="site-sidebar"
        aria-label="Mobile navigation"
        aria-hidden={!open}
        className={`fixed top-0 right-0 z-[2000] h-dvh w-[300px] max-w-[85vw] flex flex-col bg-[rgba(7,18,40,0.98)] rounded-l-[24px] transition-[translate,visibility] duration-300 ease-in-out ${open ? 'translate-x-0 shadow-[-10px_0_40px_rgba(0,0,0,0.25)]' : 'translate-x-full invisible'}`}
      >
        <div className="flex items-center justify-between px-6 pt-6 pb-5 border-b border-white/10">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={LOGO} alt="Navillera Logo" className="h-[52px] w-auto" draggable={false} />
          <button
            type="button"
            onClick={() => setOpen(false)}
            aria-label="Close menu"
            className="w-9 h-9 rounded-full bg-white/10 hover:bg-white/20 flex items-center justify-center text-white transition-colors"
          >
            <svg width="18" height="18" viewBox="0 0 24 24" fill="none" aria-hidden>
              <path d="M6 6l12 12M18 6L6 18" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" />
            </svg>
          </button>
        </div>

        <nav aria-label="Mobile navigation links" className="flex flex-col gap-1 px-4 py-5">
          {/* Build Now - highlighted first item, like the site; this is the current page */}
          <Link
            href="/"
            aria-current={current === 'builder' ? 'page' : undefined}
            tabIndex={open ? 0 : -1}
            onClick={() => setOpen(false)}
            className="flex items-center gap-4 px-4 py-3 rounded-xl bg-cream/10 text-cream font-semibold text-[0.95rem] transition-colors duration-200 hover:bg-cream/20"
          >
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src="https://img.icons8.com/material-outlined/24/FCF5BE/sparkling.png" alt="" className="w-5 h-5" draggable={false} />
            Build Now
            {current === 'builder' && <span className="ml-auto text-[10px] font-semibold uppercase tracking-wide bg-cream text-navy px-2 py-0.5 rounded-full">You&apos;re here</span>}
          </Link>

          <a href={HOME.href} tabIndex={open ? 0 : -1} className={SIDE_LINK}>
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={HOME.icon} alt="" className="w-5 h-5 opacity-90 transition-transform duration-200 group-hover:scale-110" draggable={false} />
            {HOME.label}
          </a>

          {/* Shop: folds open the shop pages (the site's side menu) */}
          <div>
            <button
              type="button"
              data-open={!shopFolded}
              aria-expanded={!shopFolded}
              aria-controls="shop-menu-mobile"
              tabIndex={open ? 0 : -1}
              onClick={() => setShopFolded(f => !f)}
              className={`${SIDE_LINK} w-full ${shopFolded ? '' : 'bg-white/10 text-white'}`}
            >
              <span className="w-5 h-5 opacity-90 transition-transform duration-200 group-hover:scale-110">{BAG_LINE}</span>
              Shop
              <span className="ml-auto">{CHEVRON}</span>
            </button>
            <div id="shop-menu-mobile" className={`grid transition-[grid-template-rows] duration-[400ms] ease-[cubic-bezier(0.22,1,0.36,1)] ${shopFolded ? 'grid-rows-[0fr]' : 'grid-rows-[1fr]'}`}>
              <div className="min-h-0 overflow-hidden">
                <div className="flex flex-col gap-1 pt-1 pb-2 pl-6">
                  {SHOP.map((item, i) => (
                    <a
                      key={item.label}
                      href={item.href}
                      tabIndex={open && !shopFolded ? 0 : -1}
                      className={`flex items-center gap-3 px-3 py-2 rounded-xl text-[#d1d5db] text-[0.9rem] font-semibold transition-[opacity,translate,background-color,color] duration-300 hover:bg-white/10 hover:text-white focus-visible:bg-white/10 focus-visible:text-white ${shopFolded ? 'opacity-0 -translate-x-2' : 'opacity-100 translate-x-0'}`}
                      style={{ transitionDelay: shopFolded ? '0ms' : `${i * 40 + 60}ms` }}
                    >
                      {/* eslint-disable-next-line @next/next/no-img-element -- the main site's photos */}
                      <img src={item.img} alt="" loading="lazy" draggable={false} className={`w-9 h-9 rounded-lg bg-white/10 ${item.cover ? 'object-cover' : 'object-contain p-1'}`} />
                      {item.label}
                    </a>
                  ))}
                </div>
              </div>
            </div>
          </div>

          {LINKS.map(link => (
            <a key={link.label} href={link.href} tabIndex={open ? 0 : -1} className={SIDE_LINK}>
              {link.icon
                // eslint-disable-next-line @next/next/no-img-element
                ? <img src={link.icon} alt="" className="w-5 h-5 opacity-90 transition-transform duration-200 group-hover:scale-110" draggable={false} />
                : <span className="w-5 h-5 opacity-90 transition-transform duration-200 group-hover:scale-110">{CALENDAR}</span>}
              {link.label}
            </a>
          ))}

          <Link
            href="/account"
            aria-current={current === 'account' ? 'page' : undefined}
            tabIndex={open ? 0 : -1}
            onClick={() => setOpen(false)}
            className={SIDE_LINK}
          >
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={ICON('user--v1')} alt="" className="w-5 h-5 opacity-90 transition-transform duration-200 group-hover:scale-110" draggable={false} />
            My Orders
            {current === 'account' && <span className="ml-auto text-[10px] font-semibold uppercase tracking-wide bg-cream text-navy px-2 py-0.5 rounded-full">You&apos;re here</span>}
          </Link>
        </nav>
      </aside>
    </>
  );
}
