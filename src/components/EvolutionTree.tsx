import { ArrowRight } from 'lucide-react';
import type { SpriteMode } from '../data/dataStore';
import type { EvolutionNode } from '../types/pokemon';
import { formatDexNum } from '../utils/variantHelpers';
import { PokemonSprite } from './PokemonSprite';

interface EvolutionTreeProps {
  trees: EvolutionNode[];
  currentId: number;
  shiny?: boolean;
  spriteMode: SpriteMode;
  onSelectPokemon: (id: number) => void;
}

function EvoBranch({
  node,
  currentId,
  shiny,
  spriteMode,
  onSelectPokemon,
  isRoot
}: {
  node: EvolutionNode;
  currentId: number;
  shiny: boolean;
  spriteMode: SpriteMode;
  onSelectPokemon: (id: number) => void;
  isRoot?: boolean;
}) {
  const isCurrent = node.id === currentId;

  return (
    <div className="evo-branch">
      {!isRoot && (
        <div className="evo-edge">
          <div className="evo-cond-pill">
            <ArrowRight size={14} style={{ color: 'var(--accent)', flexShrink: 0 }} />
            <span>
              {node.condition || 'Evolução especial'}
              {node.fromForm ? ` (${node.fromForm})` : ''}
            </span>
          </div>
        </div>
      )}

      <button
        type="button"
        className={`evo-node-card${isCurrent ? ' current' : ''}`}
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
