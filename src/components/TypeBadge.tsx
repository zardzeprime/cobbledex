import { TYPE_META } from '../data/typesChart';
import type { PokemonType } from '../types/pokemon';

interface TypeBadgeProps {
  type: PokemonType;
  size?: 'sm' | 'md' | 'lg';
  labelPrefix?: string;
  multiplier?: string;
  onClick?: () => void;
  title?: string;
}

export function TypeBadge({
  type,
  size = 'md',
  labelPrefix,
  multiplier,
  onClick,
  title
}: TypeBadgeProps) {
  const meta = TYPE_META[type];
  if (!meta) return null;

  const style = {
    color: meta.color,
    background: meta.bg,
    borderColor: meta.border
  };

  const cls = `type-badge${size === 'sm' ? ' sm' : size === 'lg' ? ' lg' : ''}`;
  const label = labelPrefix ? `${labelPrefix} ${meta.pt}` : meta.pt;

  const content = (
    <>
      <span className="type-badge-dot" aria-hidden="true" />
      <span>{label}</span>
      {multiplier && <span className="mono">{multiplier}</span>}
    </>
  );

  if (onClick) {
    return (
      <button type="button" className={cls} style={style} onClick={onClick} title={title || label}>
        {content}
      </button>
    );
  }

  return (
    <span className={cls} style={style} title={title || label}>
      {content}
    </span>
  );
}
