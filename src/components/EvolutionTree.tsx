import { ArrowRight } from 'lucide-react';
import type { SpriteMode } from '../data/dataStore';
import { extractMinEvolutionLevel } from '../data/journeyStore';
import type { EvolutionNode } from '../types/pokemon';
import { formatDexNum } from '../utils/variantHelpers';
import { PokemonSprite } from './PokemonSprite';

interface EvolutionTreeProps {
  trees: EvolutionNode[];
  currentId: number;
  shiny?: boolean;
  spriteMode: SpriteMode;
  levelCapEnabled?: boolean;
  levelCap?: number;
  onSelectPokemon: (id: number) => void;
}

function EvoBranch({
  node,
  currentId,
  shiny,
  spriteMode,
  levelCapEnabled,
  levelCap,
  onSelectPokemon,
  isRoot
}: {
  node: EvolutionNode;
  currentId: number;
  shiny: boolean;
  spriteMode: SpriteMode;
  levelCapEnabled: boolean;
  levelCap: number;
  onSelectPokemon: (id: number) => void;
  isRoot?: boolean;
}) {
  const isCurrent = node.id === currentId;
  const reqLevel = !isRoot ? extractMinEvolutionLevel(node.condition) : null;
  const isLockedByCap = Boolean(levelCapEnabled && reqLevel !== null && reqLevel > levelCap);
  const isUnlockedByCap = Boolean(levelCapEnabled && reqLevel !== null && reqLevel <= levelCap);

  return (
    <div className="evo-branch">
      {!isRoot && (
        <div className="evo-edge">
          <div className="evo-cond-pill">
            <ArrowRight size={14} style={{ color: isLockedByCap ? '#f87171' : 'var(--accent)', flexShrink: 0 }} />
            <span>
              {node.condition || 'Evolução especial'}
              {node.fromForm ? ` (${node.fromForm})` : ''}
            </span>
            {isLockedByCap && (
              <span className="cap-badge-locked" title={`Excede seu Level Cap atual (Nv. ${levelCap})`}>
                🔒 Cap {levelCap}
              </span>
            )}
            {isUnlockedByCap && (
              <span className="cap-badge-ok" title={`Acessível dentro do Level Cap (Nv. ${levelCap})`}>
                ✓ Cap OK
              </span>
            )}
          </div>
        </div>
      )}

      <button
        type="button"
        className={`evo-node-card${isCurrent ? ' current' : ''}${isLockedByCap ? ' evo-node-locked' : ''}`}
        onClick={() => onSelectPokemon(node.id)}
      >
        <PokemonSprite
          dexId={node.id}
          name={node.name}
          cobblemonSlug={node.slug}
          showdownSlug={node.slug}
          shiny={shiny}
          mode={spriteMode}
        />
        <div style={{ textAlign: 'left', display: 'flex', flexDirection: 'column', gap: 2 }}>
          <span style={{ fontWeight: 800, fontSize: '0.86rem' }}>{node.name}</span>
          <span className="mono" style={{ fontSize: '0.7rem', color: 'var(--text-dim)' }}>
            {formatDexNum(node.id)}
            {node.formHint ? ` · ${node.formHint}` : ''}
          </span>
        </div>
      </button>

      {node.children.length > 0 && (
        <div className="evo-children">
          {node.children.map((child, idx) => (
            <EvoBranch
              key={`${child.id}-${child.condition || idx}`}
              node={child}
              currentId={currentId}
              shiny={shiny}
              spriteMode={spriteMode}
              levelCapEnabled={levelCapEnabled}
              levelCap={levelCap}
              onSelectPokemon={onSelectPokemon}
            />
          ))}
        </div>
      )}
    </div>
  );
}

export function EvolutionTree({
  trees,
  currentId,
  shiny = false,
  spriteMode,
  levelCapEnabled = false,
  levelCap = 100,
  onSelectPokemon
}: EvolutionTreeProps) {
  if (!trees.length) {
    return (
      <div className="panel-sub">
        Este Pokémon não possui linha evolutiva registrada.
      </div>
    );
  }

  const isSingleStage = trees.length === 1 && trees[0].children.length === 0;

  return (
    <div className="evo-tree">
      {trees.map((root, idx) => (
        <EvoBranch
          key={`${root.id}-${idx}`}
          node={root}
          currentId={currentId}
          shiny={shiny}
          spriteMode={spriteMode}
          levelCapEnabled={levelCapEnabled}
          levelCap={levelCap}
          onSelectPokemon={onSelectPokemon}
          isRoot
        />
      ))}
      {isSingleStage && (
        <div className="panel-sub">
          Espécie de estágio único — não evolui para nem de outro Pokémon.
        </div>
      )}
    </div>
  );
}
