"use client";

import { useEffect, useState } from 'react';

/**
 * The slim pink bar above the bracelet while a sale is on (src/lib/sale.ts):
 * "End of Year Sale · Up to 50% off · until 8 Jan". The main site has the
 * full card in an envelope (NavilleraCharms Js_Folder/sale-popup.js).
 */

/** The last day of the sale, in the UAE: an end at midnight belongs to the day before. */
export function saleLastDay(endsAt: string): string {
  return new Intl.DateTimeFormat('en-GB', { day: 'numeric', month: 'short', timeZone: 'Asia/Dubai' }).format(new Date(Date.parse(endsAt) - 1));
}

const SPARK = 'M12 0C12.8 7.6 16.4 11.2 24 12C16.4 12.8 12.8 16.4 12 24C11.2 16.4 7.6 12.8 0 12C7.6 11.2 11.2 7.6 12 0Z';

export default function SaleStrip({ endsAt }: { endsAt: string | null }) {
  // Gone the moment the sale ends, even on a page left open
  const [on, setOn] = useState(!!endsAt);
  useEffect(() => {
    if (!endsAt) return;
    const left = Date.parse(endsAt) - Date.now();
    if (left <= 0) { setOn(false); return; }
    if (left < 2 ** 31 - 1) { const t = setTimeout(() => setOn(false), left); return () => clearTimeout(t); }
  }, [endsAt]);
  if (!on || !endsAt) return null;

  return (
    <p className="sale-strip m-1 mb-0 mt-2 flex-shrink-0" role="note">
      <svg viewBox="0 0 24 24" aria-hidden className="sale-strip__spark"><path d={SPARK} /></svg>
      <span className="sale-strip__text">
        <b>End of Year Sale</b>
        <span aria-hidden> · </span>
        <span>Up to 50% off</span>
        <span aria-hidden> · </span>
        <span>until {saleLastDay(endsAt)}</span>
      </span>
      <svg viewBox="0 0 24 24" aria-hidden className="sale-strip__spark sale-strip__spark--2"><path d={SPARK} /></svg>
    </p>
  );
}
