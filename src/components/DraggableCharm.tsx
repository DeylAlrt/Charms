import { useState } from "react";
import Image from "next/image";
import { isCharmSoldOut, type Charm } from './charmEditorUtils';
import { thumbUrl } from './charmEditor/stripImages';
import { isSpotifyCategory } from './charmEditor/spotify';
import { SpotifyTile } from './charmEditor/SpotifyCharm';

type DraggableCharmProps = {
  charm: Charm;
  onTap?: (charm: Charm) => void;
  /** Called the moment the charm is pressed, before the tap completes (to start loading things early). */
  onPress?: (charm: Charm) => void;
  /** Starts a Spotify charm's tile at a different colour from its neighbour's (seconds). */
  delay?: number;
};

/**
 * A Spotify tile's width over its 2 columns: from the left edge of the tile in its
 * first column to the right edge of the tile in its second, so it lines up with the
 * tiles above and below. Half the 2 columns + half the gap (gap-2) + one tile
 * (its picture plus p-2: 4rem, sm 4.5rem, md 5rem).
 */
const WIDE_TILE = 'mx-auto w-[calc(50%+4.25rem)] sm:w-[calc(50%+4.75rem)] md:w-[calc(50%+5.25rem)]';

export default function DraggableCharm({ charm, onTap, onPress, delay = 0 }: DraggableCharmProps) {
  // A Spotify charm is a double charm (it takes 2 spots): a wide tile over 2 columns
  const spotify = isSpotifyCategory(charm.category);
  const isSoldOut = isCharmSoldOut(charm.filename);
  // Which picture has finished loading, so a swapped-in charm shimmers again until it arrives
  const [loadedImg, setLoadedImg] = useState<string | null>(null);
  const src = thumbUrl(charm.filename);

  return (
    <button
      type="button"
      onPointerDown={() => !isSoldOut && onPress?.(charm)}
      onClick={() => !isSoldOut && onTap?.(charm)}
      className={`relative group ${spotify ? 'col-span-2 justify-self-stretch' : ''} ${isSoldOut ? 'cursor-not-allowed' : 'cursor-pointer'} border-0 bg-transparent p-0`}
      style={{ touchAction: 'manipulation', WebkitTouchCallout: 'none', WebkitUserSelect: 'none', userSelect: 'none' }}
    >
      <div
        className={`
          relative overflow-hidden rounded-lg shadow-md flex flex-col items-center
          p-2 ${spotify ? WIDE_TILE : ''}
          bg-white
          transition-[translate,scale,box-shadow] duration-200
          ${isSoldOut ? 'grayscale opacity-60' : 'group-hover:-translate-y-1 group-hover:shadow-lg group-active:scale-90'}
        `}
      >
        {spotify ? (
          <span role="img" aria-label={isSoldOut ? `${charm.displayName} (sold out)` : charm.displayName} className="w-full h-12 sm:h-14 md:h-16 flex items-center justify-center">
            <SpotifyTile filename={charm.filename} delay={delay} className="w-[94%]" />
          </span>
        ) : (
        <Image
          src={src}
          alt={isSoldOut ? `${charm.displayName || charm.filename} (sold out)` : (charm.displayName || charm.filename)}
          width={120}
          height={120}
          className={`w-12 h-12 sm:w-14 sm:h-14 md:w-16 md:h-16 object-contain select-none ${loadedImg === src ? '' : 'sk'}`}
          unoptimized
          draggable={false}
          onLoad={() => setLoadedImg(src)}
          onError={() => setLoadedImg(src)}
          // A picture that finished loading before the page was ready never fires onLoad
          ref={(el) => { if (el?.complete && loadedImg !== src) setLoadedImg(src); }}
          style={{
            WebkitTouchCallout: 'none',
            WebkitUserSelect: 'none',
            userSelect: 'none',
          }}
          onContextMenu={(e) => e.preventDefault()}
        />
        )}

        {isSoldOut && (
          <div className="absolute inset-0 flex items-center justify-center pointer-events-none">
            <Image
              src="/Sold Out.png"
              alt=""
              width={100}
              height={100}
              className="w-full h-full object-contain px-3 drop-shadow-2xl"
              unoptimized
            />
          </div>
        )}
      </div>
    </button>
  );
}
