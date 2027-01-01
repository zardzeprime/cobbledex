import { loadPokemonDetail } from '../data/dataStore';
import { ALL_TYPES, computeDefenseMatchups, getAttackMultiplier } from '../data/typesChart';
import type { DexIndexItem, PokemonType } from '../types/pokemon';
import { TIER_SCORE, getBuilds, tierOf, variantOf, type BrainDb, type Build } from './builds';
import { duel, makeFighter, type Fighter } from './battle';

export interface Pick { pokemonId: number; form: string; /** força uma habilidade (ex.: times de clima) */ ability?: string }
export interface Member { pick: Pick; fighter: Fighter; build: Build; power: number; vs: number[] }
export interface TeamPlan { members: Member[]; score: number; covered: number; total: number; notes: string[]; weakTo: PokemonType[] }

/** Ameaças comuns usadas como régua: um bom time precisa ter resposta para cada uma. */
export const THREATS = [
  'garchomp', 'dragonite', 'tyranitar', 'gengar', 'scizor', 'volcarona', 'greninja', 'metagross', 'gyarados', 'salamence', 'excadrill', 'hydreigon',
  'dragapult', 'kingambit', 'gholdengo', 'corviknight', 'toxapex', 'ferrothorn', 'blissey', 'clefable', 'azumarill', 'togekiss', 'lucario', 'weavile',
  'alakazam', 'mamoswine', 'rotomwash', 'swampert', 'blaziken', 'mimikyu'
];

const tick = () => new Promise<void>((r) => setTimeout(r, 0));

export async function memberFor(pick: Pick, db: BrainDb, level = 50, levelCap?: number): Promise<Omit<Member, 'vs'> | null> {
  const p = await loadPokemonDetail(pick.pokemonId);
  if (!p) return null;
  const v = variantOf(p, pick.form);
  const builds = getBuilds(p, v, db, { levelCap });
  let build = builds[0];
  if (!build) return null;
  if (pick.ability && v.abilities.some((a) => a.id === pick.ability)) build = builds.find((b) => b.ability === pick.ability) || { ...build, ability: pick.ability };
  const tier = TIER_SCORE[tierOf(v.showdownSlug, db)] ?? 30 + Math.max(0, v.bst - 400) / 6;
  return { pick, build, fighter: makeFighter(p, v, build, level), power: tier * 0.6 + Math.min(100, (v.bst - 250) / 4.2) * 0.4 };
}

let panel: Promise<Fighter[]> | null = null;
export function threatPanel(dex: DexIndexItem[], db: BrainDb): Promise<Fighter[]> {
  panel ??= (async () => {
    const bySlug = new Map(dex.map((p) => [p.slug.replace(/-/g, ''), p]));
    const out: Fighter[] = [];
    // ordenado por geração para não recarregar os blocos de dados
    const ids = THREATS.map((s) => bySlug.get(s)?.id ?? (s === 'rotomwash' ? bySlug.get('rotom')?.id : undefined)).filter((x): x is number => !!x).sort((a, b) => a - b);
    for (const id of ids) {
      const m = await memberFor({ pokemonId: id, form: id === 479 ? 'wash' : 'base' }, db);
      if (m) out.push(m.fighter);
    }
    return out;
  })();
  return panel;
}

const isMega = (m: { fighter: Fighter }) => /-(mega|primal)/.test(m.fighter.slug);

function teamScore(team: Member[], n: number): number {
  if (!team.length) return 0;
  let s = team.reduce((a, m) => a + m.power, 0) * 0.55;
  for (let i = 0; i < n; i++) {
    const v = team.map((m) => m.vs[i]).sort((a, b) => b - a);
    s += Math.min(85, v[0]) * 0.22 + Math.min(75, v[1] || 0) * 0.1;
    if (v[0] < 50) s -= 7;
  }
  for (const t of ALL_TYPES) {
    let weak = 0, res = 0;
    for (const m of team) {
      const x = computeDefenseMatchups(m.fighter.types, m.fighter.ability).multipliers[t];
      if (x > 1) weak++; else if (x < 1) res++;
    }
    if (weak > res) s -= (weak - res) * 6;
    if (weak >= 3) s -= (weak - 2) * 10;
  }
  const cat = (m: Member) => (m.fighter.evs[1] > m.fighter.evs[3] ? 'P' : m.fighter.evs[3] > m.fighter.evs[1] ? 'S' : 'D');
  const cats = new Set(team.map(cat));
  s += cats.size * 8;
  if (team.some((m) => m.build.moves.some((x) => ['stealthrock', 'spikes', 'stickyweb'].includes(x)))) s += 10;
  const primary = new Set(team.map((m) => m.fighter.types[0]));
  s -= (team.length - primary.size) * 8;
  return s;
}

/** Monta o melhor time possível a partir de um conjunto de Pokémon (sua Box ou a dex inteira). */
export async function buildTeam(
  pool: Pick[], locked: Pick[], dex: DexIndexItem[], db: BrainDb,
  opts: { levelCap?: number; onProgress?: (pct: number) => void; cancelled?: () => boolean } = {}
): Promise<TeamPlan> {
  const foes = await threatPanel(dex, db);
  const key = (p: Pick) => `${p.pokemonId}:${p.form}`;
  const lockedKeys = new Set(locked.map(key));
  const all = [...locked, ...pool.filter((p) => !lockedKeys.has(key(p)))].filter((p, i, a) => a.findIndex((q) => key(q) === key(p)) === i);
  const order = [...all].sort((a, b) => a.pokemonId - b.pokemonId);
  const cand: Member[] = [];
  let last = performance.now();
  for (let i = 0; i < order.length; i++) {
    const m = await memberFor(order[i], db, 50, opts.levelCap);
    if (m) cand.push({ ...m, vs: foes.map((f) => duel(m.fighter, f, db).score) });
    if (performance.now() - last > 40) {
      opts.onProgress?.(Math.round(((i + 1) / order.length) * 100));
      await tick();
      last = performance.now();
      if (opts.cancelled?.()) break;
    }
  }
  const team = cand.filter((c) => lockedKeys.has(key(c.pick))).slice(0, 6);
  const fixed = team.length;
  const ok = (m: Member, t: Member[]) => !t.some((x) => x.pick.pokemonId === m.pick.pokemonId) && !(isMega(m) && t.some(isMega));
  const size = Math.min(6, new Set(cand.map((c) => c.pick.pokemonId)).size);
  while (team.length < size) {
    let best: Member | null = null, bs = -1e9;
    for (const c of cand) {
      if (!ok(c, team)) continue;
      const s = teamScore([...team, c], foes.length);
      if (s > bs) { bs = s; best = c; }
    }
    if (!best) break;
    team.push(best);
  }
  for (let round = 0; round < 3; round++) {
    let changed = false;
    for (let i = fixed; i < team.length; i++) {
      const rest = team.filter((_, j) => j !== i);
      let bs = teamScore(team, foes.length);
      for (const c of cand) {
        if (!ok(c, rest)) continue;
        const s = teamScore([...rest, c], foes.length);
        if (s > bs + 0.5) { bs = s; team[i] = c; changed = true; }
      }
    }
    await tick();
    if (!changed) break;
  }
  return summarize(team, foes);
}

export function summarize(team: Member[], foes: Fighter[]): TeamPlan {
  const best = foes.map((_, i) => Math.max(0, ...team.map((m) => m.vs[i])));
  const covered = best.filter((x) => x >= 55).length;
  const weakTo = ALL_TYPES.filter((t) => {
    const x = team.map((m) => computeDefenseMatchups(m.fighter.types, m.fighter.ability).multipliers[t]);
    return x.filter((n) => n > 1).length >= 2 && x.filter((n) => n > 1).length > x.filter((n) => n < 1).length;
  });
  const notes: string[] = [];
  const open = foes.filter((_, i) => best[i] < 50).map((f) => f.name);
  if (open.length) notes.push(`Cuidado com ${open.slice(0, 4).join(', ')}: ninguém do time ganha deles no mano a mano.`);
  if (!team.some((m) => m.build.moves.includes('stealthrock'))) notes.push('Ninguém leva Stealth Rock. Se alguém aprender, vale o slot.');
  return { members: team, score: Math.round((covered / Math.max(1, foes.length)) * 100), covered, total: foes.length, notes, weakTo };
}

/** Candidatos finais da dex para quando a pessoa não quer se limitar à Box. */
export function dexPool(dex: DexIndexItem[], db: BrainDb, opts: { legendaries: boolean; type?: PokemonType; limit?: number }): Pick[] {
  return dex
    .filter((p) => p.isFinalStage !== false && (opts.legendaries || !(p.isLegendary || p.isSubLegendary || p.isMythical || p.isUltraBeast || p.isParadox)) && (!opts.type || p.types.includes(opts.type)))
    .map((p) => ({ p, s: (TIER_SCORE[tierOf(p.slug, db)] ?? 30) + p.bst / 20 }))
    .sort((a, b) => b.s - a.s).slice(0, opts.limit ?? 70)
    .map(({ p }) => ({ pokemonId: p.id, form: 'base' }));
}

export interface Counter { pick: Pick; name: string; slug: string; build: Build; score: number; fighter: Fighter; move: string; min: number; max: number; ko: string; takes: number; faster: boolean | null }

/** Melhores respostas contra um alvo, dentro de um conjunto. */
export async function findCounters(target: Fighter, pool: Pick[], db: BrainDb, opts: { limit?: number; level?: number; levelCap?: number } = {}): Promise<Counter[]> {
  const out: Counter[] = [];
  let last = performance.now();
  for (const pick of [...pool].sort((a, b) => a.pokemonId - b.pokemonId)) {
    const m = await memberFor(pick, db, opts.level ?? target.level, opts.levelCap);
    if (!m) continue;
    const d = duel(m.fighter, target, db);
    out.push({
      pick, name: m.fighter.name, slug: m.fighter.slug, build: m.build, fighter: m.fighter, score: d.score, move: d.mine?.move || '', min: d.mine?.min || 0, max: d.mine?.max || 0,
      ko: d.mine?.ko || '', takes: d.theirs?.max || 0, faster: d.faster
    });
    if (performance.now() - last > 40) { await tick(); last = performance.now(); }
  }
  return out.sort((a, b) => b.score - a.score || b.max - a.max).slice(0, opts.limit ?? 6);
}

/** Corte rápido por tipagem para não simular 1.025 duelos. */
export function prefilterVs(types: PokemonType[], pool: DexIndexItem[], db: BrainDb, limit = 70): Pick[] {
  return pool
    .filter((p) => p.isFinalStage !== false)
    .map((p) => {
      const off = Math.max(...p.types.map((t) => getAttackMultiplier(t, types)));
      const def = Math.max(...types.map((t) => getAttackMultiplier(t, p.types)));
      return { p, s: off * 22 - def * 20 + (TIER_SCORE[tierOf(p.slug, db)] ?? 30) * 0.5 + p.bst / 20 };
    })
    .sort((a, b) => b.s - a.s).slice(0, limit).map(({ p }) => ({ pokemonId: p.id, form: 'base' }));
}
