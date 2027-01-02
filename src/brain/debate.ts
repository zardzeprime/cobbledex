import type { Rule } from './formats';
import { ALL_TYPES, TYPE_META, computeDefenseMatchups } from '../data/typesChart';
import { duel, speedOf, type Fighter, type Matchup } from './battle';
import { BAD, type BrainDb } from './builds';
import { combosOf } from './synergy';
import { memberFor, type Pick } from './team';

/*
 * A discussão sobre o time: compara como estava e como ficou, contra as mesmas 30 ameaças
 * usadas para montar times, e diz o que melhora, o que piora e o que faria diferente.
 */
export interface Tip { text: string; /** aplica a sugestão no Pokémon que mudou */ moves?: string[] }
export interface Opinion { tone: 'good' | 'even' | 'bad'; title: string; pros: string[]; cons: string[]; tips: Tip[]; value: number }

const S = (x: string) => new Set(x.split(' '));
/** O que um golpe faz pelo time além de bater, e quanto isso pesa. */
const JOBS: [string, Set<string>, number][] = [
  ['armadilhas em campo', S('stealthrock spikes toxicspikes stickyweb stoneaxe ceaselessedge'), 7],
  ['limpeza de armadilhas', S('defog rapidspin mortalspin tidyup courtchange'), 6],
  ['cura própria', S('recover roost slackoff softboiled synthesis moonlight morningsun milkdrink shoreup strengthsap wish rest healorder junglehealing'), 5],
  ['aumento de atributos', S('swordsdance nastyplot dragondance calmmind quiverdance bulkup shellsmash agility rockpolish irondefense bellydrum tailglow geomancy coil shiftgear clangoroussoul victorydance curse growth workup honeclaws trailblaze'), 5],
  ['saída com pivô', S('uturn voltswitch flipturn partingshot teleport batonpass chillyreception shedtail'), 4],
  ['controle de status', S('spore sleeppowder willowisp thunderwave toxic glare nuzzle yawn lovelykiss hypnosis stunspore'), 4],
  ['perda de item do rival', S('trick switcheroo knockoff'), 3],
  ['barreiras', S('reflect lightscreen auroraveil'), 5],
  ['controle de velocidade', S('tailwind trickroom icywind electroweb rocktomb bulldoze'), 4]
];
const mv = (db: BrainDb, id: string) => db.moves[id]?.[8] || db.moves[id]?.[0] || id;
const list = (x: string[], max = 4) => { const l = x.slice(0, max), more = x.length - l.length; if (more > 0) return `${l.join(', ')} e mais ${more}`; return l.length < 2 ? l.join('') : `${l.slice(0, -1).join(', ')} e ${l[l.length - 1]}`; };
const en = (t: keyof typeof TYPE_META) => TYPE_META[t].en;
const attack = (db: BrainDb, id: string) => !!db.moves[id] && db.moves[id][2] !== 'T';

const memo = new WeakMap<Fighter, { foes: Fighter[]; r: Matchup[] }>();
function against(f: Fighter, foes: Fighter[], db: BrainDb): Matchup[] {
  const had = memo.get(f);
  if (had?.foes === foes) return had.r;
  const r = foes.map((x) => duel(f, x, db));
  memo.set(f, { foes, r });
  return r;
}
const dealt = (m: Matchup) => (m.mine ? Math.min(100, (m.mine.min + m.mine.max) / 2) : 0);
const taken = (m: Matchup) => (m.theirs ? Math.min(100, (m.theirs.min + m.theirs.max) / 2) : 0);

/** Como o time sem `i` responde a cada ameaça. */
const restBest = (team: Fighter[], i: number, foes: Fighter[], db: BrainDb) => {
  const rs = team.filter((_, k) => k !== i).map((f) => against(f, foes, db));
  return foes.map((_, n) => Math.max(0, ...rs.map((r) => r[n].score)));
};
const jobsOf = (f: Fighter) => JOBS.filter(([, s]) => f.moves.some((m) => s.has(m)));

/** Nota de um Pokémon dentro do time: o que ele vence, o que só ele cobre e o que faz além de bater. */
function worth(f: Fighter, rest: string[], best: number[], foes: Fighter[], db: BrainDb): number {
  const r = against(f, foes, db);
  let v = r.reduce((n, m) => n + m.score * 0.5 + dealt(m) * 0.25, 0) / foes.length;
  v += (r.filter((m, n) => m.score >= 55 && best[n] < 55).length / foes.length) * 60;
  for (const [name, , w] of jobsOf(f)) v += rest.includes(name) ? w * 0.3 : w;
  for (const m of f.moves) { if (BAD.has(m)) v -= 2.5; const acc = db.moves[m]?.[4]; if (attack(db, m) && acc && acc < 90) v -= (90 - acc) / 12; }
  if (/^Choice /.test(f.item) || f.item === 'Assault Vest') v -= f.moves.filter((m) => db.moves[m] && !attack(db, m) && !/^(trick|switcheroo)$/.test(m)).length * 5;
  return v - (4 - f.moves.length) * 1.5;
}

const TITLE = {
  good: ['Concordo com você.', 'Boa ideia.'], even: ['Dá para usar. É questão de gosto.', 'Troca equilibrada.'], bad: ['Eu não faria isso.', 'Discordo, e explico.']
};
const say = (tone: Opinion['tone'], key: string) => TITLE[tone][[...key].reduce((n, c) => n + c.charCodeAt(0), 0) % 2];
const toneOf = (d: number): Opinion['tone'] => (d > 0.8 ? 'good' : d < -0.8 ? 'bad' : 'even');

/** O mesmo Pokémon com outro set. */
function setOpinion(was: Fighter, now: Fighter, team: Fighter[], i: number, foes: Fighter[], db: BrainDb): Opinion {
  const pros: string[] = [], cons: string[] = [], tips: Tip[] = [];
  const before = against(was, foes, db), after = against(now, foes, db), best = restBest(team, i, foes, db);
  const others = team.filter((_, k) => k !== i), rest = others.flatMap((f) => jobsOf(f).map((j) => j[0]));
  const added = now.moves.filter((m) => !was.moves.includes(m)), removed = was.moves.filter((m) => !now.moves.includes(m));
  const A = list(added.map((m) => mv(db, m))), R = list(removed.map((m) => mv(db, m)));
  const line = (n: number) => `${foes[n].name} (${Math.round(dealt(before[n]))}% → ${Math.round(dealt(after[n]))}%)`;

  // dano
  const idx = foes.map((_, n) => n), diff = (n: number) => dealt(after[n]) - dealt(before[n]);
  const up = idx.filter((n) => diff(n) >= 8).sort((a, b) => diff(b) - diff(a)), down = idx.filter((n) => diff(n) <= -8).sort((a, b) => diff(a) - diff(b));
  if (up.length) pros.push(`${added.some((m) => attack(db, m)) ? A : now.name} bate mais forte em ${up.length} das ${foes.length} ameaças comuns: ${up.slice(0, 3).map(line).join(', ')}.`);
  if (down.length) cons.push(`${removed.some((m) => attack(db, m)) ? `Sem ${R}, perde` : 'Perde'} dano contra ${down.length} das ${foes.length} ameaças comuns: ${down.slice(0, 3).map(line).join(', ')}.`);
  const hitsNew = added.filter((m) => attack(db, m) && !after.some((r) => r.mine?.move === m));
  if (hitsNew.length) cons.push(`${list(hitsNew.map((m) => mv(db, m)))} não seria o melhor golpe contra nenhuma das ${foes.length} ameaças: outro golpe do ${now.name} já faz esse papel melhor.`);
  // confrontos
  const win = idx.filter((n) => before[n].score < 55 && after[n].score >= 55), lose = idx.filter((n) => before[n].score >= 55 && after[n].score < 55);
  const names = (l: number[]) => list(l.map((n) => foes[n].name));
  if (win.length) pros.push(`${now.name} passa a vencer ${names(win)}.`);
  if (lose.length) cons.push(`${now.name} deixa de vencer ${names(lose)}.`);
  const open = lose.filter((n) => best[n] < 55), shut = win.filter((n) => best[n] < 55);
  if (shut.length && others.length) pros.push(`O time ganha resposta para ${names(shut)}, que ninguém mais cobria.`);
  if (open.length && others.length) cons.push(`O time fica sem resposta para ${names(open)}.`);
  // velocidade e resistência
  const a = speedOf(was), b = speedOf(now);
  if (a !== b) { const between = foes.filter((f) => { const s = speedOf(f); return b > a ? s >= a && s < b : s <= a && s > b; }).map((f) => f.name); if (between.length) (b > a ? pros : cons).push(b > a ? `Passa a agir antes de ${list(between)}.` : `Passa a agir depois de ${list(between)}.`); }
  const soak = idx.reduce((n, k) => n + taken(after[k]) - taken(before[k]), 0) / foes.length;
  if (soak <= -3) pros.push(`Aguenta melhor: leva em média ${Math.round(-soak)}% menos por golpe.`);
  if (soak >= 3) cons.push(`Fica mais frágil: leva em média ${Math.round(soak)}% a mais por golpe.`);
  // funções
  const jb = jobsOf(was).map((j) => j[0]), ja = jobsOf(now).map((j) => j[0]);
  for (const j of ja.filter((x) => !jb.includes(x))) pros.push(rest.includes(j) ? `Também traz ${j}.` : `Traz ${j}, que o time ${others.length ? 'não tinha' : 'pode aproveitar'}.`);
  for (const j of jb.filter((x) => !ja.includes(x))) cons.push(rest.includes(j) ? `Perde ${j}, mas outro do time ainda faz isso.` : `Perde ${j}${others.length ? ', e ninguém mais do time faz isso' : ''}.`);
  const prio = (f: Fighter) => f.moves.some((m) => attack(db, m) && (db.moves[m][6] || 0) > 0 && db.moves[m][3] >= 40);
  if (prio(now) && !prio(was)) pros.push('Ganha um golpe de prioridade para finalizar quem é mais rápido.');
  if (!prio(now) && prio(was)) cons.push('Perde o golpe de prioridade que finalizava os mais rápidos.');
  // o golpe em si
  for (const m of added) {
    const d = db.moves[m];
    if (!d) continue;
    if (attack(db, m) && d[4] && d[4] < 90) cons.push(`${mv(db, m)} tem ${d[4]}% de precisão: erra cerca de ${Math.round((100 - d[4]) / 10) || 1} em cada 10.`);
    if (BAD.has(m)) cons.push(`${mv(db, m)} cobra caro para usar: ${d[7]}`);
    const twin = now.moves.find((x) => x !== m && attack(db, x) && attack(db, m) && db.moves[x][1] === d[1]);
    if (twin) cons.push(`Ficam dois golpes ${en(d[1])} (${mv(db, twin)} e ${mv(db, m)}). Um deles quase sempre sobra.`);
    if (!attack(db, m) && (/^Choice /.test(now.item) || now.item === 'Assault Vest')) cons.push(`${mv(db, m)} não combina com ${now.item}, que ${now.item === 'Assault Vest' ? 'impede golpes de status' : 'prende você no primeiro golpe usado'}.`);
  }
  // combinações com o resto do time
  const swap = (f: Fighter) => team.map((x, k) => (k === i ? f : x));
  const mine = (f: Fighter) => combosOf(swap(f), db).filter((c) => (c.a === i || c.b === i) && c.weight >= 3).map((c) => c.text);
  const cb = mine(was), ca = mine(now);
  for (const t of ca.filter((x) => !cb.includes(x)).slice(0, 1)) pros.push(`Nova combinação: ${t}`);
  for (const t of cb.filter((x) => !ca.includes(x)).slice(0, 1)) cons.push(`Perde uma combinação: ${t}`);

  const V = (f: Fighter) => worth(f, rest, best, foes, db), v0 = V(was), v1 = V(now);
  // o golpe cabe melhor no lugar de outro?
  if (added.length === 1 && removed.length === 1 && was.moves.length === 4) {
    const tries = was.moves.filter((m) => m !== removed[0]).map((m) => { const moves = was.moves.map((x) => (x === m ? added[0] : x)); return { out: m, moves, v: V({ ...was, moves, ability: now.ability, item: now.item, nature: now.nature, evs: now.evs }) }; }).sort((x, y) => y.v - x.v)[0];
    if (tries && tries.v > v1 + 0.8) tips.push({ text: `Se quer usar ${mv(db, added[0])}, tire ${mv(db, tries.out)} em vez de ${R}. ${tries.v >= v0 - 0.8 ? 'Assim a troca se paga.' : 'Ainda custa algo, mas bem menos.'}`, moves: tries.moves });
    else if (v1 < v0 - 0.8) tips.push({ text: `Esse já é o melhor lugar para ${mv(db, added[0])}. Tirar outro golpe custaria mais.` });
  }
  const tone = toneOf(v1 - v0);
  return { tone, title: say(tone, now.name + now.moves.join()), pros, cons, tips, value: Math.round((v1 - v0) * 10) / 10 };
}

const weakTo = (team: Fighter[]) => ALL_TYPES.filter((t) => { const x = team.map((f) => computeDefenseMatchups(f.types, f.ability).multipliers[t]); return x.filter((n) => n > 1).length >= 2 && x.filter((n) => n > 1).length > x.filter((n) => n < 1).length; });

/** Um entra, outro sai: `was` ou `now` podem faltar. `others` é o time sem essa vaga. */
function memberOpinion(was: Fighter | undefined, now: Fighter | undefined, others: Fighter[], foes: Fighter[], db: BrainDb): Opinion {
  const pros: string[] = [], cons: string[] = [];
  const team = (f?: Fighter) => (f ? [...others, f] : others);
  const best = restBest([...others, was || now!], others.length, foes, db), rest = others.flatMap((f) => jobsOf(f).map((j) => j[0]));
  const ok = (f?: Fighter) => { const r = f && against(f, foes, db); return foes.map((_, n) => Math.max(best[n], r?.[n].score || 0) >= 55); };
  const cb = ok(was), ca = ok(now), pick = (x: boolean[], y: boolean[]) => foes.filter((_, n) => x[n] && !y[n]).map((f) => f.name);
  const gain = pick(ca, cb), lost = pick(cb, ca);
  if (gain.length) pros.push(`O time passa a ter resposta para ${list(gain)}.`);
  if (lost.length) cons.push(`O time fica sem resposta para ${list(lost)}.`);
  const jb = was ? jobsOf(was).map((j) => j[0]) : [], ja = now ? jobsOf(now).map((j) => j[0]) : [];
  for (const j of ja.filter((x) => !jb.includes(x) && !rest.includes(x))) pros.push(`${now!.name} traz ${j}, que faltava.`);
  for (const j of jb.filter((x) => !ja.includes(x) && !rest.includes(x))) cons.push(`Só ${was!.name} trazia ${j}.`);
  const wb = weakTo(team(was)), wa = weakTo(team(now)), t = (x: typeof wa, y: typeof wa) => x.filter((k) => !y.includes(k)).map(en);
  if (t(wb, wa).length) pros.push(`O time deixa de ser vulnerável a ${list(t(wb, wa))}.`);
  if (t(wa, wb).length) cons.push(`O time fica vulnerável a ${list(t(wa, wb))}: mais gente fraca do que gente que resiste.`);
  const combos = (f?: Fighter) => (f ? combosOf(team(f), db).filter((c) => (c.a === others.length || c.b === others.length) && c.weight >= 3) : []);
  const nb = combos(was), na = combos(now);
  for (const c of [...na].sort((x, y) => Number(y.a === others.length) - Number(x.a === others.length)).slice(0, 2)) pros.push(c.text);
  if (nb.length) cons.push(`Sai uma combinação: ${nb[0].text}`);
  const V = (f?: Fighter) => (f ? worth(f, rest, best, foes, db) + Math.min(12, combos(f).reduce((n, c) => n + c.weight, 0) * 0.5) - weakTo(team(f)).length * 2 : 25);
  const d = V(now) - V(was), tone = toneOf(d / 2);
  return { tone, title: say(tone, (was?.name || '') + (now?.name || '')), pros, cons, tips: [], value: Math.round(d * 10) / 10 };
}

/** O que o Sábio acha da mudança na vaga `i`. null quando nada mudou que afete a luta. */
export function opine(before: (Fighter | null)[], after: (Fighter | null)[], i: number, foes: Fighter[], db: BrainDb): Opinion | null {
  const was = before[i] || undefined, now = after[i] || undefined, others = after.filter((f, k): f is Fighter => !!f && k !== i);
  if (!was && !now) return null;
  if (was && now && was.id === now.id && was.slug === now.slug) {
    const key = (f: Fighter) => JSON.stringify([[...f.moves].sort(), f.ability, f.item, f.nature, f.evs, f.level]);
    return key(was) === key(now) ? null : setOpinion(was, now, [...others, now], others.length, foes, db);
  }
  return others.length ? memberOpinion(was, now, others, foes, db) : null;
}

/** Melhor vaga para um golpe novo. */
export function bestSlot(f: Fighter, move: string, others: Fighter[], foes: Fighter[], db: BrainDb): Fighter {
  if (f.moves.length < 4) return { ...f, moves: [...f.moves, move] };
  const team = [...others, f], best = restBest(team, others.length, foes, db), rest = others.flatMap((x) => jobsOf(x).map((j) => j[0]));
  return f.moves.map((m) => ({ ...f, moves: f.moves.map((x) => (x === m ? move : x)) })).map((x) => ({ x, v: worth(x, rest, best, foes, db) })).sort((a, b) => b.v - a.v)[0].x;
}

export interface Helper { pick: Pick; name: string; mate: string; text: string[]; /** com o time cheio, quem sairia */ out?: string; cost?: string }
/** Alguém que ajude o Pokémon que mudou e mais um do time ao mesmo tempo. */
export async function helperFor(team: (Fighter | null)[], i: number, pool: Pick[], foes: Fighter[], db: BrainDb, opts: { levelCap?: number; rule?: Rule; cancelled?: () => boolean } = {}): Promise<Helper | null> {
  const me = team[i], others = team.filter((f, k): f is Fighter => !!f && k !== i);
  if (!me || !others.length) return null;
  const ids = new Set([me, ...others].map((f) => f.id));
  let top: { s: number; h: Helper; f: Fighter } | null = null, last = performance.now();
  for (const pick of [...pool].sort((a, b) => a.pokemonId - b.pokemonId)) {
    if (opts.cancelled?.()) return null;
    if (performance.now() - last > 30) { await new Promise((r) => setTimeout(r, 0)); last = performance.now(); }
    if (ids.has(pick.pokemonId)) continue;
    const m = await memberFor(pick, db, 50, opts.levelCap, 0, opts.rule);
    if (!m) continue;
    // só o que ele oferece aos dois, não o que recebe
    const gives = (f: Fighter) => combosOf([m.fighter, f], db).find((c) => c.a === 0 && c.weight >= 2.5);
    const mine = gives(me);
    if (!mine) continue;
    for (const mate of others) {
      const his = gives(mate), s = his ? mine.weight + his.weight + m.power * 0.06 : 0;
      if (his && (!top || s > top.s)) top = { s, f: m.fighter, h: { pick, name: m.fighter.name, mate: mate.name, text: [mine.text, his.text] } };
    }
  }
  if (top && others.length >= 5) {
    // time cheio: sai quem menos faz falta, sem mexer na dupla
    const full = [me, ...others];
    const outs = full.filter((f) => f !== me && f.name !== top!.h.mate).map((f) => ({ f, op: memberOpinion(f, top!.f, full.filter((x) => x !== f), foes, db) })).sort((a, b) => b.op.value - a.op.value);
    if (outs[0]) { top.h.out = outs[0].f.name; top.h.cost = outs[0].op.cons[0]; }
  }
  return top?.h || null;
}

/** A opinião em poucas frases, para ouvir. */
export const spoken = (o: Opinion): string => [o.title, o.tone === 'bad' ? o.cons[0] || o.pros[0] : o.pros[0] || o.cons[0], o.tone === 'even' && o.pros.length ? o.cons[0] : '', o.tips[0]?.text].filter(Boolean).join(' ').replace(/ \(\d+% → \d+%\)/g, '').replace(/\s→\s/g, ' para ');

/** Melhor golpe para entrar no lugar de algum dos atuais, e a opinião sobre isso. */
export function bestIdea(f: Fighter, pool: string[], others: Fighter[], foes: Fighter[], db: BrainDb): { now: Fighter; op: Opinion } | null {
  const team = [...others, f], power = (m: string) => (db.moves[m][3] || (JOBS.some(([, s]) => s.has(m)) ? 70 : 0)) * (f.types.includes(db.moves[m][1]) && attack(db, m) ? 1.5 : 1) * ((db.moves[m][4] || 100) / 100);
  const can = pool.filter((m) => db.moves[m] && !f.moves.includes(m) && !BAD.has(m)).sort((a, b) => power(b) - power(a)).slice(0, 14);
  let top: { now: Fighter; op: Opinion } | null = null;
  for (const m of can) {
    const now = bestSlot(f, m, others, foes, db), op = opine(team, [...others, now], others.length, foes, db);
    if (op && (!top || op.value > top.op.value)) top = { now, op };
  }
  return top;
}
