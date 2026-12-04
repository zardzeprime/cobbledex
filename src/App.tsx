import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Check,
  Download,
  HardDriveDownload,
  Image as ImageIcon,
  Moon,
  Search,
  SlidersHorizontal,
  Sparkles,
  Star,
  Sun,
  WifiOff,
  X
} from 'lucide-react';
import {
  type SpriteMode,
  getStoredFavorites,
  getStoredRecent,
  getStoredSpriteMode,
  getStoredTheme,
  loadAbilitiesDb,
  loadBiomes,
  loadDexIndex,
  loadMovesDb,
  loadPokemonDetail,
  pushRecentPokemon,
  saveFavorites,
  saveSpriteMode,
  saveTheme
} from './data/dataStore';
import { ALL_TYPES, TYPE_META } from './data/typesChart';
import type {
  AbilitiesDatabase,
  BiomeSummary,
  DexIndexItem,
  MovesDatabase,
  PokemonDetail,
  PokemonType,
  RarityTier
} from './types/pokemon';
import {
  type BeforeInstallPromptEvent,
  checkOfflineStatus,
  isRunningStandalone,
  triggerOfflinePrecache
} from './utils/pwa';
import { PokemonCard } from './components/PokemonCard';
import { PokemonDetailView } from './components/PokemonDetailView';
import { PokemonSprite } from './components/PokemonSprite';

type QuickPreset = 'all' | 'favorites' | 'mega' | 'regional' | 'legendary' | 'starter' | 'special';
type SortMode = 'id' | 'name' | 'bst' | 'atk' | 'spa' | 'spe';

const PAGE_SIZE = 48;

function parseRoutePokemon(): string | null {
  const path = window.location.pathname;
  const m = path.match(/^\/pokemon\/([^/]+)\/?$/i);
  return m ? decodeURIComponent(m[1]).toLowerCase() : null;
}

export function App() {
  const [dexIndex, setDexIndex] = useState<DexIndexItem[]>([]);
  const [biomes, setBiomes] = useState<BiomeSummary[]>([]);
  const [movesDb, setMovesDb] = useState<MovesDatabase | null>(null);
  const [abilitiesDb, setAbilitiesDb] = useState<AbilitiesDatabase | null>(null);
  const [loadingIndex, setLoadingIndex] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);

  const [selectedId, setSelectedId] = useState<number | null>(null);
  const [selectedDetail, setSelectedDetail] = useState<PokemonDetail | null>(null);
  const [loadingDetail, setLoadingDetail] = useState(false);

  const [query, setQuery] = useState('');
  const [preset, setPreset] = useState<QuickPreset>('all');
  const [typeFilter, setTypeFilter] = useState<PokemonType | 'all'>('all');
  const [biomeFilter, setBiomeFilter] = useState<string>('all');
  const [genFilter, setGenFilter] = useState<number | 'all'>('all');
  const [rarityFilter, setRarityFilter] = useState<RarityTier | 'all'>('all');
  const [sortMode, setSortMode] = useState<SortMode>('id');
  const [visibleCount, setVisibleCount] = useState(PAGE_SIZE);

  const [favorites, setFavorites] = useState<number[]>(() => getStoredFavorites());
  const [recentIds, setRecentIds] = useState<number[]>(() => getStoredRecent());
  const [theme, setTheme] = useState<'dark' | 'light'>(() => getStoredTheme());
  const [spriteMode, setSpriteMode] = useState<SpriteMode>(() => getStoredSpriteMode());

  const [installPrompt, setInstallPrompt] = useState<BeforeInstallPromptEvent | null>(null);
  const [isStandalone] = useState(() => isRunningStandalone());
  const [showInstallModal, setShowInstallModal] = useState(false);
  const [isOffline, setIsOffline] = useState(() => (typeof navigator !== 'undefined' ? !navigator.onLine : false));
  const [precacheState, setPrecacheState] = useState<{
    active: boolean;
    done: boolean;
    completed: number;
    total: number;
  }>({
    active: false,
    done: false,
    completed: 0,
    total: 13
  });
  const [toast, setToast] = useState<string | null>(null);

  const searchInputRef = useRef<HTMLInputElement>(null);
  const loadMoreRef = useRef<HTMLDivElement>(null);

  const notify = useCallback((msg: string) => {
    setToast(msg);
  }, []);

  useEffect(() => {
    if (!toast) return;
    const t = setTimeout(() => setToast(null), 2600);
    return () => clearTimeout(t);
  }, [toast]);

  useEffect(() => {
    document.documentElement.setAttribute('data-theme', theme);
    saveTheme(theme);
  }, [theme]);

  const handleGoHome = useCallback(() => {
    setSelectedId(null);
    if (window.location.pathname !== '/') {
      window.history.pushState({}, '', '/');
    }
  }, []);

  useEffect(() => {
    const onBeforeInstall = (e: Event) => {
      e.preventDefault();
      setInstallPrompt(e as BeforeInstallPromptEvent);
    };
    const onOnline = () => setIsOffline(false);
    const onOffline = () => setIsOffline(true);
    const onSwMessage = (e: MessageEvent) => {
      if (e.data?.type === 'OFFLINE_STATUS') {
        const { cachedCount, total, ready } = e.data;
        setPrecacheState({ active: false, done: Boolean(ready), completed: cachedCount ?? 0, total: total ?? 13 });
      } else if (e.data?.type === 'PRECACHE_PROGRESS') {
        const { completed, total } = e.data;
        const done = completed >= total;
        setPrecacheState({ active: !done, done, completed, total });
        if (done) notify('Base completa de 1.025 Pokémon salva para uso offline!');
      }
    };
    checkOfflineStatus();
    const onKeyDown = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        searchInputRef.current?.focus();
      } else if (
        e.key === '/' &&
        document.activeElement?.tagName !== 'INPUT' &&
        document.activeElement?.tagName !== 'SELECT'
      ) {
        e.preventDefault();
        searchInputRef.current?.focus();
      } else if (e.key === 'Escape' && selectedId !== null) {
        handleGoHome();
      }
    };

    window.addEventListener('beforeinstallprompt', onBeforeInstall);
    window.addEventListener('online', onOnline);
    window.addEventListener('offline', onOffline);
    window.addEventListener('keydown', onKeyDown);
    navigator.serviceWorker?.addEventListener('message', onSwMessage);

    return () => {
      window.removeEventListener('beforeinstallprompt', onBeforeInstall);
      window.removeEventListener('online', onOnline);
      window.removeEventListener('offline', onOffline);
      window.removeEventListener('keydown', onKeyDown);
      navigator.serviceWorker?.removeEventListener('message', onSwMessage);
    };
  }, [notify, selectedId, handleGoHome]);

  useEffect(() => {
    let mounted = true;
    Promise.all([loadDexIndex(), loadBiomes()])
      .then(([idx, bms]) => {
        if (!mounted) return;
        setDexIndex(idx);
        setBiomes(bms);
        setLoadingIndex(false);

        const params = new URLSearchParams(window.location.search);
        if (params.get('filter') === 'legendary') setPreset('legendary');
        if (params.get('filter') === 'favorites') setPreset('favorites');
        if (params.get('focus') === 'search') {
          setTimeout(() => searchInputRef.current?.focus(), 100);
        }

        const routeSlug = parseRoutePokemon();
        if (routeSlug) {
          const found = idx.find(
            (p) => String(p.id) === routeSlug || p.slug === routeSlug || p.name.toLowerCase() === routeSlug
          );
          if (found) setSelectedId(found.id);
        }
      })
      .catch((err) => {
        if (!mounted) return;
        setLoadError(err instanceof Error ? err.message : 'Erro ao carregar dados da Pokédex.');
        setLoadingIndex(false);
      });

    return () => {
      mounted = false;
    };
  }, []);

  useEffect(() => {
    const onPopState = () => {
      const routeSlug = parseRoutePokemon();
      if (!routeSlug) {
        setSelectedId(null);
        return;
      }
      const found = dexIndex.find(
        (p) => String(p.id) === routeSlug || p.slug === routeSlug || p.name.toLowerCase() === routeSlug
      );
      setSelectedId(found ? found.id : null);
    };
    window.addEventListener('popstate', onPopState);
    return () => window.removeEventListener('popstate', onPopState);
  }, [dexIndex]);

  useEffect(() => {
    if (selectedId === null) {
      setSelectedDetail(null);
      return;
    }
    let active = true;
    setLoadingDetail(true);

    Promise.all([
      loadPokemonDetail(selectedId),
      movesDb ? Promise.resolve(movesDb) : loadMovesDb(),
      abilitiesDb ? Promise.resolve(abilitiesDb) : loadAbilitiesDb()
    ])
      .then(([detail, mvDb, abDb]) => {
        if (!active) return;
        setSelectedDetail(detail);
        if (!movesDb) setMovesDb(mvDb);
        if (!abilitiesDb) setAbilitiesDb(abDb);
        setLoadingDetail(false);
        setRecentIds(pushRecentPokemon(selectedId));
        window.scrollTo({ top: 0, behavior: 'instant' as ScrollBehavior });
      })
      .catch(() => {
        if (!active) return;
        setLoadingDetail(false);
        notify('Sem conexão para baixar este bloco. Ative o Modo Offline quando estiver online!');
      });

    return () => {
      active = false;
    };
  }, [selectedId, movesDb, abilitiesDb, notify]);

  const openPokemon = useCallback(
    (idOrItem: number | DexIndexItem) => {
      const item = typeof idOrItem === 'number' ? dexIndex.find((p) => p.id === idOrItem) : idOrItem;
      if (!item) return;
      setSelectedId(item.id);
      const nextUrl = `/pokemon/${item.slug}`;
      if (window.location.pathname !== nextUrl) {
        window.history.pushState({ id: item.id }, '', nextUrl);
      }
    },
    [dexIndex]
  );

  const toggleFav = useCallback((id: number) => {
    setFavorites((prev) => {
      const next = prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id];
      saveFavorites(next);
      return next;
    });
  }, []);

  const favSet = useMemo(() => new Set(favorites), [favorites]);

  const filteredList = useMemo(() => {
    const rawQ = query.trim().toLowerCase();
    const numericQ = rawQ.replace(/^#/, '').replace(/^0+/, '');

    const res = dexIndex.filter((p) => {
      if (preset === 'favorites' && !favSet.has(p.id)) return false;
      if (preset === 'mega' && !p.hasMega) return false;
      if (preset === 'regional' && !p.hasRegional) return false;
      if (preset === 'legendary' && !p.isLegendary && !p.isMythical) return false;
      if (preset === 'starter' && !p.isStarter) return false;
      if (preset === 'special' && !p.hasSpecial) return false;

      if (typeFilter !== 'all' && !p.types.includes(typeFilter)) return false;
      if (biomeFilter !== 'all' && !p.biomes.includes(biomeFilter)) return false;
      if (genFilter !== 'all' && p.gen !== genFilter) return false;
      if (rarityFilter !== 'all' && p.rarity !== rarityFilter) return false;

      if (rawQ) {
        const matchName = p.name.toLowerCase().includes(rawQ) || p.slug.includes(rawQ);
        const matchNum = numericQ.length > 0 && /^\d+$/.test(numericQ) && String(p.id) === numericQ;
        const matchNumPrefix =
          numericQ.length > 0 && /^\d+$/.test(numericQ) && String(p.id).startsWith(numericQ);
        const matchType = p.types.some(
          (t) => t.includes(rawQ) || TYPE_META[t].pt.toLowerCase().includes(rawQ)
        );
        const matchBiome =
          p.biomes.some((b) => b.toLowerCase().includes(rawQ)) ||
          p.biomeSearch.toLowerCase().includes(rawQ);

        if (!matchName && !matchNum && !matchNumPrefix && !matchType && !matchBiome) {
          return false;
        }
      }
      return true;
    });

    if (sortMode === 'id') return res;
    const copy = [...res];
    copy.sort((a, b) => {
      if (sortMode === 'name') return a.name.localeCompare(b.name);
      if (sortMode === 'bst') return b.bst - a.bst || a.id - b.id;
      if (sortMode === 'atk') return b.stats[1] - a.stats[1] || a.id - b.id;
      if (sortMode === 'spa') return b.stats[3] - a.stats[3] || a.id - b.id;
      if (sortMode === 'spe') return b.stats[5] - a.stats[5] || a.id - b.id;
      return a.id - b.id;
    });
    return copy;
  }, [dexIndex, query, preset, favSet, typeFilter, biomeFilter, genFilter, rarityFilter, sortMode]);

  useEffect(() => {
    setVisibleCount(PAGE_SIZE);
  }, [query, preset, typeFilter, biomeFilter, genFilter, rarityFilter, sortMode]);

  useEffect(() => {
    if (selectedId !== null) return;
    const node = loadMoreRef.current;
    if (!node) return;
    const obs = new IntersectionObserver(
      (entries) => {
        if (entries[0]?.isIntersecting) {
          setVisibleCount((c) => Math.min(filteredList.length, c + PAGE_SIZE));
        }
      },
      { rootMargin: '260px' }
    );
    obs.observe(node);
    return () => obs.disconnect();
  }, [filteredList.length, selectedId]);

  const visiblePokemon = useMemo(
    () => filteredList.slice(0, visibleCount),
    [filteredList, visibleCount]
  );

  const recentItems = useMemo(
    () => recentIds.map((id) => dexIndex.find((p) => p.id === id)).filter(Boolean) as DexIndexItem[],
    [recentIds, dexIndex]
  );

  const handleInstallClick = async () => {
    if (installPrompt) {
      await installPrompt.prompt();
      const choice = await installPrompt.userChoice;
      if (choice.outcome === 'accepted') {
        notify('CobbleDex instalado com sucesso!');
        setInstallPrompt(null);
      }
    } else {
      setShowInstallModal(true);
    }
  };

  const handlePrecacheOffline = () => {
    if (precacheState.active) return;
    const ok = triggerOfflinePrecache();
    if (ok) {
      setPrecacheState((s) => ({ ...s, active: true }));
      notify('Baixando todos os 1.025 Pokémon para acesso 100% offline...');
    } else {
      notify('Service Worker inicializando — recarregue a página em 2 segundos e tente novamente.');
    }
  };

  const cycleSpriteMode = () => {
    const order: SpriteMode[] = ['cobblemon', 'official', 'pixel'];
    const next = order[(order.indexOf(spriteMode) + 1) % order.length];
    setSpriteMode(next);
    saveSpriteMode(next);
    const label =
      next === 'cobblemon' ? 'Cobblemon (Prioridade)' : next === 'official' ? 'Arte Oficial' : 'Pixel Showdown';
    notify(`Sprites alterados para: ${label}`);
  };

  const resetFilters = () => {
    setQuery('');
    setPreset('all');
    setTypeFilter('all');
    setBiomeFilter('all');
    setGenFilter('all');
    setRarityFilter('all');
    setSortMode('id');
  };

  const hasActiveFilters =
    query.trim() !== '' ||
    preset !== 'all' ||
    typeFilter !== 'all' ||
    biomeFilter !== 'all' ||
    genFilter !== 'all' ||
    rarityFilter !== 'all';

  return (
    <div className="app-shell">
      <header className="topbar">
        <div className="topbar-inner">
          <button type="button" className="brand-btn" onClick={handleGoHome} title="Voltar para a tela inicial">
            <img src="/favicon.svg" alt="CobbleDex" className="brand-icon" />
            <div className="brand-text">
              <span className="brand-title">
                CobbleDex
                <span className="brand-badge">PWA</span>
              </span>
              <span className="brand-sub">Cobblemon &amp; Cobbleverse</span>
            </div>
          </button>

          <div className="search-wrap">
            <Search size={16} className="search-icon" />
            <input
              ref={searchInputRef}
              type="search"
              className="search-input"
              placeholder="Buscar por nome, #número, tipo ou bioma (ex: Selva, Nether)..."
              value={query}
              onChange={(e) => {
                setQuery(e.target.value);
                if (selectedId !== null) handleGoHome();
              }}
              aria-label="Buscar Pokémon por nome, número, tipo ou bioma"
            />
            {query ? (
              <button
                type="button"
                className="search-clear"
                onClick={() => setQuery('')}
                aria-label="Limpar busca"
              >
                <X size={13} />
              </button>
            ) : (
              <span className="search-kbd">/</span>
            )}
          </div>

          <div className="topbar-actions">
            {isOffline && (
              <span className="icon-pill offline-pill" title="Modo Offline ativo">
                <WifiOff size={15} />
                <span className="hide-sm">Offline</span>
              </span>
            )}

            <button
              type="button"
              className={`icon-pill ${precacheState.done ? 'active' : ''}`}
              onClick={handlePrecacheOffline}
              title="Salvar todos os 1.025 Pokémon no cache para jogar sem internet"
            >
              {precacheState.done ? <Check size={15} /> : <HardDriveDownload size={15} />}
              <span className="hide-sm">
                {precacheState.active
                  ? `Salvando ${precacheState.completed}/${precacheState.total}`
                  : precacheState.done
                  ? 'Offline Pronto'
                  : 'Baixar Offline'}
              </span>
            </button>

            <button
              type="button"
              className="icon-pill"
              onClick={cycleSpriteMode}
              title="Alternar estilo de sprite (Cobblemon / Arte Oficial / Pixel)"
            >
              <ImageIcon size={15} />
              <span className="hide-sm">
                {spriteMode === 'cobblemon' ? 'Cobblemon' : spriteMode === 'official' ? 'Oficial' : 'Pixel'}
              </span>
            </button>

            {!isStandalone && (
              <button
                type="button"
                className="icon-pill primary"
                onClick={handleInstallClick}
                title="Instalar CobbleDex como aplicativo"
              >
                <Download size={15} />
                <span>Instalar</span>
              </button>
            )}

            <button
              type="button"
              className="icon-pill"
              onClick={() => setTheme((t) => (t === 'dark' ? 'light' : 'dark'))}
              aria-label="Alternar tema claro ou escuro"
              title="Alternar tema"
            >
              {theme === 'dark' ? <Sun size={15} /> : <Moon size={15} />}
            </button>
          </div>
        </div>
      </header>

      <main className="main-container">
        {loadingIndex ? (
          <div className="empty-state" style={{ marginTop: 32 }}>
            <Sparkles size={26} style={{ color: 'var(--accent)' }} />
            <strong>Carregando CobbleDex (1.025 Pokémon)...</strong>
            <span style={{ fontSize: '0.82rem' }}>Otimizado para memória ultrabaixa enquanto o Minecraft roda</span>
          </div>
        ) : loadError ? (
          <div className="empty-state" style={{ marginTop: 32 }}>
            <strong>Não foi possível carregar os dados</strong>
            <span>{loadError}</span>
          </div>
        ) : selectedId !== null ? (
          loadingDetail || !selectedDetail || !movesDb || !abilitiesDb ? (
            <div className="empty-state" style={{ marginTop: 32 }}>
              <Sparkles size={24} style={{ color: 'var(--accent)' }} />
              <strong>Carregando ficha completa...</strong>
            </div>
          ) : (
            <PokemonDetailView
              pokemon={selectedDetail}
              movesDb={movesDb}
              abilitiesDb={abilitiesDb}
              isFav={favSet.has(selectedDetail.id)}
              spriteMode={spriteMode}
              onBack={handleGoHome}
              onSelectPokemon={openPokemon}
              onToggleFav={toggleFav}
              onNotify={notify}
            />
          )
        ) : (
          <>
            {recentItems.length > 0 && !hasActiveFilters && (
              <div className="recent-strip" aria-label="Visualizados recentemente">
                <span className="recent-label">Recentes:</span>
                {recentItems.map((p) => (
                  <button
                    key={p.id}
                    type="button"
                    className="recent-pill"
                    onClick={() => openPokemon(p)}
                  >
                    <PokemonSprite
                      dexId={p.id}
                      name={p.name}
                      cobblemonSlug={p.slug}
                      showdownSlug={p.slug}
                      mode={spriteMode}
                      className="brand-icon"
                    />
                    <span>{p.name}</span>
                  </button>
                ))}
              </div>
            )}

            <section className="filters-panel" aria-label="Filtros da Pokédex">
              <div className="quick-tabs">
                <button
                  type="button"
                  className={`chip-btn ${preset === 'all' ? 'active' : ''}`}
                  onClick={() => setPreset('all')}
                >
                  Todos ({dexIndex.length})
                </button>
                <button
                  type="button"
                  className={`chip-btn ${preset === 'favorites' ? 'active' : ''}`}
                  onClick={() => setPreset('favorites')}
                >
                  <Star size={13} />
                  Favoritos ({favorites.length})
                </button>
                <button
                  type="button"
                  className={`chip-btn ${preset === 'mega' ? 'active' : ''}`}
                  onClick={() => setPreset('mega')}
                >
                  ✦ Mega Evoluções
                </button>
                <button
                  type="button"
                  className={`chip-btn ${preset === 'regional' ? 'active' : ''}`}
                  onClick={() => setPreset('regional')}
                >
                  Formas Regionais
                </button>
                <button
                  type="button"
                  className={`chip-btn ${preset === 'legendary' ? 'active' : ''}`}
                  onClick={() => setPreset('legendary')}
                >
                  ★ Lendários &amp; Míticos
                </button>
                <button
                  type="button"
                  className={`chip-btn ${preset === 'starter' ? 'active' : ''}`}
                  onClick={() => setPreset('starter')}
                >
                  Iniciais
                </button>
                <button
                  type="button"
                  className={`chip-btn ${preset === 'special' ? 'active' : ''}`}
                  onClick={() => setPreset('special')}
                >
                  Especiais / Gmax
                </button>
              </div>

              <div className="filter-selects">
                <div className="select-group">
                  <label className="select-label" htmlFor="filter-type">Tipo</label>
                  <select
                    id="filter-type"
                    className="filter-select"
                    value={typeFilter}
                    onChange={(e) => setTypeFilter(e.target.value as PokemonType | 'all')}
                  >
                    <option value="all">Todos os 18 Tipos</option>
                    {ALL_TYPES.map((t) => (
                      <option key={t} value={t}>
                        {TYPE_META[t].pt}
                      </option>
                    ))}
                  </select>
                </div>

                <div className="select-group">
                  <label className="select-label" htmlFor="filter-biome">Bioma do Minecraft</label>
                  <select
                    id="filter-biome"
                    className="filter-select"
                    value={biomeFilter}
                    onChange={(e) => setBiomeFilter(e.target.value)}
                  >
                    <option value="all">Todos os Biomas</option>
                    {biomes.map((b) => (
                      <option key={b.name} value={b.name}>
                        {b.name} ({b.count})
                      </option>
                    ))}
                  </select>
                </div>

                <div className="select-group">
                  <label className="select-label" htmlFor="filter-gen">Geração</label>
                  <select
                    id="filter-gen"
                    className="filter-select"
                    value={genFilter}
                    onChange={(e) =>
                      setGenFilter(e.target.value === 'all' ? 'all' : Number(e.target.value))
                    }
                  >
                    <option value="all">Todas (Gen 1–9)</option>
                    <option value={1}>Gen 1 — Kanto</option>
                    <option value={2}>Gen 2 — Johto</option>
                    <option value={3}>Gen 3 — Hoenn</option>
                    <option value={4}>Gen 4 — Sinnoh</option>
                    <option value={5}>Gen 5 — Unova</option>
                    <option value={6}>Gen 6 — Kalos</option>
                    <option value={7}>Gen 7 — Alola</option>
                    <option value={8}>Gen 8 — Galar / Hisui</option>
                    <option value={9}>Gen 9 — Paldea</option>
                  </select>
                </div>

                <div className="select-group">
                  <label className="select-label" htmlFor="filter-rarity">Raridade Spawn</label>
                  <select
                    id="filter-rarity"
                    className="filter-select"
                    value={rarityFilter}
                    onChange={(e) => setRarityFilter(e.target.value as RarityTier | 'all')}
                  >
                    <option value="all">Todas Raridades</option>
                    <option value="common">Comum (Common)</option>
                    <option value="uncommon">Incomum (Uncommon)</option>
                    <option value="rare">Raro (Rare)</option>
                    <option value="ultra-rare">Ultra-Raro (Ultra-Rare)</option>
                  </select>
                </div>

                <div className="select-group">
                  <label className="select-label" htmlFor="filter-sort">Ordenar por</label>
                  <select
                    id="filter-sort"
                    className="filter-select"
                    value={sortMode}
                    onChange={(e) => setSortMode(e.target.value as SortMode)}
                  >
                    <option value="id"># Número Pokédex</option>
                    <option value="name">Nome (A–Z)</option>
                    <option value="bst">Maior BST (Total)</option>
                    <option value="atk">Maior Ataque</option>
                    <option value="spa">Maior Atq. Especial</option>
                    <option value="spe">Maior Velocidade</option>
                  </select>
                </div>
              </div>
            </section>

            <div className="results-bar">
              <span>
                Exibindo <strong>{visiblePokemon.length}</strong> de{' '}
                <strong>{filteredList.length}</strong> Pokémon
                {biomeFilter !== 'all' ? ` em ${biomeFilter}` : ''}
              </span>

              {hasActiveFilters && (
                <button type="button" className="chip-btn" onClick={resetFilters}>
                  <SlidersHorizontal size={13} />
                  <span>Limpar filtros</span>
                </button>
              )}
            </div>

            {filteredList.length === 0 ? (
              <div className="empty-state">
                <Search size={26} style={{ color: 'var(--text-dim)' }} />
                <strong>Nenhum Pokémon encontrado</strong>
                <span>Tente buscar outro nome, número (#1–#1025), tipo ou bioma do Minecraft.</span>
                <button type="button" className="icon-pill primary" onClick={resetFilters}>
                  Mostrar todos os 1.025 Pokémon
                </button>
              </div>
            ) : (
              <>
                <section className="dex-grid" aria-label="Lista de Pokémon">
                  {visiblePokemon.map((item) => (
                    <PokemonCard
                      key={item.id}
                      item={item}
                      isFav={favSet.has(item.id)}
                      spriteMode={spriteMode}
                      onSelect={openPokemon}
                      onToggleFav={toggleFav}
                    />
                  ))}
                </section>

                {visibleCount < filteredList.length && (
                  <div ref={loadMoreRef} className="load-more-wrap">
                    <button
                      type="button"
                      className="icon-pill"
                      onClick={() => setVisibleCount((c) => Math.min(filteredList.length, c + PAGE_SIZE))}
                    >
                      Carregar mais Pokémon ({filteredList.length - visibleCount} restantes)
                    </button>
                  </div>
                )}
              </>
            )}
          </>
        )}
      </main>

      <footer className="footer">
        CobbleDex PWA • Baseado em Cobblemon, Cobbleverse Wiki (Lumyverse), Pokémon Showdown &amp; PokéAPI •
        Projeto fã independente sem afiliação oficial à Nintendo, Game Freak ou Mojang.
      </footer>

      {showInstallModal && (
        <div className="modal-backdrop" onClick={() => setShowInstallModal(false)}>
          <div className="modal-card" onClick={(e) => e.stopPropagation()}>
            <div className="panel-header">
              <strong style={{ fontSize: '1.05rem' }}>Instalar CobbleDex como App</strong>
              <button
                type="button"
                className="icon-pill"
                style={{ height: 30, padding: '0 8px' }}
                onClick={() => setShowInstallModal(false)}
              >
                <X size={15} />
              </button>
            </div>
            <p style={{ margin: 0, fontSize: '0.86rem', color: 'var(--text-muted)', lineHeight: 1.55 }}>
              O CobbleDex abre em janela dedicada super leve (ideal para deixar ao lado do Minecraft) e funciona
              offline após o primeiro carregamento:
            </p>
            <div style={{ fontSize: '0.84rem', display: 'flex', flexDirection: 'column', gap: 8 }}>
              <div>
                <strong>PC (Chrome / Edge / Brave):</strong> clique no ícone de instalação na barra de endereços ou em{' '}
                <em>Menu → Salvar e compartilhar → Instalar CobbleDex</em>.
              </div>
              <div>
                <strong>Android (Chrome):</strong> toque em <em>Menu (⋮) → Instalar aplicativo</em>.
              </div>
              <div>
                <strong>iPhone / iPad (Safari):</strong> toque em <em>Compartilhar → Adicionar à Tela de Início</em>.
              </div>
            </div>
            <button
              type="button"
              className="icon-pill primary"
              style={{ justifyContent: 'center', marginTop: 4 }}
              onClick={() => setShowInstallModal(false)}
            >
              Entendi
            </button>
          </div>
        </div>
      )}

      {toast && (
        <div className="toast" role="status" aria-live="polite">
          <Check size={15} style={{ color: 'var(--accent)' }} />
          <span>{toast}</span>
        </div>
      )}
    </div>
  );
}

export default App;
