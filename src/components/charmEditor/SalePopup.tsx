import Script from 'next/script';

/** The main site's sale pop-up (the envelope and the client's sale card), the same file as on navilleracharms.com. */
const SALE_POPUP_SCRIPT = 'https://navilleracharms.com/Js_Folder/sale-popup.js';

/**
 * While a sale is on (src/lib/sale.ts), the first visit of a session opens the
 * envelope with the sale card; a "Sale" button bottom left opens it again.
 * The script reads the sale's end from data-ends-at, and in the builder its
 * SHOP NOW just closes the card.
 */
export default function SalePopup({ endsAt }: { endsAt: string | null }) {
  if (!endsAt) return null;
  return <Script src={SALE_POPUP_SCRIPT} strategy="afterInteractive" data-ends-at={endsAt} />;
}
