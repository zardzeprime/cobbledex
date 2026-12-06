import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowUp,
  Check,
  Compass,
  Download,
  HardDriveDownload,
  LayoutGrid,
  Lightbulb,
  List,
  Moon,
  Search,
  SlidersHorizontal,
  Sparkles,
  Star,
  Sun,
  Trees,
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
import { formatDexNum, RARITY_META } from './utils/variantHelpers';
import { PokemonCard } from './components/PokemonCard';
import { PokemonDetailView } from './components/PokemonDetailView';
import { PokemonSprite } from './components/PokemonSprite';
import { TypeBadge } from './components/TypeBadge';

type QuickPreset = 'all' | 'favorites' | 'mega' | 'regional' | 'legendary' | 'starter' | 'special' | 'rideable' | 'shoulder' | 'light';
type SortMode = 'id' | 'name' | 'bst' | 'atk' | 'spa' | 'spe';
type ViewDensity = 'grid' | 'compact';

const PAGE_SIZE = 48;

function normalizeText(str: string): string {
  return str
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .trim();
}

const TYPE_TOKEN_MAP: Record<string, PokemonType> = (() => {
  const map: Record<string, PokemonType> = {};
  for (const t of ALL_TYPES) {
    map[t] = t;
    map[normalizeText(TYPE_META[t].pt)] = t;
  }
  return map;
})();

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
  const [initialVariantKey, setInitialVariantKey] = useState<string | null>(null);
  const [selectedDetail, setSelectedDetail] = useState<PokemonDetail | null>(null);
  const [loadingDetail, setLoadingDetail] = useState(false);

  const [query, setQuery] = useState('');
  const [searchFocused, setSearchFocused] = useState(false);
  const [spotlightIdx, setSpotlightIdx] = useState(0);

  const [preset, setPreset] = useState<QuickPreset>('all');
  const [selectedTypes, setSelectedTypes] = useState<PokemonType[]>([]);
  const [biomeFilter, setBiomeFilter] = useState<string>('all');
  const [genFilter, setGenFilter] = useState<number | 'all'>('all');
  const [rarityFilter, setRarityFilter] = useState<RarityTier | 'all'>('all');
  const [sortMode, setSortMode] = useState<SortMode>('id');
  const [showFilters, setShowFilters] = useState(true);
  const [density, setDensity] = useState<ViewDensity>('grid');
  const [visibleCount, setVisibleCount] = useState(PAGE_SIZE);
  const [showScrollTop, setShowScrollTop] = useState(false);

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
  const searchWrapRef = useRef<HTMLDivElement>(null);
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

  useEffect(() => {
    const onScroll = () => {
      setShowScrollTop(window.scrollY > 420);
    };
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => window.removeEventListener('scroll', onScroll);
  }, []);

  useEffect(() => {
    const onClickOutside = (e: MouseEvent) => {
      if (searchWrapRef.current && !searchWrapRef.current.contains(e.target as Node)) {
        setSearchFocused(false);
      }
    };
    document.addEventListener('mousedown', onClickOutside);
    return () => document.removeEventListener('mousedown', onClickOutside);
  }, []);

  const handleGoHome = useCallback(() => {
    setSelectedId(null);
    setInitialVariantKey(null);
    if (window.location.pathname !== '/') {
      window.history.pushState({}, '', '/');
    }
    document.title = 'CobbleDex — Pokédex Cobblemon & Cobbleverse';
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
      const targetTag = (document.activeElement as HTMLElement | null)?.tagName;
      const inField = targetTag === 'INPUT' || targetTag === 'SELECT' || targetTag === 'TEXTAREA';

      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        searchInputRef.current?.focus();
        searchInputRef.current?.select();
      } else if (e.key === '/' && !inField) {
        e.preventDefault();
        searchInputRef.current?.focus();
      } else if (e.key === 'Escape') {
        if (searchFocused) {
          setSearchFocused(false);
          searchInputRef.current?.blur();
        } else if (showInstallModal) {
          setShowInstallModal(false);
        } else if (selectedId !== null && !inField) {
          handleGoHome();
        }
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
  }, [notify, selectedId, handleGoHome, searchFocused, showInstallModal]);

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
        if (detail) {
          document.title = `${detail.name} (${formatDexNum(detail.id)}) — CobbleDex`;
        }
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

  const inferVariantFromQuery = useCallback((item: DexIndexItem, rawQuery: string): string | null => {
    const q = normalizeText(rawQuery);
    if (!q || !item.formList?.length) return null;
    const tokens = q.split(/\s+/).filter(Boolean);
    const nonNameTokens = tokens.filter((t) => !normalizeText(item.name).includes(t) && t !== item.slug);
    if (!nonNameTokens.length) return null;

    let bestId: string | null = null;
    let bestScore = 0;
    for (const [fId, fName] of item.formList) {
      const fn = normalizeText(fName);
      let score = 0;
      for (const tok of nonNameTokens) {
        const mapped = tok
          .replace(/^alolan$/, 'alola')
          .replace(/^galarian$/, 'galar')
          .replace(/^hisuian$/, 'hisui')
          .replace(/^paldean$/, 'paldea')
          .replace(/^gigantamax$/, 'gmax');
        if (fn === mapped || fId === mapped) score += 5;
        else if (fn.includes(mapped) || fId.includes(mapped)) score += 3;
      }
      if (score > bestScore) {
        bestScore = score;
        bestId = fId;
      }
    }
    return bestId;
  }, []);

  const openPokemon = useCallback(
    (idOrItem: number | DexIndexItem) => {
      const item = typeof idOrItem === 'number' ? dexIndex.find((p) => p.id === idOrItem) : idOrItem;
      if (!item) return;
      const matchedForm = typeof idOrItem === 'object' ? inferVariantFromQuery(item, query) : null;
      setInitialVariantKey(matchedForm);
      setSelectedId(item.id);
      setSearchFocused(false);
      const nextUrl = `/pokemon/${item.slug}`;
      if (window.location.pathname !== nextUrl) {
        window.history.pushState({ id: item.id }, '', nextUrl);
      }
    },
    [dexIndex, inferVariantFromQuery, query]
  );

  const toggleFav = useCallback((id: number) => {
    setFavorites((prev) => {
      const next = prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id];
      saveFavorites(next);
      return next;
    });
  }, []);

  const toggleType = useCallback((t: PokemonType) => {
    setSelectedTypes((prev) => {
      if (prev.includes(t)) return prev.filter((x) => x !== t);
      if (prev.length >= 2) return [prev[1], t];
      return [...prev, t];
    });
  }, []);

  const favSet = useMemo(() => new Set(favorites), [favorites]);

  // Precomputed normalized index for zero-lag multi-token search (names, forms, types, biomes & Minecraft drops!)
  const searchableIndex = useMemo(() => {
    return dexIndex.map((p) => {
      const typesForSearch = p.allTypes?.length ? p.allTypes : p.types;
      const ptTypes = typesForSearch.map((t) => normalizeText(TYPE_META[t].pt)).join(' ');
      const enTypes = typesForSearch.join(' ');
      const biomesText = normalizeText(`${p.biomes.join(' ')} ${p.biomeSearch}`);
      const formsText = normalizeText(p.formSearch || '');
      const dropsText = normalizeText(p.dropSearch || '');
      return {
        item: p,
        allTypes: typesForSearch,
        idStr: String(p.id),
        paddedId: String(p.id).padStart(4, '0'),
        haystack: `${normalizeText(p.name)} ${p.slug} ${formsText} ${ptTypes} ${enTypes} ${biomesText} ${dropsText}`
      };
    });
  }, [dexIndex]);

  // Quick Spotlight matches for instant jumping from anywhere (including detail view)
  const spotlightMatches = useMemo(() => {
    const rawQ = normalizeText(query).replace(/^#/, '');
    if (!rawQ) return [] as DexIndexItem[];
    const tokens = rawQ.split(/\s+/).filter(Boolean);
    const exactNum = /^\d+$/.test(rawQ) ? Number(rawQ) : null;
    const matches: DexIndexItem[] = [];

    for (let i = 0; i < searchableIndex.length; i++) {
      const entry = searchableIndex[i];
      const p = entry.item;
      let ok = true;
      for (const tok of tokens) {
        const clean = tok.replace(/^#/, '');
        if (/^\d+$/.test(clean)) {
          if (entry.idStr !== String(Number(clean)) && !entry.paddedId.includes(clean)) {
            ok = false;
            break;
          }
        } else {
          const mt = TYPE_TOKEN_MAP[clean];
          if (mt && entry.allTypes.includes(mt)) continue;
          if (!entry.haystack.includes(clean)) {
            ok = false;
            break;
          }
        }
      }
      if (ok) matches.push(p);
    }

    if (exactNum !== null) {
      matches.sort((a, b) => (a.id === exactNum ? -1 : b.id === exactNum ? 1 : a.id - b.id));
    }
    return matches.slice(0, 7);
  }, [searchableIndex, query]);

  useEffect(() => {
    setSpotlightIdx(0);
  }, [query]);

  // Quick category counters
  const presetCounts = useMemo(() => {
    let mega = 0;
    let regional = 0;
    let legendary = 0;
    let starter = 0;
    let special = 0;
    let rideable = 0;
    let shoulder = 0;
    let light = 0;
    let withDrops = 0;
    for (const p of dexIndex) {
      if (p.hasMega) mega++;
      if (p.hasRegional) regional++;
      if (p.isLegendary || p.isMythical || p.isUltraBeast || p.isParadox) legendary++;
      if (p.isStarter) starter++;
      if (p.hasSpecial) special++;
      if (p.rideable) rideable++;
      if (p.shoulderMountable) shoulder++;
      if (p.lightLevel && p.lightLevel > 0) light++;
      if (p.dropCount && p.dropCount > 0) withDrops++;
    }
    return { mega, regional, legendary, starter, special, rideable, shoulder, light, withDrops };
  }, [dexIndex]);

  const filteredList = useMemo(() => {
    const rawQ = normalizeText(query).replace(/^#/, '');
    const tokens = rawQ ? rawQ.split(/\s+/).filter(Boolean) : [];
    const exactNum = /^\d+$/.test(rawQ) ? Number(rawQ) : null;

    const res: DexIndexItem[] = [];

    for (let i = 0; i < searchableIndex.length; i++) {
      const entry = searchableIndex[i];
      const p = entry.item;

      if (preset === 'favorites' && !favSet.has(p.id)) continue;
      if (preset === 'mega' && !p.hasMega) continue;
      if (preset === 'regional' && !p.hasRegional) continue;
      if (preset === 'legendary' && !p.isLegendary && !p.isMythical && !p.isUltraBeast && !p.isParadox) continue;
      if (preset === 'starter' && !p.isStarter) continue;
      if (preset === 'special' && !p.hasSpecial) continue;
      if (preset === 'rideable' && !p.rideable) continue;
      if (preset === 'shoulder' && !p.shoulderMountable) continue;
      if (preset === 'light' && !(p.lightLevel && p.lightLevel > 0)) continue;

      if (selectedTypes.length > 0 && !selectedTypes.every((t) => entry.allTypes.includes(t))) continue;
      if (biomeFilter !== 'all' && !p.biomes.includes(biomeFilter)) continue;
      if (genFilter !== 'all' && p.gen !== genFilter) continue;
      if (rarityFilter !== 'all' && p.rarity !== rarityFilter) continue;

      if (tokens.length > 0) {
        let allOk = true;
        for (const tok of tokens) {
          const clean = tok.replace(/^#/, '');
          if (/^\d+$/.test(clean)) {
            if (entry.idStr !== String(Number(clean)) && !entry.paddedId.includes(clean)) {
              allOk = false;
              break;
            }
          } else {
            const mt = TYPE_TOKEN_MAP[clean];
            if (mt && p.types.includes(mt)) continue;
            if (!entry.haystack.includes(clean)) {
              allOk = false;
              break;
            }
          }
        }
        if (!allOk) continue;
      }

      res.push(p);
    }

    res.sort((a, b) => {
      if (exactNum !== null) {
        if (a.id === exactNum && b.id !== exactNum) return -1;
        if (b.id === exactNum && a.id !== exactNum) return 1;
      }
      if (sortMode === 'name') return a.name.localeCompare(b.name);
      if (sortMode === 'bst') return b.bst - a.bst || a.id - b.id;
      if (sortMode === 'atk') return b.stats[1] - a.stats[1] || a.id - b.id;
      if (sortMode === 'spa') return b.stats[3] - a.stats[3] || a.id - b.id;
      if (sortMode === 'spe') return b.stats[5] - a.stats[5] || a.id - b.id;
      return a.id - b.id;
    });

    return res;
  }, [searchableIndex, query, preset, favSet, selectedTypes, biomeFilter, genFilter, rarityFilter, sortMode]);

  useEffect(() => {
    setVisibleCount(PAGE_SIZE);
  }, [query, preset, selectedTypes, biomeFilter, genFilter, rarityFilter, sortMode]);

  useEffect(() => {
    if (selectedId !== null || visibleCount >= filteredList.length) return;
    const node = loadMoreRef.current;
    if (!node) return;
    const obs = new IntersectionObserver(
      (entries) => {
        if (entries[0]?.isIntersecting) {
          setVisibleCount((c) => Math.min(filteredList.length, c + PAGE_SIZE));
        }
      },
      { rootMargin: '320px' }
    );
    obs.observe(node);
    return () => obs.disconnect();
  }, [filteredList.length, selectedId, visibleCount]);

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

  const handleSpriteModeChange = useCallback(
    (mode: SpriteMode) => {
      setSpriteMode(mode);
      saveSpriteMode(mode);
    },
    []
  );

  const resetFilters = () => {
    setQuery('');
    setPreset('all');
    setSelectedTypes([]);
    setBiomeFilter('all');
    setGenFilter('all');
    setRarityFilter('all');
    setSortMode('id');
  };

  const handleJumpFilterType = useCallback(
    (type: PokemonType) => {
      setQuery('');
      setPreset('all');
      setSelectedTypes([type]);
      setBiomeFilter('all');
      setGenFilter('all');
      setRarityFilter('all');
      setShowFilters(true);
      handleGoHome();
    },
    [handleGoHome]
  );

  const handleJumpFilterBiome = useCallback(
    (biomeQuery: string) => {
      // Match either an exact biome category or populate search with the biome name
      const exactBiome = biomes.find((b) => normalizeText(b.name) === normalizeText(biomeQuery));
      setPreset('all');
      setSelectedTypes([]);
      setGenFilter('all');
      setRarityFilter('all');
      if (exactBiome) {
        setBiomeFilter(exactBiome.name);
        setQuery('');
      } else {
        setBiomeFilter('all');
        setQuery(biomeQuery);
      }
      setShowFilters(true);
      handleGoHome();
    },
    [biomes, handleGoHome]
  );

  const handleJumpSearchDrop = useCallback(
    (itemName: string) => {
      setPreset('all');
      setSelectedTypes([]);
      setBiomeFilter('all');
      setGenFilter('all');
      setRarityFilter('all');
      setQuery(itemName);
      handleGoHome();
      notify(`Filtrando Pokémon que dropam: ${itemName}`);
    },
    [handleGoHome, notify]
  );

  const advancedFilterCount =
    selectedTypes.length +
    (biomeFilter !== 'all' ? 1 : 0) +
    (genFilter !== 'all' ? 1 : 0) +
    (rarityFilter !== 'all' ? 1 : 0);

  const hasActiveFilters = query.trim() !== '' || preset !== 'all' || advancedFilterCount > 0;

  const showSpotlight = searchFocused && query.trim().length > 0 && selectedId !== null;

  return (
    <div className="app-shell">
      {/* Pokédex × Minecraft Chassis Topbar */}
      <header className="topbar">
        <div className="pokedex-top-rail" aria-hidden="true" />
        <div className="topbar-inner">
          <button type="button" className="brand-btn" onClick={handleGoHome} title="Voltar para a Pokédex">
            <span className="pokedex-emblem">
              <span className="brand-icon-wrap">
                <img src="/favicon.svg" alt="CobbleDex" className="brand-icon" />
                <span
                  className={`status-beacon${isOffline ? ' offline' : ''}`}
                  title={isOffline ? 'Modo Offline' : 'Online'}
                />
              </span>
              <span className="pokedex-leds" aria-hidden="true">
                <span className="pokedex-led red" />
                <span className="pokedex-led amber" />
                <span className="pokedex-led green" />
              </span>
            </span>
            <div className="brand-text">
              <span className="brand-title">
                CobbleDex
                <span className="brand-badge">DEX</span>
              </span>
              <span className="brand-sub">Cobblemon &amp; Cobbleverse</span>
            </div>
          </button>

          {/* Tactical Spotlight Search */}
          <div className="search-wrap" ref={searchWrapRef}>
            <Search size={15} className="search-icon" />
            <input
              ref={searchInputRef}
              type="search"
              className="search-input"
              placeholder="Nome, #ID, tipo, bioma ou drop (ex: blaze powder, nether)..."
              value={query}
              onFocus={() => setSearchFocused(true)}
              onChange={(e) => setQuery(e.target.value)}
              onKeyDown={(e) => {
                if (showSpotlight && spotlightMatches.length > 0) {
                  if (e.key === 'ArrowDown') {
                    e.preventDefault();
                    setSpotlightIdx((i) => (i + 1) % spotlightMatches.length);
                  } else if (e.key === 'ArrowUp') {
                    e.preventDefault();
                    setSpotlightIdx((i) => (i - 1 + spotlightMatches.length) % spotlightMatches.length);
                  } else if (e.key === 'Enter') {
                    e.preventDefault();
                    openPokemon(spotlightMatches[spotlightIdx] || spotlightMatches[0]);
                  }
                } else if (e.key === 'Enter' && selectedId === null && filteredList.length === 1) {
                  e.preventDefault();
                  openPokemon(filteredList[0]);
                }
              }}
              aria-label="Buscar Pokémon por nome, número, tipo ou bioma"
              autoComplete="off"
              spellCheck={false}
            />
            {query ? (
              <button
                type="button"
                className="search-clear"
                onClick={() => {
                  setQuery('');
                  searchInputRef.current?.focus();
                }}
                aria-label="Limpar busca"
              >
                <X size={13} />
              </button>
            ) : (
              <span className="search-kbd">/</span>
            )}

            {/* Instant Jump Popover when searching from a Pokémon Detail page */}
            {showSpotlight && (
              <div className="spotlight-popover" role="listbox" aria-label="Atalho rápido de Pokémon">
                <div className="spotlight-header">
                  <span>Salto Rápido</span>
                  <span className="mono">↑↓ · Enter</span>
                </div>
                {spotlightMatches.length === 0 ? (
                  <div style={{ padding: '12px', fontSize: '0.8rem', color: 'var(--text-muted)' }}>
                    Nenhum Pokémon encontrado para &ldquo;{query}&rdquo;.
                  </div>
                ) : (
                  <>
                    {spotlightMatches.map((m, idx) => (
                      <button
                        key={m.id}
                        type="button"
                        className={`spotlight-item${idx === spotlightIdx ? ' active' : ''}`}
                        onMouseEnter={() => setSpotlightIdx(idx)}
                        onClick={() => openPokemon(m)}
                      >
                        <PokemonSprite
                          dexId={m.id}
                          name={m.name}
                          cobblemonSlug={m.slug}
                          showdownSlug={m.slug}
                          implemented={m.implemented}
                          mode={spriteMode}
                          className="spotlight-sprite"
                        />
                        <div className="spotlight-meta">
                          <div className="spotlight-name-row">
                            <span className="mono" style={{ fontSize: '0.72rem', color: 'var(--text-dim)' }}>
                              {formatDexNum(m.id)}
                            </span>
                            <span>{m.name}</span>
                          </div>
                          <div className="types-row">
                            {m.types.map((t) => (
                              <TypeBadge key={t} type={t} size="sm" />
                            ))}
                          </div>
                        </div>
                        <span style={{ fontSize: '0.72rem', color: 'var(--text-dim)' }}>
                          {m.biomes[0] || ''}
                        </span>
                      </button>
                    ))}
                    <button
                      type="button"
                      className="spotlight-footer-btn"
                      onClick={() => {
                        setSearchFocused(false);
                        handleGoHome();
                      }}
                    >
                      Ver todos os resultados na Pokédex →
                    </button>
                  </>
                )}
              </div>
            )}
          </div>

          <div className="topbar-actions">
            {isOffline && (
              <span className="icon-pill offline-pill" title="Modo Offline ativo">
                <WifiOff size={14} />
                <span className="hide-sm">Offline</span>
              </span>
            )}

            <button
              type="button"
              className={`icon-pill ${precacheState.done ? 'active' : ''}`}
              onClick={handlePrecacheOffline}
              title="Salvar todos os 1.025 Pokémon no cache para jogar sem internet"
            >
              {precacheState.done ? <Check size={14} /> : <HardDriveDownload size={14} />}
              <span className="hide-sm">
                {precacheState.active
                  ? `Salvando ${precacheState.completed}/${precacheState.total}`
                  : precacheState.done
                  ? 'Offline OK'
                  : 'Baixar Offline'}
              </span>
            </button>

            <div className="segmented hide-sm" role="group" aria-label="Estilo de sprite">
              <button
                type="button"
                className={`seg-btn${spriteMode === 'cobblemon' ? ' active accent' : ''}`}
                onClick={() => handleSpriteModeChange('cobblemon')}
                title="Priorizar sprites oficiais do Cobblemon"
              >
                Cobblemon
              </button>
              <button
                type="button"
                className={`seg-btn${spriteMode === 'official' ? ' active accent' : ''}`}
                onClick={() => handleSpriteModeChange('official')}
                title="Priorizar arte oficial / HOME"
              >
                Oficial
              </button>
              <button
                type="button"
                className={`seg-btn${spriteMode === 'pixel' ? ' active accent' : ''}`}
                onClick={() => handleSpriteModeChange('pixel')}
                title="Priorizar sprites pixel-art"
              >
                Pixel
              </button>
            </div>

            {!isStandalone && (
              <button
                type="button"
                className="icon-pill primary"
                onClick={handleInstallClick}
                title="Instalar CobbleDex como aplicativo"
              >
                <Download size={14} />
                <span>Instalar</span>
              </button>
            )}

            <span className="hud-divider" aria-hidden="true" />

            <button
              type="button"
              className="icon-pill icon-only"
              onClick={() => setTheme((t) => (t === 'dark' ? 'light' : 'dark'))}
              aria-label="Alternar tema claro ou escuro"
              title={theme === 'dark' ? 'Tema Claro' : 'Tema Escuro'}
            >
              {theme === 'dark' ? <Sun size={15} /> : <Moon size={15} />}
            </button>
          </div>
        </div>
      </header>

      <main className="main-container">
        {loadingIndex ? (
          <div className="empty-state" style={{ marginTop: 28 }}>
            <Sparkles size={26} style={{ color: 'var(--accent)' }} />
            <strong>Carregando CobbleDex (1.025 Pokémon)...</strong>
            <span style={{ fontSize: '0.82rem' }}>Otimizado para memória ultrabaixa enquanto o Minecraft roda</span>
          </div>
        ) : loadError ? (
          <div className="empty-state" style={{ marginTop: 28 }}>
            <strong>Não foi possível carregar os dados</strong>
            <span>{loadError}</span>
          </div>
        ) : selectedId !== null ? (
          loadingDetail || !selectedDetail || !movesDb || !abilitiesDb ? (
            <div className="empty-state" style={{ marginTop: 28 }}>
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
              initialVariantKey={initialVariantKey}
              onSpriteModeChange={handleSpriteModeChange}
              onBack={handleGoHome}
              onSelectPokemon={openPokemon}
              onToggleFav={toggleFav}
              onFilterType={handleJumpFilterType}
              onFilterBiome={handleJumpFilterBiome}
              onSearchDrop={handleJumpSearchDrop}
              onNotify={notify}
            />
          )
        ) : (
          <>
            {/* Authentic Pokédex × Minecraft Cobblepedia Status Strip */}
            <div className="cobble-banner-strip">
              <div className="cobble-banner-left">
                <span className="cobble-banner-title">
                  Cobblepedia Desbloqueada — Pokémon &amp; Minecraft
                </span>
                <span style={{ fontSize: '0.76rem', color: 'var(--text-muted)' }}>
                  Spawns por bioma, drops de itens, montarias, evoluções e builds competitivas
                </span>
              </div>
              <div className="cobble-banner-stats">
                <span className="hud-stat-chip">
                  <strong>{dexIndex.length}</strong> Espécies
                </span>
                <span className="hud-stat-chip">
                  <strong>{presetCounts.withDrops}</strong> c/ Drops
                </span>
                <span className="hud-stat-chip">
                  <strong>{presetCounts.rideable}</strong> Montarias
                </span>
                <span className="hud-stat-chip">
                  <strong>{presetCounts.shoulder}</strong> Ombro
                </span>
              </div>
            </div>

            {/* Recents Quick Access Strip */}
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
                      implemented={p.implemented}
                      mode={spriteMode}
                      className="recent-pill-sprite"
                    />
                    <span>{p.name}</span>
                  </button>
                ))}
              </div>
            )}

            {/* Organized 2-Tier HUD Command Deck */}
            <section className="hud-deck" aria-label="Painel de filtros da Pokédex">
              <div className="hud-deck-top">
                <div className="quick-tabs" role="tablist">
                  <button
                    type="button"
                    className={`chip-btn ${preset === 'all' ? 'active' : ''}`}
                    onClick={() => setPreset('all')}
                  >
                    <span>Todos</span>
                    <span className="chip-count">{dexIndex.length}</span>
                  </button>
                  <button
                    type="button"
                    className={`chip-btn ${preset === 'favorites' ? 'active' : ''}`}
                    onClick={() => setPreset(preset === 'favorites' ? 'all' : 'favorites')}
                  >
                    <Star size={13} />
                    <span>Favoritos</span>
                    <span className="chip-count">{favorites.length}</span>
                  </button>
                  <button
                    type="button"
                    className={`chip-btn ${preset === 'mega' ? 'active' : ''}`}
                    onClick={() => setPreset(preset === 'mega' ? 'all' : 'mega')}
                  >
                    <span>✦ Megas</span>
                    <span className="chip-count">{presetCounts.mega}</span>
                  </button>
                  <button
                    type="button"
                    className={`chip-btn ${preset === 'regional' ? 'active' : ''}`}
                    onClick={() => setPreset(preset === 'regional' ? 'all' : 'regional')}
                  >
                    <span>Regionais</span>
                    <span className="chip-count">{presetCounts.regional}</span>
                  </button>
                  <button
                    type="button"
                    className={`chip-btn ${preset === 'legendary' ? 'active' : ''}`}
                    onClick={() => setPreset(preset === 'legendary' ? 'all' : 'legendary')}
                  >
                    <span>★ Lendários</span>
                    <span className="chip-count">{presetCounts.legendary}</span>
                  </button>
                  <button
                    type="button"
                    className={`chip-btn ${preset === 'starter' ? 'active' : ''}`}
                    onClick={() => setPreset(preset === 'starter' ? 'all' : 'starter')}
                  >
                    <span>Iniciais</span>
                    <span className="chip-count">{presetCounts.starter}</span>
                  </button>
                  <button
                    type="button"
                    className={`chip-btn ${preset === 'special' ? 'active' : ''}`}
                    onClick={() => setPreset(preset === 'special' ? 'all' : 'special')}
                  >
                    <span>Especiais</span>
                    <span className="chip-count">{presetCounts.special}</span>
                  </button>
                  <button
                    type="button"
                    className={`chip-btn ${preset === 'rideable' ? 'active' : ''}`}
                    onClick={() => setPreset(preset === 'rideable' ? 'all' : 'rideable')}
                    title="Pokémon montáveis no Cobblemon (Ar, Terra ou Água)"
                  >
                    <Compass size={13} />
                    <span>Montáveis</span>
                    <span className="chip-count">{presetCounts.rideable}</span>
                  </button>
                  <button
                    type="button"
                    className={`chip-btn ${preset === 'shoulder' ? 'active' : ''}`}
                    onClick={() => setPreset(preset === 'shoulder' ? 'all' : 'shoulder')}
                    title="Pokémon que pousam no ombro do jogador no Minecraft"
                  >
                    <Sparkles size={13} />
                    <span>Ombro</span>
                    <span className="chip-count">{presetCounts.shoulder}</span>
                  </button>
                  <button
                    type="button"
                    className={`chip-btn ${preset === 'light' ? 'active' : ''}`}
                    onClick={() => setPreset(preset === 'light' ? 'all' : 'light')}
                    title="Pokémon que emitem luz dinâmica no Minecraft"
                  >
                    <Lightbulb size={13} />
                    <span>Luz</span>
                    <span className="chip-count">{presetCounts.light}</span>
                  </button>
                </div>

                <div className="hud-deck-controls">
                  <button
                    type="button"
                    className={`icon-pill ${showFilters || advancedFilterCount > 0 ? 'active' : ''}`}
                    onClick={() => setShowFilters((s) => !s)}
                    title="Expandir ou recolher filtros avançados"
                  >
                    <SlidersHorizontal size={14} />
                    <span>Filtros</span>
                    {advancedFilterCount > 0 && <span className="chip-count">{advancedFilterCount}</span>}
                  </button>

                  <div className="segmented" role="group" aria-label="Densidade da grade">
                    <button
                      type="button"
                      className={`seg-btn${density === 'grid' ? ' active' : ''}`}
                      onClick={() => setDensity('grid')}
                      title="Grade Padrão"
                      aria-label="Grade Padrão"
                    >
                      <LayoutGrid size={14} />
                    </button>
                    <button
                      type="button"
                      className={`seg-btn${density === 'compact' ? ' active' : ''}`}
                      onClick={() => setDensity('compact')}
                      title="Modo Compacto (ideal ao lado do Minecraft)"
                      aria-label="Modo Compacto"
                    >
                      <List size={14} />
                    </button>
                  </div>
                </div>
              </div>

              {showFilters && (
                <div className="hud-deck-filters">
                  <div className="filter-selects">
                    <div className="select-group">
                      <label className="select-label" htmlFor="filter-biome">
                        <Trees size={11} /> Bioma do Minecraft
                      </label>
                      <select
                        id="filter-biome"
                        className="filter-select"
                        value={biomeFilter}
                        onChange={(e) => setBiomeFilter(e.target.value)}
                      >
                        <option value="all">Todos os Biomas ({biomes.length})</option>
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
                        <option value={1}>Gen 1 — Kanto (#001–151)</option>
                        <option value={2}>Gen 2 — Johto (#152–251)</option>
                        <option value={3}>Gen 3 — Hoenn (#252–386)</option>
                        <option value={4}>Gen 4 — Sinnoh (#387–493)</option>
                        <option value={5}>Gen 5 — Unova (#494–649)</option>
                        <option value={6}>Gen 6 — Kalos (#650–721)</option>
                        <option value={7}>Gen 7 — Alola (#722–809)</option>
                        <option value={8}>Gen 8 — Galar / Hisui (#810–905)</option>
                        <option value={9}>Gen 9 — Paldea (#906–1025)</option>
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
                      <label className="select-label" htmlFor="filter-sort">Ordenação</label>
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

                  {/* Dual-Type Interactive Strip */}
                  <div className="type-matrix-strip" role="group" aria-label="Filtrar por até 2 tipos">
                    <span className="select-label" style={{ marginRight: 4 }}>
                      Tipos (até 2):
                    </span>
                    {ALL_TYPES.map((t) => {
                      const active = selectedTypes.includes(t);
                      const meta = TYPE_META[t];
                      return (
                        <button
                          key={t}
                          type="button"
                          className="type-filter-chip"
                          onClick={() => toggleType(t)}
                          style={
                            active
                              ? {
                                  color: meta.color,
                                  background: meta.bg,
                                  borderColor: meta.border
                                }
                              : undefined
                          }
                        >
                          {meta.pt}
                        </button>
                      );
                    })}
                  </div>
                </div>
              )}
            </section>

            {/* Results Telemetry & Removable Active Filter Chips */}
            <div className="results-bar">
              <div className="active-filters-strip">
                <span>
                  Mostrando <strong className="mono">{visiblePokemon.length}</strong> de{' '}
                  <strong className="mono">{filteredList.length}</strong> Pokémon
                </span>

                {selectedTypes.map((t) => (
                  <span key={t} className="active-filter-tag">
                    Tipo: {TYPE_META[t].pt}
                    <button type="button" onClick={() => toggleType(t)} aria-label={`Remover tipo ${TYPE_META[t].pt}`}>
                      <X size={12} />
                    </button>
                  </span>
                ))}

                {biomeFilter !== 'all' && (
                  <span className="active-filter-tag">
                    Bioma: {biomeFilter}
                    <button type="button" onClick={() => setBiomeFilter('all')} aria-label="Remover filtro de bioma">
                      <X size={12} />
                    </button>
                  </span>
                )}

                {genFilter !== 'all' && (
                  <span className="active-filter-tag">
                    Gen {genFilter}
                    <button type="button" onClick={() => setGenFilter('all')} aria-label="Remover filtro de geração">
                      <X size={12} />
                    </button>
                  </span>
                )}

                {rarityFilter !== 'all' && (
                  <span className="active-filter-tag">
                    {RARITY_META[rarityFilter]?.label || rarityFilter}
                    <button type="button" onClick={() => setRarityFilter('all')} aria-label="Remover filtro de raridade">
                      <X size={12} />
                    </button>
                  </span>
                )}
              </div>

              {hasActiveFilters && (
                <button type="button" className="icon-pill" style={{ height: 30 }} onClick={resetFilters}>
                  <X size={13} />
                  <span>Limpar tudo</span>
                </button>
              )}
            </div>

            {filteredList.length === 0 ? (
              <div className="empty-state">
                <Search size={26} style={{ color: 'var(--text-dim)' }} />
                <strong>Nenhum Pokémon encontrado</strong>
                <span>Experimente buscar por nome, número (#1–#1025), tipo (ex: dragão) ou bioma (ex: nether, deep dark).</span>
                <button type="button" className="icon-pill primary" onClick={resetFilters}>
                  Mostrar todos os 1.025 Pokémon
                </button>
              </div>
            ) : (
              <>
                <section
                  className={`dex-grid${density === 'compact' ? ' compact' : ''}`}
                  aria-label="Lista de Pokémon"
                >
                  {visiblePokemon.map((item) => (
                    <PokemonCard
                      key={item.id}
                      item={item}
                      isFav={favSet.has(item.id)}
                      spriteMode={spriteMode}
                      compact={density === 'compact'}
                      onSelect={openPokemon}
                      onToggleFav={toggleFav}
                    />
                  ))}
                </section>

                {visibleCount < filteredList.length && (
                  <div ref={loadMoreRef} className="load-more-wrap" style={{ gap: 8 }}>
                    <button
                      type="button"
                      className="icon-pill"
                      onClick={() => setVisibleCount((c) => Math.min(filteredList.length, c + PAGE_SIZE))}
                    >
                      Carregar mais ({filteredList.length - visibleCount} restantes)
                    </button>
                    <button
                      type="button"
                      className="icon-pill"
                      onClick={() => setVisibleCount(filteredList.length)}
                    >
                      Mostrar todos ({filteredList.length})
                    </button>
                  </div>
                )}
              </>
            )}
          </>
        )}
      </main>

      <footer className="footer">
        <strong>CobbleDex PWA</strong> • Baseado em Cobblemon, Cobbleverse Wiki (Lumyverse), Pokémon Showdown &amp; PokéAPI •
        Projeto fã independente sem afiliação oficial à Nintendo, Game Freak ou Mojang.
      </footer>

      {showScrollTop && (
        <button
          type="button"
          className="scroll-top-btn"
          onClick={() => window.scrollTo({ top: 0, behavior: 'smooth' })}
          title="Voltar ao topo"
          aria-label="Voltar ao topo"
        >
          <ArrowUp size={18} />
        </button>
      )}

      {showInstallModal && (
        <div className="modal-backdrop" onClick={() => setShowInstallModal(false)}>
          <div className="modal-card" onClick={(e) => e.stopPropagation()}>
            <div className="panel-header">
              <strong style={{ fontSize: '1.05rem' }}>Instalar CobbleDex como App</strong>
              <button
                type="button"
                className="icon-pill icon-only"
                style={{ height: 30, width: 30 }}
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
