import { ArrowRight } from 'lucide-react';
import type { SpriteMode } from '../data/dataStore';
import type { EvolutionNode } from '../types/pokemon';
import { formatDexNum } from '../utils/formatters';
import { PokemonSprite } from './PokemonSprite';

interface EvolutionTreeProps {
  roots: EvolutionNode[];
  currentId: number;
  shiny: boolean;
  spriteMode: SpriteMode;
  onSelectPokemon: (id: number) => void;
}

function EvoNodeBranch({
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
    <div className="evo-stage-row">
      {!isRoot && (
        <div className="evo-arrow-box">
          <ArrowRight size={15} color="var(--accent)" />
          <span>{node.condition || 'Evolução especial'}</span>
          {node.fromForm && (
            <span style={{ fontSize: '0.66rem', color: 'var(--accent-2)' }}>
              De: {node.fromForm}
            </span>
          )}
        </div>
      )}

      <button
        type="button"
        className={`evo-node-btn${isCurrent ? ' current' : ''}`}
        onClick={() => onSelectPokemon(node.id)}
      >
        <div className="evo-node-sprite">
          <PokemonSprite
            dexId={node.id}
            name={node.name}
            cobblemonSlug={node.slug}
            showdownSlug={node.slug}
            shiny={shiny}
            mode={spriteMode}
            size={56}
          />
        </div>
        <span className="evo-node-name">{node.name}</span>
        <span className="evo-node-sub mono">
          {formatDexNum(node.id)}
          {node.formHint ? ` · ${node.formHint}` : ''}
        </span>
      </button>

      {node.children.length > 0 && (
        <div className="evo-children-col">
          {node.children.map((child, idx) => (
            <EvoNodeBranch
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
  roots,
  currentId,
  shiny,
  spriteMode,
  onSelectPokemon
}: EvolutionTreeProps) {
  if (!roots.length) {
    return (
      <p style={{ margin: 0, fontSize: '0.86rem', color: 'var(--text-muted)' }}>
        Este Pokémon não possui linha evolutiva registrada.
      </p>
    );
  }

  const singleOnly = roots.length === 1 && roots[0].children.length === 0;

  return (
    <div className="evo-tree">
      {roots.map((root, idx) => (
        <EvoNodeBranch
          key={`${root.id}-${idx}`}
          node={root}
          currentId={currentId}
          shiny={shiny}
          spriteMode={spriteMode}
          onSelectPokemon={onSelectPokemon}
          isRoot
        />
      ))}
      {singleOnly && (
        <p style={{ margin: 0, fontSize: '0.8rem', color: 'var(--text-dim)' }}>
          Espécie de estágio único (não evolui para ou de outro Pokémon).
        </p>
      )}
    </div>
  );
}
