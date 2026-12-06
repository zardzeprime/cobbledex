import type {
  AbilitiesDatabase,
  BiomeSummary,
  DexIndexItem,
  MovesDatabase,
  PokemonDetail
} from '../types/pokemon';

// Lightweight IndexedDB + strict LRU in-memory cache so CobbleDex boots
// instantaneously even on unstable connections while keeping RAM tiny for Minecraft.
const IDB_NAME = 'cobbledex-cache';
const IDB_STORE = 'json';
const DATA_SCHEMA_VERSION = 'v3.0';

let dbPromise: Promise<IDBDatabase | null> | null = null;

function openCacheDb(): Promise<IDBDatabase | null> {
  if (typeof indexedDB === 'undefined') return Promise.resolve(null);
  if (!dbPromise) {
    dbPromise = new Promise((resolve) => {
      try {
        const req = indexedDB.open(IDB_NAME, 1);
        req.onupgradeneeded = () => {
          const db = req.result;
          if (!db.objectStoreNames.contains(IDB_STORE)) {
            db.createObjectStore(IDB_STORE);
          }
        };
        req.onsuccess = () => {
          const db = req.result;
          // Purge keys from previous schema versions in the background
          try {
            const tx = db.transaction(IDB_STORE, 'readwrite');
            const store = tx.objectStore(IDB_STORE);
            const keysReq = store.getAllKeys();
            keysReq.onsuccess = () => {
              const prefix = `${DATA_SCHEMA_VERSION}:`;
              for (const k of keysReq.result) {
                if (typeof k === 'string' && !k.startsWith(prefix)) {
                  store.delete(k);
                }
              }
            };
          } catch {
            // Ignore cleanup errors
          }
          resolve(db);
        };
        req.onerror = () => resolve(null);
      } catch {
        resolve(null);
      }
    });
  }
  return dbPromise;
}

async function idbGet<T>(key: string): Promise<T | null> {
  const db = await openCacheDb();
  if (!db) return null;
  return new Promise((resolve) => {
    try {
      const tx = db.transaction(IDB_STORE, 'readonly');
      const req = tx.objectStore(IDB_STORE).get(`${DATA_SCHEMA_VERSION}:${key}`);
      req.onsuccess = () => resolve((req.result as T) ?? null);
      req.onerror = () => resolve(null);
    } catch {
      resolve(null);
    }
  });
}

async function idbSet<T>(key: string, value: T): Promise<void> {
  const db = await openCacheDb();
  if (!db) return;
  return new Promise((resolve) => {
    try {
      const tx = db.transaction(IDB_STORE, 'readwrite');
      tx.objectStore(IDB_STORE).put(value, `${DATA_SCHEMA_VERSION}:${key}`);
      tx.oncomplete = () => resolve();
      tx.onerror = () => resolve();
    } catch {
      resolve();
    }
  });
}

let indexPromise: Promise<DexIndexItem[]> | null = null;
let biomesPromise: Promise<BiomeSummary[]> | null = null;
let movesPromise: Promise<MovesDatabase> | null = null;
let abilitiesPromise: Promise<AbilitiesDatabase> | null = null;

const MAX_CHUNKS_IN_RAM = 2;
const chunkCache = new Map<number, Record<string, PokemonDetail>>();
const chunkInFlight = new Map<number, Promise<Record<string, PokemonDetail>>>();

async function fetchJsonCached<T>(url: string): Promise<T> {
  const cached = await idbGet<T>(url);
  if (cached !== null) return cached;

  const res = await fetch(url);
  if (!res.ok) throw new Error(`Falha ao carregar ${url} (${res.status})`);
  const data = (await res.json()) as T;
  void idbSet(url, data);
  return data;
}

export function loadDexIndex(): Promise<DexIndexItem[]> {
  if (!indexPromise) {
    indexPromise = fetchJsonCached<DexIndexItem[]>('/data/dex-index.json');
  }
  return indexPromise;
}

export function loadBiomes(): Promise<BiomeSummary[]> {
  if (!biomesPromise) {
    biomesPromise = fetchJsonCached<BiomeSummary[]>('/data/biomes-db.json');
  }
  return biomesPromise;
}

export function loadMovesDb(): Promise<MovesDatabase> {
  if (!movesPromise) {
    movesPromise = fetchJsonCached<MovesDatabase>('/data/moves-db.json');
  }
  return movesPromise;
}

export function loadAbilitiesDb(): Promise<AbilitiesDatabase> {
  if (!abilitiesPromise) {
    abilitiesPromise = fetchJsonCached<AbilitiesDatabase>('/data/abilities-db.json');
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
    promise = fetchJsonCached<Record<string, PokemonDetail>>(`/data/chunks/gen-${gen}.json`);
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

export type SpriteMode = 'cobblemon' | 'official' | 'animated';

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
    if (v === 'cobblemon' || v === 'official' || v === 'animated') return v;
    if (v === 'pixel') return 'animated';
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
