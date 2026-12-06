import { useEffect, useRef, useState } from 'react';
import { getItemSpriteUrl, resolveHeldItem, type HeldItemInfo } from '../data/itemsCatalog';
import type { AppLang } from '../data/journeyStore';

interface ItemChipProps {
  item: HeldItemInfo | string;
  lang?: AppLang;
  customReason?: string;
  compact?: boolean;
  showEffectInline?: boolean;
}

export function ItemChip({
  item,
  lang = 'pt',
  customReason,
  compact = false,
  showEffectInline = false
}: ItemChipProps) {
  const resolved: HeldItemInfo =
    typeof item === 'string' ? resolveHeldItem(item, customReason) : item;
  const [imgFailed, setImgFailed] = useState(false);
  const [open, setOpen] = useState(false);
  const wrapRef = useRef<HTMLSpanElement | null>(null);

  useEffect(() => {
    setImgFailed(false);
  }, [resolved.spriteSlug]);

  useEffect(() => {
    if (!open) return;
    const onDocClick = (e: MouseEvent) => {
      if (wrapRef.current && !wrapRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOpen(false);
    };
    document.addEventListener('mousedown', onDocClick);
    document.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('mousedown', onDocClick);
      document.removeEventListener('keydown', onKey);
    };
  }, [open]);

  const primaryName = lang === 'en' ? resolved.enName : resolved.ptName;
  const secondaryName =
    resolved.enName.toLowerCase() !== resolved.ptName.toLowerCase()
      ? lang === 'en'
        ? resolved.ptName
        : resolved.enName
      : '';
  const effectText = lang === 'en' ? resolved.effectEn : resolved.effectPt;

  return (
    <span
      ref={wrapRef}
      className={`item-chip-wrap${compact ? ' is-compact' : ''}`}
      onMouseEnter={() => setOpen(true)}
      onMouseLeave={() => setOpen(false)}
    >
      <button
        type="button"
        className="item-chip-btn"
        onClick={(e) => {
          e.stopPropagation();
          setOpen((v) => !v);
        }}
        aria-expanded={open}
        title={effectText}
      >
        <span className="item-chip-sprite-box" aria-hidden="true">
          {!imgFailed ? (
            <img
              src={getItemSpriteUrl(resolved.spriteSlug)}
              alt=""
              className="item-chip-sprite"
              loading="lazy"
              decoding="async"
              referrerPolicy="no-referrer"
              onError={() => setImgFailed(true)}
            />
          ) : (
            <svg width="16" height="16" viewBox="0 0 24 24" fill="none" className="item-chip-fallback-svg">
              <polygon
                points="12,2 20,8 17,20 7,20 4,8"
                stroke="currentColor"
                strokeWidth="2"
                fill="rgba(56, 189, 248, 0.2)"
              />
              <circle cx="12" cy="12" r="3" fill="currentColor" />
            </svg>
          )}
        </span>
        <span className="item-chip-label">{primaryName}</span>
        {!compact && secondaryName && <span className="item-chip-sub">({secondaryName})</span>}
        <span className="item-chip-info-dot" aria-hidden="true">i</span>
      </button>

      {open && (
        <div className="item-chip-tooltip" role="tooltip">
          <div className="item-chip-tooltip-head">
            <strong>{primaryName}</strong>
            <span className="item-chip-cat">{resolved.category}</span>
          </div>
          {secondaryName && <div className="item-chip-tooltip-en">{secondaryName}</div>}
          <p className="item-chip-tooltip-desc">{effectText}</p>
        </div>
      )}

      {showEffectInline && <span className="item-chip-inline-effect">{effectText}</span>}
    </span>
  );
}
