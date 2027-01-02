import type { Rule } from './formats';
import { game, itemExists } from '../data/game';
import { loadPokemonDetail } from '../data/dataStore';
import type { ActiveVariant, DexIndexItem, PokemonDetail, PokemonType } from '../types/pokemon';
import { BAD, STAT_LABELS, TIER_SCORE, bestAbility, getBuilds, reachable, tierOf, variantOf, type BrainDb, type Build, type Six } from './builds';
import { hitsOf, makeFighter, speedOf, type FieldOpts, type Fighter, type Hit } from './battle';
import { ENV_ABILITY, ENV_MOVE, ENV_NAME, USE_ABILITY, USE_MOVE, type Env } from './synergy';
import { buildTeam, threatPanel, type Pick, type TeamPlan } from './team';

/*
 * Plano de jogo: escolhe quem carrega o time e mede, com cálculo de dano contra o painel
 * de ameaças, quanto cada ajuda (campo, Speed, boost, barreiras) muda o resultado.
 */

type Kind = 'P' | 'S';
type SpeedMode = 'room' | 'web' | 'tailwind';
/** golpe de preparação -> [o que aumenta, estágios de ataque, estágios de Speed] */
const SETUPS: Record<string, [Kind | 'B', number, number]> = {
  shellsmash: ['B', 2, 2], quiverdance: ['S', 1, 1], tailglow: ['S', 3, 0], nastyplot: ['S', 2, 0], calmmind: ['S', 1, 0], takeheart: ['S', 1, 0],
  dragondance: ['P', 1, 1], victorydance: ['P', 1, 1], shiftgear: ['P', 1, 2], swordsdance: ['P', 2, 0], bulkup: ['P', 1, 0], coil: ['P', 1, 0], tidyup: ['P', 1, 1],
  agility: ['B', 0, 2], rockpolish: ['B', 0, 2], autotomize: ['B', 0, 2]
};
// carregam um turno: sem Power Herb, o rival troca ou se protege
const CHARGE = /^(meteorbeam|electroshot|geomancy)$/;
const ENV_TYPE: Partial<Record<Env, PokemonType>> = { sun: 'fire', rain: 'water', psychic: 'psychic', electric: 'electric', grassy: 'grass' };
const TERRAIN = new Set<Env>(['psychic', 'electric', 'grassy', 'misty']);
const CALC_WEATHER: Partial<Record<Env, string>> = { sun: 'Sun', rain: 'Rain', sand: 'Sand', snow: game.gen < 9 ? 'Hail' : 'Snow' };
const SPEED_ENV: Record<string, Env> = { chlorophyll: 'sun', swiftswim: 'rain', sandrush: 'sand', slushrush: 'snow', surgesurfer: 'electric' };
/** golpes que cobram um preço: cair o próprio ataque atrapalha mais que cair a defesa */
const price = (m: string) => (/^(leafstorm|overheat|dracometeor|psychoboost|superpower|fleurcannon|makeitrain)$/.test(m) ? 0.68 : /^(closecombat|armorcannon|headlongrush|vcreate|hammerarm|icehammer|woodhammer|flareblitz|bravebird|wavecrash|doubleedge|outrage)$/.test(m) ? 0.9 : 1);
const ROCK: Partial<Record<Env, string>> = { sun: 'Heat Rock', rain: 'Damp Rock', sand: 'Smooth Rock', snow: 'Icy Rock' };
const SPEED_NAME: Record<SpeedMode, [string, string]> = { room: ['trickroom', 'Trick Room'], web: ['stickyweb', 'Sticky Web'], tailwind: ['tailwind', 'Tailwind'] };

const tick = () => new Promise<void>((r) => setTimeout(r, 0));
const mname = (db: BrainDb, id: string) => db.moves[id]?.[8] || id;
const grounded = (f: Fighter) => !f.types.includes('flying') && f.ability !== 'levitate' && f.item !== 'Air Balloon';
const list = (x: string[]) => (x.length < 2 ? x.join('') : `${x.slice(0, -1).join(', ')} e ${x[x.length - 1]}`);
const fieldOf = (env?: Env): FieldOpts => (!env || env === 'room' ? {} : TERRAIN.has(env) ? { terrain: env[0].toUpperCase() + env.slice(1) } : { weather: CALC_WEATHER[env] });

/** Tudo que está a favor do carregador num dado momento. */
interface Power { env?: Env; setup?: string; speed?: SpeedMode; screens?: boolean }
interface Versus { foe: Fighter; move: string; min: number; max: number; takes: number; faster: boolean; win: boolean }
interface Result { ohko: number; wins: number; per: Versus[] }

function attack(f: Fighter, foe: Fighter, db: BrainDb, pw: Power): Hit | undefined {
  const s = pw.setup ? SETUPS[pw.setup] : undefined, o = fieldOf(pw.env);
  if (!s?.[1]) return hitsOf(f, foe, db, o)[0];
  // o boost só vale para golpes da categoria certa
  const up = f.moves.filter((m) => s[0] === 'B' || db.moves[m]?.[2] === s[0]), rest = f.moves.filter((m) => !up.includes(m));
  return [hitsOf({ ...f, moves: up }, foe, db, { ...o, atkBoost: s[1] })[0], hitsOf({ ...f, moves: rest }, foe, db, o)[0]].filter(Boolean).sort((a, b) => b.min - a.min)[0];
}

function speeds(f: Fighter, foe: Fighter, pw: Power): boolean {
  let a = speedOf(f), b = speedOf(foe);
  const st = pw.setup ? SETUPS[pw.setup][2] : 0;
  a *= 1 + st / 2;
  if (pw.env && SPEED_ENV[f.ability] === pw.env) a *= 2;
  if (pw.speed === 'tailwind') a *= 2;
  if (pw.speed === 'web' && grounded(foe) && foe.item !== 'Heavy-Duty Boots') b *= 2 / 3;
  return pw.speed === 'room' ? a < b : a > b;
}

/** Duelo contra cada ameaça, com o dano mínimo de quem ataca e o máximo de quem defende. */
function measure(f: Fighter, foes: Fighter[], db: BrainDb, pw: Power): Result {
  const per = foes.map((foe): Versus => {
    const h = attack(f, foe, db, pw);
    // no Psychic Terrain, golpe de prioridade não acerta quem está no chão
    const moves = pw.env === 'psychic' && grounded(f) ? foe.moves.filter((m) => (db.moves[m]?.[6] || 0) <= 0) : foe.moves;
    const t = hitsOf({ ...foe, moves }, f, db, { ...fieldOf(pw.env), reflect: pw.screens, lightScreen: pw.screens })[0];
    const min = h?.min || 0, takes = t?.max || 0;
    return { foe, move: h?.move || '', min, max: h?.max || 0, takes, faster: speeds(f, foe, pw), win: false };
  });
  return settle(per);
}
/** Fecha a conta: vence quem precisa de menos turnos; no empate, quem age primeiro. */
function settle(per: Versus[]): Result {
  for (const x of per) {
    const mine = x.min > 0 ? Math.ceil(100 / x.min) : 99, theirs = x.takes > 0 ? Math.ceil(100 / x.takes) : 99;
    x.win = mine < theirs || (mine === theirs && x.faster && mine < 99);
  }
  return { ohko: per.filter((x) => x.min >= 100).length, wins: per.filter((x) => x.win).length, per };
}

/* ---------- análise de um time pronto ---------- */

export interface Stage { label: string; by: string; ohko: number; wins: number }
export interface CalcLine { foe: Fighter; before: string; after: string; text: string }
export interface GamePlan {
  carry: number;
  total: number;
  stages: Stage[];
  turns: number;
  steps: string[];
  calcs: CalcLine[];
  /** a última etapa são as barreiras, que acabam sozinhas */
  screens: boolean;
  /** ameaças que o carregador não vence sem as barreiras, e quem do time resolve */
  stops: { foe: Fighter; why: string; answer: string }[];
  coverage: { ohko: number; twoHko: number; walls: string[]; unsafe: string[] };
  speed: { f: Fighter; value: number; beats: number }[];
}

const pct = (a: number, b: number) => `${Math.round(a)}–${Math.round(b)}%`;
function calcText(f: Fighter, v: Versus, pw: Power, db: BrainDb): string {
  const cat = db.moves[v.move]?.[2], ev = cat === 'P' ? 1 : 3, s = pw.setup ? SETUPS[pw.setup] : undefined;
  const plus = s && s[1] && (s[0] === 'B' || s[0] === cat) ? `+${s[1]} ` : '';
  const d = cat === 'P' ? 2 : 4, foe = v.foe;
  return `${plus}${f.evs[ev]} ${STAT_LABELS[ev]} ${f.item && !/-(mega|primal)/.test(f.slug) ? `${f.item} ` : ''}${f.name} ${mname(db, v.move)}${pw.env && (ENV_TYPE[pw.env] === db.moves[v.move]?.[1] || (USE_MOVE[v.move] || []).some((u) => u[0] === pw.env)) ? ` em ${ENV_NAME[pw.env]}` : ''} vs. ${foe.evs[0]} HP / ${foe.evs[d]} ${STAT_LABELS[d]} ${foe.name}: ${pct(v.min, v.max)}`;
}

/** Quem do time liga o quê. Habilidade não gasta turno; golpe gasta. */
function helpers(team: Fighter[], i: number) {
  const env: { env: Env; who: number; via: string; free: boolean }[] = [];
  team.forEach((f, k) => {
    if (ENV_ABILITY[f.ability]) env.push({ env: ENV_ABILITY[f.ability], who: k, via: f.ability, free: true });
    for (const m of f.moves) if (ENV_MOVE[m] && ENV_MOVE[m] !== 'room') env.push({ env: ENV_MOVE[m], who: k, via: m, free: false });
  });
  env.sort((a, b) => Number(b.free) - Number(a.free) || Number(a.who === i) - Number(b.who === i));
  const find = (m: string) => team.findIndex((f, k) => k !== i && f.moves.includes(m));
  const speed = (Object.keys(SPEED_NAME) as SpeedMode[]).map((s) => ({ s, who: find(SPEED_NAME[s][0]) })).filter((x) => x.who >= 0);
  const veil = find('auroraveil');
  const both = team.findIndex((f, k) => k !== i && f.moves.includes('reflect') && f.moves.includes('lightscreen'));
  return { env, speed, veil, both };
}

export function analyzePlan(team: Fighter[], foes: Fighter[], db: BrainDb, forced?: number): GamePlan | null {
  const dmg = (f: Fighter) => f.moves.filter((m) => db.moves[m] && db.moves[m][2] !== 'T').length;
  let best: { i: number; pw: Power; env?: ReturnType<typeof helpers>['env'][number]; speed?: number; screens: number; res: Result; score: number; turns: number } | null = null;
  const only = forced !== undefined && team[forced] ? [forced] : team.map((_, i) => i).filter((i) => dmg(team[i]) >= 2);
  for (const i of only) {
    const f = team[i], h = helpers(team, i);
    const setup = f.moves.filter((m) => SETUPS[m]).sort((a, b) => SETUPS[b][1] + SETUPS[b][2] - SETUPS[a][1] - SETUPS[a][2])[0];
    const envs = [undefined, ...h.env.filter((e, k, l) => l.findIndex((x) => x.env === e.env) === k && (ENV_TYPE[e.env] && f.moves.some((m) => db.moves[m]?.[1] === ENV_TYPE[e.env] && db.moves[m][2] !== 'T') || (USE_ABILITY[f.ability] || []).some((u) => u[0] === e.env) || f.moves.some((m) => (USE_MOVE[m] || []).some((u) => u[0] === e.env))))];
    for (const e of envs) for (const sp of [undefined, ...h.speed]) {
      const veil = h.veil >= 0 && e?.env === 'snow', screens = veil ? h.veil : h.both;
      const pw: Power = { env: e?.env, setup, speed: sp?.s, screens: screens >= 0 };
      // as barreiras acabam em poucos turnos: a nota e os pontos fracos são medidos sem elas
      const res = measure(f, foes, db, { ...pw, screens: false });
      const turns = (e && !e.free ? 1 : 0) + (sp ? 1 : 0) + (setup ? 1 : 0) + (screens >= 0 ? (veil ? 1 : 2) : 0);
      const score = res.wins + res.ohko * 0.35 - turns * 0.9;
      if (!best || score > best.score) best = { i, pw, env: e, speed: sp?.who, screens, res, score, turns };
    }
  }
  if (!best) return null;
  const { i, pw, env, res } = best, f = team[i];
  const abil = (id: string) => db.abilities[id]?.[3] || id;
  const alone = measure(f, foes, db, {});
  const stages: Stage[] = [{ label: 'Sozinho', by: f.name, ohko: alone.ohko, wins: alone.wins }];
  const add = (label: string, by: string, p: Power) => { const r = measure(f, foes, db, p); stages.push({ label, by, ohko: r.ohko, wins: r.wins }); };
  const veil = best.screens >= 0 && team[best.screens].moves.includes('auroraveil') && pw.env === 'snow';
  const scrName = veil ? 'Aurora Veil' : 'Reflect e Light Screen';
  const acc: Power = {};
  if (env) { acc.env = env.env; add(env.free ? abil(env.via) : mname(db, env.via), team[env.who].name, { ...acc }); }
  if (pw.speed) { acc.speed = pw.speed; add(SPEED_NAME[pw.speed][1], team[best.speed!].name, { ...acc }); }
  if (pw.setup) { acc.setup = pw.setup; add(mname(db, pw.setup), f.name, { ...acc }); }
  if (pw.screens) { acc.screens = true; add(scrName, team[best.screens].name, { ...acc }); }

  /* passo a passo */
  const steps: string[] = [];
  const clay = best.screens >= 0 && team[best.screens].item === 'Light Clay';
  if (pw.speed === 'web') steps.push(`${team[best.speed!].name} abre com Sticky Web: quem entrar pelo chão perde 1/3 da Speed.`);
  if (pw.screens) steps.push(`${team[best.screens].name} levanta ${scrName}: cortam o dano pela metade por ${clay ? '8 turnos, com Light Clay' : '5 turnos'}.`);
  if (env && env.who !== i) {
    const long = ['Terrain Extender', ROCK[env.env]].includes(team[env.who].item);
    steps.push(`${team[env.who].name} liga ${ENV_NAME[env.env]} ${env.free ? 'só de entrar' : `com ${mname(db, env.via)}`}. Dura ${long ? `8 turnos com ${team[env.who].item}` : '5 turnos'}, então não demore.`);
  }
  if (pw.speed === 'room' || pw.speed === 'tailwind') steps.push(`${team[best.speed!].name} usa ${SPEED_NAME[pw.speed][1]} por último: dura só ${pw.speed === 'room' ? '5' : '4'} turnos.`);
  // quem age por último é quem abre espaço para o carregador
  const last = pw.speed && pw.speed !== 'web' ? best.speed! : env && env.who !== i ? env.who : pw.screens ? best.screens : best.speed ?? -1;
  const into = team.filter((_, k) => (last < 0 ? k !== i : k === last)).flatMap((x) => x.moves.filter((m) => /^(healingwish|memento|uturn|voltswitch|flipturn|partingshot|lunardance)$/.test(m) || (m === 'teleport' && game.gen >= 8)).map((m) => [x.name, mname(db, m)]))[0];
  steps.push(`${f.name} entra ${into ? `com a saída de ${into[0]} (${into[1]})` : last < 0 ? 'depois que alguém cair ou numa troca do rival' : `quando ${team[last].name} cair, ou numa troca`}${env?.who === i ? `, liga ${ENV_NAME[env.env]}` : ''}${pw.setup ? ` e usa ${mname(db, pw.setup)} uma vez` : ''}.`);
  const used = new Map<string, number>();
  for (const v of res.per) if (v.move) used.set(v.move, (used.get(v.move) || 0) + 1);
  const top = [...used].sort((a, b) => b[1] - a[1]);
  if (top[0]) steps.push(`${mname(db, top[0][0])} é o golpe principal: a melhor opção contra ${top[0][1]} das ${foes.length} ameaças${top[1] ? `. ${list(top.slice(1, 3).map((t) => mname(db, t[0])))} cobre${top.length > 2 ? 'm' : ''} quem resiste` : ''}.`);

  /* contas: onde o plano mais mudou o resultado */
  const calcs = res.per.map((v, k) => ({ v, b: alone.per[k] })).filter((x) => x.v.move && x.v.min > x.b.min + 5 && x.v.min >= 50)
    .sort((x, y) => Number(y.v.min >= 100 && y.b.min < 100) - Number(x.v.min >= 100 && x.b.min < 100) || y.v.min - y.b.min - (x.v.min - x.b.min)).slice(0, 5)
    .map(({ v, b }) => ({ foe: v.foe, before: pct(b.min, b.max), after: pct(v.min, v.max), text: calcText(f, v, pw, db) }));

  /* matriz do time inteiro contra as ameaças */
  const mine = team.map((m, k) => foes.map((foe, j) => (k === i ? { min: res.per[j].min, move: res.per[j].move } : hitsOf(m, foe, db)[0] || { min: 0, move: '' })));
  const takes = team.map((m) => foes.map((foe) => hitsOf(foe, m, db)[0]?.max || 0));
  const peak = foes.map((_, j) => Math.max(...mine.map((r) => r[j].min)));
  const stops = res.per.map((v, j) => ({ v, j })).filter((x) => !x.v.win).sort((a, b) => a.v.min - b.v.min).slice(0, 5).map(({ v, j }) => {
    const c = team.map((m, k) => {
      const my = mine[k][j].min, th = takes[k][j], a = my > 0 ? Math.ceil(100 / my) : 99, b = th > 0 ? Math.ceil(100 / th) : 99;
      return { m, k, ok: a < b || (a === b && speedOf(m) > speedOf(v.foe)), my };
    }).filter((x) => x.k !== i && x.ok).sort((a, b) => b.my - a.my)[0];
    return {
      foe: v.foe, why: v.min >= 50 || v.takes >= 100 ? `age ${v.faster ? 'depois, mas aguenta' : 'antes'} e tira até ${Math.round(v.takes)}%` : `só leva ${pct(v.min, v.max)}`,
      answer: c ? `${c.m.name} resolve com ${mname(db, mine[c.k][j].move)} (mínimo ${Math.round(c.my)}%)` : ''
    };
  });
  return {
    carry: i, total: foes.length, screens: !!pw.screens, stages, turns: best.turns, steps, calcs, stops,
    coverage: {
      ohko: peak.filter((x) => x >= 100).length, twoHko: peak.filter((x) => x >= 50).length,
      walls: foes.filter((_, j) => peak[j] < 50).map((x) => x.name),
      unsafe: foes.filter((_, j) => Math.min(...takes.map((r) => r[j])) > 50).map((x) => x.name)
    },
    speed: team.map((m) => ({ f: m, value: speedOf(m), beats: foes.filter((x) => speedOf(m) > speedOf(x)).length })).sort((a, b) => b.value - a.value)
  };
}

/* ---------- montar um time em volta de um carregador ---------- */

interface Scout { pick: Pick; p: PokemonDetail; v: ActiveVariant; learn: Set<string>; env: Map<Env, string>; off: number; tier: number }
export interface CarryChoice { pick: Pick; name: string; slug: string; wins: number }
export interface CarryPlan { plan: TeamPlan; carry: CarryChoice; others: CarryChoice[] }

const firstItem = (...names: string[]) => names.find((n) => n && itemExists(n)) || 'Leftovers';
const mkBuild = (b: Partial<Build> & Pick2): Build => ({ source: 'auto', itemAlt: [], itemWhy: '', tera: null, altMoves: [], plan: '', ...b });
type Pick2 = { title: string; ability: string; item: string; nature: string; evs: Six; moves: string[] };

/** Golpes de ataque que, juntos, tiram mais das ameaças nas condições dadas. */
function carrySet(s: Scout, foes: Fighter[], db: BrainDb, env: Env | undefined, setup: string | undefined, room: boolean): Build {
  const { v, p } = s, key = v.showdownSlug.toLowerCase().replace(/[^a-z0-9]/g, '');
  const own = (a?: string) => v.abilities.find((x) => x.id === a)?.id;
  const ability = own(v.abilities.find((a) => env && (ENV_ABILITY[a.id] === env || (USE_ABILITY[a.id] || []).some((u) => u[0] === env)))?.id) || getBuilds(p, v, db)[0]?.ability || bestAbility(v, db);
  const pure = ability === 'hugepower' || ability === 'purepower', atk = v.stats[1] * (pure ? 2 : 1), spa = v.stats[3];
  const k = setup && SETUPS[setup][0] !== 'B' ? (SETUPS[setup][0] as Kind) : atk >= spa ? 'P' : 'S';
  const good = (m: string) => (!BAD.has(m) && !CHARGE.test(m)) || (USE_MOVE[m] || []).some((u) => u[0] === env);
  const est = (m: string) => db.moves[m][3] * (v.types.includes(db.moves[m][1]) ? 1.5 : 1) * (ENV_TYPE[env!] === db.moves[m][1] ? 1.3 : 1) * ((USE_MOVE[m] || []).some((u) => u[0] === env) ? 1.5 : 1);
  const pool: string[] = [], perType = new Map<PokemonType, number>();
  for (const m of [...s.learn].filter((x) => db.moves[x]?.[2] === k && db.moves[x][3] > 0 && good(x)).sort((a, b) => est(b) - est(a))) {
    const t = db.moves[m][1], n = perType.get(t) || 0;
    if (n < 2 && pool.length < 12) { pool.push(m); perType.set(t, n + 1); }
  }
  const off = k === 'P' ? 1 : 3, fast = v.stats[5] >= 65 && !(env && SPEED_ENV[ability] === env) && !room && !(setup && SETUPS[setup][2] >= 2);
  const nature = room ? (k === 'P' ? 'Brave' : 'Quiet') : fast ? (k === 'P' ? 'Jolly' : 'Timid') : k === 'P' ? 'Adamant' : 'Modest';
  const evs: Six = [0, 0, 0, 0, 0, 0];
  evs[off] = 252; evs[room ? 0 : 5] = 252; evs[k === 'P' ? 4 : 2] = 4;
  const item = db.sets.stones[key] || firstItem('Life Orb', k === 'P' ? 'Expert Belt' : 'Expert Belt', 'Lum Berry', 'Leftovers');
  const f = makeFighter(p, v, { ability, item, nature, evs, moves: pool });
  const mult = setup ? 1 + SETUPS[setup][1] / 2 : 1;
  const table = foes.map((foe) => new Map(hitsOf(f, foe, db, fieldOf(env)).map((h) => [h.move, h.min * mult * Math.sqrt((db.moves[h.move][4] || 100) / 100) * price(h.move)])));
  const worth = (x: number) => Math.min(100, x) + (x >= 100 ? 45 : x >= 50 ? 12 : 0);
  const moves: string[] = [], size = setup ? 3 : 4;
  const cur = foes.map(() => 0);
  while (moves.length < size && moves.length < pool.length) {
    let bm = '', bs = -1;
    for (const m of pool) {
      if (moves.includes(m)) continue;
      const gain = table.reduce((a, r, j) => a + Math.max(0, worth(r.get(m) || 0) - worth(cur[j])), 0) - (moves.some((x) => db.moves[x][1] === db.moves[m][1]) ? 60 : 0);
      if (gain > bs) { bs = gain; bm = m; }
    }
    if (!bm) bm = pool.find((m) => !moves.includes(m))!;
    moves.push(bm);
    table.forEach((r, j) => { cur[j] = Math.max(cur[j], r.get(bm) || 0); });
  }
  if (setup) moves.unshift(setup);
  const tera = !game.tera ? null : ((moves.map((m) => db.moves[m]).find((m) => m[2] !== 'T' && v.types.includes(m[1])) || [])[1] as PokemonType | undefined) || v.types[0];
  return mkBuild({ title: 'Carregador', ability, item, nature, evs, moves, tera, itemWhy: item === 'Life Orb' ? '+30% em tudo: o time inteiro trabalha para ele bater.' : '' });
}

type Job = { env?: Env; speed?: SpeedMode; screens?: boolean };
const canScreens = (s: Scout) => s.learn.has('reflect') && s.learn.has('lightscreen');

function supportScore(s: Scout, job: Job, mates: PokemonType[][]): number {
  const [hp, , def, , spd, spe] = s.v.stats, abil = s.v.abilities.map((a) => a.id);
  // quem bate forte ou gasta a Mega rende mais atacando do que preparando
  let n = (hp + def + spd) / 12 - Math.max(0, s.off - 90) / 5;
  if (job.env && abil.some((a) => ENV_ABILITY[a] === job.env)) n += 16;
  if (job.screens || job.speed === 'web' || job.speed === 'tailwind') n += Math.min(110, spe) / 10 + (abil.includes('prankster') ? 8 : 0);
  if (abil.includes('magicbounce')) n += 5;
  for (const [m, w] of [['healingwish', 4], ['memento', 3], ['partingshot', 4], ['uturn', 3], ['stealthrock', 3], ['taunt', 2]] as const) if (s.learn.has(m)) n += w;
  // repetir exatamente os mesmos tipos empilha fraqueza
  if (mates.some((t) => t.join() === s.v.types.join())) n -= 6;
  return n;
}

function supportSet(s: Scout, job: Job, db: BrainDb): Build {
  const { v, learn } = s, abil = v.abilities.map((a) => a.id);
  const byAb = job.env && abil.find((a) => ENV_ABILITY[a] === job.env);
  const envMove = job.env && !byAb ? s.env.get(job.env) : undefined;
  const ability = byAb || ['prankster', 'magicbounce', 'regenerator', 'levitate'].find((a) => abil.includes(a)) || bestAbility(v, db);
  const moves = [job.speed === 'web' ? 'stickyweb' : '', ...(job.screens ? ['reflect', 'lightscreen'] : []), envMove || '', job.speed && job.speed !== 'web' ? SPEED_NAME[job.speed][0] : ''].filter(Boolean);
  const k: Kind = v.stats[1] > v.stats[3] ? 'P' : 'S';
  const stab = [...learn].filter((m) => db.moves[m] && db.moves[m][2] !== 'T' && !BAD.has(m) && !CHARGE.test(m) && v.types.includes(db.moves[m][1]) && (db.moves[m][2] === k || m === 'bodypress') && db.moves[m][3] >= 50).sort((a, b) => db.moves[b][3] * price(b) - db.moves[a][3] * price(a));
  // sempre um ataque para não virar alvo de Taunt; depois, o que ajuda o carregador a entrar
  const extra = [stab[0], ...['healingwish', 'partingshot', 'stealthrock', 'uturn', 'memento', 'voltswitch', 'taunt', 'recover', 'roost', 'softboiled', 'slackoff', 'morningsun', 'moonlight', 'synthesis', 'thunderwave', 'nuzzle', 'willowisp', 'yawn', 'encore', 'trick', 'knockoff'].filter((m) => learn.has(m)), ...stab.filter((m) => db.moves[m][1] !== db.moves[stab[0]][1]), ...['protect', 'calmmind'].filter((m) => learn.has(m)), ...stab.slice(1)];
  for (const m of extra) if (m && moves.length < 4 && !moves.includes(m) && db.moves[m]) moves.push(m);
  const phys = moves.some((m) => db.moves[m][2] === 'P');
  const lead = (job.screens || job.speed === 'web' || job.speed === 'tailwind') && v.stats[5] >= 80 && ability !== 'prankster';
  const wall = v.stats[2] >= v.stats[4];
  const nature = job.speed === 'room' ? (wall ? 'Relaxed' : 'Sassy') : lead ? (phys ? 'Jolly' : 'Timid') : wall ? (phys ? 'Impish' : 'Bold') : phys ? 'Careful' : 'Calm';
  const evs: Six = lead ? [252, 0, 4, 0, 0, 252] : wall ? [252, 0, 252, 0, 4, 0] : [252, 0, 4, 0, 252, 0];
  const item = db.sets.stones[v.showdownSlug.toLowerCase().replace(/[^a-z0-9]/g, '')] || (job.screens ? firstItem('Light Clay', 'Leftovers') : job.env ? firstItem(TERRAIN.has(job.env) ? 'Terrain Extender' : ROCK[job.env] || '', 'Leftovers') : job.speed === 'web' ? firstItem('Focus Sash', 'Leftovers') : firstItem('Mental Herb', 'Leftovers'));
  const does = [job.screens && 'levanta as barreiras', job.env && `liga ${ENV_NAME[job.env]}`, job.speed && `controla a Speed com ${SPEED_NAME[job.speed][1]}`].filter(Boolean) as string[];
  return mkBuild({ title: `Suporte: ${list(does)}`, ability, item, nature, evs, moves, tera: game.tera ? v.types[0] : null, itemWhy: /Clay|Extender|Rock$/.test(item) ? 'O efeito dura 8 turnos em vez de 5.' : '' });
}

/**
 * Hypercarry: testa candidatos a carregador com cada campo e preparação que o grupo consegue
 * oferecer, fica com o que mais vence ameaças e monta o resto do time em volta.
 */
export async function buildCarryTeam(
  pool: Pick[], dex: DexIndexItem[], db: BrainDb,
  opts: { carry?: Pick; mono?: PokemonType; rule?: Rule; levelCap?: number; onProgress?: (s: string) => void; cancelled?: () => boolean } = {}
): Promise<CarryPlan | null> {
  const foes = await threatPanel(dex, db, opts.rule), { rule } = opts;
  const lawful = (s: Scout, b: Build) => (rule ? rule.fix(s.v.showdownSlug, b) : b);
  const same = (a: Pick, b: Pick) => a.pokemonId === b.pokemonId && a.form === b.form;
  const all = opts.carry && !pool.some((p) => same(p, opts.carry!)) ? [...pool, opts.carry] : pool;
  const scouts: Scout[] = [];
  let last = performance.now();
  const breathe = async (msg: string) => { if (performance.now() - last > 40) { opts.onProgress?.(msg); await tick(); last = performance.now(); } return !opts.cancelled?.(); };
  for (const pick of [...all].sort((a, b) => a.pokemonId - b.pokemonId)) {
    const p = await loadPokemonDetail(pick.pokemonId);
    if (!p) continue;
    const own = variantOf(p, pick.form), v = rule ? rule.only(own) : own;
    if (!v) continue;
    if (opts.mono && !v.types.includes(opts.mono)) continue;
    const learn = new Set([...reachable(v, opts.levelCap).keys()].filter((m) => db.moves[m]));
    const env = new Map<Env, string>();
    for (const m of learn) if (ENV_MOVE[m] && !env.has(ENV_MOVE[m])) env.set(ENV_MOVE[m], m);
    for (const a of v.abilities) if (ENV_ABILITY[a.id]) env.set(ENV_ABILITY[a.id], a.id);
    const atk = v.stats[1] * (v.abilities.some((a) => a.id === 'hugepower' || a.id === 'purepower') ? 2 : 1);
    scouts.push({ pick: { pokemonId: pick.pokemonId, form: pick.form }, p, v, learn, env, off: Math.max(atk, v.stats[3]), tier: rule ? Math.max(30, 96 - (rule.rank(v.showdownSlug) ?? 99)) : TIER_SCORE[tierOf(v.showdownSlug, db)] ?? 30 });
    if (!(await breathe('Lendo golpes e habilidades…'))) return null;
  }
  const fits = (s: Scout, e: Env) => (ENV_TYPE[e] && s.v.types.includes(ENV_TYPE[e]!) && (!TERRAIN.has(e) || !s.v.types.includes('flying'))) || s.v.abilities.some((a) => (USE_ABILITY[a.id] || []).some((u) => u[0] === e));
  const first = (s: Scout) => s.tier * 0.35 + s.off * 0.6 + s.v.stats[5] * 0.15 + (s.v.abilities.some((a) => ENV_ABILITY[a.id] && fits(s, ENV_ABILITY[a.id])) ? 12 : 0) + ([...s.learn].some((m) => USE_MOVE[m] && db.moves[m][2] !== 'T' && s.v.types.includes(db.moves[m][1])) ? 14 : 0) + ([...s.learn].some((m) => SETUPS[m]?.[1]) ? 10 : 0);
  const cands = opts.carry ? scouts.filter((s) => same(s.pick, opts.carry!)) : scouts.filter((s) => s.off >= 80).sort((a, b) => first(b) - first(a)).slice(0, 12);

  type Option = { s: Scout; build: Build; job: Job; res: Result; score: number };
  const results: Option[] = [];
  for (const [n, s] of cands.entries()) {
    const mates = scouts.filter((x) => x.p.id !== s.p.id);
    const screens = mates.some(canScreens);
    const envs: (Env | undefined)[] = [undefined, ...(['sun', 'rain', 'sand', 'snow', 'psychic', 'electric', 'grassy'] as Env[]).filter((e) => fits(s, e) && (s.v.abilities.some((a) => ENV_ABILITY[a.id] === e) || mates.some((x) => x.env.has(e)))).slice(0, 3)];
    const kind: Kind = s.v.stats[1] * (s.off > Math.max(s.v.stats[1], s.v.stats[3]) ? 2 : 1) >= s.v.stats[3] ? 'P' : 'S';
    const setup = [...s.learn].filter((m) => SETUPS[m] && (SETUPS[m][0] === kind || (SETUPS[m][0] === 'B' && m === 'shellsmash'))).sort((a, b) => SETUPS[b][1] + SETUPS[b][2] * 1.2 - SETUPS[a][1] - SETUPS[a][2] * 1.2)[0];
    let best: Option | null = null;
    const memo = new Map<string, { build: Build; f: Fighter; res: Result }>();
    for (const env of envs) for (const su of setup ? [undefined, setup] : [undefined]) for (const speed of [undefined, 'room', 'web', 'tailwind'] as (SpeedMode | undefined)[]) {
      if (speed && !mates.some((x) => x.learn.has(SPEED_NAME[speed][0]))) continue;
      if (speed === 'room' && s.v.stats[5] > 75) continue;
      if (speed && su && SETUPS[su][2] > 0) continue;
      if (speed === 'tailwind' && s.v.stats[5] < 60) continue;
      const key = `${env}:${su}:${speed === 'room'}`;
      let base = memo.get(key);
      if (!base) {
        const b = lawful(s, carrySet(s, foes, db, env, su, speed === 'room')), f = makeFighter(s.p, s.v, b);
        memo.set(key, (base = { build: b, f, res: measure(f, foes, db, { env, setup: su }) }));
      }
      const { build, f } = base;
      if (build.moves.length < 3) continue;
      // Sticky Web e Tailwind só mudam quem age primeiro
      const res = speed ? settle(base.res.per.map((x) => ({ ...x, faster: speeds(f, x.foe, { env, setup: su, speed }) }))) : base.res;
      const free = !!env && [...mates, s].some((x) => x.v.abilities.some((a) => ENV_ABILITY[a.id] === env));
      const turns = (env && !free ? 1 : 0) + (su ? 1 : 0) + (speed ? (speed === 'web' ? 1 : su ? 2.5 : 1.5) : 0);
      const score = res.wins + res.ohko * 0.35 - turns * 1.2;
      if (!best || score > best.score) best = { s, build, job: { env, speed, screens }, res, score };
      if (!(await breathe(`Calculando quem carrega melhor… ${n + 1} de ${cands.length}`))) return null;
    }
    if (best) results.push(best);
  }
  results.sort((a, b) => b.score - a.score);
  const win = results[0];
  if (!win) return null;

  /* quem ajuda: um liga o campo, outro levanta as barreiras */
  const { job } = win, used = new Set([win.s.p.id]), helpers2: Pick[] = [], types = [win.s.v.types];
  const choose = (ok: (s: Scout) => boolean, j: Job) => {
    const s = scouts.filter((x) => !used.has(x.p.id) && x.v.category !== 'mega' && x.p.id !== opts.carry?.pokemonId && ok(x)).sort((a, b) => supportScore(b, j, types) - supportScore(a, j, types))[0];
    if (!s) return;
    used.add(s.p.id);
    types.push(s.v.types);
    helpers2.push({ ...s.pick, set: lawful(s, supportSet(s, j, db)) });
  };
  let speed = job.speed;
  const has = (s: Scout, m: SpeedMode) => s.learn.has(SPEED_NAME[m][0]);
  const selfEnv = job.env && ENV_ABILITY[win.build.ability] === job.env;
  if (job.env && !selfEnv) {
    // quem liga o campo só de entrar poupa um turno: nesse caso a Speed fica com outro
    const free = scouts.some((x) => !used.has(x.p.id) && x.v.category !== 'mega' && x.v.abilities.some((a) => ENV_ABILITY[a.id] === job.env));
    const also = !free && speed && speed !== 'web' && scouts.some((x) => !used.has(x.p.id) && x.env.has(job.env!) && has(x, speed!)) ? speed : undefined;
    choose((x) => x.env.has(job.env!) && (!also || has(x, also)), { env: job.env, speed: also });
    if (also) speed = undefined;
  }
  if (job.screens) {
    const also = speed && scouts.some((x) => !used.has(x.p.id) && canScreens(x) && has(x, speed!)) ? speed : undefined;
    choose((x) => canScreens(x) && (!also || has(x, also)), { screens: true, speed: also });
    if (also) speed = undefined;
  }
  if (speed) choose((x) => has(x, speed!), { speed });

  opts.onProgress?.('Cobrindo o que o carregador não vence…');
  await tick();
  // o resto do time é escolhido para cobrir justamente o que ele não vence
  const lead: Pick = { ...win.s.pick, set: win.build, vs: win.res.per.map((v) => (v.win ? 85 : 30)) };
  const fill = [...scouts].filter((s) => !used.has(s.p.id)).sort((a, b) => b.tier + b.v.bst / 20 - a.tier - a.v.bst / 20).slice(0, 50).map((s) => s.pick);
  const plan = await buildTeam(fill, [lead, ...helpers2], dex, db, { levelCap: opts.levelCap, mono: opts.mono, rule, cancelled: opts.cancelled });
  const rank = (id: number) => { const i = [lead, ...helpers2].findIndex((x) => x.pokemonId === id); return i < 0 ? 9 : i; };
  const order = plan.members.map((m, i) => ({ m, r: plan.read.members[i], i })).sort((a, b) => rank(a.m.pick.pokemonId) - rank(b.m.pick.pokemonId));
  const at = new Map(order.map((o, i) => [o.i, i]));
  plan.members = order.map((o) => o.m);
  plan.read = { ...plan.read, members: order.map((o) => o.r), combos: plan.read.combos.map((c) => ({ ...c, a: at.get(c.a)!, b: at.get(c.b)! })) };
  const choice = (o: Option): CarryChoice => ({ pick: o.s.pick, name: makeFighter(o.s.p, o.s.v, o.build).name, slug: o.s.v.showdownSlug, wins: o.res.wins });
  return { plan, carry: choice(win), others: results.slice(1, 5).map(choice) };
}
