export type PokemonType =
  | 'normal'
  | 'fire'
  | 'water'
  | 'grass'
  | 'electric'
  | 'ice'
  | 'fighting'
  | 'poison'
  | 'ground'
  | 'flying'
  | 'psychic'
  | 'bug'
  | 'rock'
  | 'ghost'
  | 'dragon'
  | 'dark'
  | 'steel'
  | 'fairy';

export type RarityTier = 'common' | 'uncommon' | 'rare' | 'ultra-rare';
export type FormCategory = 'regional' | 'mega' | 'gmax' | 'special';
export type MoveCategory = 'P' | 'S' | 'T'; // Physical, Special, Status

export interface DexIndexItem {
  id: number;
  slug: string;
  name: string;
  types: PokemonType[];
  allTypes?: PokemonType[];
  stats: [number, number, number, number, number, number];
  bst: number;
  gen: number;
  rarity: RarityTier;
  biomes: string[];
  biomeSearch: string;
  formSearch?: string;
  formList?: [string, string][];
  hasMega: boolean;
  hasRegional: boolean;
  hasSpecial: boolean;
  isLegendary: boolean;
  isMythical: boolean;
  isParadox: boolean;
  isUltraBeast: boolean;
  isStarter: boolean;
  implemented: boolean;
  modelSource: string;
}

export interface AbilitySlot {
  id: string;
  hidden: boolean;
}

export interface PokemonMoves {
  levelUp: [number, string][];
  evolution: string[];
  tm: string[];
  egg: string[];
  tutor: string[];
}

export interface PokemonForm {
  id: string;
  name: string;
  category: FormCategory;
  types: PokemonType[];
  stats: [number, number, number, number, number, number];
  abilities: AbilitySlot[];
  heightM: number;
  weightKg: number;
  baseScale: number;
  hitboxH: number;
  cobblemonSlug: string;
  showdownSlug: string;
  moves?: PokemonMoves;
}

export interface EvolutionNode {
  id: number;
  slug: string;
  name: string;
  formHint?: string;
  fromForm?: string;
  condition?: string;
  children: EvolutionNode[];
}

export interface SpawnEntry {
  id: string;
  form?: string;
  bucket: string;
  level: string;
  weight: number;
  context: string;
  biomes: string[];
  biomeTags: string[];
  time: string;
  weather: string;
  extras: string[];
}

export interface CobbleverseSpawn {
  model: string;
  spawn: string;
  rarity: string;
  condition: string;
  formsNote: string;
}

export interface CobbleverseGuide {
  title: string;
  steps: string[];
  commands: string[];
}

export interface PokemonDrop {
  item: string;
  qty: string;
  chance: string;
}

export interface PokemonSize {
  heightM: number;
  weightKg: number;
  baseScale: number;
  hitboxH: number;
  hitboxW: number;
  minM: number;
  maxM: number;
  minBlocks: number;
  maxBlocks: number;
}

export interface PokemonDetail {
  id: number;
  slug: string;
  name: string;
  gen: number;
  types: PokemonType[];
  stats: [number, number, number, number, number, number];
  bst: number;
  abilities: AbilitySlot[];
  size: PokemonSize;
  catchRate: number;
  baseFriendship: number;
  maleRatio: number;
  eggGroups: string[];
  eggCycles: number;
  evYield: Record<string, number>;
  experienceGroup: string;
  implemented: boolean;
  modelSource: string;
  isLegendary: boolean;
  isMythical: boolean;
  isParadox: boolean;
  isUltraBeast: boolean;
  forms: PokemonForm[];
  evolutions: EvolutionNode[];
  moves: PokemonMoves;
  spawns: SpawnEntry[];
  cobbleverseSpawn: CobbleverseSpawn | null;
  cobbleverseGuides: CobbleverseGuide[];
  drops: PokemonDrop[];
}

export interface BiomeSummary {
  name: string;
  count: number;
}

// Tuple format from moves-db.json
export type MoveTuple = [
  name: string,
  type: PokemonType,
  category: MoveCategory,
  power: number,
  accuracy: number,
  pp: number,
  priority: number,
  shortDesc: string
];

// Tuple format from abilities-db.json
export type AbilityTuple = [name: string, shortDesc: string, rating: number];

export type MovesDatabase = Record<string, MoveTuple>;
export type AbilitiesDatabase = Record<string, AbilityTuple>;

export interface ActiveVariant {
  key: string; // 'base' or form.id
  label: string;
  category: 'base' | FormCategory;
  types: PokemonType[];
  stats: [number, number, number, number, number, number];
  bst: number;
  abilities: AbilitySlot[];
  heightM: number;
  weightKg: number;
  baseScale: number;
  hitboxH: number;
  minM: number;
  maxM: number;
  minBlocks: number;
  maxBlocks: number;
  cobblemonSlug: string;
  showdownSlug: string;
  moves: PokemonMoves;
}
