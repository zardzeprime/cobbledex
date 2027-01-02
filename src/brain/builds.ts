import type { ActiveVariant, MovesDatabase, AbilitiesDatabase, PokemonDetail, PokemonType } from '../types/pokemon';
import { ALL_TYPES, TYPE_META, computeDefenseMatchups, getAttackMultiplier } from '../data/typesChart';
import { game, itemExists } from '../data/game';
import type { Rule } from './formats';
import { buildVariantsList } from '../utils/variantHelpers';

export type Six = [number, number, number, number, number, number];

/** Set vindo dos times do Pokémon Showdown (MIT), já convertido por scripts/build-extras.mjs */
interface RawSet {
  m?: string[][]; // slots fixos (com alternativas)
  p?: string[]; // pool de golpes
  r?: string; // papel
  a: string[];
  i?: string[];
  n?: string;
  e?: Six;
  t?: string[];
}
export interface SetsDatabase {
  sets: Record<string, RawSet[]>;
  stones: Record<string, string>;
  tiers: Record<string, string>;
}
export interface BrainDb {
  moves: MovesDatabase;
  abilities: AbilitiesDatabase;
  sets: SetsDatabase;
}

export interface Build {
  title: string;
  /** pro = set usado de verdade no competitivo; auto = montado pelo app a partir do learnset */
  source: 'pro' | 'auto';
  ability: string;
  item: string;
  itemAlt: string[];
  itemWhy: string;
  nature: string;
  evs: Six;
  tera: PokemonType | null;
  moves: string[];
  altMoves: string[];
  plan: string;
}

export const toId = (s: string) => String(s || '').toLowerCase().replace(/[^a-z0-9]/g, '');

export const NATURES: Record<string, [number, number]> = {
  Hardy: [0, 0], Lonely: [1, 2], Brave: [1, 5], Adamant: [1, 3], Naughty: [1, 4],
  Bold: [2, 1], Docile: [0, 0], Relaxed: [2, 5], Impish: [2, 3], Lax: [2, 4],
  Timid: [5, 1], Hasty: [5, 2], Serious: [0, 0], Jolly: [5, 3], Naive: [5, 4],
  Modest: [3, 1], Mild: [3, 2], Quiet: [3, 5], Bashful: [0, 0], Rash: [3, 4],
  Calm: [4, 1], Gentle: [4, 2], Sassy: [4, 5], Careful: [4, 3], Quirky: [0, 0]
};
export const STAT_LABELS = ['HP', 'Atk', 'Def', 'SpA', 'SpD', 'Spe'] as const;

export function calcStat(idx: number, base: number, iv: number, ev: number, level: number, nature: string): number {
  const core = Math.floor(((2 * base + iv + Math.floor(ev / 4)) * level) / 100);
  if (idx === 0) return base === 1 ? 1 : core + level + 10;
  const [up, down] = NATURES[nature] || [0, 0];
  const mod = up === down ? 1 : idx === up ? 1.1 : idx === down ? 0.9 : 1;
  return Math.floor((core + 5) * mod);
}
export const evText = (evs: Six) =>
  evs.map((v, i) => (v ? `${v} ${STAT_LABELS[i]}` : '')).filter(Boolean).join(' / ');
export function natureText(n: string): string {
  const [up, down] = NATURES[n] || [0, 0];
  return up === down ? 'neutra' : `+${STAT_LABELS[up]} −${STAT_LABELS[down]}`;
}

/* ---------- conhecimento de golpes ---------- */
const S = (s: string) => new Set(s.split(' '));
const SETUP_PHYS = S('swordsdance dragondance bulkup shiftgear victorydance coil bellydrum curse tidyup honeclaws noretreat clangoroussoul filletaway shellsmash');
const SETUP_SPEC = S('nastyplot calmmind quiverdance tailglow geomancy takeheart shellsmash growth');
const SETUP_ANY = S('agility rockpolish autotomize irondefense acidarmor cosmicpower stockpile amnesia trailblaze flamecharge');
const RECOVERY = S('recover roost softboiled slackoff synthesis moonlight morningsun shoreup milkdrink strengthsap wish junglehealing lunarblessing rest');
const HAZARDS = S('stealthrock spikes toxicspikes stickyweb');
const CLEAR = S('defog rapidspin mortalspin tidyup courtchange');
const PIVOT = S('uturn voltswitch flipturn partingshot teleport chillyreception');
const STATUS = S('spore sleeppowder willowisp thunderwave toxic glare nuzzle yawn lovelykiss hypnosis stunspore');
const DISRUPT = S('taunt encore knockoff haze whirlwind roar dragontail trickroom leechseed substitute protect destinybond memento healingwish tailwind auroraveil reflect lightscreen trick painsplit partingshot');
export const BAD = S(
  'futuresight doomdesire steelbeam mindblown hyperbeam gigaimpact blastburn hydrocannon frenzyplant rockwrecker roaroftime prismaticlaser eternabeam meteorassault ' +
  'explosion selfdestruct mistyexplosion finalgambit solarbeam solarblade skyattack skullbash razorwind bounce dig dive fly phantomforce shadowforce focuspunch lastresort dreameater ' +
  'belch uproar thrash petaldance ragingfury synchronoise snore steelroller naturalgift fling spitup counter mirrorcoat metalburst bide endeavor superfang naturesmadness ' +
  'falseswipe holdback struggle beakblast shelltrap skydrop iceburn freezeshock burnup doubleshock echoedvoice rollout iceball furycutter trumpcard wringout crushgrip ' +
  'terablast terastarstorm hiddenpower secretpower present magnitude beatup assurance payback revenge avalanche boltbeak fishiousrend smellingsalts wakeupslap venoshock splash celebrate happyhour holdhands grasspledge firepledge waterpledge feint zapcannon dynamicpunch inferno'
);
const REAL: Record<string, number> = {
  knockoff: 97, facade: 70, acrobatics: 55, bodypress: 80, foulplay: 80, tripleaxel: 110, surgingstrikes: 112, populationbomb: 150, dragondarts: 100,
  doubleironbash: 120, dualwingbeat: 80, scaleshot: 85, iciclespear: 78, rockblast: 78, bulletseed: 78, pinmissile: 78, bonerush: 78, tailslap: 78,
  storedpower: 40, powertrip: 40, gyroball: 80, heavyslam: 90, heatcrash: 90, grassknot: 75, lowkick: 75, electroball: 70, seismictoss: 70, nightshade: 70,
  lastrespects: 90, ragefist: 80, hex: 80, waterspout: 110, eruption: 110, dragonenergy: 110, weatherball: 60, aurawheel: 110, outrage: 92, closecombat: 115,
  overheat: 105, dracometeor: 108, leafstorm: 105, psychoboost: 105, superpower: 95, headsmash: 100, makeitrain: 105
};
const PUNCH = /punch|hammerarm|meteormash|plasmafists|ragefist|drainpunch/;
const BITE = /fang$|^crunch$|^bite$|psychicfangs|jawlock|fishiousrend/;
const SLASH = /slash|cut$|blade|sacredsword|razorshell|aquacutter|kowtow|cleave|ceaseless|populationbomb/;
const SOUND = /voice|buzz|boomburst|clangingscales|overdrive|torchsong|psychicnoise|alluringvoice|sparklingaria/;
const PULSE = /pulse|aurasphere/;
const ATE: Record<string, PokemonType> = { pixilate: 'fairy', aerilate: 'flying', refrigerate: 'ice', galvanize: 'electric' };

function movePower(id: string, db: MovesDatabase, types: PokemonType[], ability: string): number {
  const mv = db[id];
  if (!mv || mv[2] === 'T') return 0;
  let pow = REAL[id] ?? mv[3];
  let type = mv[1];
  if (ATE[ability] && type === 'normal') { type = ATE[ability]; pow *= 1.2; }
  if (ability === 'technician' && mv[3] <= 60) pow *= 1.5;
  if (ability === 'sheerforce' && mv[3] >= 60 && !REAL[id]) pow *= 1.2;
  if (ability === 'ironfist' && PUNCH.test(id)) pow *= 1.2;
  if (ability === 'strongjaw' && BITE.test(id)) pow *= 1.5;
  if (ability === 'sharpness' && SLASH.test(id)) pow *= 1.5;
  if (ability === 'megalauncher' && PULSE.test(id)) pow *= 1.5;
  if (ability === 'punkrock' && SOUND.test(id)) pow *= 1.3;
  if (types.includes(type)) pow *= ability === 'adaptability' ? 2 : 1.5;
  const acc = mv[4] || 100;
  return pow * Math.pow(acc / 100, 1.5) + (mv[6] > 0 && mv[3] >= 40 ? 22 : 0);
}

/** Todos os golpes que o Pokémon aprende -> de onde vem. Respeita o level cap quando informado. */
export function learnset(variant: ActiveVariant, levelCap = 100): Map<string, string> {
  const out = new Map<string, string>();
  const put = (id: string, src: string) => { if (!out.has(id)) out.set(id, src); };
  for (const [lvl, id] of variant.moves.levelUp) if (lvl <= levelCap) put(id, `Nv. ${lvl}`);
  for (const id of variant.moves.tm) put(id, 'TM');
  for (const id of variant.moves.evolution) put(id, 'Evolução');
  for (const id of variant.moves.egg) put(id, 'Egg Move');
  for (const id of variant.moves.tutor) put(id, 'Tutor');
  return out;
}

/** Golpes cuja TM não se acha no servidor: só valem para quem aprende por nível ou evolução. */
let noTm = new Set<string>();
export const setNoTm = (ids: string[]) => { noTm = new Set(ids); };
/** O que dá para sugerir de verdade: o learnset sem os golpes que dependem de TM que ninguém acha. */
export function reachable(v: ActiveVariant, levelCap = 100): Map<string, string> {
  const out = learnset(v, levelCap);
  for (const id of noTm) if (out.has(id) && !v.moves.levelUp.some(([l, m]) => m === id && l <= levelCap) && !v.moves.evolution.includes(id)) out.delete(id);
  return out;
}

const ABILITY_BONUS: Record<string, number> = {
  hugepower: 5, purepower: 5, speedboost: 4, protean: 3, libero: 3, magicguard: 3, regenerator: 3, multiscale: 3, intimidate: 2.5, unaware: 2, drought: 3,
  drizzle: 3, sandstream: 2, snowwarning: 2, technician: 2, adaptability: 2, toughclaws: 2, magicbounce: 3, levitate: 1.5, prankster: 2, sheerforce: 2,
  poisonheal: 3, goodasgold: 3, beastboost: 3, moxie: 2, truant: -5, slowstart: -5, defeatist: -4, klutz: -3, stall: -3, normalize: -2
};
export function bestAbility(variant: ActiveVariant, db: BrainDb): string {
  const s = (id: string) => (db.abilities[id]?.[2] ?? 1) + (ABILITY_BONUS[id] || 0);
  return [...variant.abilities].sort((a, b) => s(b.id) - s(a.id))[0]?.id || '';
}

interface Style { setup: boolean; support: boolean; bulky: boolean; fast: boolean; label: string }
const ROLE: Record<string, Style> = {
  'Setup Sweeper': { setup: true, support: false, bulky: false, fast: true, label: 'Sweeper com setup' },
  'Fast Bulky Setup': { setup: true, support: false, bulky: false, fast: true, label: 'Setup rápido' },
  'Bulky Setup': { setup: true, support: false, bulky: true, fast: false, label: 'Setup resistente' },
  'Fast Attacker': { setup: false, support: false, bulky: false, fast: true, label: 'Atacante rápido' },
  Wallbreaker: { setup: false, support: false, bulky: false, fast: false, label: 'Quebra-muralha' },
  'Bulky Attacker': { setup: false, support: false, bulky: true, fast: false, label: 'Atacante resistente' },
  'Bulky Support': { setup: false, support: true, bulky: true, fast: false, label: 'Suporte resistente' },
  'Fast Support': { setup: false, support: true, bulky: false, fast: true, label: 'Suporte rápido' },
  Staller: { setup: false, support: true, bulky: true, fast: false, label: 'Staller' },
  'AV Pivot': { setup: false, support: false, bulky: true, fast: false, label: 'Pivô com Assault Vest' },
  'Tera Blast user': { setup: true, support: false, bulky: false, fast: true, label: 'Sweeper ofensivo' },
  'Z-Move user': { setup: true, support: false, bulky: false, fast: true, label: 'Sweeper ofensivo' },
  'Dynamax User': { setup: true, support: false, bulky: false, fast: true, label: 'Sweeper ofensivo' }
};

function inferStyle(variant: ActiveVariant, pool: string[], ability = ''): Style {
  const [hp, atk, def, spa, spd, spe] = variant.stats;
  const off = Math.max(ability === 'hugepower' || ability === 'purepower' ? atk * 2 : atk, spa);
  const bulk = (hp + def + spd) / 3;
  const canSetup = pool.some((m) => SETUP_PHYS.has(m) || SETUP_SPEC.has(m));
  if (off < 85 && bulk >= off) return ROLE['Bulky Support'];
  if (off < 75 && spe >= 85) return ROLE['Fast Support'];
  if (canSetup) return spe >= 70 ? ROLE['Setup Sweeper'] : ROLE['Bulky Setup'];
  return spe >= 80 ? ROLE['Fast Attacker'] : bulk >= 90 ? ROLE['Bulky Attacker'] : ROLE.Wallbreaker;
}

/** Escolhe 4 golpes do pool: STAB + cobertura + utilidade conforme o papel. */
function pickMoves(pool: string[], variant: ActiveVariant, ability: string, style: Style, db: BrainDb): string[] {
  const { moves } = db;
  const [, atk, , spa] = variant.stats;
  const effAtk = ability === 'hugepower' || ability === 'purepower' ? atk * 2 : atk;
  const catW = (id: string) => {
    if (id === 'bodypress') return Math.pow(variant.stats[2] / Math.max(effAtk, spa), 1.6);
    if (id === 'foulplay') return 0.9;
    const mine = moves[id][2] === 'P' ? effAtk : spa;
    return Math.pow(mine / Math.max(effAtk, spa), 2.4);
  };
  const picked: string[] = [];
  const base = new Map<string, number>();
  for (const id of pool) {
    const mv = moves[id];
    if (!mv) continue;
    if (mv[2] !== 'T') base.set(id, movePower(id, moves, variant.types, ability) * catW(id));
  }
  const physical = [...base].filter(([id]) => moves[id][2] === 'P').reduce((m, [, v]) => Math.max(m, v), 0) >=
    [...base].filter(([id]) => moves[id][2] === 'S').reduce((m, [, v]) => Math.max(m, v), 0);

  const value = (id: string): number => {
    const mv = moves[id];
    if (!mv) return -1;
    const attacks = picked.filter((p) => moves[p][2] !== 'T');
    if (mv[2] === 'T') {
      if (id === 'curse' && variant.stats[5] >= 60) return 1; // perde Speed: só serve para quem já é lento
      const nStatus = picked.length - attacks.length;
      const has = (set: Set<string>) => picked.some((p) => set.has(p));
      let v = 0;
      if (SETUP_PHYS.has(id) || SETUP_SPEC.has(id)) {
        if (has(SETUP_PHYS) || has(SETUP_SPEC)) return 0;
        const fits = physical ? SETUP_PHYS.has(id) : SETUP_SPEC.has(id);
        const rank: Record<string, number> = { shellsmash: 30, dragondance: 25, quiverdance: 30, tailglow: 25, shiftgear: 25, victorydance: 25, swordsdance: 20, nastyplot: 20, calmmind: 12, bulkup: 8, coil: 8, geomancy: -20, growth: -30, honeclaws: -40, curse: variant.stats[5] < 55 ? 5 : -30, bellydrum: -25 };
        v = fits && style.setup ? 200 + (rank[id] || 0) : 20;
      } else if (SETUP_ANY.has(id)) v = style.setup ? 40 : 15;
      else if (RECOVERY.has(id)) v = has(RECOVERY) ? 0 : (style.support || style.bulky ? 150 : 55) - (id === 'rest' ? 90 : id === 'wish' ? 15 : 0);
      else if (HAZARDS.has(id)) v = has(HAZARDS) ? 70 : style.support ? 140 : 60;
      else if (id === 'spore') v = 190;
      else if (STATUS.has(id)) v = has(STATUS) ? 0 : style.support ? 110 - (id === 'hypnosis' || id === 'stunspore' ? 40 : 0) : 48;
      else if (PIVOT.has(id) || CLEAR.has(id)) v = style.support ? 105 : 50;
      else if (DISRUPT.has(id)) v = style.support ? 78 : 42;
      else v = 8;
      return attacks.length === 0 && picked.length >= 2 ? v * 0.2 : nStatus >= (style.support ? 3 : 1) ? v * 0.25 : v;
    }
    let v = base.get(id) || 0;
    const atkType = ATE[ability] && mv[1] === 'normal' ? ATE[ability] : mv[1];
    const same = attacks.some((p) => moves[p][1] === mv[1]);
    if (same) v *= mv[6] > 0 ? 0.7 : 0.22;
    else if (attacks.length) {
      // quantos tipos novos eu passo a acertar
      let gain = 0;
      for (const t of ALL_TYPES) {
        const before = Math.max(...attacks.map((p) => getAttackMultiplier(moves[p][1], [t])));
        gain += Math.max(0, Math.min(2, getAttackMultiplier(atkType, [t])) - before);
      }
      v *= 0.65 + gain * 0.075;
    }
    if (style.support && attacks.length >= 1) v *= 0.55;
    if (mv[6] > 0 && style.setup && variant.types.includes(mv[1])) v += 45;
    if (PIVOT.has(id)) v += 35;
    if (id === 'knockoff') v += 18;
    if (CLEAR.has(id)) v += style.support ? 60 : 25;
    return v;
  };
  while (picked.length < 4) {
    let best = '';
    let bv = 0.5;
    for (const id of pool) {
      if (picked.includes(id)) continue;
      const v = value(id);
      if (v > bv) { bv = v; best = id; }
    }
    if (!best) break;
    picked.push(best);
  }
  return picked;
}

function canEvolve(p: PokemonDetail): boolean {
  const find = (ns: PokemonDetail['evolutions']): boolean =>
    ns.some((n) => (n.id === p.id && n.children.length > 0) || find(n.children));
  return find(p.evolutions);
}

const SIGNATURE: Record<string, string> = {
  pikachu: 'Light Ball', cubone: 'Thick Club', marowak: 'Thick Club', marowakalola: 'Thick Club', kyogreprimal: 'Blue Orb', groudonprimal: 'Red Orb',
  zaciancrowned: 'Rusted Sword', zamazentacrowned: 'Rusted Shield', giratinaorigin: 'Griseous Core', dialgaorigin: 'Adamant Crystal', palkiaorigin: 'Lustrous Globe',
  ogerponwellspring: 'Wellspring Mask', ogerponhearthflame: 'Hearthflame Mask', ogerponcornerstone: 'Cornerstone Mask', latias: 'Soul Dew', latios: 'Soul Dew', necrozmaultra: 'Ultranecrozium Z'
};

function bestItem(p: PokemonDetail, v: ActiveVariant, ability: string, mvs: string[], style: Style, db: BrainDb): [string, string[], string] {
  const key = toId(v.showdownSlug);
  const has = (...ids: string[]) => ids.some((m) => mvs.includes(m));
  const cat = (c: string) => mvs.filter((m) => db.moves[m]?.[2] === c).length;
  const spe = v.stats[5];
  const phys = cat('P'), spec = cat('S'), status = cat('T');
  const rock = getAttackMultiplier('rock', v.types);
  if (db.sets.stones[key]) return [db.sets.stones[key], [], 'Obrigatório para Mega Evoluir em batalha.'];
  if (SIGNATURE[key]) return [SIGNATURE[key], ['Life Orb'], 'Item exclusivo da espécie: o ganho é maior que o de qualquer outro.'];
  if (ability === 'poisonheal') return ['Toxic Orb', [], 'Ativa Poison Heal: cura 12,5% por turno.'];
  if (ability === 'guts' || ability === 'toxicboost' || ability === 'flareboost') return [ability === 'toxicboost' || v.types.includes('fire') ? 'Toxic Orb' : 'Flame Orb', [], 'O status ativa a habilidade e aumenta seu dano em 50%.'];
  if (p.isParadox && /protosynthesis|quarkdrive/.test(ability)) return ['Booster Energy', ['Life Orb'], 'Ativa a habilidade na hora, sem precisar de sol ou Electric Terrain.'];
  if (canEvolve(p)) return ['Eviolite', ['Leftovers'], 'Ainda evolui: Eviolite dá +50% em Def e SpD.'];
  if (has('acrobatics') && !has('swordsdance')) return ['Flying Gem', ['Life Orb'], 'Acrobatics dobra de poder depois que o item é consumido.'];
  if (has('shellsmash')) return ['White Herb', ['Focus Sash'], 'Desfaz a queda de defesa do Shell Smash.'];
  if (has('bellydrum')) return ['Sitrus Berry', [], 'Recupera HP logo depois do Belly Drum.'];
  if (has('scaleshot', 'iciclespear', 'rockblast', 'bulletseed', 'pinmissile', 'tailslap', 'populationbomb') && ability !== 'skilllink') return ['Loaded Dice', ['Life Orb'], 'Golpes múltiplos acertam 4–5 vezes.'];
  if (rock >= 4) return ['Heavy-Duty Boots', ['Leftovers'], 'Leva 50% de Stealth Rock ao entrar; as botas zeram isso.'];
  if (ability === 'magicguard') return ['Life Orb', [], 'Magic Guard ignora a perda de HP do Life Orb.'];
  const pivots = mvs.filter((m) => PIVOT.has(m)).length;
  const pure = phys + spec >= 4 && (Math.min(phys, spec) === 0 || (Math.min(phys, spec) === 1 && pivots > 0));
  if (status === 0 && phys + spec >= 4 && !pure && !style.bulky) return ['Life Orb', ['Expert Belt'], '+30% em golpes físicos e especiais, sem travar.'];
  if (status === 0 && phys + spec >= 4) {
    if (style.bulky) return ['Assault Vest', ['Leftovers'], 'Sem golpes de status: +50% em SpD de graça.'];
    const physical = phys >= spec;
    const band = physical ? 'Choice Band' : 'Choice Specs';
    if (spe >= 65 && spe <= 100) return ['Choice Scarf', [band, 'Life Orb'], '+50% de Speed: passa a agir antes de quase todo mundo.'];
    return [band, ['Life Orb', 'Choice Scarf'], `+50% de ${physical ? 'Atk' : 'SpA'} imediato, sem gastar turno.`];
  }
  if (style.setup && !style.bulky) return ['Life Orb', ['Focus Sash', 'Lum Berry'], '+30% de dano sem travar o golpe; combina com setup.'];
  if (!style.support && !style.bulky) return ['Life Orb', ['Expert Belt'], '+30% em todos os golpes.'];
  if (v.types.includes('poison')) return ['Black Sludge', ['Rocky Helmet'], 'Cura 6,25% por turno (só tipo Poison pode usar).'];
  if (style.support && !style.bulky) return ['Focus Sash', ['Heavy-Duty Boots'], 'Garante ao menos uma ação antes de cair.'];
  if (rock >= 2) return ['Heavy-Duty Boots', ['Leftovers'], 'Entra e sai sem levar dano de Stealth Rock.'];
  return ['Leftovers', ['Rocky Helmet'], 'Cura 6,25% por turno e prolonga a luta.'];
}

/** O item ideal, ou o melhor substituto que exista no jogo escolhido. */
function pickItem(p: PokemonDetail, v: ActiveVariant, ability: string, mvs: string[], style: Style, db: BrainDb): [string, string[], string] {
  const [item, alts, why] = bestItem(p, v, ability, mvs, style, db);
  const ok = alts.filter(itemExists);
  if (itemExists(item)) return [item, ok, why];
  const dmg = mvs.filter((m) => db.moves[m]?.[2] !== 'T');
  const choice = dmg.length === mvs.length ? [dmg.filter((m) => db.moves[m][2] === 'P').length >= 2 ? 'Choice Band' : 'Choice Specs'] : [];
  const list = [...ok, ...choice, 'Life Orb', 'Leftovers'].filter(itemExists);
  return [list[0], list.slice(1, 3), ITEM_WHY[list[0]] || 'Melhor opção disponível neste jogo.'];
}

function pickSpread(v: ActiveVariant, ability: string, mvs: string[], style: Style, db: BrainDb): [string, Six] {
  const phys = mvs.filter((m) => db.moves[m]?.[2] === 'P' && m !== 'bodypress' && m !== 'foulplay').length;
  const spec = mvs.filter((m) => db.moves[m]?.[2] === 'S').length;
  const [, atk, def, spa, spd, spe] = v.stats;
  const physical = phys === spec ? (ability === 'hugepower' ? atk * 2 : atk) >= spa : phys > spec;
  const mixed = phys > 0 && spec > 0;
  const trick = mvs.includes('trickroom') || mvs.includes('gyroball');
  if (style.support) {
    const wallPhys = def >= spd;
    const minusAtk = phys === 0;
    const nat = wallPhys ? (minusAtk ? 'Bold' : 'Impish') : minusAtk ? 'Calm' : 'Careful';
    if (!style.bulky && spe >= 85 && Math.max(atk, spa) >= 100) return physical ? ['Jolly', [0, 252, 0, 0, 4, 252]] : ['Timid', [0, 0, 0, 252, 4, 252]];
    if (!style.bulky && spe >= 85) return [minusAtk ? 'Timid' : 'Jolly', [252, 0, 4, 0, 0, 252]];
    return [nat, wallPhys ? [252, 0, 252, 0, 4, 0] : [252, 0, 4, 0, 252, 0]];
  }
  const off: Six = physical ? [0, 252, 0, 0, 0, 0] : [0, 0, 0, 252, 0, 0];
  if (trick || (style.bulky && spe < 75) || spe < 50) {
    off[0] = 252; off[4] += 4;
    return [trick ? (physical ? 'Brave' : 'Quiet') : physical ? 'Adamant' : 'Modest', off];
  }
  off[5] = 252; off[physical ? 4 : 0] += 4;
  const wantSpeed = style.fast && spe >= 75;
  const nat = wantSpeed ? (mixed ? (physical ? 'Naive' : 'Hasty') : physical ? 'Jolly' : 'Timid') : mixed ? (physical ? 'Lonely' : 'Mild') : physical ? 'Adamant' : 'Modest';
  return [nat, off];
}

function defensiveTera(types: PokemonType[], ability: string): PokemonType {
  const weak = computeDefenseMatchups(types, ability);
  const list = [...weak.quadWeak, ...weak.weak];
  const score = (c: PokemonType) =>
    list.reduce((s, w) => s + (getAttackMultiplier(w, [c]) < 1 ? 3 : getAttackMultiplier(w, [c]) > 1 ? -4 : 0), 0) - computeDefenseMatchups([c], ability).weak.length;
  return (['steel', 'fairy', 'water', 'ghost', 'flying', 'ground', 'fire', 'dragon', 'poison', 'grass'] as PokemonType[])
    .filter((t) => !types.includes(t)).sort((a, b) => score(b) - score(a))[0];
}

function planText(mvs: string[], style: Style, item: string, db: BrainDb): string {
  const n = (id?: string) => (id && (db.moves[id]?.[8] || db.moves[id]?.[0])) || '';
  const setup = mvs.find((m) => SETUP_PHYS.has(m) || SETUP_SPEC.has(m));
  const haz = mvs.find((m) => HAZARDS.has(m));
  const rec = mvs.find((m) => RECOVERY.has(m));
  const piv = mvs.find((m) => PIVOT.has(m));
  const stat = mvs.find((m) => STATUS.has(m));
  const atk = mvs.filter((m) => db.moves[m]?.[2] !== 'T').slice(0, 2).map(n).join(' e ');
  if (setup) return `Entre contra um alvo que não te ameaça, use ${n(setup)} uma vez e varra com ${atk}.${rec ? ` ${n(rec)} dá mais turnos.` : ''}`;
  if (haz) return `Comece com ${n(haz)} e pressione com ${atk || 'o que tiver'}.${stat ? ` ${n(stat)} atrapalha quem tentar entrar.` : ''}`;
  if (/^Choice/.test(item)) return `Entre, escolha o golpe certo (o item trava nele) e saia quando o rival trocar${piv ? `; ${n(piv)} já troca batendo` : ''}.`;
  if (style.support) return `Segure o adversário${stat ? ` com ${n(stat)}` : ''}${rec ? ` e recupere HP com ${n(rec)}` : ''} enquanto o time se posiciona.`;
  return `Pressione desde o primeiro turno com ${atk}${piv ? ` e use ${n(piv)} para manter a vantagem` : ''}.`;
}

/** Devolve 1–4 builds para a variante; a primeira é a recomendada. */
export function getBuilds(p: PokemonDetail, v: ActiveVariant, db: BrainDb, opts: { levelCap?: number; /** formato de liga: só o que ele permite */ rule?: Rule } = {}): Build[] {
  const { rule } = opts;
  if (rule) { const r = rule.only(v); if (!r) return []; v = r; }
  const learn = reachable(v, opts.levelCap);
  const baseSlug = toId(p.slug);
  const key = toId(v.showdownSlug);
  const cosmetic = v.key !== 'base' && v.category !== 'mega' && v.category !== 'regional' && v.stats.join() === p.stats.join() && v.types.join() === p.types.join();
  const raw = [...(db.sets.sets[key] || (v.category === 'gmax' || cosmetic || /bias$|totem$/.test(key) ? db.sets.sets[baseSlug] : undefined) || [])];
  // os sets oficiais do formato vêm antes dos gerais
  if (rule) raw.unshift(...rule.sets(key));
  const abilityIds = v.abilities.map((a) => a.id);
  const out: Build[] = [];
  const seen = new Set<string>();

  const push = (b0: Build) => {
    const b = rule ? rule.fix(v.showdownSlug, b0) : b0;
    const sig = [...b.moves].sort().join() + b.item;
    const twin = out.some((o) => o.item === b.item && o.moves.filter((m) => b.moves.includes(m)).length >= 3);
    if (b.moves.length && !seen.has(sig) && !twin) { seen.add(sig); out.push(b); }
  };
  const known = [...learn.keys()].filter((m) => db.moves[m]);
  const good = known.filter((m) => !BAD.has(m));
  const autoPool = good.length >= 4 ? good : known;

  for (const r of raw) {
    // Megas: a habilidade do set é a da forma base; usamos a da própria Mega.
    const ability = (v.category !== 'mega' && r.a.find((a) => abilityIds.includes(a))) || bestAbility(v, db);
    const pool = (r.p || []).filter((m) => m !== 'terablast' && learn.has(m) && db.moves[m]);
    let mvs: string[];
    let style = (r.r && ROLE[r.r]) || inferStyle(v, r.m?.flat() || pool, ability);
    if (r.m) {
      mvs = [];
      for (const slot of r.m) {
        const hit = slot.find((m) => m !== 'terablast' && learn.has(m) && db.moves[m] && !mvs.includes(m));
        if (hit) mvs.push(hit);
      }
      const setup = mvs.some((m) => SETUP_PHYS.has(m) || SETUP_SPEC.has(m));
      const nStat = mvs.filter((m) => db.moves[m][2] === 'T').length;
      const e = r.e!;
      style = setup ? (e[5] >= 200 ? ROLE['Setup Sweeper'] : ROLE['Bulky Setup']) : nStat >= 2 ? (e[5] >= 200 ? ROLE['Fast Support'] : ROLE['Bulky Support']) : e[0] >= 200 ? ROLE['Bulky Attacker'] : e[5] >= 200 ? ROLE['Fast Attacker'] : ROLE.Wallbreaker;
      if (mvs.length < 3) continue;
    } else {
      if (pool.length < 3) continue;
      mvs = pickMoves(pool, v, ability, style, db);
    }
    if (mvs.length < 4) mvs = [...mvs, ...pickMoves(autoPool, v, ability, style, db).filter((m) => !mvs.includes(m))].slice(0, 4);
    const [autoItem, alts, why] = pickItem(p, v, ability, mvs, style, db);
    const forced = db.sets.stones[key];
    const item = forced || r.i?.find((x) => x && itemExists(x)) || autoItem;
    const [nat, evs] = r.n && r.e ? [r.n, r.e] : pickSpread(v, ability, mvs, style, db);
    const altMoves = [...new Set([...(r.m?.flat() || []), ...pool])].filter((m) => m !== 'terablast' && !mvs.includes(m) && learn.has(m)).slice(0, 4);
    push({
      title: style.label, source: 'pro', ability, item,
      itemAlt: [...new Set([...(r.i || []).slice(1), ...(item === autoItem ? alts : [autoItem])])].filter((x) => x && x !== item && itemExists(x)).slice(0, 2),
      itemWhy: item === autoItem ? why : ITEM_WHY[item] || 'Escolha padrão dos jogadores competitivos para este set.',
      nature: nat, evs, tera: (r.t?.[0]?.toLowerCase() as PokemonType) || null, moves: mvs, altMoves, plan: planText(mvs, style, item, db)
    });
    if (out.length >= 4) break;
  }

  if (out.length < 2 && autoPool.length) {
    const ability = bestAbility(v, db);
    const style = inferStyle(v, autoPool, ability);
    const mvs = pickMoves(autoPool, v, ability, style, db);
    const [item, alts, why] = pickItem(p, v, ability, mvs, style, db);
    const [nat, evs] = pickSpread(v, ability, mvs, style, db);
    const altMoves = pickMoves(autoPool.filter((m) => !mvs.includes(m)), v, ability, style, db);
    push({ title: style.label, source: 'auto', ability, item, itemAlt: alts, itemWhy: why, nature: nat, evs, tera: defensiveTera(v.types, ability), moves: mvs, altMoves, plan: planText(mvs, style, item, db) });
  }
  // Quem bate forte abre com o set ofensivo; suporte vira alternativa.
  if (Math.max(v.stats[1], v.stats[3]) >= 100) out.sort((a, b) => Number(/^(Suporte|Staller)/.test(a.title)) - Number(/^(Suporte|Staller)/.test(b.title)));
  if (rule?.def.noTera) return out;
  for (const b of out) b.tera = !game.tera ? null : b.tera && TYPE_META[b.tera] ? b.tera : defensiveTera(v.types, b.ability);
  return out;
}

const ITEM_WHY: Record<string, string> = {
  'Heavy-Duty Boots': 'Ignora Stealth Rock, Spikes e afins ao entrar em campo.',
  Leftovers: 'Cura 6,25% por turno e prolonga a luta.',
  'Choice Band': '+50% de Atk imediato, mas trava no primeiro golpe.',
  'Choice Specs': '+50% de SpA imediato, mas trava no primeiro golpe.',
  'Choice Scarf': '+50% de Speed, mas trava no primeiro golpe.',
  'Life Orb': '+30% de dano em todos os golpes.',
  'Expert Belt': '+20% em golpes super efetivos.',
  'Rocky Helmet': 'Quem encosta perde 1/6 do HP.',
  'Assault Vest': '+50% de SpD, mas só permite golpes de dano.',
  'Focus Sash': 'Com HP cheio, sobrevive a qualquer golpe único.',
  'Air Balloon': 'Imune a Ground até levar o primeiro golpe.',
  'Lum Berry': 'Cura um status na hora: um turno de setup seguro.',
  'Booster Energy': 'Ativa Protosynthesis/Quark Drive na hora.',
  'Loaded Dice': 'Golpes múltiplos acertam 4–5 vezes.',
  'Weakness Policy': '+2 em Atk e SpA ao levar golpe super efetivo.',
  'Covert Cloak': 'Anula efeitos secundários (flinch, queimadura, Salt Cure).',
  'Light Clay': 'Reflect e Light Screen duram 8 turnos.'
};

export function variantOf(p: PokemonDetail, key = 'base'): ActiveVariant {
  const vs = buildVariantsList(p);
  return vs.find((v) => v.key === key) || vs[0];
}

export const TIER_SCORE: Record<string, number> = { AG: 100, Uber: 95, OU: 85, UUBL: 80, UU: 74, RUBL: 70, RU: 65, NUBL: 61, NU: 57, PUBL: 53, PU: 50, ZUBL: 45, ZU: 40, NFE: 25, LC: 12 };
export const tierOf = (slug: string, db: BrainDb) => db.sets.tiers[toId(slug)] || '';
