import type { FormatsDb } from '../brain/formats';
import { game, isCobblemon, patchDetail, patchIndex, patchMoves, rememberItems, type GamePatch } from './game';
import type {
  AbilitiesDatabase,
  BiomeSummary,
  DexIndexItem,
  MovesDatabase,
  PokemonDetail
} from '../types/pokemon';
import type { SetsDatabase } from '../brain/builds';
import type { DropItem } from '../brain/assistant';

// Lightweight IndexedDB + strict LRU in-memory cache so CobbleDex boots
// instantaneously even on unstable connections while keeping RAM tiny for Minecraft.
const IDB_NAME = 'cobbledex-cache';
const IDB_STORE = 'json';
const DATA_SCHEMA_VERSION = 'v4.0';

let dbPromise: Promise<IDBDatabase | null> | null = null;

function openCacheDb(): Promise<IDBDatabase | null> {
  // No app de PC os arquivos já são locais: cache extra só gastaria disco.
  if (typeof indexedDB === 'undefined' || (typeof window !== 'undefined' && 'cobble' in window)) return Promise.resolve(null);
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

let patchPromise: Promise<GamePatch | null> | null = null;
/** O que o jogo escolhido muda em relação ao Cobblemon (null no próprio Cobblemon). */
function loadPatch(): Promise<GamePatch | null> {
  return (patchPromise ??= isCobblemon ? Promise.resolve(null) : fetchJsonCached<GamePatch>(`/data/games/${game.file}.json`).then((g) => { rememberItems(g); return g; }));
}

let indexPromise: Promise<DexIndexItem[]> | null = null;
let biomesPromise: Promise<BiomeSummary[]> | null = null;
let movesPromise: Promise<MovesDatabase> | null = null;
let abilitiesPromise: Promise<AbilitiesDatabase> | null = null;

const MAX_CHUNKS_IN_RAM = 3;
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
    indexPromise = Promise.all([fetchJsonCached<DexIndexItem[]>('/data/dex-index.json'), loadPatch()]).then(([d, g]) => (g ? patchIndex(d, g) : d));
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
    movesPromise = Promise.all([fetchJsonCached<MovesDatabase>('/data/moves-db.json'), loadPatch()]).then(([m, g]) => (g ? patchMoves(m, g) : m));
  }
  return movesPromise;
}

export function loadAbilitiesDb(): Promise<AbilitiesDatabase> {
  if (!abilitiesPromise) {
    abilitiesPromise = fetchJsonCached<AbilitiesDatabase>('/data/abilities-db.json');
  }
  return abilitiesPromise;
}

let setsPromise: Promise<SetsDatabase> | null = null;
export function loadSetsDb(): Promise<SetsDatabase> {
  return (setsPromise ??= Promise.all([fetchJsonCached<SetsDatabase>('/data/sets-db.json'), loadPatch()]).then(([s, g]) =>
    g ? { sets: g.sets || s.sets, tiers: g.tiers || s.tiers, stones: game.mega ? s.stones : {} } : s));
}
let formatsPromise: Promise<FormatsDb> | null = null;
/** Tiers, regras e uso de cada formato de liga. Só carrega quando alguém escolhe um. */
export function loadFormatsDb(): Promise<FormatsDb> {
  return (formatsPromise ??= fetchJsonCached<FormatsDb>('/data/formats-db.json').catch((e) => { formatsPromise = null; throw e; }));
}
let dropsPromise: Promise<DropItem[]> | null = null;
export function loadDropsDb(): Promise<DropItem[]> {
  return (dropsPromise ??= fetchJsonCached<DropItem[]>('/data/items-db.json'));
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
    promise = Promise.all([fetchJsonCached<Record<string, PokemonDetail>>(`/data/chunks/gen-${gen}.json`), loadPatch()]).then(([c, g]) => {
      if (!g) return c;
      const out: Record<string, PokemonDetail> = {};
      for (const [k, p] of Object.entries(c)) { const x = patchDetail(p, g); if (x) out[k] = x; }
      return out;
    });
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
