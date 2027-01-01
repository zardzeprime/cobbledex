import fs from 'node:fs';
import { beforeAll, describe, expect, it, vi } from 'vitest';
import { respond, type Block, type Ctx } from '../src/brain/assistant';
import type { Fighter } from '../src/brain/battle';
import type { BrainDb } from '../src/brain/builds';
import { bestSlot, helperFor, opine, spoken } from '../src/brain/debate';
import { dexPool, memberFor, threatPanel } from '../src/brain/team';
import { loadAbilitiesDb, loadDexIndex, loadMovesDb, loadSetsDb } from '../src/data/dataStore';
import type { DexIndexItem } from '../src/types/pokemon';

let dex: DexIndexItem[], db: BrainDb, foes: Fighter[], team: Fighter[], latios: Fighter;
const get = async (id: number) => (await memberFor({ pokemonId: id, form: 'base' }, db))!.fighter;
beforeAll(async () => {
  vi.stubGlobal('fetch', async (u: string) => new Response(fs.readFileSync(`public${u}`)));
  const [d, moves, abilities, sets] = await Promise.all([loadDexIndex(), loadMovesDb(), loadAbilitiesDb(), loadSetsDb()]);
  dex = d; db = { moves, abilities, sets };
  foes = await threatPanel(dex, db);
  latios = { ...(await get(381)), item: 'Life Orb', moves: ['dracometeor', 'psyshock', 'aurasphere', 'recover'] };
  team = [latios, await get(445), await get(212), await get(130), await get(598), await get(94)];
});
const swap = (out: string, into: string, f = latios) => ({ ...f, moves: f.moves.map((m) => (m === out ? into : m)) });
const ask = (now: Fighter | null, i = 0) => opine(team, team.map((f, k) => (k === i ? now : f)), i, foes, db);

describe('opinião sobre a mudança', () => {
  it('golpe assinatura do Latios: depende do que sai', () => {
    const bad = ask(swap('dracometeor', 'lusterpurge'))!, near = ask(swap('psyshock', 'lusterpurge'))!;
    expect(bad.tone).toBe('bad');
    expect(bad.cons.join(' ')).toMatch(/Sem Draco Meteor, perde dano contra \d+ das 30/);
    expect(bad.cons.join(' ')).toMatch(/dois golpes Psychic \(Psyshock e Luster Purge\)/);
    expect(near.value).toBeGreaterThan(bad.value);
    expect(bad.tips[0].moves).toEqual(near.value > bad.value ? bestSlot(latios, 'lusterpurge', team.slice(1), foes, db).moves : expect.anything());
    expect(bad.tips[0].text).toMatch(/^Se quer usar Luster Purge, tire .+ em vez de Draco Meteor/);
  });
  it('avisa função perdida e item que não combina', () => {
    expect(ask(swap('recover', 'lusterpurge'))!.cons.join(' ')).toMatch(/Perde cura própria/);
    expect(ask({ ...latios, item: 'Choice Specs', moves: ['dracometeor', 'psyshock', 'aurasphere', 'calmmind'] })!.cons.join(' ')).toMatch(/Calm Mind não combina com Choice Specs/);
  });
  it('ideia ruim e a volta dela têm sinais opostos', () => {
    const now = swap('dracometeor', 'lusterpurge'), back = opine([now, ...team.slice(1)], team, 0, foes, db)!;
    expect(back.tone).toBe('good');
    expect(back.value).toBeCloseTo(-ask(now)!.value, 0);
  });
  it('sem mudança não opina; só mudar a ordem dos golpes também não', () => {
    expect(ask(latios)).toBeNull();
    expect(ask({ ...latios, moves: [...latios.moves].reverse() })).toBeNull();
  });
  it('tirar quem tem função única pesa contra', () => {
    const op = ask(null, 4)!;
    expect(op.tone).toBe('bad');
    expect(op.cons.join(' ')).toMatch(/Só Ferrothorn trazia armadilhas/);
  });
  it('acha quem ajuda dois ao mesmo tempo, sem repetir o time', async () => {
    const h = (await helperFor(team, 0, dexPool(dex, db, { legendaries: false, limit: 60 }), foes, db))!;
    expect(team.map((f) => f.name)).not.toContain(h.name);
    expect(h.text[0]).toContain('Latios');
    expect(h.text[1]).toContain(h.mate);
    expect(team.map((f) => f.name)).toContain(h.out);
    expect(['Latios', h.mate]).not.toContain(h.out);
  });
  it('toda fala sai limpa', async () => {
    for (const id of [149, 248, 658, 131, 227]) for (const i of [0, 2, 4]) { const op = ask(await get(id), i)!, t = [op.title, ...op.pros, ...op.cons, spoken(op)].join(' '); expect(t).not.toMatch(/undefined|NaN|null|→\s*$| {2}/); expect(spoken(op)).not.toContain('→'); }
  });
});

describe('discutir por escrito', () => {
  const ctx = (last?: Ctx['last']): Ctx => ({ dex, db, drops: [], box: [], team: [], slots: team, last });
  const debate = (b: Block[]) => b.find((x): x is Extract<Block, { t: 'debate' }> => x.t === 'debate')!;
  it.each([
    ['E se eu colocar Luster Purge no lugar de Draco Meteor no Latios?', 'dracometeor', 'lusterpurge'],
    ['por que não luster purge em vez de psyshock no latios', 'psyshock', 'lusterpurge']
  ])('%s', async (q, out, into) => { const a = await respond(q, ctx()); expect(a.intent).toBe('debate'); expect(debate(a.blocks)).toMatchObject({ out: [out], into: [into] }); });
  it('sem dizer o que sai, escolhe a melhor vaga e continua a conversa', async () => {
    const a = await respond('E se eu usar Luster Purge no Latios?', ctx());
    expect(debate(a.blocks).into).toEqual(['lusterpurge']);
    const b = await respond('E no lugar de Aura Sphere?', ctx(a.last));
    expect(debate(b.blocks)).toMatchObject({ out: ['aurasphere'], into: ['lusterpurge'] });
  });
  it('explica para que serve um golpe, sugere outro e recusa o que não aprende', async () => {
    expect(debate((await respond('por que Recover no Latios?', ctx())).blocks).out).toEqual(['recover']);
    expect(debate((await respond('por que não outro golpe no Latios?', ctx())).blocks).into).toHaveLength(1);
    expect((await respond('e se eu usar Spore no Latios?', ctx())).blocks[0]).toMatchObject({ t: 'text', text: expect.stringMatching(/não aprende Spore/) });
  });
  it('perguntas antigas seguem iguais', async () => {
    expect((await respond('Build roubada do Garchomp', ctx())).intent).toBe('build');
    expect((await respond('Dragonite ganha de Salamence?', ctx())).intent).toBe('duelo');
    expect((await respond('Counter de Dragonite', ctx())).intent).toBe('counter');
    expect((await respond('O que faz Swords Dance?', ctx())).intent).toBe('golpe');
  });
});
