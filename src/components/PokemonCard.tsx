import { memo } from 'react';
import { Star } from 'lucide-react';
import type { SpriteMode } from '../data/dataStore';
import type { DexIndexItem } from '../types/pokemon';
import { formatDexNum, RARITY_META } from '../utils/variantHelpers';
import { PokemonSprite } from './PokemonSprite';
import { TypeBadge } from './TypeBadge';

interface PokemonCardProps {
  item: DexIndexItem;
  isFav: boolean;
  spriteMode: SpriteMode;
  onSelect: (item: DexIndexItem) => void;
  onToggleFav: (id: number) => void;
}

export const PokemonCard = memo(function PokemonCard({
  item,
  isFav,
  spriteMode,
  onSelect,
  onToggleFav
}: PokemonCardProps) {
  const rarity = RARITY_META[item.rarity] || RARITY_META.common;
  const primaryBiome = item.biomes[0] || 'Overworld';

  return (
    <div
      role="button"
      tabIndex={0}
      className="dex-card"
      onClick={() => onSelect(item)}
      onKeyDown={(e) => {
        if (e.key === 'Enter' || e.key === ' ') {
          e.preventDefault();
          onSelect(item);
        }
      }}
    >
      <div className="dex-card-top">
        <span className="dex-num">{formatDexNum(item.id)}</span>
        <button
          type="button"
          className={`fav-icon-btn ${isFav ? 'is-fav' : ''}`}
          aria-label={isFav ? `Remover ${item.name} dos favoritos` : `Favoritar ${item.name}`}
          onClick={(e) => {
            e.stopPropagation();
            onToggleFav(item.id);
          }}
        >
          <Star size={15} fill={isFav ? 'currentColor' : 'none'} />
        </button>
      </div>

      <div className="dex-sprite-box">
        <PokemonSprite
          dexId={item.id}
          name={item.name}
          cobblemonSlug={item.slug}
          showdownSlug={item.slug}
          mode={spriteMode}
        />
        <div className="dex-card-badges">
          {item.hasMega && <span className="mini-tag mega">M</span>}
          {item.hasRegional && <span className="mini-tag regional">R</span>}
          {(item.isLegendary || item.isMythical) && <span className="mini-tag legend">★</span>}
        </div>
      </div>

      <div className="dex-name" title={item.name}>
        {item.name}
      </div>

      <div className="types-row">
        {item.types.map((t) => (
          <TypeBadge key={t} type={t} size="sm" />
        ))}
      </div>

      <div className="dex-card-foot">
        <span className="biome-snippet" title={item.biomes.join(', ')}>
          {primaryBiome}
        </span>
        <span className={`rarity-pill ${rarity.cls}`}>{rarity.label}</span>
      </div>
    </div>
  );
});
