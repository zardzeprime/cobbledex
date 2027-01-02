import { beforeAll, describe, expect, it, vi } from 'vitest';
import fs from 'node:fs';
import { FORMATS, checkTeam, formatIn, ruleFor, type FormatKey, type Rule } from '../src/brain/formats';
import { buildTeam, threatPanel, type TeamPlan } from '../src/brain/team';
import { buildCarryTeam } from '../src/brain/plan';
import { respond, type Ctx } from '../src/brain/assistant';
import { reachable, setNoTm, variantOf, type BrainDb } from '../src/brain/builds';
import { loadAbilitiesDb, loadDexIndex, loadMovesDb, loadPokemonDetail, loadSetsDb } from '../src/data/dataStore';
import type { DexIndexItem } from '../src/types/pokemon';

let dex: DexIndexItem[], db: BrainDb;
const say = { move: (x: string) => x, item: (x: string) => x, ability: (x: string) => x };
beforeAll(async () => {
  vi.stubGlobal('fetch', async (u: string) => new Response(fs.readFileSync(`public${u}`)));
  const [d, moves, abilities, sets] = await Promise.all([loadDexIndex(), loadMovesDb(), loadAbilitiesDb(), loadSetsDb()]);
  dex = d; db = { moves, abilities, sets };
});
const slots = (p: TeamPlan) => p.members.map((m) => ({ pokemonId: m.pick.pokemonId, variantKey: m.pick.form, name: m.fighter.name, itemId: m.build.item, abilityId: m.build.ability, moves: m.build.moves }));
const legal = (p: TeamPlan, r: Rule) => checkTeam(slots(p), r, say, (i) => p.members[i]?.fighter.types).map((x) => x.text);

describe('quem pode em cada formato', () => {
  it.each([
    ['koraidon', 'ubers', true], ['koraidon', 'ou', false], ['miraidon', 'ubers', false], ['calyrexshadow', 'ubers', false], ['calyrexshadow', 'ag', true], ['necrozmaduskmane', 'ubers', true],
    ['garchomp', 'ubers', true], ['gholdengo', 'uu', false], ['charizard', 'zu', true], ['charizardmegax', 'ubers', false], ['charizardmegax', 'ndubers', true], ['charizardgmax', 'ubers', false],
    ['yveltal', 'ubers', false], ['yveltal', 'ndubers', true], ['porygon', 'lc', false], ['gyarados', 'lc', false], ['arceusfairy', 'ubers', true], ['arceusfairy', 'ou', false], ['arceusfairy', 'monotype', false]
  ] as [string, FormatKey, boolean][])('%s em %s: %s', async (slug, f, ok) => expect((await ruleFor(f)).allows(slug)).toBe(ok));
  it('tier mais baixa entra em todas as de cima', async () => {
    const order: FormatKey[] = ['zu', 'pu', 'nu', 'ru', 'uu', 'ou', 'ubers', 'ag'], rules = await Promise.all(order.map(ruleFor));
    for (const k of Object.keys(rules[0].db.gen9)) { const can = rules.map((r) => r.allows(k)); expect(can.slice(can.indexOf(true) < 0 ? 99 : can.indexOf(true)).every(Boolean), k).toBe(true); }
  });
  it('os 30 mais usados de cada formato têm set', async () => { for (const k of Object.keys(FORMATS) as FormatKey[]) expect((await threatPanel(dex, db, await ruleFor(k))).length, k).toBe(30); }, 30000);
});

describe('montar', () => {
  it.each((Object.keys(FORMATS) as FormatKey[]))('time de %s sai inteiro dentro da regra', async (k) => {
    const r = await ruleFor(k), type = k === 'monotype' ? 'steel' as const : undefined;
    const p = await buildTeam(r.pool(dex, { type, limit: 45 }), [], dex, db, { rule: r, mono: type });
    expect(p.members).toHaveLength(6);
    expect(legal(p, r)).toEqual([]);
    expect(p.members.every((m) => m.build.moves.filter(Boolean).length === 4 || m.pick.pokemonId === 132)).toBe(true);
    if (r.def.noTera) expect(p.members.some((m) => m.build.tera)).toBe(false);
  }, 30000);
  it('Ubers usa os lendários; hypercarry e monotype também respeitam', async () => {
    const r = await ruleFor('ubers'), p = await buildTeam(r.pool(dex, { limit: 45 }), [], dex, db, { rule: r });
    expect(p.members.filter((m) => r.tier(m.fighter.slug) === 'Uber').length).toBeGreaterThanOrEqual(3);
    const nu = await ruleFor('nu'), c = await buildCarryTeam(nu.pool(dex, { limit: 60 }), dex, db, { rule: nu });
    expect(c && legal(c.plan, nu)).toEqual([]);
    const ou = await ruleFor('ou'), w = await buildTeam(ou.pool(dex, { type: 'water', limit: 45 }), [], dex, db, { rule: ou, mono: 'water' });
    expect(legal(w, ou)).toEqual([]);
    expect(w.members.every((m) => m.fighter.types.includes('water'))).toBe(true);
  }, 40000);
});

describe('golpe sem TM no servidor', () => {
  it('Spikes só em quem aprende por nível', async () => {
    const get = async (id: number) => { const p = (await loadPokemonDetail(id))!; return reachable(variantOf(p), 100); };
    expect((await get(445)).has('spikes')).toBe(true);
    setNoTm(['spikes', 'toxicspikes']);
    try {
      expect((await get(445)).has('spikes')).toBe(false);
      expect((await get(445)).has('stealthrock')).toBe(true);
      expect((await get(227)).has('spikes')).toBe(true);
      const r = await ruleFor('ubers'), p = await buildTeam(r.pool(dex, { limit: 45 }), [], dex, db, { rule: r });
      expect(legal(p, r)).toEqual([]);
      for (const m of p.members) { const d = (await loadPokemonDetail(m.pick.pokemonId))!, can = reachable(variantOf(d, m.pick.form)); expect(m.build.moves.filter((x) => /spikes$/.test(x) && !can.has(x))).toEqual([]); expect(m.build.moves).toHaveLength(4); }
    } finally { setNoTm([]); }
  }, 30000);
});

describe('avisar', () => {
  const mon = (pokemonId: number, name: string, moves: string[], itemId = 'Leftovers', abilityId = '', variantKey = 'base') => ({ pokemonId, variantKey, name, itemId, abilityId, moves });
  it('aponta Pokémon, golpe, item, habilidade e repetido', async () => {
    const nu = await ruleFor('nu'), ub = await ruleFor('ubers'), t = (s: ReturnType<typeof mon>[], r: Rule) => checkTeam(s, r, say).map((x) => x.text);
    expect(t([mon(445, 'Garchomp', ['earthquake'])], nu)[0]).toMatch(/Garchomp: é \w+, acima de NU/);
    expect(t([mon(445, 'Garchomp', ['earthquake'])], ub)).toEqual([]);
    expect(t([mon(150, 'Mewtwo', ['hiddenpower', 'batonpass', 'psystrike'], 'Kings Rock')], ub)).toHaveLength(3);
    expect(t([mon(445, 'Garchomp', []), mon(445, 'Garchomp', [])], ub)).toEqual(['Garchomp: só pode um de cada espécie.']);
    expect(t([mon(888, 'Zacian', [], 'Leftovers', '', dex.find((p) => p.id === 888)!.formList!.find(([k]) => /crown/.test(k))![0])], ub)[0]).toContain('Rusted Sword');
  });
});

describe('perguntar', () => {
  it.each([['monta um time ubers', 'ubers'], ['time NU', 'nu'], ['melhor time de ZU', 'zu'], ['time OU', 'ou'], ['gengar ou alakazam', undefined], ['GENGAR OU ALAKAZAM', undefined], ['time national dex uu', 'nduu'], ['formato ou', 'ou'], ['time de water', undefined]])('"%s"', (q, k) => expect(formatIn(q, q.toLowerCase())).toBe(k));
  it('monta, nega e explica', async () => {
    const ctx: Ctx = { dex, db, drops: [], box: [{ pokemonId: 6, form: 'base' }, { pokemonId: 445, form: 'base' }], team: [] };
    const a = await respond('monta um time pu pra mim', ctx), b = a.blocks.find((x) => x.t === 'team');
    expect(b?.t === 'team' && b.format).toBe('pu');
    expect(b?.t === 'team' && legal(b.plan, await ruleFor('pu'))).toEqual([]);
    expect(JSON.stringify((await respond('garchomp pode em NU?', ctx)).blocks)).toContain('não pode em NU');
    expect(JSON.stringify((await respond('koraidon pode em ubers?', ctx)).blocks)).toContain('pode jogar Ubers');
    const mine = (await respond('monta um time zu com minha box', ctx)).blocks.find((x) => x.t === 'team');
    expect(mine?.t === 'team' && mine.plan.members.map((m) => m.pick.pokemonId)).toEqual([6]);
  }, 30000);
});
