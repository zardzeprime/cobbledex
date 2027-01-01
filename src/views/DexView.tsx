import { isCobblemon } from '../data/game';
import { useEffect, useMemo, useRef, useState } from 'react';
import { PackagePlus, SlidersHorizontal, Star } from 'lucide-react';
import { loadBiomes } from '../data/dataStore';
import { ALL_TYPES } from '../data/typesChart';
import { dexNum, useApp } from '../lib';
import type { BiomeSummary, DexIndexItem, PokemonType } from '../types/pokemon';
import { fuzzyScorePokemon } from '../utils/fuzzySearch';
import { Empty, SearchBox, Sprite, TypeChip } from '../ui';

const GROUPS: [string, string, (p: DexIndexItem) => unknown][] = [
  ['all', 'Todos', () => true],
  ['mega', 'Com Mega', (p) => p.hasMega],
  ['regional', 'Formas regionais', (p) => p.hasRegional],
  ['legend', 'Lendários e míticos', (p) => p.isLegendary || p.isSubLegendary || p.isMythical || p.isUltraBeast || p.isParadox],
  ['pseudo', 'Pseudo-lendários', (p) => p.isPseudoLegendary],
  ['starter', 'Iniciais', (p) => p.isStarter],
  ['ride', 'Dá para montar', (p) => p.rideable],
  ['shoulder', 'Vai no ombro', (p) => p.shoulderMountable]
];
const SORTS: [string, string, (a: DexIndexItem, b: DexIndexItem) => number][] = [
  ['id', 'Número', (a, b) => a.id - b.id],
  ['name', 'Nome', (a, b) => a.name.localeCompare(b.name)],
  ['bst', 'Total de status', (a, b) => b.bst - a.bst],
  ['atk', 'Atk', (a, b) => b.stats[1] - a.stats[1]],
  ['spa', 'SpA', (a, b) => b.stats[3] - a.stats[3]],
  ['spe', 'Speed', (a, b) => b.stats[5] - a.stats[5]],
  ['bulk', 'Resistência', (a, b) => b.stats[0] + b.stats[2] + b.stats[4] - a.stats[0] - a.stats[2] - a.stats[4]]
];
const RARITY: [string, string][] = [['common', 'Comum'], ['uncommon', 'Incomum'], ['rare', 'Raro'], ['ultra-rare', 'Ultra-raro']];
const PAGE = 60;

export function DexView({ active }: { active: boolean }) {
  const { dex, settings, favs, toggleFav, box, addToBox, go, toast } = useApp();
  const [q, setQ] = useState('');
  const [types, setTypes] = useState<PokemonType[]>([]);
  const [group, setGroup] = useState('all');
  const [biome, setBiome] = useState('');
  const [rarity, setRarity] = useState('');
  const [sort, setSort] = useState('id');
  const [onlyFav, setOnlyFav] = useState(false);
  const [more, setMore] = useState(false);
  const [n, setN] = useState(PAGE);
  const [biomes, setBiomes] = useState<BiomeSummary[]>([]);
  const end = useRef<HTMLDivElement>(null);
  useEffect(() => { loadBiomes().then(setBiomes).catch(() => {}); }, []);

  const list = useMemo(() => {
    const ok = GROUPS.find((g) => g[0] === group)![2];
    const fav = new Set(favs);
    const base = dex.filter((p) => settings.gens.includes(p.gen) && ok(p) && (!onlyFav || fav.has(p.id)) && (!biome || p.biomes.includes(biome)) &&
      (!rarity || p.rarity === rarity) && types.every((t) => (p.allTypes || p.types).includes(t)));
    const cmp = SORTS.find((s) => s[0] === sort)![2];
    if (!q.trim()) return base.sort(cmp);
    return base.map((p) => ({ p, s: fuzzyScorePokemon(p, q) })).filter((x) => x.s > 0).sort((a, b) => (sort === 'id' ? b.s - a.s : 0) || cmp(a.p, b.p)).map((x) => x.p);
  }, [dex, settings.gens, q, types, group, biome, rarity, sort, favs, onlyFav]);

  useEffect(() => setN(PAGE), [q, types, group, biome, rarity, sort, onlyFav]);
  useEffect(() => {
    if (!active || !end.current) return;
    const o = new IntersectionObserver((e) => e[0].isIntersecting && setN((x) => x + PAGE), { rootMargin: '600px' });
    o.observe(end.current);
    return () => o.disconnect();
  }, [active, list]);

  const owned = useMemo(() => new Set(box.map((b) => b.pokemonId)), [box]);
  const extra = [group !== 'all', !!biome, !!rarity].filter(Boolean).length;
  const reset = () => { setQ(''); setTypes([]); setGroup('all'); setBiome(''); setRarity(''); setOnlyFav(false); };

  return (
    <section className="page">
      <div className="dex-bar">
        <SearchBox value={q} onChange={setQ} placeholder={isCobblemon ? 'Nome, número, tipo, habilidade, bioma ou drop' : 'Nome, número, tipo ou habilidade'} onEnter={() => list[0] && go(`/pokemon/${list[0].slug}`)} />
        <button type="button" className="btn quiet" aria-pressed={onlyFav} onClick={() => setOnlyFav((v) => !v)}><Star size={16} fill={onlyFav ? 'currentColor' : 'none'} />Favoritos</button>
        <button type="button" className="btn quiet" aria-expanded={more} onClick={() => setMore((v) => !v)}><SlidersHorizontal size={16} />Filtros{extra > 0 && <em>{extra}</em>}</button>
      </div>
      <div className="typebar" role="group" aria-label="Filtrar por tipo (até 2)">
        {ALL_TYPES.map((t) => <TypeChip key={t} type={t} small active={types.length ? types.includes(t) : undefined}
          onClick={() => setTypes((x) => (x.includes(t) ? x.filter((y) => y !== t) : [...x.slice(-1), t]))} />)}
      </div>
      {more && (
        <div className="filters">
          <label className="field"><span>Grupo</span><select value={group} onChange={(e) => setGroup(e.target.value)}>{GROUPS.filter(([id]) => isCobblemon || (id !== 'ride' && id !== 'shoulder')).map(([id, l]) => <option key={id} value={id}>{l}</option>)}</select></label>
          {isCobblemon && <label className="field"><span>Bioma</span><select value={biome} onChange={(e) => setBiome(e.target.value)}><option value="">Qualquer</option>{biomes.map((b) => <option key={b.name}>{b.name}</option>)}</select></label>}
          {isCobblemon && <label className="field"><span>Raridade</span><select value={rarity} onChange={(e) => setRarity(e.target.value)}><option value="">Qualquer</option>{RARITY.map(([v, l]) => <option key={v} value={v}>{l}</option>)}</select></label>}
          <label className="field"><span>Ordenar por</span><select value={sort} onChange={(e) => setSort(e.target.value)}>{SORTS.map(([v, l]) => <option key={v} value={v}>{l}</option>)}</select></label>
        </div>
      )}
      <p className="count">{list.length.toLocaleString('pt-BR')} Pokémon{(q || types.length || extra || onlyFav) ? <button type="button" className="link" onClick={reset}>limpar filtros</button> : null}</p>
      <div className="grid">
        {list.slice(0, n).map((p) => (
          <article key={p.id} className="card" style={{ ['--t' as string]: `var(--t-${p.types[0]})` }}>
            <button type="button" className="card-main" onClick={() => go(`/pokemon/${p.slug}`)}>
              <Sprite id={p.id} size={112} />
              <span className="card-num">{dexNum(p.id)}</span>
              <span className="card-name">{p.name}</span>
              <span className="types">{p.types.map((t) => <TypeChip key={t} type={t} small />)}</span>
            </button>
            <div className="card-act">
              <button type="button" className="icon-btn" title={favs.includes(p.id) ? 'Tirar dos favoritos' : 'Favoritar'} aria-label={`Favoritar ${p.name}`} aria-pressed={favs.includes(p.id)} onClick={() => toggleFav(p.id)}><Star size={16} fill={favs.includes(p.id) ? 'currentColor' : 'none'} /></button>
              <button type="button" className="icon-btn" title={owned.has(p.id) ? 'Já está na sua Box' : 'Tenho esse: pôr na Box'} aria-label={`Pôr ${p.name} na Box`} aria-pressed={owned.has(p.id)} onClick={() => toast(addToBox(p.id) ? `${p.name} foi para a Box` : `${p.name} já está na Box`)}><PackagePlus size={16} /></button>
            </div>
          </article>
        ))}
      </div>
      {!list.length && <Empty title="Nenhum Pokémon com esses filtros"><button type="button" className="btn" onClick={reset}>Limpar filtros</button></Empty>}
      {n < list.length && <div ref={end} style={{ height: 1 }} />}
    </section>
  );
}
