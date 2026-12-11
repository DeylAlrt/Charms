"use client";

/** Shared bits of the admin panel: talking to the server, and the common styles. */

export type ApiResult = { success?: boolean; signedIn?: boolean; error?: string; [key: string]: unknown };

/** Called when the server says the admin is no longer signed in (set by AdminClient). */
let onSignedOut: () => void = () => {};
export const setOnSignedOut = (fn: () => void) => { onSignedOut = fn; };

/** A request to the admin API. Never throws: a lost connection comes back as an error to show. */
export async function api(method: 'GET' | 'POST' | 'PATCH' | 'DELETE', url: string, body?: unknown): Promise<ApiResult> {
  try {
    const res = await fetch(url, {
      method,
      headers: body === undefined ? undefined : { 'Content-Type': 'application/json' },
      body: body === undefined ? undefined : JSON.stringify(body),
      cache: 'no-store',
    });
    const data: ApiResult = await res.json().catch(() => ({ success: false, error: 'No answer from the server — please try again.' }));
    if (res.status === 401 && data.signedIn === false) onSignedOut();
    return data;
  } catch {
    return { success: false, error: 'Could not reach the server — please check your connection.' };
  }
}

export const INPUT = 'w-full min-h-11 px-3 border-2 border-navy/25 rounded-xl text-base text-navy outline-none focus:border-accent-blue bg-white disabled:bg-navy/5';
export const LABEL = 'block text-sm font-semibold text-navy mb-1';
export const PRIMARY = 'lift min-h-11 px-5 rounded-full bg-navy text-white font-bold hover:bg-pastel-blue hover:text-navy disabled:opacity-60';
export const SECONDARY = 'lift min-h-11 px-5 rounded-full border-2 border-navy/20 bg-white text-navy font-semibold hover:bg-sky-tint-light disabled:opacity-60';
export const CHIP = 'min-h-9 px-3.5 rounded-full text-sm font-semibold border transition-colors';
export const chip = (on: boolean) => `${CHIP} ${on ? 'bg-navy text-white border-navy' : 'bg-white text-navy border-navy/20 hover:bg-sky-tint-light'}`;

export const money = (n: unknown) => `${Number(n).toFixed(2)} AED`;

/** A message under a form: red for problems, green for done. */
export function Note({ note }: { note: { text: string; type: 'error' | 'ok' | 'warn' } | null }) {
  if (!note) return null;
  const color = note.type === 'error' ? 'bg-danger/10 text-danger' : note.type === 'warn' ? 'bg-cream text-navy' : 'bg-success/10 text-success';
  return <p role={note.type === 'error' ? 'alert' : 'status'} className={`rounded-xl px-3.5 py-2.5 text-sm font-medium ${color}`}>{note.text}</p>;
}

/** An on/off switch with a label. */
export function Toggle({ on, onChange, label, disabled }: { on: boolean; onChange: (on: boolean) => void; label: string; disabled?: boolean }) {
  return (
    <label className={`inline-flex items-center gap-2.5 text-sm font-semibold text-navy select-none ${disabled ? 'opacity-60' : 'cursor-pointer'}`}>
      <button
        type="button" role="switch" aria-checked={on} disabled={disabled} onClick={() => onChange(!on)}
        className={`relative w-11 h-6 rounded-full transition-colors ${on ? 'bg-accent-blue' : 'bg-navy/20'}`}
      >
        <span className={`absolute top-0.5 left-0.5 w-5 h-5 rounded-full bg-white shadow transition-transform ${on ? 'translate-x-5' : ''}`} />
      </button>
      {label}
    </label>
  );
}
