import fs from 'node:fs';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { Ctx } from '../src/brain/assistant';

/** O jogo é lido uma vez ao abrir, então cada teste recarrega os módulos. */
async function open(id: string) {
  localStorage.setItem('cobbledex:settings:v4', JSON.stringify({ game: id }));
  vi.resetModules();
  const [data, builds, team, synergy, chart, { game, itemExists }, ai] = await Promise.all([
    import('../src/data/dataStore'), import('../src/brain/builds'), import('../src/brain/team'), import('../src/brain/synergy'), import('../src/data/typesChart'), import('../src/data/game'), import('../src/brain/assistant')
  ]);
  const [dex, moves, abilities, sets, drops] = await Promise.all([data.loadDexIndex(), data.loadMovesDb(), data.loadAbilitiesDb(), data.loadSetsDb(), data.loadDropsDb()]);
  const db = { moves, abilities, sets };
  const ctx: Ctx = { dex, db, drops, team: [], box: [] };
  return { ...data, ...builds, ...team, ...synergy, ...chart, ...ai, game, itemExists, dex, db, ctx };
}
beforeEach(() => vi.stubGlobal('fetch', async (url: string) => new Response(fs.readFileSync(`public${url}`))));

describe.each(['sv', 'swsh', 'bdsp', 'usum', 'oras', 'bw', 'hgss', 'emerald', 'hack'])('%s', (id) => {
  it('toda build usa só golpes, habilidades e itens que existem no jogo', async () => {
    const g = await open(id);
    const bad: string[] = [];
    for (const { id: n, name } of g.dex) {
      const p = (await g.loadPokemonDetail(n))!;
      for (const key of ['base', ...p.forms.map((f) => f.id)]) {
        const v = g.variantOf(p, key), learn = g.learnset(v);
        for (const b of g.getBuilds(p, v, g.db)) {
          if (b.moves.some((m) => !learn.has(m) || !g.db.moves[m])) bad.push(`${name} ${key}: ${b.moves}`);
          if (!g.itemExists(b.item) || b.itemAlt.some((i) => !g.itemExists(i))) bad.push(`${name} ${key}: ${b.item}/${b.itemAlt}`);
          if (!v.abilities.some((a) => a.id === b.ability)) bad.push(`${name} ${key}: ${b.ability}`);
          if (!!b.tera !== g.game.tera) bad.push(`${name}: tera`);
        }
      }
    }
    expect(bad).toEqual([]);
  });
  it('monta um monotype Psychic só com Psychic', async () => {
    const g = await open(id);
    const plan = await g.buildTeam(await g.monoPool('psychic', g.dex, g.db, { legendaries: false }), [], g.dex, g.db, { mono: 'psychic' });
    expect(plan.members).toHaveLength(6);
    expect(plan.members.every((m) => m.fighter.types.includes('psychic'))).toBe(true);
    expect(plan.total).toBe(30);
    expect(plan.read.members.every((m) => m.why.length > 0)).toBe(true);
    expect(plan.read.combos.length).toBeGreaterThan(0);
  });
});

it('respeita as regras de cada geração', async () => {
  const gba = await open('emerald');
  expect(gba.dex).toHaveLength(386);
  expect(gba.ALL_TYPES).not.toContain('fairy');
  expect(gba.db.moves.crunch[2]).toBe('S'); // antes da 4ª geração o tipo definia físico ou especial
  expect(gba.computeDefenseMatchups(['steel']).multipliers.dark).toBe(0.5);
  expect((await gba.loadPokemonDetail(282))!.types).toEqual(['psychic']);
  const gal = await open('swsh');
  expect(gal.dex.some((p) => p.slug === 'garchomp')).toBe(true);
  expect(gal.dex.some((p) => p.slug === 'bidoof')).toBe(false);
  const cob = await open('cobblemon');
  expect(cob.dex).toHaveLength(1025);
  expect(cob.ALL_TYPES).toContain('fairy');
});

describe('combinações', () => {
  const fighter = async (g: Awaited<ReturnType<typeof open>>, n: number, form: string, set: { ability: string; item?: string; moves: string[] }) => {
    const base = (await g.memberFor({ pokemonId: n, form }, g.db))!.fighter;
    return { ...base, ...set, item: set.item || '' };
  };
  it('liga Psychic Terrain a Expanding Force, mas não para quem voa', async () => {
    const g = await open('cobblemon');
    const surge = await fighter(g, 876, 'female', { ability: 'psychicsurge', moves: ['psychic'] });
    const ground = await fighter(g, 65, 'base', { ability: 'magicguard', item: 'Life Orb', moves: ['expandingforce', 'focusblast'] });
    const air = await fighter(g, 561, 'base', { ability: 'magicguard', moves: ['expandingforce', 'airslash'] });
    const t = (x: typeof surge) => g.combosOf([surge, x], g.db).map((c) => c.title);
    expect(t(ground)).toContain('Psychic Surge + Expanding Force');
    expect(t(air)).not.toContain('Psychic Surge + Expanding Force');
    expect(g.readTeam([surge, ground], g.db).members[1].why[0]).toMatch(/Magic Guard anula/);
  });
  it('mostra a fraqueza comum e quem segura', async () => {
    const g = await open('cobblemon');
    const team = await Promise.all([65, 94, 196, 475, 80].map(async (n) => (await g.memberFor({ pokemonId: n, form: 'base' }, g.db))!.fighter));
    const dark = g.readTeam(team, g.db).weak.find((w) => w.type === 'dark');
    expect(dark?.weak).toBe(4);
    expect(dark?.text).toContain('Gallade');
  });
  it('quem a pessoa já escolheu continua no time com o mesmo set', async () => {
    const g = await open('cobblemon');
    const mine = (await g.memberFor({ pokemonId: 196, form: 'base' }, g.db))!.build;
    const set = { ...mine, moves: ['storedpower', 'calmmind', 'morningsun', 'dazzlinggleam'] };
    const plan = await g.buildTeam(await g.monoPool('psychic', g.dex, g.db, { legendaries: false }), [{ pokemonId: 196, form: 'base', set }], g.dex, g.db, { mono: 'psychic' });
    expect(plan.members[0].build.moves).toEqual(set.moves);
    expect(plan.members).toHaveLength(6);
  });
  it.each([['me faz um monotype psíquico', 'time'], ['quem combina com gengar?', 'parceiro'], ['monotype', 'time']])('entende "%s"', async (q, intent) => {
    const g = await open('cobblemon');
    expect((await g.respond(q, g.ctx)).intent).toBe(intent);
  });
});
