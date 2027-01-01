import { game } from './game';
import type { PokemonType } from '../types/pokemon';

export const ALL_TYPES: PokemonType[] = [
  'normal', 'fire', 'water', 'grass', 'electric', 'ice',
  'fighting', 'poison', 'ground', 'flying', 'psychic', 'bug',
  'rock', 'ghost', 'dragon', 'dark', 'steel', 'fairy'
];

export interface TypeMeta {
  id: PokemonType;
  pt: string;
  en: string;
  short: string;
  color: string;
  bg: string;
  border: string;
}

export const TYPE_META: Record<PokemonType, TypeMeta> = {
  normal:   { id: 'normal',   pt: 'Normal',    en: 'Normal',   short: 'NOR', color: '#cbd5e1', bg: 'rgba(148, 163, 184, 0.18)', border: 'rgba(148, 163, 184, 0.45)' },
  fire:     { id: 'fire',     pt: 'Fogo',      en: 'Fire',     short: 'FOG', color: '#fb923c', bg: 'rgba(249, 115, 22, 0.18)',  border: 'rgba(249, 115, 22, 0.50)' },
  water:    { id: 'water',    pt: 'Água',      en: 'Water',    short: 'ÁGU', color: '#60a5fa', bg: 'rgba(59, 130, 246, 0.18)',  border: 'rgba(59, 130, 246, 0.50)' },
  grass:    { id: 'grass',    pt: 'Planta',    en: 'Grass',    short: 'PLA', color: '#4ade80', bg: 'rgba(34, 197, 94, 0.18)',   border: 'rgba(34, 197, 94, 0.50)' },
  electric: { id: 'electric', pt: 'Elétrico',  en: 'Electric', short: 'ELÉ', color: '#facc15', bg: 'rgba(234, 179, 8, 0.18)',   border: 'rgba(234, 179, 8, 0.50)' },
  ice:      { id: 'ice',      pt: 'Gelo',      en: 'Ice',      short: 'GEL', color: '#67e8f9', bg: 'rgba(6, 182, 212, 0.18)',   border: 'rgba(6, 182, 212, 0.50)' },
  fighting: { id: 'fighting', pt: 'Lutador',   en: 'Fighting', short: 'LUT', color: '#f87171', bg: 'rgba(220, 38, 38, 0.20)',   border: 'rgba(239, 68, 68, 0.50)' },
  poison:   { id: 'poison',   pt: 'Venenoso',  en: 'Poison',   short: 'VEN', color: '#c084fc', bg: 'rgba(168, 85, 247, 0.18)',  border: 'rgba(168, 85, 247, 0.50)' },
  ground:   { id: 'ground',   pt: 'Terrestre', en: 'Ground',   short: 'TER', color: '#e5b869', bg: 'rgba(202, 138, 4, 0.20)',   border: 'rgba(217, 119, 6, 0.50)' },
  flying:   { id: 'flying',   pt: 'Voador',    en: 'Flying',   short: 'VOA', color: '#93c5fd', bg: 'rgba(129, 140, 248, 0.18)', border: 'rgba(129, 140, 248, 0.50)' },
  psychic:  { id: 'psychic',  pt: 'Psíquico',  en: 'Psychic',  short: 'PSI', color: '#f472b6', bg: 'rgba(236, 72, 153, 0.18)',  border: 'rgba(236, 72, 153, 0.50)' },
  bug:      { id: 'bug',      pt: 'Inseto',    en: 'Bug',      short: 'INS', color: '#a3e635', bg: 'rgba(132, 204, 22, 0.18)',  border: 'rgba(132, 204, 22, 0.50)' },
  rock:     { id: 'rock',     pt: 'Pedra',     en: 'Rock',     short: 'PED', color: '#d6bc8b', bg: 'rgba(161, 136, 95, 0.22)',  border: 'rgba(180, 154, 108, 0.50)' },
  ghost:    { id: 'ghost',    pt: 'Fantasma',  en: 'Ghost',    short: 'FAN', color: '#a78bfa', bg: 'rgba(124, 58, 237, 0.20)',  border: 'rgba(139, 92, 246, 0.50)' },
  dragon:   { id: 'dragon',   pt: 'Dragão',    en: 'Dragon',   short: 'DRA', color: '#818cf8', bg: 'rgba(99, 102, 241, 0.20)',  border: 'rgba(99, 102, 241, 0.50)' },
  dark:     { id: 'dark',     pt: 'Sombrio',   en: 'Dark',     short: 'SOM', color: '#a8a29e', bg: 'rgba(87, 83, 78, 0.28)',    border: 'rgba(120, 113, 108, 0.52)' },
  steel:    { id: 'steel',    pt: 'Metálico',  en: 'Steel',    short: 'MET', color: '#94a3b8', bg: 'rgba(100, 116, 139, 0.22)', border: 'rgba(148, 163, 184, 0.50)' },
  fairy:    { id: 'fairy',    pt: 'Fada',      en: 'Fairy',    short: 'FAD', color: '#f9a8d4', bg: 'rgba(244, 114, 182, 0.18)', border: 'rgba(244, 114, 182, 0.50)' }
};

let termLang: 'pt' | 'en' = 'en';
export const setTermLang = (l: 'pt' | 'en') => { termLang = l; };

export function getTypeLabel(type: PokemonType, lang: 'pt' | 'en' = termLang): string {
  return lang === 'en' ? TYPE_META[type].en : TYPE_META[type].pt;
}

// Offensive effectiveness chart: ATTACK_CHART[attacker][defender] = multiplier
export const ATTACK_CHART: Record<PokemonType, Partial<Record<PokemonType, number>>> = {
  normal:   { rock: 0.5, ghost: 0, steel: 0.5 },
  fire:     { fire: 0.5, water: 0.5, grass: 2, ice: 2, bug: 2, rock: 0.5, dragon: 0.5, steel: 2 },
  water:    { fire: 2, water: 0.5, grass: 0.5, ground: 2, rock: 2, dragon: 0.5 },
  grass:    { fire: 0.5, water: 2, grass: 0.5, poison: 0.5, ground: 2, flying: 0.5, bug: 0.5, rock: 2, dragon: 0.5, steel: 0.5 },
  electric: { water: 2, grass: 0.5, electric: 0.5, ground: 0, flying: 2, dragon: 0.5 },
  ice:      { fire: 0.5, water: 0.5, grass: 2, ice: 0.5, ground: 2, flying: 2, dragon: 2, steel: 0.5 },
  fighting: { normal: 2, ice: 2, poison: 0.5, flying: 0.5, psychic: 0.5, bug: 0.5, rock: 2, ghost: 0, dark: 2, steel: 2, fairy: 0.5 },
  poison:   { grass: 2, poison: 0.5, ground: 0.5, rock: 0.5, ghost: 0.5, steel: 0, fairy: 2 },
  ground:   { fire: 2, grass: 0.5, electric: 2, poison: 2, flying: 0, bug: 0.5, rock: 2, steel: 2 },
  flying:   { grass: 2, electric: 0.5, fighting: 2, bug: 2, rock: 0.5, steel: 0.5 },
  psychic:  { fighting: 2, poison: 2, psychic: 0.5, dark: 0, steel: 0.5 },
  bug:      { fire: 0.5, grass: 2, fighting: 0.5, poison: 0.5, flying: 0.5, psychic: 2, ghost: 0.5, dark: 2, steel: 0.5, fairy: 0.5 },
  rock:     { fire: 2, ice: 2, fighting: 0.5, ground: 0.5, flying: 2, bug: 2, steel: 0.5 },
  ghost:    { normal: 0, psychic: 2, ghost: 2, dark: 0.5 },
  dragon:   { dragon: 2, steel: 0.5, fairy: 0 },
  dark:     { fighting: 0.5, psychic: 2, ghost: 2, dark: 0.5, fairy: 0.5 },
  steel:    { fire: 0.5, water: 0.5, electric: 0.5, ice: 2, rock: 2, steel: 0.5, fairy: 2 },
  fairy:    { fire: 0.5, fighting: 2, poison: 0.5, dragon: 2, dark: 2, steel: 0.5 }
};

export function getAttackMultiplier(atk: PokemonType, defenderTypes: PokemonType[]): number {
  let mult = 1;
  for (const def of defenderTypes) {
    const m = ATTACK_CHART[atk]?.[def];
    if (m !== undefined) mult *= m;
  }
  return mult;
}

const DEFENSIVE_ABILITY_MODS: Record<string, (atk: PokemonType, current: number) => number> = {
  levitate: (atk, cur) => (atk === 'ground' ? 0 : cur),
  eartheater: (atk, cur) => (atk === 'ground' ? 0 : cur),
  flashfire: (atk, cur) => (atk === 'fire' ? 0 : cur),
  wellbakedbody: (atk, cur) => (atk === 'fire' ? 0 : cur),
  waterabsorb: (atk, cur) => (atk === 'water' ? 0 : cur),
  stormdrain: (atk, cur) => (atk === 'water' ? 0 : cur),
  dryskin: (atk, cur) => (atk === 'water' ? 0 : atk === 'fire' ? cur * 1.25 : cur),
  voltabsorb: (atk, cur) => (atk === 'electric' ? 0 : cur),
  lightningrod: (atk, cur) => (atk === 'electric' ? 0 : cur),
  motordrive: (atk, cur) => (atk === 'electric' ? 0 : cur),
  sapsipper: (atk, cur) => (atk === 'grass' ? 0 : cur),
  thickfat: (atk, cur) => (atk === 'fire' || atk === 'ice' ? cur * 0.5 : cur),
  heatproof: (atk, cur) => (atk === 'fire' ? cur * 0.5 : cur),
  waterbubble: (atk, cur) => (atk === 'fire' ? cur * 0.5 : cur),
  purifyingsalt: (atk, cur) => (atk === 'ghost' ? cur * 0.5 : cur),
  fluffy: (atk, cur) => (atk === 'fire' ? cur * 2 : cur),
  wonderguard: (_atk, cur) => (cur > 1 ? cur : 0),
  filter: (_atk, cur) => (cur > 1 ? Number((cur * 0.75).toFixed(2)) : cur),
  solidrock: (_atk, cur) => (cur > 1 ? Number((cur * 0.75).toFixed(2)) : cur),
  prismarmor: (_atk, cur) => (cur > 1 ? Number((cur * 0.75).toFixed(2)) : cur)
};

export interface DefenseMatchupSummary {
  quadWeak: PokemonType[];
  weak: PokemonType[];
  neutral: PokemonType[];
  resist: PokemonType[];
  quadResist: PokemonType[];
  immune: PokemonType[];
  multipliers: Record<PokemonType, number>;
}

export function computeDefenseMatchups(
  defenderTypes: PokemonType[],
  abilityId?: string
): DefenseMatchupSummary {
  const quadWeak: PokemonType[] = [];
  const weak: PokemonType[] = [];
  const neutral: PokemonType[] = [];
  const resist: PokemonType[] = [];
  const quadResist: PokemonType[] = [];
  const immune: PokemonType[] = [];
  const multipliers = {} as Record<PokemonType, number>;

  const modFn = abilityId ? DEFENSIVE_ABILITY_MODS[abilityId] : undefined;

  for (const atk of ALL_TYPES) {
    let mult = getAttackMultiplier(atk, defenderTypes);
    if (modFn) mult = modFn(atk, mult);
    multipliers[atk] = mult;

    if (mult === 0) immune.push(atk);
    else if (mult >= 3) quadWeak.push(atk);
    else if (mult > 1) weak.push(atk);
    else if (mult === 1) neutral.push(atk);
    else if (mult <= 0.25) quadResist.push(atk);
    else resist.push(atk);
  }

  return { quadWeak, weak, neutral, resist, quadResist, immune, multipliers };
}

export function getSuperEffectiveTypesAgainst(targetType: PokemonType): PokemonType[] {
  return ALL_TYPES.filter((atk) => (ATTACK_CHART[atk]?.[targetType] ?? 1) > 1);
}

// Antes da 6ª geração não havia Fairy, e Steel resistia a Ghost e Dark.
if (game.gen < 6) {
  ALL_TYPES.splice(ALL_TYPES.indexOf('fairy'), 1);
  ATTACK_CHART.ghost.steel = 0.5;
  ATTACK_CHART.dark.steel = 0.5;
}
