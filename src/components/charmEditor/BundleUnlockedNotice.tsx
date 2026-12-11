"use client";

import { useEffect } from 'react';
import { BUNDLE_UNLOCKED_TEXT } from '@/lib/linkBundle';
import Icon from './Icon';

/** Shown once when the 10th Premium link goes on the bracelet; closes itself after a few seconds. */
export default function BundleUnlockedNotice({ open, onClose }: { open: boolean; onClose: () => void }) {
  useEffect(() => {
    if (!open) return;
    const timer = setTimeout(onClose, 8000);
    return () => clearTimeout(timer);
  }, [open, onClose]);

  if (!open) return null;
  return (
    <div
      role="status"
      aria-live="polite"
      className="fixed left-1/2 bottom-6 z-40 w-[calc(100%-2rem)] max-w-md -translate-x-1/2 rounded-3xl border-2 border-pink bg-white px-5 py-4 shadow-[0_18px_40px_rgba(28,43,75,0.22)]"
    >
      <div className="flex items-start gap-3">
        <span className="flex h-10 w-10 flex-shrink-0 items-center justify-center rounded-full bg-pink-soft text-navy">
          <Icon name="sparkles" className="h-5 w-5" />
        </span>
        <div className="min-w-0 flex-1">
          <p className="font-serif text-lg font-bold italic text-navy">Bundle unlocked!</p>
          <p className="text-sm text-navy">{BUNDLE_UNLOCKED_TEXT}</p>
        </div>
      </div>
      <button
        type="button"
        onClick={onClose}
        className="lift mt-3 min-h-11 w-full rounded-full bg-navy text-sm font-bold text-white hover:bg-accent-blue"
      >
        Got it
      </button>
    </div>
  );
}
