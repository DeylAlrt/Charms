"use client";

import { useEffect, useState } from 'react';
import { useBracelet } from './charmEditor/useBracelet';
import { useCheckout } from './charmEditor/useCheckout';
import BraceletStrip from './charmEditor/BraceletStrip';
import CharmCatalog from './charmEditor/CharmCatalog';
import CartDrawer from './charmEditor/CartDrawer';
import BundleUnlockedNotice from './charmEditor/BundleUnlockedNotice';
import PhotoSheet from './charmEditor/PhotoSheet';
import SpotifySheet from './charmEditor/SpotifySheet';
import { isSpotifyCategory } from './charmEditor/spotify';
import { photoKindOf } from '@/lib/photoCharms';
import SiteHeader from './SiteHeader';
import SaleStrip from './charmEditor/SaleStrip';
import type { Charm } from './charmEditorUtils';
import { applyBuilderProducts, type ProductRow } from './liveProducts';

type Props = {
  /** The products from Supabase (or the backup copy). */
  products: ProductRow[];
  /** When the sale on now ends (src/lib/sale.ts), or null when there's none. */
  saleEndsAt?: string | null;
};

export default function CharmEditorClient({ products, saleEndsAt = null }: Props) {
  // Before anything reads the charm list: fill it with the products.
  applyBuilderProducts(products);

  const bracelet = useBracelet();

  // The bracelet spot the customer tapped. While one is picked, the next
  // charm tapped in the catalog goes into that exact spot.
  const [selectedIndex, setSelectedIndex] = useState<number | null>(null);

  const checkout = useCheckout({
    bracelet: bracelet.bracelet,
    maxSlots: bracelet.maxSlots,
    selectedBaseColor: bracelet.selectedBaseColor,
    subtotal: bracelet.subtotal,
    onOrderPlaced: () => { bracelet.reset(); setSelectedIndex(null); },
  });

  // Forget the picked spot if it no longer exists (smaller bracelet size)
  useEffect(() => {
    if (selectedIndex !== null && selectedIndex >= bracelet.maxSlots) setSelectedIndex(null);
  }, [selectedIndex, bracelet.maxSlots]);

  // Charms in the cart: every real charm, a twin chain and a Spotify charm counted once (each is one charm over 2 spots)
  const cartCount = bracelet.bracelet.filter(c => c && !c.isPlaceholder && c.half !== 1).length;

  // A photo charm opens the photo sheet first; `index` is the spot it goes in (null: the first empty one)
  const [photoFor, setPhotoFor] = useState<{ charm: Charm; index: number | null } | null>(null);
  // A Spotify charm opens the song sheet first (it takes 2 spots side by side)
  const [songFor, setSongFor] = useState<{ charm: Charm; index: number | null } | null>(null);

  const handleAddCharm = (charm: Charm) => {
    if (isSpotifyCategory(charm.category)) {
      if (bracelet.roomForSpotify(selectedIndex)) setSongFor({ charm, index: selectedIndex });
      return;
    }
    if (photoKindOf(charm.category) && !charm.photo) {
      const room = selectedIndex !== null || bracelet.bracelet.some(b => !b || b.isPlaceholder);
      if (room) setPhotoFor({ charm, index: selectedIndex });
      return;
    }
    if (selectedIndex !== null) {
      bracelet.replaceCharmAt(selectedIndex, charm);
      setSelectedIndex(null);
    } else {
      bracelet.addCharm(charm);
    }
  };

  return (
    <div
      className="h-screen bg-gradient-to-br from-sky-tint-light via-white to-white flex flex-col overflow-hidden select-none touch-none"
      // No long-press / right-click menu on the charms, but text fields keep theirs (for Paste)
      onContextMenu={(e) => { if (!(e.target as HTMLElement).closest('input, textarea')) e.preventDefault(); }}
    >
      <SiteHeader cartCount={cartCount} onOpenCart={checkout.openCart} />

      <div className="w-full flex flex-col flex-1 overflow-hidden px-4 sm:px-6 md:px-40 lg:px-30 xl:px-24 pb-4">
        <SaleStrip endsAt={saleEndsAt} />
        <BraceletStrip
          bracelet={bracelet.bracelet}
          maxSlots={bracelet.maxSlots}
          filled={bracelet.filled}
          charmSpots={bracelet.charmSpots}
          watch={bracelet.watch}
          onWatchChange={(file) => { bracelet.setWatch(file); setSelectedIndex(null); }}
          subtotal={checkout.itemsTotal}
          size={bracelet.size}
          onSizeChange={bracelet.setSize}
          selectedBaseColor={bracelet.selectedBaseColor}
          onBaseColorChange={bracelet.setSelectedBaseColor}
          onClear={() => { bracelet.clear(); setSelectedIndex(null); }}
          onMoveCharm={bracelet.moveCharm}
          onRemoveCharmAt={bracelet.removeCharmAt}
          notice={bracelet.notice}
          selectedIndex={selectedIndex}
          onSelectIndex={setSelectedIndex}
        />

        <CharmCatalog onAddCharm={handleAddCharm} />
      </div>

      <CartDrawer
        checkout={checkout}
        bracelet={bracelet.bracelet}
        subtotal={bracelet.subtotal}
        onDecrement={bracelet.decrementCharm}
        onIncrement={bracelet.incrementCharm}
        onRemoveAll={bracelet.removeAllOfFilename}
        onRemoveOne={bracelet.removeCharmById}
      />

      <PhotoSheet
        charm={photoFor?.charm ?? null}
        onClose={() => setPhotoFor(null)}
        onDone={(charm) => {
          const index = photoFor?.index ?? null;
          setPhotoFor(null);
          if (index !== null) bracelet.replaceCharmAt(index, charm);
          else bracelet.addCharm(charm);
          setSelectedIndex(null);
        }}
      />

      <SpotifySheet
        charm={songFor?.charm ?? null}
        onClose={() => setSongFor(null)}
        onDone={charm => {
          const index = songFor?.index ?? null;
          setSongFor(null);
          bracelet.addSpotify(charm, index ?? undefined);
          setSelectedIndex(null);
        }}
      />

      <BundleUnlockedNotice open={checkout.bundleJustUnlocked && !checkout.drawerOpen} onClose={checkout.dismissBundleNotice} />
    </div>
  );
}
