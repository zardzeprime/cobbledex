import { memo } from 'react';
import { Compass, Lightbulb, Sparkles, Star } from 'lucide-react';
import type { SpriteMode } from '../data/dataStore';
import type { AppLang } from '../data/journeyStore';
import { TYPE_META } from '../data/typesChart';
import type { DexIndexItem } from '../types/pokemon';
import { getBiomePedestal } from '../utils/biomeTheme';
import { formatDexNum, RARITY_META } from '../utils/variantHelpers';
import { PokemonSprite } from './PokemonSprite';
import { TypeBadge } from './TypeBadge';

interface PokemonCardProps {
  item: DexIndexItem;
  isFav: boolean;
  spriteMode: SpriteMode;
  lang?: AppLang;
  compact?: boolean;
  onSelect: (item: DexIndexItem) => void;
  onToggleFav: (id: number) => void;
}

export const PokemonCard = memo(function PokemonCard({
  item,
  isFav,
  spriteMode,
  lang = 'pt',
  compact = false,
  onSelect,
  onToggleFav
}: PokemonCardProps) {
  const rarity = RARITY_META[item.rarity] || RARITY_META.common;
  const primaryBiome = item.biomes[0] || 'Especial / Evento';
  const primaryColor = TYPE_META[item.types[0]]?.color || '#22c55e';
  const secondaryColor = TYPE_META[item.types[1] || item.types[0]]?.color || primaryColor;
  const pedestal = getBiomePedestal(item.biomes, item.types);

  const handleKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === 'Enter' || e.key === ' ') {
      e.preventDefault();
      onSelect(item);
    }
  };

  if (compact) {
    return (
      <div
        role="button"
        tabIndex={0}
        className="dex-card compact"
        onClick={() => onSelect(item)}
        onKeyDown={handleKeyDown}
      >
        <span
          className="dex-card-accent"
          style={{ background: `linear-gradient(90deg, ${primaryColor}, ${secondaryColor})` }}
          aria-hidden="true"
        />

        <div className="dex-sprite-box">
          <div
            className="dex-sprite-aura"
            style={{ background: `radial-gradient(circle, ${primaryColor}, transparent 72%)` }}
          />
          <PokemonSprite
            dexId={item.id}
            name={item.name}
            cobblemonSlug={item.slug}
            showdownSlug={item.slug}
            implemented={item.implemented}
            mode={spriteMode}
          />
          <span className={`biome-pedestal ${pedestal}`} aria-hidden="true" />
        </div>

        <div className="dex-compact-body">
          <div className="dex-compact-head">
            <div style={{ display: 'flex', alignItems: 'center', gap: 6, minWidth: 0 }}>
              <span className="dex-num">{formatDexNum(item.id)}</span>
              <span className="dex-name" title={item.name} style={{ fontSize: '0.9rem' }}>
                {item.name}
              </span>
            </div>
            <button
              type="button"
              className={`fav-icon-btn ${isFav ? 'is-fav' : ''}`}
              aria-label={isFav ? `Remover ${item.name} dos favoritos` : `Favoritar ${item.name}`}
              onClick={(e) => {
                e.stopPropagation();
                onToggleFav(item.id);
              }}
            >
              <Star size={14} fill={isFav ? 'currentColor' : 'none'} />
            </button>
          </div>

          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 6 }}>
            <div className="types-row">
              {item.types.map((t) => (
                <TypeBadge key={t} type={t} size="sm" lang={lang} />
              ))}
            </div>
            <span className="pixel-font" style={{ fontSize: '0.58rem', color: 'var(--text-dim)' }}>
              BST {item.bst}
            </span>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div
      role="button"
      tabIndex={0}
      className="dex-card"
      onClick={() => onSelect(item)}
      onKeyDown={handleKeyDown}
    >
      <span
        className="dex-card-accent"
        style={{ background: `linear-gradient(90deg, ${primaryColor}, ${secondaryColor})` }}
        aria-hidden="true"
      />

      <div className="dex-card-top">
        <span className="dex-num">{formatDexNum(item.id)}</span>
        <div className="dex-card-top-right">
          {item.hasMega && (
            <span className="mini-tag mega" title="Possui Mega Evolução">
              MEGA
            </span>
          )}
          {item.hasRegional && (
            <span className="mini-tag regional" title="Possui Forma Regional">
              REG
            </span>
          )}
          {item.isPseudoLegendary && (
            <span className="mini-tag cobble" title="Pseudo-Lendário (600 BST)">
              600
            </span>
          )}
          {item.isFossil && (
            <span className="mini-tag regional" title="Pokémon Fóssil">
              FÓS
            </span>
          )}
          {(item.isLegendary || item.isMythical || item.isSubLegendary) && (
            <span
              className="mini-tag legend"
              title={
                item.isMythical
                  ? 'Mítico'
                  : item.isSubLegendary
                  ? 'Sub-Lendário'
                  : 'Lendário'
              }
            >
              ★
            </span>
          )}
          <button
            type="button"
            className={`fav-icon-btn ${isFav ? 'is-fav' : ''}`}
            aria-label={isFav ? `Remover ${item.name} dos favoritos` : `Favoritar ${item.name}`}
            onClick={(e) => {
              e.stopPropagation();
              onToggleFav(item.id);
            }}
          >
            <Star size={14} fill={isFav ? 'currentColor' : 'none'} />
          </button>
        </div>
      </div>

      <div className="dex-sprite-box">
        <div
          className="dex-sprite-aura"
          style={{ background: `radial-gradient(circle at 50% 52%, ${primaryColor}, transparent 70%)` }}
        />

        {(item.rideable || item.shoulderMountable || (item.lightLevel && item.lightLevel > 0)) && (
          <div className="dex-mc-icons">
            {item.rideable && (
              <span className="mc-mini-badge" title={`Montável (${(item.rideModes || []).join('/')})`}>
                <Compass size={11} />
              </span>
            )}
            {item.shoulderMountable && (
              <span className="mc-mini-badge shoulder" title="Pousa no Ombro no Minecraft">
                <Sparkles size={11} />
              </span>
            )}
            {item.lightLevel && item.lightLevel > 0 ? (
              <span className="mc-mini-badge light" title={`Emite Luz Nv. ${item.lightLevel}`}>
                <Lightbulb size={11} />
              </span>
            ) : null}
          </div>
        )}

        <PokemonSprite
          dexId={item.id}
          name={item.name}
          cobblemonSlug={item.slug}
          showdownSlug={item.slug}
          implemented={item.implemented}
          mode={spriteMode}
        />

        <span className="dex-bst-pill" title="Total de Status Base (BST)">
          BST {item.bst}
        </span>

        {/* Minecraft Biome Block Pedestal */}
        <span className={`biome-pedestal ${pedestal}`} title={`Bioma: ${primaryBiome}`} aria-hidden="true" />
      </div>

      <div className="dex-name" title={item.name}>
        {item.name}
      </div>

      <div className="types-row">
        {item.types.map((t) => (
          <TypeBadge key={t} type={t} size="sm" lang={lang} />
        ))}
      </div>

      <div className="dex-card-foot">
        <span className="biome-snippet" title={item.biomes.join(', ') || primaryBiome}>
          {primaryBiome}
        </span>
        <span className={`rarity-pill ${rarity.cls}`}>{rarity.label}</span>
      </div>
    </div>
  );
});
