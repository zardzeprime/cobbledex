import { game } from '../data/game';
import { ALL_TYPES, TYPE_META, computeDefenseMatchups, getAttackMultiplier } from '../data/typesChart';
import type { PokemonType } from '../types/pokemon';
import type { BrainDb } from './builds';
import type { Fighter } from './battle';

/** Uma combinação entre dois membros: a prepara, b aproveita. */
export interface Combo { a: number; b: number; weight: number; title: string; text: string }
export interface MemberNote { role: string; why: string[] }
export interface SharedWeak { type: PokemonType; weak: number; text: string }
export interface TeamRead { members: MemberNote[]; combos: Combo[]; weak: SharedWeak[]; missing: string[] }

const S = (s: string) => new Set(s.split(' '));
export type Env = 'sun' | 'rain' | 'sand' | 'snow' | 'psychic' | 'electric' | 'grassy' | 'misty' | 'room';
export const ENV_NAME: Record<Env, string> = {
  sun: 'sol', rain: 'chuva', sand: 'areia', snow: game.gen < 9 ? 'granizo (Hail)' : 'neve (Snow)',
  psychic: 'Psychic Terrain', electric: 'Electric Terrain', grassy: 'Grassy Terrain', misty: 'Misty Terrain', room: 'Trick Room'
};
export const ENV_ABILITY: Record<string, Env> = {
  drought: 'sun', orichalcumpulse: 'sun', drizzle: 'rain', sandstream: 'sand', snowwarning: 'snow',
  psychicsurge: 'psychic', electricsurge: 'electric', hadronengine: 'electric', grassysurge: 'grassy', mistysurge: 'misty'
};
export const ENV_MOVE: Record<string, Env> = {
  sunnyday: 'sun', raindance: 'rain', sandstorm: 'sand', hail: 'snow', snowscape: 'snow', chillyreception: 'snow',
  psychicterrain: 'psychic', electricterrain: 'electric', grassyterrain: 'grassy', mistyterrain: 'misty', trickroom: 'room'
};
// quem aproveita: habilidade -> [campo, o que ganha, peso]
export const USE_ABILITY: Record<string, [Env, string, number][]> = {
  chlorophyll: [['sun', 'dobra a Speed', 9]], solarpower: [['sun', 'ganha 50% de SpA', 7]], protosynthesis: [['sun', 'aumenta o melhor status', 6]], flowergift: [['sun', 'ganha 50% de Atk', 5]],
  swiftswim: [['rain', 'dobra a Speed', 9]], raindish: [['rain', 'cura HP todo turno', 3]], hydration: [['rain', 'cura status todo turno', 4]], dryskin: [['rain', 'cura 1/8 do HP por turno', 4]],
  sandrush: [['sand', 'dobra a Speed', 9]], sandforce: [['sand', 'bate 30% mais forte com Rock, Ground e Steel', 6]],
  slushrush: [['snow', 'dobra a Speed', 9]], icebody: [['snow', 'cura HP todo turno', 3]], surgesurfer: [['electric', 'dobra a Speed', 9]], quarkdrive: [['electric', 'aumenta o melhor status', 6]]
};
export const USE_MOVE: Record<string, [Env, string, number][]> = {
  solarbeam: [['sun', 'solta sem carregar', 5]], solarblade: [['sun', 'solta sem carregar', 5]],
  hurricane: [['rain', 'nunca erra', 5]], thunder: [['rain', 'nunca erra', 5]], bleakwindstorm: [['rain', 'nunca erra', 4]],
  blizzard: [['snow', 'nunca erra', 5]], auroraveil: [['snow', 'só funciona nesse clima e corta o dano pela metade', 7]],
  expandingforce: [['psychic', 'fica com quase o dobro de força', 9]], risingvoltage: [['electric', 'dobra de força', 7]], grassyglide: [['grassy', 'sai com prioridade', 8]]
};
const HAZARDS = S('stealthrock spikes toxicspikes stickyweb');
const CLEAR = S('defog rapidspin mortalspin tidyup courtchange');
const PIVOT = S(`uturn voltswitch flipturn partingshot chillyreception batonpass${game.gen >= 8 ? ' teleport' : ''}`); // antes da 8ª, Teleport não trocava em batalha
const SETUP = S('swordsdance dragondance bulkup shiftgear victorydance coil bellydrum curse tidyup nastyplot calmmind quiverdance tailglow geomancy takeheart shellsmash agility rockpolish autotomize cosmicpower');
const RECOVERY = S('recover roost softboiled slackoff synthesis moonlight morningsun shoreup milkdrink strengthsap wish rest');
const SCREENS = S('reflect lightscreen auroraveil');
const PARA = S('thunderwave nuzzle glare stunspore');
const PHAZE = S('whirlwind roar dragontail circlethrow');
const LOWER_SELF = S('leafstorm overheat dracometeor psychoboost superpower fleurcannon closecombat makeitrain');

/** Habilidade, golpe e item que se completam no mesmo Pokémon. */
function selfCombo(f: Fighter, db: BrainDb): string[] {
  const n = (id: string) => db.moves[id]?.[8] || id;
  const has = (...ids: string[]) => ids.find((m) => f.moves.includes(m));
  const where = (t: (m: string) => boolean) => f.moves.find((m) => db.moves[m] && db.moves[m][2] !== 'T' && t(m));
  const ab = f.ability, out: string[] = [];
  const A = db.abilities[ab]?.[3] || '';
  let m: string | undefined;
  if (ab === 'magicguard' && f.item === 'Life Orb') out.push('Magic Guard anula a perda de HP do Life Orb: são 30% de dano de graça.');
  if (ab === 'sheerforce' && f.item === 'Life Orb') out.push('Sheer Force com Life Orb soma os dois bônus, e os golpes com efeito extra não custam HP.');
  if (ab === 'regenerator') out.push(`Regenerator cura 1/3 do HP a cada troca${f.item === 'Assault Vest' ? ', e com Assault Vest ele entra e sai o jogo todo' : ''}.`);
  if (ab === 'contrary' && (m = has(...LOWER_SELF))) out.push(`Contrary inverte a queda: cada ${n(m)} sobe o status em vez de baixar.`);
  if (ab === 'poisonheal' && f.item === 'Toxic Orb') out.push('Toxic Orb liga Poison Heal: cura 12,5% por turno e bloqueia outros status.');
  if (['guts', 'marvelscale', 'quickfeet'].includes(ab) && / Orb$/.test(f.item) && f.item !== 'Life Orb') out.push(`${f.item} ativa ${A}${has('facade') ? ', e Facade dobra de força com o status' : ''}.`);
  if (ab === 'serenegrace' && (m = has('airslash', 'ironhead', 'headbutt', 'rockslide', 'zenheadbutt'))) out.push(`Serene Grace dobra a chance de ${n(m)} fazer o alvo perder o turno.`);
  if (ab === 'technician' && (m = where((x) => db.moves[x][3] > 0 && db.moves[x][3] <= 60))) out.push(`Technician aumenta ${n(m)} em 50%.`);
  if (ab === 'skilllink' && (m = has('iciclespear', 'rockblast', 'bulletseed', 'tailslap', 'pinmissile'))) out.push(`Skill Link garante os 5 acertos de ${n(m)}.`);
  if (ab === 'sharpness' && (m = has('psychocut', 'nightslash', 'sacredsword', 'leafblade', 'aircutter', 'airslash', 'stoneaxe', 'ceaselessedge', 'kowtowcleave'))) out.push(`Sharpness deixa ${n(m)} 50% mais forte.`);
  if (ab === 'prankster' && (m = f.moves.find((x) => db.moves[x]?.[2] === 'T'))) out.push(`Prankster faz ${n(m)} sair na frente.`);
  if (ab === 'speedboost') out.push(`Speed Boost acelera todo turno${has('protect') ? '; Protect garante o primeiro de graça' : ''}.`);
  if (ab === 'magicbounce') out.push('Magic Bounce devolve Stealth Rock, Spikes, Taunt e status para quem usou.');
  if (ab === 'hugepower' || ab === 'purepower') out.push(`${A} dobra o Atk: bate muito acima do que o status mostra.`);
  if (ab === 'tintedlens') out.push('Tinted Lens dobra o dano contra quem resiste, então trocar para um resistente não salva.');
  if (ab === 'multiscale' || ab === 'shadowshield') out.push(`${A} corta pela metade o primeiro golpe com HP cheio: turno garantido.`);
  if (ab === 'beastboost' || ab === 'moxie') out.push(`${A} aumenta o ataque a cada nocaute.`);
  if (ab === 'protean' || ab === 'libero') out.push(`${A} muda o tipo para o do golpe, com bônus de STAB.`);
  if (ab === 'adaptability') out.push('Adaptability faz o STAB valer 2× em vez de 1,5×.');
  if (ab === 'unaware') out.push('Unaware ignora os boosts do rival: para sweeper que já se preparou.');
  if (ab === 'noguard' && (m = where((x) => db.moves[x][4] > 0 && db.moves[x][4] <= 75))) out.push(`No Guard faz ${n(m)} nunca errar.`);
  if (has('storedpower') && (m = has('calmmind', 'cosmicpower', 'quiverdance', 'agility'))) out.push(`Cada ${n(m)} deixa Stored Power mais forte.`);
  if (has('hex') && (m = has('willowisp', 'thunderwave', 'toxic'))) out.push(`${n(m)} dobra a força de Hex.`);
  if (has('rest') && has('sleeptalk')) out.push('Rest cura tudo e Sleep Talk deixa agir dormindo.');
  if (has('bodypress') && (m = has('irondefense', 'acidarmor', 'cosmicpower'))) out.push(`${n(m)} também aumenta o dano de Body Press.`);
  if (has('dreameater') && (m = has('hypnosis', 'sleeppowder', 'spore'))) out.push(`${n(m)} abre caminho para Dream Eater.`);
  return out;
}

interface Tags { gives: [Env, string][]; uses: [Env, string, string, number][]; mult: Record<PokemonType, number>; raw: Record<PokemonType, number>; breaker: boolean; grounded: boolean }
const cache = new WeakMap<Fighter, Tags>();
function tagsOf(f: Fighter, db: BrainDb): Tags {
  let t = cache.get(f);
  if (t) return t;
  const n = (id: string) => db.moves[id]?.[8] || id, A = db.abilities[f.ability]?.[3] || f.ability;
  const gives: Tags['gives'] = [], uses: Tags['uses'] = [];
  if (ENV_ABILITY[f.ability]) gives.push([ENV_ABILITY[f.ability], A]);
  for (const m of f.moves) if (ENV_MOVE[m]) gives.push([ENV_MOVE[m], n(m)]);
  for (const [e, what, w] of USE_ABILITY[f.ability] || []) uses.push([e, A, what, w]);
  const grounded = !f.types.includes('flying') && f.ability !== 'levitate';
  for (const m of f.moves) for (const [e, what, w] of (grounded || !/expandingforce|grassyglide/.test(m) ? USE_MOVE[m] : undefined) || []) uses.push([e, n(m), what, w]);
  const off = Math.max(f.stats[1], f.stats[3]) * (f.ability === 'hugepower' || f.ability === 'purepower' ? 2 : 1);
  const breaker = off >= 100 && f.moves.filter((m) => db.moves[m]?.[2] !== 'T').length >= 2;
  if (breaker && f.stats[5] <= 60) uses.push(['room', `Speed base ${f.stats[5]}`, 'passa a agir antes dos rápidos', 8]);
  const seen = new Set<Env>();
  t = {
    gives: gives.filter(([e]) => !seen.has(e) && seen.add(e)), uses, breaker, grounded,
    mult: computeDefenseMatchups(f.types, f.ability).multipliers, raw: computeDefenseMatchups(f.types).multipliers
  };
  cache.set(f, t);
  return t;
}

const en = (t: PokemonType) => TYPE_META[t].en;
const list = (x: string[]) => (x.length < 2 ? x.join('') : `${x.slice(0, -1).join(', ')} e ${x[x.length - 1]}`);

/** O que a oferece a b. */
function pair(team: Fighter[], i: number, j: number, db: BrainDb): Combo[] {
  const a = team[i], b = team[j], A = tagsOf(a, db), B = tagsOf(b, db);
  const n = (id: string) => db.moves[id]?.[8] || id, ab = (f: Fighter) => db.abilities[f.ability]?.[3] || '';
  const out: Combo[] = [];
  const add = (weight: number, title: string, text: string) => out.push({ a: i, b: j, weight, title, text });
  const own = new Set(B.gives.map((g) => g[0]));
  for (const [e, by] of A.gives) {
    const u = B.uses.filter((x) => x[0] === e).sort((x, y) => y[3] - x[3])[0];
    // quem já liga o próprio campo depende menos do parceiro
    if (u) add(own.has(e) ? u[3] / 3 : u[3], `${by} + ${u[1]}`, `${a.name} liga ${ENV_NAME[e]} com ${by}, e ${b.name} aproveita: ${u[1].startsWith('Speed') ? '' : `${u[1]} `}${u[2]}.`);
  }
  const dark = B.breaker && B.grounded && B.raw.dark > 1;
  if (A.gives.some(([e, by]) => e === 'psychic' && by === 'Psychic Surge') && dark) add(4, 'Psychic Surge + Speed', `O Psychic Terrain de ${a.name} bloqueia Sucker Punch e outros golpes de prioridade contra ${b.name}.`);
  const setup = b.moves.find((m) => SETUP.has(m));
  const scr = a.moves.filter((m) => SCREENS.has(m));
  if (setup && scr.length) add(6, `${n(scr[0])} + ${n(setup)}`, `${a.name} segura o dano com ${list(scr.map(n))} enquanto ${b.name} usa ${n(setup)}.`);
  const heal = a.moves.find((m) => m === 'healingwish' || m === 'lunardance' || m === 'wish');
  if (heal && B.breaker && !b.moves.some((m) => RECOVERY.has(m))) add(4, `${n(heal)} + ${b.name}`, `${n(heal)} de ${a.name} devolve HP a ${b.name}, que não se cura sozinho.`);
  const piv = a.moves.find((m) => PIVOT.has(m));
  if (piv && B.breaker && b.stats[0] + b.stats[2] + b.stats[4] < 245) add(3, `${n(piv)} + ${b.name}`, `${a.name} sai com ${n(piv)} e põe ${b.name} em campo sem ele gastar HP entrando.`);
  const para = a.moves.find((m) => PARA.has(m));
  if (para && B.breaker && b.stats[5] <= 85) add(3, `${n(para)} + ${b.name}`, `${n(para)} de ${a.name} corta a Speed do rival, e ${b.name} passa a agir primeiro.`);
  const hex = b.moves.includes('hex') && a.moves.find((m) => PARA.has(m) || m === 'willowisp' || m === 'toxic' || m === 'toxicspikes');
  if (hex) add(5, `${n(hex)} + Hex`, `${n(hex)} de ${a.name} dobra a força do Hex de ${b.name}.`);
  const clear = a.moves.find((m) => CLEAR.has(m)) || (a.ability === 'magicbounce' ? 'magicbounce' : '');
  if (clear && db.moves.stealthrock && b.item !== 'Heavy-Duty Boots' && b.ability !== 'magicguard') {
    const nm = clear === 'magicbounce' ? 'Magic Bounce' : n(clear);
    if (['multiscale', 'sturdy', 'shadowshield'].includes(b.ability) || b.item === 'Focus Sash') add(5, `${nm} + ${b.item === 'Focus Sash' ? b.item : ab(b)}`, `${nm} de ${a.name} tira as pedras do chão, e ${b.name} entra com HP cheio para usar ${b.item === 'Focus Sash' ? 'Focus Sash' : ab(b)}.`);
    else if (B.raw.rock > 1) add(4, `${nm} + ${b.name}`, `${b.name} perde ${B.raw.rock >= 4 ? '50%' : '25%'} do HP em Stealth Rock; ${nm} de ${a.name} evita isso.`);
  }
  const haz = a.moves.find((m) => HAZARDS.has(m)), ph = b.moves.find((m) => PHAZE.has(m));
  if (haz && ph) add(5, `${n(haz)} + ${n(ph)}`, `${a.name} põe ${n(haz)}, e cada ${n(ph)} de ${b.name} faz alguém novo tomar o dano.`);
  // cobre a fraqueza do outro: a entra no golpe que ameaça b
  const weakB = ALL_TYPES.filter((t) => B.mult[t] > 1);
  const byAb = weakB.filter((t) => A.mult[t] === 0 && A.raw[t] > 0), imm = weakB.filter((t) => A.raw[t] === 0), res = weakB.filter((t) => A.mult[t] < 1);
  if (byAb.length) add(4, `${ab(a)} + ${b.name}`, `${b.name} é fraco a ${list(byAb.map(en))}; ${a.name} entra no lugar e não sofre nada graças a ${ab(a)}.`);
  else if (imm.length) add(2.5, `Imunidade a ${en(imm[0])}`, `${b.name} é fraco a ${list(imm.map(en))}; ${a.name} é imune e entra de graça.`);
  else if (res.length >= 2 && res.length >= weakB.length / 2) add(1 + res.length / 2, `${a.name} cobre ${b.name}`, `${a.name} resiste a ${list(res.slice(0, 4).map(en))}, que batem forte em ${b.name}.`);
  return out;
}

/** Todas as combinações do time, das mais fortes para as mais fracas. */
export function combosOf(team: Fighter[], db: BrainDb): Combo[] {
  const out: Combo[] = [];
  for (let i = 0; i < team.length; i++) for (let j = 0; j < team.length; j++) if (i !== j) out.push(...pair(team, i, j, db));
  return out.sort((x, y) => y.weight - x.weight);
}

const pairCache = new WeakMap<Fighter, WeakMap<Fighter, number>>();
/** Nota rápida de sinergia entre dois membros, usada ao montar o time. */
export function pairScore(a: Fighter, b: Fighter, db: BrainDb): number {
  let row = pairCache.get(a);
  if (!row) pairCache.set(a, (row = new WeakMap()));
  let s = row.get(b);
  if (s === undefined) {
    s = Math.min(14, [...pair([a, b], 0, 1, db), ...pair([a, b], 1, 0, db)].reduce((x, c) => x + c.weight, 0));
    row.set(b, s);
  }
  return s;
}

function roleOf(f: Fighter, db: BrainDb): string {
  const has = (s: Set<string>) => f.moves.some((m) => s.has(m));
  const phys = f.moves.filter((m) => db.moves[m]?.[2] === 'P').length, spec = f.moves.filter((m) => db.moves[m]?.[2] === 'S').length;
  const kind = phys >= spec ? 'físico' : 'especial';
  if (tagsOf(f, db).gives.length) return `Prepara ${ENV_NAME[tagsOf(f, db).gives[0][0]]}`;
  if (has(HAZARDS)) return 'Abre o jogo com armadilhas';
  if (has(SCREENS)) return 'Suporte com barreiras';
  if (has(SETUP) && phys + spec) return `Sweeper ${kind}`;
  if (phys + spec <= 2) return 'Suporte que segura golpe';
  return `${f.stats[5] >= 90 || f.item === 'Choice Scarf' ? 'Atacante rápido' : 'Atacante'} ${kind}`;
}

/** Lê o time inteiro e explica, em português, por que cada um está ali e o que falta. */
export function readTeam(team: Fighter[], db: BrainDb): TeamRead {
  const tags = team.map((f) => tagsOf(f, db));
  const n = (id: string) => db.moves[id]?.[8] || id;
  const has = (s: Set<string>) => team.some((f) => f.moves.some((m) => s.has(m)));
  const shared = team.length >= 3 ? ALL_TYPES.map((t) => ({ t, weak: tags.filter((x) => x.mult[t] > 1).length, safe: team.filter((_, i) => tags[i].mult[t] < 1) })).filter((x) => x.weak >= 3 || (x.weak >= 2 && !x.safe.length)).sort((a, b) => b.weak - a.weak) : [];
  const hitter = (t: PokemonType) => team.flatMap((f) => {
    const m = f.moves.filter((x) => db.moves[x] && db.moves[x][2] !== 'T' && db.moves[x][3] >= 40 && getAttackMultiplier(db.moves[x][1], [t]) > 1).sort((x, y) => db.moves[y][3] - db.moves[x][3])[0];
    return m ? [`${f.name} (${n(m)})`] : [];
  });
  const weak = shared.slice(0, 4).map(({ t, weak: w, safe }) => {
    const back = hitter(t).slice(0, 3);
    const even = team.filter((_, i) => tags[i].mult[t] === 1).map((f) => f.name).slice(0, 3);
    return { type: t, weak: w, text: `${safe.length ? `Quem segura: ${list(safe.slice(0, 3).map((f) => f.name))}.` : even.length ? `Ninguém resiste, mas ${list(even)} ${even.length > 1 ? 'levam' : 'leva'} só dano normal.` : 'Ninguém resiste, então evite deixar o rival entrar de graça.'} ${back.length ? `Quem bate de volta: ${list(back)}.` : 'Falta golpe forte contra esse tipo.'}` };
  });
  const members = team.map((f, i): MemberNote => {
    const why = selfCombo(f, db).slice(0, 2);
    const only = shared.filter((x) => x.safe.length === 1 && x.safe[0] === f).map((x) => en(x.t));
    if (only.length) why.push(`É o único que segura ${list(only)}, fraqueza comum do time.`);
    else { const part = shared.filter((x) => x.safe.includes(f)).map((x) => en(x.t)); if (part.length) why.push(`Segura ${list(part)}, que ameaça o resto do time.`); }
    const haz = f.moves.find((m) => HAZARDS.has(m)), cl = f.moves.find((m) => CLEAR.has(m));
    if (haz) why.push(`${n(haz)} tira HP de quem entrar e facilita os nocautes do time.`);
    if (cl) why.push(`${n(cl)} limpa as armadilhas do seu lado.`);
    const back = shared.slice(0, 3).map((x) => [x.t, f.moves.find((m) => db.moves[m] && db.moves[m][2] !== 'T' && db.moves[m][3] >= 60 && getAttackMultiplier(db.moves[m][1], [x.t]) > 1)] as const).find((x) => x[1]);
    if (back && why.length < 3) why.push(`${n(back[1]!)} derruba tipos ${en(back[0])}, que o time teme.`);
    if (team.length > 2 && f.stats[5] === Math.max(...team.map((x) => x.stats[5])) && why.length < 3) why.push(`É o mais rápido do time (Speed base ${f.stats[5]}): bom para finalizar.`);
    if (!why.length) {
      const top = f.moves.filter((m) => db.moves[m]?.[2] !== 'T' && !/explosion|selfdestruct/.test(m)).slice(0, 2).map(n);
      why.push(tags[i].breaker ? `Abre buracos com ${list(top)}.` : `Troca de lugar com os mais frágeis e desgasta com ${list(f.moves.slice(0, 2).map(n))}.`);
    }
    return { role: roleOf(f, db), why };
  });
  // uma linha por dupla e no máximo duas vezes o mesmo truque
  const pairs = new Set<string>(), tricks = new Map<string, number>();
  const combos = combosOf(team, db).filter((c) => {
    const k = [c.a, c.b].sort().join(), t = `${c.a}:${c.title.split(' + ')[0]}`;
    if (pairs.has(k) || (tricks.get(t) || 0) >= (c.weight >= 5 ? 2 : 1)) return false;
    pairs.add(k); tricks.set(t, (tricks.get(t) || 0) + 1);
    return true;
  }).slice(0, 6);
  const missing: string[] = [];
  if (team.length >= 4) {
    if (db.moves.stealthrock && !has(HAZARDS)) missing.push('Ninguém põe Stealth Rock ou Spikes.');
    if (db.moves.stealthrock && !has(CLEAR) && !team.some((f) => f.ability === 'magicbounce')) missing.push('Ninguém tira armadilhas do seu lado (Rapid Spin, Defog ou Magic Bounce).');
    if (!team.some((f) => f.stats[5] >= 95 || f.item === 'Choice Scarf' || f.moves.some((m) => (db.moves[m]?.[6] || 0) > 0 && db.moves[m][3] >= 40)) && !tags.some((t) => t.gives.some((g) => g[0] === 'room'))) missing.push('O time é lento e não tem golpe de prioridade: pense em Choice Scarf ou Trick Room.');
    const cat = (c: string) => team.filter((f) => f.moves.filter((m) => db.moves[m]?.[2] === c).length >= 2).length;
    if (!cat('P')) missing.push('Quase todo o dano é especial: Blissey e Assault Vest travam o time.');
    if (!cat('S')) missing.push('Quase todo o dano é físico: Intimidate e queimadura travam o time.');
  }
  return { members, combos, weak, missing };
}
