import type { ActiveVariant, DexIndexItem, PokemonType } from '../types/pokemon';
import { loadFormatsDb } from '../data/dataStore';
import { toId, type Build, type Six } from './builds';

/*
 * Formatos de liga: quem pode, o que é banido e o que se encontra de verdade em cada um.
 * As listas seguem o Pokémon Showdown (config/formats.ts); os dados saem de scripts/build-tiers.mjs.
 */
export interface FormatSet { m: string[][]; a: string[]; i: string[]; n: string; e: Six; t: string[] }
export interface FormatsDb {
  at: string; who: Record<string, [number, string]>; need: Record<string, string[]>; gen9: Record<string, string>; nat: Record<string, string>;
  oldMoves: string[]; oldItems: string[]; cant: Record<string, string[]>; top: Record<string, [string, number][]>; sets: Record<string, Record<string, FormatSet[]>>;
}
export type FormatKey = 'ag' | 'ubers' | 'ou' | 'uu' | 'ru' | 'nu' | 'pu' | 'zu' | 'lc' | 'monotype' | 'ndubers' | 'ndou' | 'nduu' | 'ndru';

const w = (s: string) => s.split(' ').filter(Boolean);
/** do mais forte para o mais fraco */
const ORDER = ['AG', 'Uber', 'OU', 'UUBL', 'UU', 'RUBL', 'RU', 'NUBL', 'NU', 'PUBL', 'PU', 'ZUBL', 'ZU', 'NFE', 'LC'];
const OHKO = w('fissure guillotine horndrill sheercold'), EVADE = w('acupressure minimize doubleteam'), DODGE = w('brightpowder laxincense');
const SLEEP = w('darkvoid grasswhistle hypnosis lovelykiss sing sleeppowder spore yawn');
interface Def { label: string; about: string; /** tier mais alta permitida */ cap: string; nat?: boolean; noTera?: boolean; species?: string[]; moves: string[]; items: string[]; abilities: string[] }
const OU: Omit<Def, 'label' | 'about' | 'cap'> = { moves: [...OHKO, ...EVADE, ...SLEEP, ...w('batonpass lastrespects shedtail terablast')], items: [...DODGE, ...w('kingsrock razorfang')], abilities: w('arenatrap moody shadowtag sandveil snowcloak') };
const RU = { ...OU, items: [...OU.items, 'lightclay'] };
const NU = { ...OU, items: [...RU.items, 'quickclaw'], abilities: [...OU.abilities, 'drought', 'grassysurge'] };
const PU = { ...NU, items: [...NU.items, 'damprock'] };
const ND: Omit<Def, 'label' | 'about' | 'cap'> = { nat: true, noTera: true, moves: [...OHKO, ...EVADE, ...w('assist batonpass lastrespects shedtail')], items: [...DODGE, ...w('kingsrock quickclaw razorfang')], abilities: w('arenatrap moody powerconstruct shadowtag sandveil snowcloak') };
const NDUU = { ...ND, items: [...ND.items, 'lightclay'], abilities: [...ND.abilities, 'drizzle', 'drought'] };
const LC_OUT = w('basculinwhitestriped cutiefly diglett dunsparce duraludon flittle gastly girafarig gligar magby meditite misdreavus murkrow porygon qwilfishhisui rufflet scraggy scyther shellder sneasel sneaselhisui snivy stantler torchic voltorbhisui vullaby vulpix vulpixalola yanma');
const MONO_OUT = w('annihilape arceus baxcalibur calyrexice calyrexshadow chiyu chienpao blaziken deoxys deoxysattack dialga dialgaorigin espathra eternatus giratina giratinaorigin gliscor gougingfire groudon hooh ironbundle kingambit koraidon kyogre kyuremblack kyuremwhite lugia lunala magearna mewtwo miraidon necrozmadawnwings necrozmaduskmane palafin palkia palkiaorigin rayquaza reshiram shayminsky solgaleo ursalunabloodmoon urshifu zacian zaciancrowned zamazenta zamazentacrowned zekrom');

const PAST = 'Sem Mega, Z-Move, Dynamax nem Pokémon que não existe na Gen 9.';
export const FORMATS: Record<FormatKey, Def> = {
  ubers: { label: 'Ubers', cap: 'Uber', about: `Lendários fortes liberados; só Miraidon e Calyrex-Shadow ficam de fora. ${PAST} Tera liberado.`, moves: [...OHKO, ...EVADE, ...w('batonpass lastrespects')], items: [...DODGE, ...w('kingsrock razorfang')], abilities: ['moody'] },
  ou: { label: 'OU', cap: 'OU', about: `O formato padrão: fora quem é Uber. ${PAST} Golpes de dormir também são banidos.`, ...OU },
  uu: { label: 'UU', cap: 'UU', about: `Fora quem é OU ou UUBL para cima. ${PAST}`, ...OU },
  ru: { label: 'RU', cap: 'RU', about: `Fora quem é UU ou RUBL para cima, e Light Clay. ${PAST}`, ...RU },
  nu: { label: 'NU', cap: 'NU', about: `Fora quem é RU ou NUBL para cima. Drought e Grassy Surge são banidas. ${PAST}`, ...NU },
  pu: { label: 'PU', cap: 'PU', about: `Fora quem é NU ou PUBL para cima. ${PAST}`, ...PU },
  zu: { label: 'ZU', cap: 'ZU', about: `Só os menos usados: fora quem é PU ou ZUBL para cima. Unburden é banida. ${PAST}`, ...PU, items: [...PU.items, 'heatrock'], abilities: [...PU.abilities, 'unburden'] },
  lc: { label: 'LC (Little Cup)', cap: 'LC', about: 'Só Pokémon na primeira fase que ainda evoluem, no nível 5.', species: LC_OUT, moves: [...OHKO, ...EVADE, ...w('batonpass stickyweb')], items: [...DODGE, 'heatrock'], abilities: ['moody'] },
  ag: { label: 'AG (tudo liberado)', cap: 'AG', about: `Quase sem banimentos. ${PAST}`, moves: [], items: [], abilities: [] },
  monotype: { label: 'Monotype da Smogon', cap: 'AG', about: `O time todo divide um tipo, e há uma lista própria de banidos. ${PAST} Sem Tera.`, noTera: true, species: MONO_OUT, moves: [...OHKO, ...EVADE, ...w('batonpass lastrespects shedtail')], items: [...DODGE, ...w('boosterenergy damprock focusband kingsrock quickclaw razorfang smoothrock')], abilities: w('moody shadowtag sandveil snowcloak') },
  ndubers: { label: 'National Dex Ubers', cap: 'Uber', about: 'Com Mega e Pokémon de todas as gerações. Lendários fortes liberados.', nat: true, species: ['shedinja'], moves: [...OHKO, ...EVADE, ...w('assist batonpass')], items: DODGE, abilities: [] },
  ndou: { label: 'National Dex OU', cap: 'OU', about: 'Com Mega e Pokémon de todas as gerações. Fora quem é Uber. Sem Tera.', ...ND },
  nduu: { label: 'National Dex UU', cap: 'UU', about: 'Com Mega e Pokémon de todas as gerações. Fora quem é OU ou UUBL para cima. Sem Tera.', ...NDUU },
  ndru: { label: 'National Dex RU', cap: 'RU', about: 'Com Mega e Pokémon de todas as gerações. Fora quem é UU ou RUBL para cima. Sem Tera.', ...NDUU, items: [...NDUU.items, 'slowbronite'] }
};
export const GROUPS: [string, FormatKey[]][] = [['Gen 9', ['ubers', 'ou', 'uu', 'ru', 'nu', 'pu', 'zu', 'lc', 'ag', 'monotype']], ['National Dex (com Mega)', ['ndubers', 'ndou', 'nduu', 'ndru']]];

export class Rule {
  readonly def: Def;
  private tiers: Record<string, string>;
  private ranks: Map<string, number>;
  private slugs: Map<string, string>;
  private out: { moves: Set<string>; items: Set<string>; abilities: Set<string>; species: Set<string> };
  constructor(readonly key: FormatKey, readonly db: FormatsDb) {
    const d = (this.def = FORMATS[key]);
    this.tiers = d.nat ? db.nat : db.gen9;
    this.ranks = new Map(db.top[key].map(([k], i) => [k, i]));
    this.slugs = new Map(Object.entries(db.who).map(([k, [id, form]]) => [`${id}:${form}`, k]));
    this.out = { moves: new Set([...d.moves, ...(d.nat ? [] : db.oldMoves)]), items: new Set([...d.items, ...(d.nat ? [] : db.oldItems)]), abilities: new Set(d.abilities), species: new Set(d.species) };
  }
  get label() { return this.def.label; }
  slugOf(id: number, form: string): string { return this.slugs.get(`${id}:${form}`) || (/gmax|eternamax/.test(form) ? '' : this.slugs.get(`${id}:base`) || ''); }
  tier(slug: string): string { return this.tiers[toId(slug)] || ''; }
  /** Por que este Pokémon não entra; vazio quando pode. */
  barred(slug: string): string {
    const k = toId(slug), t = this.tier(k);
    if (!t) return /mega[xyz]?$|primal$/.test(k) ? 'Mega não existe na Gen 9' : this.def.nat ? 'não entra no National Dex' : 'não existe na Gen 9';
    // um banido vale para as formas dele que não têm regra própria
    if (this.out.species.has(k) || (k.startsWith('arceus') && this.out.species.has('arceus'))) return `é banido em ${this.label}`;
    if (this.key === 'lc') return t === 'LC' ? '' : 'não é de primeira fase';
    return ORDER.indexOf(t) < ORDER.indexOf(this.def.cap) ? `é ${t}, acima de ${this.label}` : '';
  }
  allows(slug: string) { return !this.barred(slug); }
  moveOut(slug: string, m: string): string {
    if (this.def.moves.includes(m)) return 'é banido';
    if (this.out.moves.has(m)) return 'não existe na Gen 9';
    return !this.def.nat && this.db.cant[toId(slug)]?.includes(m) ? 'ele não aprende na Gen 9' : '';
  }
  itemOut(name: string): string { const k = toId(name); return this.def.items.includes(k) ? 'é banido' : this.out.items.has(k) ? 'não existe na Gen 9' : ''; }
  abilityOut(a: string): string { return this.out.abilities.has(a) ? 'é banida' : ''; }
  /** A forma só com o que a regra deixa usar; null se ela não entra. */
  only(v: ActiveVariant): ActiveVariant | null {
    if (!this.allows(v.showdownSlug)) return null;
    const ok = (m: string) => !this.moveOut(v.showdownSlug, m), abilities = v.abilities.filter((a) => !this.abilityOut(a.id));
    if (!abilities.length) return null;
    const m = v.moves;
    return { ...v, abilities, moves: { ...m, levelUp: m.levelUp.filter((x) => ok(x[1])), tm: m.tm.filter(ok), evolution: m.evolution.filter(ok), egg: m.egg.filter(ok), tutor: m.tutor.filter(ok) } };
  }
  /** Item obrigatório da forma, ou troca o que a regra proíbe. */
  fix<B extends Build>(slug: string, b: B): B {
    const must = this.db.need[toId(slug)]?.find((i) => !this.itemOut(i)), alts = b.itemAlt.filter((i) => !this.itemOut(i));
    const item = must || (!this.itemOut(b.item) ? b.item : alts[0] || 'Leftovers');
    return { ...b, item, itemAlt: must ? [] : alts.filter((i) => i !== item), itemWhy: item === b.item ? b.itemWhy : must ? 'Esta forma só existe segurando este item.' : 'O item de costume não é permitido neste formato.', tera: this.def.noTera ? null : b.tera };
  }
  rank(slug: string): number | undefined { return this.ranks.get(toId(slug)); }
  sets(slug: string): FormatSet[] { return this.db.sets[this.key][toId(slug)] || []; }
  /** Quem é usado de verdade no formato e está dentro dele, do mais comum ao menos. */
  common(limit: number): { pokemonId: number; form: string }[] {
    return this.db.top[this.key].filter(([k]) => this.db.who[k] && this.allows(k)).slice(0, limit).map(([k]) => ({ pokemonId: this.db.who[k][0], form: this.db.who[k][1] }));
  }
  /** Candidatos para montar: os mais usados primeiro, depois os mais fortes que a regra aceita. */
  pool(dex: DexIndexItem[], o: { type?: PokemonType; limit?: number } = {}): { pokemonId: number; form: string }[] {
    const by = new Map(dex.map((p) => [p.id, p]));
    return Object.entries(this.db.who).flatMap(([k, [id, form]]) => {
      const p = by.get(id), r = this.rank(k);
      if (!p || !this.allows(k) || (o.type && !(p.allTypes || p.types).includes(o.type))) return [];
      if (r === undefined && p.isFinalStage === false && this.key !== 'lc') return [];
      return [{ pokemonId: id, form, s: r !== undefined ? 2000 - r : p.bst - ORDER.indexOf(this.tier(k)) * 20 }];
    }).sort((a, b) => b.s - a.s).slice(0, o.limit ?? 70).map(({ pokemonId, form }) => ({ pokemonId, form }));
  }
}

const made = new Map<string, Promise<Rule>>();
export function ruleFor(key: FormatKey): Promise<Rule> {
  if (!made.has(key)) made.set(key, loadFormatsDb().then((db) => new Rule(key, db)).catch((e) => { made.delete(key); throw e; }));
  return made.get(key)!;
}

export interface Issue { i: number; kind: 'mon' | 'set'; text: string }
type S = { pokemonId: number; variantKey: string; name: string; itemId: string; abilityId: string; moves: string[]; tera?: string | null } | null;
/** Tudo que impede o time de entrar no formato. `say` traduz golpes, itens e habilidades. */
export function checkTeam(slots: S[], r: Rule, say: { move(id: string): string; item(id: string): string; ability(id: string): string }, types?: (i: number) => PokemonType[] | undefined): Issue[] {
  const out: Issue[] = [], seen = new Map<number, string>();
  slots.forEach((s, i) => {
    if (!s) return;
    const k = r.slugOf(s.pokemonId, s.variantKey), why = k ? r.barred(k) : 'não entra neste formato', add = (kind: Issue['kind'], text: string) => out.push({ i, kind, text });
    if (why) { add('mon', `${s.name}: ${why}.`); return; }
    if (seen.has(s.pokemonId)) add('mon', `${s.name}: só pode um de cada espécie.`);
    seen.set(s.pokemonId, s.name);
    for (const m of s.moves) { const x = m && r.moveOut(k, m); if (x) add('set', `${s.name}: ${say.move(m)}, ${x}.`); }
    const item = s.itemId && say.item(s.itemId), bad = item && r.itemOut(item), must = r.db.need[k];
    if (bad) add('set', `${s.name}: ${item} ${bad}.`);
    else if (must && !must.some((x) => toId(x) === toId(item || ''))) add('set', `${s.name}: esta forma precisa segurar ${must.find((x) => !r.itemOut(x)) || must[0]}.`);
    if (s.abilityId && r.abilityOut(s.abilityId)) add('set', `${s.name}: a habilidade ${say.ability(s.abilityId)} é banida.`);
  });
  if (r.key === 'monotype' && types) {
    const all = slots.flatMap((s, i) => (s && types(i) ? [types(i)!] : []));
    if (all.length > 1 && !all[0].some((t) => all.every((x) => x.includes(t)))) out.push({ i: -1, kind: 'mon', text: 'O time não divide um mesmo tipo.' });
  }
  return out;
}

/** Formato citado numa pergunta. "ou" só conta em maiúsculas ou depois de "tier"/"formato". */
export function formatIn(raw: string, plain: string): FormatKey | undefined {
  const nd = /\b(national ?dex|nat ?dex|natdex)\b/.test(plain);
  const t = /\bubers?\b/.test(plain) ? 'ubers' : (/\bOU\b/.test(raw) && raw !== raw.toUpperCase()) || /\b(tier|formato|regra|gen ?9) ou\b/.test(plain) ? 'ou' : plain.match(/\b(uu|ru|nu|pu|zu)\b/)?.[1] || (/\blittle cup\b/.test(plain) || /\bLC\b/.test(raw) ? 'lc' : /\banything goes\b/.test(plain) || /\bAG\b/.test(raw) ? 'ag' : '');
  if (nd) return (`nd${t && `nd${t}` in FORMATS ? t : 'ou'}`) as FormatKey;
  return (t || undefined) as FormatKey | undefined;
}
