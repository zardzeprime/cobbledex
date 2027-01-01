import fs from 'node:fs';
import { beforeEach, describe, expect, it, vi } from 'vitest';

async function load(game: string) {
  localStorage.setItem('cobbledex:settings:v4', JSON.stringify({ game }));
  vi.resetModules();
  const d = await import('../src/data/dataStore'), t = await import('../src/brain/team'), p = await import('../src/brain/plan'), b = await import('../src/brain/builds'), e = await import('../src/brain/battle');
  const [dex, moves, abilities, sets] = await Promise.all([d.loadDexIndex(), d.loadMovesDb(), d.loadAbilitiesDb(), d.loadSetsDb()]);
  return { d, t, p, b, e, dex, db: { moves, abilities, sets } };
}
type World = Awaited<ReturnType<typeof load>>;
async function legal(w: World, plan: { members: { pick: { pokemonId: number; form: string }; build: { moves: string[]; ability: string } }[] }) {
  for (const m of plan.members) {
    const p = (await w.d.loadPokemonDetail(m.pick.pokemonId))!, v = w.b.variantOf(p, m.pick.form), learn = w.b.learnset(v);
    for (const x of m.build.moves) expect(learn.has(x), `${p.slug} ${x}`).toBe(true);
    expect(new Set(m.build.moves).size).toBe(m.build.moves.length);
    expect(v.abilities.map((a) => a.id), p.slug).toContain(m.build.ability);
  }
}
beforeEach(() => { vi.stubGlobal('fetch', async (url: string) => new Response(fs.readFileSync(`public${url}`))); });

describe('plano de jogo', () => {
  it('monta hypercarry em volta do Armarouge com Psychic Terrain e barreiras', async () => {
    const w = await load('cobblemon');
    const pool = await w.t.monoPool('psychic', w.dex, w.db, { legendaries: false, limit: 999 });
    const r = (await w.p.buildCarryTeam(pool, w.dex, w.db, { carry: { pokemonId: 936, form: 'base' }, mono: 'psychic' }))!;
    expect(r.plan.members).toHaveLength(6);
    expect(r.plan.members[0].pick.pokemonId).toBe(936);
    expect(new Set(r.plan.members.map((m) => m.pick.pokemonId)).size).toBe(6);
    expect(r.plan.members.every((m) => m.fighter.types.includes('psychic'))).toBe(true);
    await legal(w, r.plan);
    const all = r.plan.members.flatMap((m) => m.build.moves);
    expect(all).toContain('expandingforce');
    expect(all).toContain('reflect');
    expect(all).toContain('lightscreen');
    expect(all.includes('psychicterrain') || r.plan.members.some((m) => m.build.ability === 'psychicsurge')).toBe(true);
    const foes = await w.t.threatPanel(w.dex, w.db);
    const g = w.p.analyzePlan(r.plan.members.map((m) => m.fighter), foes, w.db, 0)!;
    expect(g.carry).toBe(0);
    expect(g.stages[1].ohko).toBeGreaterThan(g.stages[0].ohko);
    expect(g.stages[g.stages.length - 1].wins).toBeGreaterThan(g.stages[0].wins);
    expect(g.calcs[0].text).toContain('Psychic Terrain');
    // quem sai para ele entrar é quem agiu por último
    const enter = g.steps.findIndex((x) => x.startsWith('Armarouge entra'));
    expect(g.steps[enter]).toContain(g.steps[enter - 1].split(/ (liga|usa|levanta) /)[0]);
  }, 30000);

  it('os números batem com a calculadora', async () => {
    const w = await load('cobblemon');
    const p = (await w.d.loadPokemonDetail(936))!, v = w.b.variantOf(p, 'base');
    const mk = (moves: string[], ability = 'weakarmor') => w.e.makeFighter(p, v, { ability, item: 'Life Orb', nature: 'Modest', evs: [0, 0, 4, 252, 0, 252], moves });
    const f = mk(['expandingforce', 'psychicterrain']), foes = await w.t.threatPanel(w.dex, w.db);
    const g = w.p.analyzePlan([f], foes, w.db, 0)!;
    const ko = (o: object) => foes.filter((x) => (w.e.hitsOf(f, x, w.db, o)[0]?.min || 0) >= 100).length;
    expect(g.stages.map((s) => s.ohko)).toEqual([ko({}), ko({ terrain: 'Psychic' })]);
    // Flash Fire só aumenta o dano depois de tomar um golpe de fogo
    const fire = (a: string) => w.e.hitsOf(mk(['armorcannon'], a), foes[0], w.db)[0].max;
    expect(fire('flashfire')).toBe(fire('weakarmor'));
  }, 30000);

  it.each(['sv', 'swsh', 'usum', 'hgss', 'emerald'])('funciona em %s com golpes do próprio jogo', async (game) => {
    const w = await load(game);
    // um em cada três basta para conferir as regras e mantém o teste rápido
    const pool = w.t.dexPool(w.dex, w.db, { legendaries: false, limit: 999 }).filter((_, i) => i % 3 === 0);
    const r = (await w.p.buildCarryTeam(pool, w.dex, w.db))!;
    expect(r.plan.members).toHaveLength(6);
    await legal(w, r.plan);
    const g = w.p.analyzePlan(r.plan.members.map((m) => m.fighter), await w.t.threatPanel(w.dex, w.db), w.db, 0)!;
    expect(g.stages.length).toBeGreaterThan(1);
    expect(JSON.stringify(g)).not.toMatch(/undefined|NaN/);
  }, 30000);

  it('o assistente entende hypercarry', async () => {
    const w = await load('cobblemon');
    const { respond } = await import('../src/brain/assistant');
    const a = await respond('time hypercarry com armarouge', { dex: w.dex, db: w.db, box: [], team: [] } as unknown as Parameters<typeof respond>[1]);
    expect(a.intent).toBe('carry');
    const block = a.blocks.find((x) => x.t === 'team');
    if (block?.t !== 'team') throw new Error('sem time');
    expect(block.carry?.pokemonId).toBe(936);
    expect(block.plan.members[0].pick.pokemonId).toBe(936);
    expect(block.game?.steps.length).toBeGreaterThan(2);
    const auto = await respond('hypercarry', { dex: w.dex, db: w.db, box: [], team: [] } as unknown as Parameters<typeof respond>[1]);
    expect(auto.intent).toBe('carry');
    expect(auto.chips?.[0]).toMatch(/^Hypercarry com /);
  }, 30000);
});
