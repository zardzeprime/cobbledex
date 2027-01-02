import { UpdateBar, UpdateDialog } from './views/Update';
import { lazy, Suspense, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Bot, Calculator, Gem, LayoutGrid, Search, Settings as Cog, Users } from 'lucide-react';
import { loadAbilitiesDb, loadDexIndex, loadDropsDb, loadMovesDb, loadPokemonDetail, loadSetsDb } from './data/dataStore';
import { setTermLang } from './data/typesChart';
import { resolveHeldItem } from './data/itemsCatalog';
import { getBuilds, setNoTm, variantOf, type BrainDb, type Build } from './brain/builds';
import type { DropItem } from './brain/assistant';
import type { Fighter } from './brain/battle';
import {
  Ctx, DEFAULT_SETTINGS, desktop, load, loadTeams, parseRoute, save, storeKey, uid,
  type App as AppCtx, type Owned, type Route, type ScanResult, type Settings, type Slot, type Team, type View
} from './lib';
import { GAMES, game, isCobblemon, type GameId } from './data/game';
import type { DexIndexItem } from './types/pokemon';
import { DexView } from './views/DexView';
import { CommandPalette } from './views/CommandPalette';

const PokemonView = lazy(() => import('./views/PokemonView'));
const TeamView = lazy(() => import('./views/TeamView'));
const CalcView = lazy(() => import('./views/CalcView'));
const ItemsView = lazy(() => import('./views/ItemsView'));
const AssistantView = lazy(() => import('./views/AssistantView'));
const SettingsView = lazy(() => import('./views/SettingsView'));
const OverlayView = lazy(() => import('./views/OverlayView'));

const NAV: [View, string, string, typeof Bot][] = [
  ['dex', '/', 'Pokédex', LayoutGrid],
  ['team', '/time', 'Box e Time', Users],
  ['calc', '/calculadoras', 'Calculadoras', Calculator],
  ['items', '/itens', 'Itens', Gem],
  ['ai', '/assistente', 'Assistente', Bot]
];

export function slotFrom(p: { id: number; slug: string; name: string }, form: string, b: Build | undefined, level?: number): Slot {
  return {
    uid: uid(), pokemonId: p.id, slug: p.slug, name: p.name, variantKey: form, abilityId: b?.ability || '', itemId: b?.item || '',
    moves: [0, 1, 2, 3].map((i) => b?.moves[i] || ''), nature: b?.nature, evs: b?.evs, tera: b?.tera, level
  };
}

const DATA_ERR = 'Não deu para carregar a Pokédex. Verifique a conexão e recarregue.';

export default function App() {
  const [dex, setDex] = useState<DexIndexItem[]>([]);
  const [db, setDb] = useState<BrainDb | null>(null);
  const [drops, setDrops] = useState<DropItem[]>([]);
  const [error, setError] = useState('');
  const [settings, setS] = useState<Settings>(() => ({ ...DEFAULT_SETTINGS, ...load<Partial<Settings>>('settings:v4', { theme: load<'dark' | 'light'>('theme-v4', 'dark') }) }));
  const [route, setRoute] = useState<Route>(parseRoute);
  const [favs, setFavs] = useState<number[]>(() => load('favorites', []));
  const [box, setBoxState] = useState<Owned[]>(() => load('box', []));
  const [teams, setTeamsState] = useState<Team[]>(loadTeams);
  const [activeId, setActiveId] = useState<string>(() => load('activeTeam', ''));
  const [msg, setMsg] = useState<{ text: string; n: number } | null>(null);
  const [lastScan, setLastScan] = useState<ScanResult | null>(null);
  const [palette, setPalette] = useState(false);
  const team = teams.find((t) => t.id === activeId) || teams[0];
  setNoTm(isCobblemon && !settings.spikesTm ? ['spikes', 'toxicspikes'] : []);
  const levelCap = settings.capOn ? settings.cap : undefined;
  const overlay = route.view === 'overlay';
  const boxRef = useRef(box);
  boxRef.current = box;

  setTermLang(settings.lang);

  useEffect(() => {
    Promise.all([loadDexIndex(), loadMovesDb(), loadAbilitiesDb(), loadSetsDb(), loadDropsDb()])
      .then(([d, moves, abilities, sets, items]) => { setDex(d); setDb({ moves, abilities, sets }); setDrops(items); })
      .catch(() => setError(DATA_ERR));
  }, []);
  useEffect(() => { document.documentElement.dataset.theme = settings.theme; save('settings:v4', settings); }, [settings]);

  useEffect(() => { void desktop?.setConfig({ generic: !isCobblemon }); }, []);

  const toast = useCallback((text: string) => setMsg({ text, n: Date.now() }), []);
  useEffect(() => {
    if (!msg) return;
    const t = setTimeout(() => setMsg(null), 3200);
    return () => clearTimeout(t);
  }, [msg]);

  const go = useCallback((path: string) => {
    if (window.location.pathname !== path) window.history.pushState({}, '', path);
    setRoute(parseRoute());
    setPalette(false);
    window.scrollTo(0, 0);
  }, []);
  useEffect(() => {
    const pop = () => setRoute(parseRoute());
    const key = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') { e.preventDefault(); setPalette((v) => !v); }
    };
    // outra janela (overlay) mexeu na box ou no time
    const sync = (e: StorageEvent) => {
      if (e.key === storeKey('box')) setBoxState(load('box', []));
      if (e.key === storeKey('favorites')) setFavs(load('favorites', []));
      if (e.key === storeKey('teams:v3')) setTeamsState(loadTeams());
      if (e.key === 'cobbledex:settings:v4' && load<Partial<Settings>>('settings:v4', {}).game !== game.id) { window.location.reload(); return; }
      if (e.key === 'cobbledex:settings:v4') setS((s) => ({ ...s, ...load('settings:v4', {}) }));
    };
    window.addEventListener('popstate', pop);
    window.addEventListener('keydown', key);
    window.addEventListener('storage', sync);
    const off = [desktop?.onNavigate(go), desktop?.onScan(setLastScan)];
    return () => { window.removeEventListener('popstate', pop); window.removeEventListener('keydown', key); window.removeEventListener('storage', sync); off.forEach((f) => f?.()); };
  }, [go]);

  const byId = useMemo(() => new Map(dex.map((p) => [p.id, p])), [dex]);

  const ctx = useMemo<AppCtx | null>(() => {
    if (!db || !dex.length) return null;
    const writeTeams = (t: Team[], id?: string) => { setTeamsState(t); save('teams:v3', t); if (id) { setActiveId(id); save('activeTeam', id); } };
    const setBox = (f: (b: Owned[]) => Owned[]) => { const next = f(boxRef.current); boxRef.current = next; setBoxState(next); save('box', next); };
    return {
      dex, byId, db, drops, settings, levelCap, route, go, favs, box, teams, team, toast, lastScan, setBox,
      setSettings: (p) => setS((s) => ({ ...s, ...p })),
      setGame: (id) => { save('settings:v4', { ...settings, game: id }); window.location.assign(route.slug ? '/' : window.location.pathname); },
      toggleFav: (id) => setFavs((f) => { const n = f.includes(id) ? f.filter((x) => x !== id) : [...f, id]; save('favorites', n); return n; }),
      addToBox: (id, form = 'base', level, own) => {
        const had = boxRef.current.find((b) => b.pokemonId === id && b.form === form);
        if (had) {
          // já tem: aproveita para atualizar nível, natureza e golpes
          if (level || own) setBox((b) => b.map((x) => (x === had ? { ...x, level: level || x.level, own: own ? { ...x.own, ...own } : x.own } : x)));
          return false;
        }
        setBox((b) => [...b, { uid: uid(), pokemonId: id, form, level, own }]);
        return true;
      },
      setTeams: writeTeams,
      patchTeam: (f) => writeTeams(teams.map((t) => (t.id === team.id ? { ...f(t), updatedAt: Date.now() } : t))),
      addToTeam: async (id, form = 'base', buildIdx = 0) => {
        const i = team.slots.indexOf(null);
        if (i < 0) { toast('O time já tem 6. Tire alguém em Box e Time.'); return; }
        const p = await loadPokemonDetail(id);
        if (!p) return;
        const b = getBuilds(p, variantOf(p, form), db, { levelCap })[buildIdx];
        writeTeams(teams.map((t) => (t.id === team.id ? { ...t, slots: t.slots.map((s, k) => (k === i ? slotFrom(p, form, b) : s)), updatedAt: Date.now() } : t)));
        toast(`${p.name} entrou no time`);
      },
      sendToCalc: (f: Fighter, side) => { save(`calc:${side}`, { ...f, item: resolveHeldItem(f.item).enName }); go('/calculadoras/dano'); }
    };
  }, [dex, byId, db, drops, settings, levelCap, route, go, favs, box, teams, team, toast, lastScan]);

  if (!ctx) {
    return <div className="boot">{error ? <><strong>{error}</strong><button type="button" className="btn" onClick={() => window.location.reload()}>Recarregar</button></> : <><img src="/favicon.svg" alt="" width={44} height={44} /><span>Abrindo a Pokédex…</span></>}</div>;
  }
  if (overlay) return <Ctx.Provider value={ctx}><Suspense fallback={null}><OverlayView /></Suspense></Ctx.Provider>;

  const view = route.slug ? <PokemonView key={route.slug} /> : {
    dex: null, team: <TeamView />, calc: <CalcView />, items: <ItemsView />, ai: <AssistantView />, settings: <SettingsView />, overlay: null
  }[route.view];
  const filled = team.slots.filter(Boolean).length;

  return (
    <Ctx.Provider value={ctx}>
      <div className="shell">
        <nav className="rail" aria-label="Principal">
          <button type="button" className="brand" onClick={() => go('/')}><img src="/favicon.svg" alt="" width={30} height={30} /><span>CobbleDex</span></button>
          <label className="gamepick" title="Jogo: muda Pokémon, golpes, itens e builds"><span>Jogando</span>
            <select aria-label="Jogo" value={game.id} onChange={(e) => ctx.setGame(e.target.value as GameId)}>{GAMES.map((g) => <option key={g.id} value={g.id}>{g.name}</option>)}</select></label>
          <button type="button" className="rail-search" onClick={() => setPalette(true)}><Search size={17} /><span>Buscar</span><kbd>Ctrl K</kbd></button>
          <div className="rail-links">
            {NAV.map(([v, path, label, Icon]) => (
              <button key={v} type="button" aria-current={route.view === v ? 'page' : undefined} onClick={() => go(path)}>
                <Icon size={19} /><span>{label}</span>{v === 'team' && filled > 0 && <em>{filled}/6</em>}
              </button>
            ))}
          </div>
          <button type="button" className="rail-cog" aria-current={route.view === 'settings' ? 'page' : undefined} onClick={() => go('/ajustes')}><Cog size={19} /><span>Ajustes</span></button>
        </nav>
        <main>
          {desktop && <UpdateBar />}
          {/* a lista fica montada para não perder filtros e rolagem ao abrir uma ficha */}
          <div hidden={route.view !== 'dex' || !!route.slug}><DexView active={route.view === 'dex' && !route.slug} /></div>
          <Suspense fallback={<div className="boot small">Carregando…</div>}>{view}</Suspense>
        </main>
        {desktop && <UpdateDialog />}
        {palette && <CommandPalette onClose={() => setPalette(false)} />}
        <div className="toast" role="status" aria-live="polite">{msg && <span key={msg.n}>{msg.text}</span>}</div>
      </div>
    </Ctx.Provider>
  );
}
