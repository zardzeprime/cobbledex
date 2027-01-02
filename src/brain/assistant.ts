import { loadPokemonDetail } from '../data/dataStore';
import { HELD_ITEMS_CATALOG, type HeldItemInfo } from '../data/itemsCatalog';
import { ALL_TYPES, TYPE_META, computeDefenseMatchups } from '../data/typesChart';
import type { DexIndexItem, PokemonDetail, PokemonType } from '../types/pokemon';
import { duel, type Fighter, type Matchup } from './battle';
import { FORMATS, formatIn, ruleFor, type FormatKey } from './formats';
import { bestIdea, bestSlot, opine, type Opinion } from './debate';
import { evText, getBuilds, learnset, reachable, toId, variantOf, type BrainDb, type Build } from './builds';
import { isCobblemon } from '../data/game';
import { analyzePlan, buildCarryTeam, type GamePlan } from './plan';
import { threatPanel, buildTeam, dexPool, findCounters, findPartners, memberFor, monoPool, prefilterVs, type Counter, type Partner, type Pick, type TeamPlan } from './team';

export interface DropItem { en: string; pt: string; mod: string; from: [number, string, string][] }

export type Block =
  | { t: 'text'; text: string }
  | { t: 'build'; pokemon: PokemonDetail; form: string; builds: Build[] }
  | { t: 'counters'; target: string; slug: string; id: number; from: 'box' | 'dex'; list: Counter[] }
  | { t: 'team'; plan: TeamPlan; from: 'box' | 'dex'; mono?: PokemonType; format?: FormatKey; game?: GamePlan; carry?: { pokemonId: number; form: string } }
  | { t: 'spawn'; pokemon: PokemonDetail }
  | { t: 'evo'; pokemon: PokemonDetail }
  | { t: 'weak'; id: number; name: string; slug: string; types: PokemonType[]; ability?: string }
  | { t: 'duel'; a: Fighter; b: Fighter; r: Matchup }
  | { t: 'debate'; id: number; slug: string; name: string; out: string[]; into: string[]; op: Opinion }
  | { t: 'partners'; target: string; list: Partner[] }
  | { t: 'list'; title: string; list: { p: DexIndexItem; note: string }[] }
  | { t: 'info'; title: string; tag: string; text: string; itemSlug?: string; type?: PokemonType };

export interface Ctx {
  dex: DexIndexItem[];
  db: BrainDb;
  drops: DropItem[];
  box: Pick[];
  team: Pick[];
  levelCap?: number;
  /** o time com os sets da pessoa, para discutir mudanças */
  slots?: Fighter[];
  last?: { id: number; form: string; move?: string };
}
export interface Answer { intent: string; blocks: Block[]; chips: string[]; last?: { id: number; form: string; move?: string } }

const plain = (s: string) => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/['’.]/g, '').replace(/[^a-z0-9♀♂]+/g, ' ').trim();

const STOP = new Set(('qual quais quem como onde para pra por que com sem meu meus minha minhas time build pokemon melhor melhores contra usar uso acho achar monta montar faz fazer fraqueza fraquezas counter item itens golpe golpes ' +
  'habilidade nature tipo tipos evolui evoluir evolucao spawna spawn nasce dropa drop bioma roubada roubado forte fortes legal bom boa quero preciso dele dela desse dessa esse essa isso tenho lendario lendarios ' +
  'agora mais menos todo toda todos todas muito pegar capturar nivel level servidor jogo mundo cobblemon ajuda ajudar dano bate bater ganha ganhar vence vencer voce pode minha box caixa').split(' '));

const FORM_WORDS: Record<string, string> = { alola: 'alola', alolan: 'alola', galar: 'galar', galarian: 'galar', hisui: 'hisui', hisuian: 'hisui', paldea: 'paldea', paldean: 'paldea', primal: 'primal' };

function lev(a: string, b: string): number {
  if (Math.abs(a.length - b.length) > 2) return 9;
  let prev = Array.from({ length: b.length + 1 }, (_, i) => i);
  for (let i = 1; i <= a.length; i++) {
    const cur = [i];
    for (let j = 1; j <= b.length; j++) cur[j] = Math.min(prev[j] + 1, cur[j - 1] + 1, prev[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
    prev = cur;
  }
  return prev[b.length];
}

export function findPokemon(text: string, dex: DexIndexItem[]): { p: DexIndexItem; form: string }[] {
  const words = plain(text).split(' ');
  const names = new Map(dex.map((p) => [plain(p.name), p]));
  const out: { p: DexIndexItem; form: string; at: number; len: number }[] = [];
  for (let i = 0; i < words.length; i++) {
    for (let n = 3; n >= 1; n--) {
      if (i + n > words.length) continue;
      const seg = words.slice(i, i + n).join(' ');
      let hit = names.get(seg);
      if (!hit && n === 1 && seg.length >= 5 && !STOP.has(seg)) {
        const max = seg.length >= 8 ? 2 : 1;
        let bd = max + 1;
        for (const [nm, p] of names) {
          const d = lev(seg, nm);
          if (d < bd) { bd = d; hit = p; }
        }
      }
      if (hit) { out.push({ p: hit, form: 'base', at: i, len: n }); i += n - 1; break; }
    }
  }
  for (const o of out) {
    const around = [words[o.at - 1], words[o.at + o.len], words[o.at + o.len + 1]];
    const forms = o.p.formList || [];
    if (around.slice(0, 2).includes('mega')) {
      const suf = [around[1], around[2]].find((w) => w === 'x' || w === 'y' || w === 'z');
      const f = forms.find(([id]) => id === `mega${suf || ''}`) || forms.find(([id]) => id.startsWith('mega'));
      if (f) o.form = f[0];
    }
    for (const w of around) {
      const key = w && FORM_WORDS[w];
      const f = key && forms.find(([id]) => id.startsWith(key));
      if (f) o.form = f[0];
    }
  }
  return out.map(({ p, form }) => ({ p, form }));
}

function findTypes(q: string): PokemonType[] {
  const ws = new Set(q.split(' '));
  return ALL_TYPES.filter((t) => ws.has(t) || ws.has(plain(TYPE_META[t].pt)));
}

/** Nome (EN ou PT) mais longo de uma lista que aparece na pergunta. */
function longest<T>(q: string, list: Iterable<[T, string[]]>): T | null {
  let best: T | null = null, len = 3;
  const hay = ` ${q} `;
  for (const [v, names] of list) {
    for (const n of names) {
      const k = plain(n);
      if (k.length > len && hay.includes(` ${k} `)) { best = v; len = k.length; }
    }
  }
  return best;
}

/** Todos os golpes citados, do nome mais longo para o mais curto, na ordem em que aparecem. */
function movesIn(q: string, db: BrainDb): string[] {
  const out: { id: string; at: number }[] = [];
  let hay = ` ${q} `;
  const names = Object.entries(db.moves).flatMap(([id, m]) => [...new Set([m[8] || '', m[0]].map(plain))].filter((n) => n.length > 3).map((n) => [id, n] as const)).sort((a, b) => b[1].length - a[1].length);
  for (const [id, n] of names) { const at = hay.indexOf(` ${n} `); if (at >= 0) { out.push({ id, at }); hay = hay.slice(0, at + 1) + '#'.repeat(n.length) + hay.slice(at + 1 + n.length); } }
  return out.sort((a, b) => a.at - b.at).map((x) => x.id);
}
const IDEA = /\b(e se|por ?que|porq|vale|compensa|troc\w*|coloc\w*|bot\w+|poe|por|us(?:ar|o|asse|ando)|tir\w+|substitu\w*|prefir\w*|lugar|em vez|outro golpe|muda\w*)\b/;

const CLIMATE = [
  { re: /\b(chuva|rain)\b/, name: 'chuva', set: ['drizzle'], use: ['swiftswim', 'raindish', 'hydration'] },
  { re: /\b(sol|sun)\b/, name: 'sol', set: ['drought'], use: ['chlorophyll', 'solarpower', 'protosynthesis'] },
  { re: /\b(areia|sand)\b/, name: 'areia', set: ['sandstream'], use: ['sandrush', 'sandforce'] },
  { re: /\b(neve|snow|granizo)\b/, name: 'neve', set: ['snowwarning'], use: ['slushrush', 'icebody', 'snowcloak'] }
];
const has = (q: string, re: RegExp) => re.test(q);
const DEFAULT_CHIPS = ['Monta um time com minha box', 'Hypercarry com Armarouge', 'Quem combina com Gengar?', isCobblemon ? 'Onde acho Larvitar?' : 'Counter de Dragonite'];

/** Entende a pergunta em português e responde só com dados locais. */
export async function respond(text: string, ctx: Ctx, onProgress?: (s: string) => void): Promise<Answer> {
  const q = plain(text);
  const { dex, db } = ctx;
  const found = findPokemon(text, dex);
  const ref = /\b(dele|dela|ele|ela|desse|dessa|deste|nele|nela)\b/.test(q);
  if (!found.length && ctx.last && (ref || q.split(' ').length <= 3)) {
    const p = dex.find((x) => x.id === ctx.last!.id);
    if (p && (ref || has(q, /^(e |qual |build|counter|fraqueza|spawn|evolu|item|nature|golpe|onde)/))) found.push({ p, form: ctx.last.form });
  }
  const types = findTypes(q);
  const first = found[0];
  const last = first ? { id: first.p.id, form: first.form } : ctx.last;
  const done = (intent: string, blocks: Block[], chips: string[] = []): Answer => ({ intent, blocks, chips, last });
  const detail = (id: number) => loadPokemonDetail(id);
  const nm = first ? (first.form === 'base' ? first.p.name : `${first.p.name} ${first.p.formList?.find(([i]) => i === first.form)?.[1] || ''}`.trim()) : '';
  const mono = has(q, /\b(mono|monotype|monotipo|monotipe)\b/);
  const wantsMate = has(q, /\b(combin\w*|sinergia|parceir\w*|dupla|junto)\b/);
  const wantsCarry = has(q, /\b(hyper ?carry|hipercarry|carry|carrega\w*|carregar|em volta|em torno|power ?up)\b/);
  const format = isCobblemon ? formatIn(text, q) : undefined, law = format ? await ruleFor(format) : undefined;
  // "garchomp pode em NU?"
  if (law && first && !has(q, /\b(time|equipe|team|monta\w*)\b/)) {
    const k = law.slugOf(first.p.id, first.form), why = k ? law.barred(k) : 'não entra', r = law.rank(k), lower = (['ou', 'uu', 'ru', 'nu', 'pu', 'zu'] as FormatKey[]), t = law.tier(k);
    const use = r !== undefined ? ` É o ${r + 1}º mais usado lá.` : '';
    const fits = why && !law.def.nat ? await Promise.all((['ubers', ...lower] as FormatKey[]).map(async (f) => ((await ruleFor(f)).allows(k) ? FORMATS[f].label : ''))) : [], where = fits.filter(Boolean);
    return done('formato', [{ t: 'text', text: why ? `${nm} não pode em ${law.label}: ${why}.${where.length ? ` Pode em ${where[where.length - 1]}${where.length > 1 ? ' e nos formatos acima' : ''}.` : ''}` : `${nm} pode jogar ${law.label}${t ? ` (é ${t})` : ''}.${use}` }], why ? [`Monta um time ${law.label}`] : [`Monta um time ${law.label} com ${nm}`, `Build do ${nm}`]);
  }
  const wantsTeam = !!law || mono || wantsCarry || has(q, /\b(time|equipe|team|squad|sexteto)\b/);
  const wantsCounter = has(q, /\b(counter|countera|counterar|contra|ganh\w* d[aeo]s?|venc\w+|derrot\w+|responde|par(?:o|ar) [ao]|mat(?:o|ar?) [ao])\b/);
  const mineOnly = has(q, /\b(meu|meus|minha|minhas|box|caixa|tenho)\b/);

  if (!q) return done('vazio', [{ t: 'text', text: 'Me diz um Pokémon ou o que você quer montar.' }], DEFAULT_CHIPS);
  if (has(q, /^(oi|ola|eai|e ai|salve|opa|fala|bom dia|boa tarde|boa noite|ajuda|help|menu)\b/) && !first)
    return done('oi', [{ t: 'text', text: 'Posso montar builds e times, dizer quem ganha de quem, onde cada Pokémon nasce, como evolui, quem dropa um item e o que faz cada golpe, habilidade ou item. Pergunta do seu jeito.' }], DEFAULT_CHIPS);

  // Discussão: mudar um golpe de alguém do time
  const cited = has(q, IDEA) ? movesIn(q, db) : [];
  if (found.length < 2 && (cited.length || (first && has(q, /\boutro golpe\b/))) && !has(q, /\b(onde|dropa?|evolu\w*)\b/)) {
    const slots = ctx.slots || [], owner = first ? slots.find((f) => f.id === first.p.id) : slots.find((f) => f.id === ctx.last?.id) || slots.find((f) => cited.some((m) => f.moves.includes(m)));
    const id = first?.p.id ?? owner?.id, p = id ? await detail(id) : null;
    const f = owner || (first && (await memberFor({ pokemonId: first.p.id, form: first.form }, db, 50, ctx.levelCap))?.fighter);
    if (p && f) {
      const v = ['base', ...(first?.p.formList || ctx.dex.find((x) => x.id === p.id)?.formList || []).map((x) => x[0])].map((k) => variantOf(p, k)).find((x) => x.showdownSlug === f.slug) || variantOf(p, first?.form), learns = learnset(v, ctx.levelCap);
      const others = slots.filter((x) => x !== owner), team = [...others, f], foes = await threatPanel(dex, db);
      let into = cited.filter((m) => !f.moves.includes(m));
      const out = cited.filter((m) => f.moves.includes(m));
      if (!into.length && ctx.last?.move && !f.moves.includes(ctx.last.move) && has(q, /\b(lugar|em vez|tir\w+|troc\w*)\b/)) into = [ctx.last.move];
      const nm2 = (m: string) => db.moves[m][8] || db.moves[m][0];
      const end = (blocks: Block[], chips: string[], move?: string): Answer => ({ intent: 'debate', blocks, chips, last: { id: f.id, form: first?.form || ctx.last?.form || 'base', move } });
      const no = into.find((m) => !learns.has(m));
      if (no) return end([{ t: 'text', text: `${f.name} não aprende ${nm2(no)}${ctx.levelCap ? ' até o limite de nível que você definiu' : ''}.` }], [`Por que não outro golpe no ${f.name}?`, `Build do ${f.name}`]);
      const pre: Block[] = owner ? [] : [{ t: 'text', text: `${f.name} não está no seu time, então comparei com a build que eu sugiro.` }];
      const show = (now: Fighter, op: Opinion): Block => ({ t: 'debate', id: f.id, slug: f.slug, name: f.name, out: f.moves.filter((m) => !now.moves.includes(m)), into: now.moves.filter((m) => !f.moves.includes(m)), op });
      if (!into.length && !out.length) {
        const idea = bestIdea(f, [...reachable(v, ctx.levelCap).keys()], others, foes, db);
        if (!idea) return end([{ t: 'text', text: `Não achei outro golpe útil para ${f.name}.` }], [`Build do ${f.name}`]);
        return end([...pre, { t: 'text', text: idea.op.tone === 'good' ? 'Testei os outros golpes que ele aprende. A melhor mudança seria esta:' : 'Testei os outros golpes que ele aprende e nenhum melhora de verdade. O que chega mais perto:' }, show(idea.now, idea.op)], [`Quem combina com ${f.name}?`]);
      }
      let now: Fighter = f;
      if (out.length && into.length) now = { ...f, moves: f.moves.map((m) => (m === out[0] ? into[0] : m)) };
      else if (into.length) now = bestSlot(f, into[0], others, foes, db);
      else now = { ...f, moves: f.moves.filter((m) => m !== out[0]) };
      const op = opine(team, [...others, now], others.length, foes, db);
      if (op) {
        if (into.length && !out.length && f.moves.length === 4) pre.push({ t: 'text', text: `O melhor lugar para ${nm2(into[0])} é no lugar de ${nm2(f.moves.find((m) => !now.moves.includes(m))!)}.` });
        if (!into.length) pre.push({ t: 'text', text: `É isto que ${f.name} perde sem ${nm2(out[0])}:` });
        const left = f.moves.filter((m) => now.moves.includes(m) && !into.includes(m)).slice(0, 2);
        return end([...pre, show(now, op)], [...(into.length ? left.map((m) => `E no lugar de ${nm2(m)}?`) : []), `Por que não outro golpe no ${f.name}?`, `Quem combina com ${f.name}?`], into[0]);
      }
    }
  }

  // Duelo: dois Pokémon citados
  if (found.length >= 2 && !wantsTeam && !(has(q, /counter/) && found.length === 1)) {
    const [a, b] = await Promise.all(found.slice(0, 2).map((f) => memberFor({ pokemonId: f.p.id, form: f.form }, db, 50, ctx.levelCap)));
    if (a && b) return done('duelo', [{ t: 'duel', a: a.fighter, b: b.fighter, r: duel(a.fighter, b.fighter, db) }], [`Counter de ${b.fighter.name}`, `Build do ${a.fighter.name}`]);
  }

  if (mono && !types.length && !found.length) return done('time', [{ t: 'text', text: 'Monotype de qual tipo?' }], ['Monotype Psychic', 'Monotype Dragon', 'Monotype Water']);

  // Quem combina com X (ou com o time atual)
  if (wantsMate && (first || ctx.team.length)) {
    const base = (await Promise.all((first ? found.map((f) => ({ pokemonId: f.p.id, form: f.form })) : ctx.team).map((k) => memberFor(k, db, 50, ctx.levelCap)))).flatMap((m) => (m ? [m.fighter] : []));
    onProgress?.('Procurando combinações…');
    const pool = mineOnly && ctx.box.length ? ctx.box : types.length ? await monoPool(types[0], dex, db, { legendaries: has(q, /lendari/) }) : dexPool(dex, db, { legendaries: has(q, /lendari/), limit: 120 });
    const list = (await findPartners(base, pool, db, { levelCap: ctx.levelCap })).filter((p) => p.why.length);
    if (list.length) return done('parceiro', [{ t: 'partners', target: first ? base.map((f) => f.name).join(' e ') : 'seu time', list }], first ? [`Monta um time com ${nm}`, `Build do ${nm}`] : DEFAULT_CHIPS);
  }

  if (wantsTeam && !wantsCounter) {
    const fromDex = has(q, /\b(qualquer|todos|dex|melhor time possivel|sem box|ideal|perfeito)\b/) || !ctx.box.length;
    const legends = !has(q, /\bsem lendari/) && has(q, /lendari/);
    const climate = CLIMATE.find((c) => c.re.test(q));
    const rule = types[0] || (mono ? first?.p.types[0] : undefined);
    const pool: Pick[] = law ? (fromDex ? law.pool(dex, { type: rule, limit: rule ? 120 : 70 }) : ctx.box.filter((b) => law.allows(law.slugOf(b.pokemonId, b.form)))) : !fromDex ? ctx.box : rule ? await monoPool(rule, dex, db, { legendaries: legends }) : dexPool(dex, db, { legendaries: legends });
    if (wantsCarry) {
      const wide = !fromDex ? pool : law ? law.pool(dex, { type: rule, limit: 999 }) : rule ? await monoPool(rule, dex, db, { legendaries: legends, limit: 999 }) : dexPool(dex, db, { legendaries: legends, limit: 999 });
      const r = await buildCarryTeam(wide, dex, db, { carry: first ? { pokemonId: first.p.id, form: first.form } : undefined, mono: rule, rule: law, levelCap: ctx.levelCap, onProgress });
      if (r) {
        const team = r.plan.members.map((m) => m.fighter);
        const plan = analyzePlan(team, await threatPanel(dex, db, law), db, 0);
        return done('carry', [{ t: 'team', plan: r.plan, from: fromDex ? 'dex' : 'box', mono: rule, format, game: plan || undefined, carry: r.carry.pick }], r.others.slice(0, 3).map((o) => `Hypercarry com ${o.name}`));
      }
    }
    const locked: Pick[] = found.map((f) => ({ pokemonId: f.p.id, form: f.form }));
    const pre: Block[] = [];
    if (climate) {
      const src = (law ? pool : fromDex ? dexPool(dex, db, { legendaries: legends, limit: 999 }) : ctx.box).filter((k) => !locked.some((l) => l.pokemonId === k.pokemonId));
      const withAb = (abs: string[]) => src.map((k) => ({ ...k, ability: dex.find((p) => p.id === k.pokemonId)?.abilityIds?.find((a) => abs.includes(a)) })).filter((k) => k.ability);
      const setter = withAb(climate.set)[0];
      const abuser = withAb(climate.use).filter((k) => k.pokemonId !== setter?.pokemonId).slice(0, 2);
      if (setter) locked.push(setter, ...abuser);
      else pre.push({ t: 'text', text: `Ninguém ${fromDex ? '' : 'da sua Box '}liga ${climate.name} pela habilidade, então montei o time normal.` });
    }
    onProgress?.('Simulando duelos contra 30 ameaças…');
    const barred = law ? locked.filter((l) => !law.allows(law.slugOf(l.pokemonId, l.form))) : [];
    for (const b of barred) { locked.splice(locked.indexOf(b), 1); pre.push({ t: 'text', text: `${dex.find((p) => p.id === b.pokemonId)?.name}: ${law!.barred(law!.slugOf(b.pokemonId, b.form)) || 'não entra'}. Montei sem ele.` }); }
    if (law) pre.push({ t: 'text', text: law.def.about });
    const plan = await buildTeam(pool, locked, dex, db, { levelCap: ctx.levelCap, mono: rule, rule: law, onProgress: (n) => onProgress?.(`Simulando duelos contra 30 ameaças… ${n}%`) });
    const blocks: Block[] = [...pre];
    if (fromDex && mineOnly && !ctx.box.length) blocks.push({ t: 'text', text: 'Sua Box está vazia, então usei a Pokédex inteira (sem lendários). Adicione seus Pokémon na Box para eu montar só com o que você tem.' });
    else if (!fromDex && plan.members.length < 6) blocks.push({ t: 'text', text: `Com o que tem na Box deu para montar ${plan.members.length} de 6.` });
    if (!plan.members.length) return done('time', [{ t: 'text', text: 'Não achei Pokémon suficientes para esse pedido. Tente tirar o filtro de tipo ou adicionar mais na Box.' }], DEFAULT_CHIPS);
    blocks.push({ t: 'team', plan, from: fromDex ? 'dex' : 'box', mono: rule, format });
    return done('time', blocks, law ? [`${fromDex ? 'Monta um time ' + law.label + ' com minha box' : 'Melhor time ' + law.label + ' possível'}`, 'Monta um time OU', 'Monta um time ZU'].filter((x) => x !== `Monta um time ${law.label}`) : fromDex ? ['Time com lendários', 'Time de Water', 'Monta um time com minha box'] : ['Melhor time possível com qualquer Pokémon']);
  }

  if (first && wantsCounter) {
    const m = await memberFor({ pokemonId: first.p.id, form: first.form }, db, 50);
    if (m) {
      const blocks: Block[] = [];
      onProgress?.('Simulando duelos…');
      if (ctx.box.length) {
        const mine = (await findCounters(m.fighter, ctx.box, db, { levelCap: ctx.levelCap, limit: 3 })).filter((c) => c.score >= 50);
        blocks.push(mine.length ? { t: 'counters', target: nm, slug: m.fighter.slug, id: first.p.id, from: 'box', list: mine } : { t: 'text', text: `Ninguém da sua Box leva vantagem contra ${nm}.` });
      }
      if (!mineOnly || !ctx.box.length) {
        const pool = prefilterVs(m.fighter.types, dex.filter((p) => !p.isLegendary && !p.isSubLegendary && !p.isMythical && !p.isParadox && !p.isUltraBeast), db);
        blocks.push({ t: 'counters', target: nm, slug: m.fighter.slug, id: first.p.id, from: 'dex', list: await findCounters(m.fighter, pool, db, { levelCap: ctx.levelCap, limit: 6 }) });
      }
      return done('counter', blocks, [`Build do ${nm}`, `Fraquezas do ${nm}`]);
    }
  }

  if (first) {
    const p = await detail(first.p.id);
    if (!p) return done('erro', [{ t: 'text', text: 'Não consegui carregar os dados desse Pokémon.' }]);
    const v = variantOf(p, first.form);
    if (!isCobblemon && has(q, /\b(onde|spawn|spawna|nasce|dropa|drop)\b/)) return done('spawn', [{ t: 'text', text: 'Lugar de captura e drops eu só tenho do Cobblemon. Para este jogo ajudo com builds, times, golpes e duelos.' }], [`Build do ${nm}`, `Quem combina com ${nm}?`]);
    if (has(q, /\b(onde|spawn|spawna|nasce|acho|achar|encontr|bioma|localiza|captur|pegar)/)) return done('spawn', [{ t: 'spawn', pokemon: p }], [`Como evolui ${nm}?`, `Build do ${nm}`]);
    if (has(q, /\b(evolu|evolve|evolui)/)) return done('evolucao', [{ t: 'evo', pokemon: p }], [`Onde acho ${nm}?`, `Build do ${nm}`]);
    if (has(q, /\b(fraquez|fraco|resist|imun|weakness|defesa)/)) return done('fraqueza', [{ t: 'weak', id: p.id, name: nm, slug: v.showdownSlug, types: v.types }], [`Counter de ${nm}`, `Build do ${nm}`]);
    const builds = getBuilds(p, v, db, { levelCap: ctx.levelCap });
    if (!builds.length) return done('build', [{ t: 'text', text: `${nm} não aprende golpes suficientes para uma build.` }]);
    return done('build', [{ t: 'build', pokemon: p, form: v.key, builds }], [`Counter de ${nm}`, `Monta um time com ${nm}`, `Onde acho ${nm}?`]);
  }

  // Quem dropa / o que é tal coisa
  const drop = !isCobblemon ? null : longest(q, ctx.drops.map((d) => [d, [d.en, d.pt]] as [DropItem, string[]]));
  if (drop && has(q, /\b(drop|dropa|dropam|farm|farmar|conseg|pegar|arruma|onde)/)) {
    const list = drop.from.slice(0, 12).map(([id, qty, ch]) => ({ p: dex.find((x) => x.id === id)!, note: `${ch} · ${qty}×` })).filter((x) => x.p);
    return done('drop', [{ t: 'list', title: `Quem dropa ${drop.en}`, list }], ['Counter de Dragonite', 'Monta um time com minha box']);
  }
  if (!types.length && has(q, /\b(melhor|melhores|mais forte|mais fortes|mais rapidos?|mais veloz\w*|roubad|op|top|tier)/)) {
    const sp = has(q, /rapid|veloc|speed/), at = has(q, /atac|atk|dano/);
    const ok = dex.filter((p) => !(p.isLegendary || p.isSubLegendary || p.isMythical || p.isUltraBeast || p.isParadox) && p.isFinalStage !== false);
    const list = (sp || at ? [...ok].sort((a, b) => (sp ? b.stats[5] - a.stats[5] : Math.max(b.stats[1], b.stats[3]) - Math.max(a.stats[1], a.stats[3]))) : dexPool(ok, db, { legendaries: false, limit: 10 }).map((k) => dex.find((p) => p.id === k.pokemonId)!)).slice(0, 10);
    return done('lista', [{ t: 'list', title: sp ? 'Mais rápidos sem lendários' : at ? 'Maior ataque sem lendários' : 'Mais fortes sem lendários', list: list.map((p) => ({ p, note: sp ? `Spe ${p.stats[5]}` : `BST ${p.bst}` })) }], DEFAULT_CHIPS);
  }
  const item = longest(q, HELD_ITEMS_CATALOG.map((i) => [i, [i.enName, i.ptName]] as [HeldItemInfo, string[]]));
  const move = longest(q, Object.entries(db.moves).map(([id, m]) => [id, [m[8] || m[0], m[0]]] as [string, string[]]));
  const abil = longest(q, Object.entries(db.abilities).map(([id, a]) => [id, [a[3] || a[0], a[0]]] as [string, string[]]));
  if (item) return done('item', [{ t: 'info', title: item.enName, tag: 'Item', text: item.effectPt, itemSlug: item.spriteSlug }], DEFAULT_CHIPS);
  if (abil && !(move && db.moves[move][0].length > db.abilities[abil][0].length)) {
    const users = dex.filter((p) => p.abilityIds?.includes(abil)).sort((a, b) => b.bst - a.bst).slice(0, 8);
    return done('habilidade', [{ t: 'info', title: db.abilities[abil][3] || db.abilities[abil][0], tag: 'Ability', text: db.abilities[abil][1] }, { t: 'list', title: 'Quem tem', list: users.map((p) => ({ p, note: `BST ${p.bst}` })) }]);
  }
  if (move) {
    const m = db.moves[move];
    const cat = m[2] === 'P' ? 'Physical' : m[2] === 'S' ? 'Special' : 'Status';
    return done('golpe', [{ t: 'info', title: m[8] || m[0], tag: `${cat}${m[3] ? ` · ${m[3]} power` : ''}${m[4] ? ` · ${m[4]}%` : ''}`, text: m[7], type: m[1] }]);
  }
  if (types.length) {
    if (has(q, /\b(fraquez|fraco|resist|imun|contra|bate|counter|efetiv)/)) return done('tipo', [{ t: 'weak', id: 0, name: types.map((t) => TYPE_META[t].en).join(' / '), slug: '', types: types.slice(0, 2) }], [`Time de ${TYPE_META[types[0]].en}`]);
    const noLeg = !has(q, /lendari/);
    const list = dexPool(dex.filter((p) => types.slice(0, 2).every((t) => p.types.includes(t))), db, { legendaries: !noLeg, limit: 10 })
      .map((k) => dex.find((p) => p.id === k.pokemonId)!).map((p) => ({ p, note: `BST ${p.bst}` }));
    return done('lista', [{ t: 'list', title: `Melhores ${types.slice(0, 2).map((t) => TYPE_META[t].en).join(' / ')}${noLeg ? ' (sem lendários)' : ''}`, list }], [`Time de ${TYPE_META[types[0]].en}`]);
  }
  return done('nao-entendi', [{ t: 'text', text: 'Não peguei essa. Tente citar um Pokémon, golpe, item ou tipo — por exemplo:' }], DEFAULT_CHIPS);
}

/** Resumo em texto dos blocos, usado como contexto para o modelo local (Ollama). */
export function factsOf(a: Answer, db: BrainDb): string {
  const mv = (id: string) => db.moves[id]?.[8] || id;
  return a.blocks.map((b) => {
    switch (b.t) {
      case 'text': return b.text;
      case 'build': return `${b.pokemon.name} (${variantOf(b.pokemon, b.form).types.join('/')}):\n` + b.builds.map((x) => `- ${x.title}: ${x.item}, ${db.abilities[x.ability]?.[3]}, ${x.nature}, EVs ${evText(x.evs)}, golpes ${x.moves.map(mv).join(', ')}. ${x.plan}`).join('\n');
      case 'counters': return `Counters de ${b.target} (${b.from === 'box' ? 'box do jogador' : 'dex'}): ` + b.list.map((c) => `${c.name} com ${mv(c.move)} ${c.min}-${c.max}%`).join('; ');
      case 'team': return `Time sugerido: ` + b.plan.members.map((m) => `${m.fighter.name} (${m.build.item}; ${m.build.moves.map(mv).join(', ')})`).join('; ') + `. ${b.game ? b.game.steps.join(' ') : ''} Vence ${b.plan.covered} de ${b.plan.total} ameaças. ${b.plan.notes.join(' ')}`;
      case 'duel': return `${b.a.name} vs ${b.b.name}: ${b.r.mine ? `${mv(b.r.mine.move)} tira ${b.r.mine.min}-${b.r.mine.max}%` : 'sem dano'}; leva ${b.r.theirs ? `${mv(b.r.theirs.move)} ${b.r.theirs.min}-${b.r.theirs.max}%` : 'nada'}; ${b.r.faster ? 'é mais rápido' : 'é mais lento'}.`;
      case 'debate': return `${b.name}: trocar ${b.out.map(mv).join(', ') || 'nada'} por ${b.into.map(mv).join(', ') || 'nada'}. ${b.op.title} A favor: ${b.op.pros.join(' ') || 'nada relevante'} Contra: ${b.op.cons.join(' ') || 'nada relevante'} ${b.op.tips.map((t) => t.text).join(' ')}`;
      case 'weak': { const m = computeDefenseMatchups(b.types, b.ability); return `${b.name}: fraco a ${[...m.quadWeak.map((t) => `${t} 4x`), ...m.weak].join(', ')}; imune a ${m.immune.join(', ') || 'nada'}.`; }
      case 'spawn': return `${b.pokemon.name} nasce em: ${b.pokemon.spawns.slice(0, 4).map((s) => `${s.biomes.join('/')} (${s.bucket}, nv ${s.level}, ${s.time})`).join('; ') || b.pokemon.cobbleverseSpawn?.spawn || 'sem spawn natural'}`;
      case 'evo': return `${b.pokemon.name}: linha evolutiva carregada na tela.`;
      case 'partners': return `Combinam com ${b.target}: ` + b.list.map((p) => `${p.fighter.name} (${p.why.join(' ')})`).join('; ');
      case 'list': return `${b.title}: ${b.list.map((x) => `${x.p.name} (${x.note})`).join(', ')}`;
      case 'info': return `${b.title} [${b.tag}]: ${b.text}`;
    }
  }).join('\n');
}
export { toId };
