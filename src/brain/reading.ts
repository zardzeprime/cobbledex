import type { ActiveVariant, DexIndexItem, PokemonDetail, PokemonType } from '../types/pokemon';
import { getTypeLabel } from '../data/typesChart';
import { NATURES, getBuilds, learnset, variantOf, type BrainDb, type Build } from './builds';
import { buildVariantsList } from '../utils/variantHelpers';
import { byNick, learnFace, learnNick, whoseFace, type Known } from './known';
import { matchName, type NameIndex, type OcrWord, type Spotted } from './screen';

/*
 * Entende o que a leitura da tela trouxe: em que tela o jogo está, qual é a forma do Pokémon,
 * e a natureza, habilidade e golpes dele. Tudo é comparado com listas fechadas (o que aquela
 * espécie pode ter), então um texto mal lido não vira informação inventada.
 */

/** O que desktop/ocr.cjs devolve sobre a tela. */
export type RawScene =
  | { kind: 'battle'; foe: number[] | null; ally: number[] | null; foeFace?: string | null; allyFace?: string | null; /** vida de 0 a 1, lida da barra */ hp?: { foe: number | null; mine: number | null }; /** menu de golpes aberto; `out`: sem PP */ moves?: { text: string; type: PokemonType; out: boolean }[] }
  | { kind: 'pc' | 'summary'; name: string; species: string; level: number | null; nature: string; ability: string; moves: string[]; types: PokemonType[]; colors: number[] | null }
  | { kind: 'wild' }
  | { kind: 'party'; party: { name: string; level: number | null }[] };

export type SceneKind = 'battle' | 'box' | 'party' | 'wild' | 'other';
export interface FormOption { id: string; label: string }
export interface ReadMon {
  id: number;
  name: string;
  level: number | null;
  form: string;
  /** false: mais de uma forma serve, vale perguntar */
  sure: boolean;
  forms: FormOption[];
  why?: string;
  nature?: string;
  ability?: string;
  moves: string[];
  /** golpes que dá para usar agora, lidos do menu da batalha */
  usable?: string[];
  side: 'foe' | 'mine' | 'wild';
}
export interface Reading { kind: SceneKind; mons: ReadMon[]; /** leu o nível, mas não o nome (ou o jogo mostra "???") */ hidden?: boolean; hp?: { foe: number | null; mine: number | null } }
export type FormColors = Record<string, Record<string, number[]>>;

const NATURE_PT: Record<string, string> = {
  Hardy: 'Destemida', Lonely: 'Solitária', Brave: 'Valente', Adamant: 'Rígida', Naughty: 'Teimosa', Docile: 'Dócil', Relaxed: 'Descontraída', Impish: 'Inquieta', Lax: 'Relaxada',
  Timid: 'Tímida', Hasty: 'Apressada', Serious: 'Séria', Jolly: 'Alegre', Naive: 'Ingênua', Modest: 'Modesta', Mild: 'Mansa', Bashful: 'Atrapalhada', Rash: 'Imprudente',
  Calm: 'Calma', Gentle: 'Gentil', Sassy: 'Atrevida', Careful: 'Cuidadosa', Quirky: 'Peculiar', Bold: 'Corajosa', Quiet: 'Quieta'
};

const plain = (s: string) => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9]/g, '');
function edits(a: string, b: string): number {
  let prev = Array.from({ length: b.length + 1 }, (_, i) => i);
  for (let i = 1; i <= a.length; i++) {
    const cur = [i];
    for (let j = 1; j <= b.length; j++) cur[j] = Math.min(prev[j] + 1, cur[j - 1] + 1, prev[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
    prev = cur;
  }
  return prev[b.length];
}
/** Item da lista mais parecido com o texto; nada quando há dúvida ou dois empatam. */
export function closest(text: string, list: [string, string[]][], slack = 0.34): string | undefined {
  const t = plain(text);
  if (t.length < 3) return undefined;
  let best: string | undefined, bd = Infinity, second = Infinity;
  for (const [key, names] of list) {
    const d = Math.min(...names.map((n) => { const p = plain(n); return p ? edits(t, p) / Math.max(p.length, t.length) : 9; }));
    if (d < bd) { second = bd; bd = d; best = key; } else if (d < second) second = d;
  }
  return bd <= slack && (bd === 0 || second - bd > 0.06) ? best : undefined;
}
const natureList: [string, string[]][] = Object.keys(NATURES).map((n) => [n, [n, NATURE_PT[n]]]);

/** Formas que mudam tipo, status ou habilidade. Fantasias e estampas não importam aqui. */
const REAL = /^(mega[xyz]?|primal|alola|galar|hisui|paldea[a-z]*|therian|origin|white|black|sky|attack|defense|speed|heat|wash|frost|fan|mow|dusk|midnight|crowned|bloodmoon|rapidstrike|hearthflame|wellspring|cornerstone)$/;
const BATTLE_ONLY = /^(mega|primal)/;
export const realForms = (p: PokemonDetail): ActiveVariant[] => buildVariantsList(p).filter((v) => v.key === 'base' || (REAL.test(v.key) && !/bias|totem/.test(v.key)));

interface Evidence { types?: PokemonType[]; ability?: string; moves?: string[]; colors?: number[] | null; form?: string; /** tela em que Mega não aparece */ resting?: boolean }

const sameTypes = (a: PokemonType[], b: PokemonType[]) => a.length === b.length && a.every((t) => b.includes(t));
const abilityNames = (ids: string[], db: BrainDb): [string, string[]][] => [...new Set(ids)].map((a) => [a, [db.abilities[a]?.[0] || a, db.abilities[a]?.[3] || a]]);

/** Escolhe a forma pelas pistas da tela e diz se tem certeza. */
export function pickForm(p: PokemonDetail, ev: Evidence, db: BrainDb, palettes?: FormColors): Pick<ReadMon, 'form' | 'sure' | 'forms' | 'why'> {
  const all = realForms(p).filter((v) => !ev.resting || !BATTLE_ONLY.test(v.key));
  const forms = all.map((v) => ({ id: v.key, label: v.label }));
  const done = (form: string, sure: boolean, why?: string) => ({ form, sure, forms, why });
  if (all.length === 1) return done('base', true);
  if (ev.form) { const v = all.find((x) => x.key.startsWith(ev.form!)); if (v) return done(v.key, true, 'pelo nome'); }
  let left = all;
  const why: string[] = [];
  const narrow = (ok: (v: ActiveVariant) => boolean, label: string) => { const n = left.filter(ok); if (n.length && n.length < left.length) { left = n; why.push(label); } };
  if (ev.types?.length) narrow((v) => sameTypes(v.types, ev.types!), 'tipo');
  if (ev.ability) {
    const hit = closest(ev.ability, abilityNames(all.flatMap((v) => v.abilities.map((a) => a.id)), db));
    if (hit) narrow((v) => v.abilities.some((a) => a.id === hit), 'habilidade');
  }
  if (left.length === 1) return done(left[0].key, true, why.length ? `pelo ${why.join(' e ')}`.replace('pelo habilidade', 'pela habilidade') : undefined);
  const pal = palettes?.[p.id];
  if (ev.colors && pal) {
    const fits = left.filter((v) => pal[v.key]).map((v) => ({ v, s: ev.colors!.reduce((n, c, i) => n + (c / 255) * Math.log(pal[v.key][i] / 255 + 0.01), 0) })).sort((a, b) => b.s - a.s);
    // margem medida com arte de outra fonte: acima de 0,5 acertou 50 de 53
    if (fits.length > 1 && fits[0].s - fits[1].s >= 0.5) return done(fits[0].v.key, true, 'pela cor do retrato');
  }
  // só Mega em aberto: o comum é o adversário ainda não ter mega evoluído
  const calm = left.filter((v) => !BATTLE_ONLY.test(v.key));
  return done((calm[0] || left[0]).key, calm.length < 2);
}

const REGION: [RegExp, string][] = [[/\balola(n|us)?\b/i, 'alola'], [/\bgalar(ian)?\b/i, 'galar'], [/\bhisui(an)?\b/i, 'hisui'], [/\bpaldea(n)?\b/i, 'paldea'], [/\bmega\b/i, 'mega'], [/\bprimal\b/i, 'primal']];
/** Nome sem a região ou "Mega", e a forma que isso indica. */
function splitForm(text: string): { name: string; form?: string } {
  for (const [re, form] of REGION) if (re.test(text)) return { name: text.replace(re, ' ').replace(/[()\-]/g, ' ').trim(), form };
  return { name: text };
}

function details(p: PokemonDetail, form: string, raw: { nature?: string; ability?: string; moves?: string[] }, db: BrainDb) {
  const v = variantOf(p, form);
  const moves = [...new Set([...learnset(v).keys(), ...learnset(variantOf(p)).keys()])].filter((m) => db.moves[m]).map((m): [string, string[]] => [m, [db.moves[m][0], db.moves[m][8] || m]]);
  return {
    nature: raw.nature ? closest(raw.nature, natureList, 0.45) : undefined,
    ability: raw.ability ? closest(raw.ability, abilityNames(v.abilities.map((a) => a.id), db), 0.45) : undefined,
    moves: [...new Set((raw.moves || []).map((m) => closest(m, moves)).filter((m): m is string => !!m))].slice(0, 4)
  };
}

/** Golpe do menu: o nome lido tem de bater com um golpe do tipo que a cor do quadro mostra. */
export function menuMove(m: { text: string; type: PokemonType }, known: Iterable<string>, db: BrainDb): string | undefined {
  const names = (ids: string[]) => ids.filter((id) => db.moves[id]).map((id): [string, string[]] => [id, [db.moves[id][0], db.moves[id][8] || id]]);
  const typed = (ids: string[]) => ids.filter((id) => db.moves[id]?.[1] === m.type), all = Object.keys(db.moves);
  // o servidor pode ensinar golpes de fora da lista, e alguns mudam de tipo na luta
  // em negrito o A vira "fi", e a borda do quadro vira um risco no fim
  const text = m.text.replace(/\s+[1lI|]$/, '').replace(/\bfi(?=[a-z])/g, 'A');
  return closest(text, names(typed([...known]))) || closest(text, names(typed(all)), 0.25) || closest(text, names(all), 0.12);
}

interface Ctx { dex: DexIndexItem[]; db: BrainDb; idx: NameIndex; load: (id: number) => Promise<PokemonDetail | null>; palettes?: FormColors; /** retratos e apelidos já vistos; a leitura também ensina */ known?: Known; /** avisa que `known` mudou */ learned?: () => void; level?: (id: number) => number | undefined }

/** Nome do tipo escrito na tela (resumo do Switch, DS etc.). */
function typesIn(words: OcrWord[]): PokemonType[] {
  const all: PokemonType[] = ['normal', 'fire', 'water', 'grass', 'electric', 'ice', 'fighting', 'poison', 'ground', 'flying', 'psychic', 'bug', 'rock', 'ghost', 'dragon', 'dark', 'steel', 'fairy'];
  const by = new Map(all.flatMap((t) => [[plain(getTypeLabel(t, 'en')), t], [plain(getTypeLabel(t, 'pt')), t]] as [string, PokemonType][]));
  return [...new Set(words.flatMap((w) => w.text.split('/')).map((t) => by.get(plain(t))).filter((t): t is PokemonType => !!t))];
}
const PANEL = /^(nature|natureza|ability|habilidade|abilities|summary|resumo|sumario|box|caixa|pokedex|dexno|species|especie|itemseg|helditem|evs|ivs|moves|movimentos|trainermemo|boxes)$/;

const LV = /^[nl][vyu]/i;
/** Junta tudo: a cena lida pelo app de PC e os nomes achados no texto. */
export async function understand(scene: RawScene | null | undefined, words: OcrWord[], spotted: Spotted[], c: Ctx): Promise<Reading> {
  const mons: ReadMon[] = [];
  const add = async (id: number, level: number | null, side: ReadMon['side'], ev: Evidence, raw: { nature?: string; ability?: string; moves?: string[] } = {}) => {
    const p = await c.load(id);
    if (!p) return;
    const f = pickForm(p, ev, c.db, c.palettes);
    mons.push({ id, name: p.name, level, side, ...f, ...details(p, f.form, raw, c.db) });
  };

  if (scene?.kind === 'pc' || scene?.kind === 'summary') {
    const named = [scene.species, scene.name].map((t) => { const s = splitForm(t); const m = matchName(s.name, c.idx); return m && { ...m, form: s.form }; }).find(Boolean);
    const ev: Evidence = { types: scene.types, ability: scene.ability, colors: scene.colors, resting: true };
    if (named) {
      await add(named.p.id, scene.level, 'mine', { ...ev, form: named.form }, scene);
      // o PC mostra a espécie e o apelido juntos: na batalha só aparece o apelido
      const m = mons[0];
      if (c.known && m && scene.name && matchName(splitForm(scene.name).name, c.idx)?.p.id !== m.id && learnNick(scene.name, { id: m.id, form: m.form }, c.known)) c.learned?.();
    }
    else if (scene.types.length) {
      // com apelido não há nome para ler: sobram tipo, habilidade e golpes
      const ability = closest(scene.ability, abilityNames(Object.keys(c.db.abilities), c.db));
      const maybe = c.dex.filter((d) => ability && d.abilityIds?.includes(ability) && (sameTypes(d.types, scene.types) || scene.types.every((t) => d.allTypes?.includes(t))));
      if (maybe.length <= 12) for (const d of maybe) await add(d.id, scene.level, 'mine', ev, scene);
      const top = Math.max(0, ...mons.map((m) => m.moves.length));
      mons.splice(0, mons.length, ...mons.filter((m) => m.moves.length === top && sameTypes(scene.types, c.dex.find((d) => d.id === m.id)!.types) || m.form !== 'base').slice(0, 5));
    }
    return { kind: 'box', mons };
  }

  if (scene?.kind === 'wild') {
    const s = spotted[0];
    if (s) await add(s.id, s.level, 'wild', { form: splitForm(words.map((w) => w.text).join(' ')).form, resting: true });
    return { kind: 'wild', mons, hidden: !s };
  }

  if (scene?.kind === 'party') {
    // um selvagem com nome e nível à vista interessa mais que o time na lateral
    const wild = spotted.find((s) => s.level && s.x > 0.2);
    if (!wild) {
      for (const s of scene.party) { const q = splitForm(s.name), m = matchName(q.name, c.idx), nick = c.known && byNick(s.name, c.known); if (nick) await add(nick.id, s.level, 'mine', { form: nick.form, resting: true }); else if (m) await add(m.p.id, s.level, 'mine', { form: q.form, resting: true }); }
      if (mons.length) return { kind: 'party', mons };
    }
  }

  if (scene?.kind === 'battle') {
    for (const side of ['foe', 'mine'] as const) {
      const foe = side === 'foe', here = (x: number) => (foe ? x > 0.6 : x < 0.4), k = c.known;
      const s = spotted.find((q) => here(q.x)), colors = foe ? scene.foe : scene.ally, face = foe ? scene.foeFace : scene.allyFace;
      const lv = words.filter((w) => here(w.x) && LV.test(w.text)).sort((a, b) => a.y - b.y)[0];
      const row = s || lv, near = row ? words.filter((w) => here(w.x) && Math.abs(w.y - row.y) < 0.03) : [], text = near.map((w) => w.text).join(' ');
      const level = s?.level ?? (lv && Number(lv.text.replace(/\D/g, ''))) ?? null;
      const exact = s && plain(text).includes(plain(s.name));
      const nick = k && !foe ? [...near.filter((w) => !LV.test(w.text)).map((w) => w.text), near.filter((w) => !LV.test(w.text)).map((w) => w.text).join('')].map((t) => byNick(t, k)).find(Boolean) : undefined;
      const seen = k && !exact && !nick ? whoseFace(face, k) : undefined, known = nick || seen;
      if (known) {
        await add(known.id, level && level <= 100 ? level : null, side, { form: known.form === 'base' ? undefined : known.form, colors });
        const m = mons[mons.length - 1];
        if (m?.side === side) { if (m.forms.some((f) => f.id === known.form)) { m.form = known.form; m.sure = true; } m.why = nick ? 'pelo apelido' : 'pelo retrato'; }
      } else if (s) {
        await add(s.id, s.level, side, { form: splitForm(text).form, colors });
        const m = mons[mons.length - 1];
        if (k && exact && m?.side === side && m.sure && learnFace(face, { id: m.id, form: m.form }, k)) c.learned?.();
      }
    }
    const me = mons.find((m) => m.side === 'mine'), p = me && scene.moves?.length ? await c.load(me.id) : null;
    if (me && p) {
      const learns = [...learnset(variantOf(p, me.form)).keys(), ...learnset(variantOf(p)).keys()];
      const list = scene.moves!.map((m) => ({ id: menuMove(m, learns, c.db), out: m.out }));
      me.usable = list.filter((m) => m.id && !m.out).map((m) => m.id!);
      // menu incompleto (golpe bloqueado) não serve para guardar na Box
      const ids = new Set(list.map((m) => m.id));
      if (ids.size === 4 && !ids.has(undefined)) me.moves = [...ids] as string[];
    }
    return { kind: 'battle', mons, hp: scene.hp };
  }

  const text = words.map((w) => w.text).join(' ');
  const panel = !scene && new Set(words.map((w) => plain(w.text)).filter((w) => PANEL.test(w))).size >= 2;
  for (const s of spotted.slice(0, 6)) {
    const foe = panel ? false : s.side !== 'ally';
    const near = words.filter((w) => Math.abs(w.y - s.y) < 0.03).map((w) => w.text).join(' ');
    const ev: Evidence = { form: splitForm(near).form, resting: panel, types: panel ? typesIn(words) : undefined };
    await add(s.id, s.level, foe ? 'foe' : 'mine', ev);
    if (panel && mons.length) {
      // resumo de outro jogo: procura a natureza e a habilidade em qualquer lugar do texto
      const m = mons[mons.length - 1], p = (await c.load(s.id))!;
      const parts = words.flatMap((w, i) => [w.text, words[i + 1]?.line === w.line ? `${w.text} ${words[i + 1].text}` : '']).filter(Boolean);
      const find = (ls: [string, string[]][]) => parts.map((t) => closest(t, ls, 0.15)).find(Boolean);
      m.nature = find(natureList);
      m.ability = find(abilityNames(variantOf(p, m.form).abilities.map((a) => a.id), c.db));
      break;
    }
  }
  const battle = (!panel && spotted.filter((s) => s.level).length >= 2) || /\b(fight|lutar|bag|bolsa|run|fugir)\b/i.test(text);
  return { kind: panel && mons.length ? 'box' : battle ? 'battle' : 'other', mons };
}

/** Build pronta mais próxima do que o Pokémon já tem, e o que falta trocar. */
export function compareBuild(p: PokemonDetail, m: ReadMon, db: BrainDb, levelCap?: number): { build: Build; changes: string[] } | null {
  const near = (b: Build) => b.moves.filter((x) => m.moves.includes(x)).length * 2 + (b.nature === m.nature ? 3 : 0) + (b.ability === m.ability ? 1 : 0);
  const build = [...getBuilds(p, variantOf(p, m.form), db, { levelCap })].sort((a, b) => near(b) - near(a))[0];
  if (!build) return null;
  const changes: string[] = [];
  if (m.nature && m.nature !== build.nature) changes.push(`Nature ${m.nature} → ${build.nature}`);
  if (m.ability && m.ability !== build.ability) changes.push(`Ability → ${db.abilities[build.ability]?.[3] || build.ability}`);
  if (m.moves.length) { const miss = build.moves.filter((x) => !m.moves.includes(x)); if (miss.length) changes.push(`Ensinar ${miss.map((x) => db.moves[x]?.[8] || x).join(', ')}`); }
  return { build, changes };
}
