/** The bracelet sizes, in links. Used by the builder and by the server's order check. */
export const BRACELET_SIZES: Record<'small' | 'medium' | 'large' | 'xl', number> = {
  small: 16,
  medium: 18,
  large: 20,
  xl: 22,
};

export type BraceletSize = keyof typeof BRACELET_SIZES;

/** ✏️ What the size menu shows — same as the main site's size guide (size-guide.html). */
export const BRACELET_SIZE_INFO: Record<BraceletSize, { label: string; wrist: string; note?: string }> = {
  small: { label: 'Small', wrist: '14–15 cm' },
  medium: { label: 'Medium', wrist: '16–17 cm', note: 'Most popular' },
  large: { label: 'Large', wrist: '18–19 cm' },
  xl: { label: 'XL', wrist: '20–21 cm' },
};
