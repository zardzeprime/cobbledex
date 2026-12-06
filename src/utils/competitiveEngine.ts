import {
  ALL_TYPES,
  TYPE_META,
  computeDefenseMatchups,
  getAttackMultiplier,
  getSuperEffectiveTypesAgainst
} from '../data/typesChart';
import type {
  AbilitiesDatabase,
  ActiveVariant,
  MovesDatabase,
  PokemonDetail,
  PokemonType
} from '../types/pokemon';

export interface RecommendedMove {
  id: string;
  name: string;
  enName?: string;
  type: PokemonType;
  category: 'P' | 'S' | 'T';
  power: number;
  accuracy: number;
  pp: number;
  source: string;
  tag: 'STAB' | 'Cobertura' | 'Setup' | 'Suporte' | 'Prioridade';
  reason: string;
}

export interface TeraRecommendation {
  type: PokemonType;
  role: 'Ofensivo (Máximo Dano)' | 'Defensivo (Anula Fraquezas)';
  reason: string;
  weaknessDelta: string;
}

export interface CoverageAnswer {
  weaknessType: PokemonType;
  multiplier: number;
  bestMoves: {
    id: string;
    name: string;
    type: PokemonType;
    category: 'P' | 'S' | 'T';
    power: number;
    source: string;
  }[];
  synergyTip: string;
}

export interface StatProjection {
  label: string;
  key: 'hp' | 'atk' | 'def' | 'spa' | 'spd' | 'spe';
  base: number;
  ev: number;
  natureMod: 0.9 | 1 | 1.1;
  lv50: number;
  lv100: number;
}

export interface CompetitiveBuild {
  role: string;
  archetype: 'physical' | 'special' | 'mixed' | 'tank-phys' | 'tank-spec' | 'support';
  ability: { id: string; name: string; enName?: string; hidden: boolean; desc: string; reason: string };
  item: { name: string; enName?: string; reason: string };
  nature: { name: string; enName?: string; plus: string; minus: string; summary: string };
  evSpreadText: string;
  evs: [number, number, number, number, number, number];
  statProjections: StatProjection[];
  moves: RecommendedMove[];
  alternatives: RecommendedMove[];
  teraRecommendations: TeraRecommendation[];
  damageTips: string[];
  coverage: CoverageAnswer[];
  synergyTypes: PokemonType[];
  showdownExport: string;
}

const HELD_ITEM_PT: Record<string, string> = {
  'Life Orb': 'Orbe da Vida',
  'Choice Band': 'Faixa da Escolha',
  'Choice Specs': 'Lentes da Escolha',
  'Choice Scarf': 'Lenço da Escolha',
  'Leftovers': 'Sobras',
  'Heavy-Duty Boots': 'Botas Grossas',
  'Focus Sash': 'Cinta de Foco',
  'Rocky Helmet': 'Capacete Rochoso',
  'Black Sludge': 'Lodo Negro',
  'Flame Orb': 'Orbe Ardente',
  'Toxic Orb': 'Orbe Tóxico',
  'Eviolite': 'Eviolita',
  'Light Ball': 'Bola de Luz',
  'Thick Club': 'Osso Grosso',
  'Loaded Dice': 'Dado Carregado',
  'Booster Energy': 'Energia Impulsionadora',
  'Blue Orb': 'Orbe Azul',
  'Red Orb': 'Orbe Vermelho',
  'Rusted Sword': 'Espada Enferrujada',
  'Rusted Shield': 'Escudo Enferrujado',
  'Griseous Core': 'Núcleo Cinzento',
  'Adamant Crystal': 'Cristal Adamante',
  'Lustrous Globe': 'Globo Lustroso',
  'Wellspring Mask': 'Máscara da Nascente',
  'Hearthflame Mask': 'Máscara da Fornalha',
  'Cornerstone Mask': 'Máscara da Pedra Angular',
  'Rocky Helmet / Leftovers': 'Capacete Rochoso / Sobras',
  'Focus Sash / Heavy-Duty Boots': 'Cinta de Foco / Botas Grossas',
  'Life Orb / Heavy-Duty Boots (Dragon Ascent)': 'Orbe da Vida / Botas Grossas (Ascensão do Dragão)'
};

const NATURE_PT: Record<string, string> = {
  Jolly: 'Alegre',
  Adamant: 'Firme',
  Timid: 'Tímida',
  Modest: 'Modesta',
  Naive: 'Ingênua',
  Impish: 'Levada',
  Bold: 'Ousada',
  Careful: 'Cuidadosa',
  Calm: 'Calma'
};

function translateHeldItem(enName: string): { pt: string; en: string } {
  if (HELD_ITEM_PT[enName]) return { pt: HELD_ITEM_PT[enName], en: enName };
  return { pt: enName, en: enName };
}

// Well-known Mega Stones & Signature Held Items
const MEGA_STONE_OVERRIDES: Record<string, string> = {
  charizardmegax: 'Charizardite X',
  charizardmegay: 'Charizardite Y',
  mewtwomegax: 'Mewtwonite X',
  mewtwomegay: 'Mewtwonite Y',
  raichumegax: 'Raichunite X',
  raichumegay: 'Raichunite Y',
  kyogreprimal: 'Blue Orb',
  groudonprimal: 'Red Orb',
  rayquazamega: 'Life Orb / Heavy-Duty Boots (Dragon Ascent)',
  necrozmaultra: 'Ultranecrozium Z',
  zaciancrowned: 'Rusted Sword',
  zamazentacrowned: 'Rusted Shield',
  giratinaorigin: 'Griseous Core',
  dialgaorigin: 'Adamant Crystal',
  palkiaorigin: 'Lustrous Globe',
  ogerponwellspring: 'Wellspring Mask',
  ogerponhearthflame: 'Hearthflame Mask',
  ogerponcornerstone: 'Cornerstone Mask'
};

const PRIORITY_MOVES = new Set([
  'extremespeed', 'suckerpunch', 'bulletpunch', 'machpunch', 'aquajet',
  'iceshard', 'shadowsneak', 'accelerock', 'firstimpression', 'jetpunch',
  'thunderclap', 'vacuumwave', 'watershuriken', 'quickattack', 'grassyglide',
  'fakeout'
]);

const SETUP_PHYSICAL = new Set([
  'dragondance', 'swordsdance', 'shiftgear', 'shellsmash', 'bulkup',
  'coil', 'victorydance', 'bellydrum', 'curse', 'honeclaws', 'tidyup'
]);

const SETUP_SPECIAL = new Set([
  'quiverdance', 'nastyplot', 'shellsmash', 'calmmind', 'tailglow',
  'geomancy', 'torchsong', 'fierydance', 'takeheart', 'cosmicpower'
]);

const RECOVERY_MOVES = new Set([
  'recover', 'roost', 'softboiled', 'slackoff', 'synthesis', 'moonlight',
  'morningsun', 'shoreup', 'milkdrink', 'strengthsap', 'wish', 'leechseed', 'drainpunch', 'gigadrain'
]);

const UTILITY_MOVES = new Set([
  'stealthrock', 'spikes', 'toxicspikes', 'stickyweb', 'defog', 'rapidspin',
  'mortalspin', 'uturn', 'voltswitch', 'flipturn', 'partingshot', 'teleport',
  'knockoff', 'willowisp', 'thunderwave', 'toxic', 'spore', 'sleeppowder',
  'glare', 'taunt', 'encore', 'protect', 'substitute', 'trickroom', 'tailwind',
  'haze', 'whirlwind', 'roar', 'clearsmog', 'lightscreen', 'reflect', 'auroraveil', 'trick'
]);

const DRAWBACK_HEAVY = new Set([
  'hyperbeam', 'gigaimpact', 'blastburn', 'hydrocannon', 'frenzyplant',
  'rockwrecker', 'roaroftime', 'prismaticlaser', 'eternabeam', 'explosion',
  'selfdestruct', 'mistyexplosion', 'finalgambit', 'solarbeam', 'solarblade',
  'skyattack', 'skullbash', 'razorwind', 'bounce', 'dig', 'dive', 'fly',
  'phantomforce', 'shadowforce', 'focuspunch', 'lastresort', 'dreameater',
  'belch', 'uproar', 'outrage', 'thrash', 'petaldance', 'ragingfury'
]);

const MULTI_HIT_MOVES = new Set([
  'scaleshot', 'iciclespear', 'rockblast', 'bulletseed', 'pinmissile',
  'bonerush', 'tailslap', 'watershuriken', 'surgingstrikes', 'populationbomb',
  'tripleaxel', 'dualwingbeat', 'dragondarts', 'doubleironbash', 'tachyoncutter'
]);

function guessMegaStoneName(baseName: string, formName: string, key: string): string {
  if (MEGA_STONE_OVERRIDES[key]) return MEGA_STONE_OVERRIDES[key];
  const fn = formName.toLowerCase();
  const clean = baseName.replace(/[^a-zA-Z]/g, '');
  let stem = clean;
  if (clean.endsWith('e')) stem = clean.slice(0, -1);
  else if (clean.endsWith('y')) stem = clean.slice(0, -1) + 'i';
  const suffix = fn.includes('x') ? 'ite X' : fn.includes('y') ? 'ite Y' : fn.includes('z') ? 'ite Z' : 'ite';
  return `${stem}${suffix}`;
}

function calcStat(base: number, ev: number, iv: number, level: number, natureMod: number, isHp: boolean): number {
  if (isHp) {
    if (base === 1) return 1; // Shedinja
    return Math.floor(((2 * base + iv + Math.floor(ev / 4)) * level) / 100) + level + 10;
  }
  const raw = Math.floor(((2 * base + iv + Math.floor(ev / 4)) * level) / 100) + 5;
  return Math.floor(raw * natureMod);
}

function collectLearnsetWithSources(variant: ActiveVariant): Map<string, string> {
  const map = new Map<string, string>();
  for (const [lvl, id] of variant.moves.levelUp) {
    if (!map.has(id)) map.set(id, `Nv. ${lvl}`);
  }
  for (const id of variant.moves.evolution) {
    if (!map.has(id)) map.set(id, 'Evolução');
  }
  for (const id of variant.moves.tm) {
    if (!map.has(id)) map.set(id, 'TM');
  }
  for (const id of variant.moves.egg) {
    if (!map.has(id)) map.set(id, 'Egg Move');
  }
  for (const id of variant.moves.tutor) {
    if (!map.has(id)) map.set(id, 'Tutor');
  }
  return map;
}

function effectiveMovePower(
  moveId: string,
  mv: MovesDatabase[string],
  variantTypes: PokemonType[],
  abilityId: string
): number {
  const [, type, cat, rawPower, acc, , priority] = mv;
  if (cat === 'T' || rawPower <= 0) return 0;

  let power = rawPower;
  // Multi-hit expected power boost
  if (MULTI_HIT_MOVES.has(moveId)) {
    if (moveId === 'tripleaxel') power = 120;
    else if (moveId === 'surgingstrikes') power = 112;
    else if (moveId === 'populationbomb') power = 180;
    else if (moveId === 'dragondarts' || moveId === 'doubleironbash' || moveId === 'dualwingbeat' || moveId === 'tachyoncutter') power = rawPower * 2;
    else power = rawPower * 3.1;
  }
  if (moveId === 'facade') power = 95;
  if (moveId === 'acrobatics') power = 90;
  if (moveId === 'bodypress' || moveId === 'foulplay') power = 90;
  if (moveId === 'knockoff') power = 97.5;
  if (moveId === 'storedpower' || moveId === 'powertrip') power = 65;

  // Ability power boosts
  if (abilityId === 'technician' && rawPower <= 60) power *= 1.5;
  if (abilityId === 'sheerforce' && rawPower >= 60) power *= 1.25;
  if (abilityId === 'toughclaws' && cat === 'P') power *= 1.25;
  if (abilityId === 'strongjaw' && /fang|crunch|bite|jaw|fishious/.test(moveId)) power *= 1.5;
  if (abilityId === 'ironfist' && /punch|hammer|fist/.test(moveId)) power *= 1.2;
  if (abilityId === 'megalauncher' && /pulse|aura|origin/.test(moveId)) power *= 1.5;
  if (abilityId === 'sharpness' && /blade|cut|slash|cleave|ceaseless|sacredsword|aquacutter|kowtow|psyblade/.test(moveId)) power *= 1.5;
  if ((abilityId === 'pixilate' || abilityId === 'aerilate' || abilityId === 'refrigerate' || abilityId === 'galvanize') && type === 'normal') {
    power *= 1.8;
  }

  // STAB
  const isStab = variantTypes.includes(type);
  if (isStab) {
    power *= abilityId === 'adaptability' ? 2.0 : 1.5;
  }

  // Accuracy weighting (penalize <85% accuracy slightly)
  const effAcc = acc === 0 ? 100 : acc;
  if (effAcc < 100) {
    power *= Math.pow(effAcc / 100, 1.35);
  }

  // Priority bonus
  if (priority > 0) power += 22;

  // Heavy drawback penalty
  if (DRAWBACK_HEAVY.has(moveId)) {
    power *= moveId === 'outrage' || moveId === 'ragingfury' ? 0.85 : 0.45;
  }

  return power;
}

export function buildCompetitiveSetup(
  pokemon: PokemonDetail,
  variant: ActiveVariant,
  movesDb: MovesDatabase,
  abilitiesDb: AbilitiesDatabase
): CompetitiveBuild {
  const [hp, atk, def, spa, spd, spe] = variant.stats;
  const learnset = collectLearnsetWithSources(variant);
  const isMegaOrPrimal = variant.category === 'mega';
  const hasEvolutionChildren = (() => {
    const findNode = (nodes: PokemonDetail['evolutions']): boolean => {
      for (const n of nodes) {
        if (n.id === pokemon.id && n.children.length > 0) return true;
        if (findNode(n.children)) return true;
      }
      return false;
    };
    return findNode(pokemon.evolutions);
  })();

  // 1. Pick best ability by Showdown rating + stat synergy
  const scoredAbilities = variant.abilities.map((ab) => {
    const info = abilitiesDb[ab.id];
    const name = info?.[0] || ab.id;
    const enName = info?.[3] || name;
    const desc = info?.[1] || 'Habilidade característica da espécie.';
    let score = info?.[2] ?? 2;
    if (ab.id === 'hugepower' || ab.id === 'purepower' || ab.id === 'speedboost' || ab.id === 'protean' || ab.id === 'libero') score += 3;
    if (ab.id === 'intimidate' || ab.id === 'regenerator' || ab.id === 'magicguard' || ab.id === 'multiscale' || ab.id === 'unaware') score += 2.2;
    if (ab.id === 'drought' || ab.id === 'drizzle' || ab.id === 'sandstream' || ab.id === 'snowwarning') score += 2;
    if (ab.id === 'technician' || ab.id === 'sheerforce' || ab.id === 'adaptability' || ab.id === 'toughclaws' || ab.id === 'magicbounce') score += 1.8;
    if (ab.id === 'guts' && atk >= 85) score += 1.8;
    if (ab.id === 'solarpower' && spa >= 90) score += 1.4;
    if (ab.id === 'levitate') score += 1.5;
    if (ab.id === 'truant' || ab.id === 'slowstart' || ab.id === 'defeatist') score -= 4;
    return { ...ab, name, enName, desc, score };
  });
  scoredAbilities.sort((a, b) => b.score - a.score);
  const chosenAb = scoredAbilities[0] || {
    id: 'pressure',
    name: 'Pressão',
    enName: 'Pressure',
    hidden: false,
    desc: 'Aumenta o consumo de PP do oponente.',
    score: 2
  };

  // Effective Atk accounts for Huge Power / Pure Power
  const effAtk = chosenAb.id === 'hugepower' || chosenAb.id === 'purepower' ? atk * 1.85 : atk;
  const maxOffense = Math.max(effAtk, spa);
  const physBulk = hp + def;
  const specBulk = hp + spd;
  const totalBulk = hp + def + spd;

  // 2. Determine archetype & role
  let archetype: CompetitiveBuild['archetype'];
  let role: string;

  if (maxOffense >= 95 || (maxOffense >= 80 && spe >= 90) || (maxOffense >= totalBulk * 0.36)) {
    if (Math.abs(effAtk - spa) <= 10 && effAtk >= 95 && spa >= 95 && spe >= 85) {
      archetype = 'mixed';
      role = 'Wallbreaker Misto (Físico + Especial)';
    } else if (effAtk >= spa) {
      if (spe >= 85) {
        archetype = 'physical';
        role = 'Sweeper Físico Rápido';
      } else if (spe <= 55 && physBulk >= 155) {
        archetype = 'physical';
        role = 'Atacante Físico Bulky / Trick Room';
      } else {
        archetype = 'physical';
        role = 'Wallbreaker Físico';
      }
    } else {
      if (spe >= 85) {
        archetype = 'special';
        role = 'Sweeper Especial Rápido';
      } else if (spe <= 55 && specBulk >= 155) {
        archetype = 'special';
        role = 'Atacante Especial Bulky / Trick Room';
      } else {
        archetype = 'special';
        role = 'Wallbreaker Especial';
      }
    }
  } else if (spe >= 95 && [...learnset.keys()].some((m) => UTILITY_MOVES.has(m))) {
    archetype = 'support';
    role = 'Suporte Rápido / Controle & Pivô';
  } else if (def >= spd) {
    archetype = 'tank-phys';
    role = 'Muralha Física (Tank / Suporte)';
  } else {
    archetype = 'tank-spec';
    role = 'Muralha Especial (Tank / Suporte)';
  }

  // 3. Nature & EV Spread
  type NatureSpec = { name: string; plus: string; minus: string; plusIdx: number; minusIdx: number; summary: string };
  let nature: NatureSpec;
  let evs: [number, number, number, number, number, number];

  if (archetype === 'physical') {
    if (spe >= 75) {
      nature = { name: 'Jolly', plus: 'Spe', minus: 'SpA', plusIdx: 5, minusIdx: 3, summary: 'Maximiza Velocidade para ultrapassar ameaças ofensivas.' };
      evs = [0, 252, 0, 0, 4, 252];
    } else if (spe <= 50) {
      nature = { name: 'Adamant', plus: 'Atk', minus: 'SpA', plusIdx: 1, minusIdx: 3, summary: 'Maximiza dano físico bruto; excelente em times bulky ou Trick Room (ou Brave).' };
      evs = [252, 252, 0, 0, 4, 0];
    } else {
      nature = { name: 'Adamant', plus: 'Atk', minus: 'SpA', plusIdx: 1, minusIdx: 3, summary: 'Foco total em poder ofensivo físico com velocidade competitiva.' };
      evs = [4, 252, 0, 0, 0, 252];
    }
  } else if (archetype === 'special') {
    if (spe >= 75) {
      nature = { name: 'Timid', plus: 'Spe', minus: 'Atk', plusIdx: 5, minusIdx: 1, summary: 'Maximiza Velocidade para vencer duelos de speed tier e reduzir dano de Foul Play.' };
      evs = [0, 0, 0, 252, 4, 252];
    } else if (spe <= 50) {
      nature = { name: 'Modest', plus: 'SpA', minus: 'Atk', plusIdx: 3, minusIdx: 1, summary: 'Máximo poder especial aliado a alto HP para trocar golpes com folga.' };
      evs = [252, 0, 0, 252, 4, 0];
    } else {
      nature = { name: 'Modest', plus: 'SpA', minus: 'Atk', plusIdx: 3, minusIdx: 1, summary: 'Maximiza Ataque Especial para romper muralhas defensivas.' };
      evs = [4, 0, 0, 252, 0, 252];
    }
  } else if (archetype === 'mixed') {
    nature = { name: 'Naive', plus: 'Spe', minus: 'SpD', plusIdx: 5, minusIdx: 4, summary: 'Mantém ambos os ataques altos sem sacrificar a Velocidade máxima.' };
    evs = [0, 128, 0, 128, 0, 252];
  } else if (archetype === 'tank-phys') {
    nature =
      effAtk >= spa
        ? { name: 'Impish', plus: 'Def', minus: 'SpA', plusIdx: 2, minusIdx: 3, summary: 'Blindagem física máxima preservando ataques físicos e Body Press.' }
        : { name: 'Bold', plus: 'Def', minus: 'Atk', plusIdx: 2, minusIdx: 1, summary: 'Blindagem física máxima minimizando dano de confusão e Foul Play.' };
    evs = [252, 0, 252, 0, 4, 0];
  } else if (archetype === 'tank-spec') {
    nature =
      effAtk >= spa
        ? { name: 'Careful', plus: 'SpD', minus: 'SpA', plusIdx: 4, minusIdx: 3, summary: 'Absorve golpes especiais de alto impacto mantendo utilidade física.' }
        : { name: 'Calm', plus: 'SpD', minus: 'Atk', plusIdx: 4, minusIdx: 1, summary: 'Muralha especial ideal para neutralizar sweepers especiais.' };
    evs = [252, 0, 4, 0, 252, 0];
  } else {
    nature = { name: 'Timid', plus: 'Spe', minus: 'Atk', plusIdx: 5, minusIdx: 1, summary: 'Garante prioridade em hazards, controle de velocidade e pivots.' };
    evs = [252, 0, 4, 0, 0, 252];
  }

  // 4. Defense matchups & weaknesses
  const defense = computeDefenseMatchups(variant.types, chosenAb.id);
  const weakToRock = defense.multipliers.rock >= 4;
  const allWeaknesses: { type: PokemonType; mult: number }[] = [
    ...defense.quadWeak.map((t) => ({ type: t, mult: defense.multipliers[t] })),
    ...defense.weak.map((t) => ({ type: t, mult: defense.multipliers[t] }))
  ];

  // 5. Held Item recommendation
  const variantFullKey = `${pokemon.slug}${variant.key === 'base' ? '' : variant.key}`.toLowerCase();
  let item: { name: string; reason: string };

  if (isMegaOrPrimal) {
    const stone = guessMegaStoneName(pokemon.name, variant.label, variantFullKey);
    item = {
      name: stone,
      reason: `Item obrigatório no Cobblemon/Cobbleverse para ativar a forma ${variant.label} em batalha.`
    };
  } else if (MEGA_STONE_OVERRIDES[variantFullKey]) {
    item = {
      name: MEGA_STONE_OVERRIDES[variantFullKey],
      reason: `Item assinatura necessário para a forma ${variant.label}.`
    };
  } else if (pokemon.id === 25) {
    item = { name: 'Light Ball', reason: 'Dobra Ataque e Ataque Especial do Pikachu (×2.0 em todo dano).' };
  } else if (pokemon.id === 104 || pokemon.id === 105) {
    item = { name: 'Thick Club', reason: 'Dobra o Ataque físico, gerando poder devastador imediato.' };
  } else if (chosenAb.id === 'guts' || chosenAb.id === 'toxicboost') {
    item = { name: 'Flame Orb', reason: 'Ativa Guts (+50% Ataque) no 1º turno e garante imunidade a outros status.' };
  } else if (chosenAb.id === 'poisonheal') {
    item = { name: 'Toxic Orb', reason: 'Ativa Poison Heal curando 12,5% de HP por turno e bloqueando outros status.' };
  } else if (pokemon.isParadox && (chosenAb.id === 'protosynthesis' || chosenAb.id === 'quarkdrive')) {
    item = { name: 'Booster Energy', reason: 'Ativa imediatamente Protosynthesis/Quark Drive sem depender de clima/terreno.' };
  } else if (hasEvolutionChildren && totalBulk >= 165) {
    item = { name: 'Eviolite', reason: 'Multiplica Defesa e Defesa Especial por 1.5× por ainda possuir evolução.' };
  } else if (weakToRock) {
    item = { name: 'Heavy-Duty Boots', reason: 'Anula o dano de 50% de Stealth Rock ao entrar em campo (fraqueza 4× a Pedra).' };
  } else if (archetype === 'physical') {
    const hasMulti = [...learnset.keys()].some((m) => MULTI_HIT_MOVES.has(m) && movesDb[m]?.[2] === 'P');
    const hasSetup = [...learnset.keys()].some((m) => SETUP_PHYSICAL.has(m));
    if (hasMulti && (learnset.has('scaleshot') || learnset.has('iciclespear') || learnset.has('rockblast') || learnset.has('bulletseed'))) {
      item = { name: 'Loaded Dice', reason: 'Garante 4–5 acertos em golpes multi-hit, elevando o dano consistente.' };
    } else if (hasSetup) {
      item = { name: 'Life Orb', reason: 'Aumenta todo dano em +30% mantendo liberdade para usar setup e alternar golpes.' };
    } else if (spe >= 70 && spe <= 98) {
      item = { name: 'Choice Scarf', reason: 'Multiplica Velocidade por 1.5× para superar sweepers mais rápidos e fazer revenge kill.' };
    } else {
      item = { name: 'Choice Band', reason: 'Multiplica o Ataque Físico por 1.5× para poder imediato de wallbreaker.' };
    }
  } else if (archetype === 'special') {
    const hasSetup = [...learnset.keys()].some((m) => SETUP_SPECIAL.has(m));
    if (hasSetup) {
      item = { name: 'Life Orb', reason: 'Aumenta em +30% o dano especial após o setup sem travar o golpe.' };
    } else if (spe >= 70 && spe <= 98) {
      item = { name: 'Choice Scarf', reason: 'Aumenta Velocidade em 1.5× para dominar o ritmo da partida.' };
    } else {
      item = { name: 'Choice Specs', reason: 'Multiplica o Ataque Especial por 1.5× para máximo aproveitamento de dano.' };
    }
  } else if (archetype === 'mixed') {
    item = { name: 'Life Orb', reason: 'Amplifica +30% ambos os ataques (Físico e Especial) sem restrição de Choice.' };
  } else if (archetype === 'tank-phys') {
    item = {
      name: variant.types.includes('poison') ? 'Black Sludge' : 'Rocky Helmet / Leftovers',
      reason: 'Recuperação passiva por turno (Leftovers) ou punição de 16,7% em atacantes físicos (Rocky Helmet).'
    };
  } else if (archetype === 'tank-spec') {
    item = {
      name: variant.types.includes('poison') ? 'Black Sludge' : 'Leftovers',
      reason: 'Sustenta a longevidade da muralha especial com cura contínua de 6,25% HP/turno.'
    };
  } else {
    item = { name: 'Focus Sash / Heavy-Duty Boots', reason: 'Garante sobrevivência a 1 golpe fatal para aplicar hazards/suporte com segurança.' };
  }

  // 6. Select Best 4 Real Moves + Alternatives
  const preferredCat: 'P' | 'S' | 'M' =
    archetype === 'physical'
      ? 'P'
      : archetype === 'special'
      ? 'S'
      : archetype === 'mixed'
      ? 'M'
      : effAtk >= spa
      ? 'P'
      : 'S';

  const matchesPrefCat = (cat: 'P' | 'S' | 'T') => preferredCat === 'M' ? cat !== 'T' : cat === preferredCat;

  const attackingCandidates: (RecommendedMove & { score: number; coversWeaknesses: PokemonType[] })[] = [];
  const setupCandidates: (RecommendedMove & { score: number })[] = [];
  const supportCandidates: (RecommendedMove & { score: number })[] = [];

  for (const [mvId, source] of learnset.entries()) {
    const mv = movesDb[mvId];
    if (!mv) continue;
    const [name, type, cat, power, accuracy, pp, priority] = mv;
    const enName = mv[8] || name;

    if (cat === 'T') {
      if ((preferredCat === 'P' || preferredCat === 'M') && SETUP_PHYSICAL.has(mvId)) {
        const s = mvId === 'shellsmash' ? 100 : mvId === 'dragondance' || mvId === 'shiftgear' ? 96 : mvId === 'swordsdance' ? 92 : 82;
        setupCandidates.push({
          id: mvId, name, enName, type, category: cat, power, accuracy, pp, source, tag: 'Setup',
          reason: 'Amplifica ofensiva para varrer o time adversário.',
          score: s
        });
      } else if ((preferredCat === 'S' || preferredCat === 'M') && SETUP_SPECIAL.has(mvId)) {
        const s = mvId === 'shellsmash' || mvId === 'quiverdance' || mvId === 'geomancy' ? 100 : mvId === 'nastyplot' || mvId === 'tailglow' ? 94 : 84;
        setupCandidates.push({
          id: mvId, name, enName, type, category: cat, power, accuracy, pp, source, tag: 'Setup',
          reason: 'Multiplica Ataque Especial para derrubar muralhas.',
          score: s
        });
      } else if (RECOVERY_MOVES.has(mvId)) {
        supportCandidates.push({
          id: mvId, name, enName, type, category: cat, power, accuracy, pp, source, tag: 'Suporte',
          reason: 'Recuperação confiável de HP para sustentar trocas longas.',
          score: 95
        });
      } else if (UTILITY_MOVES.has(mvId)) {
        const utilScore =
          mvId === 'spore' || mvId === 'stealthrock' || mvId === 'stickyweb' || mvId === 'spikes'
            ? 92
            : mvId === 'willowisp' || mvId === 'thunderwave' || mvId === 'defog' || mvId === 'taunt' || mvId === 'partingshot'
            ? 86
            : 78;
        supportCandidates.push({
          id: mvId, name, enName, type, category: cat, power, accuracy, pp, source, tag: 'Suporte',
          reason: 'Controle de campo, status ou momentum estratégico.',
          score: utilScore
        });
      }
      continue;
    }

    if (!matchesPrefCat(cat)) continue;

    const effPow = effectiveMovePower(mvId, mv, variant.types, chosenAb.id);
    if (effPow < 35) continue;

    const isStab = variant.types.includes(type);
    const coversWeaknesses = allWeaknesses
      .filter((w) => getAttackMultiplier(type, [w.type]) > 1)
      .map((w) => w.type);

    const isPrio = priority > 0 || PRIORITY_MOVES.has(mvId);
    const tag: RecommendedMove['tag'] = isStab
      ? 'STAB'
      : isPrio
      ? 'Prioridade'
      : coversWeaknesses.length > 0
      ? 'Cobertura'
      : UTILITY_MOVES.has(mvId)
      ? 'Suporte'
      : 'Cobertura';

    let score = effPow;
    if (coversWeaknesses.length > 0 && !isStab) {
      score += coversWeaknesses.length * 24;
    }
    if (mvId === 'uturn' || mvId === 'voltswitch' || mvId === 'flipturn' || mvId === 'knockoff' || mvId === 'rapidspin') {
      score += 18;
    }

    const reason = isStab
      ? `STAB principal do tipo ${TYPE_META[type].pt} com alto rendimento de dano.`
      : coversWeaknesses.length > 0
      ? `Cobertura direta contra fraquezas (${coversWeaknesses.map((t) => TYPE_META[t].pt).join(', ')}).`
      : isPrio
      ? 'Golpe de prioridade para finalizar alvos rápidos.'
      : `Cobertura neutra/ofensiva complementar (${TYPE_META[type].pt}).`;

    attackingCandidates.push({
      id: mvId, name, enName, type, category: cat, power, accuracy, pp, source, tag, reason, score, coversWeaknesses
    });
  }

  attackingCandidates.sort((a, b) => b.score - a.score);
  setupCandidates.sort((a, b) => b.score - a.score);
  supportCandidates.sort((a, b) => b.score - a.score);

  const selected: RecommendedMove[] = [];
  const usedIds = new Set<string>();
  const usedAttackTypes = new Set<PokemonType>();

  const pushMove = (m: RecommendedMove | undefined) => {
    if (!m || usedIds.has(m.id) || selected.length >= 4) return false;
    usedIds.add(m.id);
    if (m.category !== 'T') usedAttackTypes.add(m.type);
    selected.push({
      id: m.id,
      name: m.name,
      enName: m.enName,
      type: m.type,
      category: m.category,
      power: m.power,
      accuracy: m.accuracy,
      pp: m.pp,
      source: m.source,
      tag: m.tag,
      reason: m.reason
    });
    return true;
  };

  if (archetype === 'tank-phys' || archetype === 'tank-spec' || archetype === 'support') {
    // 1 primary STAB/attack + recovery + 2 utility/coverage
    const bestStab = attackingCandidates.find((m) => m.tag === 'STAB') || attackingCandidates[0];
    pushMove(bestStab);
    const rec = supportCandidates.find((m) => RECOVERY_MOVES.has(m.id));
    pushMove(rec);
    for (const sup of supportCandidates) {
      if (selected.length >= 3) break;
      pushMove(sup);
    }
    const cov = attackingCandidates.find((m) => !usedIds.has(m.id) && !usedAttackTypes.has(m.type));
    pushMove(cov);
  } else {
    // Offensive build: 1 best STAB per type (up to 2) + best coverage against weaknesses + setup or 2nd coverage
    for (const t of variant.types) {
      const stab = attackingCandidates.find((m) => m.type === t && !usedIds.has(m.id));
      pushMove(stab);
    }
    // Best weakness-answering coverage move
    const weakCov = attackingCandidates.find(
      (m) => !usedIds.has(m.id) && !usedAttackTypes.has(m.type) && m.coversWeaknesses.length > 0
    );
    pushMove(weakCov);

    // Setup move if not Choice-locked
    const isChoice = item.name.startsWith('Choice ');
    if (!isChoice && setupCandidates.length > 0 && selected.length < 4) {
      pushMove(setupCandidates[0]);
    }
    // Fill remaining slots with diverse high-value coverage / priority / pivot
    for (const cand of attackingCandidates) {
      if (selected.length >= 4) break;
      if (!usedAttackTypes.has(cand.type)) pushMove(cand);
    }
  }

  // Ensure 4 moves if available
  for (const cand of [...attackingCandidates, ...supportCandidates, ...setupCandidates]) {
    if (selected.length >= 4) break;
    pushMove(cand);
  }

  const alternatives: RecommendedMove[] = [];
  for (const cand of [...setupCandidates, ...attackingCandidates, ...supportCandidates]) {
    if (alternatives.length >= 3) break;
    if (usedIds.has(cand.id)) continue;
    usedIds.add(cand.id);
    alternatives.push({
      id: cand.id,
      name: cand.name,
      enName: cand.enName,
      type: cand.type,
      category: cand.category,
      power: cand.power,
      accuracy: cand.accuracy,
      pp: cand.pp,
      source: cand.source,
      tag: cand.tag,
      reason: cand.reason
    });
  }

  // 7. Coverage analysis per weakness (4x and 2x)
  const coverage: CoverageAnswer[] = allWeaknesses.slice(0, 6).map(({ type: weakType, mult }) => {
    const counters = getSuperEffectiveTypesAgainst(weakType);
    const matching = [];
    for (const [mvId, source] of learnset.entries()) {
      const mv = movesDb[mvId];
      if (!mv) continue;
      const [name, type, cat, power, acc] = mv;
      if (cat === 'T' || power < 45) continue;
      if (!counters.includes(type)) continue;
      const catFit = matchesPrefCat(cat) ? 1.25 : 0.72;
      const effAcc = acc === 0 ? 100 : acc;
      const score = power * catFit * (effAcc / 100) * (DRAWBACK_HEAVY.has(mvId) ? 0.55 : 1);
      matching.push({ id: mvId, name, type, category: cat, power, source, score });
    }
    matching.sort((a, b) => b.score - a.score);
    const bestMoves = matching.slice(0, 3).map(({ score: _s, ...rest }) => rest);
    const counterNames = counters.slice(0, 3).map((c) => TYPE_META[c].pt).join(' / ');
    const synergyTip = bestMoves.length
      ? `Responda ${TYPE_META[weakType].pt} com golpes de ${[...new Set(bestMoves.map((m) => TYPE_META[m.type].pt))].join(' ou ')}.`
      : `Sem cobertura direta forte contra ${TYPE_META[weakType].pt}; leve um aliado com golpes de ${counterNames}.`;

    return { weaknessType: weakType, multiplier: mult, bestMoves, synergyTip };
  });

  // 8. Tera Type Recommendations (Offensive + Defensive)
  const primaryStabType = selected.find((m) => m.tag === 'STAB')?.type || variant.types[0];
  const offensiveTera: TeraRecommendation = {
    type: primaryStabType,
    role: 'Ofensivo (Máximo Dano)',
    reason: `Eleva o STAB de ${TYPE_META[primaryStabType].pt} de 1.5× para 2.0× (ou 2.25× com Adaptability), maximizando o burst de dano.`,
    weaknessDelta: `Converte o tipo defensivo para ${TYPE_META[primaryStabType].pt} puro.`
  };

  // Find best defensive Tera type that resists/immunes the Pokémon's worst weaknesses
  const defensiveCandidates: PokemonType[] = ['steel', 'fairy', 'water', 'ghost', 'flying', 'ground', 'fire', 'dragon', 'poison'];
  let bestDefTera: PokemonType = 'steel';
  let bestDefScore = -999;

  for (const candType of defensiveCandidates) {
    if (variant.types.length === 1 && variant.types[0] === candType) continue;
    let score = 0;
    for (const w of allWeaknesses) {
      const newMult = getAttackMultiplier(w.type, [candType]);
      if (newMult === 0) score += w.mult * 5;
      else if (newMult < 1) score += w.mult * 3.5;
      else if (newMult === 1) score += w.mult * 1;
      else score -= w.mult * 4;
    }
    const candMatch = computeDefenseMatchups([candType], chosenAb.id);
    score -= candMatch.weak.length * 1.1;
    score += candMatch.resist.length * 0.4 + candMatch.immune.length * 1.4;
    if (score > bestDefScore) {
      bestDefScore = score;
      bestDefTera = candType;
    }
  }

  const flippedWeaknesses = allWeaknesses
    .filter((w) => getAttackMultiplier(w.type, [bestDefTera]) < 1)
    .map((w) => TYPE_META[w.type].pt);

  const defensiveTera: TeraRecommendation = {
    type: bestDefTera,
    role: 'Defensivo (Anula Fraquezas)',
    reason: flippedWeaknesses.length
      ? `Transforma fraquezas críticas (${flippedWeaknesses.slice(0, 3).join(', ')}) em resistências ou imunidades para garantir turnos extras.`
      : `Perfil defensivo sólido com poucas fraquezas para virar confrontos desfavoráveis.`,
    weaknessDelta: flippedWeaknesses.length
      ? `Neutraliza/resiste: ${flippedWeaknesses.join(', ')}`
      : `Reduz vulnerabilidades gerais em campo.`
  };

  const teraRecommendations = [offensiveTera, defensiveTera];

  // 9. Best team synergy types (types that resist the Pokémon's weaknesses)
  const synergyScores: { type: PokemonType; score: number }[] = ALL_TYPES.map((t) => {
    let score = 0;
    for (const w of allWeaknesses) {
      const m = getAttackMultiplier(w.type, [t]);
      if (m === 0) score += w.mult * 3;
      else if (m < 1) score += w.mult * 2;
      else if (m > 1) score -= w.mult;
    }
    return { type: t, score };
  });
  synergyScores.sort((a, b) => b.score - a.score);
  const synergyTypes = synergyScores.filter((s) => s.score > 0).slice(0, 4).map((s) => s.type);

  // 10. Stat projections (Lv 50 & Lv 100)
  const statLabels: { label: string; key: StatProjection['key'] }[] = [
    { label: 'HP', key: 'hp' },
    { label: 'Atk', key: 'atk' },
    { label: 'Def', key: 'def' },
    { label: 'SpA', key: 'spa' },
    { label: 'SpD', key: 'spd' },
    { label: 'Spe', key: 'spe' }
  ];
  const statProjections: StatProjection[] = statLabels.map((s, idx) => {
    const natureMod: 0.9 | 1 | 1.1 = idx === nature.plusIdx ? 1.1 : idx === nature.minusIdx ? 0.9 : 1;
    return {
      label: s.label,
      key: s.key,
      base: variant.stats[idx],
      ev: evs[idx],
      natureMod,
      lv50: calcStat(variant.stats[idx], evs[idx], 31, 50, natureMod, idx === 0),
      lv100: calcStat(variant.stats[idx], evs[idx], 31, 100, natureMod, idx === 0)
    };
  });

  const evParts = statProjections.filter((s) => s.ev > 0).map((s) => `${s.ev} ${s.label}`);
  const evSpreadText = evParts.join(' / ');

  // 11. Damage Optimization Tips (using PT-BR Item & Nature names)
  const translatedItem = translateHeldItem(item.name);
  const ptNatureName = NATURE_PT[nature.name] || nature.name;

  const damageTips: string[] = [];
  const mainStab = selected.find((m) => m.tag === 'STAB');
  if (mainStab) {
    const stabMult = chosenAb.id === 'adaptability' ? '2.0×' : '1.5×';
    damageTips.push(
      `Priorize ${mainStab.name} como golpe principal (STAB ${stabMult}; sobe para 2.0× com Tera ${TYPE_META[mainStab.type].pt}).`
    );
  }
  damageTips.push(`Combine Nature ${ptNatureName} (${nature.name}, +${nature.plus}/-${nature.minus}) com ${translatedItem.pt} e spread ${evSpreadText} para extrair o teto estatístico.`);
  if (defense.quadWeak.length > 0) {
    damageTips.push(
      `Atenção redobrada à fraqueza 4× contra ${defense.quadWeak.map((t) => TYPE_META[t].pt).join(', ')} — use Tera ${TYPE_META[bestDefTera].pt} ou troque para um aliado resistente.`
    );
  } else {
    damageTips.push(
      `Use Tera ${TYPE_META[bestDefTera].pt} defensivamente para virar matchups difíceis sem perder pressão ofensiva.`
    );
  }

  // 12. Pokémon Showdown Paste Export (kept in standard Showdown English syntax for 1-click import!)
  const sdName = variant.key === 'base' ? pokemon.name : `${pokemon.name}-${variant.label}`;
  const cleanItemEn = translatedItem.en.split('/')[0].trim();
  const showdownLines = [
    `${sdName} @ ${cleanItemEn}`,
    `Ability: ${chosenAb.enName}`,
    `Tera Type: ${primaryStabType.charAt(0).toUpperCase() + primaryStabType.slice(1)}`,
    `EVs: ${evSpreadText}`,
    `${nature.name} Nature`,
    ...selected.map((m) => `- ${m.enName || m.name}`)
  ];

  return {
    role,
    archetype,
    ability: {
      id: chosenAb.id,
      name: chosenAb.name,
      enName: chosenAb.enName,
      hidden: chosenAb.hidden,
      desc: chosenAb.desc,
      reason: chosenAb.hidden
        ? 'Habilidade Oculta (Hidden Ability) de maior impacto competitivo para esta build.'
        : 'Melhor sinergia geral com os status e o papel da build.'
    },
    item: { name: translatedItem.pt, enName: translatedItem.en, reason: item.reason },
    nature: { name: ptNatureName, enName: nature.name, plus: nature.plus, minus: nature.minus, summary: nature.summary },
    evSpreadText,
    evs,
    statProjections,
    moves: selected,
    alternatives,
    teraRecommendations,
    damageTips,
    coverage,
    synergyTypes,
    showdownExport: showdownLines.join('\n')
  };
}
