import { loadPokemonDetail } from '../data/dataStore';
import { ALL_TYPES, computeDefenseMatchups, getAttackMultiplier } from '../data/typesChart';
import type { DexIndexItem, PokemonType } from '../types/pokemon';
import { TIER_SCORE, getBuilds, tierOf, variantOf, type BrainDb, type Build } from './builds';
import { buildVariantsList } from '../utils/variantHelpers';
import type { Rule } from './formats';
import { combosOf, pairScore, readTeam, type TeamRead } from './synergy';
import { duel, makeFighter, type Fighter } from './battle';

export interface Pick { pokemonId: number; form: string; /** força uma habilidade (ex.: times de clima) */ ability?: string; /** set já escolhido pela pessoa: não é trocado */ set?: Build; /** notas já calculadas contra o painel de ameaças */ vs?: number[] }
export interface Member { pick: Pick; fighter: Fighter; build: Build; power: number; vs: number[] }
export interface TeamPlan { members: Member[]; score: number; covered: number; total: number; notes: string[]; weakTo: PokemonType[]; read: TeamRead }

/** Ameaças comuns usadas como régua: um bom time precisa ter resposta para cada uma. */
export const THREATS = [
  'garchomp', 'dragonite', 'tyranitar', 'gengar', 'scizor', 'volcarona', 'greninja', 'metagross', 'gyarados', 'salamence', 'excadrill', 'hydreigon',
  'dragapult', 'kingambit', 'gholdengo', 'corviknight', 'toxapex', 'ferrothorn', 'blissey', 'clefable', 'azumarill', 'togekiss', 'lucario', 'weavile',
  'alakazam', 'mamoswine', 'rotomwash', 'swampert', 'blaziken', 'mimikyu'
];

const tick = () => new Promise<void>((r) => setTimeout(r, 0));

export async function memberFor(pick: Pick, db: BrainDb, level = 50, levelCap?: number, nth = 0, rule?: Rule): Promise<Omit<Member, 'vs'> | null> {
  const p = await loadPokemonDetail(pick.pokemonId);
  if (!p) return null;
  const v = variantOf(p, pick.form);
  const builds = getBuilds(p, v, db, { levelCap, rule });
  let build: Build | undefined = pick.set || builds[nth];
  if (!build) return null;
  if (!pick.set && pick.ability && v.abilities.some((a) => a.id === pick.ability)) build = builds.find((b) => b.ability === pick.ability) || { ...build, ability: pick.ability };
  // dentro de um formato, o que pesa é o quanto ele é usado ali
  const r = rule?.rank(v.showdownSlug);
  const tier = rule ? (r !== undefined ? Math.max(50, 96 - r * 0.9) : 30) : TIER_SCORE[tierOf(v.showdownSlug, db)] ?? 30 + Math.max(0, v.bst - 400) / 6;
  return { pick, build, fighter: makeFighter(p, v, build, level), power: tier * (rule ? 1.1 : 0.6) + Math.min(100, (v.bst - 250) / 4.2) * 0.4 };
}

let panel: Promise<Fighter[]> | null = null;
const panels = new Map<string, Promise<Fighter[]>>();
/** As 30 ameaças da régua; num formato, as 30 mais usadas nele. */
export function threatPanel(dex: DexIndexItem[], db: BrainDb, rule?: Rule): Promise<Fighter[]> {
  if (rule) {
    if (!panels.has(rule.key)) panels.set(rule.key, (async () => {
      const out: Fighter[] = [];
      for (const k of rule.common(30).sort((a, b) => a.pokemonId - b.pokemonId)) { const m = await memberFor(k, db, 50, undefined, 0, rule); if (m) out.push(m.fighter); }
      return out;
    })());
    return panels.get(rule.key)!;
  }
  panel ??= (async () => {
    const bySlug = new Map(dex.map((p) => [p.slug.replace(/-/g, ''), p]));
    const out: Fighter[] = [];
    // ordenado por geração para não recarregar os blocos de dados
    const ids = THREATS.map((s) => bySlug.get(s)?.id ?? (s === 'rotomwash' ? bySlug.get('rotom')?.id : undefined)).filter((x): x is number => !!x).sort((a, b) => a - b);
    for (const id of ids) {
      const m = await memberFor({ pokemonId: id, form: id === 479 ? 'wash' : 'base' }, db);
      if (m) out.push(m.fighter);
    }
    // jogos sem parte dessas ameaças: completa com os mais fortes de lá
    for (const k of out.length < 30 ? dexPool(dex, db, { legendaries: false, limit: 60 }) : []) {
      if (out.length >= 30) break;
      const m = out.some((f) => f.id === k.pokemonId) ? null : await memberFor(k, db);
      if (m) out.push(m.fighter);
    }
    return out;
  })();
  return panel;
}

const isMega = (m: { fighter: Fighter }) => /-(mega|primal)/.test(m.fighter.slug);

function teamScore(team: Member[], n: number, db: BrainDb, mono?: PokemonType): number {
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
  let syn = 0;
  for (let i = 0; i < team.length; i++) for (let j = i + 1; j < team.length; j++) syn += pairScore(team[i].fighter, team[j].fighter, db);
  s += Math.min(90, syn * 0.8);
  if (team.some((m) => m.build.moves.some((x) => ['defog', 'rapidspin', 'mortalspin', 'tidyup'].includes(x)) || m.fighter.ability === 'magicbounce')) s += 6;
  const choice = team.map((m) => m.build.item).filter((x) => x.startsWith('Choice'));
  s -= (choice.length - new Set(choice).size) * 14 + Math.max(0, choice.length - 2) * 8;
  // no monotype, o que varia é o outro tipo
  const primary = new Set(team.map((m) => (mono ? m.fighter.types.find((t) => t !== mono) || mono : m.fighter.types[0])));
  s -= (team.length - primary.size) * 8;
  return s;
}

/** Monta o melhor time possível a partir de um conjunto de Pokémon (sua Box ou a dex inteira). */
export async function buildTeam(
  pool: Pick[], locked: Pick[], dex: DexIndexItem[], db: BrainDb,
  opts: { levelCap?: number; mono?: PokemonType; rule?: Rule; onProgress?: (pct: number) => void; cancelled?: () => boolean } = {}
): Promise<TeamPlan> {
  const foes = await threatPanel(dex, db, opts.rule);
  const key = (p: Pick) => `${p.pokemonId}:${p.form}`;
  const lockedKeys = new Set(locked.map(key));
  const all = [...locked, ...pool.filter((p) => !lockedKeys.has(key(p)))].filter((p, i, a) => a.findIndex((q) => key(q) === key(p)) === i);
  const order = [...all].sort((a, b) => a.pokemonId - b.pokemonId);
  const cand: Member[] = [];
  let last = performance.now();
  for (let i = 0; i < order.length; i++) {
    // duas builds por Pokémon: a segunda às vezes combina melhor com o resto
    for (const nth of order[i].set || order[i].ability || order.length > 80 ? [0] : [0, 1]) {
      const m = await memberFor(order[i], db, 50, opts.levelCap, nth, opts.rule);
      if (m && (!opts.mono || order[i].set || m.fighter.types.includes(opts.mono))) cand.push({ ...m, vs: order[i].vs || foes.map((f) => duel(m.fighter, f, db).score) });
    }
    if (performance.now() - last > 40) {
      opts.onProgress?.(Math.round(((i + 1) / order.length) * 100));
      await tick();
      last = performance.now();
      if (opts.cancelled?.()) break;
    }
  }
  const team = cand.filter((c, i) => lockedKeys.has(key(c.pick)) && cand.findIndex((x) => key(x.pick) === key(c.pick)) === i).slice(0, 6);
  const fixed = team.length;
  const ok = (m: Member, t: Member[]) => !t.some((x) => x.pick.pokemonId === m.pick.pokemonId) && !(isMega(m) && t.some(isMega));
  const size = Math.min(6, new Set(cand.map((c) => c.pick.pokemonId)).size);
  while (team.length < size) {
    let best: Member | null = null, bs = -1e9;
    for (const c of cand) {
      if (!ok(c, team)) continue;
      const s = teamScore([...team, c], foes.length, db, opts.mono);
      if (s > bs) { bs = s; best = c; }
    }
    if (!best) break;
    team.push(best);
  }
  for (let round = 0; round < 3; round++) {
    let changed = false;
    for (let i = fixed; i < team.length; i++) {
      const rest = team.filter((_, j) => j !== i);
      let bs = teamScore(team, foes.length, db, opts.mono);
      for (const c of cand) {
        if (!ok(c, rest)) continue;
        const s = teamScore([...rest, c], foes.length, db, opts.mono);
        if (s > bs + 0.5) { bs = s; team[i] = c; changed = true; }
      }
    }
    await tick();
    if (!changed) break;
  }
  return summarize(team, foes, db);
}

export function summarize(team: Member[], foes: Fighter[], db: BrainDb): TeamPlan {
  const read = readTeam(team.map((m) => m.fighter), db);
  const best = foes.map((_, i) => Math.max(0, ...team.map((m) => m.vs[i])));
  const covered = best.filter((x) => x >= 55).length;
  const weakTo = ALL_TYPES.filter((t) => {
    const x = team.map((m) => computeDefenseMatchups(m.fighter.types, m.fighter.ability).multipliers[t]);
    return x.filter((n) => n > 1).length >= 2 && x.filter((n) => n > 1).length > x.filter((n) => n < 1).length;
  });
  const notes: string[] = [];
  const open = foes.filter((_, i) => best[i] < 50).map((f) => f.name);
  if (open.length) notes.push(`Cuidado com ${open.slice(0, 4).join(', ')}: ninguém do time vence no mano a mano.`);
  notes.push(...read.missing);
  return { members: team, score: Math.round((covered / Math.max(1, foes.length)) * 100), covered, total: foes.length, notes, weakTo, read };
}

/** Candidatos finais da dex para quando a pessoa não quer se limitar à Box. */
export function dexPool(dex: DexIndexItem[], db: BrainDb, opts: { legendaries: boolean; type?: PokemonType; limit?: number }): Pick[] {
  return dex
    .filter((p) => p.isFinalStage !== false && (opts.legendaries || !(p.isLegendary || p.isSubLegendary || p.isMythical || p.isUltraBeast || p.isParadox)) && (!opts.type || p.types.includes(opts.type)))
    .map((p) => ({ p, s: (TIER_SCORE[tierOf(p.slug, db)] ?? 30) + p.bst / 20 }))
    .sort((a, b) => b.s - a.s).slice(0, opts.limit ?? 70)
    .map(({ p }) => ({ pokemonId: p.id, form: 'base' }));
}

/** Todas as formas finais de um tipo, com regionais e Megas: o que vale num monotype. */
export async function monoPool(type: PokemonType, dex: DexIndexItem[], db: BrainDb, opts: { legendaries: boolean; limit?: number }): Promise<Pick[]> {
  const out: { k: Pick; s: number }[] = [];
  for (const p of dex) {
    if (!(p.allTypes || p.types).includes(type) || p.isFinalStage === false || (!opts.legendaries && (p.isLegendary || p.isSubLegendary || p.isMythical || p.isUltraBeast || p.isParadox))) continue;
    const d = await loadPokemonDetail(p.id);
    if (!d) continue;
    let same = '';
    for (const v of buildVariantsList(d)) {
      if (!v.types.includes(type) || v.category === 'gmax' || /bias$|totem$/.test(v.showdownSlug)) continue;
      const sig = v.types.join() + v.stats.join();
      if (sig === same) continue; // só muda a aparência
      same = sig;
      out.push({ k: { pokemonId: p.id, form: v.key }, s: (TIER_SCORE[tierOf(v.showdownSlug, db)] ?? 30) + v.bst / 20 });
    }
  }
  return out.sort((a, b) => b.s - a.s).slice(0, opts.limit ?? 60).map((x) => x.k);
}

export interface Partner { pick: Pick; fighter: Fighter; build: Build; score: number; why: string[] }
/** Quem combina com um time já começado, e por quê. */
export async function findPartners(base: Fighter[], pool: Pick[], db: BrainDb, opts: { limit?: number; levelCap?: number } = {}): Promise<Partner[]> {
  const ids = new Set(base.map((f) => f.id)), out: Partner[] = [];
  let last = performance.now();
  for (const pick of [...pool].sort((a, b) => a.pokemonId - b.pokemonId)) {
    if (ids.has(pick.pokemonId)) continue;
    let best: Partner | null = null;
    for (const nth of [0, 1]) {
      const m = await memberFor(pick, db, 50, opts.levelCap, nth);
      if (!m) continue;
      const score = base.reduce((s, f) => s + pairScore(f, m.fighter, db), 0) / base.length * 4 + m.power * 0.5;
      if (!best || score > best.score) best = { pick, fighter: m.fighter, build: m.build, score, why: [] };
    }
    if (best) out.push(best);
    if (performance.now() - last > 40) { await tick(); last = performance.now(); }
  }
  const top = out.sort((a, b) => b.score - a.score).filter((p, i, l) => l.findIndex((x) => x.pick.pokemonId === p.pick.pokemonId) === i).slice(0, opts.limit ?? 6);
  for (const p of top) {
    const all = combosOf([...base, p.fighter], db).filter((c) => c.a === base.length || c.b === base.length);
    p.why = all.slice(0, 2).map((c) => c.text);
  }
  return top;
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
