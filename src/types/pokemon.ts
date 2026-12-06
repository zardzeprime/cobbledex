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
  dropSearch?: string;
  dropCount?: number;
  abilityIds?: string[];
  abilitySearch?: string;
  roleTag?: string;
  isFinalStage?: boolean;
  rideable?: boolean;
  rideModes?: string[];
  shoulderMountable?: boolean;
  lightLevel?: number;
  hasMega: boolean;
  hasRegional: boolean;
  hasSpecial: boolean;
  isLegendary: boolean;
  isSubLegendary?: boolean;
  isMythical: boolean;
  isParadox: boolean;
  isUltraBeast: boolean;
  isStarter: boolean;
  isFossil?: boolean;
  isPseudoLegendary?: boolean;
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

export interface PokemonDrop {
  itemId?: string;
  item: string;
  ptName?: string;
  mod?: 'minecraft' | 'cobblemon' | 'mod';
  qty: string;
  chance: string;
}

export interface PokemonRidingMode {
  mode: string;
  style: string;
  stats: Record<string, string>;
}

export interface PokemonRiding {
  seats: number;
  modes: PokemonRidingMode[];
}

export interface PokemonBehaviour {
  fireImmune: boolean;
  canFly: boolean;
  canBreatheUnderwater: boolean;
  canWalkOnWater: boolean;
  canSwimInLava: boolean;
  canWalkOnLava: boolean;
  avoidsWater: boolean;
  canSleep: boolean;
  willSleepOnBed: boolean;
  sleepLight?: string;
  herdMax: number;
  willDefendOwner: boolean;
  willDefendSelf: boolean;
  willFlee: boolean;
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
  drops?: PokemonDrop[];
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
  pokedexDesc?: string;
  types: PokemonType[];
  stats: [number, number, number, number, number, number];
  bst: number;
  abilities: AbilitySlot[];
  size: PokemonSize;
  catchRate: number;
  baseFriendship: number;
  baseExp?: number;
  maleRatio: number;
  eggGroups: string[];
  eggCycles: number;
  evYield: Record<string, number>;
  experienceGroup: string;
  implemented: boolean;
  modelSource: string;
  isLegendary: boolean;
  isSubLegendary?: boolean;
  isMythical: boolean;
  isParadox: boolean;
  isUltraBeast: boolean;
  isStarter?: boolean;
  isFossil?: boolean;
  isPseudoLegendary?: boolean;
  isFinalStage?: boolean;
  roleTag?: string;
  shoulderMountable?: boolean;
  lightLevel?: number;
  riding?: PokemonRiding | null;
  behaviour?: PokemonBehaviour;
  forms: PokemonForm[];
  evolutions: EvolutionNode[];
  moves: PokemonMoves;
  spawns: SpawnEntry[];
  cobbleverseSpawn: CobbleverseSpawn | null;
  cobbleverseGuides: CobbleverseGuide[];
  dropsAmount?: number;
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
  shortDesc: string,
  enName?: string
];

// Tuple format from abilities-db.json
export type AbilityTuple = [name: string, shortDesc: string, rating: number, enName?: string];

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
  drops?: PokemonDrop[];
}
