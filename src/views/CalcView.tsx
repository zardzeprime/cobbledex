import { game, isCobblemon } from '../data/game';
import { useEffect, useMemo, useState } from 'react';
import { ArrowLeftRight, Search } from 'lucide-react';
import { duel, hitsOf, makeFighter, speedOf, type FieldOpts, type Fighter } from '../brain/battle';
import { calcStat, getBuilds, NATURES, natureText, STAT_LABELS, variantOf, type Six } from '../brain/builds';
import { ALL_TYPES, getAttackMultiplier } from '../data/typesChart';
import { resolveHeldItem } from '../data/itemsCatalog';
import { load, moveName, save, useApp } from '../lib';
import type { PokemonDetail, PokemonType } from '../types/pokemon';
import { MoveTag, PokemonPicker, Seg, Sprite, TypeChip } from '../ui';
import { buildVariantsList } from '../utils/variantHelpers';
import { CatchCalc } from './Catch';
import { TypeMatchups } from './Matchups';
import { EvEditor, SetEditor, ZERO, fromBuild, useDetail, type EditSet } from './SlotEditor';

const TABS = ([['dano', 'Dano'], ['status', 'Status'], ['captura', 'Captura'], ['tipos', 'Tipos']] as [string, string][]).filter(([id]) => id !== 'captura' || isCobblemon);
export default function CalcView() {
  const { route, go } = useApp();
  const tab = TABS.some(([t]) => t === route.tab) ? route.tab! : 'dano';
  return (
    <section className="page">
      <div className="page-h"><h1>Calculadoras</h1><div className="tabs" role="tablist">{TABS.map(([id, l]) => <button key={id} type="button" role="tab" aria-selected={tab === id} onClick={() => go(`/calculadoras/${id}`)}>{l}</button>)}</div></div>
      {tab === 'dano' && <Damage />}{tab === 'status' && <Stats />}{tab === 'captura' && <Capture />}{tab === 'tipos' && <Types />}
    </section>
  );
}

function PokeButton({ p, label, onPick }: { p: PokemonDetail | null; label: string; onPick: (id: number, form: string) => void }) {
  const [open, setOpen] = useState(false);
  return <><button type="button" className="pokebtn" onClick={() => setOpen(true)}>{p ? <Sprite id={p.id} size={48} /> : <span className="pick-ic"><Search size={18} /></span>}<span><small>{label}</small><b>{p?.name || 'Escolher Pokémon'}</b></span></button>{open && <PokemonPicker title={label} onClose={() => setOpen(false)} onPick={onPick} />}</>;
}

/* ---------- Dano ---------- */
interface Side { id: number; set: EditSet | null }
const blank = (form: string, level: number): EditSet => ({ variantKey: form, abilityId: '', itemId: '', nature: 'Hardy', evs: ZERO, tera: null, moves: [], level });

function useSide(key: 'a' | 'b', fallback: number): [Side, (s: Side) => void, PokemonDetail | null, Fighter | null] {
  const { db, levelCap } = useApp();
  const [side, setSide] = useState<Side>(() => {
    const f = load<Fighter | Side | null>(`calc:${key}`, null);
    if (f && 'set' in f) return f;
    if (f && 'slug' in f) return { id: f.id, set: { variantKey: `slug:${f.slug}`, abilityId: f.ability, itemId: f.item, nature: f.nature, evs: f.evs, tera: f.tera || null, moves: f.moves, level: f.level } };
    return { id: fallback, set: null };
  });
  const p = useDetail(side.id);
  useEffect(() => {
    if (!p) return;
    let s = side.set;
    if (s?.variantKey.startsWith('slug:')) s = { ...s, variantKey: buildVariantsList(p).find((v) => v.showdownSlug === s!.variantKey.slice(5))?.key || 'base' };
    if (!s || !s.moves.length) { const form = s?.variantKey || 'base'; const b = getBuilds(p, variantOf(p, form), db, { levelCap })[0]; s = b ? fromBuild(b, blank(form, s?.level || 50)) : blank(form, 50); }
    if (s !== side.set) setSide({ id: side.id, set: s });
  }, [p, side, db, levelCap]);
  useEffect(() => { if (side.set && !side.set.variantKey.startsWith('slug:')) save(`calc:${key}`, side); }, [side, key]);
  const f = useMemo(() => (p && side.set && !side.set.variantKey.startsWith('slug:') ? makeFighter(p, variantOf(p, side.set.variantKey), { ability: side.set.abilityId, item: side.set.itemId ? resolveHeldItem(side.set.itemId).enName : '', nature: side.set.nature, evs: side.set.evs, tera: side.set.tera, moves: side.set.moves }, side.set.level) : null), [p, side]);
  return [side, setSide, p, f];
}

function Damage() {
  const { db, settings } = useApp();
  const [a, setA, pa, fa] = useSide('a', 445);
  const [b, setB, pb, fb] = useSide('b', 149);
  const [o, setO] = useState<FieldOpts>({});
  const [edit, setEdit] = useState<'a' | 'b' | null>(null);
  const up = (x: Partial<FieldOpts>) => setO((v) => ({ ...v, ...x }));
  const ab = useMemo(() => (fa && fb ? hitsOf(fa, fb, db, o) : []), [fa, fb, db, o]);
  const ba = useMemo(() => (fa && fb ? hitsOf(fb, fa, db, { weather: o.weather, terrain: o.terrain }) : []), [fa, fb, db, o.weather, o.terrain]);
  const d = useMemo(() => (fa && fb ? duel(fa, fb, db) : null), [fa, fb, db]);
  const swap = () => { setA(b); setB(a); };
  const panel = (k: 'a' | 'b') => {
    const [s, set, p, f] = k === 'a' ? [a, setA, pa, fa] as const : [b, setB, pb, fb] as const;
    return (
      <div className="duel-side">
        <PokeButton p={p} label={k === 'a' ? 'Atacante' : 'Defensor'} onPick={(id, form) => set({ id, set: blank(form, s.set?.level || 50) })} />
        {f && <p className="muted small">Nv. {f.level} · {f.item || 'sem item'} · {f.nature} · Speed {speedOf(f)}</p>}
        <button type="button" className="btn small" aria-expanded={edit === k} onClick={() => setEdit(edit === k ? null : k)}>{edit === k ? 'Fechar ajustes' : 'Ajustar set'}</button>
      </div>
    );
  };
  const Hits = ({ hits, from, to }: { hits: typeof ab; from?: Fighter | null; to?: Fighter | null }) => (
    <div className="block"><h2>{from?.name} batendo em {to?.name}</h2>
      {hits.length ? <ul className="hits">{hits.map((h) => (
        <li key={h.move}><MoveTag id={h.move} extra={<span />} /><span className="hitbar"><u style={{ width: `${Math.min(100, h.min)}%` }} /><i style={{ left: `${Math.min(100, h.min)}%`, width: `${Math.max(0, Math.min(100, h.max) - Math.min(100, h.min))}%` }} /></span><b>{h.max > 0 ? `${h.min}–${h.max}%` : '0%'}</b><small>{h.ko}</small></li>
      ))}</ul> : <p className="muted">Nenhum golpe de dano nesse set.</p>}</div>
  );
  return (
    <div className="stack">
      <div className="duel-head">{panel('a')}<button type="button" className="icon-btn big" aria-label="Inverter lados" title="Inverter" onClick={swap}><ArrowLeftRight size={20} /></button>{panel('b')}</div>
      {edit && (edit === 'a' ? pa && a.set && <div className="block"><SetEditor p={pa} set={a.set} onChange={(s) => setA({ id: a.id, set: s })} /></div> : pb && b.set && <div className="block"><SetEditor p={pb} set={b.set} onChange={(s) => setB({ id: b.id, set: s })} /></div>)}
      {d && fa && fb && <p className={`verdict ${d.score >= 55 ? 'good' : d.score < 40 ? 'bad' : ''}`}><b>{d.score >= 50 ? `${fa.name} ganha esse duelo` : `${fb.name} leva a melhor`}</b>{d.faster === null ? 'Os dois têm a mesma Speed.' : `${d.faster ? fa.name : fb.name} age primeiro.`}{d.mine ? ` Melhor golpe: ${moveName(db, d.mine.move, settings.lang)} (${d.mine.ko}).` : ''}</p>}
      <div className="toolbar opts">
        <select aria-label="Clima" value={o.weather || ''} onChange={(e) => up({ weather: e.target.value || undefined })}><option value="">Sem clima</option><option value="Sun">Sun</option><option value="Rain">Rain</option><option value="Sand">Sandstorm</option><option value="Snow">Snow</option></select>
        <select aria-label="Terreno" value={o.terrain || ''} onChange={(e) => up({ terrain: e.target.value || undefined })}><option value="">Sem terreno</option>{['Electric', 'Grassy', 'Misty', 'Psychic'].map((t) => <option key={t} value={t}>{t} Terrain</option>)}</select>
        <label className="field inline"><span>Atk/SpA</span><select value={o.atkBoost || 0} onChange={(e) => up({ atkBoost: Number(e.target.value) })}>{[6, 4, 3, 2, 1, 0, -1, -2, -4, -6].map((n) => <option key={n} value={n}>{n > 0 ? `+${n}` : n}</option>)}</select></label>
        <label className="field inline"><span>Def/SpD</span><select value={o.defBoost || 0} onChange={(e) => up({ defBoost: Number(e.target.value) })}>{[6, 4, 3, 2, 1, 0, -1, -2, -4, -6].map((n) => <option key={n} value={n}>{n > 0 ? `+${n}` : n}</option>)}</select></label>
        {([['crit', 'Crítico'], ['burned', 'Queimado'], ['reflect', 'Reflect'], ['lightScreen', 'Light Screen'], ['tera', 'Tera']] as const).filter(([k]) => k !== 'tera' || game.tera).map(([k, l]) => <label key={k} className="check"><input type="checkbox" checked={!!o[k]} onChange={(e) => up({ [k]: e.target.checked })} />{l}</label>)}
      </div>
      <div className="two"><Hits hits={ab} from={fa} to={fb} /><Hits hits={ba} from={fb} to={fa} /></div>
    </div>
  );
}

/* ---------- Status ---------- */
function Stats() {
  const [pick, setPick] = useState({ id: 445, form: 'base' });
  const [level, setLevel] = useState(50);
  const [nature, setNature] = useState('Jolly');
  const [evs, setEvs] = useState<Six>([4, 252, 0, 0, 0, 252]);
  const [seen, setSeen] = useState<(number | '')[]>(['', '', '', '', '', '']);
  const p = useDetail(pick.id);
  const v = p && variantOf(p, pick.form);
  const iv = (i: number): string => {
    if (!v || seen[i] === '') return '—';
    const ok: number[] = [];
    for (let n = 0; n <= 31; n++) if (calcStat(i, v.stats[i], n, evs[i], level, nature) === seen[i]) ok.push(n);
    return !ok.length ? 'não bate' : ok.length === 1 ? String(ok[0]) : `${ok[0]}–${ok[ok.length - 1]}`;
  };
  return (
    <div className="stack">
      <div className="toolbar"><PokeButton p={p} label="Pokémon" onPick={(id, form) => setPick({ id, form })} />
        <label className="field num"><span>Nível</span><input type="number" min={1} max={100} value={level} onChange={(e) => setLevel(Math.max(1, Math.min(100, Number(e.target.value) || 1)))} /></label>
        <label className="field"><span>Nature</span><select value={nature} onChange={(e) => setNature(e.target.value)}>{Object.keys(NATURES).sort().map((n) => <option key={n} value={n}>{n} ({natureText(n)})</option>)}</select></label></div>
      {v && <div className="two">
        <div className="block"><h2>Status finais</h2><EvEditor v={v} evs={evs} level={level} nature={nature} onChange={setEvs} /></div>
        <div className="block"><h2>Descobrir os IVs do meu</h2><p className="muted small">Digite os números que aparecem no resumo do jogo. Confira nível, Nature e EVs antes.</p>
          <div className="ivs">{STAT_LABELS.map((l, i) => <label key={l}><span>{l}</span><input type="number" inputMode="numeric" value={seen[i]} placeholder="0" onChange={(e) => setSeen((s) => s.map((x, k) => (k === i ? (e.target.value === '' ? '' : Number(e.target.value)) : x)))} /><b className={iv(i) === '31' ? 'good' : iv(i) === 'não bate' ? 'bad' : ''}>{iv(i)}</b></label>)}</div></div>
      </div>}
    </div>
  );
}

/* ---------- Captura ---------- */
function Capture() {
  const [pick, setPick] = useState({ id: 246, form: 'base' });
  const p = useDetail(pick.id);
  const v = p && variantOf(p, pick.form);
  return <div className="stack"><div className="toolbar"><PokeButton p={p} label="Quem você quer capturar" onPick={(id, form) => setPick({ id, form })} /></div>{p && v && <div className="block"><CatchCalc target={{ rate: p.catchRate, types: v.types, weightKg: v.weightKg, speed: v.stats[5] }} /></div>}</div>;
}

/* ---------- Tipos ---------- */
function Types() {
  const [sel, setSel] = useState<PokemonType[]>(['dragon', 'ground']);
  const [mode, setMode] = useState<'def' | 'table'>('def');
  const toggle = (t: PokemonType) => setSel((s) => (s.includes(t) ? s.filter((x) => x !== t) : [...s.slice(-1), t]));
  const hits = (t: PokemonType, n: number) => ALL_TYPES.filter((d) => getAttackMultiplier(t, [d]) === n);
  return (
    <div className="stack">
      <div className="toolbar"><Seg label="Visão" value={mode} onChange={setMode} options={[['def', 'Por combinação'], ['table', 'Tabela completa']]} /></div>
      {mode === 'def' ? <>
        <div className="typebar">{ALL_TYPES.map((t) => <TypeChip key={t} type={t} active={sel.length ? sel.includes(t) : undefined} onClick={() => toggle(t)} />)}</div>
        {sel.length ? <div className="two"><div className="block"><h2>Defendendo</h2><TypeMatchups key={sel.join()} types={sel} /></div>
          <div className="block"><h2>Atacando</h2>{sel.map((t) => <div key={t} className="mu atk"><div className="mu-row"><TypeChip type={t} small /></div>{([['2×', 'good', 2], ['½', 'bad', 0.5], ['0', 'zero', 0]] as const).map(([l, c, n]) => hits(t, n).length > 0 && <div key={l} className="mu-row"><span className={`mu-x ${c}`}>{l}</span><span className="types">{hits(t, n).map((d) => <TypeChip key={d} type={d} small />)}</span></div>)}</div>)}</div></div>
          : <p className="muted">Escolha um ou dois tipos.</p>}
      </> : (
        <div className="table-wrap"><table className="chart"><caption className="muted small">Linha ataca, coluna defende.</caption><thead><tr><th />{ALL_TYPES.map((d) => <th key={d}><span style={{ ['--t' as string]: `var(--t-${d})` }}>{d.slice(0, 3)}</span></th>)}</tr></thead>
          <tbody>{ALL_TYPES.map((t) => <tr key={t}><th><TypeChip type={t} small /></th>{ALL_TYPES.map((d) => { const m = getAttackMultiplier(t, [d]); return <td key={d} className={m === 2 ? 'x2' : m === 0.5 ? 'x5' : m === 0 ? 'x0' : ''}>{m === 2 ? '2' : m === 0.5 ? '½' : m === 0 ? '0' : ''}</td>; })}</tr>)}</tbody></table></div>
      )}
    </div>
  );
}
