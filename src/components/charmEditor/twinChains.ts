import type { Charm } from '../charmEditorUtils';
import { freeSpots, isWatchPart } from './watches';

export const MAX_LINKS_BETWEEN = 3;
const MAX_DISTANCE = MAX_LINKS_BETWEEN + 1;

export const isTwinChain = (filename: string) => filename.startsWith('Chain Links/');

const newPairId = () => `pair-${Date.now()}-${Math.random()}`;

/** Spots apart going the short way round the loop (1 = right next to each other). */
export const loopDistance = (i: number, j: number, slots: number) => {
  const d = Math.abs(i - j);
  return Math.min(d, slots - d);
};

/** Whether the chain between spots i and j runs straight along the strip (vs. round the clasp): whichever way is shorter. */
export const runsDirectly = (i: number, j: number, slots: number) => Math.abs(i - j) <= slots - Math.abs(i - j);

/** Spot of the other half of the twin chain in spot `index`, or -1. */
export function partnerOf(bracelet: Charm[], index: number): number {
  const item = bracelet[index];
  if (!item?.pairId) return -1;
  return bracelet.findIndex((other, i) => i !== index && other?.pairId === item.pairId);
}

/** Every pair whose halves are both on the bracelet: [half 0 spot, half 1 spot]. */
export function pairsOn(bracelet: Charm[]): { pairId: string; a: number; b: number }[] {
  const spots = new Map<string, number[]>();
  bracelet.forEach((item, i) => {
    if (item?.pairId) spots.set(item.pairId, [...(spots.get(item.pairId) ?? []), i]);
  });
  return [...spots.entries()]
    .filter(([, list]) => list.length === 2)
    .map(([pairId, list]) => {
      const [first, second] = list;
      return bracelet[first].half === 0 ? { pairId, a: first, b: second } : { pairId, a: second, b: first };
    });
}

/** Only the twin chains (not the Spotify charms, whose halves are one double charm). */
export const twinPairsOn = (bracelet: Charm[]) => pairsOn(bracelet).filter(({ a }) => !bracelet[a].spotify);

/**
 * Whether a pair's halves are where they may be: a twin chain's within reach
 * of each other; a Spotify charm's side by side, its left half (0) first
 * (never round the clasp or across the watch).
 */
const pairFits = (bracelet: Charm[], { a, b }: { a: number; b: number }) =>
  bracelet[a].spotify ? b === a + 1 : loopDistance(a, b, bracelet.length) <= MAX_DISTANCE;

/** True when every twin chain has both halves within reach of each other, and every Spotify charm is in one piece. */
export function pairsAreValid(bracelet: Charm[]): boolean {
  const halves = bracelet.filter(item => item?.pairId).length;
  const pairs = pairsOn(bracelet);
  return pairs.length * 2 === halves && pairs.every(pair => pairFits(bracelet, pair));
}

/** Empties both spots of every twin chain that is missing a half or stretched too far (or Spotify charm pulled apart). */
export function dropBrokenPairs(bracelet: Charm[], empty: () => Charm): Charm[] {
  const ok = new Set(
    pairsOn(bracelet)
      .filter(pair => pairFits(bracelet, pair))
      .map(({ pairId }) => pairId),
  );
  return bracelet.map(item => (item?.pairId && !ok.has(item.pairId) ? empty() : item));
}

/** Empties both halves of the twin chain in spot `index` (just that spot if it isn't one). */
export function emptyPairAt(bracelet: Charm[], index: number, empty: () => Charm): Charm[] {
  const pairId = bracelet[index]?.pairId;
  return bracelet.map((item, i) => (i === index || (pairId && item?.pairId === pairId) ? empty() : item));
}

const isEmptySpot = (item: Charm | undefined) => !item || !!item.isPlaceholder;

/**
 * An empty spot for the second half, as close to `first` as possible
 * (right side first, then left), within reach of the chain. Null if none.
 */
export function spotNear(bracelet: Charm[], first: number): number | null {
  const n = bracelet.length;
  for (let d = 1; d <= MAX_DISTANCE; d++) {
    for (const j of [(first + d) % n, (first - d + n) % n]) {
      if (j !== first && isEmptySpot(bracelet[j])) return j;
    }
  }
  return null;
}

/** Two empty spots within reach of each other, earliest first. Null if there's no room. */
export function findPairSpots(bracelet: Charm[]): [number, number] | null {
  for (let i = 0; i < bracelet.length; i++) {
    if (!isEmptySpot(bracelet[i])) continue;
    const j = spotNear(bracelet, i);
    if (j !== null) return [i, j];
  }
  return null;
}

/** The two halves of a twin chain charm from the catalog, ready to place (a Spotify charm's with its own picture each). */
export function makeHalves(charm: Charm, pictures?: [string, string]): [Charm, Charm] {
  const pairId = newPairId();
  const half = (h: 0 | 1): Charm => ({ ...charm, id: `${pairId}-${h}`, pairId, half: h, ...(pictures ? { img: pictures[h] } : {}) });
  return [half(0), half(1)];
}

/**
 * Two empty spots side by side for a Spotify charm: the left one's spot,
 * as close to `near` as possible. Null if there's no room.
 */
export function findSideBySide(bracelet: Charm[], near = 0): number | null {
  let best: number | null = null;
  for (let i = 0; i + 1 < bracelet.length; i++) {
    if (!isEmptySpot(bracelet[i]) || !isEmptySpot(bracelet[i + 1])) continue;
    if (best === null || Math.abs(i - near) < Math.abs(best - near)) best = i;
  }
  return best;
}

/**
 * Drag and drop: for each spot, which spot's charm is in it after the charm
 * in `from` is dragged to `to` (the charms in between shift along, jumping
 * over the watch, which never moves). A Spotify charm moves as one piece and
 * nothing lands between its halves; if it would end up split by the watch,
 * it goes one place further along. Null if nothing can move.
 */
export function moveOrder(bracelet: Charm[], from: number, to: number): number[] | null {
  if (isWatchPart(bracelet[from]) || isWatchPart(bracelet[to])) return null;
  const spots = freeSpots(bracelet);
  // What moves together: one charm, or a Spotify charm's two halves
  const units: number[][] = [];
  spots.forEach(i => {
    const last = units[units.length - 1];
    const item = bracelet[i];
    if (last?.length === 1 && last[0] === i - 1 && item?.spotify && item.half === 1 && bracelet[i - 1]?.pairId === item.pairId) last.push(i);
    else units.push([i]);
  });
  const unitOf = (i: number) => units.findIndex(u => u.includes(i));
  const fromUnit = unitOf(from), toUnit = unitOf(to);
  if (fromUnit < 0 || toUnit < 0) return null;
  const rest = units.filter((_, k) => k !== fromUnit);
  const tryAt = (at: number) => {
    const order = bracelet.map((_, i) => i);
    [...rest.slice(0, at), units[fromUnit], ...rest.slice(at)].flat().forEach((old, k) => { order[spots[k]] = old; });
    const next = order.map(old => bracelet[old]);
    return pairsOn(next).every(({ a, b }) => !next[a].spotify || b === a + 1) ? order : null;
  };
  const dir = toUnit >= fromUnit ? 1 : -1;
  for (const at of [toUnit, toUnit + dir, toUnit - dir]) {
    if (at < 0 || at > rest.length) continue;
    const order = tryAt(at);
    if (order) return order;
  }
  return null;
}
