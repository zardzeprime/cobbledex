import { Apple, Box, Flame, Gem, Gift, Shield, Sparkles } from 'lucide-react';
import type { PokemonDrop } from '../types/pokemon';

interface MinecraftDropsGridProps {
  drops: PokemonDrop[];
  dropsAmount?: number;
  onSearchDrop?: (itemName: string) => void;
}

function getDropVisual(drop: PokemonDrop): { color: string; icon: 'berry' | 'gem' | 'fire' | 'shield' | 'sparkle' | 'box'; modLabel: string } {
  const id = (drop.itemId || drop.item).toLowerCase();
  const modLabel = drop.mod === 'minecraft' ? 'Minecraft' : 'Cobblemon';

  if (/berry|apple|seed|melon|sugar|honey|kelp|carrot|potato|wheat|cake|milk/.test(id)) {
    return { color: '#4ade80', icon: 'berry', modLabel };
  }
  if (/stone|gem|diamond|emerald|amethyst|prismarine|crystal|pearl|heart_of_the_sea|shard|nugget|ingot|ore|lapis|redstone|quartz/.test(id)) {
    return { color: '#38bdf8', icon: 'gem', modLabel };
  }
  if (/blaze|magma|charcoal|coal|fire|flame|lava|gunpowder/.test(id)) {
    return { color: '#fb923c', icon: 'fire', modLabel };
  }
  if (/ball|band|belt|vest|coat|claw|fang|scale|plate|shell|armor|helmet|shield/.test(id)) {
    return { color: '#c084fc', icon: 'shield', modLabel };
  }
  if (/dust|powder|star|glow|orb|eye|tear|membrane|feather|wing|silk|wool|leather|bone|slime/.test(id)) {
    return { color: '#facc15', icon: 'sparkle', modLabel };
  }
  return { color: '#94a3b8', icon: 'box', modLabel };
}

function DropIcon({ kind, color }: { kind: ReturnType<typeof getDropVisual>['icon']; color: string }) {
  switch (kind) {
    case 'berry':
      return <Apple size={20} color={color} />;
    case 'gem':
      return <Gem size={20} color={color} />;
    case 'fire':
      return <Flame size={20} color={color} />;
    case 'shield':
      return <Shield size={20} color={color} />;
    case 'sparkle':
      return <Sparkles size={20} color={color} />;
    default:
      return <Box size={20} color={color} />;
  }
}

export function MinecraftDropsGrid({ drops, dropsAmount, onSearchDrop }: MinecraftDropsGridProps) {
  if (!drops || drops.length === 0) {
    return (
      <div className="panel-sub" style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
        <Gift size={14} />
        <span>Este Pokémon não possui drops cadastrados no Cobblemon base.</span>
      </div>
    );
  }

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
      {dropsAmount ? (
        <div className="panel-sub">
          Sorteia até <strong className="mono">{dropsAmount}</strong> item(ns) ao derrotar ou capturar no Minecraft
          {onSearchDrop ? ' · Clique em um item para buscar quem mais dropa ele' : ''}
        </div>
      ) : null}

      <div className="mc-drops-grid">
        {drops.map((d, idx) => {
          const vis = getDropVisual(d);
          const isGuaranteed = d.chance === '100%';
          const displayName = d.ptName ? d.ptName : d.item;
          const secondary = d.ptName && d.ptName.toLowerCase() !== d.item.toLowerCase()
            ? `${d.item} · ${vis.modLabel}`
            : vis.modLabel;

          const inner = (
            <>
              <div className="mc-item-cube" style={{ borderColor: `${vis.color}66` }}>
                <DropIcon kind={vis.icon} color={vis.color} />
                <span className="mc-stack-qty">{d.qty}</span>
              </div>
              <div className="mc-drop-info">
                <span className="mc-drop-name">{displayName}</span>
                <span className="mc-drop-sub" title={d.itemId || d.item}>
                  {secondary}
                </span>
              </div>
              <span className={`mc-chance-pill${isGuaranteed ? ' guaranteed' : ''}`}>
                {d.chance}
              </span>
            </>
          );

          if (onSearchDrop) {
            return (
              <button
                key={`${d.itemId || d.item}-${idx}`}
                type="button"
                className="mc-drop-slot"
                style={{ textAlign: 'left' }}
                onClick={() => onSearchDrop(displayName)}
                title={`Buscar todos os Pokémon que dropam ${displayName}`}
              >
                {inner}
              </button>
            );
          }

          return (
            <div key={`${d.itemId || d.item}-${idx}`} className="mc-drop-slot">
              {inner}
            </div>
          );
        })}
      </div>
    </div>
  );
}
