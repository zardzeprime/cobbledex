import type {
  AbilitiesDatabase,
  BiomeSummary,
  DexIndexItem,
  MovesDatabase,
  PokemonDetail
} from '../types/pokemon';

// Ultra-lightweight in-memory cache with strict LRU cap on generation chunks
// so browser RAM stays tiny while Minecraft + Cobbleverse is running.
let indexPromise: Promise<DexIndexItem[]> | null = null;
let biomesPromise: Promise<BiomeSummary[]> | null = null;
let movesPromise: Promise<MovesDatabase> | null = null;
let abilitiesPromise: Promise<AbilitiesDatabase> | null = null;

const MAX_CHUNKS_IN_RAM = 2;
const chunkCache = new Map<number, Record<string, PokemonDetail>>();
const chunkInFlight = new Map<number, Promise<Record<string, PokemonDetail>>>();

async function fetchJson<T>(url: string): Promise<T> {
  const res = await fetch(url);
  if (!res.ok) throw new Error(`Falha ao carregar ${url} (${res.status})`);
  return (await res.json()) as T;
}

export function loadDexIndex(): Promise<DexIndexItem[]> {
  if (!indexPromise) {
    indexPromise = fetchJson<DexIndexItem[]>('/data/dex-index.json');
  }
  return indexPromise;
}

export function loadBiomes(): Promise<BiomeSummary[]> {
  if (!biomesPromise) {
    biomesPromise = fetchJson<BiomeSummary[]>('/data/biomes-db.json');
  }
  return biomesPromise;
}

export function loadMovesDb(): Promise<MovesDatabase> {
  if (!movesPromise) {
    movesPromise = fetchJson<MovesDatabase>('/data/moves-db.json');
  }
  return movesPromise;
}

export function loadAbilitiesDb(): Promise<AbilitiesDatabase> {
  if (!abilitiesPromise) {
    abilitiesPromise = fetchJson<AbilitiesDatabase>('/data/abilities-db.json');
  }
  return abilitiesPromise;
}

export function getGenerationForId(id: number): number {
  if (id <= 151) return 1;
  if (id <= 251) return 2;
  if (id <= 386) return 3;
  if (id <= 493) return 4;
  if (id <= 649) return 5;
  if (id <= 721) return 6;
  if (id <= 809) return 7;
  if (id <= 905) return 8;
  return 9;
}

export async function loadPokemonDetail(id: number): Promise<PokemonDetail | null> {
  const gen = getGenerationForId(id);

  if (chunkCache.has(gen)) {
    const chunk = chunkCache.get(gen)!;
    // Refresh LRU order
    chunkCache.delete(gen);
    chunkCache.set(gen, chunk);
    return chunk[String(id)] ?? null;
  }

  let promise = chunkInFlight.get(gen);
  if (!promise) {
    promise = fetchJson<Record<string, PokemonDetail>>(`/data/chunks/gen-${gen}.json`);
    chunkInFlight.set(gen, promise);
  }

  try {
    const chunk = await promise;
    chunkCache.set(gen, chunk);
    // Evict oldest chunk to keep RAM footprint tiny
    while (chunkCache.size > MAX_CHUNKS_IN_RAM) {
      const oldestKey = chunkCache.keys().next().value;
      if (oldestKey !== undefined) chunkCache.delete(oldestKey);
    }
    return chunk[String(id)] ?? null;
  } finally {
    chunkInFlight.delete(gen);
  }
}

// Local preferences (tiny footprint in localStorage)
const FAV_KEY = 'cobbledex:favorites';
const RECENT_KEY = 'cobbledex:recent';
const THEME_KEY = 'cobbledex:theme';
const SPRITE_MODE_KEY = 'cobbledex:spriteMode';

export type SpriteMode = 'cobblemon' | 'official' | 'pixel';

export function getStoredFavorites(): number[] {
  try {
    const raw = localStorage.getItem(FAV_KEY);
    return raw ? (JSON.parse(raw) as number[]) : [];
  } catch {
    return [];
  }
}

export function saveFavorites(ids: number[]): void {
  try {
    localStorage.setItem(FAV_KEY, JSON.stringify(ids));
  } catch {
    // Ignore storage quota errors
  }
}

export function getStoredRecent(): number[] {
  try {
    const raw = localStorage.getItem(RECENT_KEY);
    return raw ? (JSON.parse(raw) as number[]) : [];
  } catch {
    return [];
  }
}

export function pushRecentPokemon(id: number): number[] {
  const next = [id, ...getStoredRecent().filter((x) => x !== id)].slice(0, 8);
  try {
    localStorage.setItem(RECENT_KEY, JSON.stringify(next));
  } catch {
    // Ignore
  }
  return next;
}

export function getStoredTheme(): 'dark' | 'light' {
  try {
    const v = localStorage.getItem(THEME_KEY);
    if (v === 'light' || v === 'dark') return v;
  } catch {
    // Ignore
  }
  return 'dark';
}

export function saveTheme(theme: 'dark' | 'light'): void {
  try {
    localStorage.setItem(THEME_KEY, theme);
  } catch {
    // Ignore
  }
}

export function getStoredSpriteMode(): SpriteMode {
  try {
    const v = localStorage.getItem(SPRITE_MODE_KEY);
    if (v === 'cobblemon' || v === 'official' || v === 'pixel') return v;
  } catch {
    // Ignore
  }
  return 'cobblemon';
}

export function saveSpriteMode(mode: SpriteMode): void {
  try {
    localStorage.setItem(SPRITE_MODE_KEY, mode);
  } catch {
    // Ignore
  }
}
