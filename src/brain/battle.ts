import { Field, Generations, Move, Pokemon, calculate } from '@smogon/calc';
import type { ActiveVariant, PokemonDetail, PokemonType } from '../types/pokemon';
import { game } from '../data/game';
import { calcStat, toId, type BrainDb, type Six } from './builds';

/** Um Pokémon pronto para lutar. Tudo por id, para caber no localStorage. */
export interface Fighter {
  id: number;
  name: string;
  slug: string; // showdownSlug da forma
  types: PokemonType[];
  stats: Six;
  weightKg: number;
  level: number;
  ability: string;
  item: string; // nome em inglês
  nature: string;
  evs: Six;
  tera?: PokemonType | null;
  moves: string[];
}

export interface Hit { move: string; min: number; max: number; ko: string; hits: number }
export interface Matchup { mine: Hit | null; theirs: Hit | null; faster: boolean | null; score: number; verdict: string }
export interface FieldOpts { weather?: string; terrain?: string; reflect?: boolean; lightScreen?: boolean; crit?: boolean; atkBoost?: number; defBoost?: number; burned?: boolean; tera?: boolean; defHpPct?: number }

const gen = Generations.get(game.gen);
const speciesName = new Map<string, string>();
for (const s of gen.species) speciesName.set(toId(s.name), s.name);
const title = (t: string) => t.charAt(0).toUpperCase() + t.slice(1);

export function makeFighter(
  p: PokemonDetail, v: ActiveVariant,
  set: { ability: string; item: string; nature: string; evs: Six; tera?: PokemonType | null; moves: string[] },
  level = 50
): Fighter {
  return {
    id: p.id, name: v.key === 'base' ? p.name : `${p.name} ${v.label}`, slug: v.showdownSlug, types: v.types, stats: v.stats, weightKg: v.weightKg,
    level, ability: set.ability, item: set.item, nature: set.nature, evs: set.evs, tera: set.tera, moves: set.moves.filter(Boolean)
  };
}

function toCalc(f: Fighter, db: BrainDb, opts: { boost?: number; side?: 'atk' | 'def'; burned?: boolean; tera?: boolean; hpPct?: number } = {}) {
  const [hp, atk, def, spa, spd, spe] = f.stats;
  const key = toId(f.slug);
  const name = speciesName.get(key) || speciesName.get(toId(f.name)) || 'Mew';
  const b = opts.boost || 0;
  const mon = new Pokemon(gen, name, {
    level: f.level,
    ability: db.abilities[f.ability]?.[3],
    // estas só valem depois de algo acontecer na luta; ligadas direto, inflariam o dano
    abilityOn: !/^(flashfire|stakeout|analytic|plus|minus|electromorphosis)$/.test(f.ability),
    boostedStat: /^(protosynthesis|quarkdrive)$/.test(f.ability) ? 'auto' : undefined,
    item: f.item || undefined,
    nature: f.nature,
    evs: { hp: f.evs[0], atk: f.evs[1], def: f.evs[2], spa: f.evs[3], spd: f.evs[4], spe: f.evs[5] },
    boosts: opts.side === 'def' ? { def: b, spd: b } : { atk: b, spa: b },
    status: opts.burned ? 'brn' : undefined,
    teraType: opts.tera && f.tera ? (title(f.tera) as never) : undefined,
    overrides: { baseStats: { hp, atk, def, spa, spd, spe }, types: f.types.map(title) as never, weightkg: f.weightKg } as never
  });
  if (opts.hpPct && opts.hpPct < 100) mon.originalCurHP = Math.max(1, Math.round((mon.maxHP() * opts.hpPct) / 100));
  return mon;
}

const koText = (min: number, max: number): [string, number] => {
  if (max <= 0) return ['não causa dano', 99];
  if (min >= 100) return ['derruba em 1 golpe', 1];
  if (max >= 100) return ['pode derrubar em 1', 1.5];
  const n = Math.ceil(100 / ((min + max) / 2));
  return [n > 8 ? 'quase não arranha' : `derruba em ${n}`, n];
};

/** % do HP do alvo que cada golpe tira (rolagem mínima e máxima). */
export function hitsOf(a: Fighter, d: Fighter, db: BrainDb, o: FieldOpts = {}): Hit[] {
  const atk = toCalc(a, db, { boost: o.atkBoost, burned: o.burned, tera: o.tera });
  const def = toCalc(d, db, { boost: o.defBoost, side: 'def', hpPct: o.defHpPct });
  const field = new Field({ weather: o.weather as never, terrain: o.terrain as never, defenderSide: { isReflect: o.reflect, isLightScreen: o.lightScreen } as never });
  const out: Hit[] = [];
  for (const id of a.moves) {
    const mv = db.moves[id];
    if (!mv || mv[2] === 'T') continue;
    try {
      const r = calculate(gen, atk, def, new Move(gen, mv[8] || mv[0], { isCrit: o.crit, ability: atk.ability, item: atk.item }), field);
      const [lo, hi] = r.range();
      const hp = o.defHpPct ? def.originalCurHP : def.maxHP();
      const min = Math.round((lo / hp) * 1000) / 10;
      const max = Math.round((hi / hp) * 1000) / 10;
      const [ko, hits] = koText(min, max);
      out.push({ move: id, min, max, ko, hits });
    } catch {
      /* golpe que a calculadora não conhece */
    }
  }
  return out.sort((x, y) => y.min + y.max - x.min - x.max);
}

export function speedOf(f: Fighter): number {
  const s = calcStat(5, f.stats[5], 31, f.evs[5], f.level, f.nature);
  return Math.floor(s * (f.item === 'Choice Scarf' ? 1.5 : 1));
}

/** Duelo 1×1: quem bate mais forte, quem age primeiro e uma nota de 0 (péssimo) a 100 (domina). */
export function duel(me: Fighter, foe: Fighter, db: BrainDb): Matchup {
  const mine = hitsOf(me, foe, db)[0] || null;
  const theirs = hitsOf(foe, me, db)[0] || null;
  const a = speedOf(me);
  const b = speedOf(foe);
  const faster = a === b ? null : a > b;
  const avg = (h: Hit | null) => (h ? Math.max(1, (h.min + h.max) / 2) : 1);
  const myTurns = Math.ceil(100 / avg(mine));
  const foeTurns = Math.ceil(100 / avg(theirs));
  const prio = mine ? (db.moves[mine.move]?.[6] || 0) > 0 : false;
  const win = myTurns < foeTurns || (myTurns === foeTurns && (faster || prio));
  const raw = 50 + Math.max(-4, Math.min(4, foeTurns - myTurns)) * 9 + (faster ? 6 : faster === false ? -6 : 0) + Math.min(avg(mine), 120) * 0.12 - Math.min(avg(theirs), 120) * 0.12;
  const score = Math.round(Math.max(1, Math.min(99, win ? Math.max(raw, 52) : Math.min(raw, 48))));
  const verdict = score >= 75 ? 'Ótimo contra ele' : score >= 55 ? 'Leva vantagem' : score >= 40 ? 'Briga parelha' : 'Evite';
  return { mine, theirs, faster, score, verdict };
}
