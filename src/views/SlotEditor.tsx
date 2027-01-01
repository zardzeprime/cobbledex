import { useEffect, useMemo, useState, type ReactNode } from 'react';
import { loadPokemonDetail } from '../data/dataStore';
import { HELD_ITEMS_CATALOG, resolveHeldItem } from '../data/itemsCatalog';
import { game, itemExists } from '../data/game';
import { ALL_TYPES } from '../data/typesChart';
import { NATURES, STAT_LABELS, calcStat, getBuilds, learnset, natureText, variantOf, type Build, type Six } from '../brain/builds';
import { abilityName, moveName, useApp } from '../lib';
import type { ActiveVariant, PokemonDetail, PokemonType } from '../types/pokemon';
import { MoveTag, NumberField, SearchBox, Sprite } from '../ui';
import { buildVariantsList } from '../utils/variantHelpers';

/** Campos comuns entre o time e a calculadora. */
export interface EditSet { variantKey: string; abilityId: string; itemId: string; nature: string; evs: Six; tera: PokemonType | null; moves: string[]; level: number }
export const ZERO: Six = [0, 0, 0, 0, 0, 0];

export function useDetail(id: number | undefined) {
  const [p, setP] = useState<PokemonDetail | null>(null);
  useEffect(() => { let on = true; setP(null); if (id) loadPokemonDetail(id).then((d) => on && setP(d)); return () => { on = false; }; }, [id]);
  return p && p.id === id ? p : null;
}

export const fromBuild = (b: Build, prev: EditSet): EditSet => ({ ...prev, abilityId: b.ability, itemId: b.item, nature: b.nature, evs: b.evs, tera: b.tera, moves: [0, 1, 2, 3].map((i) => b.moves[i] || '') });

export function EvEditor({ v, evs, level, nature, onChange }: { v: ActiveVariant; evs: Six; level: number; nature: string; onChange: (e: Six) => void }) {
  const used = evs.reduce((a, b) => a + b, 0);
  return (
    <div className="evs">
      {STAT_LABELS.map((l, i) => {
        const [up, down] = NATURES[nature] || [0, 0];
        const cls = i && up !== down ? (i === up ? 'up' : i === down ? 'down' : '') : '';
        return (
          <label key={l} className="ev"><span className={cls}>{l}</span>
            <input type="range" min={0} max={252} step={4} value={evs[i]} aria-label={`EVs de ${l}`}
              onChange={(e) => { const n = evs.slice() as Six; n[i] = Math.min(Number(e.target.value), Math.floor((510 - (used - evs[i])) / 4) * 4); onChange(n); }} />
            <small>{evs[i]}</small><b>{calcStat(i, v.stats[i], 31, evs[i], level, nature)}</b></label>
        );
      })}
      <p className="muted small">{510 - used >= 4 ? `Sobram ${Math.floor((510 - used) / 4) * 4} EVs` : 'EVs completos'}. Valores finais com IV 31.</p>
    </div>
  );
}

function MovePick({ v, value, taken, onChange, cap }: { v: ActiveVariant; value: string; taken: string[]; onChange: (id: string) => void; cap?: number }) {
  const { db, settings } = useApp();
  const [open, setOpen] = useState(false);
  const [q, setQ] = useState('');
  const list = useMemo(() => {
    if (!open) return [];
    const n = q.trim().toLowerCase();
    return [...learnset(v, cap).entries()].filter(([id]) => { const m = db.moves[id]; return m && !taken.includes(id) && (!n || `${m[0]} ${m[8] || ''} ${m[1]} ${m[7]}`.toLowerCase().includes(n)); })
      .sort((a, b) => {
        const s = (id: string) => { const m = db.moves[id]; return m[3] * (v.types.includes(m[1]) && m[2] !== 'T' ? 1.5 : 1); };
        return s(b[0]) - s(a[0]);
      });
  }, [open, q, v, taken, db, cap]);
  return (
    <div className="movepick">
      <button type="button" className="movepick-b" aria-expanded={open} onClick={() => setOpen((o) => !o)}>{value ? <MoveTag id={value} /> : <span className="ghost">Escolher golpe</span>}</button>
      {open && (
        <div className="movepick-pop">
          <SearchBox value={q} onChange={setQ} placeholder="Golpe, tipo ou efeito" autoFocus onEnter={() => { if (list[0]) { onChange(list[0][0]); setOpen(false); } }} />
          <ul>
            {value && <li><button type="button" onClick={() => { onChange(''); setOpen(false); }}>Tirar golpe</button></li>}
            {list.slice(0, 80).map(([id, how]) => <li key={id}><button type="button" title={db.moves[id][7]} aria-label={moveName(db, id, settings.lang)} onClick={() => { onChange(id); setOpen(false); setQ(''); }}><MoveTag id={id} /><small>{how}</small></button></li>)}
            {!list.length && <li className="muted">Nenhum golpe com esse nome.</li>}
          </ul>
        </div>
      )}
    </div>
  );
}

export function SetEditor({ p, set, onChange, note }: { p: PokemonDetail; set: EditSet; onChange: (s: EditSet) => void; /** aparece logo abaixo dos golpes */ note?: ReactNode }) {
  const { db, settings, levelCap } = useApp();
  const v = variantOf(p, set.variantKey);
  const variants = useMemo(() => buildVariantsList(p).filter((x) => !/bias$|-totem$/.test(x.showdownSlug)), [p]);
  const builds = useMemo(() => getBuilds(p, v, db, { levelCap }), [p, v, db, levelCap]);
  const up = (x: Partial<EditSet>) => onChange({ ...set, ...x });
  const item = set.itemId ? resolveHeldItem(set.itemId) : null;
  const stone = builds.find((b) => /ite( [XYZ])?$/.test(b.item))?.item;
  const items = [...new Set([...(stone ? [stone] : []), ...(item ? [item.enName] : []), ...HELD_ITEMS_CATALOG.map((i) => i.enName).filter(itemExists)])];
  return (
    <div className="seted">
      <div className="seted-h">
        <Sprite id={p.id} slug={v.showdownSlug} isBase={v.key === 'base'} size={96} />
        <div>
          <h3>{p.name}</h3>
          <div className="row">
            {variants.length > 1 && <label className="field"><span>Forma</span><select value={v.key} onChange={(e) => { const nv = variantOf(p, e.target.value); const b = getBuilds(p, nv, db, { levelCap })[0]; onChange(b ? fromBuild(b, { ...set, variantKey: nv.key }) : { ...set, variantKey: nv.key }); }}>{variants.map((x) => <option key={x.key} value={x.key}>{x.label}</option>)}</select></label>}
            <NumberField label="Nível" value={set.level} min={1} max={100} onChange={(level) => up({ level })} />
          </div>
        </div>
      </div>
      {builds.length > 0 && <div className="row wrap"><span className="muted small">Builds prontas:</span>{builds.map((b, i) => <button key={i} type="button" className="chip" onClick={() => onChange(fromBuild(b, set))}>{b.title} · {b.item}</button>)}</div>}
      <div className="seted-moves">{[0, 1, 2, 3].map((i) => <MovePick key={i} v={v} cap={levelCap} value={set.moves[i] || ''} taken={set.moves} onChange={(id) => up({ moves: [0, 1, 2, 3].map((k) => (k === i ? id : set.moves[k] || '')) })} />)}</div>
      {note}
      <div className="seted-grid">
        <label className="field"><span>Ability</span><select value={set.abilityId} onChange={(e) => up({ abilityId: e.target.value })}>{!v.abilities.some((a) => a.id === set.abilityId) && <option value={set.abilityId}>Escolher</option>}{v.abilities.filter((a, i, l) => l.findIndex((x) => x.id === a.id) === i).map((a) => <option key={a.id} value={a.id}>{abilityName(db, a.id, settings.lang)}{a.hidden ? ' (oculta)' : ''}</option>)}</select></label>
        <label className="field"><span>Item</span><select value={item?.enName || ''} onChange={(e) => up({ itemId: e.target.value })}><option value="">Nenhum</option>{items.map((n) => <option key={n} value={n}>{settings.lang === 'en' ? n : resolveHeldItem(n).ptName}</option>)}</select></label>
        <label className="field"><span>Nature</span><select value={set.nature} onChange={(e) => up({ nature: e.target.value })}>{Object.keys(NATURES).sort().map((n) => <option key={n} value={n}>{n} ({natureText(n)})</option>)}</select></label>
        {game.tera && <label className="field"><span>Tera</span><select value={set.tera || ''} onChange={(e) => up({ tera: (e.target.value || null) as PokemonType | null })}><option value="">Nenhum</option>{ALL_TYPES.map((t) => <option key={t} value={t}>{t[0].toUpperCase() + t.slice(1)}</option>)}</select></label>}
      </div>
      {(db.abilities[set.abilityId] || item) && <p className="muted small">{db.abilities[set.abilityId]?.[1]} {item && <><b>{settings.lang === 'en' ? item.enName : item.ptName}:</b> {item.effectPt}</>}</p>}
      <EvEditor v={v} evs={set.evs} level={set.level} nature={set.nature} onChange={(evs) => up({ evs })} />
    </div>
  );
}
