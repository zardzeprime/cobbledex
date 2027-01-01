import { isCobblemon } from '../data/game';
import { useEffect, useMemo, useState } from 'react';
import { ArrowLeft, ChevronLeft, ChevronRight, Copy, PackagePlus, Sparkles, Star, UserPlus } from 'lucide-react';
import { loadPokemonDetail } from '../data/dataStore';
import { calcStat, evText, getBuilds, natureText, tierOf, type Build } from '../brain/builds';
import { ALL_TYPES } from '../data/typesChart';
import { abilityName, dexNum, moveName, useApp } from '../lib';
import type { ActiveVariant, EvolutionNode, MoveCategory, PokemonDetail, PokemonType } from '../types/pokemon';
import { AbilityTag, Empty, ItemTag, MoveTag, SearchBox, Seg, Sprite, TypeChip } from '../ui';
import { buildVariantsList } from '../utils/variantHelpers';
import { CatchCalc } from './Catch';
import { PotentialCard } from './Potential';
import { TypeMatchups } from './Matchups';

type Tab = 'resumo' | 'build' | 'golpes' | 'onde';
const STATS = ['HP', 'Atk', 'Def', 'SpA', 'SpD', 'Speed'];

export function showdownText(name: string, set: { item: string; ability: string; nature: string; evs: number[]; tera?: string | null; moves: string[]; level?: number }): string {
  const evs = evText(set.evs as never);
  return [`${name} @ ${set.item}`, `Ability: ${set.ability}`, set.level && set.level !== 100 ? `Level: ${set.level}` : '', set.tera ? `Tera Type: ${set.tera[0].toUpperCase()}${set.tera.slice(1)}` : '',
    evs ? `EVs: ${evs}` : '', `${set.nature} Nature`, ...set.moves.filter(Boolean).map((m) => `- ${m}`)].filter(Boolean).join('\n');
}

export default function PokemonView() {
  const { route, dex, byId, db, settings, levelCap, go, favs, toggleFav, box, addToBox, addToTeam, toast } = useApp();
  const item = useMemo(() => dex.find((p) => p.slug === route.slug || String(p.id) === route.slug), [dex, route.slug]);
  const [p, setP] = useState<PokemonDetail | null>(null);
  const [err, setErr] = useState(false);
  const [form, setForm] = useState('base');
  const [shiny, setShiny] = useState(false);
  const [anim, setAnim] = useState(settings.sprite === 'animated');
  const [tab, setTab] = useState<Tab>((route.tab as Tab) || 'resumo');

  useEffect(() => {
    if (!item) return;
    let on = true;
    document.title = `${item.name} · CobbleDex`;
    const wanted = sessionStorage.getItem('form');
    sessionStorage.removeItem('form');
    loadPokemonDetail(item.id).then((d) => { if (on) { setP(d); if (wanted) setForm(wanted); } }).catch(() => on && setErr(true));
    return () => { on = false; document.title = 'CobbleDex'; };
  }, [item]);

  const variants = useMemo(() => (p ? buildVariantsList(p).filter((v) => !/bias$|-totem$/.test(v.showdownSlug)) : []), [p]);
  const v = variants.find((x) => x.key === form) || variants[0];
  const builds = useMemo(() => (p && v ? getBuilds(p, v, db, { levelCap }) : []), [p, v, db, levelCap]);

  if (!item) return <section className="page"><Empty title="Esse Pokémon não existe na Pokédex"><button type="button" className="btn" onClick={() => go('/')}>Voltar para a lista</button></Empty></section>;
  if (err) return <section className="page"><Empty title="Não consegui carregar essa ficha">Verifique a conexão e tente de novo.</Empty></section>;
  if (!p || !v) return <section className="page"><div className="boot small">Carregando {item.name}…</div></section>;

  const prev = byId.get(item.id - 1), next = byId.get(item.id + 1);
  const owned = box.some((b) => b.pokemonId === p.id && b.form === v.key);
  const fav = favs.includes(p.id);
  const tier = tierOf(v.showdownSlug, db);
  const tabs: [Tab, string][] = [['resumo', 'Resumo'], ['build', 'Build'], ['golpes', 'Golpes'], ...(isCobblemon ? [['onde', 'Onde achar'] as [Tab, string]] : [])];

  return (
    <section className="page poke" style={{ ['--t' as string]: `var(--t-${v.types[0]})`, ['--t2' as string]: `var(--t-${v.types[1] || v.types[0]})` }}>
      <div className="crumbs">
        <button type="button" className="btn quiet" onClick={() => go('/')}><ArrowLeft size={16} />Pokédex</button>
        <span className="spacer" />
        {prev && <button type="button" className="btn quiet" onClick={() => go(`/pokemon/${prev.slug}`)}><ChevronLeft size={16} />{prev.name}</button>}
        {next && <button type="button" className="btn quiet" onClick={() => go(`/pokemon/${next.slug}`)}>{next.name}<ChevronRight size={16} /></button>}
      </div>
      <div className="poke-layout">
        <aside className="poke-side">
          <div className="stage">
            <Sprite id={p.id} slug={v.showdownSlug} isBase={v.key === 'base'} shiny={shiny} size={220} mode={anim ? 'animated' : 'cobblemon'} className="hero" name={p.name} />
            <div className="stage-tools">
              <button type="button" className="chip" aria-pressed={shiny} onClick={() => setShiny((s) => !s)}><Sparkles size={13} />Shiny</button>
              <button type="button" className="chip" aria-pressed={anim} onClick={() => setAnim((s) => !s)}>Animado</button>
            </div>
          </div>
          <div className="poke-id">
            <small>{dexNum(p.id)}{tier && <span className="tier" title="Nível de uso no Pokémon Showdown">{tier}</span>}</small>
            <h1>{p.name}</h1>
            <div className="types">{v.types.map((t) => <TypeChip key={t} type={t} />)}</div>
          </div>
          {variants.length > 1 && (variants.length > 9
            ? <label className="field"><span>Forma</span><select value={v.key} onChange={(e) => setForm(e.target.value)}>{variants.map((x) => <option key={x.key} value={x.key}>{x.label}</option>)}</select></label>
            : <div className="forms">{variants.map((x) => <button key={x.key} type="button" className="chip" aria-pressed={x.key === v.key} onClick={() => setForm(x.key)}>{x.label}</button>)}</div>)}
          <div className="poke-actions">
            <button type="button" className="btn primary" onClick={() => void addToTeam(p.id, v.key)}><UserPlus size={16} />Pôr no time</button>
            <button type="button" className="btn" aria-pressed={owned} onClick={() => toast(addToBox(p.id, v.key) ? `${p.name} foi para a Box` : `${p.name} já está na Box`)}><PackagePlus size={16} />{owned ? 'Na Box' : 'Tenho esse'}</button>
            <button type="button" className="btn square" aria-label="Favoritar" title="Favoritar" aria-pressed={fav} onClick={() => toggleFav(p.id)}><Star size={16} fill={fav ? 'currentColor' : 'none'} /></button>
          </div>
        </aside>
        <div className="poke-main">
          <div className="tabs" role="tablist">{tabs.map(([id, l]) => <button key={id} type="button" role="tab" aria-selected={tab === id} onClick={() => setTab(id)}>{l}</button>)}</div>
          {tab === 'resumo' && <Resumo p={p} v={v} />}
          {tab === 'build' && <BuildList builds={builds} p={p} v={v} />}
          {tab === 'golpes' && <Golpes v={v} cap={levelCap} />}
          {tab === 'onde' && isCobblemon && <Onde p={p} v={v} />}
        </div>
      </div>
    </section>
  );
}

/* ---------- Resumo ---------- */
export function StatBars({ stats, mode = 'base' }: { stats: readonly number[]; mode?: 'base' | '50' | '100' }) {
  const total = stats.reduce((a, b) => a + b, 0);
  return (
    <dl className="bars">
      {stats.map((s, i) => (
        <div key={STATS[i]}>
          <dt>{STATS[i]}</dt>
          <dd><b>{mode === 'base' ? s : calcStat(i, s, 31, 252, Number(mode), ['Hardy', 'Adamant', 'Bold', 'Modest', 'Calm', 'Timid'][i])}</b>
            <i><u style={{ width: `${Math.min(100, (s / 180) * 100)}%` }} className={s >= 110 ? 'hi' : s >= 75 ? 'mid' : 'lo'} /></i></dd>
        </div>
      ))}
      {mode === 'base' && <div className="bars-total"><dt>Total</dt><dd><b>{total}</b></dd></div>}
    </dl>
  );
}

function Resumo({ p, v }: { p: PokemonDetail; v: ActiveVariant }) {
  const { db, settings } = useApp();
  const [mode, setMode] = useState<'base' | '50' | '100'>('base');
  const ev = Object.entries(p.evYield).filter(([, n]) => n > 0).map(([k, n]) => `+${n} ${({ hp: 'HP', attack: 'Atk', defence: 'Def', special_attack: 'SpA', special_defence: 'SpD', speed: 'Spe' } as Record<string, string>)[k] || k}`).join(', ');
  const abil = v.abilities.filter((a, i, l) => l.findIndex((x) => x.id === a.id) === i);
  return (
    <div className="stack">
      <div className="block"><h2>Vale a pena no competitivo?</h2><PotentialCard p={p} form={v.key} /></div>
      <div className="two">
        <div className="block">
          <div className="block-h"><h2>Status</h2><Seg label="Escala" value={mode} onChange={setMode} options={[['base', 'Base'], ['50', 'Máx. nv. 50'], ['100', 'Máx. nv. 100']]} /></div>
          <StatBars stats={v.stats} mode={mode} />
        </div>
        <div className="block">
          <h2>Leva dano de</h2>
          <TypeMatchups types={v.types} abilities={v.abilities.map((a) => a.id)} />
        </div>
      </div>
      <div className="block">
        <h2>Habilidades</h2>
        <ul className="abils">{abil.map((a) => <li key={a.id}><b>{abilityName(db, a.id, settings.lang)}</b>{a.hidden && <small>oculta</small>}<p>{db.abilities[a.id]?.[1]}</p></li>)}</ul>
      </div>
      <div className="block"><h2>Evolução</h2>{!isCobblemon && <p className="muted small">Condições do Cobblemon. No seu jogo, o método pode ser outro (troca, por exemplo).</p>}<EvoTree p={p} /></div>
      <dl className="facts">
        <div><dt>EVs que rende</dt><dd>{ev || '—'}</dd></div>
        <div><dt>Gênero</dt><dd>{p.maleRatio < 0 ? 'Sem gênero' : `${+(p.maleRatio * 100).toFixed(1)}% ♂`}</dd></div>
        <div><dt>Egg groups</dt><dd>{p.eggGroups.join(', ') || '—'}</dd></div>
        <div><dt>Altura e peso</dt><dd>{v.heightM} m · {v.weightKg} kg</dd></div>
      </dl>
    </div>
  );
}

export function EvoTree({ p }: { p: PokemonDetail }) {
  const { go } = useApp();
  const single = p.evolutions.every((r) => !r.children.length);
  if (single) return <p className="muted">Não evolui.</p>;
  const Node = ({ n }: { n: EvolutionNode }) => (
    <div className="evo">
      <button type="button" className={`evo-n${n.id === p.id ? ' on' : ''}`} onClick={() => go(`/pokemon/${n.slug}`)}><Sprite id={n.id} size={64} /><b>{n.name}</b>{n.formHint && <small>{n.formHint}</small>}</button>
      {n.children.length > 0 && <div className="evo-c">{n.children.map((c, i) => <div key={`${c.id}-${i}`} className="evo-r"><span className="evo-w">{c.condition || 'Condição especial'}{c.fromForm ? ` (${c.fromForm})` : ''}</span><Node n={c} /></div>)}</div>}
    </div>
  );
  return <div className="evos">{p.evolutions.map((r, i) => <Node key={i} n={r} />)}</div>;
}

/* ---------- Build ---------- */
export function BuildCard({ b, p, v, idx, main }: { b: Build; p: PokemonDetail; v: ActiveVariant; idx: number; main?: boolean }) {
  const { db, addToTeam, toast } = useApp();
  const copy = async () => {
    const name = v.key === 'base' ? p.name : `${p.name}-${v.label.replace(/^(Mega)-?([XYZ])$/, 'Mega-$2')}`;
    await navigator.clipboard.writeText(showdownText(name, { ...b, ability: abilityName(db, b.ability), moves: b.moves.map((m) => moveName(db, m)) })).then(() => toast('Build copiada no formato Showdown'), () => toast('O navegador bloqueou a cópia'));
  };
  return (
    <article className={`build${main ? ' main' : ''}`}>
      <header>
        <h3>{b.title}</h3>
        <small title={b.source === 'pro' ? 'Set usado nos times do Pokémon Showdown, filtrado pelo que o Cobblemon ensina' : 'Montada pelo app a partir dos golpes que ele aprende'}>{b.source === 'pro' ? 'set competitivo' : 'montada pelo app'}</small>
        <span className="spacer" />
        <button type="button" className="icon-btn" title="Copiar para o Showdown" aria-label="Copiar build" onClick={() => void copy()}><Copy size={16} /></button>
        <button type="button" className="btn small" onClick={() => void addToTeam(p.id, v.key, idx)}><UserPlus size={15} />Usar no time</button>
      </header>
      <p className="plan">{b.plan}</p>
      <div className="build-body">
        <div className="build-moves">{b.moves.map((m) => <MoveTag key={m} id={m} />)}</div>
        <dl className="build-set">
          <div><dt>Item</dt><dd><ItemTag name={b.item} why={b.itemWhy} />{b.itemAlt.length > 0 && <span className="alt">ou {b.itemAlt.join(', ')}</span>}</dd></div>
          <div><dt>Ability</dt><dd><AbilityTag id={b.ability} hidden={v.abilities.find((a) => a.id === b.ability)?.hidden} /></dd></div>
          <div><dt>Nature</dt><dd>{b.nature} <span className="alt">{natureText(b.nature)}</span></dd></div>
          <div><dt>EVs</dt><dd>{evText(b.evs)}</dd></div>
          {b.tera && <div><dt>Tera</dt><dd><TypeChip type={b.tera} small /></dd></div>}
        </dl>
      </div>
      <p className="why">{b.itemWhy}</p>
      {b.altMoves.length > 0 && <p className="alt">Também servem: {b.altMoves.map((m) => moveName(db, m)).join(', ')}</p>}
    </article>
  );
}

function BuildList({ builds, p, v }: { builds: Build[]; p: PokemonDetail; v: ActiveVariant }) {
  const { levelCap } = useApp();
  if (!builds.length) return <Empty title="Sem build possível">Esse Pokémon não aprende golpes suficientes.</Empty>;
  return <div className="stack">{levelCap && <p className="muted">Só com golpes liberados até o nível {levelCap}.</p>}{builds.map((b, i) => <BuildCard key={i} b={b} p={p} v={v} idx={i} main={i === 0} />)}</div>;
}

/* ---------- Golpes ---------- */
type Src = 'all' | 'levelUp' | 'tm' | 'egg' | 'tutor' | 'evolution';
function Golpes({ v, cap }: { v: ActiveVariant; cap?: number }) {
  const { db, settings } = useApp();
  const [src, setSrc] = useState<Src>('levelUp');
  const [q, setQ] = useState('');
  const [cat, setCat] = useState<MoveCategory | ''>('');
  const [type, setType] = useState<PokemonType | ''>('');
  const [sort, setSort] = useState<'src' | 'pow'>('src');
  const rows = useMemo(() => {
    const out: { id: string; from: string; lv: number }[] = [];
    const add = (k: Exclude<Src, 'all'>, from: string) => {
      if (src !== 'all' && src !== k) return;
      if (k === 'levelUp') v.moves.levelUp.forEach(([lv, id]) => out.push({ id, from: lv <= 1 ? 'Início' : `Nv. ${lv}`, lv }));
      else v.moves[k].forEach((id) => out.push({ id, from, lv: 0 }));
    };
    add('levelUp', ''); add('evolution', 'Evolução'); add('tm', 'TM'); add('egg', 'Egg'); add('tutor', 'Tutor');
    const needle = q.trim().toLowerCase();
    const seen = new Set<string>();
    const f = out.filter(({ id }) => {
      const m = db.moves[id];
      if (!m || (src === 'all' && seen.has(id))) return false;
      seen.add(id);
      return (!cat || m[2] === cat) && (!type || m[1] === type) && (!needle || `${m[0]} ${m[8] || ''} ${m[7]}`.toLowerCase().includes(needle));
    });
    return sort === 'pow' ? f.sort((a, b) => db.moves[b.id][3] - db.moves[a.id][3]) : f;
  }, [v, src, q, cat, type, sort, db]);
  const count = (k: Exclude<Src, 'all'>) => v.moves[k].length;
  const opts = ([['levelUp', 'Nível'], ['tm', 'TM'], ['egg', 'Egg'], ['tutor', 'Tutor'], ['evolution', 'Evolução']] as [Exclude<Src, 'all'>, string][]).filter(([k]) => count(k));
  return (
    <div className="stack">
      <div className="toolbar">
        <Seg<Src> label="Como aprende" value={src} onChange={setSrc} options={[...opts.map(([k, l]) => [k, <>{l} <small>{count(k)}</small></>] as [Src, React.ReactNode]), ['all', 'Todos']]} />
        <SearchBox value={q} onChange={setQ} placeholder="Golpe ou efeito" />
        <select aria-label="Tipo" value={type} onChange={(e) => setType(e.target.value as PokemonType | '')}><option value="">Todo tipo</option>{ALL_TYPES.map((t) => <option key={t} value={t}>{t[0].toUpperCase() + t.slice(1)}</option>)}</select>
        <select aria-label="Categoria" value={cat} onChange={(e) => setCat(e.target.value as MoveCategory | '')}><option value="">Toda categoria</option><option value="P">Physical</option><option value="S">Special</option><option value="T">Status</option></select>
      </div>
      <div className="table-wrap">
        <table className="moves">
          <thead><tr><th>Origem</th><th>Golpe</th><th>Tipo</th><th>Categoria</th><th className="n"><button type="button" aria-pressed={sort === 'pow'} onClick={() => setSort((s) => (s === 'pow' ? 'src' : 'pow'))}>Power {sort === 'pow' ? '↓' : '↕'}</button></th><th className="n">Acerto</th><th className="n">PP</th><th>Efeito</th></tr></thead>
          <tbody>{rows.map(({ id, from, lv }, i) => {
            const m = db.moves[id];
            return (
              <tr key={`${id}${i}`} className={cap && lv > cap ? 'locked' : ''}>
                <td className="nowrap">{from}</td><td className="nowrap"><b>{moveName(db, id, settings.lang)}</b>{m[2] !== 'T' && v.types.includes(m[1]) && <small className="stab" title="Mesmo tipo do Pokémon: +50% de dano">STAB</small>}</td>
                <td><TypeChip type={m[1]} small /></td><td>{m[2] === 'P' ? 'Physical' : m[2] === 'S' ? 'Special' : 'Status'}</td>
                <td className="n">{m[3] > 1 ? m[3] : '—'}</td><td className="n">{m[4] ? `${m[4]}%` : '—'}</td><td className="n">{m[5]}</td><td className="eff">{m[7]}</td>
              </tr>
            );
          })}</tbody>
        </table>
        {!rows.length && <Empty title="Nenhum golpe com esse filtro" />}
      </div>
    </div>
  );
}

/* ---------- Onde achar ---------- */
const RAR: Record<string, string> = { common: 'Comum', uncommon: 'Incomum', rare: 'Raro', 'ultra-rare': 'Ultra-raro' };
export function SpawnList({ p, limit }: { p: PokemonDetail; limit?: number }) {
  const { toast } = useApp();
  const cv = p.cobbleverseSpawn;
  const list = limit ? p.spawns.slice(0, limit) : p.spawns;
  return (
    <>
      {list.length > 0 && (
        <ul className="spawns">{list.map((s) => (
          <li key={s.id}>
            <span className={`rar r-${s.bucket}`}>{RAR[s.bucket] || s.bucket}</span>
            <div><b>{s.biomes.join(', ') || 'Qualquer bioma compatível'}</b>
              <small>Nv. {s.level} · {s.time === 'Qualquer' ? 'qualquer hora' : s.time}{s.weather && s.weather !== 'Qualquer' ? ` · ${s.weather}` : ''} · {s.context}{s.form ? ` · forma ${s.form}` : ''}</small>
              {s.extras.length > 0 && <small>{s.extras.join(' · ')}</small>}</div>
          </li>
        ))}</ul>
      )}
      {cv?.spawn && <p className="note"><b>No Cobbleverse:</b> {cv.spawn}{cv.rarity ? ` (${cv.rarity})` : ''}{cv.condition ? `. ${cv.condition}` : ''}</p>}
      {!list.length && !cv?.spawn && !p.cobbleverseGuides.length && <p className="muted">Não nasce solto no mundo. Consiga por evolução, fóssil, troca ou evento do servidor.</p>}
      {!limit && p.cobbleverseGuides.map((g, i) => (
        <div key={i} className="guide"><h3>{g.title}</h3><ol>{g.steps.map((s, k) => <li key={k}>{s}</li>)}</ol>
          {g.commands.map((c) => <button key={c} type="button" className="cmd" onClick={() => void navigator.clipboard.writeText(c).then(() => toast('Comando copiado'))}><code>{c}</code><Copy size={14} /></button>)}</div>
      ))}
    </>
  );
}

const RIDE: Record<string, string> = { SPEED: 'Velocidade', ACCELERATION: 'Aceleração', STAMINA: 'Fôlego', JUMP: 'Salto', SKILL: 'Manobra' };
function Onde({ p, v }: { p: PokemonDetail; v: ActiveVariant }) {
  const { go } = useApp();
  const drops = v.drops || p.drops;
  return (
    <div className="stack">
      <div className="block"><h2>Onde nasce</h2><SpawnList p={p} /><p className="muted small">Dados do Cobblemon e do Cobbleverse. Seu servidor pode ter mudado biomas e raridade.</p></div>
      <div className="two">
        <div className="block"><h2>Drops</h2>
          {drops.length ? <ul className="drops">{drops.map((d, i) => <li key={i}><button type="button" className="link" onClick={() => { sessionStorage.setItem('drop', d.item); go('/itens/drops'); }}>{d.item}</button><span>{d.qty}×</span><b>{d.chance}</b></li>)}</ul> : <p className="muted">Não dropa nada.</p>}
        </div>
        <div className="block"><h2>Montaria</h2>
          {p.riding ? p.riding.modes.map((m, i) => <div key={i} className="ride"><b>{m.style}</b><dl>{Object.entries(m.stats).map(([k, x]) => <div key={k}><dt>{RIDE[k] || k}</dt><dd>{x}</dd></div>)}</dl></div>) : <p className="muted">Não dá para montar.{p.shoulderMountable ? ' Mas vai no seu ombro.' : ''}</p>}
        </div>
      </div>
      <div className="block"><h2>Chance de captura</h2><CatchCalc target={{ rate: p.catchRate, types: v.types, weightKg: v.weightKg, speed: v.stats[5] }} /></div>
    </div>
  );
}
