import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowUp,
  BookOpen,
  Check,
  Compass,
  Download,
  FlaskConical,
  HardDriveDownload,
  LayoutGrid,
  Lightbulb,
  List,
  Moon,
  Search,
  Shield,
  SlidersHorizontal,
  Sparkles,
  Star,
  Sun,
  Trees,
  Users,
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
import { resolveHeldItemsList } from './data/itemsCatalog';
import {
  GAME_MODES,
  formatEnabledGensBadge,
  getStoredJourney,
  saveJourney,
  type JourneySettings
} from './data/journeyStore';
import {
  getStoredActiveTeamId,
  getStoredTeams,
  saveActiveTeamId,
  saveTeams,
  type SavedTeam,
  type TeamSlotData
} from './data/teamStore';
import { ALL_TYPES, TYPE_META, getTypeLabel } from './data/typesChart';
import type {
  AbilitiesDatabase,
  ActiveVariant,
  BiomeSummary,
  DexIndexItem,
  MovesDatabase,
  PokemonDetail,
  PokemonType,
  RarityTier
} from './types/pokemon';
import { buildCompetitiveSetup } from './utils/competitiveEngine';
import { fuzzyScorePokemon, normalizeSearch } from './utils/fuzzySearch';
import {
  type BeforeInstallPromptEvent,
  checkOfflineStatus,
  isRunningStandalone,
  triggerOfflinePrecache
} from './utils/pwa';
import { formatDexNum, RARITY_META } from './utils/variantHelpers';
import { JourneyDrawer } from './components/JourneyDrawer';
import { PokemonCard } from './components/PokemonCard';
import { PokemonDetailView } from './components/PokemonDetailView';
import { PokemonSprite } from './components/PokemonSprite';
import { TeamBuilderView } from './components/TeamBuilderView';
import { TypeBadge } from './components/TypeBadge';
import { TypeIcon } from './components/TypeIcon';
import { TypeLabView } from './components/TypeLabView';

type AppModule = 'dex' | 'typelab' | 'teambuilder';
type QuickPreset =
  | 'all'
  | 'favorites'
  | 'mega'
  | 'regional'
  | 'legendary'
  | 'pseudo'
  | 'fossil'
  | 'starter'
  | 'special'
  | 'rideable'
  | 'shoulder'
  | 'light';
type SortMode = 'id' | 'name' | 'bst' | 'atk' | 'spa' | 'spe';
type ViewDensity = 'grid' | 'compact';

const PAGE_SIZE = 48;

function parseLocationRoute(): { module: AppModule; pokemonSlug: string | null } {
  const path = window.location.pathname.toLowerCase();
  if (path === '/typelab' || path === '/typelab/') {
    return { module: 'typelab', pokemonSlug: null };
  }
  if (path === '/teambuilder' || path === '/teambuilder/') {
    return { module: 'teambuilder', pokemonSlug: null };
  }
  const m = window.location.pathname.match(/^\/pokemon\/([^/]+)\/?$/i);
  if (m) {
    return { module: 'dex', pokemonSlug: decodeURIComponent(m[1]).toLowerCase() };
  }
  return { module: 'dex', pokemonSlug: null };
}

export function App() {
  const [dexIndex, setDexIndex] = useState<DexIndexItem[]>([]);
  const [biomes, setBiomes] = useState<BiomeSummary[]>([]);
  const [movesDb, setMovesDb] = useState<MovesDatabase | null>(null);
  const [abilitiesDb, setAbilitiesDb] = useState<AbilitiesDatabase | null>(null);
  const [loadingIndex, setLoadingIndex] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);

  const [activeModule, setActiveModule] = useState<AppModule>(() => parseLocationRoute().module);
  const [selectedId, setSelectedId] = useState<number | null>(null);
  const [initialVariantKey, setInitialVariantKey] = useState<string | null>(null);
  const [selectedDetail, setSelectedDetail] = useState<PokemonDetail | null>(null);
  const [loadingDetail, setLoadingDetail] = useState(false);

  const [journey, setJourney] = useState<JourneySettings>(() => getStoredJourney());
  const [showJourneyDrawer, setShowJourneyDrawer] = useState(false);

  const [teams, setTeams] = useState<SavedTeam[]>(() => getStoredTeams());
  const [activeTeamId, setActiveTeamId] = useState<string>(() =>
    getStoredActiveTeamId(getStoredTeams())
  );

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
  const [isOffline, setIsOffline] = useState(() =>
    typeof navigator !== 'undefined' ? !navigator.onLine : false
  );
  const [precacheState, setPrecacheState] = useState({
    active: false,
    done: false,
    completed: 0,
    total: 13
  });
  const [toast, setToast] = useState<string | null>(null);

  const searchInputRef = useRef<HTMLInputElement>(null);
  const searchWrapRef = useRef<HTMLDivElement>(null);
  const loadMoreRef = useRef<HTMLDivElement>(null);

  const dexById = useMemo(() => {
    const map = new Map<number, DexIndexItem>();
    for (const p of dexIndex) map.set(p.id, p);
    return map;
  }, [dexIndex]);

  const enabledGenSet = useMemo(() => new Set(journey.enabledGens), [journey.enabledGens]);
  const journeyDexPool = useMemo(
    () => dexIndex.filter((p) => enabledGenSet.has(p.gen)),
    [dexIndex, enabledGenSet]
  );

  const activeModeMeta = useMemo(
    () => GAME_MODES.find((m) => m.id === journey.gameMode) || GAME_MODES[0],
    [journey.gameMode]
  );

  const activeTeamSlotCount = useMemo(() => {
    const cur = teams.find((t) => t.id === activeTeamId) || teams[0];
    return cur ? cur.slots.filter(Boolean).length : 0;
  }, [teams, activeTeamId]);

  const notify = useCallback((msg: string) => {
    setToast(msg);
  }, []);

  const handleJourneyChange = useCallback((next: JourneySettings) => {
    setJourney(next);
    saveJourney(next);
  }, []);

  const handleUpdateTeams = useCallback(
    (nextTeams: SavedTeam[], nextActiveId?: string) => {
      setTeams(nextTeams);
      saveTeams(nextTeams);
      if (nextActiveId) {
        setActiveTeamId(nextActiveId);
        saveActiveTeamId(nextActiveId);
      }
    },
    []
  );

  useEffect(() => {
    if (!toast) return;
    const t = setTimeout(() => setToast(null), 2800);
    return () => clearTimeout(t);
  }, [toast]);

  useEffect(() => {
    document.documentElement.setAttribute('data-theme', theme);
    saveTheme(theme);
  }, [theme]);

  useEffect(() => {
    const onScroll = () => setShowScrollTop(window.scrollY > 420);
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

  // Load moves & abilities DB when entering Team Builder
  useEffect(() => {
    if (activeModule !== 'teambuilder') return;
    if (!movesDb) {
      loadMovesDb().then(setMovesDb).catch(() => {});
    }
    if (!abilitiesDb) {
      loadAbilitiesDb().then(setAbilitiesDb).catch(() => {});
    }
  }, [activeModule, movesDb, abilitiesDb]);

  const navigateToModule = useCallback((mod: AppModule) => {
    setActiveModule(mod);
    setSelectedId(null);
    setInitialVariantKey(null);
    const nextUrl = mod === 'dex' ? '/' : `/${mod}`;
    if (window.location.pathname !== nextUrl) {
      window.history.pushState({}, '', nextUrl);
    }
    document.title =
      mod === 'typelab'
        ? 'Academia de Tipagens — CobbleDex'
        : mod === 'teambuilder'
        ? 'Team Builder Tático — CobbleDex'
        : 'CobbleDex — Pokédex Cobbleverse & Cobblemon';
    window.scrollTo({ top: 0, behavior: 'instant' as ScrollBehavior });
  }, []);

  const handleGoHome = useCallback(() => {
    navigateToModule('dex');
  }, [navigateToModule]);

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
        setPrecacheState({
          active: false,
          done: Boolean(ready),
          completed: cachedCount ?? 0,
          total: total ?? 13
        });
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
        } else if (showJourneyDrawer) {
          setShowJourneyDrawer(false);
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
  }, [notify, selectedId, handleGoHome, searchFocused, showInstallModal, showJourneyDrawer]);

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

        const route = parseLocationRoute();
        setActiveModule(route.module);
        if (route.pokemonSlug) {
          const found = idx.find(
            (p) =>
              String(p.id) === route.pokemonSlug ||
              p.slug === route.pokemonSlug ||
              p.name.toLowerCase() === route.pokemonSlug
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
      const route = parseLocationRoute();
      setActiveModule(route.module);
      if (!route.pokemonSlug) {
        setSelectedId(null);
        return;
      }
      const found = dexIndex.find(
        (p) =>
          String(p.id) === route.pokemonSlug ||
          p.slug === route.pokemonSlug ||
          p.name.toLowerCase() === route.pokemonSlug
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
    const q = normalizeSearch(rawQuery);
    if (!q || !item.formList?.length) return null;
    const tokens = q.split(/\s+/).filter(Boolean);
    const nonNameTokens = tokens.filter(
      (t) => !normalizeSearch(item.name).includes(t) && t !== item.slug
    );
    if (!nonNameTokens.length) return null;

    let bestId: string | null = null;
    let bestScore = 0;
    for (const [fId, fName] of item.formList) {
      const fn = normalizeSearch(fName);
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
    (idOrSlugOrItem: number | string | DexIndexItem) => {
      let item: DexIndexItem | undefined;
      if (typeof idOrSlugOrItem === 'number') {
        item = dexById.get(idOrSlugOrItem);
      } else if (typeof idOrSlugOrItem === 'string') {
        item = dexIndex.find((p) => p.slug === idOrSlugOrItem || String(p.id) === idOrSlugOrItem);
      } else {
        item = idOrSlugOrItem;
      }
      if (!item) return;

      const matchedForm =
        typeof idOrSlugOrItem === 'object' ? inferVariantFromQuery(item, query) : null;
      setActiveModule('dex');
      setInitialVariantKey(matchedForm);
      setSelectedId(item.id);
      setSearchFocused(false);
      const nextUrl = `/pokemon/${item.slug}`;
      if (window.location.pathname !== nextUrl) {
        window.history.pushState({ id: item.id }, '', nextUrl);
      }
    },
    [dexById, dexIndex, inferVariantFromQuery, query]
  );

  const handleAddToTeamFromDetail = useCallback(
    (pokemon: PokemonDetail, variant: ActiveVariant) => {
      const curTeam = teams.find((t) => t.id === activeTeamId) || teams[0];
      if (!curTeam) return;
      const emptyIdx = curTeam.slots.findIndex((s) => s === null);
      if (emptyIdx === -1) {
        notify(`"${curTeam.name}" já tem 6 Pokémon! Abra o Team Builder para trocar um slot.`);
        return;
      }

      let abilityId = variant.abilities[0]?.id || '';
      let itemId = 'leftovers';
      let moves: [string, string, string, string] = ['', '', '', ''];

      if (movesDb && abilitiesDb) {
        const build = buildCompetitiveSetup(pokemon, variant, movesDb, abilitiesDb);
        abilityId = build.ability.id;
        const firstItem = resolveHeldItemsList(build.item.enName || build.item.name)[0];
        itemId = firstItem?.id || 'leftovers';
        moves = [
          build.moves[0]?.id || '',
          build.moves[1]?.id || '',
          build.moves[2]?.id || '',
          build.moves[3]?.id || ''
        ];
      }

      const newSlot: TeamSlotData = {
        uid: `${pokemon.id}-${Date.now()}`,
        pokemonId: pokemon.id,
        slug: pokemon.slug,
        name: pokemon.name,
        variantKey: variant.key,
        shiny: false,
        abilityId,
        itemId,
        moves
      };

      const nextTeams = teams.map((t) => {
        if (t.id !== curTeam.id) return t;
        const nextSlots = [...t.slots];
        nextSlots[emptyIdx] = newSlot;
        return { ...t, slots: nextSlots, updatedAt: Date.now() };
      });
      handleUpdateTeams(nextTeams, curTeam.id);
      notify(`${pokemon.name} adicionado ao "${curTeam.name}" (Slot ${emptyIdx + 1})!`);
    },
    [teams, activeTeamId, movesDb, abilitiesDb, handleUpdateTeams, notify]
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

  // Spotlight fuzzy matches for instant jumping from detail view / Type Lab / Team Builder
  const spotlightMatches = useMemo(() => {
    const q = query.trim();
    if (!q) return [] as DexIndexItem[];
    return journeyDexPool
      .map((p) => ({ p, score: fuzzyScorePokemon(p, q) }))
      .filter((x) => x.score > 0)
      .sort((a, b) => b.score - a.score || a.p.id - b.p.id)
      .slice(0, 7)
      .map((x) => x.p);
  }, [journeyDexPool, query]);

  useEffect(() => {
    setSpotlightIdx(0);
  }, [query]);

  // Quick category counters (respecting active Journey Generations!)
  const presetCounts = useMemo(() => {
    let mega = 0;
    let regional = 0;
    let legendary = 0;
    let pseudo = 0;
    let fossil = 0;
    let starter = 0;
    let special = 0;
    let rideable = 0;
    let shoulder = 0;
    let light = 0;
    let withDrops = 0;
    for (const p of journeyDexPool) {
      if (p.hasMega) mega++;
      if (p.hasRegional) regional++;
      if (p.isLegendary || p.isSubLegendary || p.isMythical || p.isUltraBeast || p.isParadox) legendary++;
      if (p.isPseudoLegendary) pseudo++;
      if (p.isFossil) fossil++;
      if (p.isStarter) starter++;
      if (p.hasSpecial) special++;
      if (p.rideable) rideable++;
      if (p.shoulderMountable) shoulder++;
      if (p.lightLevel && p.lightLevel > 0) light++;
      if (p.dropCount && p.dropCount > 0) withDrops++;
    }
    return {
      mega,
      regional,
      legendary,
      pseudo,
      fossil,
      starter,
      special,
      rideable,
      shoulder,
      light,
      withDrops
    };
  }, [journeyDexPool]);

  const filteredList = useMemo(() => {
    const trimmedQ = query.trim();
    const scored: { item: DexIndexItem; score: number }[] = [];

    for (let i = 0; i < journeyDexPool.length; i++) {
      const p = journeyDexPool[i];
      const allTypes = p.allTypes?.length ? p.allTypes : p.types;

      if (preset === 'favorites' && !favSet.has(p.id)) continue;
      if (preset === 'mega' && !p.hasMega) continue;
      if (preset === 'regional' && !p.hasRegional) continue;
      if (
        preset === 'legendary' &&
        !p.isLegendary &&
        !p.isSubLegendary &&
        !p.isMythical &&
        !p.isUltraBeast &&
        !p.isParadox
      ) {
        continue;
      }
      if (preset === 'pseudo' && !p.isPseudoLegendary) continue;
      if (preset === 'fossil' && !p.isFossil) continue;
      if (preset === 'starter' && !p.isStarter) continue;
      if (preset === 'special' && !p.hasSpecial) continue;
      if (preset === 'rideable' && !p.rideable) continue;
      if (preset === 'shoulder' && !p.shoulderMountable) continue;
      if (preset === 'light' && !(p.lightLevel && p.lightLevel > 0)) continue;

      if (selectedTypes.length > 0 && !selectedTypes.every((t) => allTypes.includes(t))) continue;
      if (biomeFilter !== 'all' && !p.biomes.includes(biomeFilter)) continue;
      if (genFilter !== 'all' && p.gen !== genFilter) continue;
      if (rarityFilter !== 'all' && p.rarity !== rarityFilter) continue;

      let score = 1;
      if (trimmedQ) {
        score = fuzzyScorePokemon(p, trimmedQ);
        if (score <= 0) continue;
      }

      scored.push({ item: p, score });
    }

    scored.sort((a, b) => {
      if (trimmedQ && b.score !== a.score) return b.score - a.score;
      if (sortMode === 'name') return a.item.name.localeCompare(b.item.name);
      if (sortMode === 'bst') return b.item.bst - a.item.bst || a.item.id - b.item.id;
      if (sortMode === 'atk') return b.item.stats[1] - a.item.stats[1] || a.item.id - b.item.id;
      if (sortMode === 'spa') return b.item.stats[3] - a.item.stats[3] || a.item.id - b.item.id;
      if (sortMode === 'spe') return b.item.stats[5] - a.item.stats[5] || a.item.id - b.item.id;
      return a.item.id - b.item.id;
    });

    return scored.map((x) => x.item);
  }, [
    journeyDexPool,
    query,
    preset,
    favSet,
    selectedTypes,
    biomeFilter,
    genFilter,
    rarityFilter,
    sortMode
  ]);

  useEffect(() => {
    setVisibleCount(PAGE_SIZE);
  }, [query, preset, selectedTypes, biomeFilter, genFilter, rarityFilter, sortMode, journey.enabledGens]);

  useEffect(() => {
    if (activeModule !== 'dex' || selectedId !== null || visibleCount >= filteredList.length) return;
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
  }, [filteredList.length, activeModule, selectedId, visibleCount]);

  const visiblePokemon = useMemo(
    () => filteredList.slice(0, visibleCount),
    [filteredList, visibleCount]
  );

  const recentItems = useMemo(
    () =>
      recentIds
        .map((id) => dexById.get(id))
        .filter((p): p is DexIndexItem => Boolean(p && enabledGenSet.has(p.gen))),
    [recentIds, dexById, enabledGenSet]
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

  const handleSpriteModeChange = useCallback((mode: SpriteMode) => {
    setSpriteMode(mode);
    saveSpriteMode(mode);
  }, []);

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
      const exactBiome = biomes.find((b) => normalizeSearch(b.name) === normalizeSearch(biomeQuery));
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
  const hasCustomJourneyRules = journey.enabledGens.length < 9 || journey.levelCapEnabled;
  const showSpotlight =
    searchFocused && query.trim().length > 0 && (selectedId !== null || activeModule !== 'dex');

  return (
    <div className="app-shell">
      {/* Esports Tactical Header */}
      <header className="topbar">
        <div className="pokedex-top-rail" aria-hidden="true" />
        <div className="topbar-inner">
          <button
            type="button"
            className="brand-btn"
            onClick={handleGoHome}
            title="Voltar para a Pokédex"
          >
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
                <span className="brand-badge">3.0</span>
              </span>
              <span className="brand-sub">{activeModeMeta.shortName} Tactical</span>
            </div>
          </button>

          {/* Desktop Module Navigation */}
          <nav className="top-nav-tabs" aria-label="Navegação principal">
            <button
              type="button"
              className={`top-nav-tab${activeModule === 'dex' ? ' active' : ''}`}
              onClick={() => navigateToModule('dex')}
            >
              <BookOpen size={14} />
              <span>Pokédex</span>
            </button>
            <button
              type="button"
              className={`top-nav-tab${activeModule === 'typelab' ? ' active' : ''}`}
              onClick={() => navigateToModule('typelab')}
            >
              <FlaskConical size={14} />
              <span>Tipagens</span>
            </button>
            <button
              type="button"
              className={`top-nav-tab${activeModule === 'teambuilder' ? ' active' : ''}`}
              onClick={() => navigateToModule('teambuilder')}
            >
              <Users size={14} />
              <span>Team Builder</span>
              {activeTeamSlotCount > 0 && (
                <span className="top-nav-badge">{activeTeamSlotCount}/6</span>
              )}
            </button>
          </nav>

          {/* Fuzzy Spotlight Search */}
          <div className="search-wrap" ref={searchWrapRef}>
            <Search size={15} className="search-icon" />
            <input
              ref={searchInputRef}
              type="search"
              className="search-input"
              placeholder="Busca fuzzy: nome, #ID, tipo, habilidade, função, bioma ou drop..."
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
                } else if (
                  e.key === 'Enter' &&
                  activeModule === 'dex' &&
                  selectedId === null &&
                  filteredList.length === 1
                ) {
                  e.preventDefault();
                  openPokemon(filteredList[0]);
                }
              }}
              aria-label="Buscar Pokémon por nome, número, tipo, habilidade ou bioma"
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

            {/* Instant Jump Popover when searching outside Pokédex list */}
            {showSpotlight && (
              <div className="spotlight-popover" role="listbox" aria-label="Atalho rápido de Pokémon">
                <div className="spotlight-header">
                  <span>Salto Rápido ({formatEnabledGensBadge(journey.enabledGens)})</span>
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
                              <TypeBadge key={t} type={t} size="sm" lang={journey.lang} />
                            ))}
                          </div>
                        </div>
                        <span style={{ fontSize: '0.72rem', color: 'var(--text-dim)' }}>
                          {m.roleTag || m.biomes[0] || ''}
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
            {/* Global Cobbleverse Journey Rules Pill */}
            <button
              type="button"
              className={`journey-pill-btn${hasCustomJourneyRules ? ' has-rules' : ''}`}
              onClick={() => setShowJourneyDrawer(true)}
              title="Configurar Modo/Jogo, Gerações Liberadas e Level Cap da Jornada"
            >
              <span className="journey-pill-dot" />
              <span className="hide-sm">{activeModeMeta.shortName}</span>
              <span className="journey-pill-meta">{formatEnabledGensBadge(journey.enabledGens)}</span>
              {journey.levelCapEnabled && (
                <span className="journey-pill-cap">Cap {journey.levelCap}</span>
              )}
            </button>

            {/* Quick PT-BR / EN toggle */}
            <button
              type="button"
              className="lang-toggle-btn"
              onClick={() =>
                handleJourneyChange({
                  ...journey,
                  lang: journey.lang === 'pt' ? 'en' : 'pt'
                })
              }
              title="Alternar idioma de golpes, habilidades, tipos e itens (PT-BR / Inglês do modpack)"
            >
              {journey.lang === 'pt' ? 'PT' : 'EN'}
            </button>

            {isOffline && (
              <span className="icon-pill offline-pill" title="Modo Offline ativo">
                <WifiOff size={14} />
                <span className="hide-sm">Offline</span>
              </span>
            )}

            <button
              type="button"
              className={`icon-pill hide-sm ${precacheState.done ? 'active' : ''}`}
              onClick={handlePrecacheOffline}
              title="Salvar todos os 1.025 Pokémon no cache para jogar sem internet"
            >
              {precacheState.done ? <Check size={14} /> : <HardDriveDownload size={14} />}
              <span>
                {precacheState.active
                  ? `${precacheState.completed}/${precacheState.total}`
                  : precacheState.done
                  ? 'Offline'
                  : 'Offline'}
              </span>
            </button>

            <div className="segmented hide-sm" role="group" aria-label="Estilo de sprite">
              <button
                type="button"
                className={`seg-btn${spriteMode === 'cobblemon' ? ' active accent' : ''}`}
                onClick={() => handleSpriteModeChange('cobblemon')}
                title="Priorizar sprites 3D oficiais do Cobblemon"
              >
                Cobble
              </button>
              <button
                type="button"
                className={`seg-btn${spriteMode === 'official' ? ' active accent' : ''}`}
                onClick={() => handleSpriteModeChange('official')}
                title="Priorizar Official Artwork / HOME HD"
              >
                HD
              </button>
              <button
                type="button"
                className={`seg-btn${spriteMode === 'animated' ? ' active accent' : ''}`}
                onClick={() => handleSpriteModeChange('animated')}
                title="Sprites animados estilo Pokémon Showdown"
              >
                Anim
              </button>
            </div>

            {!isStandalone && (
              <button
                type="button"
                className="icon-pill primary hide-sm"
                onClick={handleInstallClick}
                title="Instalar CobbleDex como aplicativo"
              >
                <Download size={14} />
                <span>App</span>
              </button>
            )}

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
          <div style={{ marginTop: 12 }}>
            <div className="skeleton-box" style={{ height: 56, marginBottom: 14 }} />
            <div className="skeleton-dex-grid">
              {Array.from({ length: 12 }).map((_, i) => (
                <div key={i} className="skeleton-card">
                  <div className="skeleton-box" style={{ height: 14, width: '45%' }} />
                  <div className="skeleton-box" style={{ height: 96 }} />
                  <div className="skeleton-box" style={{ height: 16, width: '75%' }} />
                  <div className="skeleton-box" style={{ height: 20, width: '60%' }} />
                </div>
              ))}
            </div>
          </div>
        ) : loadError ? (
          <div className="empty-state" style={{ marginTop: 28 }}>
            <strong>Não foi possível carregar os dados</strong>
            <span>{loadError}</span>
          </div>
        ) : activeModule === 'typelab' ? (
          <TypeLabView
            dex={journeyDexPool}
            lang={journey.lang}
            spriteMode={spriteMode}
            onOpenPokemon={openPokemon}
          />
        ) : activeModule === 'teambuilder' ? (
          !movesDb || !abilitiesDb ? (
            <div className="skeleton-detail-shell">
              <div className="skeleton-box" style={{ height: 84 }} />
              <div className="tb-slots-grid">
                {Array.from({ length: 6 }).map((_, i) => (
                  <div key={i} className="skeleton-box" style={{ height: 220 }} />
                ))}
              </div>
            </div>
          ) : (
            <TeamBuilderView
              dex={dexIndex}
              dexById={dexById}
              movesDb={movesDb}
              abilitiesDb={abilitiesDb}
              journey={journey}
              spriteMode={spriteMode}
              teams={teams}
              activeTeamId={activeTeamId}
              onUpdateTeams={handleUpdateTeams}
              onOpenPokemon={openPokemon}
              onOpenJourney={() => setShowJourneyDrawer(true)}
              onToast={notify}
            />
          )
        ) : selectedId !== null ? (
          loadingDetail || !selectedDetail || !movesDb || !abilitiesDb ? (
            <div className="skeleton-detail-shell">
              <div className="skeleton-box" style={{ height: 38, width: 220 }} />
              <div className="skeleton-hero">
                <div className="skeleton-box" style={{ height: 240 }} />
                <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
                  <div className="skeleton-box" style={{ height: 28, width: '55%' }} />
                  <div className="skeleton-box" style={{ height: 54 }} />
                  <div className="skeleton-box" style={{ height: 110 }} />
                </div>
              </div>
            </div>
          ) : (
            <PokemonDetailView
              pokemon={selectedDetail}
              movesDb={movesDb}
              abilitiesDb={abilitiesDb}
              isFav={favSet.has(selectedDetail.id)}
              spriteMode={spriteMode}
              journey={journey}
              initialVariantKey={initialVariantKey}
              onSpriteModeChange={handleSpriteModeChange}
              onBack={handleGoHome}
              onSelectPokemon={openPokemon}
              onToggleFav={toggleFav}
              onFilterType={handleJumpFilterType}
              onFilterBiome={handleJumpFilterBiome}
              onSearchDrop={handleJumpSearchDrop}
              onAddToTeam={handleAddToTeamFromDetail}
              onOpenJourney={() => setShowJourneyDrawer(true)}
              onNotify={notify}
            />
          )
        ) : (
          <>
            {/* Active Journey Rules Banner when custom Gens or Level Cap are set */}
            {hasCustomJourneyRules && (
              <div className="journey-active-strip">
                <div className="journey-active-left">
                  <span className="journey-pill-dot" />
                  <strong>Regras da Minha Jornada Ativas:</strong>
                  <span className="journey-pill-meta">
                    {formatEnabledGensBadge(journey.enabledGens)} ({journeyDexPool.length} Pokémon)
                  </span>
                  {journey.levelCapEnabled && (
                    <span className="journey-pill-cap">Level Cap: Nv. {journey.levelCap}</span>
                  )}
                </div>
                <div className="journey-active-actions">
                  <button
                    type="button"
                    className="btn btn-sm"
                    onClick={() => setShowJourneyDrawer(true)}
                  >
                    Editar Regras
                  </button>
                  <button
                    type="button"
                    className="btn btn-sm"
                    onClick={() =>
                      handleJourneyChange({
                        ...journey,
                        enabledGens: [1, 2, 3, 4, 5, 6, 7, 8, 9],
                        levelCapEnabled: false
                      })
                    }
                  >
                    Liberar Todas
                  </button>
                </div>
              </div>
            )}

            {/* Tactical Cobbleverse Telemetry Strip */}
            <div className="cobble-banner-strip">
              <div className="cobble-banner-left">
                <span className="cobble-banner-title">
                  {activeModeMeta.name} — Central Tática &amp; Cobblepedia
                </span>
                <span style={{ fontSize: '0.76rem', color: 'var(--text-muted)' }}>
                  Spawns por bioma, drops, evoluções, Type Lab interativo e Team Builder integrado às suas gerações
                </span>
              </div>
              <div className="cobble-banner-stats">
                <span className="hud-stat-chip">
                  <strong>{journeyDexPool.length}</strong> Ativos
                </span>
                <span className="hud-stat-chip">
                  <strong>{presetCounts.withDrops}</strong> c/ Drops
                </span>
                <span className="hud-stat-chip">
                  <strong>{presetCounts.rideable}</strong> Montarias
                </span>
                <button
                  type="button"
                  className="btn btn-sm"
                  onClick={() => navigateToModule('typelab')}
                >
                  <FlaskConical size={13} /> Type Lab
                </button>
                <button
                  type="button"
                  className="btn btn-primary btn-sm"
                  onClick={() => navigateToModule('teambuilder')}
                >
                  <Shield size={13} /> Team Builder ({activeTeamSlotCount}/6)
                </button>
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
                    <span className="chip-count">{journeyDexPool.length}</span>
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
                    className={`chip-btn ${preset === 'pseudo' ? 'active' : ''}`}
                    onClick={() => setPreset(preset === 'pseudo' ? 'all' : 'pseudo')}
                  >
                    <span>Pseudo-Lend.</span>
                    <span className="chip-count">{presetCounts.pseudo}</span>
                  </button>
                  <button
                    type="button"
                    className={`chip-btn ${preset === 'fossil' ? 'active' : ''}`}
                    onClick={() => setPreset(preset === 'fossil' ? 'all' : 'fossil')}
                  >
                    <span>Fósseis</span>
                    <span className="chip-count">{presetCounts.fossil}</span>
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
                    title="Pokémon que pousam no ombro no Minecraft"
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
                      <label className="select-label" htmlFor="filter-gen">
                        Geração (dentro da Jornada)
                      </label>
                      <select
                        id="filter-gen"
                        className="filter-select"
                        value={genFilter}
                        onChange={(e) =>
                          setGenFilter(e.target.value === 'all' ? 'all' : Number(e.target.value))
                        }
                      >
                        <option value="all">
                          Todas Ativas ({formatEnabledGensBadge(journey.enabledGens)})
                        </option>
                        {journey.enabledGens.map((g) => (
                          <option key={g} value={g}>
                            Gen {g}
                          </option>
                        ))}
                      </select>
                    </div>

                    <div className="select-group">
                      <label className="select-label" htmlFor="filter-rarity">
                        Raridade Spawn
                      </label>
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
                      <label className="select-label" htmlFor="filter-sort">
                        Ordenação
                      </label>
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

                  {/* Dual-Type Interactive Strip with SVG Vector Icons */}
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
                          <span style={{ display: 'inline-flex', alignItems: 'center', gap: 4 }}>
                            <TypeIcon type={t} size={12} />
                            <span>{getTypeLabel(t, journey.lang)}</span>
                          </span>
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
                    Tipo: {getTypeLabel(t, journey.lang)}
                    <button
                      type="button"
                      onClick={() => toggleType(t)}
                      aria-label={`Remover tipo ${getTypeLabel(t, journey.lang)}`}
                    >
                      <X size={12} />
                    </button>
                  </span>
                ))}

                {biomeFilter !== 'all' && (
                  <span className="active-filter-tag">
                    Bioma: {biomeFilter}
                    <button
                      type="button"
                      onClick={() => setBiomeFilter('all')}
                      aria-label="Remover filtro de bioma"
                    >
                      <X size={12} />
                    </button>
                  </span>
                )}

                {genFilter !== 'all' && (
                  <span className="active-filter-tag">
                    Gen {genFilter}
                    <button
                      type="button"
                      onClick={() => setGenFilter('all')}
                      aria-label="Remover filtro de geração"
                    >
                      <X size={12} />
                    </button>
                  </span>
                )}

                {rarityFilter !== 'all' && (
                  <span className="active-filter-tag">
                    {RARITY_META[rarityFilter]?.label || rarityFilter}
                    <button
                      type="button"
                      onClick={() => setRarityFilter('all')}
                      aria-label="Remover filtro de raridade"
                    >
                      <X size={12} />
                    </button>
                  </span>
                )}
              </div>

              {hasActiveFilters && (
                <button
                  type="button"
                  className="icon-pill"
                  style={{ height: 30 }}
                  onClick={resetFilters}
                >
                  <X size={13} />
                  <span>Limpar tudo</span>
                </button>
              )}
            </div>

            {filteredList.length === 0 ? (
              <div className="empty-state">
                <Search size={26} style={{ color: 'var(--text-dim)' }} />
                <strong>Nenhum Pokémon encontrado</strong>
                <span>
                  Experimente buscar por nome (mesmo com pequenos erros de digitação), #ID, tipo, habilidade (ex: Intimidate), função (ex: Sweeper) ou bioma.
                </span>
                <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', justifyContent: 'center' }}>
                  <button type="button" className="icon-pill primary" onClick={resetFilters}>
                    Limpar filtros da busca
                  </button>
                  {hasCustomJourneyRules && (
                    <button
                      type="button"
                      className="icon-pill"
                      onClick={() => setShowJourneyDrawer(true)}
                    >
                      Ajustar Gerações ({formatEnabledGensBadge(journey.enabledGens)})
                    </button>
                  )}
                </div>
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
                      lang={journey.lang}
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
                      onClick={() =>
                        setVisibleCount((c) => Math.min(filteredList.length, c + PAGE_SIZE))
                      }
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
        <strong>CobbleDex 3.0 PWA</strong> • Plataforma Tática para Cobbleverse &amp; Cobblemon • Baseado em Cobblemon, Lumyverse Wiki, Pokémon Showdown &amp; PokéAPI.
      </footer>

      {/* Native-App PWA Mobile Bottom Navigation */}
      <nav className="mobile-bottom-nav" aria-label="Navegação mobile">
        <button
          type="button"
          className={`mobile-nav-btn${activeModule === 'dex' ? ' active' : ''}`}
          onClick={() => navigateToModule('dex')}
        >
          <BookOpen size={18} />
          <span>Pokédex</span>
        </button>
        <button
          type="button"
          className={`mobile-nav-btn${activeModule === 'typelab' ? ' active' : ''}`}
          onClick={() => navigateToModule('typelab')}
        >
          <FlaskConical size={18} />
          <span>Tipagens</span>
        </button>
        <button
          type="button"
          className={`mobile-nav-btn${activeModule === 'teambuilder' ? ' active' : ''}`}
          onClick={() => navigateToModule('teambuilder')}
        >
          <Users size={18} />
          <span>Time ({activeTeamSlotCount}/6)</span>
        </button>
        <button
          type="button"
          className={`mobile-nav-btn${hasCustomJourneyRules ? ' active' : ''}`}
          onClick={() => setShowJourneyDrawer(true)}
        >
          <SlidersHorizontal size={18} />
          <span>Jornada</span>
        </button>
      </nav>

      {/* Global Journey Rules Modal */}
      <JourneyDrawer
        open={showJourneyDrawer}
        journey={journey}
        availableCount={journeyDexPool.length}
        totalCount={dexIndex.length}
        onChange={handleJourneyChange}
        onClose={() => setShowJourneyDrawer(false)}
      />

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
              O CobbleDex abre em janela dedicada super leve (ideal para deixar ao lado do Minecraft) e funciona offline após o primeiro carregamento:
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
