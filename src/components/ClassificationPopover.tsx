import { useEffect, useRef, useState } from 'react';
import {
  getSpeciesClassifications,
  type ClassificationFlags,
  type SpeciesClassificationMeta
} from '../data/speciesClassification';
import type { AppLang } from '../data/journeyStore';

interface ClassificationBadgesProps {
  flags: ClassificationFlags;
  lang?: AppLang;
  compact?: boolean;
}

export function ClassificationBadges({ flags, lang = 'pt', compact = false }: ClassificationBadgesProps) {
  const badges = getSpeciesClassifications(flags);
  const [activeId, setActiveId] = useState<string | null>(null);
  const containerRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (!activeId) return;
    const onOutside = (e: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
        setActiveId(null);
      }
    };
    const onEsc = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setActiveId(null);
    };
    document.addEventListener('mousedown', onOutside);
    document.addEventListener('keydown', onEsc);
    return () => {
      document.removeEventListener('mousedown', onOutside);
      document.removeEventListener('keydown', onEsc);
    };
  }, [activeId]);

  const activeBadge: SpeciesClassificationMeta | undefined = badges.find((b) => b.id === activeId);

  return (
    <div ref={containerRef} className={`class-badges-wrap${compact ? ' is-compact' : ''}`}>
      {badges.map((b) => {
        const isOpen = activeId === b.id;
        return (
          <button
            key={b.id}
            type="button"
            className={`class-badge-btn${isOpen ? ' is-open' : ''}`}
            style={{
              color: b.color,
              background: b.bg,
              borderColor: b.border
            }}
            onClick={(e) => {
              e.stopPropagation();
              setActiveId(isOpen ? null : b.id);
            }}
            aria-expanded={isOpen}
            title={`Clique para entender a categoria ${b.labelPt}`}
          >
            <span className="class-badge-dot" style={{ background: b.color }} />
            <span>{lang === 'en' ? b.labelEn : b.labelPt}</span>
            {!compact && <span className="class-badge-q" aria-hidden="true">?</span>}
          </button>
        );
      })}

      {activeBadge && (
        <div className="class-popover" role="dialog" aria-label={activeBadge.labelPt}>
          <div className="class-popover-head">
            <div className="class-popover-title-row">
              <span className="class-badge-dot" style={{ background: activeBadge.color }} />
              <strong style={{ color: activeBadge.color }}>
                {lang === 'en' ? activeBadge.labelEn : activeBadge.labelPt}
              </strong>
              <span className="class-popover-tier">{activeBadge.rarityLabel}</span>
            </div>
            <button
              type="button"
              className="class-popover-close"
              onClick={() => setActiveId(null)}
              aria-label="Fechar explicação"
            >
              ✕
            </button>
          </div>
          <div className="class-popover-bst mono">Faixa de poder típica: {activeBadge.bstRange}</div>
          <p className="class-popover-body">
            {lang === 'en' ? activeBadge.summaryEn : activeBadge.summaryPt}
          </p>
          <div className="class-popover-note">
            <strong>Cobbleverse:</strong> {activeBadge.cobbleverseNote}
          </div>
        </div>
      )}
    </div>
  );
}
