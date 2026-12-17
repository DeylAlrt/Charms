/**
 * The necklace sold on the main site (collection.html?category=necklaces):
 * the customer picks a chain, a flower and a letter. Every combination costs
 * the same (the product's price). The main site keeps the same lists in
 * Js_Folder/bracelets.js (NECKLACE) - keep them the same.
 *
 * Each choice can be sold out on its own: the product's `sold_out_options`
 * (admin panel → the necklace), e.g. { "chain": ["cable"], "letter": ["Q", "X"] }.
 */

export const NECKLACE_CHAINS = [
  { id: 'snake', label: 'Snake Chain' },
  { id: 'cable', label: 'Cable Chain' },
] as const;

export const NECKLACE_FLOWERS = [
  { id: 'blue', label: 'Blue Flower', thumb: 'https://navilleracharms.com/images/necklace/necklace-4-thumb.webp' },
  { id: 'pink', label: 'Pink Flower', thumb: 'https://navilleracharms.com/images/necklace/necklace-3-thumb.webp' },
] as const;

export const NECKLACE_LETTERS = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ'.split('');

export type NecklaceChoice = { chain: string; flower: string; letter: string };

/** Which choices are sold out, per kind (ids: 'snake', 'pink', 'Q'…). */
export type SoldOutOptions = { chain?: string[]; flower?: string[]; letter?: string[] };

const KINDS = {
  chain: NECKLACE_CHAINS.map(c => c.id as string),
  flower: NECKLACE_FLOWERS.map(f => f.id as string),
  letter: NECKLACE_LETTERS,
};

/** The sold out choices as saved, keeping only ones that exist (anything else is dropped). */
export function cleanSoldOutOptions(value: unknown): Required<SoldOutOptions> {
  const v = (value && typeof value === 'object' ? value : {}) as Record<string, unknown>;
  const pick = (kind: keyof typeof KINDS) =>
    KINDS[kind].filter(id => Array.isArray(v[kind]) && (v[kind] as unknown[]).includes(id));
  return { chain: pick('chain'), flower: pick('flower'), letter: pick('letter') };
}

/** "Snake Chain, Pink Flower, Letter A" */
export function necklaceText(choice: NecklaceChoice): string {
  const chain = NECKLACE_CHAINS.find(c => c.id === choice.chain)!.label;
  const flower = NECKLACE_FLOWERS.find(f => f.id === choice.flower)!.label;
  return `${chain}, ${flower}, Letter ${choice.letter}`;
}

/** The picture for an order line: the chosen flower's close-up. */
export const necklacePicture = (choice: NecklaceChoice) => NECKLACE_FLOWERS.find(f => f.id === choice.flower)!.thumb;

/**
 * The customer's choice as the cart sent it, checked against the lists and
 * what's sold out. Throws an Error with a customer-readable message.
 */
export function readNecklaceChoice(value: unknown, label: string, soldOut: unknown): NecklaceChoice {
  const v = (value && typeof value === 'object' ? value : {}) as Record<string, unknown>;
  const choice = { chain: String(v.chain ?? ''), flower: String(v.flower ?? ''), letter: String(v.letter ?? '') };
  if (!KINDS.chain.includes(choice.chain) || !KINDS.flower.includes(choice.flower) || !KINDS.letter.includes(choice.letter)) {
    throw new Error(`Please choose the chain, flower and letter for your "${label}": remove it from your cart and add it again.`);
  }
  const out = cleanSoldOutOptions(soldOut);
  const gone = out.chain.includes(choice.chain) ? NECKLACE_CHAINS.find(c => c.id === choice.chain)!.label
    : out.flower.includes(choice.flower) ? NECKLACE_FLOWERS.find(f => f.id === choice.flower)!.label
    : out.letter.includes(choice.letter) ? `Letter ${choice.letter}`
    : null;
  if (gone) throw new Error(`The ${gone} for your "${label}" is sold out. Please remove it from your cart and pick another.`);
  return choice;
}
