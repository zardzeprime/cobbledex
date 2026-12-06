import { useEffect, useMemo, useState } from 'react';
import type { SpriteMode } from '../data/dataStore';
import { buildSpriteChain, type SpriteCandidate } from '../utils/sprites';

interface PokemonSpriteProps {
  dexId: number;
  name: string;
  cobblemonSlug: string;
  showdownSlug: string;
  shiny?: boolean;
  isBaseForm?: boolean;
  implemented?: boolean;
  mode?: SpriteMode;
  className?: string;
  eager?: boolean;
  onSourceResolved?: (source: SpriteCandidate['source'] | 'Offline') => void;
}

export function PokemonSprite({
  dexId,
  name,
  cobblemonSlug,
  showdownSlug,
  shiny = false,
  isBaseForm = true,
  implemented = true,
  mode = 'cobblemon',
  className = 'dex-sprite-img',
  eager = false,
  onSourceResolved
}: PokemonSpriteProps) {
  const chain = useMemo(
    () => buildSpriteChain({ dexId, cobblemonSlug, showdownSlug, shiny, isBaseForm, implemented, mode }),
    [dexId, cobblemonSlug, showdownSlug, shiny, isBaseForm, implemented, mode]
  );

  const [idx, setIdx] = useState(0);
  const [exhausted, setExhausted] = useState(false);

  useEffect(() => {
    setIdx(0);
    setExhausted(false);
  }, [chain]);

  const current = chain[idx];

  const advanceFallback = () => {
    if (idx + 1 < chain.length) {
      setIdx(idx + 1);
    } else {
      setExhausted(true);
      onSourceResolved?.('Offline');
    }
  };

  if (exhausted || !current) {
    return (
      <div
        className={className}
        style={{
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          flexDirection: 'column',
          color: 'var(--text-dim)',
          fontSize: '0.72rem',
          gap: 4
        }}
        aria-label={name}
      >
        <svg width="42" height="42" viewBox="0 0 64 64" fill="none">
          <circle cx="32" cy="32" r="26" stroke="currentColor" strokeWidth="4" opacity="0.45" />
          <line x1="6" y1="32" x2="58" y2="32" stroke="currentColor" strokeWidth="4" opacity="0.45" />
          <circle cx="32" cy="32" r="7" fill="currentColor" opacity="0.5" />
        </svg>
        <span className="mono">#{dexId}</span>
      </div>
    );
  }

  const isPixel = mode === 'animated' && !current.animated && current.source !== 'Cobblemon' && current.url.includes('/gen5');

  return (
    <img
      key={current.url}
      src={current.url}
      alt={shiny ? `${name} Shiny` : name}
      className={`${className}${isPixel ? ' pixelated' : ''}`}
      loading={eager ? 'eager' : 'lazy'}
      decoding="async"
      referrerPolicy="no-referrer"
      onLoad={(e) => {
        // cobblemon.tools returns HTTP 200 with a 96x96 (340B) substitute placeholder for unrendered Pokémon
        // while all real Cobblemon voxel sprites are 256x256. Detect and fall back seamlessly!
        if (
          current.source === 'Cobblemon' &&
          (e.currentTarget.naturalWidth <= 96 || e.currentTarget.naturalHeight <= 96)
        ) {
          advanceFallback();
          return;
        }
        onSourceResolved?.(current.source);
      }}
      onError={advanceFallback}
    />
  );
}
