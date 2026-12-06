import { TYPE_META, getTypeLabel } from '../data/typesChart';
import type { AppLang } from '../data/journeyStore';
import type { PokemonType } from '../types/pokemon';
import { TypeIcon } from './TypeIcon';

interface TypeBadgeProps {
  type: PokemonType;
  size?: 'sm' | 'md' | 'lg';
  lang?: AppLang;
  labelPrefix?: string;
  multiplier?: string;
  onClick?: () => void;
  title?: string;
  active?: boolean;
}

export function TypeBadge({
  type,
  size = 'md',
  lang = 'pt',
  labelPrefix,
  multiplier,
  onClick,
  title,
  active = false
}: TypeBadgeProps) {
  const meta = TYPE_META[type];
  if (!meta) return null;

  const style = {
    color: meta.color,
    background: active ? meta.border : meta.bg,
    borderColor: meta.border
  };

  const cls = `type-badge${size === 'sm' ? ' sm' : size === 'lg' ? ' lg' : ''}${active ? ' is-active' : ''}`;
  const typeName = getTypeLabel(type, lang);
  const label = labelPrefix ? `${labelPrefix} ${typeName}` : typeName;
  const iconSize = size === 'sm' ? 11 : size === 'lg' ? 15 : 13;

  const content = (
    <>
      <TypeIcon type={type} size={iconSize} />
      <span>{label}</span>
      {multiplier && <span className="mono type-badge-mult">{multiplier}</span>}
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
