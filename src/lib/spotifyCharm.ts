/**
 * The Spotify charm sold on the main site (Custom Charms → "Spotify Charm",
 * Js_Folder/spotify-charm.js): a double charm with a song's Spotify code on a
 * panel in the album cover's colour. The customer pastes the song's link and
 * types the song and artist; the order carries them, so the owner can make
 * the charm from the code picture.
 *
 * Gold and silver are two products in the section "Spotify Charms" (known by
 * the section: they have no builder category until the builder sells them).
 */

export const SPOTIFY_SECTION = 'Spotify Charms';

export const isSpotifySection = (section: string | null | undefined) => section === SPOTIFY_SECTION;

/** `colour`: the panel (from the album cover); `ink`: the bars, white or black. */
export type SpotifyChoice = { track: string; song: string; artist: string; colour: string; ink: '#ffffff' | '#000000' };

/** A name as typed: one line, no control characters, at most 80 characters. */
const cleanName = (value: unknown) =>
  typeof value === 'string' ? value.replace(/[\u0000-\u001f\u007f]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 80) : '';

/** White bars on dark colours and black on light ones (the same rule as the shop's window). */
function inkFor(hex: string): '#ffffff' | '#000000' {
  const [r, g, b] = [1, 3, 5].map(i => {
    const v = parseInt(hex.slice(i, i + 2), 16) / 255;
    return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4;
  });
  const lum = 0.2126 * r + 0.7152 * g + 0.0722 * b;
  return 1.05 / (lum + 0.05) >= 2.6 ? '#ffffff' : '#000000';
}

/**
 * The song as the cart sent it, checked. Throws an Error with a
 * customer-readable message.
 */
export function readSpotifyChoice(value: unknown, label: string): SpotifyChoice {
  const v = (value && typeof value === 'object' ? value : {}) as Record<string, unknown>;
  const track = typeof v.track === 'string' ? v.track : '';
  const song = cleanName(v.song);
  const artist = cleanName(v.artist);
  if (!/^[A-Za-z0-9]{22}$/.test(track) || !song || !artist) {
    throw new Error(`The song for your "${label}" is missing. Please remove it from your cart and add it again.`);
  }
  const given = typeof v.colour === 'string' && /^#[0-9a-f]{6}$/i.test(v.colour);
  const colour = given ? (v.colour as string).toLowerCase() : '#1c2b4b';
  const ink = given && (v.ink === '#ffffff' || v.ink === '#000000') ? v.ink : inkFor(colour);
  return { track, song, artist, colour, ink };
}

/** The song on Spotify. */
export const spotifyLink = (choice: Pick<SpotifyChoice, 'track'>) => `https://open.spotify.com/track/${choice.track}`;

/**
 * Spotify's own picture of the song's code, in the charm's colours: a PNG
 * (640 wide, or up to 2000 for printing; the code is 4:1) or an SVG (sharp at any size).
 */
export const spotifyCodeUrl = (choice: Pick<SpotifyChoice, 'track' | 'colour' | 'ink'>, width = 640, format: 'png' | 'svg' = 'png') =>
  `https://scannables.scdn.co/uri/plain/${format}/${choice.colour.slice(1)}/${choice.ink === '#ffffff' ? 'white' : 'black'}/${width}/spotify:track:${choice.track}`;

/** "Espresso by Sabrina Carpenter" */
export const spotifyText = (choice: Pick<SpotifyChoice, 'song' | 'artist'>) => `${choice.song} by ${choice.artist}`;
