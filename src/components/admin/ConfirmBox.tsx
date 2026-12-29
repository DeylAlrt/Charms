"use client";

import { useEffect, useRef, useState } from 'react';
import { SECONDARY } from './adminUi';

/** The admin's own "Are you sure?" box, in place of the browser's confirm().
 *  `await askConfirm({...})` resolves true for yes, false for no (Esc, the backdrop, or "Keep"). */

type Ask = { title: string; text?: string; yes: string; no?: string; danger?: boolean };
type Open = Ask & { resolve: (yes: boolean) => void };

let show: ((ask: Open) => void) | null = null;

export function askConfirm(ask: Ask): Promise<boolean> {
  return new Promise(resolve => (show ? show({ ...ask, resolve }) : resolve(window.confirm(ask.title))));
}

/** Mounted once, in AdminClient. */
export function ConfirmHost() {
  const [open, setOpen] = useState<Open | null>(null);
  const [leaving, setLeaving] = useState(false);
  const boxRef = useRef<HTMLDivElement>(null);
  const answered = useRef(false);

  useEffect(() => {
    show = ask => { answered.current = false; setLeaving(false); setOpen(ask); };
    return () => { show = null; };
  }, []);

  const answer = (yes: boolean) => {
    if (!open || answered.current) return;
    answered.current = true;
    open.resolve(yes);
    setLeaving(true);
    const closing = open;
    setTimeout(() => setOpen(cur => (cur === closing ? null : cur)), 200);
  };

  useEffect(() => {
    if (!open) return;
    const focusBefore = document.activeElement as HTMLElement | null;
    boxRef.current?.focus({ preventScroll: true });
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') answer(false); };
    document.addEventListener('keydown', onKey);
    return () => { document.removeEventListener('keydown', onKey); focusBefore?.focus?.({ preventScroll: true }); };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open]);

  if (!open) return null;
  return (
    <div
      className={`confirm-backdrop fixed inset-0 z-[60] bg-navy/40 grid place-items-center p-3 ${leaving ? 'is-leaving' : ''}`}
      onClick={() => answer(false)}
    >
      <div
        ref={boxRef} tabIndex={-1} role="alertdialog" aria-modal="true" aria-labelledby="confirm-title" aria-describedby={open.text ? 'confirm-text' : undefined}
        onClick={e => e.stopPropagation()}
        className={`confirm-panel w-full max-w-md bg-white rounded-3xl p-5 space-y-3 shadow-xl outline-none ${leaving ? 'is-leaving' : ''}`}
      >
        <p id="confirm-title" className="text-lg font-bold text-navy">{open.title}</p>
        {open.text && <p id="confirm-text" className="text-sm text-navy/75 whitespace-pre-line">{open.text}</p>}
        <div className="flex flex-wrap gap-2 justify-end pt-1">
          <button type="button" onClick={() => answer(false)} className={SECONDARY}>{open.no ?? 'Keep it'}</button>
          <button
            type="button" onClick={() => answer(true)}
            className={`lift min-h-11 px-5 rounded-full text-white font-bold ${open.danger ? 'bg-danger hover:bg-danger/85' : 'bg-navy hover:bg-pastel-blue hover:text-navy'}`}
          >
            {open.yes}
          </button>
        </div>
      </div>
    </div>
  );
}
