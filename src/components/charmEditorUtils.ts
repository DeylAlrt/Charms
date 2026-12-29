import { getCatalogueEntry } from "./charmCatalogue";
import { getWatch } from "./charmEditor/watches";
import { photoUrl } from "./charmEditor/stripImages";
import type { CharmPhoto } from "@/lib/photoCharms";
import type { SpotifyPick } from "./charmEditor/spotify";

/** A photo charm's photo: the uploaded original (path), the part that shows (crop) and a small copy of that part (preview, a data URL). */
export type CharmPhotoPick = CharmPhoto & { preview: string };

/**
 * Base bracelet colours customers can choose (empty spots are plain links in
 * this colour). To offer or stop offering a colour, edit this list - each one
 * needs a "Plain Links/<Colour>_Plain_Charm.png" in the catalogue.
 */
export const baseColorOptions = ["Silver", "Gold", "Blue", "Black", "Red", "Purple", "Pink", "Concave"] as const;
export type BaseColor = typeof baseColorOptions[number];

export type Charm = {
  id: string;
  img: string;
  /** Image path relative to public/charms, e.g. "Concave Links/Concave_Gold_Links (1).png". */
  filename: string;
  category?: string;
  displayName?: string;
  catalogItem?: boolean;
  isPlaceholder?: boolean;
  /** Twin chain and Spotify charm halves: both halves share a pairId; half 0 is the left link, half 1 its right. */
  pairId?: string;
  half?: 0 | 1;
  /** A watch in the middle of the bracelet is stored as one part per spot it covers (0 = first). */
  watchPart?: number;
  /** A photo charm's photo (see PhotoSheet.tsx). */
  photo?: CharmPhotoPick;
  /** A Spotify charm's song (see SpotifySheet.tsx); both halves carry it. */
  spotify?: SpotifyPick;
};

/** Price in AED, taken from the main site's catalogue (see charmCatalogue.ts), or the watch list for a watch. */
export const getPrice = (filename: string): number => getCatalogueEntry(filename)?.price ?? getWatch(filename)?.price ?? 0;

/** The normal price of a charm on sale (crossed out next to its sale price), or undefined when it isn't on sale. */
export const getWasPrice = (filename: string): number | undefined => getCatalogueEntry(filename)?.wasPrice;

/** A product photo given as a full link (e.g. ImageKit) rather than a file in public/charms. */
export const isWebLink = (filename: string) => /^https?:\/\//i.test(filename);

/** A charm's photo (in Supabase Storage), as a full link. */
export const charmImageUrl = (filename: string): string => photoUrl(filename);

/** Sold out = ticked in Supabase. */
export const isCharmSoldOut = (filename: string): boolean => !!getCatalogueEntry(filename)?.soldOut;

/** The plain link that fills empty bracelet slots in the given base color. */
export const plainCharmFile = (color: BaseColor) => `Plain Links/${color}_Plain_Charm.png`;

// Empty slots are plain links, so `filename` makes them priced like the plain links on the main site.
export const getPlaceholderCharm = (color: BaseColor) => ({
  id: `placeholder-${color.toLowerCase()}`,
  img: charmImageUrl(plainCharmFile(color)),
  filename: plainCharmFile(color),
  isPlaceholder: true,
});
