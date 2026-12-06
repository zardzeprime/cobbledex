export type GameModeId = 'cobbleverse' | 'cobblemon' | 'national';
export type AppLang = 'pt' | 'en';

export interface GameModeDefinition {
  id: GameModeId;
  name: string;
  shortName: string;
  subtitle: string;
  badge: string;
  defaultGens: number[];
  supportsSpawns: boolean;
  supportsDrops: boolean;
  supportsLevelCap: boolean;
  available: boolean;
}

export const GAME_MODES: GameModeDefinition[] = [
  {
    id: 'cobbleverse',
    name: 'Cobbleverse (Cobblemon)',
    shortName: 'Cobbleverse',
    subtitle: 'Modpack completo de Minecraft com spawns Cobbleverse, guias /locate, drops e regras de jornada.',
    badge: 'Padrão',
    defaultGens: [1, 2, 3, 4, 5, 6, 7, 8, 9],
    supportsSpawns: true,
    supportsDrops: true,
    supportsLevelCap: true,
    available: true
  },
  {
    id: 'cobblemon',
    name: 'Cobblemon Vanilla',
    shortName: 'Cobblemon',
    subtitle: 'Foco nos modelos nativos implementados no Cobblemon base e spawns de biomas padrão.',
    badge: 'Mod',
    defaultGens: [1, 2, 3, 4, 5, 6, 7, 8, 9],
    supportsSpawns: true,
    supportsDrops: true,
    supportsLevelCap: true,
    available: true
  },
  {
    id: 'national',
    name: 'Nacional / Showdown (Gen 9)',
    shortName: 'Nacional Gen 9',
    subtitle: 'Modo enciclopédia competitiva universal para qualquer jogo principal da franquia (SV / Showdown).',
    badge: 'Universal',
    defaultGens: [1, 2, 3, 4, 5, 6, 7, 8, 9],
    supportsSpawns: false,
    supportsDrops: false,
    supportsLevelCap: true,
    available: true
  }
];

export interface GenPreset {
  id: string;
  label: string;
  desc: string;
  gens: number[];
}

export const JOURNEY_GEN_PRESETS: GenPreset[] = [
  { id: 'kanto', label: 'Kanto (Gen 1)', desc: '#001–#151', gens: [1] },
  { id: 'johto', label: 'Johto (Gen 1–2)', desc: '#001–#251', gens: [1, 2] },
  { id: 'hoenn', label: 'Hoenn (Gen 1–3)', desc: '#001–#386', gens: [1, 2, 3] },
  { id: 'sinnoh', label: 'Sinnoh (Gen 1–4)', desc: '#001–#493', gens: [1, 2, 3, 4] },
  { id: 'unova', label: 'Unova (Gen 1–5)', desc: '#001–#649', gens: [1, 2, 3, 4, 5] },
  { id: 'all', label: 'Todas (Gen 1–9)', desc: '1.025 Pokémon', gens: [1, 2, 3, 4, 5, 6, 7, 8, 9] }
];

export const LEVEL_CAP_PRESETS = [15, 25, 35, 45, 50, 65, 75, 85, 100];

export interface JourneySettings {
  gameMode: GameModeId;
  enabledGens: number[];
  levelCapEnabled: boolean;
  levelCap: number;
  lang: AppLang;
}

const JOURNEY_KEY = 'cobbledex:journey:v3';

export const DEFAULT_JOURNEY: JourneySettings = {
  gameMode: 'cobbleverse',
  enabledGens: [1, 2, 3, 4, 5, 6, 7, 8, 9],
  levelCapEnabled: false,
  levelCap: 50,
  lang: 'pt'
};

export function getStoredJourney(): JourneySettings {
  try {
    const raw = localStorage.getItem(JOURNEY_KEY);
    if (!raw) return DEFAULT_JOURNEY;
    const parsed = JSON.parse(raw) as Partial<JourneySettings>;
    const gens = Array.isArray(parsed.enabledGens)
      ? parsed.enabledGens.filter((g) => Number.isInteger(g) && g >= 1 && g <= 9)
      : DEFAULT_JOURNEY.enabledGens;
    const validMode: GameModeId =
      parsed.gameMode === 'cobbleverse' || parsed.gameMode === 'cobblemon' || parsed.gameMode === 'national'
        ? parsed.gameMode
        : 'cobbleverse';
    const validLang: AppLang = parsed.lang === 'en' ? 'en' : 'pt';
    const cap = typeof parsed.levelCap === 'number' ? Math.max(5, Math.min(100, Math.round(parsed.levelCap))) : 50;

    return {
      gameMode: validMode,
      enabledGens: gens.length > 0 ? [...new Set(gens)].sort((a, b) => a - b) : [1, 2, 3, 4, 5, 6, 7, 8, 9],
      levelCapEnabled: Boolean(parsed.levelCapEnabled),
      levelCap: cap,
      lang: validLang
    };
  } catch {
    return DEFAULT_JOURNEY;
  }
}

export function saveJourney(settings: JourneySettings): void {
  try {
    localStorage.setItem(JOURNEY_KEY, JSON.stringify(settings));
  } catch {
    // Ignore quota errors
  }
}

export function formatEnabledGensBadge(gens: number[]): string {
  if (gens.length === 9) return 'Gen 1–9';
  if (gens.length === 1) return `Gen ${gens[0]}`;
  // Check contiguous
  const sorted = [...gens].sort((a, b) => a - b);
  let contiguous = true;
  for (let i = 1; i < sorted.length; i++) {
    if (sorted[i] !== sorted[i - 1] + 1) {
      contiguous = false;
      break;
    }
  }
  if (contiguous) return `Gen ${sorted[0]}–${sorted[sorted.length - 1]}`;
  return `Gen ${sorted.join(',')}`;
}

/**
 * Extracts minimum level requirement from a Cobblemon evolution condition text
 * (e.g. "Nível 36 • Durante a noite" -> 36). Returns null if non-level evolution.
 */
export function extractMinEvolutionLevel(condition?: string): number | null {
  if (!condition) return null;
  const match = condition.match(/(?:n[ií]vel|nv\.?|lvl\.?|level)\s*(\d+)/i);
  if (!match) return null;
  const num = Number(match[1]);
  return Number.isFinite(num) && num > 0 ? num : null;
}
