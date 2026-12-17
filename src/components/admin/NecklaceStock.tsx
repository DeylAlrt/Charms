"use client";

import { NECKLACE_CHAINS, NECKLACE_FLOWERS, NECKLACE_LETTERS, type SoldOutOptions } from '../../lib/necklace';
import { LABEL, Toggle } from './adminUi';

type Kind = keyof SoldOutOptions;

/** "Sold out: Cable Chain, Letters Q, X" for the product list, or null when everything is in stock. */
export function necklaceSoldOutText(options: SoldOutOptions): string | null {
  const names: string[] = [
    ...NECKLACE_CHAINS.filter(c => options.chain?.includes(c.id)).map(c => c.label),
    ...NECKLACE_FLOWERS.filter(f => options.flower?.includes(f.id)).map(f => f.label),
  ];
  const letters = NECKLACE_LETTERS.filter(l => options.letter?.includes(l));
  if (letters.length) names.push(`${letters.length === 1 ? 'Letter' : 'Letters'} ${letters.join(', ')}`);
  return names.length ? `Sold out: ${names.join(' · ')}` : null;
}

/**
 * The necklace's chains, flowers and letters, each with its own sold out
 * switch. A sold out choice can't be picked on the main site; the rest of
 * the necklace stays on sale.
 */
export default function NecklaceStock({ value, onChange, disabled }: {
  value: SoldOutOptions;
  onChange: (value: SoldOutOptions) => void;
  disabled?: boolean;
}) {
  const isOut = (kind: Kind, id: string) => !!value[kind]?.includes(id);
  const flip = (kind: Kind, id: string, out: boolean) => {
    const list = (value[kind] ?? []).filter(x => x !== id);
    onChange({ ...value, [kind]: out ? [...list, id] : list });
  };
  const lettersOut = NECKLACE_LETTERS.filter(l => isOut('letter', l)).length;

  return (
    <fieldset className="rounded-2xl border border-navy/10 bg-sky-tint-light/40 p-4 space-y-4" disabled={disabled}>
      <legend className="px-1 font-bold text-navy">Sold out choices</legend>
      <p className="text-sm text-muted -mt-2">Switch on what has run out. Customers can’t pick it, and the rest of the necklace stays on sale.</p>

      <div className="grid sm:grid-cols-2 gap-4">
        {([['chain', 'Chains', NECKLACE_CHAINS], ['flower', 'Flowers', NECKLACE_FLOWERS]] as const).map(([kind, title, list]) => (
          <div key={kind}>
            <span className={LABEL}>{title}</span>
            <ul className="space-y-1.5">
              {list.map(item => (
                <li key={item.id} className={`flex items-center justify-between gap-3 rounded-xl px-3 py-2 transition-colors duration-200 ${isOut(kind, item.id) ? 'bg-danger/10' : 'bg-white'}`}>
                  <span className={`font-semibold transition-colors duration-200 ${isOut(kind, item.id) ? 'text-danger line-through' : 'text-navy'}`}>{item.label}</span>
                  <Toggle label="Sold out" on={isOut(kind, item.id)} disabled={disabled} onChange={on => flip(kind, item.id, on)} />
                </li>
              ))}
            </ul>
          </div>
        ))}
      </div>

      <div>
        <div className="flex items-baseline justify-between gap-3">
          <span className={LABEL}>Letters <span className="font-normal text-muted">(tap to mark sold out)</span></span>
          {lettersOut > 0 && (
            <button type="button" onClick={() => onChange({ ...value, letter: [] })} className="text-sm font-semibold text-accent-blue hover:underline underline-offset-4">
              All back in stock
            </button>
          )}
        </div>
        <div className="grid grid-cols-7 sm:grid-cols-9 gap-1.5" role="group" aria-label="Letters: pressed means sold out">
          {NECKLACE_LETTERS.map(letter => {
            const out = isOut('letter', letter);
            return (
              <button
                key={letter} type="button" aria-pressed={out} aria-label={`Letter ${letter}${out ? ', sold out' : ''}`}
                onClick={() => flip('letter', letter, !out)}
                className={`aspect-square min-h-10 rounded-xl font-bold transition-[background-color,color,transform] duration-200 ease-out active:scale-90 ${out
                  ? 'bg-danger text-white line-through scale-95'
                  : 'bg-white text-navy hover:bg-sky-tint'}`}
              >
                {letter}
              </button>
            );
          })}
        </div>
        <p className="text-xs text-muted mt-1.5">{lettersOut === 0 ? 'Every letter is in stock.' : `${lettersOut} sold out.`}</p>
      </div>
    </fieldset>
  );
}
