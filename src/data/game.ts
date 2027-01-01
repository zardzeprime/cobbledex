import type { AbilitySlot, DexIndexItem, EvolutionNode, MovesDatabase, PokemonDetail, PokemonMoves, PokemonType } from '../types/pokemon';

/**
 * Jogo escolhido. A base do app é o Cobblemon; cada outro jogo é um arquivo pequeno
 * (scripts/build-games.mjs) com o que muda: quem existe, golpes, habilidades, itens e sets.
 * Trocar de jogo recarrega a janela, então tudo aqui vale pela sessão inteira.
 */
export const GAMES = [
  { id: 'cobblemon', name: 'Cobblemon', hint: 'Cobblemon e Cobbleverse', file: '', gen: 9, tera: true, mega: true },
  { id: 'sv', name: 'Scarlet / Violet', hint: 'Switch', file: 'g9', gen: 9, tera: true, mega: false },
  { id: 'swsh', name: 'Sword / Shield', hint: 'Switch', file: 'g8', gen: 8, tera: false, mega: false },
  { id: 'bdsp', name: 'Brilliant Diamond / Shining Pearl', hint: 'Switch', file: 'bdsp', gen: 8, tera: false, mega: false },
  { id: 'usum', name: 'Sun / Moon e Ultra', hint: '3DS', file: 'g7', gen: 7, tera: false, mega: true },
  { id: 'oras', name: 'X / Y e ORAS', hint: '3DS', file: 'g6', gen: 6, tera: false, mega: true },
  { id: 'bw', name: 'Black / White 1 e 2', hint: 'DS', file: 'g5', gen: 5, tera: false, mega: false },
  { id: 'hgss', name: 'Platinum e HeartGold / SoulSilver', hint: 'DS', file: 'g4', gen: 4, tera: false, mega: false },
  { id: 'emerald', name: 'Emerald e FireRed / LeafGreen', hint: 'GBA', file: 'g3', gen: 3, tera: false, mega: false },
  { id: 'hack', name: 'Hack ROM', hint: 'tudo liberado', file: 'hack', gen: 9, tera: false, mega: true }
] as const;
export type GameId = (typeof GAMES)[number]['id'];

const stored = (): string => {
  try { return JSON.parse(localStorage.getItem('cobbledex:settings:v4') || '{}').game || ''; } catch { return ''; }
};
export const game = GAMES.find((g) => g.id === stored()) || GAMES[0];
export const isCobblemon = game.id === 'cobblemon';

type Learn = [[number, string][], string[], string[], string[], string[]]; // nível, TM, tutor, egg, antes de evoluir
type Mon = [PokemonType[], DexIndexItem['stats'], string[], Learn, 0 | 1];
export interface GamePatch {
  mons: Record<string, Mon>;
  forms: Record<string, [string, string][]>;
  moves: Record<string, (string | number)[]>;
  known: string[];
  items: string[];
  sets?: Record<string, never[]>;
  tiers?: Record<string, string>;
}

const key = (s: string) => s.toLowerCase().replace(/[^a-z0-9]/g, '');
let items: Set<string> | null = null;
/** O item existe neste jogo? */
export const itemExists = (name: string) => !items || items.has(key(name));
export const rememberItems = (p: GamePatch) => { items = new Set(p.items); };

const bstOf = (s: number[]) => s.reduce((a, b) => a + b, 0);
const slots = (a: string[]): AbilitySlot[] => a.map((x) => (x.endsWith('*') ? { id: x.slice(0, -1), hidden: true } : { id: x, hidden: false }));
const movesOf = ([levelUp, tm, tutor, egg, evolution]: Learn): PokemonMoves => ({ levelUp, tm, tutor, egg, evolution });

export function patchIndex(list: DexIndexItem[], g: GamePatch): DexIndexItem[] {
  return list.flatMap((p) => {
    const forms = g.forms[p.id];
    if (!forms || forms[0][0] !== 'base') return [];
    const [types, stats, ab, , evolves] = g.mons[forms[0][1]];
    const ids = new Set(forms.map((f) => f[0]));
    return [{
      ...p, types, stats, bst: bstOf(stats), abilityIds: slots(ab).map((a) => a.id), isFinalStage: !evolves,
      allTypes: [...new Set(forms.flatMap((f) => g.mons[f[1]][0]))], formList: p.formList?.filter(([id]) => ids.has(id)),
      hasMega: forms.some((f) => f[0].startsWith('mega')), biomes: [], biomeSearch: '', dropSearch: '', dropCount: 0, rideable: false, implemented: false
    }];
  });
}

export function patchMoves(db: MovesDatabase, g: GamePatch): MovesDatabase {
  const out: MovesDatabase = {};
  for (const id of g.known) {
    const b = db[id], o = g.moves[id];
    if (!b && !o) continue;
    const m = [...(b || [o[6], '', '', 0, 0, 0, 0, o[7], o[6]])] as unknown[];
    if (o) for (let i = 0; i < 6; i++) m[i + 1] = o[i];
    out[id] = m as unknown as MovesDatabase[string];
  }
  return out;
}

export function patchDetail(p: PokemonDetail, g: GamePatch): PokemonDetail | null {
  const base = g.mons[key(p.slug)];
  if (!base) return null;
  const prune = (ns: EvolutionNode[]): EvolutionNode[] => ns.flatMap((n) => {
    const children = prune(n.children);
    return g.forms[n.id] ? [{ ...n, children }] : children;
  });
  return {
    ...p, types: base[0], stats: base[1], bst: bstOf(base[1]), abilities: slots(base[2]), moves: movesOf(base[3]), evolutions: prune(p.evolutions),
    drops: [], spawns: [],
    forms: p.forms.flatMap((f) => {
      const m = g.mons[key(f.showdownSlug)];
      return m ? [{ ...f, types: m[0], stats: m[1], abilities: slots(m[2]), moves: movesOf(m[3]), drops: [] }] : [];
    })
  };
}
